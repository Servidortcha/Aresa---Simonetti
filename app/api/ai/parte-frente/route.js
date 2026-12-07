import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { autenticarIA } from "../../../../lib/ai/auth";
import { llamarGemini, modeloActual } from "../../../../lib/ai/gemini";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROLES = ["admin", "subadmin"];
const MAX_MENSAJES = 60;
const MAX_ADJUNTOS = 12;

const PROMPT = `Sos el asistente administrativo de una empresa de montajes industriales de Argentina.
Abajo van mensajes de WhatsApp que el encargado de un frente de trabajo mandó durante un día.
Con esa información armá el PARTE DIARIO de ese frente.

Devolvé EXCLUSIVAMENTE un objeto JSON válido, sin texto adicional ni bloques de código:
{
  "tareas": "qué se hizo en el día, redactado prolijo en español rioplatense",
  "novedades": "problemas, faltantes, demoras, pedidos o avisos; si no hay, cadena vacía",
  "horas": [{ "nombre": "Nombre y apellido", "horas": 8 }]
}

Reglas:
- No inventes datos que no estén en los mensajes.
- Conservá números, medidas, cantidades y nombres propios tal cual.
- Las transcripciones de audio valen lo mismo que los mensajes escritos.
- En "horas" incluí solo personas cuyas horas se mencionen explícitamente; si no hay, devolvé [].
  Usá los nombres del personal del frente cuando se reconozca a la persona.
- "tareas" y "novedades" van en texto plano, con un guion por ítem si hay varios.
- Si los mensajes no dicen nada aprovechable, devolvé {"tareas": "", "novedades": "", "horas": []}.`;

function texto(valor, max = 6000) {
  if (typeof valor !== "string") return "";
  return valor.trim().slice(0, max);
}

function normalizar(datos) {
  const horas = (Array.isArray(datos?.horas) ? datos.horas : [])
    .map((h) => {
      const nombre = texto(h?.nombre, 80);
      const valor = Number(h?.horas);
      if (!nombre || !Number.isFinite(valor) || valor <= 0) return null;
      return { nombre, horas: Math.min(24, Math.round(valor * 100) / 100) };
    })
    .filter(Boolean)
    .slice(0, 60);

  return {
    tareas: texto(datos?.tareas),
    novedades: texto(datos?.novedades),
    horas,
  };
}

function nombreSeguro(nombre) {
  return String(nombre || "archivo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(-60);
}

export async function GET() {
  return NextResponse.json({
    disponible: Boolean(process.env.GEMINI_API_KEY),
    modelo: modeloActual(),
  });
}

export async function POST(request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "La lectura automática no está configurada. Falta GEMINI_API_KEY en el servidor." },
        { status: 503 }
      );
    }

    const auth = await autenticarIA(request, ROLES);
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { fecha, frente_id: frenteId, mensajes: ids } = await request.json().catch(() => ({}));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha || ""))) {
      return NextResponse.json({ error: "Indicá la fecha del parte." }, { status: 400 });
    }
    if (!frenteId) {
      return NextResponse.json({ error: "Elegí el frente de trabajo." }, { status: 400 });
    }
    const seleccion = (Array.isArray(ids) ? ids : []).filter(Boolean).slice(0, MAX_MENSAJES);
    if (seleccion.length === 0) {
      return NextResponse.json({ error: "Marcá al menos un mensaje de WhatsApp." }, { status: 400 });
    }

    const token = (request.headers.get("authorization") || "").slice(7).trim();
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } }
    );

    const [{ data: frente }, { data: personal }, { data: mensajes, error: errMensajes }] = await Promise.all([
      supabase.from("frentes_trabajo").select("id, nombre").eq("id", frenteId).maybeSingle(),
      supabase.from("frente_personas").select("nombre").eq("frente_id", frenteId),
      supabase
        .from("whatsapp_mensajes")
        .select("id, telefono, nombre, tipo, texto, transcripcion, fecha, media")
        .in("id", seleccion)
        .order("fecha", { ascending: true }),
    ]);

    if (errMensajes) {
      return NextResponse.json({ error: "No se pudieron leer los mensajes: " + errMensajes.message }, { status: 500 });
    }

    const utiles = (mensajes || []).filter((m) => (m.texto || m.transcripcion || m.media?.path || "").toString().trim());
    if (utiles.length === 0) {
      return NextResponse.json({ error: "Esos mensajes ya no están disponibles." }, { status: 404 });
    }

    const lineas = utiles
      .filter((m) => {
        const t = (m.texto || m.transcripcion || "").trim();
        return t && !/ininteligible/i.test(t);
      })
      .map((m) => {
        const hora = new Date(m.fecha).toLocaleTimeString("es-AR", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "America/Argentina/Cordoba",
        });
        const quien = m.nombre || m.telefono;
        const contenido = (m.transcripcion || m.texto || "").trim();
        const via = m.transcripcion ? " (audio transcrito)" : "";
        return `[${hora}] ${quien}${via}: ${contenido}`;
      });

    let datos = { tareas: "", novedades: "", horas: [] };
    let modelo = null;

    if (lineas.length > 0) {
      const listaPersonal = (personal || []).map((p) => p.nombre).filter(Boolean).join(", ");
      const respuesta = await llamarGemini({
        prompt:
          `${PROMPT}\n\nFRENTE DE TRABAJO: ${frente?.nombre || "Sin nombre"}\n` +
          `FECHA DEL PARTE: ${fecha}\n` +
          `PERSONAL DEL FRENTE: ${listaPersonal || "no cargado"}\n\n` +
          `MENSAJES:\n${lineas.join("\n")}`,
        mensajeVacio: "La IA no pudo armar el parte. Podés cargarlo a mano.",
        timeoutMs: 50000,
        intentoMs: 15000,
      });
      datos = normalizar(respuesta.datos);
      modelo = respuesta.modelo;
    }

    // Las fotos y adjuntos que llegaron por WhatsApp se copian al bucket
    // público de partes diarios, para que queden en el parte y se impriman.
    const archivos = [];
    const conMedia = utiles.filter((m) => m.media?.path).slice(0, MAX_ADJUNTOS);
    if (conMedia.length > 0) {
      const admin = supabaseAdmin();
      let i = 0;
      for (const m of conMedia) {
        i += 1;
        try {
          const { data: blob, error: errBajar } = await admin.storage
            .from("whatsapp-media")
            .download(m.media.path);
          if (errBajar || !blob) throw new Error(errBajar?.message || "No se pudo leer el adjunto.");

          const mime = m.media.mime || blob.type || "";
          const nombre = m.media.name || `whatsapp-${i}`;
          const destino = `${frenteId}/wa-${Date.now()}-${i}-${nombreSeguro(nombre)}`;

          const { error: errSubir } = await admin.storage
            .from("partes-diarios")
            .upload(destino, blob, { contentType: mime || undefined, upsert: false });
          if (errSubir) throw new Error(errSubir.message);

          const { data: pub } = admin.storage.from("partes-diarios").getPublicUrl(destino);
          archivos.push({ name: nombre, url: pub.publicUrl, type: mime });
        } catch (err) {
          console.error("No se pudo copiar un adjunto de WhatsApp:", err.message);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      modelo,
      datos,
      archivos,
      usados: utiles.length,
      sinTexto: utiles.length - lineas.length,
      adjuntosFallidos: conMedia.length - archivos.length,
    });
  } catch (err) {
    console.error("Error armando el parte de frente con WhatsApp:", err);
    return NextResponse.json(
      { error: err.message || "No se pudo armar el parte con los mensajes." },
      { status: 500 }
    );
  }
}
