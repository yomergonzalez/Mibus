// Horario programado cuando el GTFS ya caducó (worker.js): Tranvías tarda en publicar el feed
// nuevo, así que tras gtfs/index.json «hasta» se usa el horario habitual del tipo de día, marcado
// como estimado, durante unos días. Sin iTranvías, /api/stop tira de él.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RD = globalThis.Date;
const IDX = JSON.parse(fs.readFileSync(path.join(REPO, 'gtfs/index.json'), 'utf8'));
let now = 0;
globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
globalThis.fetch = async (u) => {
  const m = String(u).match(/\/(gtfs\/.+\.json)/);
  if (m) {
    const f = path.join(REPO, m[1]);
    return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-type': 'application/json' } }) : new Response('', { status: 404 });
  }
  return new Response('', { status: 503 }); // iTranvías caído
};

let n = 0;
async function stop(y, mo, d, h, id = 119) {
  now = RD.UTC(y, mo - 1, d, h - 1, 0); // invierno: UTC+1
  const w = (await import(path.join(REPO, 'cloudflare/worker.js') + '?v=' + n++)).default;
  const r = await w.fetch(new Request('https://x/api/stop?id=' + id), {}, { waitUntil() {} });
  return r.json();
}
const tipo = (nombre) => IDX.tipos.filter((t) => t.nombre === nombre).sort((a, b) => b.fechas - a.fechas)[0].id;

test('día laborable tras el final del feed: horario laborable habitual, estimado', async () => {
  const day = new RD(RD.UTC(+IDX.hasta.slice(0, 4), +IDX.hasta.slice(4, 6) - 1, +IDX.hasta.slice(6, 8)));
  let k = 1; // primer lunes después de «hasta»
  while (new RD(day.getTime() + k * 864e5).getUTCDay() !== 1) k++;
  const f = new RD(day.getTime() + k * 864e5);
  const j = await stop(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate(), 8);
  assert.equal(j.programado, true);
  assert.equal(j.tipo, 'laborable, estimado');
  assert.ok(j.lineas.length > 0);
});

const yHasta = +IDX.hasta.slice(0, 4);
const lejos = (RD.UTC(yHasta + 1, 0, 6) - RD.UTC(yHasta, +IDX.hasta.slice(4, 6) - 1, +IDX.hasta.slice(6, 8))) / 864e5 > 60;
test('1 y 6 de enero van como festivo', { skip: lejos && 'el feed no acaba cerca de fin de año' }, async () => {
  const y = yHasta + 1;
  for (const d of [1, 6]) {
    if (IDX.dias[y + '010' + d]) continue; // con horario propio (Año Nuevo): no se estima
    const j = await stop(y, 1, d, 10);
    assert.equal(j.tipo, 'domingo o festivo, estimado');
  }
});

test('lejos del final del feed no se inventa horario', async () => {
  const j = await stop(yHasta + 1, 6, 7, 10);
  assert.notEqual(j.programado, true);
});

// Ronda 3 (P1): el GTFS trae en las cabeceras la llegada y la salida a 1 min (UDC en Pza. de Pontevedra,
// 18:15 y 18:16). Es un solo bus: el horario no debe dar dos.
test('sin parejas de horario a 1–2 min de la misma línea', async () => {
  // Primer lunes desde el inicio del feed («desde»), 18:00 en Madrid: así el test sigue valiendo
  // cuando el workflow regenera gtfs/ con un feed nuevo.
  let d = RD.UTC(+IDX.desde.slice(0, 4), +IDX.desde.slice(4, 6) - 1, +IDX.desde.slice(6, 8));
  while (new RD(d).getUTCDay() !== 1) d += 864e5;
  now = d + 17 * 36e5;
  const w = (await import(path.join(REPO, 'cloudflare/worker.js') + '?v=' + n++)).default;
  const j = await (await w.fetch(new Request('https://x/api/stop?id=398'), {}, { waitUntil() {} })).json();
  const udc = j.lineas.find((l) => l.linea === 2450);
  assert.ok(udc && udc.buses.length > 2, 'la UDC pasa por Pza. de Pontevedra');
  const ts = udc.buses.map((b) => Number(b.tiempo)).sort((a, b) => a - b);
  for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] > 2, 'UDC a ' + ts[i - 1] + ' y ' + ts[i] + ' min');
});

