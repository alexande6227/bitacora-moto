// CATÁLOGO: qué se puede registrar, qué se pregunta en cada caso y el plan
// de partida. Para agregar un campo o un tipo nuevo, casi siempre basta con
// tocar este archivo.

const TIPOS = {
  aceite: {
    nombre: "Cambio de aceite", corto: "Aceite",
    campos: [
      { k: "marca", label: "Marca del aceite", sugerencias: ["Motul", "Yamalube", "Castrol", "Mobil", "Shell Advance", "Liqui Moly", "Repsol", "Ipone", "Honda", "Suzuki Ecstar"] },
      { k: "referencia", label: "Referencia", pista: "Ej: 7100 4T" },
      { k: "viscosidad", label: "Viscosidad", sugerencias: ["10W-30", "10W-40", "10W-50", "15W-50", "20W-40", "20W-50", "5W-40"] },
      { k: "base", label: "Tipo", tipo: "una", opciones: ["Sintético", "Semisintético", "Mineral"] },
      { k: "litrosAceite", label: "Cantidad (litros)", tipo: "decimal" },
      { k: "filtro", label: "También cambié el filtro de aceite", tipo: "si" },
      { k: "filtroRef", label: "Marca o referencia del filtro", si: (d) => d.filtro },
    ],
    tareas: (d) => ["aceite", d.filtro && "filtro-aceite"],
    resumen: (d) => [d.marca, d.referencia, d.viscosidad],
  },
  llantas: {
    nombre: "Llantas", corto: "Llantas",
    campos: [
      { k: "accion", label: "Qué se hizo", tipo: "una", obligatorio: true, defecto: "Llanta nueva", opciones: ["Llanta nueva", "Despinche", "Presión", "Balanceo"] },
      { k: "posicion", label: "Cuál", tipo: "una", obligatorio: true, defecto: "Trasera", opciones: ["Delantera", "Trasera", "Ambas"] },
      { k: "marca", label: "Marca", si: (d) => d.accion === "Llanta nueva", sugerencias: ["Michelin", "Pirelli", "Metzeler", "Dunlop", "Bridgestone", "Continental", "IRC", "Maxxis", "Timsun", "CST"] },
      { k: "modelo", label: "Modelo", pista: "Ej: Road 6", si: (d) => d.accion === "Llanta nueva" },
      { k: "medidaDel", label: "Medida delantera", pista: "Ej: 120/70 ZR17", si: (d) => d.accion === "Llanta nueva" && d.posicion !== "Trasera" },
      { k: "medidaTra", label: "Medida trasera", pista: "Ej: 180/55 ZR17", si: (d) => d.accion === "Llanta nueva" && d.posicion !== "Delantera" },
      { k: "dot", label: "DOT (semana y año)", pista: "Ej: 2325", si: (d) => d.accion === "Llanta nueva" },
      { k: "psi", label: "Presión que quedó (psi)", pista: "Ej: 36 / 42" },
    ],
    tareas: (d) => [
      d.accion === "Llanta nueva" && d.posicion !== "Trasera" && "llanta-delantera",
      d.accion === "Llanta nueva" && d.posicion !== "Delantera" && "llanta-trasera",
      ((d.accion === "Presión" || d.accion === "Llanta nueva") && d.posicion === "Ambas") && "presion",
    ],
    resumen: (d) => [d.accion === "Llanta nueva" ? [d.marca, d.modelo].filter(Boolean).join(" ") || "Llanta nueva" : d.accion, d.posicion === "Ambas" ? "ambas" : d.posicion?.toLowerCase()],
  },
  cadena: {
    nombre: "Cadena y arrastre", corto: "Cadena",
    campos: [
      { k: "acciones", label: "Qué se hizo", tipo: "varias", obligatorio: true, opciones: ["Limpieza y lubricación", "Tensión", "Kit de arrastre nuevo"] },
      { k: "producto", label: "Lubricante usado", si: (d) => d.acciones?.includes("Limpieza y lubricación"), sugerencias: ["Motul C2", "Motul C4", "Ipone", "Liqui Moly", "Valvulina 80W-90"] },
      { k: "kit", label: "Marca y referencia del kit", pista: "Ej: DID 525 · 16/43", si: (d) => d.acciones?.includes("Kit de arrastre nuevo") },
    ],
    tareas: (d) => {
      const a = d.acciones || [], kit = a.includes("Kit de arrastre nuevo");
      return [(kit || a.includes("Limpieza y lubricación")) && "lubricar-cadena", (kit || a.includes("Tensión")) && "tension-cadena", kit && "kit-arrastre"];
    },
    resumen: (d) => [(d.acciones || []).join(", "), d.kit],
  },
  frenos: {
    nombre: "Frenos", corto: "Frenos",
    campos: [
      { k: "acciones", label: "Qué se hizo", tipo: "varias", obligatorio: true, opciones: ["Revisión", "Pastillas delanteras", "Pastillas traseras", "Líquido de frenos", "Discos"] },
      { k: "producto", label: "Marca o referencia", pista: "Ej: Brembo sinterizadas, DOT 4" },
    ],
    tareas: (d) => {
      const a = d.acciones || [];
      return [a.some((x) => x !== "Líquido de frenos") && "revisar-frenos", a.includes("Líquido de frenos") && "liquido-frenos"];
    },
    resumen: (d) => [(d.acciones || []).join(", "), d.producto],
  },
  bateria: {
    nombre: "Batería", corto: "Batería",
    campos: [
      { k: "accion", label: "Qué se hizo", tipo: "una", obligatorio: true, defecto: "Batería nueva", opciones: ["Batería nueva", "Revisión", "Carga"] },
      { k: "marca", label: "Marca y referencia", pista: "Ej: Yuasa YTZ10S" },
    ],
    tareas: () => ["bateria"],
    resumen: (d) => [d.accion, d.marca],
  },
  mantenimiento: {
    nombre: "Mantenimiento", corto: "Mantenimiento",
    campos: [
      { k: "trabajo", label: "Qué se hizo", obligatorio: true, pista: "Ej: revisión de 10.000 km, bujías" },
      { k: "repuestos", label: "Repuestos usados", tipo: "largo" },
    ],
    tareas: () => [],
    resumen: (d) => [d.trabajo],
  },
  reparacion: {
    nombre: "Reparación", corto: "Reparación",
    campos: [
      { k: "falla", label: "Qué falló", obligatorio: true },
      { k: "arreglo", label: "Cómo se arregló", tipo: "largo" },
      { k: "repuestos", label: "Repuestos usados", tipo: "largo" },
      { k: "garantia", label: "Garantía", pista: "Ej: 3 meses" },
    ],
    tareas: () => [],
    resumen: (d) => [d.falla],
  },
  accesorio: {
    nombre: "Accesorio o modificación", corto: "Accesorios",
    campos: [
      { k: "nombre", label: "Qué le pusiste", obligatorio: true, pista: "Ej: sliders, escape, maletero" },
      { k: "marca", label: "Marca y referencia" },
      { k: "tienda", label: "Dónde lo compraste" },
    ],
    tareas: () => [],
    resumen: (d) => [d.nombre, d.marca],
  },
  gasolina: {
    nombre: "Tanqueo", corto: "Gasolina",
    campos: [
      { k: "litros", label: "Cantidad", tipo: "volumen", obligatorio: true },
      { k: "octanaje", label: "Gasolina", tipo: "una", opciones: ["Corriente", "Extra"] },
      { k: "lleno", label: "Llené el tanque", tipo: "si", defecto: true },
      { k: "perdido", label: "Olvidé anotar un tanqueo anterior", tipo: "si" },
      { k: "estacion", label: "Estación" },
    ],
    sinTaller: true, tareas: () => [],
    resumen: (d) => [d.litros ? volumen(d.litros) : "", d.octanaje, d.lleno ? "tanque lleno" : "parcial"],
  },
  lavado: {
    nombre: "Lavado", corto: "Lavado",
    campos: [{ k: "detalle", label: "Detalle", pista: "Ej: lavado general y encerado" }],
    tareas: () => [], resumen: (d) => [d.detalle],
  },
  otro: {
    nombre: "Otro", corto: "Otros",
    campos: [{ k: "detalle", label: "Qué fue", obligatorio: true, pista: "Ej: parqueadero, peaje, viaje" }],
    tareas: () => [], resumen: (d) => [d.detalle],
  },
  kilometraje: {
    nombre: "Kilometraje", corto: "Kilometraje", campos: [], sinTaller: true, sinCosto: true, tareas: () => [], resumen: () => ["Lectura del tablero"],
  },
};

