# Modo sin conexión (Fase 1)

La app se puede usar **sin internet** para lo esencial: cargar partes
diarios (con fotos) y movimientos de ingreso/egreso. Lo que se guarda sin
red queda en el dispositivo y **se sube solo** cuando vuelve la señal.

## Qué funciona sin internet

| Qué | Sin internet |
|---|---|
| Abrir la app (pantallas, menú) | ✅ (después de haberla usado al menos una vez con red) |
| Cargar un **parte diario** con fotos | ✅ queda en la cola y se sube solo |
| Cargar **movimientos** (ingreso/egreso) | ✅ queda en la cola y se sube solo |
| Ver insumos y frentes en los formularios | ✅ usa la última copia guardada |
| Editar o borrar un parte | ❌ pide conexión |
| Ver listados / historial reciente | ⚠️ muestra la última copia guardada |
| IA (dictado por audio), WhatsApp | ❌ necesitan internet siempre |

## Cómo se comporta

- **Barrita naranja arriba de todo**: avisa "Sin conexión" mientras dure
  el corte. Es fija, se ve en cualquier pantalla.
- Al volver la red, la app **sube todo solo** (partes con fotos y
  movimientos), en el mismo orden en que se cargaron. Aparece un cartel
  "N cambios subidos al servidor".
- Si algo no se puede subir (por ejemplo, se corta de nuevo), queda
  visible "**N cambios sin subir**" con botón **Subir ahora** y se
  reintenta solo la próxima vez que haya red.
- Los partes y movimientos subidos aparecen en sus listados recién
  cuando se suben: hasta entonces solo existen en el dispositivo.

## Límites a tener en cuenta

- **La primera instalación y el primer login sí necesitan internet.**
  Después, la app queda guardada en el dispositivo.
- Si se limpia la caché del navegador / se desinstala la PWA, se pierde
  lo que esté **sin subir**. Subí todo antes de limpiar.
- Dos personas cargando sin red sobre el mismo insumo: el stock se
  aplica cuando cada uno sube su movimiento (el orden puede variar).
- Los datos sin conexión pueden estar **desactualizados** (stock, listas):
  son la última copia guardada con red.
- El dispositivo tiene que tener **espacio** para las fotos pendientes.

## Dónde está el código

- `lib/offline/cola.js` — cola de pendientes y sincronización.
- `lib/offline/baseDatos.js` — IndexedDB donde se guardan (con fotos).
- `lib/offline/cacheLocal.js` — caché de datos de referencia.
- `components/AvisoOffline.jsx` — la barrita de estado y "Subir ahora".
- `public/sw.js` — deja las pantallas abiertas sin red.
