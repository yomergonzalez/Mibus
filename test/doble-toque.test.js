'use strict';
// Yomer, 2 ene: al ir a tocar «Bus de ida» la página hizo zoom (doble toque en el iPhone).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('dos toques no hacen zoom, pero pellizcar sigue funcionando', () => {
  assert.match(html, /^html\{touch-action:manipulation\}$/m);
  assert.doesNotMatch(html.match(/<meta name="viewport"[^>]*>/)[0], /user-scalable|maximum-scale/);
});

test('un doble toque en «Bus de vuelta» cambia una sola vez; dos toques separados, dos', () => {
  const codigo = html.match(/^const DOBLE_TOQUE_MS[\s\S]*?^\};/m)[0];
  const m = new Function(`let tab = 'ida'; const cfg = { id: 1 }, b = {}, $ = () => b, setTrip = (_, t) => { tab = t; };
    ${codigo}\nreturn { toca: (timeStamp) => { b.onclick({ timeStamp }); return tab; } };`)();
  assert.strictEqual(m.toca(50), 'vuelta');
  assert.strictEqual(m.toca(250), 'vuelta');
  assert.strictEqual(m.toca(1500), 'ida');
});
