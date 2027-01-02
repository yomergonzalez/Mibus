'use strict';
// Al deslizar, la pantalla temblaba: encajar «Paradas cerca de…» cambiaba el alto de la página en cada scroll, el navegador
// recolocaba el scroll y volvía a empezar (Yomer, 2 ene). El ajuste solo va al pintar o al cambiar el tamaño.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const saca = (re) => html.match(re)[0];

// Una página de mentira: cada px de --aire baja el título `porAire` px, y la barra de abajo mide 62.
function monta({ base, porAire, alto }) {
  const v = {}, escrito = [];
  const px = (k, d) => (k in v ? parseFloat(v[k]) : d);
  const style = { getPropertyValue: (k) => v[k] || '', setProperty: (k, x) => { v[k] = x; escrito.push(k); } };
  const win = { scrollY: 0 };
  const caja = (y) => () => { const t = y() - win.scrollY; return { top: t, bottom: t + 40 }; };
  const yGh = () => base + px('--aire', 0) * porAire + px('--baja', 10);
  const tj = { getBoundingClientRect: caja(() => yGh() + 30) };
  const gh = { textContent: 'Paradas cerca de ti', matches: () => false, querySelector: () => null, nextElementSibling: tj, getBoundingClientRect: caja(yGh) };
  const he = { getBoundingClientRect: caja(() => 450) };
  const list = { style, querySelector: (s) => (s === '.gh' ? gh : s === '.hero' ? he : null), querySelectorAll: () => [] };
  const barra = { offsetHeight: 62, getBoundingClientRect: () => ({ top: alto - 62 }) };
  const nada = { querySelector: () => null, classList: { toggle() {} }, matches: () => false, dataset: {} };
  const document = { querySelector: () => barra, createElement: () => ({ style: {}, offsetHeight: alto, remove() {} }), body: { appendChild() {} } };
  const cola = [];
  const asoma = new Function('$', 'document', 'getComputedStyle', 'requestAnimationFrame', 'win', 'esc', 'ICON',
    (saca(/^let asomaA = [\s\S]*?(?=^addEventListener\('scroll', asoma)/m)).replace(/\bscrollY\b/g, 'win.scrollY') + '\nreturn asoma;')(
    (id) => (id === 'list' ? list : nada), document, () => ({ position: 'fixed' }), (f) => cola.push(f), win, String, {});
  const corre = (e) => { asoma(e); while (cola.length) cola.shift()(); };
  return { corre, win, escrito, yGh, tope: alto - 62 };
}

test('deslizar no cambia el alto de la página', () => {
  const p = monta({ base: 650, porAire: 2, alto: 844 });
  p.corre();
  assert.ok(p.escrito.length, 'al pintar sí se ajusta');
  const y = p.yGh(); p.escrito.length = 0;
  for (const s of [300, 285, 270, 285, 0]) { p.win.scrollY = s; p.corre({ type: 'scroll' }); }
  assert.deepStrictEqual(p.escrito, []);
  assert.strictEqual(p.yGh(), y);
});

test('el título queda justo bajo la barra, baje lo que baje con --aire, y repetirlo no lo mueve', () => {
  for (const porAire of [0.5, 1, 2, 3]) {
    const p = monta({ base: 650, porAire, alto: 844 });
    p.corre();
    assert.ok(Math.abs(p.yGh() - p.tope - 14) <= 1, porAire + ': ' + (p.yGh() - p.tope));
    p.escrito.length = 0; p.win.scrollY = 400; p.corre({ type: 'resize' });
    assert.deepStrictEqual(p.escrito, []);
  }
});
