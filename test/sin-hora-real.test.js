'use strict';
// «Sin hora real» arriba, solo si no la tiene el bus que se enseña (Yomer, 2 ene: salía con el 12 en hora real).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (re) => html.match(re)[0];
const codigo = [/^const REAL_MAX = .*$/m, /^function vieja\(.*$/m, /^function paradasVista\([\s\S]*?\n\}/m, /^function sinReal\(.*$/m].map(saca).join('\n');
const monta = (ida, vista, data) => new Function('cfg', 'tab', 'vista', 'data', codigo + '\nreturn { vieja, paradasVista, sinReal };')({ ida }, 'ida', vista, data);
const ok = { at: Date.now() }, prog = { at: Date.now(), prog: true }, err = { at: Date.now(), err: true };
const IDA = [{ id: 50 }, { id: 94 }], BUS = { stop: 50 };

test('falla otra parada del trayecto: no se avisa', () => {
  for (const otra of [prog, err]) assert.strictEqual(monta(IDA, [BUS], { 50: ok, 94: otra }).sinReal(), false);
});

test('falla la del bus grande: se avisa, aunque la otra vaya bien', () => {
  for (const suya of [prog, err]) assert.strictEqual(monta(IDA, [BUS], { 50: suya, 94: ok }).sinReal(), true);
});

test('sin bus que enseñar, o con el de otro trayecto, cuentan todas', () => {
  for (const v of [[], [{ stop: 7 }]]) {
    assert.strictEqual(monta(IDA, v, { 50: ok, 94: err }).sinReal(), true);
    assert.strictEqual(monta(IDA, v, { 50: ok, 94: ok }).sinReal(), false);
  }
});

test('con cambio cuentan las dos paradas; andando hasta el segundo bus, solo la suya', () => {
  const via = [{ id: 1, via: { id: 2 } }], d = { 1: prog, 2: ok };
  assert.strictEqual(monta(via, [{ stop: 1 }, { stop: 2 }], d).sinReal(), true);
  assert.strictEqual(monta(via, [{ stop: 2 }], d).sinReal(), false);
});

test('una hora de hace más de 3 min, o cuya consulta falló, no es hora real', () => {
  const { vieja } = monta(IDA, [], {}), hace = (s) => ({ at: Date.now() - s * 1000 });
  assert.strictEqual(vieja(hace(60)), false);
  assert.strictEqual(vieja(hace(240)), true);
  assert.strictEqual(vieja(err), true);
  assert.strictEqual(vieja({ at: Date.now(), stale: true }), true);
});

test('lo guardado vuelve con su marca: una hora del horario no pasa por hora real', () => {
  const linea = saca(/^try \{ const l = JSON\.parse\(localStorage\.getItem\("mibus-last"\)\).*$/m), data = {}, at = Date.now() - 60000;
  const l = { 50: { at, lineas: [], prog: true }, 94: { at, lineas: [], stale: true, edad: 300 }, 7: { at: at - 15 * 60000, lineas: [] } };
  new Function('localStorage', 'data', linea)({ getItem: () => JSON.stringify(l) }, data);
  assert.deepStrictEqual(data, { 50: { at, lineas: [], prog: true, stale: false, edad: 0 }, 94: { at, lineas: [], prog: false, stale: true, edad: 300 } });
});