// Plan de partida. Son valores generales: el manual de cada moto manda.
const PLAN_BASE = [
  { clave: "aceite", nombre: "Cambiar aceite", cadaKm: 5000, cadaMeses: 12 },
  { clave: "filtro-aceite", nombre: "Cambiar filtro de aceite", cadaKm: 10000, cadaMeses: 12 },
  { clave: "lubricar-cadena", nombre: "Limpiar y lubricar cadena", cadaKm: 800, cadaMeses: 1 },
  { clave: "tension-cadena", nombre: "Revisar tensión de la cadena", cadaKm: 1000, cadaMeses: 2 },
  { clave: "kit-arrastre", nombre: "Cambiar kit de arrastre", cadaKm: 25000, cadaMeses: null },
  { clave: "presion", nombre: "Revisar presión de llantas", cadaKm: null, cadaMeses: 1 },
  { clave: "llanta-delantera", nombre: "Cambiar llanta delantera", cadaKm: 15000, cadaMeses: 60 },
  { clave: "llanta-trasera", nombre: "Cambiar llanta trasera", cadaKm: 10000, cadaMeses: 60 },
  { clave: "revisar-frenos", nombre: "Revisar pastillas de freno", cadaKm: 5000, cadaMeses: 6 },
  { clave: "liquido-frenos", nombre: "Cambiar líquido de frenos", cadaKm: null, cadaMeses: 24 },
  { clave: "filtro-aire", nombre: "Cambiar filtro de aire", cadaKm: 20000, cadaMeses: null },
  { clave: "bujias", nombre: "Cambiar bujías", cadaKm: 20000, cadaMeses: null },
  { clave: "refrigerante", nombre: "Cambiar refrigerante", cadaKm: null, cadaMeses: 36 },
  { clave: "valvulas", nombre: "Revisar holgura de válvulas", cadaKm: 40000, cadaMeses: null },
  { clave: "bateria", nombre: "Revisar batería", cadaKm: null, cadaMeses: 12 },
];

