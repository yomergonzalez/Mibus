// Qué botones se usan: uso.js (navegador) → POST /api/uso → tabla uso_web → /debug/clics.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const U = require('../uso.js');

const SRC = path.join(__dirname, '..', 'cloudflare', 'worker.js');
async function worker() {
  const dst = path.join(os.tmpdir(), 'mibus-worker-clics.mjs');
  fs.copyFileSync(SRC, dst);
  return (await import(dst)).default;
}

// D1 sobre un SQLite de verdad, para probar también el SQL.
function d1() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
  });
  return { db, prepare, async batch(sts) { const out = []; for (const s of sts) out.push(await s.all()); return out; } };
}

function entorno() {
  const espera = [];
  return { env: { DB: d1(), DEBUG_KEY: 'k' }, ctx: { waitUntil: (p) => espera.push(p) }, listo: () => Promise.all(espera) };
}
const envia = (w, e, body, origin = 'https://corunauta.es') => w.fetch(new Request('https://w.dev/api/uso', {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: origin ? { origin } : {},
}), e.env, e.ctx);
const filas = (e) => {
  try { return e.env.DB.db.prepare('SELECT * FROM uso_web').all().map((x) => ({ ...x })); } catch (err) { return []; }
};

test('clics: uso.js y el Worker tienen la misma lista, sin repetidos', () => {
  const js = U.SUELTOS.concat(U.EV.map((x) => x[0]));
  const lista = fs.readFileSync(SRC, 'utf8').match(/var USO_EVENTOS = \[([\s\S]*?)\];/)[1];
  const wk = [...lista.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
  assert.equal(new Set(js).size, js.length);
  assert.deepEqual([...wk].sort(), [...js].sort());
});

test('clics: cada id y data-* de los selectores existe en la web, y los eventos sueltos también', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const [ev, sel] of U.EV) {
    for (const [, id] of sel.matchAll(/#([a-z]+)/g)) assert.ok(html.includes('id="' + id + '"'), ev + ': #' + id);
    for (const [, d] of sel.matchAll(/\[(data-[a-z]+)/g)) assert.ok(html.includes(d), ev + ': ' + d);
  }
  const usados = new Set([...html.matchAll(/uso\(([^)]*)\)/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])));
  for (const ev of usados) assert.ok(U.SUELTOS.includes(ev), ev);
});

test('clics: se suman por día y se leen con los que están a 0', async () => {
  const w = await worker(), e = entorno();
  assert.equal((await envia(w, e, { abre_web: 1, inicio_cerca: 2 })).status, 204);
  await e.listo();
  await envia(w, e, { inicio_cerca: 3 });
  await e.listo();
  const leer = (h) => w.fetch(new Request('https://w.dev/debug/clics?dias=7', { headers: h }), e.env, e.ctx);
  assert.equal((await leer({})).status, 404);
  const d = await (await leer({ 'x-debug-key': 'k' })).json();
  assert.equal(d.total.inicio_cerca, 5);
  assert.equal(d.total.pago_ver, 0);
  assert.equal(d.dias.length, 1);
  assert.equal(d.dias[0].abre_web, 1);
});

test('clics: solo entran nombres de la lista y números; nada más llega a la tabla', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { abre_web: 1, 'Rúa Real 1': 1, pago_ver: 'x', misparadas_editar: -4, parada_mapa: 1.5, compartir_copiar: 9999, __proto__: 1 });
  await e.listo();
  assert.deepEqual(filas(e).map((x) => [x.evento, x.n]).sort(), [['abre_web', 1], ['compartir_copiar', 50]]);
  assert.deepEqual(Object.keys(filas(e)[0]).sort(), ['dia', 'evento', 'n']);
});

test('clics: se ignora otro origen, lo que no es JSON y lo enorme', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { abre_web: 1 }, 'https://otra.es');
  await envia(w, e, { abre_web: 1 }, null);
  for (const b of ['', 'null', '[]', '{', JSON.stringify({ abre_web: 1, x: 'a'.repeat(5000) })]) assert.equal((await envia(w, e, b)).status, 204);
  await e.listo();
  assert.deepEqual(filas(e), []);
});

test('clics: tope por día', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { abre_web: 1 }); await e.listo();
  e.env.DB.db.exec('UPDATE uso_web SET n = 20000');
  await envia(w, e, { abre_web: 1 }); await e.listo();
  assert.equal(filas(e)[0].n, 20000);
});
