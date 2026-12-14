import { NextResponse } from "next/server";
import { supabaseAdmin, diaArgentina } from "../../../../lib/supabaseAdmin";
import { verificarFirma, bajarMedia, enviarTexto } from "../../../../lib/whatsapp/meta";
import { transcribirAudio } from "../../../../lib/whatsapp/transcribir";
import { responderAsistente } from "../../../../lib/whatsapp/asistente";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EXTENSIONES = {
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

// ------------------------------------------------------------
// Verificación del webhook: Meta llama con GET cuando cargás la
// URL en el panel de la app.
// ------------------------------------------------------------
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const modo = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const desafio = searchParams.get("hub.challenge");

  if (modo === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(desafio || "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json({ error: "Verificación inválida." }, { status: 403 });
}

function textoDelMensaje(m) {
  return (
    m?.text?.body ||
    m?.button?.text ||
    m?.interactive?.button_reply?.title ||
    m?.interactive?.list_reply?.title ||
    m?.image?.caption ||
    m?.document?.caption ||
    m?.video?.caption ||
    ""
  );
}

function tipoDelMensaje(m) {
  const t = String(m?.type || "");
  if (t === "text") return "texto";
  if (t === "audio") return "audio";
  if (t === "image") return "imagen";
  if (t === "document") return "documento";
  return t || "otro";
}

function mediaDelMensaje(m) {
  const t = String(m?.type || "");
  const datos = m?.[t];
  if (!datos || typeof datos !== "object" || !datos.id) return null;
  return { id: datos.id, mime: datos.mime_type || "", name: datos.filename || null };
}

// ------------------------------------------------------------
// Recepción de mensajes. Meta reintenta si no respondemos 200,
// así que los errores internos se loguean pero no cortan la
// respuesta: el mensaje queda guardado apenas se puede.
// ------------------------------------------------------------
export async function POST(request) {
  const crudo = await request.text();
  const firma = request.headers.get("x-hub-signature-256") || "";

  let admin = null;
  let errorAdmin = null;
  try {
    admin = supabaseAdmin();
  } catch (err) {
    errorAdmin = err.message;
  }

  // Bitácora propia en Supabase: permite diagnosticar la recepción
  // de mensajes sin depender de los logs de Vercel.
  async function bitacora(tipo, resumen, detalle) {
    if (!admin) return;
    try {
      await admin.from("whatsapp_eventos").insert({
        tipo,
        resumen: String(resumen || "").slice(0, 300),
        detalle: detalle || null,
      });
    } catch (err) {
      console.error("No se pudo escribir la bitácora:", err.message);
    }
  }

  if (!verificarFirma(crudo, firma)) {
    await bitacora("firma_invalida", "Se rechazó un POST por firma inválida", {
      bytes: crudo.length,
      conFirma: Boolean(firma),
    });
    return NextResponse.json({ error: "Firma inválida." }, { status: 401 });
  }

  let cuerpo;
  try {
    cuerpo = JSON.parse(crudo);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const cambios = (cuerpo?.entry || []).flatMap((e) => e?.changes || []);
  const entrantes = [];
  for (const cambio of cambios) {
    const value = cambio?.value;
    const contactos = value?.contacts || [];
    for (const m of value?.messages || []) {
      const contacto = contactos.find((c) => c?.wa_id === m?.from);
      entrantes.push({ m, nombre: contacto?.profile?.name || null });
    }
  }

  await bitacora("recibido", `POST con ${entrantes.length} mensaje(s)`, {
    entradas: (cuerpo?.entry || []).length,
    cambios: cambios.length,
    estados: cambios.reduce((acc, c) => acc + (c?.value?.statuses || []).length, 0),
    telefonos: entrantes.map((x) => x.m?.from).filter(Boolean).slice(0, 10),
    tipos: entrantes.map((x) => x.m?.type).filter(Boolean).slice(0, 10),
    muestra: crudo.slice(0, 1200),
  });

  // También llegan "statuses" (entregado, leído): no son mensajes.
  if (entrantes.length === 0) return NextResponse.json({ ok: true });

  if (errorAdmin) {
    console.error("WhatsApp webhook:", errorAdmin);
    return NextResponse.json({ error: errorAdmin }, { status: 500 });
  }

  let guardados = 0;
  for (const { m, nombre } of entrantes) {
    const telefono = String(m?.from || "");
    const tipo = tipoDelMensaje(m);
    const fecha = m?.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
    const dia = diaArgentina(fecha);
    const registro = {
      wamid: m?.id || null,
      telefono,
      nombre,
      tipo,
      texto: textoDelMensaje(m).slice(0, 4000) || null,
      fecha: fecha.toISOString(),
      dia,
    };

    try {
      const media = mediaDelMensaje(m);
      if (media) {
        const { buffer, mime } = await bajarMedia(media.id);
        const mimeBase = String(mime || media.mime).split(";")[0].trim().toLowerCase();
        const ext = EXTENSIONES[mimeBase] || "bin";
        const path = `${dia}/${m?.id || Date.now()}.${ext}`;

        const { error: errSubida } = await admin.storage
          .from("whatsapp-media")
          .upload(path, buffer, { contentType: mimeBase || undefined, upsert: true });
        if (errSubida) throw new Error("No se pudo guardar el adjunto: " + errSubida.message);

        registro.media = {
          id: media.id,
          mime: mimeBase,
          name: media.name || `${tipo}.${ext}`,
          path,
        };

        // Los audios se transcriben en el momento: después la IA ya
        // trabaja con texto al armar el parte del día.
        if (tipo === "audio" && process.env.GEMINI_API_KEY) {
          try {
            // Si no se entiende, queda sin transcripción: el audio se
            // conserva y se puede reintentar desde el buzón.
            registro.transcripcion = await transcribirAudio(buffer, mimeBase);
          } catch (err) {
            console.error("No se pudo transcribir el audio:", err.message);
          }
        }
      }

      const { error } = await admin
        .from("whatsapp_mensajes")
        .upsert(registro, { onConflict: "wamid", ignoreDuplicates: true });
      if (error) throw error;
      guardados += 1;

      // Asistente: si es una consulta (remito, partes, horas), se
      // contesta por WhatsApp en el momento. Los partes diarios
      // comunes no disparan respuesta.
      if (tipo === "texto" && registro.texto) {
        try {
          await responderAsistente({ telefono, texto: registro.texto, admin });
        } catch (err) {
          console.error("Asistente de WhatsApp:", err.message);
          await bitacora("error", "Asistente: " + err.message, { telefono });
        }
      }

      if (process.env.WHATSAPP_RESPONDER === "true") {
        try {
          await enviarTexto(
            telefono,
            "Recibido 👍 Quedó anotado para el parte del taller del " + dia.split("-").reverse().join("/") + "."
          );
        } catch (err) {
          console.error("No se pudo responder por WhatsApp:", err.message);
        }
      }
    } catch (err) {
      console.error("Error procesando mensaje de WhatsApp:", err.message);
      await bitacora("error", err.message, { telefono, tipo, wamid: m?.id || null });
    }
  }

  await bitacora("guardado", `${guardados} de ${entrantes.length} mensaje(s) guardados`, {
    recibidos: entrantes.length,
    guardados,
  });

  return NextResponse.json({ ok: true, recibidos: entrantes.length, guardados });
}
