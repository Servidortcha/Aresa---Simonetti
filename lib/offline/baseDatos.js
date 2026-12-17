// IndexedDB mínimo para la cola offline. Acá entran también las fotos
// (File/Blob), que localStorage no soporta.
const NOMBRE = "erp-offline";
const STORE = "cola";
let promesaDB = null;

function abrirDB() {
  if (!promesaDB) {
    promesaDB = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("Este navegador no guarda datos sin conexión."));
        return;
      }
      const req = indexedDB.open(NOMBRE, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("No se pudo abrir la base local."));
    });
    // Si falla (por ejemplo, modo privado), dejamos que el próximo intento
    // vuelva a probar en lugar de quedar pegados con el error viejo.
    promesaDB.catch(() => {
      promesaDB = null;
    });
  }
  return promesaDB;
}

// Ejecuta fn dentro de una transacción y resuelve cuando ésta termina.
function enTransaccion(modo, fn) {
  return abrirDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        let valor;
        const tx = db.transaction(STORE, modo);
        const store = tx.objectStore(STORE);
        try {
          fn(store, (v) => {
            valor = v;
          });
        } catch (e) {
          reject(e);
          return;
        }
        tx.oncomplete = () => resolve(valor);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("Transacción abortada."));
      })
  );
}

export function guardarEnBase(item) {
  return enTransaccion("readwrite", (store, listo) => {
    const req = store.put(item);
    req.onsuccess = () => listo(item);
  });
}

export function obtenerTodos() {
  return enTransaccion("readonly", (store, listo) => {
    const req = store.getAll();
    req.onsuccess = () => listo(req.result || []);
  });
}

export function borrarDeBase(id) {
  return enTransaccion("readwrite", (store) => {
    store.delete(id);
  });
}
