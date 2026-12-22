// APP: pantallas y acciones. Cada pantalla es una dirección (#/plan, #/nuevo/aceite)
// para que el botón "atrás" del celular funcione.
const $ = (s, en = document) => en.querySelector(s);
const $$ = (s, en = document) => [...en.querySelectorAll(s)];
const L = Logica;
const vista = $("#vista"), barra = $("#barra"), dialogo = $("#dialogo");
const E = { motos: [], registros: [], plan: [], documentos: [], motoId: null, ajustes: null };

// ---------- Utilidades ----------
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nuevoId = () => crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const num = (n, dec = 0) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: dec }).format(n);
const km = (n) => `${num(n)} km`;
const dinero = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: E.ajustes.moneda, currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: ["COP", "CLP"].includes(E.ajustes.moneda) ? 0 : 2 }).format(n);
const fecha = (f, conAnio = true) => new Date(`${f}T12:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short", ...(conAnio && { year: "numeric" }) }).replace(/ de /g, " ").replace(/\./g, "");
const esGalon = () => E.ajustes.volumen === "galon";
const unidadVol = () => (esGalon() ? "gal" : "L");
const volumen = (litros) => `${num(esGalon() ? litros / L.LITROS_POR_GALON : litros, 2)} ${unidadVol()}`;
const rendimiento = (kmL) => `${num(esGalon() ? kmL * L.LITROS_POR_GALON : kmL, 1)} km/${unidadVol()}`;
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;

const AJUSTES = "bitacora-moto:ajustes";
function leerAjustes() {
  const base = { moneda: "COP", volumen: "galon", motoId: null, respaldo: null, cambios: 0 };
  try { return { ...base, ...JSON.parse(localStorage.getItem(AJUSTES)) }; } catch { return base; }
}
const guardarAjustes = (c) => { Object.assign(E.ajustes, c); localStorage.setItem(AJUSTES, JSON.stringify(E.ajustes)); };

let relojAviso;
function avisar(texto) {
  const a = $("#aviso"); a.textContent = texto; a.classList.add("ver");
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove("ver"), 3500);
}
function confirmar(titulo, texto, boton) {
  dialogo.className = "";
  dialogo.innerHTML = `<form method="dialog"><h2>${esc(titulo)}</h2><p>${esc(texto)}</p><div class="fila"><button class="boton" value="no">Cancelar</button><button class="boton peligro" value="si">${esc(boton)}</button></div></form>`;
  dialogo.returnValue = "no"; dialogo.showModal();
  return new Promise((ok) => dialogo.addEventListener("close", () => ok(dialogo.returnValue === "si"), { once: true }));
}

// ---------- Datos ----------
async function cargar() {
  [E.motos, E.registros, E.plan, E.documentos] = await Promise.all(["motos", "registros", "plan", "documentos"].map(DB.todos));
  E.motos.sort((a, b) => a.creado - b.creado);
  E.motoId = E.motos.some((m) => m.id === E.ajustes.motoId) ? E.ajustes.motoId : E.motos[0]?.id || null;
}
async function cambiar(cambio) {
  await DB.aplicar(cambio);
  guardarAjustes({ cambios: E.ajustes.cambios + 1 });
  navigator.storage?.persist?.().catch(() => {}); // pide que el navegador no borre los datos
  await cargar();
}
const moto = () => E.motos.find((m) => m.id === E.motoId);
const deMoto = (t) => E[t].filter((x) => x.motoId === E.motoId);
const regs = () => deMoto("registros");
const kmHoy = () => L.kmActual(moto(), regs());
const recientes = () => regs().sort((a, b) => L.porFecha(b, a));
const planHoy = () => L.estadoPlan(moto(), regs(), deMoto("plan"));
const ir = (ruta, reemplazar = true) => { if (location.hash === ruta) pintar(); else if (reemplazar) location.replace(ruta); else location.hash = ruta; };

// ---------- Piezas ----------
const ESTADO = { vencido: "Vencido", pronto: "Pronto", bien: "Al día", sindatos: "Sin datos" };
const etiqueta = (e) => `<span class="etiqueta ${e}">${ESTADO[e]}</span>`;
const titulo = (t, volver, extra = "") => `<header class="titulo">${volver ? `<a class="volver" href="${volver}" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></a>` : ""}<h1>${esc(t)}</h1>${extra}</header>`;
const resumen = (r) => (TIPOS[r.tipo]?.resumen(r.datos || {}) || []).filter(Boolean).join(" · ");
const nombreTipo = (t) => TIPOS[t]?.nombre || t;

function filaRegistro(r) {
  return `<li><a class="item" href="#/registro/${esc(r.id)}"><span class="icono">${ICONOS[r.tipo] || ICONOS.otro}</span>
    <span class="cuerpo"><b>${esc(nombreTipo(r.tipo))}</b><small>${esc(resumen(r)) || "Sin detalle"}</small></span>
    <span class="lado"><b>${km(r.km)}</b><small>${fecha(r.fecha)}</small></span></a></li>`;
}
function textoFalta(e) {
  const p = [];
  if (e.faltaKm !== null) p.push(e.faltaKm > 0 ? `en ${km(e.faltaKm)}` : e.faltaKm === 0 ? "toca ya" : `pasado ${km(-e.faltaKm)}`);
  if (e.faltaDias !== null) p.push(e.faltaDias > 0 ? `${e.faltaKm !== null ? "o antes del" : "el"} ${fecha(e.venceFecha)}` : e.faltaDias === 0 ? "vence hoy" : `venció el ${fecha(e.venceFecha)}`);
  return p.join(" · ");
}
// En la vía solo se muestra lo que va a pasar primero: los km o la fecha.
function textoParada(e) {
  if (e.estado === "vencido") return textoFalta({ ...e, ...(e.faltaKm > 0 && { faltaKm: null }), ...(e.faltaDias >= 0 && { faltaDias: null }) });
  if (e.mandaKm) return `En ${km(e.faltaKm)}${e.fechaEstimada ? `, cerca del ${fecha(e.fechaEstimada, false)}` : ""}`;
  return e.faltaDias ? `En ${plural(e.faltaDias, "día", "días")}` : "Vence hoy";
}
const cadencia = (t) => [t.cadaKm && km(t.cadaKm), t.cadaMeses && plural(t.cadaMeses, "mes", "meses")].filter(Boolean).join(" o ") || "sin intervalo";
const textoDoc = (d) => { const e = L.estadoDocumento(d); return !d.vence ? "Sin vencimiento" : e.faltaDias < 0 ? `Venció el ${fecha(d.vence)}` : e.faltaDias === 0 ? "Vence hoy" : `Vence el ${fecha(d.vence)} · ${plural(e.faltaDias, "día", "días")}`; };
const nombreDoc = (d) => (d.tipo === "Otro" && d.nombre) || d.tipo;

// ---------- Inicio ----------
function pantallaInicio() {
  const m = moto(), k = kmHoy(), plan = planHoy(), rit = L.ritmo(m, regs());
  const vencidos = plan.filter((e) => e.estado === "vencido").length, prontos = plan.filter((e) => e.estado === "pronto").length;
  const sinDatos = plan.filter((e) => e.estado === "sindatos").length;
  const docs = L.documentosActuales(deMoto("documentos")).actuales;
  const docsAlerta = docs.filter((d) => L.estadoDocumento(d).estado !== "bien");
  const paradas = plan.filter((e) => e.estado !== "sindatos").slice(0, 5);
  const digitos = String(k).padStart(6, "0"), ceros = digitos.length - String(k).length;
  const ultimaLectura = recientes()[0];
  const respaldoViejo = E.ajustes.cambios >= 10 && (!E.ajustes.respaldo || L.diasEntre(E.ajustes.respaldo, L.hoy()) > 30);

  const parada = (e) => `<li class="parada ${e.estado}"><a href="#/tarea/${esc(e.tarea.id)}">
      <span class="poste">${e.mandaKm ? num(e.venceKm) : fecha(e.venceFecha, false)}</span>
      <span class="cuerpo"><b>${esc(e.tarea.nombre)}</b><small>${textoParada(e)}</small></span></a></li>`;
  const aqui = `<li class="aqui"><span class="poste">${num(k)}</span><span>Vas aquí</span></li>`;

  return `
  <section class="tablero">
    <div class="quien">${E.motos.length > 1 ? `<label class="oculto" for="cual">Moto</label><select id="cual" data-cambio="moto">${E.motos.map((x) => `<option value="${esc(x.id)}"${x.id === m.id ? " selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select>` : `<h1>${esc(m.nombre)}</h1>`}${m.placa ? `<span class="placa">${esc(m.placa)}</span>` : ""}</div>
    <a class="odometro" href="#/nuevo/kilometraje" aria-label="${km(k)}. Actualizar kilometraje">${[...digitos].map((d, i) => `<span class="${i < ceros ? "cero" : ""}">${d}</span>`).join("")}<em>km</em></a>
    <div class="bajo"><small>${ultimaLectura ? `Última lectura: ${fecha(ultimaLectura.fecha)}` : "Aún sin registros"}${rit ? `<br>Ritmo: ${num(rit, rit < 10 ? 1 : 0)} km por día` : ""}</small><a class="boton amarillo chico" href="#/nuevo/kilometraje">Actualizar</a></div>
  </section>
  ${docsAlerta.map((d) => `<a class="alerta ${L.estadoDocumento(d).estado}" href="#/documento/${esc(d.id)}"><span class="icono">${ICONOS.documentos}</span><span><b>${esc(nombreDoc(d))}</b><small>${textoDoc(d)}</small></span></a>`).join("")}
  ${respaldoViejo ? `<a class="alerta" href="#/respaldo"><span class="icono">${ICONOS.otro}</span><span><b>Haz un respaldo</b><small>Tus datos solo están en este dispositivo.</small></span></a>` : ""}
  <section><div class="cab"><h2>Lo que viene</h2><span>${[vencidos && plural(vencidos, "vencido", "vencidos"), prontos && `${num(prontos)} pronto`].filter(Boolean).join(", ") || (paradas.length && !sinDatos ? "todo al día" : "")}</span></div>
    ${paradas.length ? `<ol class="via">${paradas.filter((e) => e.estado === "vencido").map(parada).join("")}${aqui}${paradas.filter((e) => e.estado !== "vencido").map(parada).join("")}</ol>` : ""}
    ${sinDatos ? `<a class="nota" href="#/plan">${paradas.length ? "" : "Para avisarte qué toca, la app necesita saber cuándo se hizo cada cosa. "}Faltan datos de ${plural(sinDatos, "tarea", "tareas")} del plan. <u>Completar</u></a>` : ""}
  </section>
  ${puestoEnLaMoto(k)}
  <section><div class="cab"><h2>Últimos registros</h2><a href="#/historial">Ver todos</a></div>
    ${regs().length ? `<ul class="lista">${recientes().slice(0, 4).map(filaRegistro).join("")}</ul>` : `<p class="nota">Registra lo primero que recuerdes, por ejemplo el último cambio de aceite. Puedes poner fechas pasadas.</p><a class="boton" href="#/nuevo">Registrar algo</a>`}
  </section>`;
}

// Qué lleva montado la moto ahora y cuánto ha rodado.
function puestoEnLaMoto(k) {
  const todos = recientes(), ll = L.vidaLlantas(regs(), k);
  const ultimo = (tipo, si = () => true) => todos.find((r) => r.tipo === tipo && si(r.datos || {}));
  const dl = (v) => v[0]?.registro;
  const cosas = [
    ["Aceite", ultimo("aceite"), (d) => [d.marca, d.referencia, d.viscosidad]],
    ["Llanta delantera", dl(ll.Delantera), (d) => [d.marca, d.modelo, d.medidaDel]],
    ["Llanta trasera", dl(ll.Trasera), (d) => [d.marca, d.modelo, d.medidaTra]],
    ["Kit de arrastre", ultimo("cadena", (d) => d.acciones?.includes("Kit de arrastre nuevo")), (d) => [d.kit]],
    ["Pastillas delanteras", ultimo("frenos", (d) => d.acciones?.includes("Pastillas delanteras")), (d) => [d.producto]],
    ["Pastillas traseras", ultimo("frenos", (d) => d.acciones?.includes("Pastillas traseras")), (d) => [d.producto]],
    ["Batería", ultimo("bateria", (d) => d.accion === "Batería nueva"), (d) => [d.marca]],
  ].filter((c) => c[1]);
  if (!cosas.length) return "";
  return `<section><div class="cab"><h2>Lo que lleva puesto</h2></div><ul class="lista">${cosas.map(([n, r, f]) => `<li><a class="item" href="#/registro/${esc(r.id)}"><span class="cuerpo"><b>${n}</b><small>${esc(f(r.datos).filter(Boolean).join(" ")) || "Sin marca anotada"}</small></span><span class="lado"><b>${km(Math.max(0, k - r.km))}</b><small>desde ${fecha(r.fecha)}</small></span></a></li>`).join("")}</ul></section>`;
}

// ---------- Historial ----------
const filtro = { tipo: "", texto: "" };
function listaHistorial() {
  const q = filtro.texto.trim().toLowerCase();
  const lista = recientes().filter((r) => (!filtro.tipo || r.tipo === filtro.tipo) && (!q || [nombreTipo(r.tipo), r.taller, r.notas, r.km, ...Object.values(r.datos || {}).flat()].join(" ").toLowerCase().includes(q)));
  if (!lista.length) return `<p class="nota">${regs().length ? "Nada coincide con esa búsqueda." : "Aquí quedará todo lo que le hagas a la moto."}</p>`;
  const total = lista.reduce((s, r) => s + (r.costo || 0), 0);
  let anio = "", html = `<p class="cuenta">${plural(lista.length, "registro", "registros")}${total ? ` · ${dinero(total)}` : ""}</p>`;
  for (const r of lista) {
    if (r.fecha.slice(0, 4) !== anio) { html += `${anio ? "</ul>" : ""}<h2 class="anio">${(anio = r.fecha.slice(0, 4))}</h2><ul class="lista">`; }
    html += filaRegistro(r);
  }
  return `${html}</ul>`;
}
function pantallaHistorial() {
  const usados = Object.keys(TIPOS).filter((t) => regs().some((r) => r.tipo === t));
  if (!usados.includes(filtro.tipo)) filtro.tipo = "";
  return `${titulo("Historial")}<label class="oculto" for="buscar">Buscar</label><input id="buscar" type="search" placeholder="Buscar marca, taller, nota" value="${esc(filtro.texto)}">
  <div class="chips deslizar" role="group" aria-label="Filtrar por tipo">${["", ...usados].map((t) => `<button type="button" class="chip" data-accion="filtrar" data-tipo="${t}" aria-pressed="${filtro.tipo === t}">${t ? TIPOS[t].corto : "Todo"}</button>`).join("")}</div>
  <div id="resultados">${listaHistorial()}</div>`;
}

function valorCampo(c, v) {
  if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return "";
  if (c.tipo === "si") return v ? "Sí" : "No";
  if (c.tipo === "volumen") return volumen(v);
  return Array.isArray(v) ? v.join(", ") : typeof v === "number" ? num(v, 2) : v;
}
function ficha(pares) {
  return `<dl class="ficha">${pares.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
}
function pantallaRegistro(id) {
  const r = regs().find((x) => x.id === id);
  if (!r) return noExiste();
  const tareas = deMoto("plan").filter((t) => r.tareas?.includes(t.id)).map((t) => t.nombre);
  const consumo = L.consumos(regs()).find((c) => c.id === r.id);
  return `${titulo(nombreTipo(r.tipo), "#/historial")}
  ${ficha([["Fecha", fecha(r.fecha)], ["Kilometraje", km(r.km)], ...(TIPOS[r.tipo]?.campos || []).map((c) => [c.label, valorCampo(c, r.datos?.[c.k])]),
    ["Consumo", consumo && `${rendimiento(consumo.kmPorLitro)} en ${km(consumo.km)}`], ["Costo", r.costo && dinero(r.costo)], ["Taller o quién lo hizo", r.taller], ["Cuenta en el plan como", tareas.join(", ")], ["Notas", r.notas]])}
  ${galeria(r.fotos)}
  <div class="fila"><a class="boton" href="#/editar/${esc(r.id)}">Editar</a><button class="boton borrar" data-accion="borrar-registro" data-id="${esc(r.id)}">Borrar</button></div>`;
}
const noExiste = () => `${titulo("No está", "#/")}<p class="nota">Este dato ya no existe o es de otra moto.</p>`;

// ---------- Fotos ----------
let urls = [];
const galeria = (ids) => (ids?.length ? `<div class="fotos" data-fotos="${esc(ids.join(" "))}"></div>` : "");
async function cargarFotos() {
  for (const caja of $$("[data-fotos]")) {
    for (const id of caja.dataset.fotos.split(" ")) {
      const f = await DB.uno("fotos", id).catch(() => null);
      if (!f || !caja.isConnected) continue;
      const url = URL.createObjectURL(f.blob); urls.push(url);
      caja.insertAdjacentHTML("beforeend", `<button type="button" data-accion="ver-foto" data-url="${url}"><img src="${url}" alt="Foto adjunta"></button>`);
    }
  }
}
async function reducirFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * escala); c.height = Math.round(img.naturalHeight * escala);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("foto"))), "image/jpeg", 0.8));
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Formularios ----------
// F guarda lo que se está llenando en la pantalla actual.
let F = null;
const campo = (id, label, control, ayuda = "") => `<div class="campo" data-campo="${id}"><label for="c-${id}">${esc(label)}</label>${control}${ayuda ? `<small>${esc(ayuda)}</small>` : ""}</div>`;
const entrada = (id, label, valor = "", attrs = "", ayuda = "") => campo(id, label, `<input id="c-${id}" name="${id}" value="${esc(valor)}" autocomplete="off" ${attrs}>`, ayuda);
const area = (id, label, valor = "") => campo(id, label, `<textarea id="c-${id}" name="${id}" rows="3">${esc(valor)}</textarea>`);
const chips = (id, label, ops, elegidas, varias) => `<fieldset class="campo" data-campo="${id}"><legend>${esc(label)}</legend><div class="chips">${ops.map((o) => `<button type="button" class="chip" data-accion="chip" data-k="${id}" data-v="${esc(o)}" ${varias ? 'data-varias="1"' : ""} aria-pressed="${elegidas.includes(o)}">${esc(o)}</button>`).join("")}</div></fieldset>`;
const casilla = (id, label, v) => `<div class="campo" data-campo="${id}"><label class="casilla"><input type="checkbox" name="${id}"${v ? " checked" : ""}><span>${esc(label)}</span></label></div>`;
const NUMERO = 'inputmode="numeric" data-miles="entero"', DINERO = 'inputmode="decimal" data-miles="dinero"';
const enMiles = (n, dec = 2) => (Number.isFinite(n) ? num(n, dec) : "");
const campoFotos = () => `<div class="campo"><span class="rotulo">Fotos (factura, repuesto)</span><div class="fotos" id="fotos-form"></div><label class="boton chico"><input class="oculto" type="file" accept="image/*" multiple data-cambio="fotos">Agregar foto</label></div>`;

