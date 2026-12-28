// node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MiBusPlanner = require('../planner.js');

// Red de juguete (0,001° de latitud ≈ 111 m):
//   línea 100, sentido 0: A → C → D    sentido 1: D' → C' → A'
//   línea 200, sentido 0: D → A        (va al revés de lo que queremos)
const meta = {
  lines: { 100: { n: '1' }, 200: { n: '2' } },
  stops: { 1: 'A', 2: "A'", 3: 'C', 4: 'D', 5: "D'", 6: "C'" },
  pos: {
    1: [43.0, -8.0], 2: [43.0005, -8.0], 3: [43.01, -8.0],
    4: [43.03, -8.0], 5: [43.0305, -8.0], 6: [43.0105, -8.0],
  },
};
const routes = {
  100: {
    0: [{ n: 50, p: [[1, 0], [3, 5], [4, 12]] }],
    1: [{ n: 50, p: [[5, 0], [6, 7], [2, 12]] }],
  },
  200: { 0: [{ n: 20, p: [[4, 0], [1, 10]] }] },
};
const plan = MiBusPlanner.crear({ meta, routes });
const ORIGEN = [43.0002, -8.0];
const DESTINO = [43.0302, -8.0];

test('paradasCerca: solo las del radio, de la más cercana a la más lejana, con sus líneas', () => {
  const p = plan.paradasCerca(ORIGEN, 400);
  assert.deepEqual(p.map((x) => x.id), ['1', '2']);
  assert.ok(p[0].metros < p[1].metros);
  assert.deepEqual(p[0].lineas.sort(), ['100', '200']);
  assert.equal(p[0].minAndando, 1);
});

test('opcionesDirectas: respeta el sentido del recorrido', () => {
  const o = plan.opcionesDirectas(ORIGEN, DESTINO);
  assert.equal(o.length, 1, JSON.stringify(o));
  assert.equal(o[0].linea, '100');
  assert.equal(o[0].sentido, '0');
  assert.equal(o[0].sube.id, '1');
  assert.equal(o[0].baja.id, '4');
  assert.equal(o[0].minBus, 12);
  assert.equal(o[0].total, o[0].minAndandoIni + o[0].minBus + o[0].minAndandoFin);
});

test('opcionesDirectas: a la vuelta usa el otro sentido', () => {
  const o = plan.opcionesDirectas(DESTINO, ORIGEN);
  const l100 = o.find((x) => x.linea === '100');
  assert.equal(l100.sentido, '1');
  assert.equal(l100.sube.id, '5');
  assert.equal(l100.baja.id, '2');
  assert.ok(o.some((x) => x.linea === '200'), 'la 200 sí sirve en este sentido');
});

test('opcionesDirectas: descarta el bus si andando se llega antes', () => {
  const cerca = [43.0035, -8.0]; // ~370 m: andando ~6 min
  assert.equal(plan.opcionesDirectas(ORIGEN, cerca, { radioM: 400 }).length, 0);
});

test('porParadaDeSubida agrupa las líneas de cada parada', () => {
  const g = plan.porParadaDeSubida(plan.opcionesDirectas(DESTINO, ORIGEN));
  const d = g.find((x) => x.parada.id === '4');
  assert.deepEqual(d.opciones.map((x) => x.linea), ['200']);
});

// ---------- Datos reales (solo si ya existe gtfs/routes.json) ----------
const GTFS = path.join(__dirname, '..', 'gtfs');
const hayRutas = fs.existsSync(path.join(GTFS, 'routes.json'));

