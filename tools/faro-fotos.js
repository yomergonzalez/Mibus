// Saca las imágenes fijas del faro (faro/*.webp) de la misma escena que se mueve. Uso: node tools/faro-fotos.js
// Miden 1100 px de diseño de ancho; faro.css las centra con esos números (355 = 550 - 195).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage();
  await p.setContent('<canvas id="faro"></canvas>');
  await p.addScriptTag({ path: path.join(raiz, 'faro.js') });
  for (const [nombre, noche, corta] of [['dia', 0, false], ['noche', 1, false], ['dia-bajo', 0, true], ['noche-bajo', 1, true]]) {
    const url = await p.evaluate(([n, c]) => window.Faro.foto({ min: 9, noche: n, t: 6.6, corta: c, cx: c ? 581 : 550, ancho: 1100, dpr: 1.5, q: .72 }), [noche, corta]);
    fs.writeFileSync(path.join(raiz, 'faro', nombre + '.webp'), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