function campoDe(c, d) {
  const v = d[c.k];
  if (c.tipo === "una") return chips(c.k, c.label, c.opciones, v ? [v] : []);
  if (c.tipo === "varias") return chips(c.k, c.label, c.opciones, v || [], true);
  if (c.tipo === "si") return casilla(c.k, c.label, v);
  if (c.tipo === "largo") return area(c.k, c.label, v);
  if (c.tipo === "volumen") return entrada(c.k, `${c.label} (${esGalon() ? "galones" : "litros"})`, Number.isFinite(v) ? num(esGalon() ? v / L.LITROS_POR_GALON : v, 3) : "", 'inputmode="decimal"');
  if (c.tipo === "decimal") return entrada(c.k, c.label, Number.isFinite(v) ? num(v, 3) : "", 'inputmode="decimal"');
  const usadas = E.registros.filter((r) => r.tipo === F.tipo).map((r) => r.datos?.[c.k]).filter((x) => typeof x === "string" && x);
  const lista = [...new Set([...usadas, ...(c.sugerencias || [])])];
  return entrada(c.k, c.label, v, `${c.pista ? `placeholder="${esc(c.pista)}"` : ""} ${lista.length ? `list="l-${c.k}"` : ""}`) + (lista.length ? `<datalist id="l-${c.k}">${lista.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>` : "");
}

