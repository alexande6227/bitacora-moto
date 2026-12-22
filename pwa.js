// Solo existe en HTTPS o en localhost.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((error) => {
    console.warn("No se pudo registrar el service worker:", error);
  });
}
