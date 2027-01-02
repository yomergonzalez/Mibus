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
const B = require('../buscador.js'), CAMBRE = [43.2936, -8.3427];
const lejos = new Function('km', 'LIB', saca(/^const FUERA_KM = .*$/m) + '\n' + saca(/^function fuera\([\s\S]*?\n\}/m) + '\nreturn fuera;')(km, { meta: require('../gtfs/meta.json') });

test('el punto de salida recordado solo vale sin ubicación; el elegido a mano, siempre', () => {
  const mano = (origen, here) => new Function('H', 'stHere', 'hereAprox', 'fuera', 'afuera', saca(/^function origenMano\(.*$/m) + '\nreturn origenMano();')({ origen }, () => null, () => here, lejos, () => !!here && lejos(here.p));
  const rec = { ...ECI, recordado: true };
  assert.strictEqual(mano(rec, { p: CASA.pos }), null);
  assert.strictEqual(mano(rec, null), rec);
  assert.strictEqual(mano(ECI, { p: CASA.pos }), ECI);
  assert.strictEqual(mano(null, null), null);
  // Fuera de A Coruña la ubicación no sirve: vale el recordado, y nunca uno que también esté fuera.
  assert.strictEqual(mano(rec, { p: CAMBRE }), rec);
  assert.strictEqual(mano({ nombre: 'Cambre', pos: CAMBRE }, null), null);
});

test('fuera de A Coruña: a más de 1 km de cualquier parada, y ninguna calle del municipio lo está', () => {
  for (const p of [CAMBRE, [43.305, -8.359], [43.333, -8.316], [43.305, -8.508]]) assert.ok(lejos(p), String(p)); // Cambre, O Burgo, Oleiros, Arteixo
  for (const p of [CASA.pos, ECI.pos, [43.337, -8.372]]) assert.ok(!lejos(p), String(p)); // Perillo tiene paradas
  assert.ok(!lejos([43.342, -8.465], 300)); // a 1,1 km con 300 m de error no se sabe
  const calles = B.indice(require('../lugares.json')).filter((x) => x.tipo === 'calle' && !['Cambre', 'Arteixo', 'Culleredo', 'Oleiros'].includes(x.detalle));
  assert.ok(calles.length > 500);
  assert.deepStrictEqual(calles.filter((x) => lejos(x.pos)).map((x) => x.nombre), []);
});

test('fuera de A Coruña: tres salidas con un toque, sin el sitio al que vas, y en inglés', () => {
  const ent = (lugares, d) => new Function('lugares', 'esCasa', 'fuera', 'LIB', 'km', 'CERCA_DESTINO_KM', saca(/^const ENTRADAS = .*$/m) + '\n' + saca(/^function entradas\([\s\S]*?\n\}/m) + '\nreturn entradas;')(
    () => lugares, (n) => n === 'Casa', lejos, { B }, km, 0.3)(d).map((x) => x.nombre);
  assert.deepStrictEqual(ent([], null), ['Estación de autobuses', 'Obelisco', 'Estación de tren']);
  assert.deepStrictEqual(ent([CASA], null), ['Casa', 'Estación de autobuses', 'Obelisco']);
  assert.deepStrictEqual(ent([{ nombre: 'Casa', pos: CAMBRE }], B.destino('obelisco')), ['Estación de autobuses', 'Estación de tren', 'Praza de María Pita']);
  const msg = new Function(saca(/^function msgFuera\(.*$/m) + '\nreturn msgFuera;')();
  for (const x of [msg().t, msg().s, msg(ECI).s, 'Desde Rúa Río Sil no hay bus urbano', 'Salir desde Obelisco', html.match(/s: '(Solo tenemos los buses[^']+)'/)[1]]) assert.notStrictEqual(I.t(x), x);
});

test('al elegir desde dónde sales no salen los destinos guardados ni el sitio al que vas', () => {
  const salida = (H) => new Function('H', 'km', 'DESTINO_G', 'CERCA_DESTINO_KM', 'fuera', 'yaEsta', saca(/^ {2}const salida = .*$/m) + '\nreturn salida;')(H, km, 'Destino guardado', 0.3, lejos, () => false);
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