function pantallaElegir() {
  return `${titulo("¿Qué vas a registrar?", "#/")}<ul class="tipos">${["gasolina", "kilometraje", ...Object.keys(TIPOS).filter((t) => !["gasolina", "kilometraje"].includes(t))].map((t) => `<li><a href="#/nuevo/${t}"><span class="icono">${ICONOS[t]}</span>${TIPOS[t].nombre}</a></li>`).join("")}</ul>`;
}

function pantallaFormulario(tipo, reg, tareaId) {
  const T = TIPOS[tipo];
  if (!T) return noExiste();
  const plan = deMoto("plan");
  const tarea = plan.find((t) => t.id === tareaId);
  const datos = reg ? structuredClone(reg.datos || {}) : { ...Object.fromEntries(T.campos.filter((c) => c.defecto !== undefined).map((c) => [c.k, c.defecto])), ...(tarea && FORMULARIO_DE[tarea.clave]?.[1]), ...(tarea && tipo === "mantenimiento" && { trabajo: tarea.nombre }) };
  F = { que: "registro", tipo, reg, datos, manual: {}, fotos: (reg?.fotos || []).map((id) => ({ id })), aceptado: null };
  if (reg) { const auto = tareasAuto(); for (const t of plan) if (reg.tareas?.includes(t.id) !== auto.has(t.id)) F.manual[t.id] = !!reg.tareas?.includes(t.id); }
  if (tarea) F.manual[tarea.id] = true;
  const previo = !reg && T.campos.length && recientes().find((r) => r.tipo === tipo);
  const conPlan = !["gasolina", "kilometraje", "lavado", "otro", "accesorio"].includes(tipo) && plan.length;
  return `${titulo(reg ? `Editar: ${T.nombre}` : T.nombre, reg ? `#/registro/${esc(reg.id)}` : "#/nuevo")}
  <form data-form="registro" novalidate>
    ${previo ? `<button type="button" class="boton repetir" data-accion="repetir" data-id="${esc(previo.id)}">Usar lo mismo de la última vez<small>${esc(resumen(previo))}</small></button>` : ""}
    <div class="par">${entrada("km", "Kilometraje", reg ? num(reg.km) : "", `${NUMERO} required placeholder="${num(kmHoy())}"`)}${entrada("fecha", "Fecha", reg?.fecha || L.hoy(), `type="date" required max="${L.hoy()}"`)}</div>
    <div id="propios">${T.campos.map((c) => campoDe(c, datos)).join("")}</div>
    ${T.sinCosto ? "" : entrada("costo", `Costo total (${E.ajustes.moneda})`, enMiles(reg?.costo), DINERO)}
    ${T.sinTaller ? "" : entrada("taller", "Taller o quién lo hizo", reg?.taller, 'list="l-taller"') + `<datalist id="l-taller">${[...new Set(["Yo mismo", ...E.registros.map((r) => r.taller).filter(Boolean)])].map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`}
    ${conPlan ? `<fieldset class="campo"><legend>Reinicia el conteo de</legend><div class="chips" id="tareas"></div></fieldset>` : ""}
    ${area("notas", "Notas", reg?.notas)}
    ${tipo === "kilometraje" ? "" : campoFotos()}
    <p class="error" id="error" role="alert" hidden></p>
    <button class="boton amarillo grande">Guardar</button>
  </form>`;
}
function tareasAuto() {
  const claves = new Set(TIPOS[F.tipo].tareas(F.datos).filter(Boolean));
  return new Set(deMoto("plan").filter((t) => t.clave && claves.has(t.clave)).map((t) => t.id));
}
const tareasElegidas = () => { const auto = tareasAuto(); return deMoto("plan").filter((t) => F.manual[t.id] ?? auto.has(t.id)).map((t) => t.id); };

// Lee los campos propios del tipo, muestra solo los que aplican y marca las tareas.
function sincronizar() {
  if (F?.que !== "registro") return;
  const form = $("form", vista);
  for (const c of TIPOS[F.tipo].campos) {
    const el = form.elements[c.k];
    if (el && c.tipo === "si") F.datos[c.k] = el.checked;
    else if (el && c.tipo === "volumen") { const n = L.leerNumero(el.value, "decimal"); F.datos[c.k] = n === null ? null : esGalon() ? n * L.LITROS_POR_GALON : n; }
    else if (el && c.tipo === "decimal") F.datos[c.k] = L.leerNumero(el.value, "decimal");
    else if (el) F.datos[c.k] = el.value.trim();
  }
  for (const c of TIPOS[F.tipo].campos) $(`[data-campo="${c.k}"]`, form).hidden = !!c.si && !c.si(F.datos);
  const caja = $("#tareas");
  if (caja) {
    const si = new Set(tareasElegidas());
    caja.innerHTML = deMoto("plan").map((t) => `<button type="button" class="chip" data-accion="tarea" data-id="${esc(t.id)}" aria-pressed="${si.has(t.id)}">${esc(t.nombre)}</button>`).join("");
  }
}
async function pintarFotosForm() {
  const caja = $("#fotos-form"); if (!caja) return;
  const trozos = [];
  for (const f of F.fotos) {
    f.blob ??= (await DB.uno("fotos", f.id))?.blob;
    if (!f.blob) continue;
    if (!f.url) urls.push((f.url = URL.createObjectURL(f.blob)));
    trozos.push(`<button type="button" data-accion="quitar-foto" data-id="${esc(f.id)}" aria-label="Quitar foto"><img src="${f.url}" alt=""><span>Quitar</span></button>`);
  }
  if (caja.isConnected) caja.innerHTML = trozos.join("");
}
function cambiosFotos(antes = []) {
  const quedan = new Set(F.fotos.map((f) => f.id));
  return { guardar: F.fotos.filter((f) => f.nueva).map((f) => ["fotos", { id: f.id, motoId: E.motoId, blob: f.blob }]), borrar: antes.filter((id) => !quedan.has(id)).map((id) => ["fotos", id]) };
}
function fallo(texto, id) {
  const e = $("#error"); e.textContent = texto; e.hidden = false;
  const el = id && $(`#c-${id}`); if (el) el.focus(); else e.scrollIntoView({ block: "center" });
  return false;
}

