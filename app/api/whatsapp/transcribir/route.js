import { NextResponse } from "next/server";
import { autenticarIA } from "../../../../lib/ai/auth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { transcribirAudio } from "../../../../lib/whatsapp/transcribir";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Reintenta la transcripción de un audio que ya está en el buzón.
export async function POST(request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "Falta GEMINI_API_KEY en el servidor." }, { status: 503 });
    }

    const auth = await autenticarIA(request, ["admin", "subadmin"]);
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await request.json().catch(() => ({}));
    if (!id) return NextResponse.json({ error: "Falta el mensaje a transcribir." }, { status: 400 });

    const admin = supabaseAdmin();
    const { data: mensaje, error } = await admin
      .from("whatsapp_mensajes")
      .select("id, tipo, media")
      .eq("id", id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!mensaje?.media?.path) {
      return NextResponse.json({ error: "Ese mensaje no tiene un audio adjunto." }, { status: 404 });
    }

    const { data: blob, error: errBajar } = await admin.storage
      .from("whatsapp-media")
      .download(mensaje.media.path);
    if (errBajar || !blob) {
      return NextResponse.json(
        { error: "No se pudo leer el audio: " + (errBajar?.message || "archivo vacío") },
        { status: 500 }
      );
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    const transcripcion = await transcribirAudio(buffer, mensaje.media.mime || blob.type);

    if (!transcripcion) {
      return NextResponse.json(
        { error: "No se pudo entender el audio. Probá con una grabación más clara o cargá el texto a mano." },
        { status: 422 }
      );
    }

    const { error: errUpdate } = await admin
      .from("whatsapp_mensajes")
      .update({ transcripcion })
      .eq("id", id);
    if (errUpdate) return NextResponse.json({ error: errUpdate.message }, { status: 500 });

    return NextResponse.json({ ok: true, transcripcion });
  } catch (err) {
    console.error("Error retranscribiendo audio:", err);
    return NextResponse.json({ error: err.message || "No se pudo transcribir." }, { status: 500 });
  }
}
