import { NextResponse } from "next/server";
import { supabaseAdmin, diaArgentina } from "../../../../lib/supabaseAdmin";
import { verificarFirma, bajarMedia, enviarTexto } from "../../../../lib/whatsapp/meta";
import { llamarGeminiTexto } from "../../../../lib/ai/gemini";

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
  if (!verificarFirma(crudo, firma)) {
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

  // También llegan "statuses" (entregado, leído): no son mensajes.
  if (entrantes.length === 0) return NextResponse.json({ ok: true });

  let admin;
  try {
    admin = supabaseAdmin();
  } catch (err) {
    console.error("WhatsApp webhook:", err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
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
            const { texto } = await llamarGeminiTexto({
              base64: buffer.toString("base64"),
              mime: mimeBase,
              prompt:
                "Transcribí este audio de WhatsApp en español, tal cual se escucha. " +
                "Es un mensaje de un encargado de taller contando qué se hizo en el día. " +
                "Devolvé solo la transcripción, sin comentarios. Si no se entiende, escribí \"(audio ininteligible)\".",
              timeoutMs: 25000,
              intentoMs: 20000,
            });
            registro.transcripcion = texto.trim().slice(0, 4000) || null;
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
    }
  }

  return NextResponse.json({ ok: true, recibidos: entrantes.length, guardados });
}
