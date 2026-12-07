import { llamarGeminiTexto } from "../ai/gemini";

// WhatsApp manda las notas de voz como "audio/ogg; codecs=opus".
// Gemini no acepta audio/ogg: hay que declararlo como audio/opus,
// si no responde que el audio es ininteligible.
export function mimeAudioParaIA(mime) {
  const m = String(mime || "").split(";")[0].trim().toLowerCase();
  if (m === "audio/ogg" || m === "application/ogg" || m === "audio/ogx") return "audio/opus";
  return m || "audio/opus";
}

const PROMPT_TRANSCRIPCION =
  "Transcribí este audio de WhatsApp en español, tal cual se escucha. " +
  "Es un mensaje de un encargado contando qué se hizo en el día en el taller o en la obra. " +
  "Devolvé solo la transcripción, sin comentarios ni explicaciones.";

// Devuelve null si no se pudo entender: preferimos guardar el audio sin
// transcripción antes que inventar un texto.
export async function transcribirAudio(buffer, mime) {
  const { texto } = await llamarGeminiTexto({
    base64: buffer.toString("base64"),
    mime: mimeAudioParaIA(mime),
    prompt: PROMPT_TRANSCRIPCION,
    timeoutMs: 40000,
    intentoMs: 15000,
  });

  const limpio = String(texto || "").trim();
  if (!limpio) return null;
  if (/ininteligible|no se (puede|pudo) (escuchar|entender|transcribir)|no hay audio|audio vacío/i.test(limpio)) {
    return null;
  }
  return limpio.slice(0, 4000);
}
