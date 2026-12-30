// Panel de llegadas dentro del chat (MCP Apps, worker.js): sin buses a la vista dice cuándo pasa el siguiente
// según el horario, no presume de «hora real», y se lee de noche aunque el chat mande sus colores.
import test from 'node:test';
import assert from 'node:assert/strict';

const RD = globalThis.Date;
let now = 0, feed = [];
globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
const IDX = { hasta: '20261231', dias: { 20261227: [1], 20261228: [2] }, tipos: [{ id: 1, nombre: 'domingo o festivo' }, { id: 2, nombre: 'laborable' }] };
const STOPS = {
  50: { id: 50, l: { 1200: { 1: [447, 500, 1370], 2: [420, 441] }, 1800: { 1: [330] } } },
  94: { id: 94, l: { 1400: { 1: [470, 1300], 2: [425] } } }
};
globalThis.fetch = async (u) => {
  u = String(u);
  const js = (x) => Response.json(x);
  if (u.endsWith('gtfs/index.json')) return js(IDX);
  const m = u.match(/gtfs\/stops\/(\d+)\.json/);
  if (m && STOPS[m[1]]) return js(STOPS[m[1]]);
  if (u.includes('func=7')) return js({ iTranvias: { actualizacion: {
    lineas: [{ id: 1200, lin_comer: '12', color: '019f02' }, { id: 1400, lin_comer: '14', color: '8a2be2' }, { id: 1800, lin_comer: 'BUH' }],
    paradas: [{ id: 50, nombre: 'Rda. de Nelle, 109' }, { id: 94, nombre: 'Rda. de Outeiro, 249' }] } } });
  if (u.includes('itranvias')) return js({ buses: { lineas: feed } });
  return new Response('', { status: 404 });
};

let n = 0;
async function rpc(ruta, h, mi, method, params) {
  now = RD.UTC(2026, 11, 27, h - 1, mi); // domingo, UTC+1
  const w = (await import('../cloudflare/worker.js?panel=' + n++)).default;
  const r = await w.fetch(new Request('https://x' + ruta, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), {}, { waitUntil() {} });
  return (await r.json()).result;
}
const ida = (h, mi) => rpc('/mcp', h, mi, 'tools/call', { name: 'proximos_buses', arguments: { trayecto: 'ida' } });

test('de madrugada: primer bus de tus líneas, con la hora de salir, y sin decir «hora real»', async () => {
  feed = [];
  const r = await ida(5, 11);
  const [a, b] = r.structuredContent.paradas;
  assert.deepEqual(a.llegadas, []);
  assert.equal(a.siguiente.linea, '12'); // el búho (05:30) no es de este trayecto
  assert.equal(a.siguiente.hora, '07:27');
  assert.equal(a.siguiente.sal, '07:20');
  assert.equal(a.siguiente.primero, true);
  assert.equal(a.siguiente.manana, false);
  assert.equal(b.siguiente.hora, '07:50');
  assert.match(r.content[0].text, /primer bus, según el horario: línea 12 a las 07:27, salir a las 07:20/);
  assert.doesNotMatch(r.content[0].text, /hora real|en vivo/);
});

test('de noche, cuando ya no quedan: el primero de mañana, con el horario de mañana', async () => {
  feed = [];
  const x = (await ida(23, 30)).structuredContent.paradas[0].siguiente;
  assert.equal(x.hora, '07:00');
  assert.equal(x.manana, true);
});

test('un bus que ya pasó antes de su hora no se vuelve a ofrecer', async () => {
  feed = [];
  const x = (await ida(22, 45)).structuredContent.paradas[0]; // 22:50 está en la lista, pero no llegas
  assert.equal(x.llegadas.length, 1);
  assert.equal(x.siguiente.manana, true);
});

test('con un bus al que llegas no hay «siguiente» y el texto dice hora real', async () => {
  feed = [{ linea: 1200, buses: [{ bus: 301, tiempo: '12' }] }];
  const r = await ida(7, 15);
  assert.equal(r.structuredContent.paradas[0].siguiente, undefined);
  assert.match(r.content[0].text, /hora real/);
});

test('el MCP público también lo dice, y con cualquier línea', async () => {
  feed = [];
  const w = await rpc('/mcp/public', 4, 0, 'tools/call', { name: 'proximos_buses', arguments: { numero_parada: 50 } });
  assert.equal(w.structuredContent.paradas[0].siguiente.hora, '05:30');
  assert.match(w.content[0].text, /línea BUH a las 05:30/);
});

test('el panel usa sus propios colores: los del chat llegan como light-dark() y no se leían de noche', async () => {
  const c = (await rpc('/mcp', 5, 11, 'resources/read', { uri: 'ui://mibus/llegadas.html' })).contents[0];
  assert.doesNotMatch(c.text, /var\(--color-/);
  assert.match(c.text, /\[data-theme=dark\]\{color-scheme:dark/);
  assert.doesNotMatch(c.text, /Mi bus|[Ee]n vivo|programado<|🕒|🚶/);
  assert.deepEqual(c._meta.ui.csp.resourceDomains, ['https://corunauta.es']);
});

test('MCP público: las estaciones son las de ahora, no las paradas con el nombre de la antigua', async () => {
  const viejo = globalThis.fetch;
  const paradas = [[9, 'Cabaleiros, fronte á Estación Autobuses'], [74, 'Cabaleiros, Estación Autobuses'], [99, 'Rda. de Outeiro, 109'], [119, 'Estación de Trens, glorieta'], [256, 'Av. da Sardiñeira, Estación de Buses'], [264, 'Rda. de Outeiro, Hotel Avenida'], [562, 'Av. do Ferrocarril, 14'], [567, 'Av. do Ferrocarril, 33']];
  globalThis.fetch = async (u) => (String(u).includes('func=7') ? Response.json({ iTranvias: { actualizacion: { lineas: [{ id: 1100, lin_comer: '11' }], paradas: paradas.map(([id, nombre]) => ({ id, nombre })) } } }) : viejo(u));
  try {
    const busca = async (texto) => (await rpc('/mcp/public', 12, 0, 'tools/call', { name: 'buscar_parada', arguments: { texto } })).content[0].text;
    for (const q of ['estación de autobuses', 'Estación de buses', 'intermodal']) { const t = await busca(q); assert.match(t, /Sardiñeira/, q); assert.doesNotMatch(t, /Cabaleiros/, q); }
    assert.match(await busca('estación de tren'), /Ferrocarril/);
    assert.match(await busca('cabaleiros estación autobuses'), /Cabaleiros/);
  } finally { globalThis.fetch = viejo; }
});