// Al registrar desde una tarea del plan: qué formulario abrir y ya diligenciado cómo.
const FORMULARIO_DE = {
  aceite: ["aceite", {}], "filtro-aceite": ["aceite", { filtro: true }],
  "lubricar-cadena": ["cadena", { acciones: ["Limpieza y lubricación"] }], "tension-cadena": ["cadena", { acciones: ["Tensión"] }], "kit-arrastre": ["cadena", { acciones: ["Kit de arrastre nuevo"] }],
  presion: ["llantas", { accion: "Presión", posicion: "Ambas" }], "llanta-delantera": ["llantas", { accion: "Llanta nueva", posicion: "Delantera" }], "llanta-trasera": ["llantas", { accion: "Llanta nueva", posicion: "Trasera" }],
  "revisar-frenos": ["frenos", { acciones: ["Revisión"] }], "liquido-frenos": ["frenos", { acciones: ["Líquido de frenos"] }], bateria: ["bateria", { accion: "Revisión" }],
};

const DOCUMENTOS = ["SOAT", "Revisión técnico-mecánica", "Seguro todo riesgo", "Impuesto", "Licencia de conducción", "Garantía", "Otro"];
const MONEDAS = ["COP", "USD", "EUR", "MXN", "PEN", "CLP", "ARS"];

const trazo = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONOS = {
  aceite: trazo('<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.400 6-11 6-11z"/><path d="M9.500 14.500a2.800 2.800 0 0 0 2.500 2.500"/>'),
  llantas: trazo('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 7v10M7 12h10"/>'),
  cadena: trazo('<rect x="2.500" y="8.500" width="11" height="7" rx="3.500"/><rect x="10.500" y="8.500" width="11" height="7" rx="3.500"/>'),
  frenos: trazo('<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="2.500"/><path d="M15 4.500a9.500 9.500 0 0 1 6 6"/>'),
  bateria: trazo('<rect x="3" y="7" width="18" height="12" rx="1.500"/><path d="M7 7V4.500M17 7V4.500M6.500 13h4M15.500 11v4M13.500 13h4"/>'),
  mantenimiento: trazo('<path d="M20 6.500a5 5 0 0 1-6.600 5.800L7 18.700a2 2 0 0 1-2.800-2.800l6.400-6.400A5 5 0 0 1 16.500 3L13.700 5.800l.6 2.900 2.900.6z"/>'),
  reparacion: trazo('<path d="M12 3.500 22 20H2z"/><path d="M12 10v4.500M12 17.300v.1"/>'),
  accesorio: trazo('<path d="M12 3v18M3 12h18"/><rect x="3" y="3" width="18" height="18" rx="2"/>'),
  gasolina: trazo('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M2.500 21h13M4 11h10M14 13h2a2 2 0 0 1 2 2v2a1.500 1.500 0 0 0 3 0V9l-3.500-3.500"/>'),
  lavado: trazo('<path d="M3 17c1.500 0 1.500 1.500 3 1.500S7.500 17 9 17s1.500 1.500 3 1.500 1.500-1.500 3-1.500 1.500 1.500 3 1.500 1.500-1.500 3-1.500M7 5v6M12 3v8M17 5v6"/>'),
  otro: trazo('<path d="M5 3h10l4 4v14H5zM8.500 11h7M8.500 15h7"/>'),
  kilometraje: trazo('<path d="M4 18a9.500 9.500 0 1 1 16 0"/><path d="m12 14 4-5"/>'),
  documentos: trazo('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h5M7 14h9"/>'),
  inicio: trazo('<path d="M4 18a9.500 9.500 0 1 1 16 0"/><path d="m12 14 4-5"/>'),
  historial: trazo('<path d="M8 6h13M8 12h13M8 18h13M3.500 6h.1M3.500 12h.1M3.500 18h.1"/>'),
  plan: trazo('<path d="M8 21 10.500 3M16 21 13.500 3M12 6v2M12 11.500v2.500M12 17.500V21"/>'),
  mas: trazo('<path d="M4 7h16M4 12h16M4 17h16"/>'),
};
