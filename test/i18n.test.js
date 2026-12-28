const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const meta = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'meta.json'), 'utf8'));

test('i18n: los nombres de parada no se traducen', () => {
  const mal = Object.values(meta.stops).filter((n) => I.t(n) !== n);
  assert.deepEqual(mal, []);
});

test('i18n: textos fijos y con números', () => {
  const casos = {
    '¿A dónde vas?': 'Where are you going?',
    'Parada nº 119': 'Stop 119',
    'Parada nº 119 · 5 líneas': 'Stop 119 · 5 lines',
    'Línea 1A': 'Line 1A',
    'en bus': 'on the bus', 'Llegas sobre las 13:24': 'You arrive around 13:24',
    'Elegimos el 12: con el 14 llegas a las 00:52.': 'We picked the 12: with the 14 you arrive at 00:52.',
    'pasa a las 13:05 · en 3 min · hora real': 'comes at 13:05 · in 3 min · live time',
    'Sal a las 09:27 · llegas 09:49': 'Leave at 09:27 · arrive 09:49',
    'Aquí → Marineda City': 'Here → Marineda City',
    'Cambiar a Casa → Pza. de Pontevedra, 8': 'Switch to Home → Pza. de Pontevedra, 8',
    'Horario de domingo o festivo (estimado: aún no está publicado el de ese día)': 'Timetable for Sundays and holidays (estimated: that day’s timetable isn’t out yet)',
    'Sitio · Monumento': 'Place · Monument',
    'Torre de Hércules': 'Tower of Hercules',
    'Datos actualizados hace 12 s': 'Updated 12 s ago',
  };
  for (const [es, en] of Object.entries(casos)) assert.equal(I.t(es), en, es);
});

test('i18n: lo que no conoce lo deja igual y lo apunta', () => {
  assert.equal(I.t('Rúa Real, 1'), 'Rúa Real, 1');
  assert.ok(I.miss.has('Rúa Real, 1'));
});

// Ronda 3 (P4): la etiqueta de la tarjeta grande («Según el horario», con mayúscula) salía en español.
test('i18n: todas las etiquetas de fuente de badge() y la leyenda', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const b = html.match(/function badge\(b\) \{[^\n]*/)[0];
  const textos = [...b.matchAll(/'([A-ZÁÉÍÓÚ][^'<]+)'/g)].map((m) => m[1]);
  assert.deepEqual(textos.sort(), ['Hora aproximada', 'Hora real', 'Según el horario']);
  for (const x of textos.concat(['hora real', 'hora aproximada', 'según el horario', '(según el horario)'])) {
    assert.notEqual(I.t(x), x, x);
  }
  assert.equal(I.t('Según el horario'), 'From the timetable');
});

test('i18n: ronda 3 (sin confirmar, cualquier primer bus, búho)', () => {
  const casos = {
    'Esta hora es la del horario y puede variar. El siguiente con hora real: 18:26': 'This time is from the timetable and may change. Next one with a live time: 18:26',
    'Te vale cualquier UDC hasta las 18:27 (también 18:16 y 18:21)': 'Any UDC up to 18:27 works (also 18:16 and 18:21)',
    'Te vale cualquier 14 hasta las 09:10 (también 09:02)': 'Any 14 up to 09:10 works (also 09:02)',
    'Solo de madrugada los sábados, domingos y festivos: 00:51, 01:51 y 02:51': 'Only in the early hours of Saturdays, Sundays and holidays: 00:51, 01:51 and 02:51',
  };
  for (const [es, en] of Object.entries(casos)) assert.equal(I.t(es), en, es);
});

// Lo que dice la hoja de la línea BUH (index.html, #lnbuh) tiene que seguir siendo verdad con el GTFS nuevo.
test('gtfs: el búho solo va de madrugada en sábado, domingo o festivo, de 00:05 a 05:40', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'index.json'), 'utf8'));
  const nombre = (p) => idx.tipos.find((t) => String(t.id) === String(p)).nombre;
  let mn = Infinity, mx = -Infinity;
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'gtfs', 'stops'))) {
    const st = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'stops', f), 'utf8'));
    for (const l of ['1800', '1801']) for (const [p, ts] of Object.entries(st.l[l] || {})) {
      assert.ok(['sábado', 'domingo o festivo', 'festivo', 'Año Nuevo'].includes(nombre(p)), 'BUH en un día ' + nombre(p));
      mn = Math.min(mn, ...ts); mx = Math.max(mx, ...ts);
    }
  }
  assert.ok(mn >= 5 && mx <= 340, 'BUH de ' + mn + ' a ' + mx + ' min');
});

