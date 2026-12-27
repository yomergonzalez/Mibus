// «¿Qué bus viene?» (voz.js): qué parada es la tuya, qué se dice y cuándo se avisa.
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../voz.js');
const meta = require('../gtfs/meta.json');
const plan = require('../planner.js').crear({ meta, routes: require('../gtfs/routes.json') });

const T = Date.UTC(2026, 11, 26, 10, 0), M = 60000;
const p = (id, metros) => ({ id, nombre: 'P' + id, metros });

test('voz: ningún nombre de parada se dice con abreviaturas de calle', () => {
  assert.equal(V.hablado('Rda. de Nelle, 109'), 'Ronda de Nelle, 109');
  assert.equal(V.hablado('Pza. de Pontevedra, 18'), 'Plaza de Pontevedra, 18');
  for (const n of Object.values(meta.stops)) assert.ok(!/\b(Rda|Avda|Av|Pza|Glor|Carret|Urb|Edif)\./i.test(V.hablado(n)), V.hablado(n));
});

test('voz: la parada más cercana, avisando de la de enfrente', () => {
  const s = V.elegirParada([p('1', 8), p('2', 25), p('3', 300)], 15, []);
  assert.equal(s.parada.id, '1');
  assert.equal(s.enElla, true);
  assert.equal(s.duda.id, '2');
});

test('voz: entre dos aceras gana la guardada; una guardada lejos no', () => {
  const s = V.elegirParada([p('1', 8), p('2', 25), p('3', 300)], 15, [2, 3]);
  assert.equal(s.parada.id, '2');
  assert.equal(s.duda, null);
  assert.equal(V.elegirParada([p('1', 8), p('3', 300)], 15, ['3']).parada.id, '1');
});

test('voz: lejos de una parada no se dice que estás en ella, y a más de 1 km no hay parada', () => {
  assert.equal(V.elegirParada([p('1', 180)], 10, []).enElla, false);
  assert.equal(V.elegirParada([p('1', 1500)], 10, []), null);
  assert.equal(V.elegirParada([], 10, []), null);
});

test('voz: en las dos aceras de Ronda de Nelle el 12 va a sitios distintos', () => {
  const a = V.destinos(plan, 1200, '50'), b = V.destinos(plan, 1200, '80');
  assert.equal(a.length, 1);
  assert.equal(b.length, 1);
  assert.notEqual(a[0], b[0]);
});

test('voz: el resumen dice parada, línea, hacia dónde y cuánto; el horario se dice como horario', () => {
  const F = V.frases('es');
  const bs = [
    { linea: 500, n: '5', hacia: ['Pza. de Pontevedra'], at: T + 4 * M },
    { linea: 500, n: '5', hacia: ['Pza. de Pontevedra'], at: T + 14 * M },
    { linea: 1100, n: '11', hacia: ['As Lagoas'], at: T + 9 * M, prog: true },
  ];
  assert.equal(F.resumen({ id: '50', nombre: 'Rda. de Nelle, 109', metros: 10, enElla: true, duda: null }, bs, T),
    'Parece que estás en Ronda de Nelle, 109, parada número 50. Línea 5, hacia Plaza de Pontevedra, en 4 minutos. Línea 11, hacia As Lagoas, en 9 minutos, según el horario.');
  assert.match(V.frases('en').resumen({ id: '50', nombre: 'X', elegida: true }, bs, T), /Line 11, towards As Lagoas, in 9 minutes, from the timetable\./);
  assert.match(F.resumen({ id: '50', nombre: 'X', elegida: true }, [], T), /No viene ningún bus/);
});

test('voz: como mucho cuatro líneas dichas y el resto contado', () => {
  const bs = [1, 2, 3, 4, 5, 6].map((n) => ({ linea: n, n: String(n), hacia: ['Z'], at: T + n * M }));
  const t = V.frases('es').resumen({ id: '1', nombre: 'X', elegida: true }, bs, T);
  assert.equal((t.match(/Línea /g) || []).length, 4);
  assert.match(t, /Y 2 líneas más/);
});

test('aviso: a los 2 minutos, ni antes ni para otro bus', () => {
  const a = { linea: 500, at: T + 5 * M, faltas: 0 };
  assert.equal(V.toca(a, T), null);
  assert.equal(V.toca(a, T + 3 * M - 1000), null);
  assert.equal(V.toca(a, T + 3 * M), 'avisar');
});

