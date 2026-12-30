// node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../buscador.js');
const MiBusPlanner = require('../planner.js');

const GTFS = path.join(__dirname, '..', 'gtfs');
const meta = JSON.parse(fs.readFileSync(path.join(GTFS, 'meta.json'), 'utf8'));
const hayRutas = fs.existsSync(path.join(GTFS, 'routes.json'));

test('populares: sin escribir salen todos; escribiendo, por nombre o alias', () => {
  assert.equal(B.populares('').length, B.POPULARES.length);
  assert.equal(B.populares('hospital')[0].nombre, 'Hospital (CHUAC)');
  assert.equal(B.populares('corte ingl')[0].nombre, 'El Corte Inglés');
  assert.equal(B.populares('Universidad')[0].nombre, 'Campus de Elviña');
  assert.equal(B.populares('renfe')[0].nombre, 'Estación de tren');
  assert.deepEqual(B.populares('zzzz'), []);
});

test('paradas: por nombre, con o sin tildes, y con número', () => {
  const p = B.paradas('outeiro 249', meta);
  assert.equal(p[0].id, '94');
  assert.equal(p[0].tipo, 'parada');
  assert.ok(B.paradas('pérez arda', meta).some((x) => x.id === '269'));
  assert.deepEqual(B.paradas('ou', meta), [], 'menos de 3 letras no busca');
});

test('mezclar: populares primero, sin repetir el mismo sitio de OpenStreetMap', () => {
  const remotos = [
    { nombre: 'El Corte Inglés', detalle: 'Rúa Ramón y Cajal, 57', tipo: 'sitio', pos: [43.3541, -8.4035] },
    { nombre: 'Rúa Ramón y Cajal, 57', detalle: 'Os Mallos', tipo: 'direccion', pos: [43.3541, -8.4036] },
  ];
  const r = B.mezclar('corte ingles', remotos, meta);
  assert.equal(r[0].tipo, 'popular');
  assert.equal(r.filter((x) => B.norm(x.nombre) === 'el corte ingles').length, 1);
  assert.ok(r.some((x) => x.tipo === 'direccion'));
});

test('remoto: llama al Worker con la búsqueda y la zona; si falla devuelve []', async () => {
  let pedido = '';
  const ok = async (u) => { pedido = u; return { ok: true, json: async () => ({ resultados: [{ nombre: 'X', tipo: 'sitio', pos: [43.36, -8.41] }] }) }; };
  const r = await B.remoto('marineda', { base: 'https://w.dev/', fetch: ok, cerca: [43.3621, -8.4183] });
  assert.equal(pedido, 'https://w.dev/api/buscar?q=marineda&lat=43.36&lon=-8.42');
  assert.equal(r.length, 1);
  const falla = async () => { throw new Error('sin red'); };
  const mal = await B.remoto('marineda', { base: 'https://w.dev', fetch: falla });
  assert.equal(mal.length, 0);
  assert.equal(mal.fallo, true, 'no es «Sin resultados»: no se ha podido buscar');
  assert.deepEqual(await B.remoto('ma', { base: 'https://w.dev', fetch: ok }), [], 'menos de 3 letras no llama');
});

test('Worker: Photon → resultados limpios', async () => {
  fs.copyFileSync(path.join(__dirname, '..', 'cloudflare', 'worker.js'), path.join(require('node:os').tmpdir(), 'mibus-worker.mjs'));
  const { photonResultados } = await import(path.join(require('node:os').tmpdir(), 'mibus-worker.mjs'));
  const f = (props, lon, lat) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
  const geo = {
    features: [
      f({ name: 'El Corte Inglés', street: 'Rúa Ramón y Cajal', housenumber: '57', osm_key: 'shop', city: 'A Coruña' }, -8.4035, 43.3541),
      f({ name: 'El Corte Inglés', street: 'Rúa Ramón y Cajal', housenumber: '57', osm_key: 'shop', city: 'A Coruña' }, -8.4036, 43.3542),
      f({ street: 'Ronda de Outeiro', housenumber: '200', district: 'Os Mallos', osm_key: 'place', type: 'house' }, -8.41, 43.356),
      f({ name: 'Ronda de Outeiro', osm_key: 'highway', type: 'street', city: 'A Coruña' }, -8.41, 43.357),
      f({ name: 'El Corte Inglés', osm_key: 'shop', city: 'Madrid' }, -3.69, 40.42),
      f({ osm_key: 'place' }, -8.41, 43.36),
    ],
  };
  const r = photonResultados(geo);
  assert.deepEqual(r.map((x) => x.tipo), ['sitio', 'direccion', 'calle']);
  assert.equal(r[0].detalle, 'Rúa Ramón y Cajal, 57');
  assert.equal(r[1].nombre, 'Ronda de Outeiro, 200');
  assert.deepEqual(r[0].pos, [43.3541, -8.4035]);
});

test('de punta a punta: «corte» → El Corte Inglés → el 12 y el 14 desde casa', { skip: !hayRutas && 'falta gtfs/routes.json' }, () => {
  const destino = B.mezclar('corte', [], meta)[0];
  const plan = MiBusPlanner.crear({ meta, routes: JSON.parse(fs.readFileSync(path.join(GTFS, 'routes.json'), 'utf8')) });
  const ops = plan.mejoresPorLinea(plan.opcionesDirectas([43.362, -8.4185], destino.pos));
  const lineas = ops.map((o) => o.nombreLinea);
  assert.ok(lineas.includes('12') && lineas.includes('14'), lineas.join(','));
});

