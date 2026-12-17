// Cola de cambios guardados sin internet. Cada ítem (con sus fotos) queda
// en el dispositivo y se sube solo, en orden, cuando vuelve la red.
import { supabase } from "../supabaseClient";
import { guardarEnBase, obtenerTodos, borrarDeBase } from "./baseDatos";

const EVENTO_CAMBIO = "cola:cambio";
const EVENTO_SINCRONIZADA = "cola:sincronizada";
let sincronizando = false;

function avisar() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENTO_CAMBIO));
}

export function escucharCola(fn) {
  window.addEventListener(EVENTO_CAMBIO, fn);
  return () => window.removeEventListener(EVENTO_CAMBIO, fn);
}

export function escucharSincronizada(fn) {
  window.addEventListener(EVENTO_SINCRONIZADA, fn);
  return () => window.removeEventListener(EVENTO_SINCRONIZADA, fn);
}

export async function encolar(item) {
  const registro = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    creado: Date.now(),
  };
  await guardarEnBase(registro);
  avisar();
  return registro;
}

async function pendientes(usuario) {
  const todos = await obtenerTodos();
  return todos
    .filter((t) => !usuario || t.usuario === usuario)
    .sort((a, b) => a.creado - b.creado);
}

export async function contarPendientes(usuario) {
  return (await pendientes(usuario)).length;
}

function nombreSeguro(nombre) {
  return (nombre || "archivo")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
}

// Sube un parte guardado sin conexión: primero las fotos, después la fila.
async function subirParte(item) {
  const nuevos = [];
  const lista = Array.isArray(item.archivos) ? item.archivos : [];
  for (let idx = 0; idx < lista.length; idx++) {
    const a = lista[idx];
    // El path ya viene armado desde la cola: si hay que reintentar, las
    // fotos caen en el mismo lugar (upsert) y no se duplican.
    const path = a.path || `${item.datos.frente_id}/${Date.now()}-${idx}-${nombreSeguro(a.name)}`;
    const { error } = await supabase.storage.from("partes-diarios").upload(path, a.blob, { cacheControl: "3600", upsert: true });
    if (error) throw new Error(`Error al subir ${a.name}: ${error.message}`);
    const { data: pub } = supabase.storage.from("partes-diarios").getPublicUrl(path);
    nuevos.push({ name: a.name, url: pub.publicUrl, type: a.type || a.blob?.type || "" });
  }
  const previos = Array.isArray(item.datos.archivos) ? item.datos.archivos : [];
  const todos = [...previos, ...nuevos];
  const { error } = await supabase.from("partes_diarios").insert({ ...item.datos, archivos: todos.length ? todos : null });
  if (error) throw new Error(error.message);
}

// Registra movimientos de stock uno por uno (misma RPC que en línea).
async function subirMovimiento(item) {
  const { data, error } = await supabase.rpc("registrar_movimiento_insumo", item.datos);
  if (error) throw new Error(error.message);
  const resultado = data?.[0];
  if (!resultado?.ok) throw new Error(resultado?.mensaje || "No se pudo registrar el movimiento.");
}

const EJECUTORES = { parte: subirParte, movimiento: subirMovimiento };

// Sube todo lo pendiente del usuario actual. Corta en el primer error para
// respetar el orden; lo que queda se reintenta solo al volver la red.
export async function sincronizarCola({ usuario } = {}) {
  if (sincronizando) return { enCurso: true };
  if (typeof navigator !== "undefined" && !navigator.onLine) return { sinRed: true };
  sincronizando = true;
  avisar();
  try {
    const items = await pendientes(usuario);
    let subidos = 0;
    for (const item of items) {
      const ejecutar = EJECUTORES[item.tipo];
      if (!ejecutar) continue; // tipo de otra versión: lo dejamos quieto
      try {
        await ejecutar(item);
        await borrarDeBase(item.id);
        subidos++;
      } catch (e) {
        return { subidos, fallo: e?.message || String(e) };
      }
    }
    if (subidos && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(EVENTO_SINCRONIZADA));
    }
    return { subidos, fallo: null };
  } finally {
    sincronizando = false;
    avisar();
  }
}