test('aviso: después del de 2 minutos queda otro, cuando está llegando', () => {
  const a = { linea: 500, at: T + 5 * M, faltas: 0, avisado: true };
  assert.equal(V.toca(a, T + 3 * M), null, 'el de 2 minutos no se repite');
  assert.equal(V.toca(a, a.at - 31000), null);
  assert.equal(V.toca(a, a.at - 30000), 'llega');
  assert.equal(V.toca(Object.assign({}, a, { avisado: false }), a.at - 10000), 'llega', 'si ya está ahí, solo uno');
  const F = V.frases('es');
  assert.match(F.llega('Línea 5', true), /está llegando/);
  assert.doesNotMatch(F.llega('Línea 5', false), /está llegando/, 'sin dato en vivo no se asegura');
});

test('voz: de la parada de enfrente se dice hacia dónde va, con una línea de las dos', () => {
  const q = V.haciaDuda(plan, { lineas: [1200] }, { id: '80', lineas: [500, 1200] });
  assert.equal(q.linea, '1200');
  assert.deepEqual(q.hacia, V.destinos(plan, 1200, '80'));
  assert.equal(V.haciaDuda(plan, { lineas: [1200] }, { id: '80', lineas: [] }), null);
  const s = { id: '50', nombre: 'X', metros: 5, enElla: true, duda: { id: '80', nombre: 'Rda. Y', n: '12', hacia: ['Pza. Z'] } };
  assert.match(V.frases('es').resumen(s, [], T), /otra, Ronda Y, parada número 80\. Allí, la línea 12 va hacia Plaza Z\. Si estás/);
  assert.match(V.frases('en').resumen(s, [], T), /There, line 12 goes towards Plaza Z\./);
  s.duda.hacia = [];
  assert.match(V.frases('es').resumen(s, [], T), /parada número 80\. Si estás/);
});

test('aviso: sigue al mismo bus si se retrasa o se adelanta, no salta al siguiente ni a otra línea', () => {
  let a = { linea: 500, at: T + 10 * M, faltas: 0 };
  a = V.seguir(a, [{ linea: 1100, at: T + 10 * M }, { linea: 500, at: T + 12 * M, prog: true }, { linea: 500, at: T + 30 * M }]);
  assert.equal(a.at, T + 12 * M);
  assert.equal(a.prog, true);
  a = V.seguir(a, [{ linea: 500, at: T + 30 * M }]);
  assert.equal(a.at, T + 12 * M);
  assert.equal(V.toca(a, T), null, 'una consulta sin él puede ser un hueco');
  a = V.seguir(a, [{ linea: 500, at: T + 30 * M }]);
  assert.equal(V.toca(a, T), 'perdido');
});

test('aviso: si la app estuvo parada y ya pasó, se dice', () => {
  assert.equal(V.toca({ linea: 500, at: T, faltas: 0 }, T + 5 * M), 'perdido');
});

test('aviso: lejos se pregunta cada minuto y cerca cada 30 s, nunca más', () => {
  assert.equal(V.cadaMs({ at: T + 20 * M }, T), 60000);
  assert.equal(V.cadaMs({ at: T + 4 * M }, T), 30000);
  assert.equal(V.cadaMs(null, T), 60000);
});

test('voz: las dos lenguas tienen las mismas frases', () => {
  assert.deepEqual(Object.keys(V.frases('en')).sort(), Object.keys(V.frases('es')).sort());
});

test('voz: sin permiso, los pasos son los de tu móvil y navegador', () => {
  const F = V.frases('es'), E = V.frases('en');
  assert.match(F.sinPermiso(V.navegador('iPhone CriOS/143', true)), /Localización, Chrome, y elige «Al usar la app»/);
  assert.match(E.sinPermiso(V.navegador('iPhone CriOS/143', true)), /Location Services, Chrome, and/);
  assert.match(F.sinPermiso(V.navegador('iPhone Version/18 Safari', true)), /Sitios web de Safari/);
  assert.match(F.sinPermiso(V.navegador('Android Chrome/143', false)), /Configuración de sitios/);
});
