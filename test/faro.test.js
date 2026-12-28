'use strict';
// El aspecto tranquilo: un faro plano y quieto, Torre solo en el logo y pocas negritas; y el color de cada línea llega al aro
// por --lc (con background se vería un cuadrado liso).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = lee('index.html');

test('la cabecera y el arranque usan el mismo faro, dibujado en la página', () => {
  assert.ok(html.includes('<symbol id="i-faro"'));
  assert.strictEqual(html.split('<use href="#i-faro"/>').length - 1, 2);
});

test('Torre solo va en el logo, y las negritas se piden por su nombre', () => {
  for (const f of ['faro.css', 'paginas.css', 'index.html']) {
    for (const [regla] of lee(f).matchAll(/[^{}]*\{[^{}]*font[^{}]*\bTorre,[^{}]*\}/g)) assert.match(regla, /\.brandb|\.word/, f);
  }
  assert.match(lee('fonts/fuentes.css'), /font-family:Texto;[^}]*font-weight:300 500/);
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

test('la franja que da color a la barra de estado del iPhone es un elemento de más de 10 px y opaco', () => {
  assert.ok(html.includes('\n<div class="tapa"'));
  const r = lee('faro.css').match(/^\.tapa\{([^}]*)\}/m)[1];
  assert.match(r, /position:fixed/);
  assert.match(r, /background-color:#0f2a44/);
  assert.ok(Number(r.match(/height:(\d+)px/)[1]) > 10);
});

test('el aviso no se estira con un panel abierto, y es liso', () => {
  const css = lee('faro.css');
  assert.match(html, /\.toast\.top\{[^}]*bottom:auto/);
  for (const [, sel] of css.matchAll(/([^{}\n]*~\.toast[^{},]*)\{[^}]*bottom:/g)) assert.match(sel, /\.toast:not\(\.top\)/, sel);
  for (const [regla] of (html + css).matchAll(/\.toast[^{}]*\{[^}]*\}/g)) assert.ok(!regla.includes('backdrop-filter'), regla);
});
