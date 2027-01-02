'use strict';
// Mirando la vuelta sin haber ido, lo que se anda cuenta desde el destino, no desde donde estás (Yomer, 2 ene: «a 2 km»).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (re) => html.match(re)[0];
const CASA = [43.3624, -8.4168], ECI = [43.3535, -8.404], PARADA = [43.3555, -8.404]; // la parada, a unos 220 m de El Corte Inglés
const codigo = [/^const CERCA_INICIO_KM = .*$/m, /^const ANDAR_M_MIN = .*$/m, /^const RODEO = .*$/m, /^function km\(.*$/m, /^function walkBase\([\s\S]*?\n\}/m, /^function lejosDeLaVuelta\([\s\S]*?\n\}/m,
  /^const mirando = .*$/m, /^function salidaDicha\(.*$/m, /^function tituloParadas\([\s\S]*?\n\}/m, /^const RUTA = .*$/m, /^function walkTo\([\s\S]*?\n\}/m, /^function calleA\([\s\S]*?\n\}/m, /^const vaJusto = .*$/m].map(saca).join('\n');
function monta(tab, p, o) {
  o = o || {};
  const cfg = { origen: { nombre: o.casa || 'Casa', pos: CASA, aqui: o.temp }, destino: { nombre: 'Trabajo', pos: o.sinPos ? null : ECI }, ida: [{ id: 2 }], vuelta: [{ id: 1 }], temp: o.temp };
  const here = p && { p, acc: o.acc || 20, t: Date.now() - (o.hace || 0) * 60000 };
  return new Function('cfg', 'tab', 'here', 'posOf', 'endPos', 'names', 'tripEnds', 'sitioDe', 'margen', 'fuera',
    codigo + '\nreturn { walkBase, mirando, tituloParadas, calleA, walkTo, vaJusto };')(
    cfg, tab, here, (id) => (id === 1 ? PARADA : CASA), (t, w) => t[w].pos || PARADA, () => (tab === 'ida' ? { from: o.casa || 'Casa', to: 'Trabajo' } : { from: 'Trabajo', to: 'Casa' }),
    () => ({ from: tab === 'ida' ? CASA : ECI }), (n) => (n === 'Trabajo' ? 'El Corte Inglés' : ''), () => 3, () => !!o.fuera);
}

test('desde casa, la vuelta cuenta desde el destino y no mete prisa', () => {
  for (const o of [{}, { temp: true }, { acc: 300 }, { fuera: true }]) {
    const m = monta('vuelta', CASA, o);
    assert.strictEqual(m.mirando(), true);
    assert.ok(m.calleA(1) > 200 && m.calleA(1) < 300, String(m.calleA(1)));
    assert.strictEqual(m.vaJusto({ walk: m.walkTo(1), left: 2 }), false);
    assert.strictEqual(m.tituloParadas([{ id: 1 }, { id: 3 }]), 'Paradas cerca de El Corte Inglés');
  }
});

test('ya en el destino, o en su parada, manda tu ubicación', () => {
  for (const p of [ECI, PARADA]) {
    const m = monta('vuelta', p);
    assert.strictEqual(m.mirando(), false);
    assert.deepStrictEqual(m.walkBase(), { p, desde: null });
    assert.strictEqual(m.tituloParadas([{ id: 1 }, { id: 3 }]), 'Paradas cerca de ti');
  }
  assert.strictEqual(monta('vuelta', PARADA).calleA(1), 0);
});

test('la ida sale siempre de donde estás', () => {
  assert.deepStrictEqual(monta('ida', CASA).walkBase(), { p: CASA, desde: null });
  assert.strictEqual(monta('ida', CASA).tituloParadas([{ id: 2 }]), 'Parada cerca de ti');
});

test('sin ubicación no se sabe si estás allí: sigue avisando de salir', () => {
  const m = monta('vuelta', null);
  assert.strictEqual(m.mirando(), false);
  assert.strictEqual(m.vaJusto({ walk: m.walkTo(1), left: 2 }), true);
  assert.strictEqual(m.tituloParadas([{ id: 1 }]), 'Parada cerca de El Corte Inglés');
});

test('si no se sabe dónde está el destino, no se dan metros', () => {
  const m = monta('vuelta', CASA, { sinPos: true });
  assert.strictEqual(m.calleA(1), null);
  assert.strictEqual(m.tituloParadas([{ id: 1 }, { id: 3 }]), 'Paradas cerca de El Corte Inglés');
});

test('la ida: cerca de ti solo si lo está; si no, de dónde sale', () => {
  const ida = (p, o) => monta('ida', p, o).tituloParadas([{ id: 2 }]);
  assert.strictEqual(ida(null), 'Parada cerca de Casa');
  assert.strictEqual(ida([43.34, -8.38]), 'Parada cerca de Casa'); // a más de 2 km no se dan metros
  for (const casa of ['Aquí', 'Mi ubicación']) assert.strictEqual(ida(null, { casa, temp: casa === 'Aquí' }), 'Dónde coger el bus');
});

test('en inglés también', () => {
  assert.strictEqual(I.t('Paradas cerca de El Corte Inglés'), 'Stops near El Corte Inglés');
  assert.strictEqual(I.t('Paradas cerca de ti'), 'Stops near you');
  assert.strictEqual(I.t('Dónde coger el bus'), 'Where to get the bus');
  assert.strictEqual(I.t('Parada cerca de Casa'), 'Stop near Home');
});
