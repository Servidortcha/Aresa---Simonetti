import crypto from "node:crypto";

// ============================================================
// lib/whatsapp/meta.js
// WhatsApp Business Platform (Cloud API) — API oficial de Meta.
// Todo corre en el servidor: el token nunca llega al navegador.
//
// Variables necesarias (Vercel → Environment Variables):
//   WHATSAPP_TOKEN             token permanente de la app de Meta
//   WHATSAPP_PHONE_NUMBER_ID   id del número remitente
//   WHATSAPP_VERIFY_TOKEN      clave inventada por nosotros para el webhook
//   WHATSAPP_APP_SECRET        app secret, para validar la firma (recomendado)
//   WHATSAPP_RESPONDER         "true" para contestar "Recibido" automáticamente
//   META_GRAPH_VERSION         opcional, por defecto v24.0
// ============================================================

function versionGraph() {
  return process.env.META_GRAPH_VERSION || "v24.0";
}

export function whatsappConfigurado() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

// Meta firma el cuerpo del webhook con el app secret. Si no hay secret
// configurado no podemos validar: avisamos por log pero no frenamos.
export function verificarFirma(cuerpoCrudo, firma) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true;
  if (!firma) return false;
  const esperada = "sha256=" + crypto.createHmac("sha256", secret).update(cuerpoCrudo).digest("hex");
  const a = Buffer.from(esperada);
  const b = Buffer.from(String(firma));
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function llamarGraph(ruta, opciones = {}) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) throw new Error("Falta WHATSAPP_TOKEN en el servidor.");
  return fetch(`https://graph.facebook.com/${versionGraph()}/${ruta}`, {
    ...opciones,
    headers: { Authorization: `Bearer ${token}`, ...(opciones.headers || {}) },
    cache: "no-store",
  });
}

// Los audios y fotos no vienen en el webhook: primero se pide la URL
// firmada y después se descarga con el mismo token.
export async function bajarMedia(mediaId) {
  const info = await llamarGraph(String(mediaId));
  const json = await info.json().catch(() => null);
  if (!info.ok || !json?.url) {
    throw new Error("No se pudo obtener el archivo de WhatsApp: " + (json?.error?.message || info.status));
  }
  const archivo = await fetch(json.url, {
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
    cache: "no-store",
  });
  if (!archivo.ok) throw new Error("No se pudo descargar el archivo de WhatsApp.");
  const buffer = Buffer.from(await archivo.arrayBuffer());
  return { buffer, mime: json.mime_type || archivo.headers.get("content-type") || "" };
}

// Adjunta un PDF u otro archivo. El link tiene que ser accesible
// públicamente (las URLs firmadas de Supabase sirven).
export async function enviarDocumento(para, { link, filename, caption }) {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) throw new Error("Falta WHATSAPP_PHONE_NUMBER_ID en el servidor.");
  const res = await llamarGraph(`${phoneId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: String(para),
      type: "document",
      document: {
        link,
        filename: filename || "documento.pdf",
        ...(caption ? { caption: String(caption).slice(0, 1000) } : {}),
      },
    }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error("No se pudo enviar el documento: " + (json?.error?.message || res.status));
  }
  return true;
}

export async function enviarTexto(para, texto) {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) throw new Error("Falta WHATSAPP_PHONE_NUMBER_ID en el servidor.");
  const res = await llamarGraph(`${phoneId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: String(para),
      type: "text",
      text: { body: String(texto).slice(0, 4000) },
    }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error("No se pudo responder por WhatsApp: " + (json?.error?.message || res.status));
  }
  return true;
}
