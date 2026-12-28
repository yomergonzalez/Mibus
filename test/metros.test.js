'use strict';
// La lista de paradas dice a cuántos metros están (Yomer, 28 dic): de 50 en 50 y por la calle, no en línea recta.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const { t } = require('../i18n.js');
const trozo = html.match(/function metrosTxt\(m\) \{[\s\S]*?\n\}/)[0] + '\n' + html.match(/^const distTxt = .*$/m)[0] + '\n' + html.match(/^const conPalabras = .*$/m)[0];
const { metrosTxt, distTxt, conPalabras } = new Function('RODEO', trozo + '\nreturn { metrosTxt, distTxt, conPalabras };')(1.2);

test('de 50 en 50 metros, y en kilómetros cuando está lejos', () => {
  assert.deepStrictEqual([3, 74, 76, 243, 974, 976, 1240, 2000].map(metrosTxt), ['50 m', '50 m', '100 m', '250 m', '950 m', '1 km', '1,3 km', '2 km']);
  assert.strictEqual(distTxt(200), '250 m'); // 200 m en línea recta son unos 240 por la calle
});

test('el lector de pantalla oye la unidad entera', () => {
  assert.strictEqual(conPalabras('a 250 m de Casa'), 'a 250 metros de Casa');
  assert.strictEqual(conPalabras('Parada nº 50 · a 1,2 km'), 'Parada nº 50 · a 1,2 kilómetros');
  assert.strictEqual(conPalabras('a 1 km'), 'a 1 kilómetro');
});

test('en inglés también', () => {
  const en = { 'a 250 m': '250 m away', 'a 250 metros': '250 metres away', 'a 1,2 km de ti': '1.2 km from you', '250 metros': '250 metres',
    'Parada nº 50 · a 1,2 kilómetros': 'Stop 50 · 1.2 kilometres away', 'Añadir Nelle, 109, a 250 metros de ti': 'Add Nelle, 109, 250 metres from you' };
  for (const [es, x] of Object.entries(en)) assert.strictEqual(t(es), x);
});
