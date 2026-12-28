'use strict';
// Un destino guardado es siempre el destino, y se sale de donde estás (Yomer, 28 dic: «Ya estás en El Corte Inglés» en su parada).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (re) => html.match(re)[0];
const ECI = { nombre: 'El Corte Inglés', pos: [43.3535, -8.404] }, CASA = { nombre: 'Casa', pos: [43.3624, -8.4168] };
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 80.7);

test('el punto de salida recordado solo vale sin ubicación; el elegido a mano, siempre', () => {
  const mano = (origen, here) => new Function('H', 'stHere', 'hereAprox', saca(/^function origenMano\(.*$/m) + '\nreturn origenMano();')({ origen }, () => null, () => here);
  const rec = { ...ECI, recordado: true };
  assert.strictEqual(mano(rec, { p: CASA.pos }), null);
  assert.strictEqual(mano(rec, null), rec);
  assert.strictEqual(mano(ECI, { p: CASA.pos }), ECI);
  assert.strictEqual(mano(null, null), null);
});

test('al elegir desde dónde sales no salen los destinos guardados ni el sitio al que vas', () => {
  const salida = (H) => new Function('H', 'km', 'DESTINO_G', 'CERCA_DESTINO_KM', saca(/^ {2}const salida = .*$/m) + '\nreturn salida;')(H, km, 'Destino guardado', 0.3);
  const casa = { ...CASA, sub: 'Lugar guardado' }, eci = { ...ECI, sub: 'Destino guardado' };
  assert.deepStrictEqual([casa, eci].filter(salida({ pend: null })), [casa]);
  assert.deepStrictEqual([casa, eci].filter(salida({ pend: CASA })), []);
});

test('«Ya estás en…» explica por qué, deja cambiar la salida y está en inglés', () => {
  const ya = new Function('km', 'wDist', 'navigator', saca(/^function yaEstas\([\s\S]*?\n\}/m) + '\nreturn yaEstas;')(km, () => '20 m', { geolocation: {} });
  const gps = ya({ ...ECI, aqui: true }, ECI), mano = ya(ECI, ECI);
  assert.match(gps.s, /^Tu ubicación está a 20 m\./);
  assert.match(mano.s, /^Tienes El Corte Inglés como punto de salida/);
  assert.ok(mano.loc && !gps.loc);
  for (const m of [gps, mano]) {
    assert.ok(m.salida && m.dest === ECI);
    for (const x of [m.t, m.s]) assert.notStrictEqual(I.t(x), x);
  }
});
