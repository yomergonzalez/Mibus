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

test('clics: aperturas y búsquedas también por hora, sin cruzarlas con el origen', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { abre_web: 1, de_anuncio: 1, ve_anuncio: 1, busca: 2, pago_ver: 1 });
  await e.listo();
  const h = e.env.DB.db.prepare('SELECT * FROM uso_hora ORDER BY evento').all().map((x) => ({ ...x }));
  assert.deepEqual(h.map((x) => [x.evento, x.n]), [['abre_web', 1], ['busca', 2]]);
  assert.deepEqual(Object.keys(h[0]).sort(), ['dia', 'evento', 'hora', 'n']);
  assert.equal(h[0].hora, Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(new Date())));
  const d = await (await w.fetch(new Request('https://w.dev/debug/clics', { headers: { 'x-debug-key': 'k' } }), e.env, e.ctx)).json();
  assert.equal(d.total.de_anuncio, 1);
  assert.deepEqual(d.horas, [{ fecha: h[0].dia, hora: h[0].hora, abre_web: 1, busca: 2 }]);
});

test('clics: de dónde viene cada apertura', () => {
  const o = (b, v) => U.origen(b, v, 'corunauta.es');
  for (const [b, v, sale] of [
    ['', '', 'directo'], ['?ref=anuncio&fbclid=x', 'https://l.facebook.com/', 'anuncio'], ['?ref=pagina-fb', '', 'pagina_fb'],
    ['?fbclid=x', '', 'facebook'], ['', 'https://m.facebook.com/', 'facebook'], ['', 'https://l.instagram.com/', 'instagram'],
    ['?fbclid=x', 'https://l.instagram.com/', 'instagram'], ['', 'https://www.google.es/', 'google'],
    ['', 'android-app://com.google.android.googlequicksearchbox/', 'google'], ['', 'https://www.bing.com/', 'buscador'],
    ['', 'https://chatgpt.com/', 'ia'], ['', 'https://gemini.google.com/', 'ia'], ['?parada=50&ref=parada-qr', '', 'qr'], ['?ref=link', '', 'compartido'],
    ['?ref=vecinos', '', 'otro_enlace'], ['?ref=constructor', '', 'otro_enlace'], ['', 'https://corunauta.es/lineas/1/', 'paginas'],
    ['?lang=en&ref=anuncio', 'https://corunauta.es/?ref=anuncio', null], ['', 'https://notgoogle.com/', 'otra_web'], ['', 'https://mifacebook.com/', 'otra_web'],
  ]) { assert.equal(o(b, v), sale, b + ' ' + v); if (sale) assert.ok(U.ORIGENES.includes(sale)); }
});

test('clics: destinos, un total por día y parada, sin hora ni nada más', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { destinos: { 412: 1, 523: 2, 'Rúa Real 1': 1, 0: 1, 999999: 1, 50: 'x', 40: -1 } });
  await envia(w, e, { destinos: { 412: 1 } });
  await envia(w, e, { destinos: { 412: 1 } }, 'https://otra.es');
  for (const b of [{ destinos: null }, { destinos: 'x' }, null]) await envia(w, e, b);
  await e.listo();
  const h = e.env.DB.db.prepare('SELECT * FROM uso_destino ORDER BY parada').all().map((x) => ({ ...x }));
  assert.deepEqual(h.map((x) => [x.parada, x.n]), [[412, 2], [523, 2]]);
  assert.deepEqual(Object.keys(h[0]).sort(), ['dia', 'n', 'parada']);
  assert.deepEqual(filas(e), []);
  const d = await (await w.fetch(new Request('https://w.dev/debug/clics', { headers: { 'x-debug-key': 'k' } }), e.env, e.ctx)).json();
  assert.equal(d.destinos.length, 2);
});

test('clics: líneas, un total por día y línea, sin nada más', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { lineas: { '1A': 1, BUH: 2, 'Rúa Real': 1, '1a': 1, 5: 'x', 6: -1 } });
  await envia(w, e, { lineas: { '1A': 1 } });
  await envia(w, e, { lineas: { '1A': 1 } }, 'https://otra.es');
  for (const b of [{ lineas: null }, { lineas: 'x' }]) await envia(w, e, b);
  await e.listo();
  const h = e.env.DB.db.prepare('SELECT * FROM uso_linea ORDER BY linea').all().map((x) => ({ ...x }));
  assert.deepEqual(h.map((x) => [x.linea, x.n]), [['1A', 2], ['BUH', 2]]);
  assert.deepEqual(Object.keys(h[0]).sort(), ['dia', 'linea', 'n']);
  assert.deepEqual(filas(e), []);
});

test('falta: «Dínoslo» guarda solo el texto y el día, y dice la verdad si no pudo', async () => {
  const w = await worker(), e = entorno();
  const falta = (q, origin = 'https://corunauta.es', env = e.env) => w.fetch(new Request('https://w.dev/api/falta', {
    method: 'POST', body: JSON.stringify({ q }), headers: { origin } }), env, e.ctx).then((r) => r.status);
  assert.equal(await falta(' Pazo\n  de X '), 204);
  assert.equal(await falta('pazo de x'), 204);
  assert.equal(await falta('ñ'.repeat(300)), 204);
  for (const q of ['ab', '   ', 5, null]) assert.equal(await falta(q), 400);
  assert.equal(await falta('pazo de x', 'https://otra.es'), 400);
  assert.equal(await falta('pazo de x', 'https://corunauta.es', {}), 503);
  const leer = () => e.env.DB.db.prepare('SELECT * FROM uso_falta ORDER BY n DESC').all().map((x) => ({ ...x }));
  assert.deepEqual(leer().map((x) => [x.texto, x.n]), [['pazo de x', 2], ['ñ'.repeat(80), 1]]);
  assert.deepEqual(Object.keys(leer()[0]).sort(), ['dia', 'n', 'texto']);
  // Lo viejo se borra, y con el tope del día lleno no dice que se guardó.
  e.env.DB.db.exec("INSERT INTO uso_falta VALUES ('2020-01-01', 'viejo', 1)");
  for (let i = 0; i < 198; i++) assert.equal(await falta('sitio ' + i), 204);
  assert.equal(await falta('uno más'), 503);
  assert.equal(leer().length, 200);
  const d = await (await w.fetch(new Request('https://w.dev/debug/clics', { headers: { 'x-debug-key': 'k' } }), e.env, e.ctx)).json();
  assert.equal(d.faltas.length, 200);
  assert.deepEqual(d.lineas, []);
});

test('clics: cada paso sale de eventos que existen', () => {
  const todos = U.SUELTOS.concat(U.EV.map((x) => x[0]));
  for (const p in U.PASOS) for (const ev of U.PASOS[p]) assert.ok(todos.includes(ev), p + ': ' + ev);
});

test('clics: tope por día', async () => {
  const w = await worker(), e = entorno();
  await envia(w, e, { abre_web: 1 }); await e.listo();
  e.env.DB.db.exec('UPDATE uso_web SET n = 20000');
  await envia(w, e, { abre_web: 1 }); await e.listo();
  assert.equal(filas(e)[0].n, 20000);
});

test('clics: cada apartado del inicio que se mide tiene su evento', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const mira = [...html.matchAll(/data-mira="([a-z]+)"/g)].map((m) => 'mira_' + m[1]).concat('mira_inicio');
  assert.deepEqual(mira.sort(), U.SUELTOS.filter((x) => x.startsWith('mira_')).sort());
  for (const [, ev] of html.matchAll(/USO\.una\('([a-z_]+)'\)/g)) assert.ok(U.SUELTOS.includes(ev), ev);
});
