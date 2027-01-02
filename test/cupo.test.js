// Reparto del cupo de iTranvías (worker.js): una consulta por parada para todos, sin pasar nunca
// de 4 por minuto, y con la edad del dato siempre dicha. D1 en memoria y reloj simulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RD = globalThis.Date, realTimeout = globalThis.setTimeout;
let now = RD.UTC(2026, 10, 27, 10, 0), llamadas = [], falla = false;
globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
// Las esperas del Worker adelantan el reloj en vez de tardar. Salta siempre la que vence antes, como en la
// realidad: por orden de creación, el reloj se pasaba de una espera más corta y dos consultas separadas por el
// Worker salían a la misma hora simulada.
const esperas = [];
globalThis.setTimeout = (fn, ms = 0) => {
  esperas.push({ t: now + ms, fn });
  return realTimeout(() => {
    const e = esperas.reduce((x, y) => (y.t < x.t ? y : x));
    esperas.splice(esperas.indexOf(e), 1);
    now = Math.max(now, e.t); e.fn();
  }, 1);
};
globalThis.fetch = async (u) => {
  u = String(u);
  const m = u.match(/\/(gtfs\/.+\.json)/);
  if (m) {
    const f = path.join(REPO, 'test/fixtures', m[1]);
    return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 });
  }
  llamadas.push(now);
  if (falla) throw new Error('sin red');
  await new Promise((r) => realTimeout(r, 5));
  return Response.json({ buses: { lineas: [{ linea: 1400, buses: [{ bus: 301, tiempo: '12' }] }] } });
};

function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({
    bind: (...a) => st(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { db.prepare(sql).run(...args); return {}; }
  });
  return { raw: db, prepare: (sql) => st(sql), async batch(l) { const o = []; for (const s of l) o.push(await s.all()); return o; } };
}
let n = 0;
const isolate = async () => (await import(path.join(REPO, 'cloudflare/worker.js') + '?cupo=' + n++)).default;
const pide = async (w, env, id, mas = '') => (await w.fetch(new Request('https://x/api/stop?id=' + id + mas), env, { waitUntil() {} })).json();
function empieza() { now += 2 * 86400e3; llamadas = []; falla = false; return { DB: d1() }; }
const bus = (j) => Number(j.lineas.find((l) => l.linea === 1400).buses[0].tiempo);

test('muchos a la vez en la misma parada, en dos isolates: una sola consulta', async () => {
  const env = empieza(), a = await isolate(), b = await isolate();
  const js = await Promise.all(Array.from({ length: 20 }, (_, i) => pide(i % 2 ? a : b, env, 119)));
  assert.equal(llamadas.length, 1);
  for (const j of js) { assert.ok(!j.programado && !j.stale); assert.equal(bus(j), 12); }
});

test('nunca más de 4 consultas en 60 s ni dos en el mismo segundo, aunque se miren 30 paradas', async () => {
  const env = empieza(), ws = [await isolate(), await isolate()];
  for (let v = 0; v < 20; v++) {
    await Promise.all(Array.from({ length: 30 }, (_, i) => pide(ws[(i + v) % 2], env, 200 + i)));
    now += 13e3;
  }
  assert.ok(llamadas.length >= 10, 'usa el cupo que hay: ' + llamadas.length);
  llamadas.sort((x, y) => x - y);
  for (let i = 0; i < llamadas.length; i++) {
    assert.ok(llamadas.filter((t) => t >= llamadas[i] && t < llamadas[i] + 60e3).length <= 4);
    if (i) assert.ok(llamadas[i] - llamadas[i - 1] >= 1000);
  }
});

test('sin D1 también se respeta el cupo por minuto', async () => {
  empieza();
  const w = await isolate();
  await Promise.all(Array.from({ length: 10 }, (_, i) => pide(w, {}, 200 + i)));
  assert.ok(llamadas.length <= 4, String(llamadas.length));
});

test('con poca gente cada parada se refresca cada 60 s', async () => {
  const env = empieza(), w = await isolate();
  await pide(w, env, 119);
  now += 45e3; await pide(w, env, 119);
  assert.equal(llamadas.length, 1);
  now += 20e3; await pide(w, env, 119);
  assert.equal(llamadas.length, 2);
});

test('si iTranvías falla: hasta 3 min el dato con su hora; después, marcado con su edad; a los 15, el horario', async () => {
  const env = empieza(), w = await isolate();
  const t0 = (await pide(w, env, 119)).at;
  falla = true;
  now = t0 + 120e3;
  let j = await pide(w, env, 119);
  assert.equal(j.at, t0); assert.equal(bus(j), 12); assert.ok(!j.stale);
  now = t0 + 300e3;
  j = await pide(w, env, 119);
  assert.ok(j.stale); assert.equal(j.edad_s, 300); assert.equal(bus(j), 7);
  now = t0 + 16 * 60e3;
  j = await pide(w, env, 119);
  assert.ok(j.programado);
});

test('la web no prueba por otros proxies ni consulta en segundo plano', () => {
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /allorigins|codetabs|corsproxy|queryitr_v3/);
  assert.match(html, /async function refresh\(\) \{\s*if \(tapada\(\) \|\| document\.hidden\) return;/);
});

test('falta de cupo por hora: se distingue lo que se nota (sale el horario) de lo que no', async () => {
  const env = empieza(), w = await isolate();
  const horas = () => Object.fromEntries(env.DB.raw.prepare('SELECT evento, SUM(n) AS n FROM uso_hora GROUP BY evento').all().map((x) => [x.evento, x.n]));
  // Un trayecto de 3 paradas abierto por una sola persona: la segunda secundaria no cabe en su primer minuto.
  await Promise.all([pide(w, env, 119), pide(w, env, 200, '&sec=1'), pide(w, env, 201, '&sec=1')]);
  assert.equal(llamadas.length, 2);
  assert.equal(horas().sincupo_sec, 1);
  assert.equal(horas().sincupo, undefined);
  assert.equal(horas().sin_real, undefined);
});

test('si iTranvías falla sin ser por cupo, no se cuenta como falta de cupo', async () => {
  const env = empieza(), w = await isolate();
  falla = true;
  await pide(w, env, 119);
  const t = env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE name = 'uso_hora'").get();
  assert.equal(t, undefined);
});

test('falta de cupo en la parada principal: cuenta sin_real en cada respuesta con horario', async () => {
  const env = empieza(), w = await isolate();
  for (const id of [301, 302, 303, 304]) await pide(w, env, id);
  await pide(w, env, 119);
  await pide(w, env, 119);
  const n = (ev) => (env.DB.raw.prepare('SELECT SUM(n) AS n FROM uso_hora WHERE evento = ?').get(ev) || {}).n;
  assert.equal(n('sin_real'), 2);
  assert.equal(n('sincupo'), 1);
});