const GUARDAR = {
  async registro(f) {
    sincronizar();
    const kmN = L.leerNumero(f.km.value, "entero"), dia = f.fecha.value;
    if (kmN === null) return fallo("Escribe el kilometraje. Si no lo recuerdas, uno aproximado sirve.", "km");
    if (!L.fechaValida(dia) || dia > L.hoy()) return fallo("Elige una fecha que no sea futura.", "fecha");
    for (const c of TIPOS[F.tipo].campos) {
      const v = F.datos[c.k];
      if (c.obligatorio && (Array.isArray(v) ? !v.length : !v)) return fallo(`Falta: ${c.label.toLowerCase()}.`, c.k);
    }
    const choque = L.choqueKm(moto(), regs(), dia, kmN, F.reg?.id);
    if (choque && F.aceptado !== `${kmN}|${dia}`) {
      F.aceptado = `${kmN}|${dia}`;
      return fallo(`No cuadra: el ${fecha(choque.fecha)} la moto tenía ${km(choque.km)}. Corrige el dato, o toca Guardar otra vez si está bien.`);
    }
    const datos = Object.fromEntries(TIPOS[F.tipo].campos.filter((c) => !c.si || c.si(F.datos)).map((c) => [c.k, F.datos[c.k]]).filter(([, v]) => v !== "" && v !== null && v !== undefined));
    const fotos = cambiosFotos(F.reg?.fotos);
    const r = { id: F.reg?.id || nuevoId(), motoId: E.motoId, tipo: F.tipo, fecha: dia, km: kmN, costo: f.costo ? L.leerNumero(f.costo.value, "dinero") : null, taller: f.taller?.value.trim() || "", notas: f.notas.value.trim(), datos, tareas: $("#tareas") ? tareasElegidas() : [], fotos: F.fotos.map((x) => x.id), creado: F.reg?.creado || Date.now() };
    await cambiar({ guardar: [["registros", r], ...fotos.guardar], borrar: fotos.borrar });
    avisar("Guardado"); ir(F.tipo === "kilometraje" && !F.reg ? "#/" : `#/registro/${r.id}`);
  },
  async tarea(f) {
    const nombre = f.nombre.value.trim(), cadaKm = L.leerNumero(f.cadaKm.value, "entero") || null, cadaMeses = L.leerNumero(f.cadaMeses.value, "entero") || null;
    if (!nombre) return fallo("Ponle nombre a la tarea.", "nombre");
    if (!cadaKm && !cadaMeses) return fallo("Indica cada cuántos kilómetros o cada cuántos meses toca.", "cadaKm");
    const t = { ...(F.tarea || { id: nuevoId(), motoId: E.motoId, clave: "", baseKm: null, baseFecha: "" }), nombre, cadaKm, cadaMeses };
    if (f.baseKm) { t.baseKm = L.leerNumero(f.baseKm.value, "entero"); t.baseFecha = f.baseFecha.value; }
    if (t.baseFecha > L.hoy()) return fallo("La última vez no puede ser una fecha futura.", "baseFecha");
    if (t.baseKm !== null && t.baseKm > kmHoy()) return fallo(`La moto tiene ${km(kmHoy())}; la última vez no pudo ser después.`, "baseKm");
    await cambiar({ guardar: [["plan", t]] });
    avisar("Guardado"); ir("#/plan");
  },
  async documento(f) {
    const d = { ...(F.doc || { id: nuevoId(), motoId: E.motoId, creado: Date.now() }), tipo: f.tipo.value, nombre: f.nombre.value.trim(), numero: f.numero.value.trim(), entidad: f.entidad.value.trim(), fecha: f.fecha.value, vence: f.vence.value, costo: L.leerNumero(f.costo.value, "dinero"), notas: f.notas.value.trim() };
    if (d.tipo === "Otro" && !d.nombre) return fallo("Escribe qué documento es.", "nombre");
    if (!d.vence && !d.fecha) return fallo("Pon al menos la fecha de vencimiento o la de expedición.", "vence");
    if (d.vence && d.fecha && d.vence < d.fecha) return fallo("El vencimiento no puede ser antes de la expedición.", "vence");
    const fotos = cambiosFotos(F.doc?.fotos);
    d.fotos = F.fotos.map((x) => x.id);
    await cambiar({ guardar: [["documentos", d], ...fotos.guardar], borrar: fotos.borrar });
    avisar("Guardado"); ir("#/documentos");
  },
  async moto(f) {
    const nombre = f.nombre.value.trim(), k = L.leerNumero(f.kmInicial.value, "entero");
    if (!nombre) return fallo("Escribe cómo se llama tu moto.", "nombre");
    if (k === null) return fallo("Escribe el kilometraje que marca el tablero.", "kmInicial");
    const vieja = F.moto;
    const m = { ...(vieja || { id: nuevoId(), fechaInicial: L.hoy(), creado: Date.now() }), nombre, kmInicial: k };
    for (const c of ["marca", "modelo", "anio", "placa", "color", "vin", "motor", "presionDel", "presionTra", "notas"]) m[c] = f[c]?.value.trim() ?? m[c] ?? "";
    m.placa = m.placa.toUpperCase();
    if (f.fechaInicial) { if (!L.fechaValida(f.fechaInicial.value) || f.fechaInicial.value > L.hoy()) return fallo("Elige una fecha que no sea futura.", "fechaInicial"); m.fechaInicial = f.fechaInicial.value; }
    const plan = vieja ? [] : PLAN_BASE.map((t) => ["plan", { ...t, id: nuevoId(), motoId: m.id, baseKm: F.datos.estado === "Es nueva" ? 0 : null, baseFecha: F.datos.estado === "Es nueva" ? L.hoy() : "" }]);
    guardarAjustes({ motoId: m.id });
    await cambiar({ guardar: [["motos", m], ...plan] });
    avisar("Guardado"); ir(vieja ? "#/mas" : "#/");
  },
};

