'use strict';
// Un <use> a un icono que no existe no da error: deja un hueco. Y las letras tienen que salir de fonts/.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = lee('index.html');
const ids = [...html.matchAll(/<symbol id="i-(\w+)"/g)].map((m) => m[1]);

test('todos los iconos que se usan están dibujados, una sola vez', () => {
  const usados = [...(html + lee('mapa.js')).matchAll(/href="#i-(\w+)"/g)].map((m) => m[1]);
  assert.ok(usados.length > 20);
  assert.deepStrictEqual(usados.filter((x) => !ids.includes(x)), []);
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('cada sitio sugerido tiene su dibujo', () => {
  const src = html.match(/const SITIO_ICO = (\[[\s\S]*?\]);\nfunction/)[1];
  const lista = new Function('return ' + src)();
  const de = (n) => (lista.find((s) => s[0].test(n)) || [])[1];
  for (const p of require('../buscador.js').POPULARES) assert.ok(ids.includes(de(p.nombre)), p.nombre);
  assert.strictEqual(de('Trabajo'), 'trabajo');
  assert.strictEqual(de('Casa de Ana'), undefined);
});

test('las letras se sirven desde la app', () => {
  assert.ok(!/fonts\.(googleapis|gstatic)/.test(html));
  for (const m of lee('fonts/fuentes.css').matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(__dirname, '../fonts', m[1])), m[1]);
});