test('real: Casa → El Corte Inglés y vuelta', { skip: !hayRutas && 'falta gtfs/routes.json (lo genera tools/gtfs_build.py)' }, () => {
  const real = MiBusPlanner.crear({
    meta: JSON.parse(fs.readFileSync(path.join(GTFS, 'meta.json'), 'utf8')),
    routes: JSON.parse(fs.readFileSync(path.join(GTFS, 'routes.json'), 'utf8')),
  });
  const CASA = [43.362, -8.4185];   // entre Rda. de Nelle 109 y Rda. de Outeiro 249 (aprox.)
  const ECI = [43.3535, -8.404];    // Rúa Ramón y Cajal, 57 (aprox.)
  const ver = (o) => `${o.nombreLinea} ${o.sube.nombre} → ${o.baja.nombre} (${o.minAndandoIni}+${o.minBus}+${o.minAndandoFin} = ${o.total} min)`;

  const ida = real.opcionesDirectas(CASA, ECI);
  const idaRes = real.mejoresPorLinea(ida);
  console.log('Ida:\n  ' + idaRes.map(ver).join('\n  '));
  const doce = idaRes.find((o) => o.nombreLinea === '12');
  const catorce = idaRes.find((o) => o.nombreLinea === '14');
  assert.equal(doce && doce.sube.id, '50', 'el 12 desde Rda. de Nelle, 109');
  assert.equal(catorce && catorce.sube.id, '94', 'el 14 desde Rda. de Outeiro, 249');
  assert.equal(new Set(idaRes.map((o) => o.linea)).size, idaRes.length, 'una opción por línea');

  const vuelta = real.mejoresPorLinea(real.opcionesDirectas(ECI, CASA));
  console.log('Vuelta:\n  ' + vuelta.map(ver).join('\n  '));
  const doceV = vuelta.find((o) => o.nombreLinea === '12');
  const catorceV = vuelta.find((o) => o.nombreLinea === '14');
  assert.equal(doceV && doceV.sube.id, '40', 'vuelta en el 12 desde Av. de Oza, 7');
  assert.equal(catorceV && catorceV.sube.id, '269', 'vuelta en el 14 desde Rda. de Outeiro, Pérez Ardá');
  assert.notEqual(doceV.sentido, doce.sentido, 'la vuelta va en el otro sentido');
});

test('lineasDe: líneas que pasan por una parada, sin repetir', () => {
  assert.deepEqual(plan.lineasDe('1').sort(), ['100', '200']);
  assert.deepEqual(plan.lineasDe('99'), []);
});

test('opcionesConTransbordo: un bus, cambio a pocos metros y otro bus (GTFS real, casa → Marineda)', () => {
  const real = MiBusPlanner.crear({
    meta: JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'meta.json'), 'utf8')),
    routes: JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'routes.json'), 'utf8')),
  });
  // Casa real (Google Maps, 27 nov), no el punto de prueba de más al este.
  const casa = [43.36185, -8.41825], marineda = [43.345977, -8.428935];
  const o = real.opcionesConTransbordo(casa, marineda);
  assert.ok(o.length > 0);
  // El segundo bus siempre es el 11 (1100), el único que llega a Marineda, y nunca la misma línea dos veces.
  for (const x of o) { assert.equal(x.linea2, '1100'); assert.notEqual(x.linea, x.linea2); assert.ok(x.minCambio <= 5); }
  // El 12 (1200) de Nelle cambiando al 11 está entre las opciones.
  assert.ok(o.some((x) => x.linea === '1200' && /Nelle/.test(x.sube.nombre)), JSON.stringify(o.slice(0, 5).map((x) => [x.linea, x.baja.nombre, x.sube2.nombre])));
  // Y el 14 (1400) y el 12A (1500) de Outeiro 249 hasta el 11 de Av. de Arteixo 105 (28 nov, Yomer: «no me aparece»).
  // Desde Vioño se llegaría andando casi igual que esperando al 11, pero a Arteixo 105 también se va andando
  // desde casa (14 min, el Directo): el 14 solo te acerca al mismo 11 (5 + 4 + 2 = 11 min), así que vale.
  for (const l of ['1400', '1500']) {
    assert.ok(o.some((x) => x.linea === l && x.sube.id === '94' && x.sube2.id === '466'), l + ' › 11 desde Rda. de Outeiro, 249');
  }
  // Ordenadas por tiempo total.
  for (let i = 1; i < o.length; i++) assert.ok(o[i - 1].total <= o[i].total);
});

test('andar calibrado con Google desde casa (27 nov): Pla y Cancela 11 min, Av. de Arteixo 105 ~14', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtfs', 'meta.json'), 'utf8'));
  const casa = [43.36185, -8.41825];
  const min = (id) => MiBusPlanner.minAndando(MiBusPlanner.distM(casa, meta.pos[id]));
  assert.equal(min('251'), 11, 'Pla y Cancela, 38: Google dice 800 m y 11 min');
  const arteixo = min('466');
  assert.ok(arteixo >= 13 && arteixo <= 14, 'Av. de Arteixo, fronte ó 105: ' + arteixo);
  assert.ok(min('94') <= 5, 'Rda. de Outeiro, 249: 5 min reales');
});

