import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { autenticarIA } from "../../../../lib/ai/auth";
import { llamarGemini, modeloActual } from "../../../../lib/ai/gemini";
import { whatsappConfigurado } from "../../../../lib/whatsapp/meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROLES = ["admin", "subadmin"];
const MAX_MENSAJES = 200;

const PROMPT = `Sos el asistente administrativo de una empresa de montajes industriales de Argentina.
Abajo van los mensajes de WhatsApp que los encargados mandaron al número de la empresa durante un día.
Con esa información armá el PARTE DIARIO DEL TALLER.

Devolvé EXCLUSIVAMENTE un objeto JSON válido, sin texto adicional ni bloques de código:
{
  "tareas": "qué se hizo en el día, redactado prolijo en español rioplatense",
  "novedades": "problemas, faltantes, demoras, pedidos o avisos; si no hay, cadena vacía",
  "personal": [{ "nombre": "Nombre y apellido", "horas": 8 }]
}

Reglas:
- No inventes datos que no estén en los mensajes.
- Conservá números, medidas, cantidades y nombres propios tal cual.
- Las transcripciones de audio valen lo mismo que los mensajes escritos.
- En "personal" incluí solo personas cuyas horas se mencionen explícitamente; si no hay, devolvé [].
- "tareas" y "novedades" van en texto plano, con un guion por ítem si hay varios.
- Si los mensajes no dicen nada aprovechable, devolvé {"tareas": "", "novedades": "", "personal": []}.`;

function texto(valor, max = 6000) {
  if (typeof valor !== "string") return "";
  return valor.trim().slice(0, max);
}

function normalizar(datos) {
  const personal = (Array.isArray(datos?.personal) ? datos.personal : [])
    .map((p) => {
      const nombre = texto(p?.nombre, 80);
      const horas = Number(p?.horas);
      if (!nombre || !Number.isFinite(horas) || horas <= 0) return null;
      return { nombre, horas: Math.min(24, Math.round(horas * 100) / 100) };
    })
    .filter(Boolean)
    .slice(0, 60);

  return {
    tareas: texto(datos?.tareas),
    novedades: texto(datos?.novedades),
    personal,
  };
}

export async function GET() {
  return NextResponse.json({
    disponible: Boolean(process.env.GEMINI_API_KEY),
    whatsapp: whatsappConfigurado(),
    proveedor: "gemini",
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

    const { fecha } = await request.json().catch(() => ({}));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha || ""))) {
      return NextResponse.json({ error: "Indicá la fecha del parte." }, { status: 400 });
    }

    // Lectura con el token del usuario: aplican las políticas de RLS.
    const token = (request.headers.get("authorization") || "").slice(7).trim();
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } }
    );

    const { data: mensajes, error } = await supabase
      .from("whatsapp_mensajes")
      .select("id, telefono, nombre, tipo, texto, transcripcion, fecha, media")
      .eq("dia", fecha)
      .is("parte_id", null)
      .order("fecha", { ascending: true })
      .limit(MAX_MENSAJES);

    if (error) {
      return NextResponse.json(
        { error: "No se pudieron leer los mensajes: " + error.message + " (¿aplicaste la migración 0047?)" },
        { status: 500 }
      );
    }

    const utiles = (mensajes || []).filter((m) => {
      const t = (m.texto || m.transcripcion || "").trim();
      // Las transcripciones fallidas no aportan contenido al parte.
      return t && !/ininteligible/i.test(t);
    });
    if (utiles.length === 0) {
      return NextResponse.json(
        { error: "No hay mensajes de WhatsApp con texto para esa fecha. Podés cargar el parte a mano." },
        { status: 404 }
      );
    }

    const lineas = utiles.map((m) => {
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

    const { datos, modelo } = await llamarGemini({
      prompt: `${PROMPT}\n\nFECHA DEL PARTE: ${fecha}\n\nMENSAJES:\n${lineas.join("\n")}`,
      mensajeVacio: "La IA no pudo armar el parte. Podés cargarlo a mano.",
      // Intentos cortos: si un modelo está lento, se prueba con otro
      // en vez de agotar el tiempo de la función en el primero.
      timeoutMs: 50000,
      intentoMs: 15000,
    });

    const adjuntos = utiles
      .filter((m) => m.media?.path)
      .map((m) => ({ name: m.media.name || "adjunto", path: m.media.path, mime: m.media.mime || "" }));

    return NextResponse.json({
      ok: true,
      modelo,
      datos: normalizar(datos),
      mensajes: utiles.map((m) => m.id),
      adjuntos,
      usados: utiles.length,
      descartados: (mensajes || []).length - utiles.length,
    });
  } catch (err) {
    console.error("Error armando el parte del taller con IA:", err);
    return NextResponse.json(
      { error: err.message || "No se pudo armar el parte del taller." },
      { status: 500 }
    );
  }
}
