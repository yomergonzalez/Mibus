'use strict';
// «Ir otro día u hora» (Yomer, 30 dic): sale puesto el último destino usado, no el trayecto guardado, y se puede cambiar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (n) => html.match(new RegExp('^function ' + n + '\\([\\s\\S]*?\\n\\}', 'm'))[0];
const CASA = { nombre: 'Casa', pos: [43.3624, -8.4168] }, ECI = { nombre: 'El Corte Inglés', pos: [43.3535, -8.404] }, MAR = { nombre: 'Marineda City', pos: [43.3437, -8.4256] };
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 80.7);
const T1 = { id: 't1', origen: CASA, destino: ECI };

test('el último destino usado manda sobre el trayecto guardado', () => {
  const f = (recent, trips) => new Function('store', 'cfg', 'tripEnds', saca('hzUltimo') + '\nreturn hzUltimo();')({ recent, trips }, trips[0] || {}, () => ({ to: ECI.pos, dest: ECI.nombre }));
  assert.deepStrictEqual(f([MAR, ECI], [T1]), MAR);
  assert.deepStrictEqual(f([], [T1]), ECI);
  assert.strictEqual(f([], []), null);
});

test('se sale de donde estás; si ya estás en el destino o no hay ubicación, de casa', () => {
  const f = (here, d, casa = true) => new Function('origin', 'lugares', 'esCasa', 'store', 'endPos', 'km', 'CERCA_DESTINO_KM', saca('hzOrigen') + '\nreturn hzOrigen;')(
    () => here, () => (casa ? [CASA] : []), (n) => n === 'Casa', { trips: [], origenes: [] }, (t, k) => t[k].pos, km, 0.3)(d);
  const aqui = { nombre: 'Aquí', pos: ECI.pos, aqui: true };
  assert.strictEqual(f(aqui, MAR), aqui);
  assert.strictEqual(f(aqui, ECI), CASA);
  assert.strictEqual(f(null, MAR), CASA);
  assert.strictEqual(f(null, MAR, false), null);
});

test('el enlace no lleva nombre y los textos nuevos están en inglés', () => {
  assert.match(html, /id="hhz"[^\n]*<span>Ir otro día u hora<\/span>/);
  for (const x of ['Ir otro día u hora', 'Sales de', 'Sales de donde estás ahora', 'Vas a', 'Elige', '¿A dónde vas ese día?', 'Calle, sitio o parada…',
    'Elige desde dónde sales y te decimos qué bus coger.', 'Elige a dónde vas y te decimos qué bus coger.']) assert.notStrictEqual(I.t(x), x, x);
});