// Bajada algo más lejos del destino (28 nov, Torre de Hércules): el 6 te deja en Monte Alto, a ~560 m.
// De vuelta salía (subida a ≤ 600 m) y de ida no (bajada a ≤ 400 m), aunque llega igual de rápido que el 3A.
// Con datos fijos: en el GTFS de 2027 el 6A tarda 2 min más y se queda fuera por poco.
test('opcionesDirectas: línea que te baja a ≤ 800 m si llega igual de rápido (el 6 a la Torre)', () => {
  const real = MiBusPlanner.crear({
    meta: JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'gtfs-nov2026', 'meta.json'), 'utf8')),
    routes: JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'gtfs-nov2026', 'routes.json'), 'utf8')),
  });
  const CASA = [43.36185, -8.41825], TORRE = [43.3858, -8.4065], ECI = [43.3555, -8.4045];
  const r = { radioOrigenM: 600, radioDestinoM: 400 };
  const ida = real.opcionesDirectas(CASA, TORRE, r);
  const seis = ida.find((o) => o.nombreLinea === '6');
  assert.ok(seis && seis.amplio, JSON.stringify(ida.map((o) => o.nombreLinea)));
  assert.equal(seis.sube.nombre, 'Av. de Fisterra, 147');
  assert.ok(ida.some((o) => o.nombreLinea === '6A'));
  // Con el 3A desde 1 km (lo que junta planear()), el 6 sigue y no tarda más que él (± 2 min).
  const lejos = real.opcionesDirectas(CASA, TORRE, Object.assign({}, r, { radioOrigenM: 1000 }));
  const tresA = lejos.find((o) => o.nombreLinea === '3A');
  assert.ok(tresA && !tresA.amplio);
  assert.ok(lejos.filter((o) => o.amplio).every((o) => o.total <= tresA.total + 2));
  // Se puede desactivar, y donde ya hay buses cerca no cambia nada (casa → El Corte Inglés: el 12 primero, ninguna «amplio»;
  // desde el paso por cabecera también sale el 20 desde Fisterra 69, más lento).
  assert.equal(real.opcionesDirectas(CASA, TORRE, Object.assign({}, r, { radioDestinoAmplioM: 0 })).length, 0);
  const eci = real.opcionesDirectas(CASA, ECI, r);
  assert.equal(eci[0].nombreLinea, '12');
  assert.ok(!eci.some((o) => o.amplio));
});

test('cabecera: las paradas justo antes de la cabecera sirven para el sentido que sale de ella (el 22 en Pza. Pontevedra)', () => {
  // Línea 900: sentido 1 … P (2 min antes) → J (cabecera); sentido 0 sale de J → F (destino).
  const m = {
    lines: { 900: { n: '22' } },
    stops: { 11: 'Q', 12: 'P', 13: 'J', 14: 'F', 15: 'Lejos' },
    pos: { 11: [43.1, -8.02], 12: [43.1, -8.0], 13: [43.1025, -8.0], 14: [43.12, -8.0], 15: [43.1, -8.05] },
  };
  const r = {
    900: {
      0: [{ n: 40, p: [[13, 0], [14, 6]] }],
      1: [{ n: 40, p: [[15, 0], [11, 10], [12, 18], [13, 20]] }],
    },
  };
  const p = MiBusPlanner.crear({ meta: m, routes: r });
  const o = p.opcionesDirectas([43.1, -8.0], [43.12, -8.0]);
  const sube = o.map((x) => x.sube.id);
  assert.ok(sube.includes('12'), JSON.stringify(o));
  const enP = o.find((x) => x.sube.id === '12');
  assert.equal(enP.minBus, 8); // 2 hasta la cabecera + 6
  assert.equal(enP.sentido, '0');
  // Q está a 10 min de la cabecera (> SIGUE_MIN): no vale para seguir.
  assert.ok(!p.tramos([{ id: '11', minAndando: 0 }], [{ id: '14', minAndando: 0 }]).length);
  // El sentido que llega a la cabecera sigue igual: de Q a P.
  assert.equal(p.tramos([{ id: '11', minAndando: 0 }], [{ id: '12', minAndando: 0 }]).length, 1);
});

