// LÓGICA: cálculos puros, sin pantalla ni base de datos. Por eso se pueden
// probar con Node:  node --test pruebas/
(function (raiz) {
  const LITROS_POR_GALON = 3.785411784;
  const DIA = 86400000;

  // ---------- Fechas: siempre texto "AAAA-MM-DD" en hora local ----------
  const dos = (n) => String(n).padStart(2, "0");
  const aTexto = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const hoy = () => aTexto(new Date());
  const aUTC = (f) => { const [a, m, d] = f.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const diasEntre = (a, b) => Math.round((aUTC(b) - aUTC(a)) / DIA);
  function fechaValida(f) {
    if (typeof f !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
    return new Date(aUTC(f)).toISOString().slice(0, 10) === f;
  }
  const sumarDias = (f, n) => new Date(aUTC(f) + Math.round(n) * DIA).toISOString().slice(0, 10);
  function sumarMeses(f, n) {
    const [a, m, d] = f.split("-").map(Number);
    const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)); // último día del mes destino
    return `${ultimo.getUTCFullYear()}-${dos(ultimo.getUTCMonth() + 1)}-${dos(Math.min(d, ultimo.getUTCDate()))}`;
  }

  // ---------- Números escritos a mano ----------
  // "entero": 12.345 -> 12345.  "dinero": 1.200,50 -> 1200.5.  "decimal": 2.345 -> 2.345
  function leerNumero(texto, modo) {
    let t = String(texto ?? "").replace(/[^\d.,-]/g, "");
    if (!t) return null;
    if (modo === "entero") t = t.replace(/[.,]/g, "");
    else if (t.includes(",") && t.includes(".")) {
      t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    } else if (modo === "dinero" && /^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, "");
    else t = t.replace(",", ".");
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  // ---------- Kilometraje ----------
  const tieneKm = (r) => Number.isFinite(r.km);
  const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || (a.km ?? 0) - (b.km ?? 0) || (a.creado ?? 0) - (b.creado ?? 0);
  const kmActual = (moto, regs) => regs.reduce((m, r) => (tieneKm(r) ? Math.max(m, r.km) : m), moto.kmInicial || 0);

  function lecturas(moto, regs) {
    const p = regs.filter(tieneKm).map((r) => ({ fecha: r.fecha, km: r.km }));
    if (fechaValida(moto.fechaInicial)) p.push({ fecha: moto.fechaInicial, km: moto.kmInicial || 0 });
    return p.sort(porFecha);
  }

  // Km por día según los últimos 6 meses. null si aún no hay con qué calcularlo.
  function ritmo(moto, regs, ref = hoy()) {
    const todas = lecturas(moto, regs);
    const recientes = todas.filter((p) => diasEntre(p.fecha, ref) <= 180);
    for (const p of [recientes, todas]) {
      if (p.length < 2) continue;
      const dias = diasEntre(p[0].fecha, p.at(-1).fecha);
      const km = p.at(-1).km - p[0].km;
      if (dias >= 7 && km > 0) return km / dias;
    }
    return null;
  }

  // ¿El kilometraje contradice lo ya registrado? Devuelve la lectura que choca.
  function choqueKm(moto, regs, fecha, km, idPropio) {
    const p = lecturas(moto, regs.filter((r) => r.id !== idPropio));
    return p.filter((x) => x.fecha < fecha && x.km > km).at(-1) || p.find((x) => x.fecha > fecha && x.km < km) || null;
  }

  // ---------- Plan de mantenimiento ----------
  function ultimaVez(tarea, regs) {
    const hechos = regs.filter((r) => (r.tareas || []).includes(tarea.id)).sort(porFecha);
    if (hechos.length) { const r = hechos.at(-1); return { fecha: r.fecha, km: tieneKm(r) ? r.km : null, registro: r }; }
    if (tarea.baseFecha || Number.isFinite(tarea.baseKm)) {
      return { fecha: tarea.baseFecha || null, km: Number.isFinite(tarea.baseKm) ? tarea.baseKm : null, registro: null };
    }
    return null;
  }

  function estadoTarea(tarea, regs, km, kmDia, ref = hoy()) {
    const ultimo = ultimaVez(tarea, regs);
    const e = { tarea, ultimo, venceKm: null, venceFecha: null, faltaKm: null, faltaDias: null, fechaEstimada: null, resta: 1, estado: "sindatos" };
    if (ultimo && tarea.cadaKm && ultimo.km !== null) {
      e.venceKm = ultimo.km + tarea.cadaKm;
      e.faltaKm = e.venceKm - km;
    }
    if (ultimo && tarea.cadaMeses && ultimo.fecha) {
      e.venceFecha = sumarMeses(ultimo.fecha, tarea.cadaMeses);
      e.faltaDias = diasEntre(ref, e.venceFecha);
    }
    if (e.faltaKm === null && e.faltaDias === null) return e;
    const diasTotal = tarea.cadaMeses * 30.4;
    const restaKm = e.faltaKm === null ? Infinity : e.faltaKm / tarea.cadaKm;
    const restaDias = e.faltaDias === null ? Infinity : e.faltaDias / diasTotal;
    e.resta = Math.min(restaKm, restaDias);
    const kmPronto = e.faltaKm !== null && e.faltaKm <= Math.min(500, tarea.cadaKm * 0.2);
    const diasPronto = e.faltaDias !== null && e.faltaDias <= Math.min(15, diasTotal * 0.2);
    e.estado = (e.faltaKm !== null && e.faltaKm <= 0) || (e.faltaDias !== null && e.faltaDias < 0) ? "vencido" : kmPronto || diasPronto ? "pronto" : "bien";
    // Lo que llegue primero: los km (al ritmo actual) o la fecha.
    const porKm = e.faltaKm !== null && kmDia ? sumarDias(ref, Math.min(e.faltaKm / kmDia, 36500)) : null;
    e.fechaEstimada = [porKm, e.venceFecha].filter(Boolean).sort()[0] || null;
    e.mandaKm = restaKm <= restaDias;
    return e;
  }

  const ORDEN = { vencido: 0, pronto: 1, bien: 2, sindatos: 3 };
  function estadoPlan(moto, regs, plan, ref = hoy()) {
    const km = kmActual(moto, regs), kmDia = ritmo(moto, regs, ref);
    return plan.map((t) => estadoTarea(t, regs, km, kmDia, ref))
      .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.resta - b.resta || a.tarea.nombre.localeCompare(b.tarea.nombre));
  }

  // ---------- Documentos ----------
  function estadoDocumento(doc, ref = hoy()) {
    if (!doc.vence) return { estado: "bien", faltaDias: null };
    const faltaDias = diasEntre(ref, doc.vence);
    return { faltaDias, estado: faltaDias < 0 ? "vencido" : faltaDias <= 30 ? "pronto" : "bien" };
  }
  // De cada documento solo está vigente el último; los demás son historial.
  function documentosActuales(docs) {
    const clave = (d) => (d.tipo === "Otro" ? `otro:${(d.nombre || "").trim().toLowerCase()}` : d.tipo);
    const grupos = new Map();
    for (const d of docs) { if (!grupos.has(clave(d))) grupos.set(clave(d), []); grupos.get(clave(d)).push(d); }
    const actuales = [], anteriores = [];
    for (const g of grupos.values()) {
      g.sort((a, b) => (b.vence || b.fecha || "").localeCompare(a.vence || a.fecha || "") || (b.creado ?? 0) - (a.creado ?? 0));
      actuales.push(g[0]); anteriores.push(...g.slice(1));
    }
    actuales.sort((a, b) => (a.vence || "9999").localeCompare(b.vence || "9999"));
    return { actuales, anteriores };
  }

  // ---------- Consumo: solo es exacto de tanque lleno a tanque lleno ----------
  function consumos(regs) {
    const salida = [];
    let inicio = null, litros = 0;
    for (const r of regs.filter((x) => x.tipo === "gasolina" && tieneKm(x)).sort((a, b) => a.km - b.km || porFecha(a, b))) {
      const d = r.datos || {};
      if (d.perdido) { inicio = null; litros = 0; }
      if (!inicio) { if (d.lleno) inicio = r; litros = 0; continue; }
      if (!d.litros) { inicio = d.lleno ? r : null; litros = 0; continue; }
      litros += d.litros;
      if (!d.lleno) continue;
      const km = r.km - inicio.km;
      if (km > 0) salida.push({ id: r.id, fecha: r.fecha, km, litros, kmPorLitro: km / litros });
      inicio = r; litros = 0;
    }
    return salida;
  }
  function consumoMedio(lista) {
    const l = lista.reduce((s, c) => s + c.litros, 0);
    return l ? lista.reduce((s, c) => s + c.km, 0) / l : null;
  }

  // ---------- Vida de las llantas ----------
  function vidaLlantas(regs, km) {
    const vida = (pos) => {
      const puestas = regs.filter((r) => r.tipo === "llantas" && r.datos?.accion === "Llanta nueva" && [pos, "Ambas"].includes(r.datos.posicion)).sort(porFecha);
      return puestas.map((r, i) => {
        const sig = puestas[i + 1];
        const hasta = sig ? sig.km : km;
        return { registro: r, actual: !sig, desdeKm: r.km, hastaKm: hasta, hastaFecha: sig?.fecha || null, recorrido: Math.max(0, hasta - r.km) };
      }).reverse();
    };
    return { Delantera: vida("Delantera"), Trasera: vida("Trasera") };
  }

  // ---------- Gastos ----------
  function gastos(moto, regs, docs, desde = null) {
    const dentro = (f) => !desde || f >= desde;
    const movs = [
      ...regs.map((r) => ({ fecha: r.fecha, costo: r.costo, cat: r.tipo })),
      ...docs.map((d) => ({ fecha: d.fecha || d.vence, costo: d.costo, cat: "documentos" })),
    ].filter((m) => m.costo > 0 && m.fecha && dentro(m.fecha));
    const porCategoria = {}, porMes = {};
    let total = 0;
    for (const m of movs) {
      total += m.costo;
      porCategoria[m.cat] = (porCategoria[m.cat] || 0) + m.costo;
      porMes[m.fecha.slice(0, 7)] = (porMes[m.fecha.slice(0, 7)] || 0) + m.costo;
    }
    const p = lecturas(moto, regs);
    const previa = desde ? p.filter((x) => x.fecha <= desde).at(-1) : null;
    const inicio = previa || p[0];
    const km = p.length ? Math.max(0, kmActual(moto, regs) - inicio.km) : 0;
    return { total, km, porKm: km > 0 ? total / km : null, porMes, porCategoria: Object.entries(porCategoria).sort((a, b) => b[1] - a[1]) };
  }
  const ultimosMeses = (n, ref = hoy()) => Array.from({ length: n }, (_, i) => sumarMeses(`${ref.slice(0, 7)}-01`, i - n + 1).slice(0, 7));

  // ---------- Respaldo: revisa un archivo antes de dejarlo entrar ----------
  function revisarRespaldo(o) {
    if (!o || o.app !== "bitacora-moto" || !Array.isArray(o.motos)) throw new Error("Este archivo no es un respaldo de la bitácora.");
    if (o.version > 1) throw new Error("El respaldo es de una versión más nueva. Actualiza la app y vuelve a intentar.");
    const texto = (v, max = 4000) => (typeof v === "string" ? v.slice(0, max) : "");
    const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
    const id = (v) => typeof v === "string" && /^[\w-]{1,64}$/.test(v);
    const fecha = (v) => (fechaValida(v) ? v : "");
    const lista = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
    const ids = (v) => (Array.isArray(v) ? v.filter(id) : []);
    const datos = (d) => Object.fromEntries(Object.entries(d && typeof d === "object" ? d : {}).flatMap(([k, v]) => {
      if (!/^\w{1,40}$/.test(k)) return [];
      if (Array.isArray(v)) return [[k, v.map((x) => texto(x)).filter(Boolean)]];
      if (typeof v === "string") return [[k, texto(v)]];
      if (typeof v === "boolean" || num(v) !== null) return [[k, v]];
      return [];
    }));
    const motos = lista(o.motos).filter((m) => id(m.id) && texto(m.nombre)).map((m) => ({
      id: m.id, nombre: texto(m.nombre, 80), marca: texto(m.marca, 80), modelo: texto(m.modelo, 80), anio: texto(m.anio, 10), placa: texto(m.placa, 20),
      color: texto(m.color, 40), vin: texto(m.vin, 60), motor: texto(m.motor, 60), presionDel: texto(m.presionDel, 20), presionTra: texto(m.presionTra, 20), notas: texto(m.notas),
      kmInicial: num(m.kmInicial) || 0, fechaInicial: fecha(m.fechaInicial) || hoy(), creado: num(m.creado) || 0,
    }));
    const existe = new Set(motos.map((m) => m.id));
    const suyos = (v) => lista(v).filter((x) => id(x.id) && existe.has(x.motoId));
    if (!motos.length) throw new Error("El respaldo no tiene ninguna moto.");
    return {
      motos,
      registros: suyos(o.registros).filter((r) => fechaValida(r.fecha) && /^\w+$/.test(r.tipo) && num(r.km) !== null).map((r) => ({
        id: r.id, motoId: r.motoId, tipo: r.tipo, fecha: r.fecha, km: r.km, costo: num(r.costo), taller: texto(r.taller, 120), notas: texto(r.notas),
        datos: datos(r.datos), tareas: ids(r.tareas), fotos: ids(r.fotos), creado: num(r.creado) || 0,
      })),
      plan: suyos(o.plan).filter((t) => texto(t.nombre)).map((t) => ({
        id: t.id, motoId: t.motoId, clave: texto(t.clave, 40), nombre: texto(t.nombre, 120), cadaKm: num(t.cadaKm), cadaMeses: num(t.cadaMeses), baseKm: num(t.baseKm), baseFecha: fecha(t.baseFecha),
      })),
      documentos: suyos(o.documentos).filter((d) => texto(d.tipo)).map((d) => ({
        id: d.id, motoId: d.motoId, tipo: texto(d.tipo, 60), nombre: texto(d.nombre, 120), numero: texto(d.numero, 60), entidad: texto(d.entidad, 120), fecha: fecha(d.fecha), vence: fecha(d.vence),
        costo: num(d.costo), notas: texto(d.notas), fotos: ids(d.fotos), creado: num(d.creado) || 0,
      })),
      fotos: suyos(o.fotos).filter((f) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f.data || "")),
      ajustes: {
        moneda: /^[A-Z]{3}$/.test(o.ajustes?.moneda) ? o.ajustes.moneda : "COP",
        volumen: o.ajustes?.volumen === "litro" ? "litro" : "galon",
      },
    };
  }

  const Logica = {
    LITROS_POR_GALON, hoy, fechaValida, diasEntre, sumarDias, sumarMeses, leerNumero, porFecha, kmActual, ritmo, choqueKm, ultimaVez,
    estadoTarea, estadoPlan, estadoDocumento, documentosActuales, consumos, consumoMedio, vidaLlantas, gastos, ultimosMeses, revisarRespaldo,
  };
  if (typeof module !== "undefined") module.exports = Logica; else raiz.Logica = Logica;
})(typeof self !== "undefined" ? self : globalThis);
