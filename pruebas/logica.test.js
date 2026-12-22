const { test } = require("node:test");
const assert = require("node:assert/strict");
const L = require("../logica.js");
const moto = { kmInicial: 10000, fechaInicial: "2026-01-01" };
const r = (o) => ({ id: "x", tipo: "otro", datos: {}, tareas: [], ...o });

test("fechas", () => {
  assert.equal(L.sumarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(L.sumarMeses("2026-11-15", 3), "2027-02-15");
  assert.equal(L.diasEntre("2026-02-28", "2026-03-01"), 1);
  assert.equal(L.fechaValida("2026-02-30"), false);
  assert.deepEqual(L.ultimosMeses(3, "2026-01-31"), ["2025-11", "2025-12", "2026-01"]);
});
test("números escritos a mano", () => {
  assert.equal(L.leerNumero("12.345", "entero"), 12345);
  assert.equal(L.leerNumero("$ 120.000", "dinero"), 120000);
  assert.equal(L.leerNumero("12,50", "dinero"), 12.5);
  assert.equal(L.leerNumero("1.200,50", "dinero"), 1200.5);
  assert.equal(L.leerNumero("2.345", "decimal"), 2.345);
  assert.equal(L.leerNumero("2,8", "decimal"), 2.8);
  assert.equal(L.leerNumero("", "entero"), null);
});
test("kilometraje, ritmo y choques", () => {
  const regs = [r({ fecha: "2026-01-11", km: 10300 }), r({ id: "y", fecha: "2026-01-21", km: 10600 })];
  assert.equal(L.kmActual(moto, regs), 10600);
  assert.equal(L.ritmo(moto, regs, "2026-01-21"), 30);
  assert.equal(L.ritmo(moto, [], "2026-01-21"), null);
  assert.equal(L.choqueKm(moto, regs, "2026-01-15", 10400), null);
  assert.equal(L.choqueKm(moto, regs, "2026-01-15", 10700).km, 10600);
  assert.equal(L.choqueKm(moto, regs, "2026-01-25", 1060).km, 10600);
  assert.equal(L.choqueKm(moto, regs, "2026-01-21", 10650, "y"), null);
});
test("estado de las tareas", () => {
  const t = { id: "t", nombre: "Aceite", cadaKm: 5000, cadaMeses: 12 };
  const regs = [r({ fecha: "2026-01-01", km: 10000, tareas: ["t"] })];
  const e = (km, dia) => L.estadoTarea(t, regs, km, 50, dia);
  assert.equal(e(12000, "2026-03-01").estado, "bien");
  assert.equal(e(12000, "2026-03-01").faltaKm, 3000);
  assert.equal(e(12000, "2026-03-01").fechaEstimada, "2026-04-30");
  assert.equal(e(14600, "2026-03-01").estado, "pronto");
  assert.equal(e(15000, "2026-03-01").estado, "vencido");
  assert.equal(e(12000, "2027-01-02").estado, "vencido");
  assert.equal(L.estadoTarea(t, [], 12000, 50).estado, "sindatos");
  const soloMeses = { id: "m", cadaKm: null, cadaMeses: 24, baseFecha: "2026-01-01" };
  assert.equal(L.estadoTarea(soloMeses, [], 12000, 50, "2026-03-01").estado, "bien");
  const soloKm = { id: "k", cadaKm: 5000, cadaMeses: null, baseKm: 0 };
  assert.equal(L.estadoTarea(soloKm, [], 1000, null, "2026-03-01").estado, "bien");
});
test("consumo de tanque lleno a tanque lleno", () => {
  const g = (km, litros, lleno, perdido) => r({ tipo: "gasolina", fecha: "2026-01-01", km, datos: { litros, lleno, perdido } });
  const c = L.consumos([g(1000, 10, true), g(1100, 4, false), g(1200, 6, true), g(1500, 9, true, true), g(1700, 10, true)]);
  assert.deepEqual(c.map((x) => x.kmPorLitro), [20, 20]);
  assert.equal(L.consumoMedio(c), 20);
  assert.equal(L.consumoMedio([]), null);
});
test("vida de las llantas", () => {
  const ll = (fecha, km, posicion, accion = "Llanta nueva") => r({ tipo: "llantas", fecha, km, datos: { posicion, accion } });
  const v = L.vidaLlantas([ll("2026-01-01", 1000, "Ambas"), ll("2026-06-01", 9000, "Trasera"), ll("2026-07-01", 9500, "Trasera", "Despinche")], 12000);
  assert.deepEqual(v.Trasera.map((x) => x.recorrido), [3000, 8000]);
  assert.deepEqual(v.Delantera.map((x) => x.recorrido), [11000]);
});
test("gastos", () => {
  const regs = [r({ tipo: "aceite", fecha: "2026-01-11", km: 10500, costo: 100 }), r({ tipo: "lavado", fecha: "2026-03-01", km: 11000, costo: 50 })];
  const docs = [{ tipo: "SOAT", fecha: "2026-02-01", costo: 350 }];
  const g = L.gastos(moto, regs, docs);
  assert.equal(g.total, 500); assert.equal(g.porKm, 0.5); assert.equal(g.porCategoria[0][0], "documentos");
  assert.equal(L.gastos(moto, regs, docs, "2026-02-15").total, 50);
  assert.equal(L.gastos(moto, regs, docs, "2026-02-15").km, 500);
});
test("documentos: la renovación reemplaza al viejo", () => {
  const { actuales, anteriores } = L.documentosActuales([{ id: 1, tipo: "SOAT", vence: "2026-01-01" }, { id: 2, tipo: "SOAT", vence: "2027-01-01" }]);
  assert.equal(actuales[0].id, 2); assert.equal(anteriores[0].id, 1);
  assert.equal(L.estadoDocumento({ vence: "2026-01-20" }, "2026-01-01").estado, "pronto");
  assert.equal(L.estadoDocumento({ vence: "2025-12-31" }, "2026-01-01").estado, "vencido");
});
test("respaldo: rechaza lo ajeno y limpia lo dañado", () => {
  assert.throws(() => L.revisarRespaldo({ app: "otra" }));
  const ok = L.revisarRespaldo({ app: "bitacora-moto", version: 1, motos: [{ id: "m", nombre: "MT" }], registros: [
    { id: "a", motoId: "m", tipo: "otro", fecha: "2026-01-01", km: 5 }, { id: "b", motoId: "nadie", tipo: "otro", fecha: "2026-01-01", km: 5 },
    { id: "c", motoId: "m", tipo: "otro", fecha: "ayer", km: 5 }, { id: '"><img>', motoId: "m", tipo: "otro", fecha: "2026-01-01", km: 5 }] });
  assert.deepEqual(ok.registros.map((x) => x.id), ["a"]);
});
