// Calles y sitios propios (lugares.json): la búsqueda que no depende de Photon.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../buscador.js');
const raiz = path.join(__dirname, '..');
const datos = JSON.parse(fs.readFileSync(path.join(raiz, 'lugares.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(raiz, 'gtfs', 'meta.json'), 'utf8'));
const idx = B.indice(datos);
const primero = (q) => B.locales(q, idx, [43.3621, -8.4183])[0] || {};

test('lugares.json: completo y dentro de la zona', () => {
  assert.ok(datos.calles.length > 800 && datos.sitios.length > 500);
  for (const e of idx) assert.ok(e.pos[0] >= 43.29 && e.pos[0] <= 43.41 && e.pos[1] >= -8.49 && e.pos[1] <= -8.34, e.nombre);
});

test('calles: en castellano, en gallego, abreviadas, con la ciudad y con una errata', () => {
  const casos = {
    'calle real': 'Rúa Real', 'rúa real': 'Rúa Real', 'calle real a coruña': 'Rúa Real', 'calle zalaeta': 'Rúa Zalaeta',
    'rda de outeiro': 'Ronda de Outeiro', 'ronda de outeiro': 'Ronda de Outeiro', 'ronda de outeiros': 'Ronda de Outeiro', 'ronda de uoteiro': 'Ronda de Outeiro',
    'plaza del parrote': 'Praza do Parrote',
  };
  for (const [q, n] of Object.entries(casos)) assert.equal(primero(q).nombre, n, q);
});

test('portales: el suyo exacto; si falta, el de al lado, avisando', () => {
  const calle = { zonas: ['Os Mallos'], calles: [['Rúa Proba', 0, 4336000, -841000, [], [2, 0, 0, 4, 10, 20, 7, 50, 50]]], sitios: [] };
  const i = B.indice(calle);
  assert.deepEqual(B.locales('calle proba 4', i)[0], { nombre: 'Rúa Proba, 4', detalle: 'Os Mallos', tipo: 'direccion', pos: [43.3601, -8.4098] });
  const r = B.locales('proba 8', i)[0];
  assert.equal(r.aprox, true);
  assert.equal(r.detalle, 'Ubicación aproximada · Os Mallos');
  assert.equal(B.locales('proba 300', i)[0].tipo, 'calle');
  assert.equal(B.mezclar('ronda de outeiro 200', B.locales('ronda de outeiro 200', idx), meta)[0].nombre, 'Ronda de Outeiro, 200');
});

test('sin sentido: nada', () => assert.deepEqual(B.locales('xqzwvk', idx), []));

// Van en orden: la descarga se guarda para las siguientes búsquedas.
test('remoto: si no contesta nadie, lo dice (fallo); con lugares.json no pregunta al Worker', async () => {
  const r = await B.remoto('calle real', { base: 'https://w.dev', lugares: 'lugares.json', fetch: async () => ({ ok: false, status: 502 }) });
  assert.equal(r.length, 0);
  assert.equal(r.fallo, true);
  const pedidos = [];
  const f = async (u) => { pedidos.push(u); return u === 'lugares.json' ? { ok: true, json: async () => datos } : { ok: false, status: 502 }; };
  const s = await B.remoto('calle real', { base: 'https://w.dev', lugares: 'lugares.json', fetch: f });
  assert.equal(s[0].nombre, 'Rúa Real');
  assert.deepEqual(pedidos, ['lugares.json']);
  // No está en nuestros datos y Photon falla: se ha buscado de verdad, así que «Sin resultados».
  const n = await B.remoto('xqzwvk', { base: 'https://w.dev', lugares: 'lugares.json', fetch: f });
  assert.equal(n.length, 0);
  assert.ok(!n.fallo);
  assert.equal(pedidos.length, 2);
});

// La de autobuses se mudó a la Intermodal el 3 nov 2026 y la app seguía mandando a Caballeros.
test('estaciones: siempre las de ahora, nunca las cerradas', () => {
  const busca = (q) => B.mezclar(q, B.locales(q, idx), meta);
  const lejos = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 81000);
  for (const [qs, nombre, pos, vieja] of [
    [['estacion de autobuses', 'estación de buses', 'bus station', 'intermodal', 'alsa'], 'Estación de autobuses', [43.3530, -8.4103], [43.3533, -8.4062]],
    [['estacion de tren', 'renfe', 'estación de trens'], 'Estación de tren', [43.3497, -8.4119], [43.3528, -8.4091]],
  ]) for (const q of qs) {
    const r = busca(q);
    assert.equal(r[0].nombre, nombre, q);
    assert.ok(lejos(r[0].pos, pos) < 60, q);
    for (const x of r) if (x.tipo !== 'parada' && /estaci/i.test(x.nombre) && !/^antig/i.test(x.nombre)) assert.ok(lejos(x.pos, vieja) > 100, q + ' → ' + x.nombre);
  }
});
