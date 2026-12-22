// SERVICE WORKER: guarda la app en el celular para que abra sin internet.
// Tus datos NO están aquí: están en IndexedDB (ver db.js).
const APP = "bitacora-moto";
const VERSION = "v1"; // <-- súbelo si cambias la lista SHELL
const CACHE = `${APP}-${VERSION}`;
const FUENTES = `${APP}-fuentes`;

const SHELL = [
  "./", "styles.css", "logica.js", "catalogo.js", "db.js", "app.js", "pwa.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((n) => Promise.all(n.filter((x) => x.startsWith(`${APP}-v`) && x !== CACHE).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  );
});

// Primero la red; sin conexión, o si tarda más de 3 s, la copia guardada.
async function primeroRed(request) {
  const cache = await caches.open(CACHE);
  const red = fetch(request.url, { cache: "no-cache" }).then(async (r) => {
    if (r.ok) await cache.put(request, r.clone());
    return r;
  });
  const copia = () => cache.match(request, { ignoreSearch: true });
  const lenta = new Promise((ok) => setTimeout(ok, 3000)).then(copia);
  try {
    return (await Promise.race([red, lenta])) || (await red);
  } catch {
    return (await copia()) || Response.error();
  }
}

async function primeroCopia(request) {
  const cache = await caches.open(FUENTES);
  const copia = await cache.match(request);
  if (copia) return copia;
  const r = await fetch(request);
  if (r.ok) await cache.put(request, r.clone());
  return r;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(primeroCopia(request));
  else if (url.origin === self.location.origin) event.respondWith(primeroRed(request));
});
