# Bitácora Moto

PWA para llevar el registro de una moto: kilometraje, aceite, llantas, cadena, frenos, reparaciones, gasolina, documentos y gastos. Avisa qué toca y cuándo.

Los datos se guardan solo en el dispositivo (IndexedDB). Nada se envía a un servidor. Para pasarlos a otro celular: **Más → Respaldo y ajustes**.

- `catalogo.js`: tipos de registro, sus campos y el plan de mantenimiento de partida.
- `logica.js`: cálculos puros (vencimientos, consumo, gastos, vida de las llantas).
- `db.js`: base de datos local. `app.js`: pantallas. `sw.js`: funcionamiento sin internet.

Probar en local: `python -m http.server 8080` y abrir `http://localhost:8080/`.
Pruebas: `node --test pruebas/logica.test.js`
