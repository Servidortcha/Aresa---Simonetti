import { supabase } from "./supabaseClient";

// Adjuntos en buckets privados: se guarda el path y se firma una URL
// temporaria al momento de abrir. También entiende las URLs públicas
// viejas, para no romper los registros anteriores.
export function pathDeArchivo(bucket, valor) {
  if (!valor) return null;
  const crudo = typeof valor === "string" ? valor : valor.path || valor.url;
  if (!crudo) return null;
  if (!/^https?:\/\//i.test(crudo)) return crudo;

  const marca = `/object/${bucket}/`;
  const publica = `/object/public/${bucket}/`;
  const firmada = `/object/sign/${bucket}/`;

  for (const patron of [publica, firmada, marca]) {
    const idx = crudo.indexOf(patron);
    if (idx !== -1) {
      return decodeURIComponent(crudo.slice(idx + patron.length).split("?")[0]);
    }
  }
  return null;
}

export async function urlFirmada(bucket, valor, segundos = 3600) {
  const path = pathDeArchivo(bucket, valor);
  if (!path) throw new Error("No se encontró la ubicación del archivo.");

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, segundos);
  if (error) throw new Error("No se pudo abrir el archivo: " + error.message);
  return data.signedUrl;
}

export async function abrirArchivoFirmado(bucket, valor) {
  const url = await urlFirmada(bucket, valor);
  window.open(url, "_blank", "noopener,noreferrer");
}
