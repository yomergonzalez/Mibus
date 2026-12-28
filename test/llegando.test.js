'use strict';
// El bus que está llegando a la parada de al lado se queda arriba hasta que se va (Yomer, 28 dic: «se pierde la información
// del que está llegando y directamente te pasa al siguiente»).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (re) => html.match(re)[0];
const codigo = [/^const CERCA_MIN = .*$/m, /^function cercaLlega\(.*$/m, /^function elLlegando\([\s\S]*?\n\}/m, /^function src\(.*$/m].map(saca).join('\n');
// llegaAntes de mentira: antes en el destino = b.fin; null si alguno no va directo, como la de verdad.
const { cercaLlega, elLlegando } = new Function('margen', 'llegaAntes', codigo + '\nreturn { cercaLlega, elLlegando };')(
  () => 2, (l) => (l.some((b) => b.fin == null) ? null : l.slice().sort((a, b) => a.fin - b.fin)[0]));

// walk lleva los 2 min de margen dentro.
const bus = (o) => Object.assign({ linea: 1200, stop: 50, walk: 4, miss: false, prog: false, old: false, at: 27, fin: 40 }, o);
const llega = (o) => bus(Object.assign({ miss: true, at: 0, fin: 13 }, o));

test('a 2 min andando, el que llega va arriba en vez del de 27 min', () => {
  const a = llega(), b = bus();
  assert.strictEqual(elLlegando(b, [a, b]), a);
  assert.strictEqual(elLlegando(b, [a, b], 1200), a);
});

test('cuando se ha ido, manda el siguiente', () => {
  const b = bus();
  assert.strictEqual(elLlegando(b, [b]), null);
});

test('lejos, sin hora real o en otra parada, no sube', () => {
  const b = bus();
  for (const o of [{ walk: 6 }, { prog: true }, { old: true }, { stop: 94 }]) assert.strictEqual(elLlegando(b, [llega(o), b]), null, JSON.stringify(o));
  assert.ok(!cercaLlega(null));
});

test('otra línea: solo si te deja antes, y nunca por delante de la línea que guardaste', () => {
  const b = bus();
  const a = llega({ linea: 1400 }), tarde = llega({ linea: 1400, fin: 60 }), noVa = llega({ linea: 1400, fin: null });
  assert.strictEqual(elLlegando(b, [a, b]), a);
  assert.strictEqual(elLlegando(b, [tarde, b]), null);
  assert.strictEqual(elLlegando(b, [noVa, b]), null);
  assert.strictEqual(elLlegando(b, [a, b], 1200), null);
  assert.strictEqual(elLlegando(b, [a, b], null), a);
});