test('extremos: primera y última parada del recorrido más frecuente del sentido 0', () => {
  assert.deepEqual(plan.extremos('100'), ['A', 'D']);
  assert.deepEqual(plan.extremos('200'), ['D', 'A']);
  assert.equal(plan.extremos('999'), null);
});

test('tipoDelDia: fechas del GTFS y estimadas hasta 60 días después', () => {
  // Copia fija (13 nov – 31 dic 2026): las fechas de abajo no dependen del feed que haya en gtfs/.
  const idx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'gtfs', 'index.json'), 'utf8'));
  const d = MiBusPlanner.tipoDelDia(idx, '20261201'); // martes
  assert.equal(d.tipo, 'laborable'); assert.equal(d.estimado, false);
  const fin = MiBusPlanner.tipoDelDia(idx, '20270103'); // domingo, tras el GTFS
  assert.equal(fin.tipo, 'domingo o festivo'); assert.equal(fin.estimado, true);
  assert.equal(MiBusPlanner.tipoDelDia(idx, '20270106').tipo, 'domingo o festivo', 'Reyes');
  assert.equal(MiBusPlanner.tipoDelDia(idx, '20280101'), null);
  assert.equal(MiBusPlanner.tipoDelDia(idx, '20200101'), null);
});

// El feed pierde las fechas pasadas: con más laborables de Navidad que normales, enero va con el normal.
const recortado = () => {
  const dias = {};
  for (const f of ['20261216', '20261217', '20261218', '20261221']) dias[f] = [1];
  for (const f of ['20261222', '20261223', '20261224', '20261228', '20261229', '20261230', '20261231']) dias[f] = [0];
  return { hasta: '20261231', dias, tipos: [{ id: 0, nombre: 'laborable', fechas: 7 }, { id: 1, nombre: 'laborable', fechas: 4 }] };
};
test('tipoDelDia: el laborable estimado de enero no es el de Navidad', () => {
  assert.deepEqual(MiBusPlanner.tipoDelDia(recortado(), '20270111'), { pats: [1], tipo: 'laborable', estimado: true });
  // Si solo quedan fechas de Navidad, mejor ese horario que ninguno.
  const solo = recortado(); solo.tipos.pop();
  assert.deepEqual(MiBusPlanner.tipoDelDia(solo, '20270111').pats, [0]);
});

test('horasEnParada: junta los tipos de día y ordena', () => {
  assert.deepEqual(MiBusPlanner.horasEnParada({ l: { 500: { 0: [600, 540], 3: [570] }, 900: { 1: [1] } } }, [0, 3]), { 500: [540, 570, 600] });
});

test('opcionesHora: llegar a las / salir a las, con lo que andas', () => {
  const cands = [
    { parada: 'A', linea: '1', minBus: 20, minPie: 5, minAndar: 6 },
    { parada: 'B', linea: '2', minBus: 10, minPie: 2, minAndar: 12 },
  ];
  const horas = { A: { 1: [540, 560, 580, 600] }, B: { 2: [555, 575, 595] } };
  // Llegar a las 10:00 (600): el 1 de 9:20 llega 9:45 (sales 9:14); el 2 de 9:35 llega 9:47 (sales 9:23) → primero el 2.
  const ll = MiBusPlanner.opcionesHora(cands, horas, 'llegar', 600);
  // Se eligen las que te dejan salir más tarde y se enseñan por hora de salida.
  assert.ok(ll.some((o) => o.linea === '2' && o.pasa === 575 && o.sal === 563));
  assert.ok(ll.some((o) => o.linea === '1' && o.pasa === 560 && o.sal === 554));
  assert.deepEqual(ll.map((o) => o.sal), ll.map((o) => o.sal).slice().sort((a, b) => a - b));
  assert.ok(ll.every((o) => o.llega <= 600));
  // Salir a las 9:00 (540): al 1 de 9:00 no llegas (6 min andando) → 9:20, llega 9:45; el 2 de 9:15 llega 9:27.
  const sa = MiBusPlanner.opcionesHora(cands, horas, 'salir', 540);
  assert.deepEqual([sa[0].linea, sa[0].pasa, sa[0].llega], ['2', 555, 567]);
  assert.ok(sa.every((o) => o.sal >= 540));
  // Sin saber desde dónde sales: sin «sal a las».
  assert.equal(MiBusPlanner.opcionesHora([{ parada: 'A', linea: '1', minBus: 20, minPie: 5, minAndar: null }], horas, 'salir', 540)[0].sal, null);
});

