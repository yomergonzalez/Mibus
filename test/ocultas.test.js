'use strict';
// Una línea apagada en «Editar paradas» no desaparece en silencio (Yomer, 2 ene: tenía apagado el 14 en Oza y no se acordaba).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const P = require('../planner.js'), I = require('../i18n.js');
const json = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'gtfs-nov2026', f), 'utf8'));
const meta = json('meta.json'), LIB = { P: P.crear({ meta, routes: json('routes.json') }), meta };
const saca = (re) => html.match(re)[0];
const codigo = [/^const elY = .*$/m, ...['directFrom', 'ocultasDe', 'ocultasHtml', 'muestraOcultas'].map((f) => new RegExp('^function ' + f + '\\([\\s\\S]*?\\n\\}', 'm'))].map(saca).join('\n');
const CASA = [43.3619, -8.4183], ECI = [43.3535, -8.404], OZA = 40;

function monta(stops, mas) {
  const cfg = Object.assign({ vuelta: stops }, mas), avisos = [];
  const f = new Function('LIB', 'cfg', 'tab', 'tripEnds', 'lineInfo', 'conSitio', 'sinTipo', 'esc', 'save', 'render', 'toast', '$', codigo + '\nreturn { directFrom, ocultasDe, ocultasHtml, muestraOcultas };')(
    LIB, cfg, 'vuelta', () => ({ from: ECI, to: CASA }), (l) => ({ n: meta.lines[l].n }), String, String, String, () => {}, () => {}, (t, a) => avisos.push([t, a]), () => ({ querySelector: () => null }));
  return Object.assign(f, { cfg, avisos, ver: () => f.ocultasDe(cfg.vuelta) });
}
const deOza = Object.keys(monta([]).directFrom(OZA)).map(Number);

test('el 14 apagado en Oza se avisa, y «Mostrar» lo devuelve con «Deshacer»', () => {
  assert.ok(deOza.includes(1400) && deOza.length > 1, String(deOza));
  const sin = deOza.filter((l) => l !== 1400), m = monta([{ id: OZA, lines: sin }]);
  assert.deepStrictEqual(m.ver(), { [OZA]: [1400] });
  assert.match(m.ocultasHtml(OZA, [1400]), /<span>El 14 está oculto<\/span><button data-ver="40" aria-label="Mostrar el 14">Mostrar/);
  m.muestraOcultas(String(OZA));
  assert.deepStrictEqual(m.ver(), {});
  assert.strictEqual(m.avisos[0][0], 'Ya sale el 14');
  m.avisos[0][1].fn();
  assert.deepStrictEqual(m.cfg.vuelta[0].lines, sin);
});

test('quien no ha ocultado nada no ve nada: todas puestas, «todas», con cambio o un destino sin guardar', () => {
  assert.deepStrictEqual(monta([{ id: OZA, lines: deOza }]).ver(), {});
  assert.deepStrictEqual(monta([{ id: OZA, lines: null }]).ver(), {});
  assert.deepStrictEqual(monta([{ id: OZA, lines: [1200], via: { id: 1, lines: [1] } }]).ver(), {});
  assert.deepStrictEqual(monta([{ id: OZA, lines: [1200] }], { temp: true }).ver(), {});
  assert.strictEqual(monta([]).ocultasHtml(OZA, undefined), '');
});

test('las que no van a tu destino no cuentan como ocultas', () => {
  const paran = LIB.P.lineasDe(String(OZA)).map(Number), o = monta([{ id: OZA, lines: [deOza[0]] }]).ver()[OZA];
  assert.ok(paran.some((l) => !deOza.includes(l)));
  assert.deepStrictEqual(o, deOza.slice(1).sort((a, b) => a - b));
});

test('varias líneas, y en inglés', () => {
  const h = monta([]).ocultasHtml(OZA, [1200, 1400, 1500]);
  assert.match(h, /<span>El 12, el 14 y el 12A están ocultos<\/span>/);
  for (const [es, en] of Object.entries({ 'El 14 está oculto': 'The 14 is hidden', 'El 12, el 14 y el 12A están ocultos': 'The 12, the 14 and the 12A are hidden', 'Mostrar': 'Show', 'Mostrar el 12 y el 14': 'Show the 12 and the 14', 'Ya sale el 14': 'Now showing the 14', 'Ya salen el 12 y el 14': 'Now showing the 12 and the 14' })) assert.strictEqual(I.t(es), en);
});