test('i18n: «Mi parada»', () => {
  const casos = {
    'Mi parada': 'My stop',
    '¿Cuál es tu parada?': 'Which is your stop?',
    'Parada nº 50 · a 1,2 km': 'Stop 50 · 1.2 km away',
    'Guardada con la línea 12. Tócala para ver cuándo pasa': 'Saved with line 12. Tap it to see when it comes',
    'Cómo llegar a Pza. de Ourense, 5': 'Directions to Pza. de Ourense, 5',
  };
  for (const [es, en] of Object.entries(casos)) assert.equal(I.t(es), en, es);
});

// 1 dic: «fijar» y «Mi parada» son ya una sola cosa, guardar la parada desde los resultados.
test('i18n: guardar la parada desde la ruta', () => {
  const casos = {
    'Guardar esta parada': 'Save this stop',
    'Parada guardada': 'Stop saved',
    'Próximo en tu parada guardada': 'Next at your saved stop',
    'La verás en el inicio con el 12 y la primera en tus trayectos': 'You’ll see it on the home screen with the 12 and first in your trips',
    'Guardada con la línea 12. La verás en el inicio': 'Saved with line 12. You’ll see it on the home screen',
    'Guardar en Mis paradas Rda. de Nelle, 109': 'Save Rda. de Nelle, 109 in My stops',
  };
  for (const [es, en] of Object.entries(casos)) assert.equal(I.t(es), en, es);
});

// Compartir (1 dic): textos traducidos y el QR desde vendor/, sin servicios externos.
test('compartir: textos en inglés y QR local', () => {
  for (const x of ['Compartir Corunauta', 'Copiar enlace', 'Enviar el enlace', 'Enlace copiado', 'Tenlo como una app']) assert.notEqual(I.t(x), x, x);
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /loadScript\(PAGES \+ 'vendor\/qrcode\/qrcode\.js'\)/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'vendor', 'qrcode', 'qrcode.js')));
  const q = require('../vendor/qrcode/qrcode.js')(0, 'M'); q.addData('https://corunauta.es/?lang=en&ref=qr'); q.make();
  assert.ok(q.getModuleCount() >= 21);
});

// Vista de parada y compartirla (1 dic): textos y el enlace ?parada= que la abre.
test('parada: textos en inglés y enlace compartido', () => {
  const casos = {
    'Compartir parada': 'Share stop', 'Tu línea': 'Your line', 'Otras líneas en esta parada': 'Other lines at this stop',
    'Parada nº 27 · 10 líneas · a 250 m': 'Stop 27 · 10 lines · 250 m away',
    'Parada nº 27 · 1 línea · a 1,2 km': 'Stop 27 · 1 line · 1.2 km away',
    'Cuándo pasa el bus por Obelisco': 'When the bus comes at Obelisco',
  };
  for (const [es, en] of Object.entries(casos)) assert.equal(I.t(es), en, es);
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /get\('parada'\)[^\n]*openPanel\(pq\)/);
  assert.match(html, /'parada=' \+ p \+ '&'/);
});

// Compartir parada también desde la hoja del mapa (la del trayecto), con un icono en la cabecera.
test('parada: icono de compartir en las dos hojas de parada', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const id of ['stshare', 'pbshare']) assert.match(html, new RegExp('<button class="sx" id="' + id + '" aria-label="Compartir parada">'));
});

// Un solo buscador (1 dic): sin el botón «Mi parada»; «Paradas cerca de ti» y las paradas de cerca de un barrio.
test('inicio: un solo buscador', () => {
  for (const [es, en] of Object.entries({ 'Paradas cerca de ti': 'Stops near you', 'Paradas cerca de Grela': 'Stops near Grela', 'Parada Obelisco: ver buses': 'Stop Obelisco: see buses' })) assert.equal(I.t(es), en, es);
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<b>Mi parada<\/b>/);
  assert.match(html, /function hCercaDe\(\)/);
});

test('i18n: los avisos de Nochevieja y Año Nuevo tienen inglés', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/const AVISOS = \[([\s\S]*?)\n\];/)[1];
  const py = fs.readFileSync(path.join(__dirname, '..', 'tools', 'gtfs_build.py'), 'utf8').match(/^ESPECIALES = \[([\s\S]*?)^\]/m)[1];
  const textos = [...html.matchAll(/\b[ts]: '([^']+)'/g)].map((m) => m[1])
    .concat([...py.matchAll(/'aviso': ((?:'[^']+'\s*)+)/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).join('')));
  assert.equal(textos.length, 6);
  for (const x of textos) assert.notEqual(I.t(x), x, x);
  assert.equal(I.t('Horario de Año Nuevo'), 'Timetable for New Year’s Day');
});
