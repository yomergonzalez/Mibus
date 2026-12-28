'use strict';
// Volver atrás cierra lo de encima en vez de salir de la app (Yomer, 28 dic: «salir de la parada no es tan simple»).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const codigo = html.match(/^const histAhora = [\s\S]*?(?=^\/\/ Un paso atrás)/m)[0].replace(/^function capasN\(\) \{[\s\S]*?^\}/m, '');

// Un historial de mentira: go() avisa después, como el de verdad.
function app() {
  const pila = [null], abiertas = []; let i = 0, avisa;
  const history = { get state() { return pila[i]; }, pushState(s) { pila.length = ++i; pila.push(s); }, go(n) { setTimeout(() => { i += n; avisa(); }, 1); } };
  const sigue = new Function('history', 'addEventListener', 'capasN', 'atras', codigo + '\nreturn histSigue;')(
    history, (_, f) => { avisa = f; }, () => abiertas.length, () => abiertas.pop());
  const espera = () => new Promise((r) => setTimeout(r, 15));
  return { abiertas, donde: () => i, atras: async () => { i--; avisa(); await espera(); }, abre: async (...x) => { abiertas.push(...x); sigue(); await espera(); }, cierra: async (n) => { abiertas.length -= n; sigue(); await espera(); }, sigue, espera };
}

test('atrás cierra solo lo de encima', async () => {
  const a = app();
  await a.abre('inicio'); await a.abre('parada');
  assert.strictEqual(a.donde(), 2);
  await a.atras(); assert.deepStrictEqual(a.abiertas, ['inicio']);
  await a.atras(); assert.deepStrictEqual(a.abiertas, []);
  assert.strictEqual(a.donde(), 0);
});

test('cerrar con ✕ quita su entrada: el siguiente atrás no se pierde', async () => {
  const a = app();
  await a.abre('inicio', 'parada'); await a.cierra(2);
  assert.strictEqual(a.donde(), 0);
});

test('pasar de un panel a otro no mueve el historial', async () => {
  const a = app();
  await a.abre('mapa');
  a.abiertas.pop(); a.sigue(); a.abiertas.push('buses'); a.sigue(); await a.espera();
  assert.strictEqual(a.donde(), 1);
  assert.deepStrictEqual(a.abiertas, ['buses']);
});

test('abrir algo mientras se quita la entrada anterior', async () => {
  const a = app();
  await a.abre('mapa');
  a.abiertas.pop(); a.sigue(); await new Promise((r) => setTimeout(r, 1));
  a.abiertas.push('inicio'); a.sigue(); await a.espera();
  assert.strictEqual(a.donde(), 1);
  assert.deepStrictEqual(a.abiertas, ['inicio']);
});

test('«Inicio» está en el viaje y en los paneles de la parada y la línea', () => {
  assert.match(html, /id="godest">.*<span>Inicio<\/span>/);
  for (const id of ['stsheet', 'pbsheet', 'lnsheet']) {
    const hoja = html.slice(html.indexOf('id="' + id + '" hidden'));
    assert.match(hoja.slice(0, hoja.indexOf('<div class="sheet"')).split('id="wiz"')[0], /class="pie"><button class="godest" data-inicio>/, id);
  }
});
