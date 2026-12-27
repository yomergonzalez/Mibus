'use strict';
// El aspecto «Faro»: la imagen fija es lo que ven los móviles justos, así que no puede faltar ninguna; y el color de cada
// línea llega al aro por --lc (con background se vería un cuadrado liso).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = lee('index.html');

test('están las imágenes fijas del faro, y pesan poco', () => {
  const urls = [...lee('faro.css').matchAll(/url\((faro\/[^)]+)\)/g)].map((m) => m[1]);
  assert.strictEqual(new Set(urls).size, 4);
  for (const u of urls) assert.ok(fs.statSync(path.join(__dirname, '..', u)).size < 60000, u);
});

test('los números de línea llevan su color en --lc', () => {
  assert.ok((html.match(/class="chip"[^>]*style="--lc:/g) || []).length > 20);
  assert.ok(!/class="chip"[^>]*style="background:/.test(html));
});

test('un panel abierto deja inerte la cabecera entera', () => {
  const capa = html.match(/function capa\(id, ver\) \{[\s\S]*?\n\}/)[0];
  for (const s of ['body > .mar', 'body > .acc', 'body > .hoja', '#list']) assert.ok(capa.includes(s), s);
  for (const c of ['mar', 'acc', 'hoja']) assert.ok(html.includes('\n<div class="' + c + '"'), c);
});
