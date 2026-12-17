// Caché en localStorage para datos de referencia (insumos, frentes).
// Sirve para que los formularios carguen aunque no haya red. Los datos
// pueden estar desactualizados: se reemplazan en cada carga exitosa.
const PREFIJO = "offline:";

export function guardarCache(clave, datos) {
  try {
    localStorage.setItem(PREFIJO + clave, JSON.stringify(datos));
  } catch {
    // Sin espacio o modo privado: la app sigue funcionando online.
  }
}

export function leerCache(clave) {
  try {
    const crudo = localStorage.getItem(PREFIJO + clave);
    return crudo ? JSON.parse(crudo) : null;
  } catch {
    return null;
  }
}