test('con número: la calle sin portal pasa a «Calle, N» en su sitio aproximado', () => {
  const meta = require('../gtfs/meta.json');
  assert.deepEqual(B.conNumero('ronda 200'), { calle: 'ronda', num: 200 });
  assert.equal(B.conNumero('ronda'), null);
  const rem = [
    { nombre: 'Ronda de Outeiro', detalle: 'Os Mallos', tipo: 'calle', pos: [43.361, -8.4215] },
  ];
  const r = B.mezclar('ronda 200', rem, meta);
  assert.equal(r[0].nombre, 'Ronda de Outeiro, 200');
  assert.equal(r[0].tipo, 'direccion');
  // Entre «Rda. de Outeiro, 172» y «…, 212» (lado par).
  assert.ok(r[0].pos[0] > 43.3562 && r[0].pos[0] < 43.3576, String(r[0].pos));
  // Número fuera de la calle: se queda la calle, avisando.
  const s = B.mezclar('outeiro 9999', rem, meta);
  assert.equal(s[0].nombre, 'Ronda de Outeiro');
  assert.match(s[0].detalle, /no encontramos el 9999/);
  // Si OpenStreetMap ya tiene el portal, no se toca.
  const t = B.mezclar('ronda 200', [{ nombre: 'Ronda de Outeiro, 200', detalle: '', tipo: 'direccion', pos: [43.357, -8.418] }].concat(rem), meta);
  assert.equal(t.filter((x) => /200/.test(x.nombre)).length, 1);
  assert.ok(!t.some((x) => x.aprox));
});

test('lineas: «5», «línea 5», «el 5», «L5», «UDC»; nombre exacto y una por nombre', () => {
  const ids = (q) => B.lineas(q, meta).map((l) => l.n);
  for (const q of ['5', 'línea 5', 'Linea 5', 'la línea 5', 'el 5', 'L5', 'l 5', 'bus 5']) assert.deepEqual(ids(q), ['5'], q);
  assert.deepEqual(ids('1'), ['1'], '«1» no es el «1A»');
  assert.deepEqual(ids('línea 1a'), ['1A']);
  assert.deepEqual(ids('UDC'), ['UDC']);
  assert.deepEqual(ids('buh'), ['BUH'], 'la BUH tiene dos ids: sale una vez');
  for (const q of ['búho', 'nocturno', 'bus nocturno', 'night bus', 'Night']) assert.deepEqual(ids(q), ['BUH'], q);
  for (const q of ['linda', 'lugo', 'hospital', 'línea', '', 'calle 5 de mayo']) assert.deepEqual(ids(q), [], q);
});

test('populares: sitios para turistas, con o sin tildes', () => {
  assert.equal(B.populares('Torre de Hercules')[0].nombre, 'Torre de Hércules');
  assert.equal(B.populares('torre de hércules')[0].nombre, 'Torre de Hércules');
  assert.equal(B.populares('maria pita')[0].nombre, 'Praza de María Pita');
  assert.equal(B.populares('acuario')[0].nombre, 'Aquarium Finisterrae');
  // Al buscar «Torre de Hercules» sale primero el monumento, y no se pierde la parada.
  const m = B.mezclar('Torre de Hercules', [], meta);
  assert.equal(m[0].nombre, 'Torre de Hércules');
});

test('paradas: por número del poste («529», «parada 529», «nº 529»)', () => {
  for (const q of ['529', 'parada 529', 'Parada 529', 'nº 529', 'n 529']) {
    const p = B.paradas(q, meta);
    assert.equal(p.length, 1, q);
    assert.equal(p[0].id, '529');
  }
  assert.deepEqual(B.paradas('99999', meta), []);
  assert.equal(B.paradas('5', meta)[0].id, '5', 'la parada nº 5 también sale (la línea 5 va aparte)');
});

test('populares: también en inglés, para turistas', () => {
  assert.equal(B.populares('tower of hercules')[0].nombre, 'Torre de Hércules');
  assert.equal(B.populares('train station')[0].nombre, 'Estación de tren');
  assert.equal(B.populares('bus station')[0].nombre, 'Estación de autobuses');
  assert.equal(B.populares('beach')[0].nombre, 'Playa de Riazor');
  assert.equal(B.populares('old town')[0].nombre, 'Praza de María Pita');
});

test('paradas: con el nombre como se dice («Plaza de Ourense», «Ronda de Outeiro»)', () => {
  assert.ok(B.paradas('Plaza de Ourense', meta).some((p) => p.nombre === 'Pza. de Ourense'));
  assert.ok(B.paradas('Ronda de Outeiro', meta).every((p) => /Outeiro/.test(p.nombre)));
  assert.ok(B.paradas('Ronda de Outeiro', meta).length > 0);
});

test('mezclar: las paradas no se quitan por estar junto a un sitio con el mismo nombre', () => {
  const m = B.mezclar('Os Mallos', [{ nombre: 'Os Mallos', tipo: 'sitio', pos: [43.355, -8.413] }], meta);
  assert.ok(m.filter((r) => r.tipo === 'parada').length >= 2, m.map((r) => r.nombre).join(', '));
  assert.ok(m.some((r) => r.tipo === 'sitio'));
  // Y van antes que lo remoto, para que no cambien de sitio cuando llega.
  assert.ok(m.findIndex((r) => r.tipo === 'parada') < m.findIndex((r) => r.tipo === 'sitio'));
});
