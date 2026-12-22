// BASE DE DATOS: IndexedDB, que vive dentro del navegador de este dispositivo.
// Nada sale a internet. El prefijo "bitacora-moto" evita chocar con otras apps
// publicadas en el mismo usuario.github.io.
const DB = (() => {
  const TABLAS = ["motos", "registros", "plan", "documentos", "fotos"];
  let conexion = null;

  function abrir() {
    conexion ??= new Promise((ok, mal) => {
      const p = indexedDB.open("bitacora-moto", 1);
      p.onupgradeneeded = () => TABLAS.forEach((t) => p.result.createObjectStore(t, { keyPath: "id" }));
      p.onsuccess = () => ok(p.result);
      p.onerror = () => { conexion = null; mal(p.error); };
    });
    return conexion;
  }
  const esperar = (p) => new Promise((ok, mal) => { p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); });

  return {
    TABLAS,
    async todos(tabla) { return esperar((await abrir()).transaction(tabla).objectStore(tabla).getAll()); },
    async uno(tabla, id) { return esperar((await abrir()).transaction(tabla).objectStore(tabla).get(id)); },
    // Todo o nada: si algo falla, no queda guardado a medias.
    async aplicar({ guardar = [], borrar = [], vaciar = false }) {
      const tx = (await abrir()).transaction(TABLAS, "readwrite");
      const fin = new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => mal(tx.error); });
      if (vaciar) TABLAS.forEach((t) => tx.objectStore(t).clear());
      for (const [t, o] of guardar) tx.objectStore(t).put(o);
      for (const [t, id] of borrar) tx.objectStore(t).delete(id);
      return fin;
    },
  };
})();
