// /debug/uso: historial diario de consultas a iTranvías, privado con DEBUG_KEY.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function worker() {
  const dst = path.join(os.tmpdir(), 'mibus-worker-uso.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'cloudflare', 'worker.js'), dst);
  return (await import(dst)).default;
}

// D1 mínimo: solo la consulta de /debug/uso.
function fakeDB(state) {
  return {
    prepare(sql) {
      const st = {
        bind() { return st; },
        async all() { return { results: Object.entries(state).map(([k, v]) => ({ k, v })) }; },
        async run() { return {}; },
        async first() { return null; },
      };
      return st;
    },
    async batch() { return []; },
  };
}

const URL_USO = 'https://w.dev/debug/uso';

test('debug/uso: 404 sin clave o con clave errónea', async () => {
  const w = await worker();
  const env = { DEBUG_KEY: 's3creto', DB: fakeDB({}) };
  assert.equal((await w.fetch(new Request(URL_USO), env, null)).status, 404);
  assert.equal((await w.fetch(new Request(URL_USO, { headers: { 'x-debug-key': 'x' } }), env, null)).status, 404);
  assert.equal((await w.fetch(new Request(URL_USO, { headers: { 'x-debug-key': 'x' } }), {}, null)).status, 404);
});

test('debug/uso: total, 429 y sin cupo por día, hoy primero', async () => {
  const w = await worker();
  const hoy = Math.floor(Date.now() / 86400e3);
  const env = {
    DEBUG_KEY: 's3creto',
    DB: fakeDB({
      ['budget:d:' + hoy]: '73',
      ['budget:d:' + (hoy - 1)]: '410',
      ['u429:d:' + (hoy - 1)]: '3',
      ['usincupo:d:' + (hoy - 1)]: '12',
      ['budget:d:' + (hoy - 90)]: '999',
      ['budget:h:1']: '5',
    }),
  };
  const r = await w.fetch(new Request(URL_USO, { headers: { 'x-debug-key': 's3creto' } }), env, null);
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.limites.d, 1950);
  assert.equal(d.dias.length, 2, 'fuera de los 60 días no sale');
  assert.deepEqual(d.dias[0], { fecha: new Date(hoy * 86400e3).toISOString().slice(0, 10), consultas: 73, e429: 0, sin_cupo: 0 });
  assert.deepEqual(d.dias[1], { fecha: new Date((hoy - 1) * 86400e3).toISOString().slice(0, 10), consultas: 410, e429: 3, sin_cupo: 12 });
});