// El feed pierde las fechas pasadas: con más laborables de Navidad que normales, enero va con el normal.
test('el laborable estimado de enero no es el de Navidad', async () => {
  const dias = {};
  for (const f of ['20261216', '20261217', '20261218', '20261221']) dias[f] = [1];
  for (const f of ['20261222', '20261223', '20261224', '20261228', '20261229', '20261230', '20261231']) dias[f] = [0];
  const idx = { hasta: '20261231', dias, tipos: [{ id: 0, nombre: 'laborable', fechas: 7 }, { id: 1, nombre: 'laborable', fechas: 4 }] };
  const antes = globalThis.fetch;
  globalThis.fetch = async (u) => {
    if (String(u).endsWith('gtfs/index.json')) return Response.json(idx);
    if (String(u).endsWith('gtfs/stops/119.json')) return Response.json({ id: 119, l: { 1400: { 0: [610], 1: [620] } } });
    return new Response('', { status: 503 });
  };
  try {
    const j = await stop(2027, 1, 11, 10);
    assert.equal(j.tipo, 'laborable, estimado');
    assert.deepEqual(j.lineas.find((l) => l.linea === 1400).buses.map((b) => Number(b.tiempo)), [20]);
  } finally { globalThis.fetch = antes; }
});

// Un índice nuevo renumera los tipos de día: la parada guardada con el anterior ya no vale (daría «sin buses»).
test('con un índice nuevo no se usa la parada guardada con el anterior', async () => {
  const antes = globalThis.fetch;
  let v = 1;
  const pedidas = [];
  globalThis.fetch = async (u) => {
    if (/gtfs\/index\.json/.test(u)) return Response.json({ generado: 'v' + v, hasta: '20270131', dias: { 20270112: [v] }, tipos: [{ id: v, nombre: 'laborable' }] });
    if (/gtfs\/stops\/119\.json/.test(u)) { pedidas.push(String(u)); return Response.json({ id: 119, l: { 1400: { [v]: [610, 730] } } }); }
    return new Response('', { status: 503 });
  };
  try {
    now = RD.UTC(2027, 0, 12, 9);
    const w = (await import(path.join(REPO, 'cloudflare/worker.js') + '?v=' + n++)).default;
    const pide = async () => (await w.fetch(new Request('https://x/api/stop?id=119'), {}, { waitUntil() {} })).json();
    assert.equal((await pide()).lineas.length, 1);
    v = 2; now += 2 * 3600e3;
    assert.equal((await pide()).lineas.length, 1);
    assert.equal(pedidas.length, 2);
  } finally { globalThis.fetch = antes; }
});

// Nochevieja y Año Nuevo 2026-27 (ESPECIALES en tools/gtfs_build.py). Pasadas las fechas, gtfs/ deja de traerlos.
const esp = IDX.tipos.filter((t) => t.aviso).map((t) => t.nombre);
test('Nochevieja: a última hora ya no salen buses normales', { skip: !esp.includes('Nochevieja') && 'ya no está en gtfs/' }, async () => {
  const tarde = await stop(2026, 12, 31, 20);
  assert.equal(tarde.tipo, 'Nochevieja');
  assert.ok(tarde.lineas.length > 2);
  assert.deepEqual((await stop(2026, 12, 31, 23)).lineas, []);
  assert.ok((await stop(2026, 12, 30, 22)).lineas.length > 0, 'el 30 es un día normal');
});
test('Año Nuevo: de madrugada solo el búho, y nada más hasta las 10', { skip: !esp.includes('Año Nuevo') && 'ya no está en gtfs/' }, async () => {
  const noche = await stop(2027, 1, 1, 2, 167); // San Andrés, 121: cabecera del búho
  assert.deepEqual([...new Set(noche.lineas.map((l) => l.linea))].filter((l) => l !== 1800 && l !== 1801), []);
  assert.ok(noche.lineas.length > 0, 'el búho sale');
  assert.deepEqual((await stop(2027, 1, 1, 8, 167)).lineas, []);
  assert.ok((await stop(2027, 1, 1, 12, 167)).lineas.length > 2);
});