test('opcionesHora: con un cambio, el primer segundo bus al que llegas', () => {
  // El 1 en A (20 min) y 3 andando hasta C; el 7 en C (10 min) y 2 andando al final.
  const c = { parada: 'A', linea: '1', minBus: 20, minPie: 3, minAndar: 5, cambio: { parada: 'C', linea: '7', minBus: 10, minFin: 2 } };
  const horas = { A: { 1: [540, 560] }, C: { 7: [560, 563, 570] } };
  // 9:00 → en C a las 9:23 → el 7 de 9:30 (570; el de 9:23 no da tiempo) → llega 9:42.
  const sa = MiBusPlanner.opcionesHora([c], horas, 'salir', 530);
  assert.deepEqual([sa[0].pasa, sa[0].cambio.pasa, sa[0].llega, sa[0].sal], [540, 570, 582, 535]);
  // El de 9:20 no enlaza con ningún 7 ese día: no sale.
  assert.equal(sa.length, 1);
  // Llegar a las 10:05: solo el de las 9:00.
  assert.deepEqual(MiBusPlanner.opcionesHora([c], horas, 'llegar', 605).map((o) => o.pasa), [540]);
});

test('horasEnParada: en una cabecera, llegada y salida a 1–2 min cuentan una vez (la salida)', () => {
  assert.deepEqual(MiBusPlanner.horasEnParada({ l: { 2000: { 0: [571, 572, 590, 600, 601] } } }, [0]), { 2000: [572, 590, 601] });
});

test('recorridoLinea: paradas de cada sentido, hacia su última parada', () => {
  const r = plan.recorridoLinea('100');
  assert.deepEqual(r.map((x) => x.sentido), ['0', '1']);
  assert.deepEqual(r[0].paradas.map((p) => p.id), ['1', '3', '4']);
  assert.equal(r[0].hacia, 'D');
  assert.equal(r[1].hacia, "A'");
  assert.deepEqual(plan.recorridoLinea('999'), []);
});

test('dondeVa: el bus que llega en N min, interpolado en su recorrido', () => {
  // Línea 100, sentido 0: A(0 min) → C(5) → D(12). Llega a D en 3 min → va entre C y D, a 4/7 de C.
  const x = plan.dondeVa('100', '4', 3);
  assert.equal(x.desde, '3'); assert.equal(x.hasta, '4'); assert.equal(x.cabecera, false);
  assert.ok(Math.abs(x.pos[0] - (43.01 + 0.02 * 4 / 7)) < 1e-9, String(x.pos));
  // En 0 min: en la parada. Más minutos que el recorrido: aún en la cabecera.
  assert.deepEqual(plan.dondeVa('100', '4', 0).pos, [43.03, -8.0]);
  const c = plan.dondeVa('100', '4', 30);
  assert.equal(c.cabecera, true); assert.deepEqual(c.pos, [43.0, -8.0]);
  assert.equal(plan.dondeVa('200', '3', 2), null, 'la 200 no pasa por C');
});

test('opcionesHora: el mismo bus en dos paradas es un solo viaje; último y primero del día', () => {
  const cands = [
    { parada: 'A', linea: '1', minBus: 20, minPie: 4, minAndar: 6 },
    { parada: 'B', linea: '1', minBus: 18, minPie: 4, minAndar: 10 },
  ];
  // El de las 9:40 en A pasa por B a las 9:42: llega a la misma hora (10:04).
  const horas = { A: { 1: [580, 600] }, B: { 1: [582, 602] } };
  const ll = MiBusPlanner.opcionesHora(cands, horas, 'llegar', 630);
  assert.equal(ll.filter((o) => o.llega === 604).length, 1);
  assert.equal(MiBusPlanner.extremoDelDia(cands, horas, 'ultimo').pasa, 602);
  assert.equal(MiBusPlanner.extremoDelDia(cands, horas, 'primero').llega, 604);
  assert.equal(MiBusPlanner.ultimoDia({ hasta: '20261231' }), '20270301');
});