// ---------- Plan ----------
function pantallaPlan() {
  const plan = planHoy();
  const grupo = (est, nombre, ayuda = "") => {
    const g = plan.filter((e) => e.estado === est);
    return g.length ? `<section><div class="cab"><h2>${nombre}</h2><span>${g.length}</span></div>${ayuda ? `<p class="nota">${ayuda}</p>` : ""}<ul class="lista">${g.map((e) => `<li><a class="item tarea ${est}" href="#/tarea/${esc(e.tarea.id)}"><span class="cuerpo"><b>${esc(e.tarea.nombre)}</b><small>${est === "sindatos" ? `Cada ${cadencia(e.tarea)}` : textoFalta(e)}</small>${est === "sindatos" ? "" : `<span class="medidor"><i style="width:${Math.round(Math.min(1, Math.max(0, 1 - e.resta)) * 100)}%"></i></span>`}</span>${est === "sindatos" ? "<u>Completar</u>" : etiqueta(est)}</a></li>`).join("")}</ul></section>` : "";
  };
  return `${titulo("Plan", "", `<a class="boton chico" href="#/tarea/nueva">Agregar</a>`)}
  ${grupo("vencido", "Vencido")}${grupo("pronto", "Pronto")}${grupo("bien", "Al día")}${grupo("sindatos", "Sin datos", "Dinos cuándo fue la última vez, aunque sea aproximado, y empieza el conteo.")}
  <p class="nota">Los intervalos son una guía general. Ajústalos con los del manual de tu moto, y borra lo que no aplique.</p>`;
}
function pantallaTarea(id) {
  const t = id === "nueva" ? null : deMoto("plan").find((x) => x.id === id);
  if (!t && id !== "nueva") return noExiste();
  F = { que: "tarea", tarea: t, fotos: [] };
  const e = t && planHoy().find((x) => x.tarea.id === id);
  const hechos = t ? recientes().filter((r) => r.tareas?.includes(id)) : [];
  return `${titulo(t ? t.nombre : "Nueva tarea", "#/plan")}
  ${t ? `<div class="estado">${etiqueta(e.estado)}<span>${e.estado === "sindatos" ? "No sabemos cuándo se hizo por última vez." : textoFalta(e)}${e.fechaEstimada && e.estado !== "vencido" && e.mandaKm ? `. A tu ritmo, cerca del ${fecha(e.fechaEstimada)}.` : ""}</span></div>
  <a class="boton amarillo grande" href="#/nuevo/${FORMULARIO_DE[t.clave]?.[0] || "mantenimiento"}/${esc(id)}">Registrar que se hizo</a>` : ""}
  <form data-form="tarea" novalidate><h2>${t ? "Cada cuánto" : "Qué y cada cuánto"}</h2>
    ${entrada("nombre", "Nombre", t?.nombre, 'required placeholder="Ej: cambiar aceite de suspensión"')}
    <div class="par">${entrada("cadaKm", "Cada (km)", enMiles(t?.cadaKm), NUMERO)}${entrada("cadaMeses", "Cada (meses)", t?.cadaMeses ?? "", 'inputmode="numeric"')}</div>
    <p class="nota">Si llenas los dos, cuenta lo que pase primero.</p>
    ${hechos.length ? "" : `<h2>Última vez que se hizo</h2><div class="par">${entrada("baseKm", "Kilometraje", enMiles(t?.baseKm), NUMERO)}${entrada("baseFecha", "Fecha", t?.baseFecha, `type="date" max="${L.hoy()}"`)}</div>`}
    <p class="error" id="error" role="alert" hidden></p>
    <button class="boton grande">Guardar cambios</button></form>
  ${hechos.length ? `<section><div class="cab"><h2>Veces que se hizo</h2><span>${hechos.length}</span></div><ul class="lista">${hechos.map(filaRegistro).join("")}</ul></section>` : ""}
  ${t ? `<button class="boton borrar" data-accion="borrar-tarea" data-id="${esc(id)}">Quitar del plan</button>` : ""}`;
}

// ---------- Más ----------
function pantallaMas() {
  const m = moto();
  const fila = (href, ic, t, s) => `<li><a class="item" href="${href}"><span class="icono">${ICONOS[ic]}</span><span class="cuerpo"><b>${t}</b><small>${esc(s)}</small></span></a></li>`;
  return `${titulo("Más")}<ul class="lista">
    ${fila("#/gastos", "gasolina", "Gastos y consumo", "Cuánto te cuesta la moto")}
    ${fila("#/llantas", "llantas", "Llantas", "Kilómetros de cada una")}
    ${fila("#/documentos", "documentos", "Documentos", "SOAT, técnico-mecánica, seguros")}
    ${fila("#/hoja", "otro", "Hoja de vida", "Todo el historial, para imprimir o guardar en PDF")}
    ${fila("#/respaldo", "mantenimiento", "Respaldo y ajustes", E.ajustes.respaldo ? `Último respaldo: ${fecha(E.ajustes.respaldo)}` : "Aún no has hecho ningún respaldo")}
  </ul>
  <section><div class="cab"><h2>Mis motos</h2><a href="#/moto/nueva">Agregar otra</a></div><ul class="lista">${E.motos.map((x) => fila(`#/moto/${esc(x.id)}`, "kilometraje", esc(x.nombre), [x.marca, x.modelo, x.anio, x.placa].filter(Boolean).join(" ") + (x.id === m.id && E.motos.length > 1 ? " (en uso)" : ""))).join("")}</ul></section>`;
}
function pantallaMoto(id) {
  const m = E.motos.find((x) => x.id === id), primera = !E.motos.length;
  if (!m && id !== "nueva") return noExiste();
  F = { que: "moto", moto: m, datos: { estado: "Ya está rodada" }, fotos: [] };
  const v = m || {};
  return `${primera ? `<header class="bienvenida"><img src="icons/icon-192.png" alt="" width="72" height="72"><h1>La bitácora de tu moto</h1><p>Anota qué le haces y a qué kilometraje. La app te dice qué toca y cuándo.</p></header>` : titulo(m ? m.nombre : "Otra moto", "#/mas")}
  <form data-form="moto" novalidate>
    ${entrada("nombre", "Nombre", v.nombre, 'required placeholder="Ej: MT-07"')}
    ${entrada("kmInicial", m ? "Kilometraje al empezar la bitácora" : "Kilometraje que marca hoy", enMiles(v.kmInicial), `${NUMERO} required`)}
    ${m ? entrada("fechaInicial", "Fecha de ese kilometraje", v.fechaInicial, `type="date" max="${L.hoy()}"`) : chips("estado", "¿Cómo está?", ["Ya está rodada", "Es nueva"], ["Ya está rodada"])}
    <details${m ? " open" : ""}><summary>Más datos de la moto (opcional)</summary>
      <div class="par">${entrada("marca", "Marca", v.marca, 'placeholder="Ej: Yamaha"')}${entrada("modelo", "Línea", v.modelo)}</div>
      <div class="par">${entrada("anio", "Modelo (año)", v.anio, 'inputmode="numeric" maxlength="4"')}${entrada("placa", "Placa", v.placa, 'autocapitalize="characters" maxlength="10"')}</div>
      <div class="par">${entrada("presionDel", "Presión delantera (psi)", v.presionDel, 'inputmode="decimal"')}${entrada("presionTra", "Presión trasera (psi)", v.presionTra, 'inputmode="decimal"')}</div>
      ${entrada("color", "Color", v.color)}${entrada("vin", "Número de chasis (VIN)", v.vin)}${entrada("motor", "Número de motor", v.motor)}${area("notas", "Notas", v.notas)}
    </details>
    <p class="error" id="error" role="alert" hidden></p>
    <button class="boton amarillo grande">${m ? "Guardar" : primera ? "Empezar" : "Agregar moto"}</button></form>
  ${primera ? `<p class="nota">¿Ya la usabas en otro celular? <label class="enlace"><input class="oculto" type="file" accept=".json,.txt,application/json,text/plain" data-cambio="restaurar">Restaura tu respaldo</label></p><p class="nota">Todo se guarda solo en este dispositivo. Nada se sube a internet.</p>` : ""}
  ${m ? `<div class="fila">${m.id !== E.motoId ? `<button class="boton" data-accion="usar-moto" data-id="${esc(m.id)}">Usar esta moto</button>` : ""}<button class="boton borrar" data-accion="borrar-moto" data-id="${esc(m.id)}">Borrar moto</button></div>` : ""}`;
}
function pantallaLlantas() {
  const v = L.vidaLlantas(regs(), kmHoy()), m = moto();
  const bloque = (pos, medida) => `<section><div class="cab"><h2>${pos}</h2></div>${v[pos].length ? `<ul class="lista">${v[pos].map((x) => { const d = x.registro.datos; return `<li><a class="item" href="#/registro/${esc(x.registro.id)}"><span class="cuerpo"><b>${esc([d.marca, d.modelo].filter(Boolean).join(" ")) || "Sin marca anotada"}</b><small>${esc([d[medida], d.dot && `DOT ${d.dot}`].filter(Boolean).join(" · "))}</small><small>${x.actual ? `Puesta a los ${km(x.desdeKm)}, el ${fecha(x.registro.fecha)}` : `De ${num(x.desdeKm)} a ${km(x.hastaKm)}`}</small></span><span class="lado"><b>${km(x.recorrido)}</b><small>${x.actual ? "en uso" : "duró"}</small></span></a></li>`; }).join("")}</ul>` : `<p class="nota">Aún no has registrado una llanta nueva aquí.</p>`}</section>`;
  return `${titulo("Llantas", "#/mas")}${m.presionDel || m.presionTra ? `<p class="nota">Presión recomendada: ${esc(m.presionDel || "—")} adelante, ${esc(m.presionTra || "—")} atrás (psi).</p>` : ""}${bloque("Delantera", "medidaDel")}${bloque("Trasera", "medidaTra")}<a class="boton grande" href="#/nuevo/llantas">Registrar llanta</a>`;
}

