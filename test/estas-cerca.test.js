'use strict';
// «Estás en Rda. de Nelle» estando en casa, en Gramela (Yomer, 2 ene): esa calle es la de la parada más cercana.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const { norm } = require('../buscador.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const trozo = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const codigo = html.match(/const ESTAS = .*\n/)[0] + trozo('function posParadas()', '// Lugares con nombre:') + trozo('function lugares()', 'function lejosDe(') + trozo('function renderWhere()', 'function cuando(');
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 80.7);
const YO = [43.3613, -8.4175], ECI = [43.3535, -8.404], PARADA = [43.3624, -8.4168];
const trip = (nombre) => ({ id: 't', origen: { nombre, pos: YO }, destino: { nombre: 'El Corte Inglés', pos: ECI } });
function app({ origen = 'Rda. de Nelle', lugares = [], tab = 'ida', yo = YO, acc = 20 } = {}) {
  const t = trip(origen), h = { p: yo, acc }, el = { classList: { toggle() {} } };
  return new Function('store', 'cfg', 'tab', 'km', 'norm', 'FALL_POS', 'meta', 'LIB', 'stopName', 'endPos', 'names', 'sitioDe', 'stHere', 'hereAprox', 'afuera', 'origenMano', '$', 'pinta', 'esc',
    "const CERCA_DESTINO_KM = 0.3, DESTINO_G = 'Destino guardado', ICON_NAV = '';" + codigo + '\nreturn { donde: renderWhere, origin };')(
    { trips: [t], lugares }, t, tab, km, norm, { 50: PARADA }, {}, null, () => 'Rda. de Nelle, 109', (x, k) => x[k].pos,
    () => (tab === 'ida' ? { from: t.origen.nombre, to: t.destino.nombre } : { from: t.destino.nombre, to: t.origen.nombre }),
    () => '', () => (acc <= 100 ? h : null), () => h, () => false, () => null, () => el, () => {}, String);
}

test('la calle de una parada no es donde estás: «Estás cerca de…»', () => {
  assert.strictEqual(app().donde(), 'Estás cerca de Rda. de Nelle');
  const o = app().origin();
  assert.strictEqual(o.nombre, 'Aquí');
  assert.strictEqual(o.cerca, 'Rda. de Nelle');
});

test('con Casa guardada al lado, manda Casa', () => {
  const a = app({ lugares: [{ nombre: 'Casa', pos: [YO[0] + 0.001, YO[1]] }] });
  assert.strictEqual(a.donde(), 'Estás en Casa');
  assert.strictEqual(a.origin().nombre, 'Casa');
});

test('un sitio con nombre sigue siendo «Estás en…»', () => {
  assert.strictEqual(app({ origen: 'Casa' }).donde(), 'Estás en Casa');
  assert.strictEqual(app({ tab: 'vuelta', yo: ECI }).donde(), 'Estás en El Corte Inglés');
  assert.strictEqual(app({ yo: [43.37, -8.40] }).donde(), '');
});

test('en inglés también', () => {
  assert.strictEqual(I.t('Estás cerca de Rda. de Nelle'), 'You’re near Rda. de Nelle');
});
