// Service worker: deja la app usable sin internet.
// - Los archivos del programa (con hash) se guardan al primer uso.
// - Las páginas visitadas quedan guardadas y se abren sin red.
// - Los datos (Supabase) NO se cachean acá: los formularios usan su propio
//   caché local y la cola offline (lib/offline) para guardar sin conexión.
const CACHE = "erp-shell-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE, "/manifest.json", "/icono.png"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("erp-")).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Supabase, Gemini, Meta: no se tocan (los datos no se cachean).
  if (url.origin !== self.location.origin) return;
  // La API del servidor (IA, WhatsApp) tampoco.
  if (url.pathname.startsWith("/api/")) return;

  const esAsset =
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:png|jpg|jpeg|svg|ico|webp|woff2?|ttf)$/.test(url.pathname);

  if (esAsset) {
    // Archivos del programa: primero la caché (llevan hash, no se ponen viejos).
    event.respondWith(
      caches.match(req).then(
        (cachada) =>
          cachada ||
          fetch(req).then((resp) => {
            const copia = resp.clone();
            caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
            return resp;
          })
      )
    );
    return;
  }

  // Páginas y datos de navegación: red primero; sin red, lo último guardado.
  event.respondWith(
    fetch(req)
      .then((resp) => {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
        return resp;
      })
      .catch(async () => {
        const cachada = await caches.match(req);
        if (cachada) return cachada;
        if (req.mode === "navigate") return caches.match(OFFLINE);
        return Response.error();
      })
  );
});
