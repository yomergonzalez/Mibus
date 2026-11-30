// /debug/upstream solo responde con el secret DEBUG_KEY en la cabecera x-debug-key.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function worker() {
  const dst = path.join(os.tmpdir(), 'mibus-worker-debug.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'cloudflare', 'worker.js'), dst);
  return (await import(dst)).default;
}

function conFetch(fn) {
  const orig = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  return fn(() => llamadas).finally(() => { globalThis.fetch = orig; });
}

const URL_DEBUG = 'https://w.dev/debug/upstream?id=40';

test('debug/upstream: 404 sin secret configurado, aunque se mande cabecera', async () => {
  const w = await worker();
  await conFetch(async (n) => {
    const r1 = await w.fetch(new Request(URL_DEBUG), {}, null);
    const r2 = await w.fetch(new Request(URL_DEBUG, { headers: { 'x-debug-key': 'x' } }), {}, null);
    assert.equal(r1.status, 404);
    assert.equal(r2.status, 404);
    assert.equal(n(), 0, 'no llama a iTranvías');
  });
});

test('debug/upstream: 404 sin cabecera o con clave errónea', async () => {
  const w = await worker();
  const env = { DEBUG_KEY: 's3creto' };
  await conFetch(async (n) => {
    assert.equal((await w.fetch(new Request(URL_DEBUG), env, null)).status, 404);
    assert.equal((await w.fetch(new Request(URL_DEBUG, { headers: { 'x-debug-key': 's3cret' } }), env, null)).status, 404);
    assert.equal(n(), 0, 'no llama a iTranvías');
  });
});

test('debug/upstream: responde con la clave correcta', async () => {
  const w = await worker();
  const env = { DEBUG_KEY: 's3creto' };
  await conFetch(async (n) => {
    const r = await w.fetch(new Request(URL_DEBUG, { headers: { 'x-debug-key': 's3creto' } }), env, null);
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.parada, 40);
    assert.equal(d.status, 200);
    assert.equal(n(), 1);
  });
});
