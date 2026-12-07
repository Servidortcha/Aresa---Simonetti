import { createClient } from "@supabase/supabase-js";

// Cliente con permisos de servicio. SOLO para rutas de servidor que no
// tienen sesión de usuario (el webhook de WhatsApp, que llama Meta).
// Nunca importarlo desde un componente de cliente: la clave salta RLS.
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en el servidor (Vercel → Environment Variables).");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Fecha del parte en la Argentina, para que un mensaje de las 23:50
// no caiga en el día siguiente por el huso horario del servidor.
export function diaArgentina(fecha = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}
