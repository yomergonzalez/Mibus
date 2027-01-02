'use strict';
// En una parada, el primer bus es el de esa parada, no el más rápido de otra a cuatro calles (Yomer, 2 ene).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const P = require('../planner.js');
const saca = (re) => html.match(re)[0];
const json = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'gtfs-nov2026', f), 'utf8'));
const meta = json('meta.json'), LIB = { P: P.crear({ meta, routes: json('routes.json') }), meta };
const ECI = { pos: [43.3535, -8.404] };
const codigo = [/^const AQUI_M = .*$/m, /^const TEMP_MAX = .*$/m, /^function km\(.*$/m, /^function enElla\([\s\S]*?\n\}/m, /^function enTuParada\([\s\S]*?\n\}/m,
  /^function directasAqui\([\s\S]*?\n\}/m, /^function conTuParada\([\s\S]*?\n\}/m].map(saca).join('\n');
// llegaAntes y directFrom de mentira: cada bus lleva en `viaje` los minutos desde que pasa hasta el destino.
function monta(here, desde) {
  const llegaAntes = (l) => l.slice().sort((a, b) => a.at + a.viaje * 60000 - b.at - b.viaje * 60000)[0] || null;
  const directFrom = (id) => ({ 1200: { bus: id === 50 ? 10 : 14, pie: 0 }, 1400: { bus: 14, pie: 0 } });
  return new Function('LIB', 'here', 'walkBase', 'posOf', 'stHere', 'llegaAntes', 'directFrom', codigo + '\nreturn { enElla, enTuParada, directasAqui, conTuParada };')(
    LIB, here, () => ({ p: here.p, desde: desde || null }), (id) => meta.pos[id], () => here, llegaAntes, directFrom);
}
const OUTEIRO = 94, NELLE = 50;
const enOuteiro = (acc) => ({ p: meta.pos[OUTEIRO], acc: acc || 15 });
const bus = (stop, linea, min, viaje) => ({ stop, linea, at: min * 60000, viaje });

test('en la parada de Outeiro, manda el 14 de Outeiro aunque el 12 de Nelle llegue antes', () => {
  const mio = bus(OUTEIRO, 1400, 9, 14), otro = bus(NELLE, 1200, 5, 10);
  assert.strictEqual(monta(enOuteiro()).enTuParada([otro, mio]), mio);
});

test('si con el otro llegas 10 minutos antes o más, manda el otro', () => {
  const otro = bus(NELLE, 1200, 5, 10);
  assert.strictEqual(monta(enOuteiro()).enTuParada([otro, bus(OUTEIRO, 1400, 11, 14)]), null);
  assert.ok(monta(enOuteiro()).enTuParada([otro, bus(OUTEIRO, 1400, 10, 14)]));
});

test('sin GPS fino, lejos de la parada o desde un punto escrito, se elige como siempre', () => {
  const l = [bus(NELLE, 1200, 5, 10), bus(OUTEIRO, 1400, 9, 14)];
  assert.strictEqual(monta(enOuteiro(65)).enTuParada(l), null);
  assert.strictEqual(monta({ p: [43.3619, -8.4183], acc: 10 }).enTuParada(l), null);
  assert.strictEqual(monta(enOuteiro(), 'Casa').enTuParada(l), null);
});

test('la parada donde estás entra en el viaje, y solo la del sentido que te lleva', () => {
  const m = monta(enOuteiro()), aqui = m.directasAqui({ aqui: true, pos: meta.pos[OUTEIRO] }, ECI);
  assert.ok(aqui.some((a) => a.id === OUTEIRO && a.lines.includes(1400)), JSON.stringify(aqui));
  const cerca = LIB.P.paradasCerca(meta.pos[OUTEIRO], 60).map((p) => Number(p.id));
  assert.ok(aqui.every((a) => cerca.includes(a.id)));
  assert.deepStrictEqual(m.directasAqui({ pos: meta.pos[OUTEIRO] }, ECI), []);
});

test('conTuParada: va la primera, sin repetirse, y como mucho tres', () => {
  const { conTuParada } = monta(enOuteiro()), a = [{ id: 94, lines: [1400], total: 20 }], s = (id) => ({ id, lines: [1] });
  assert.deepStrictEqual(conTuParada([s(50), s(2), s(3)], a, []).map((x) => x.id), [94, 50, 2]);
  assert.deepStrictEqual(conTuParada([s(50), s(94)], a, []).map((x) => x.id), [50, 94]);
  assert.deepStrictEqual(conTuParada([s(50)], [], []).map((x) => x.id), [50]);
});

test('conTuParada: un viaje con cambio cede ante tu directo, salvo que gane por 10 minutos', () => {
  const { conTuParada } = monta(enOuteiro()), a = [{ id: 94, lines: [1400], total: 30 }], v = { id: 7, lines: [1], via: {} };
  assert.deepStrictEqual(conTuParada([v], a, [{ best: { total: 25 } }]).map((x) => x.id), [94]);
  assert.deepStrictEqual(conTuParada([v], a, [{ best: { total: 20 } }]).map((x) => x.id), [94, 7]);
});

test('el título está en inglés', () => assert.strictEqual(require('../i18n.js').t('Próximo en tu parada'), 'Next at your stop'));
