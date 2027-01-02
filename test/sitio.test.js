'use strict';
// Un destino con nombre propio («Trabajo») enseña también su sitio (Carlos, 2 ene: buscaba El Corte Inglés y no lo veía).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const B = require('../buscador.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const trozo = html.slice(html.indexOf('const PROPIO ='), html.indexOf('function lugarCerca('));
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 80.7);
const ECI = B.POPULARES.find((x) => x.nombre === 'El Corte Inglés').pos, CASA = { nombre: 'Casa', pos: [43.3624, -8.4168] };
const app = (store) => {
  store = Object.assign({ lugares: [], trips: [], recent: [] }, store);
  const f = new Function('store', 'km', 'norm', 'esCasa', 'endPos', 'streetNear', 'CERCA_DESTINO_KM', 'DESTINO_G', 'LIB', 'save', 'renderTrip', 'esCalleDeParada',
    trozo + '\nreturn { conLugar, sitioDe, subLugar, sinSitio, apuntaSitios, lugares };')(
    store, km, B.norm, (n) => n === 'Casa', (t, k) => t[k].pos || t.centro, () => 'Ramón y Cajal', 0.3, 'Destino guardado', { B }, () => {}, () => {}, () => false);
  return Object.assign(f, { store });
};
const trip = (destino, centro) => ({ id: 't', origen: CASA, destino, centro });

test('al guardar con otro nombre se queda el sitio; con el mismo, no se repite', () => {
  const { conLugar } = app({});
  assert.deepStrictEqual(conLugar({ nombre: 'Trabajo' }, 'El Corte Inglés'), { nombre: 'Trabajo', lugar: 'El Corte Inglés' });
  assert.deepStrictEqual(conLugar({ nombre: 'el corte ingles' }, 'El Corte Inglés'), { nombre: 'el corte ingles' });
  assert.deepStrictEqual(conLugar({ nombre: 'Trabajo' }, null), { nombre: 'Trabajo' });
});

test('los «Trabajo» ya guardados recuperan su sitio', () => {
  const sitio = (s) => { const a = app(s); a.apuntaSitios(); assert.strictEqual(a.sinSitio().length, 0); return a.lugares().find((x) => x.nombre === 'Trabajo'); };
  assert.strictEqual(sitio({ lugares: [{ nombre: 'Trabajo', pos: ECI }] }).sitio, 'El Corte Inglés');
  assert.strictEqual(sitio({ trips: [trip({ nombre: 'Trabajo', pos: ECI })] }).sitio, 'El Corte Inglés');
  // De la primera versión: sin punto, el centro de sus paradas de vuelta.
  assert.strictEqual(sitio({ trips: [trip({ nombre: 'Trabajo', pos: null }, [43.35419, -8.40593])] }).sitio, 'El Corte Inglés');
  const p = [43.3400, -8.4200];
  assert.strictEqual(sitio({ lugares: [{ nombre: 'Trabajo', pos: p }], recent: [{ nombre: 'Rúa Nova, 3', pos: p }] }).sitio, 'Rúa Nova, 3');
});

test('sin sitio conocido se dice por dónde cae, y un nombre normal no cambia', () => {
  const a = app({ lugares: [{ nombre: 'Trabajo', pos: [43.34, -8.42] }], trips: [trip({ nombre: 'Torre', pos: ECI })] });
  a.apuntaSitios();
  const [t, , d] = a.lugares();
  assert.strictEqual(a.subLugar(t), 'Cerca de Ramón y Cajal');
  assert.strictEqual(a.subLugar(d), 'Destino guardado');
  assert.strictEqual(a.sitioDe('Casa', CASA.pos), '');
});

test('el aviso al ponerle otro nombre está en inglés', () => {
  assert.notStrictEqual(I.t('Debajo saldrá también «El Corte Inglés».'), 'Debajo saldrá también «El Corte Inglés».');
});

const listas = new Function('km', 'norm', 'CERCA_DESTINO_KM', html.slice(html.indexOf('const MISMO_SITIO_KM'), html.indexOf('function conLugar(')) + '\nreturn { sinRepetir, RECIENTES_MAX };')(km, B.norm, 0.3);
const nombres = (recent, guardados) => listas.sinRepetir(recent, guardados).map((x) => x.nombre);

test('un guardado no sale también en Recientes', () => {
  const pop = B.POPULARES.find((x) => x.nombre === 'Marineda City'), pag = { nombre: 'Marineda City', pos: B.DESTINOS['marineda-city'][1] };
  assert.ok(km(pop.pos, pag.pos) > 0.15); // el mismo sitio, con dos puntos
  assert.deepStrictEqual(nombres([pag], [{ nombre: 'Marineda City', pos: pop.pos }]), []);
  assert.deepStrictEqual(nombres([{ nombre: 'El Corte Inglés', pos: [ECI[0] + 0.0018, ECI[1]] }], [{ nombre: 'Trabajo', sitio: 'El Corte Inglés', pos: ECI }]), []);
});

test('dos recientes del mismo sitio salen una vez; un vecino con otro nombre sí sale', () => {
  const a = { nombre: 'Obelisco', pos: [43.3687, -8.4018] }, b = { nombre: 'Os Cantóns', pos: [43.3688, -8.4018] }, c = { nombre: 'Teatro Rosalía', pos: [43.3697, -8.4018] };
  assert.deepStrictEqual(nombres([a, null, b, c], []), ['Obelisco', 'Teatro Rosalía']);
  assert.strictEqual(listas.RECIENTES_MAX, 3);
});