// ---------- Documentos ----------
function pantallaDocumentos() {
  const { actuales, anteriores } = L.documentosActuales(deMoto("documentos"));
  const fila = (d, conEstado) => `<li><a class="item" href="#/documento/${esc(d.id)}"><span class="icono">${ICONOS.documentos}</span><span class="cuerpo"><b>${esc(nombreDoc(d))}</b><small>${textoDoc(d)}</small></span>${conEstado && d.vence ? etiqueta(L.estadoDocumento(d).estado) : ""}</a></li>`;
  return `${titulo("Documentos", "#/mas", `<a class="boton chico" href="#/documento/nuevo">Agregar</a>`)}
  ${actuales.length ? `<ul class="lista">${actuales.map((d) => fila(d, true)).join("")}</ul>` : `<p class="nota">Agrega el SOAT y la técnico-mecánica. La app te avisa en el inicio desde 30 días antes de que venzan.</p>`}
  ${anteriores.length ? `<section><div class="cab"><h2>Anteriores</h2></div><ul class="lista">${anteriores.map((d) => fila(d)).join("")}</ul></section>` : ""}`;
}
function pantallaDocumento(id, renovar) {
  const viejo = deMoto("documentos").find((x) => x.id === (renovar || id));
  const d = renovar ? null : viejo;
  if (!d && id !== "nuevo") return noExiste();
  F = { que: "documento", doc: d, fotos: (d?.fotos || []).map((x) => ({ id: x })) };
  const v = d || (viejo ? { tipo: viejo.tipo, nombre: viejo.nombre, entidad: viejo.entidad, fecha: L.hoy() } : {});
  return `${titulo(d ? nombreDoc(d) : renovar ? "Renovar documento" : "Nuevo documento", "#/documentos")}
  ${d ? `<div class="estado">${etiqueta(L.estadoDocumento(d).estado)}<span>${textoDoc(d)}</span></div><a class="boton amarillo grande" href="#/documento/nuevo/${esc(d.id)}">Registrar renovación</a>` : ""}
  <form data-form="documento" novalidate>
    ${campo("tipo", "Documento", `<select id="c-tipo" name="tipo">${[...new Set([...DOCUMENTOS, v.tipo].filter(Boolean))].map((x) => `<option${x === v.tipo ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`)}
    ${entrada("nombre", "Nombre (si es otro)", v.nombre)}
    <div class="par">${entrada("fecha", "Expedición", v.fecha, 'type="date"')}${entrada("vence", "Vencimiento", v.vence, 'type="date"')}</div>
    ${entrada("entidad", "Entidad o aseguradora", v.entidad)}${entrada("numero", "Número", v.numero)}
    ${entrada("costo", `Costo (${E.ajustes.moneda})`, enMiles(v.costo), DINERO)}${area("notas", "Notas", v.notas)}${campoFotos()}
    <p class="error" id="error" role="alert" hidden></p><button class="boton ${d ? "" : "amarillo"} grande">Guardar</button></form>
  ${d ? `<button class="boton borrar" data-accion="borrar-documento" data-id="${esc(d.id)}">Borrar documento</button>` : ""}`;
}

// ---------- Gastos ----------
let periodo = "12";
const nombreCat = (c) => (c === "documentos" ? "Documentos" : TIPOS[c]?.corto || c);
function pantallaGastos() {
  const meses = L.ultimosMeses(12), desde = periodo === "12" ? L.sumarMeses(L.hoy(), -12) : null;
  const g = L.gastos(moto(), regs(), deMoto("documentos"), desde), todo = L.gastos(moto(), regs(), deMoto("documentos"));
  const cons = L.consumos(regs()), consP = cons.filter((c) => !desde || c.fecha >= desde), medio = L.consumoMedio(consP);
  const max = Math.max(...meses.map((x) => todo.porMes[x] || 0)), maxCat = g.porCategoria[0]?.[1] || 1;
  const mes = (x, largo) => new Date(`${x}-15T12:00`).toLocaleDateString("es-CO", largo ? { month: "long", year: "numeric" } : { month: "short" }).replace(".", "");
  const dato = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
  return `${titulo("Gastos y consumo", "#/mas")}
  <div class="chips" role="group" aria-label="Periodo">${[["12", "Últimos 12 meses"], ["todo", "Desde el inicio"]].map(([v, t]) => `<button type="button" class="chip" data-accion="periodo" data-v="${v}" aria-pressed="${periodo === v}">${t}</button>`).join("")}</div>
  <dl class="cifras">${dato("Gastado", dinero(g.total))}${dato("Recorrido", km(g.km))}${dato("Costo por km", g.porKm ? dinero(g.porKm) : "Sin datos")}${dato("Consumo medio", medio ? rendimiento(medio) : "Sin datos")}</dl>
  ${g.total ? `<section><div class="cab"><h2>En qué se va</h2></div><ul class="barras">${g.porCategoria.map(([c, v]) => `<li><span>${esc(nombreCat(c))}</span><b>${dinero(v)}</b><i style="width:${Math.max(1, (v / maxCat) * 100)}%"></i></li>`).join("")}</ul></section>` : `<p class="nota">Cuando anotes costos verás aquí en qué se va la plata.</p>`}
  ${max ? `<section><div class="cab"><h2>Mes a mes</h2><span id="mes-leido">Toca un mes</span></div><div class="columnas">${meses.map((x) => { const v = todo.porMes[x] || 0; return `<button type="button" data-accion="mes" data-t="${mes(x, true)}: ${dinero(v)}" aria-label="${mes(x, true)}: ${dinero(v)}"><i style="height:${v ? Math.max(2, (v / max) * 100) : 0}%"></i><small>${mes(x)}</small></button>`; }).join("")}</div></section>` : ""}
  <section><div class="cab"><h2>Consumo por tanqueo</h2></div>${consP.length ? `<table><thead><tr><th>Fecha</th><th>Recorrido</th><th>Usó</th><th>Rindió</th></tr></thead><tbody>${[...consP].reverse().slice(0, 20).map((c) => `<tr><td>${fecha(c.fecha)}</td><td>${km(c.km)}</td><td>${volumen(c.litros)}</td><td><b>${rendimiento(c.kmPorLitro)}</b></td></tr>`).join("")}</tbody></table>` : `<p class="nota">Se calcula entre dos tanqueos con el tanque lleno. Registra dos y aparece aquí.</p>`}</section>`;
}

// ---------- Hoja de vida ----------
function pantallaHoja() {
  const m = moto(), lista = recientes().filter((r) => !["kilometraje", "gasolina"].includes(r.tipo));
  return `${titulo("Hoja de vida", "#/mas")}
  <p class="nota no-imprimir">Sirve para mostrar el historial al vender la moto o al llevarla al taller. No incluye tanqueos ni costos.</p>
  <button class="boton amarillo grande no-imprimir" data-accion="imprimir">Imprimir o guardar en PDF</button>
  <h2 class="solo-imprimir">${esc(m.nombre)}</h2>
  ${ficha([["Moto", [m.marca, m.modelo, m.anio].filter(Boolean).join(" ") || m.nombre], ["Placa", m.placa], ["Color", m.color], ["Chasis (VIN)", m.vin], ["Motor", m.motor], ["Kilometraje", km(kmHoy())], ["Generada", fecha(L.hoy())]])}
  ${lista.length ? `<table class="hoja"><thead><tr><th>Fecha</th><th>Km</th><th>Trabajo</th></tr></thead><tbody>${lista.map((r) => `<tr><td>${fecha(r.fecha)}</td><td>${num(r.km)}</td><td><b>${esc(nombreTipo(r.tipo))}</b> ${esc([resumen(r), r.datos?.repuestos, r.datos?.arreglo, r.taller].filter(Boolean).join(" · "))}</td></tr>`).join("")}</tbody></table>` : `<p class="nota">Aún no hay trabajos registrados.</p>`}`;
}

// ---------- Respaldo ----------
function pantallaRespaldo() {
  const op = (v, t, sel) => `<option value="${v}"${v === sel ? " selected" : ""}>${t}</option>`;
  return `${titulo("Respaldo y ajustes", "#/mas")}
  <section><h2>Respaldo</h2><p>Los datos viven solo en este dispositivo. Si lo pierdes o borras los datos del navegador, se van. Guarda el respaldo en tu nube o envíatelo.</p>
    <p class="nota">${E.ajustes.respaldo ? `Último respaldo: ${fecha(E.ajustes.respaldo)}.` : "Aún no has hecho ninguno."}</p>
    <button class="boton amarillo grande" data-accion="respaldar">Hacer respaldo</button>
    <label class="boton grande"><input class="oculto" type="file" accept=".json,.txt,application/json,text/plain" data-cambio="restaurar">Restaurar un respaldo</label>
    <button class="boton grande" data-accion="csv">Exportar registros a Excel (CSV)</button></section>
  <section><h2>Ajustes</h2>${campo("moneda", "Moneda", `<select id="c-moneda" data-cambio="ajuste" name="moneda">${[...new Set([...MONEDAS, E.ajustes.moneda])].map((x) => op(x, x, E.ajustes.moneda)).join("")}</select>`)}${campo("volumen", "Gasolina en", `<select id="c-volumen" data-cambio="ajuste" name="volumen">${op("galon", "Galones", E.ajustes.volumen)}${op("litro", "Litros", E.ajustes.volumen)}</select>`)}</section>`;
}
const aDataURL = (blob) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => mal(l.error); l.readAsDataURL(blob); });
async function aBlob(data) {
  const [cab, cuerpo] = data.split(","), bin = atob(cuerpo);
  return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: cab.slice(5).split(";")[0] });
}
// En el celular abre "Compartir" (Drive, WhatsApp, Archivos). En el PC descarga.
async function entregar(contenido, nombre, tipo) {
  const archivo = new File([contenido], nombre, { type: tipo });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return true; } catch (e) { if (e.name === "AbortError") return false; }
  }
  const a = document.createElement("a"), url = URL.createObjectURL(archivo);
  a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
async function restaurar(archivo) {
  let datos;
  try { datos = L.revisarRespaldo(JSON.parse(await archivo.text())); } catch (e) { return avisar(e instanceof SyntaxError ? "Ese archivo no es un respaldo de la bitácora." : e.message); }
  if (E.motos.length && !(await confirmar("¿Restaurar este respaldo?", `Trae ${plural(datos.motos.length, "moto", "motos")} y ${plural(datos.registros.length, "registro", "registros")}. Reemplaza todo lo que hay ahora en la app y no se puede deshacer.`, "Reemplazar todo"))) return;
  const guardar = ["motos", "registros", "plan", "documentos"].flatMap((t) => datos[t].map((x) => [t, x]));
  for (const f of datos.fotos) guardar.push(["fotos", { id: f.id, motoId: f.motoId, blob: await aBlob(f.data) }]);
  await cambiar({ vaciar: true, guardar });
  guardarAjustes({ ...datos.ajustes, motoId: datos.motos[0].id, cambios: 0, respaldo: L.hoy() });
  await cargar(); avisar("Respaldo restaurado"); ir("#/");
}

// ---------- Acciones de los botones ----------
async function borrarCon(t, id, pregunta, texto, destino) {
  if (!(await confirmar(pregunta, texto, "Borrar"))) return;
  const x = E[t].find((y) => y.id === id);
  await cambiar({ borrar: [[t, id], ...(x?.fotos || []).map((f) => ["fotos", f])] });
  avisar("Borrado"); ir(destino);
}
const ACCIONES = {
  filtrar(b) { filtro.tipo = b.dataset.tipo; $$("[data-accion=filtrar]").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#resultados").innerHTML = listaHistorial(); },
  periodo(b) { periodo = b.dataset.v; pintar(true); },
  mes(b) { $("#mes-leido").textContent = b.dataset.t; $$(".columnas button").forEach((x) => x.classList.toggle("activo", x === b)); },
  chip(b) {
    const { k, v, varias } = b.dataset;
    if (varias) { const s = new Set(F.datos[k] || []); s.has(v) ? s.delete(v) : s.add(v); F.datos[k] = TIPOS[F.tipo].campos.find((c) => c.k === k).opciones.filter((o) => s.has(o)); b.setAttribute("aria-pressed", s.has(v)); }
    else { F.datos[k] = v; $$(`[data-accion=chip][data-k="${k}"]`).forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    sincronizar();
  },
  tarea(b) { F.manual[b.dataset.id] = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", F.manual[b.dataset.id]); },
  repetir(b) {
    const r = regs().find((x) => x.id === b.dataset.id);
    F.datos = { ...F.datos, ...structuredClone(r.datos) }; if (F.tipo === "gasolina") { F.datos.litros = null; F.datos.perdido = false; }
    $("#propios").innerHTML = TIPOS[F.tipo].campos.map((c) => campoDe(c, F.datos)).join("");
    const t = $("#c-taller"); if (t) t.value = r.taller || "";
    sincronizar(); b.remove(); avisar("Copiado. Revisa y completa el costo.");
  },
  "quitar-foto"(b) { F.fotos = F.fotos.filter((f) => f.id !== b.dataset.id); pintarFotosForm(); },
  "ver-foto"(b) { dialogo.className = "foto"; dialogo.innerHTML = `<form method="dialog"><img src="${b.dataset.url}" alt="Foto adjunta"><button class="boton">Cerrar</button></form>`; dialogo.showModal(); },
  "borrar-registro": (b) => borrarCon("registros", b.dataset.id, "¿Borrar este registro?", "También se borran sus fotos. No se puede deshacer.", "#/historial"),
  "borrar-tarea": (b) => borrarCon("plan", b.dataset.id, "¿Quitar esta tarea del plan?", "Dejarás de recibir avisos. Los registros hechos se conservan.", "#/plan"),
  "borrar-documento": (b) => borrarCon("documentos", b.dataset.id, "¿Borrar este documento?", "También se borran sus fotos. No se puede deshacer.", "#/documentos"),
  async "borrar-moto"(b) {
    const { id } = b.dataset, m = E.motos.find((x) => x.id === id), n = E.registros.filter((r) => r.motoId === id).length;
    if (!(await confirmar(`¿Borrar ${m.nombre}?`, `Se borran ${plural(n, "registro", "registros")}, su plan, documentos y fotos. No se puede deshacer.`, "Borrar todo"))) return;
    const fotos = (await DB.todos("fotos")).filter((f) => f.motoId === id);
    await cambiar({ borrar: [["motos", id], ...["registros", "plan", "documentos"].flatMap((t) => E[t].filter((x) => x.motoId === id).map((x) => [t, x.id])), ...fotos.map((f) => ["fotos", f.id])] });
    avisar("Moto borrada"); ir(E.motos.length ? "#/mas" : "#/");
  },
  "usar-moto"(b) { guardarAjustes({ motoId: b.dataset.id }); E.motoId = b.dataset.id; ir("#/"); },
  imprimir: () => print(),
  async respaldar() {
    const fotos = await Promise.all((await DB.todos("fotos")).map(async (f) => ({ id: f.id, motoId: f.motoId, data: await aDataURL(f.blob) })));
    const { moneda, volumen: vol } = E.ajustes;
    const json = JSON.stringify({ app: "bitacora-moto", version: 1, fecha: L.hoy(), ajustes: { moneda, volumen: vol }, motos: E.motos, registros: E.registros, plan: E.plan, documentos: E.documentos, fotos });
    if (await entregar(json, `bitacora-moto-${L.hoy()}.json`, "application/json")) { guardarAjustes({ respaldo: L.hoy(), cambios: 0 }); avisar("Respaldo listo"); pintar(true); }
  },
  async csv() {
    // La comilla inicial evita que Excel ejecute como fórmula un texto que empiece por = + - @
    const c = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const filas = recientes().map((r) => [r.fecha, r.km, nombreTipo(r.tipo), resumen(r), r.costo ?? "", r.taller, r.notas].map(c).join(";"));
    await entregar(`\ufeff${["Fecha;Kilometraje;Tipo;Detalle;Costo;Taller;Notas", ...filas].join("\r\n")}`, `registros-${L.hoy()}.csv`, "text/csv");
  },
};
const CAMBIOS = {
  moto(el) { guardarAjustes({ motoId: el.value }); E.motoId = el.value; pintar(); },
  ajuste(el) { guardarAjustes({ [el.name]: el.value }); avisar("Guardado"); },
  async restaurar(el) { const a = el.files[0]; el.value = ""; if (a) await restaurar(a); },
  async fotos(el) {
    const mio = F, archivos = [...el.files]; el.value = "";
    for (const a of archivos) { try { mio.fotos.push({ id: nuevoId(), blob: await reducirFoto(a), nueva: true }); } catch { avisar("Una foto no se pudo leer. Prueba con JPG o PNG."); } }
    if (mio === F) pintarFotosForm();
  },
};
const conError = (p) => Promise.resolve(p).catch((e) => { console.error(e); avisar(e?.name === "QuotaExceededError" ? "No queda espacio en el dispositivo. Quita algunas fotos." : "No se pudo completar. Intenta otra vez."); });

document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-accion]"); if (b) conError(Promise.resolve().then(() => ACCIONES[b.dataset.accion](b))); });
document.addEventListener("change", (ev) => { const n = ev.target.dataset.cambio; if (n) conError(CAMBIOS[n](ev.target)); else if (ev.target.type === "checkbox") sincronizar(); });
document.addEventListener("input", (ev) => { if (ev.target.id === "buscar") { filtro.texto = ev.target.value; $("#resultados").innerHTML = listaHistorial(); } });
document.addEventListener("focusout", (ev) => { const modo = ev.target.dataset?.miles; if (modo) { const n = L.leerNumero(ev.target.value, modo); ev.target.value = n === null ? "" : num(n, 2); } });
let guardando = false;
document.addEventListener("submit", (ev) => {
  const que = ev.target.dataset.form; if (!que) return;
  ev.preventDefault(); if (guardando) return; guardando = true; // evita guardar dos veces
  $("#error").hidden = true;
  conError(GUARDAR[que](ev.target.elements)).finally(() => { guardando = false; });
});

// ---------- Rutas ----------
const RUTAS = {
  "": pantallaInicio, historial: pantallaHistorial, plan: pantallaPlan, mas: pantallaMas, llantas: pantallaLlantas, documentos: pantallaDocumentos, gastos: pantallaGastos, hoja: pantallaHoja, respaldo: pantallaRespaldo,
  registro: pantallaRegistro, tarea: pantallaTarea, documento: pantallaDocumento, moto: pantallaMoto,
  nuevo: (tipo, tareaId) => (tipo ? pantallaFormulario(tipo, null, tareaId) : pantallaElegir()),
  editar: (id) => { const r = regs().find((x) => x.id === id); return r ? pantallaFormulario(r.tipo, r) : noExiste(); },
};
const SECCION = { "": "", historial: "historial", registro: "historial", plan: "plan", tarea: "plan", nuevo: "nuevo", editar: "historial" };
function pintar(quieto = false) {
  if (dialogo.open) dialogo.close();
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; F = null;
  const [ruta, ...args] = location.hash.replace(/^#\/?/, "").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return ""; } });
  const hay = E.motos.length > 0;
  vista.innerHTML = !hay ? pantallaMoto("nueva") : (Object.hasOwn(RUTAS, ruta) ? RUTAS[ruta] : noExiste)(...args);
  barra.hidden = !hay;
  const s = SECCION[ruta] ?? "mas";
  barra.innerHTML = [["", "inicio", "Inicio"], ["historial", "historial", "Historial"], ["nuevo", "", "Registrar"], ["plan", "plan", "Plan"], ["mas", "mas", "Más"]].map(([r, i, t]) => `<a href="#/${r}" class="${r === "nuevo" ? "nuevo" : ""}"${s === r ? ' aria-current="page"' : ""}>${i ? ICONOS[i] : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'}<span>${t}</span></a>`).join("");
  sincronizar(); conError(cargarFotos()); conError(pintarFotosForm());
  if (hay) {
    const n = planHoy().filter((e) => e.estado === "vencido").length + L.documentosActuales(deMoto("documentos")).actuales.filter((d) => L.estadoDocumento(d).estado === "vencido").length;
    (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch?.(() => {}); // número sobre el icono, donde se pueda
  }
  if (quieto !== true) { scrollTo(0, 0); vista.focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => pintar());
// Al volver a la app otro día, se recalcula lo que venció. Nunca encima de un formulario.
let diaPintado = L.hoy();
document.addEventListener("visibilitychange", () => { if (!document.hidden && !F && diaPintado !== L.hoy()) { diaPintado = L.hoy(); pintar(true); } });

(async () => {
  E.ajustes = leerAjustes();
  try { await cargar(); pintar(); } catch (e) {
    console.error(e);
    vista.innerHTML = `<h1>No se pudo abrir la bitácora</h1><p>El navegador no deja guardar datos. Si estás en modo incógnito, ábrela en una ventana normal.</p>`;
  }
})();
