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
    '6 min en bus + 13 min andando · llegas ≈ 13:24': '6 min by bus + 13 min walk · you arrive ≈ 13:24',
    'pasa a las 13:05 · en 3 min · en vivo': 'comes at 13:05 · in 3 min · live',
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
