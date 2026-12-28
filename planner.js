/*
 * Mi bus · planificador de trayectos
 *
 * Funciones puras (sin DOM ni red) para el flujo «Configura tu trayecto»:
 * a partir de un punto de origen y otro de destino, qué paradas tienes cerca
 * y qué líneas te llevan sin transbordo, con el tiempo total estimado.
 *
 * Datos (los genera tools/gtfs_build.py):
 *   meta   = gtfs/meta.json   → { lines: {id: {n, c}}, stops: {id: nombre}, pos: {id: [lat, lon]} }
 *   routes = gtfs/routes.json → { lineId: { sentido: [ { n, p: [[stopId, minDesdeCabecera], …] } ] } }
 *
 * Uso:
 *   const plan = MiBusPlanner.crear({ meta, routes });
 *   plan.paradasCerca([43.362, -8.4185]);
 *   plan.opcionesDirectas([43.362, -8.4185], [43.3535, -8.404]);
 *
 * Funciona en el navegador (window.MiBusPlanner) y en Node (require('./planner.js')).
 *
 * Transbordos: opcionesConTransbordo encadena dos tramos() (cada «subir en X → bajar en Y»)
 * cuya parada de bajada y la de subida del segundo bus están a pocos metros.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiBusPlanner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const R = 6371000;
  const CAMINO = 1.2;        // las calles no son línea recta (Google desde casa: 680 m en recta = 800 m por la calle)
  const PASO = 72;           // metros por minuto andando (~4,3 km/h, con semáforos)
  const AMPLIO_M = 800;      // bajada «un poco más lejos» del destino, si esa línea llega igual de rápido (Torre de Hércules y el 6)
  const AMPLIO_MIN = 2;      // …o hasta 2 min más lenta (el 6A a la Torre: 32 frente a 30; Google la pone primera)
  const ALPIE_M = 1000;      // hasta dónde una parada «se coge andando» desde el origen (mismo km que el Directo lejano)
  const SIGUE_MIN = 3;       // paradas hasta 3 min antes de la cabecera sirven para el sentido que sale de ella (el 22 en Pza. Pontevedra)

  function distM(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function minAndando(m) {
    return Math.max(1, Math.round((m * CAMINO) / PASO));
  }

  function crear(datos) {
    const meta = datos.meta || {};
    const pos = meta.pos || {};
    const nombres = meta.stops || {};
    const lineas = meta.lines || {};
    const routes = datos.routes || {};

    // Índice: parada → recorridos que pasan por ella, con su posición en el recorrido.
    const recorridos = [];
    const porParada = {};
    for (const linea of Object.keys(routes)) {
      for (const sentido of Object.keys(routes[linea])) {
        routes[linea][sentido].forEach((v, variante) => {
          const r = { linea, sentido, variante, paradas: v.p.map((x) => String(x[0])), min: v.p.map((x) => x[1]) };
          recorridos.push(r);
          r.paradas.forEach((id, i) => {
            (porParada[id] = porParada[id] || []).push({ r, i });
          });
        });
      }
    }

    // Paso por la cabecera: casi todas las líneas acaban un sentido en la parada donde empieza el otro
    // y siguen sin esperar (GTFS: 0–1 min de espera). Las últimas paradas antes de esa cabecera (≤ SIGUE_MIN)
    // sirven también para subir al sentido que sale de ella. Caso real (29 nov): en Pza. Pontevedra
    // (IES Eusebio da Guarda) el 22 pasa 2 min antes de salir de Juan Flórez 10, su cabecera hacia
    // Fisterra; el panel de la parada lo anunciaba y la app mandaba a Juan Flórez 10.
    // Solo se indexan las paradas de la cola: desde las del propio sentido todo sigue igual.
    for (const a of recorridos.slice()) {
      const fin = a.paradas[a.paradas.length - 1];
      const tFin = a.min[a.min.length - 1];
      for (const b of recorridos) {
        if (b.linea !== a.linea || b.sentido === a.sentido || b.paradas[0] !== fin || b.cola) continue;
        const enB = new Set(b.paradas);
        let k = a.paradas.length - 1;
        while (k > 0 && tFin - a.min[k - 1] <= SIGUE_MIN && !enB.has(a.paradas[k - 1])) k--;
        if (k === a.paradas.length - 1) continue;
        const r = {
          linea: b.linea, sentido: b.sentido, variante: b.variante, cola: a.sentido,
          paradas: a.paradas.slice(k, -1).concat(b.paradas),
          min: a.min.slice(k, -1).map((m) => m - tFin).concat(b.min),
        };
        recorridos.push(r);
        for (let i = 0; i < a.paradas.length - 1 - k; i++) {
          const id = r.paradas[i];
          // La misma parada puede entrar por varias variantes del sentido: basta una por variante del que sale.
          if ((porParada[id] || []).some((x) => x.r.cola && x.r.linea === r.linea && x.r.sentido === r.sentido && x.r.variante === r.variante)) continue;
          (porParada[id] = porParada[id] || []).push({ r, i });
        }
      }
    }

    function nombreLinea(id) {
      const l = lineas[id];
      return (l && l.n) || String(id);
    }

    function lineasDe(id) {
      const out = [];
      for (const { r } of porParada[id] || []) if (out.indexOf(r.linea) < 0) out.push(r.linea);
      return out;
    }

    /**
     * De dónde a dónde va una línea: [primera, última] parada del recorrido más frecuente del sentido 0
     * (con sus nombres), o null si no está en el GTFS. Para «Línea 5 · Porta Real ⇄ Castrillón».
     */
    function extremos(linea) {
      const s = routes[linea] && (routes[linea]['0'] || routes[linea][Object.keys(routes[linea])[0]]);
      if (!s || !s.length) return null;
      const v = s.reduce((a, b) => ((b.n || 0) > (a.n || 0) ? b : a));
      if (!v.p || v.p.length < 2) return null;
      const nm = (id) => nombres[id] || 'Parada ' + id;
      return [nm(v.p[0][0]), nm(v.p[v.p.length - 1][0])];
    }

    /**
     * Las paradas de una línea en cada sentido, del recorrido más frecuente de cada uno:
     * [{ sentido, hacia: nombre de la última, paradas: [{ id, nombre, min }] }]. Para la página de la línea.
     */
    function recorridoLinea(linea) {
      const out = [];
      for (const sentido of Object.keys(routes[linea] || {})) {
        const vs = routes[linea][sentido];
        if (!vs || !vs.length) continue;
        const v = vs.reduce((a, b) => ((b.n || 0) > (a.n || 0) ? b : a));
        const paradas = (v.p || []).map((x) => ({ id: String(x[0]), nombre: nombres[x[0]] || 'Parada ' + x[0], min: x[1] }));
        if (paradas.length) out.push({ sentido, hacia: paradas[paradas.length - 1].nombre, paradas });
      }
      return out;
    }

    /**
     * Dónde va, más o menos, un bus de `linea` que llega a `paradaId` dentro de `minutos`: se recorre
     * su recorrido hacia atrás esos minutos (los del GTFS entre paradas) y se interpola entre las dos
     * paradas en las que cae. Sin red: sale de la hora de llegada en vivo, no del GPS del bus.
     * Devuelve { pos: [lat, lon], desde: id, hasta: id, cabecera: bool } o null.
     * cabecera = aún no ha salido (faltan más minutos que su recorrido hasta aquí): se pone en la primera parada.
     */
    function dondeVa(linea, paradaId, minutos) {
      let mejor = null;
      for (const { r, i } of porParada[String(paradaId)] || []) {
        if (r.linea !== String(linea) || r.cola) continue;
        // El recorrido más frecuente si la parada está en varias variantes.
        const n = ((routes[r.linea][r.sentido] || [])[r.variante] || {}).n || 0;
        if (!mejor || n > mejor.n) mejor = { r, i, n };
      }
      if (!mejor) return null;
      const { r, i } = mejor;
      const t = r.min[i] - Math.max(0, minutos);
      if (t <= r.min[0]) return pos[r.paradas[0]] ? { pos: pos[r.paradas[0]].slice(), desde: r.paradas[0], hasta: r.paradas[Math.min(1, i)], cabecera: true } : null;
      let k = i;
      while (k > 0 && r.min[k - 1] > t) k--;
      // Entre la parada k-1 (ya pasada) y la k (la siguiente).
      const a = pos[r.paradas[k - 1]], b = pos[r.paradas[k]];
      if (!a || !b) return b ? { pos: b.slice(), desde: r.paradas[k], hasta: r.paradas[k], cabecera: false } : null;
      const tramo = r.min[k] - r.min[k - 1], f = tramo > 0 ? (t - r.min[k - 1]) / tramo : 1;
      return { pos: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], desde: r.paradas[k - 1], hasta: r.paradas[k], cabecera: false };
    }

    /** Paradas con algún recorrido a menos de radioM del punto, de la más cercana a la más lejana. */
    function paradasCerca(punto, radioM, max) {
      radioM = radioM || 400;
      const out = [];
      for (const id of Object.keys(porParada)) {
        const p = pos[id];
        if (!p) continue;
        const m = distM(punto, p);
        if (m <= radioM) out.push({ id, nombre: nombres[id] || 'Parada ' + id, metros: Math.round(m), minAndando: minAndando(m), lineas: lineasDe(id) });
      }
      out.sort((a, b) => a.metros - b.metros);
      return max ? out.slice(0, max) : out;
    }

    /**
     * Cada forma de ir en bus, sin transbordo, de una parada de `desde` a una de `hasta`
     * (listas de paradas, como las de paradasCerca). Respeta el sentido: solo vale si el
     * recorrido pasa por la de subida antes que por la de bajada.
     */
    function tramos(desde, hasta) {
      const fin = {};
      for (const p of hasta) fin[p.id] = p;
      const out = [];
      for (const ini of desde) {
        for (const { r, i } of porParada[ini.id] || []) {
          for (let j = i + 1; j < r.paradas.length; j++) {
            const f = fin[r.paradas[j]];
            if (!f || r.paradas[j] === ini.id) continue;
            out.push({ r, ini, fin: f, minBus: Math.max(1, r.min[j] - r.min[i]) });
          }
        }
      }
      return out;
    }

    /**
     * Opciones directas de origen a destino (puntos [lat, lon]).
     * opts: radioM (400 m por defecto), o radioOrigenM / radioDestinoM por separado;
     * radioDestinoAmplioM (AMPLIO_M; 0 para no usarlo): líneas que te bajan más lejos, solo si no
     * tardan más (± AMPLIO_MIN) que la mejor de las que te bajan dentro de radioDestinoM; van con `amplio: true`.
     * Devuelve una opción por línea y parada de subida (la mejor bajada para esa pareja),
     * ordenadas por tiempo total. No incluye las que tardan más que ir andando.
     */
    function opcionesDirectas(origen, destino, opts) {
      opts = opts || {};
      const radio = opts.radioM || 400;
      const radioDestino = opts.radioDestinoM || radio;
      const desde = paradasCerca(origen, opts.radioOrigenM || radio);
      const andando = minAndando(distM(origen, destino));
      const calcular = (desde, hasta) => {
        const mejor = {};
        for (const t of tramos(desde, hasta)) {
          const total = t.ini.minAndando + t.minBus + t.fin.minAndando;
          const k = t.r.linea + '|' + t.ini.id;
          if (mejor[k] && mejor[k].total <= total) continue;
          mejor[k] = {
            linea: t.r.linea,
            nombreLinea: nombreLinea(t.r.linea),
            sentido: t.r.sentido,
            sube: { id: t.ini.id, nombre: t.ini.nombre },
            baja: { id: t.fin.id, nombre: t.fin.nombre },
            minAndandoIni: t.ini.minAndando,
            minBus: t.minBus,
            minAndandoFin: t.fin.minAndando,
            total,
          };
        }
        let l = Object.keys(mejor).map((k) => mejor[k]);
        if (opts.inclusoSiAndarEsMejor !== true) l = l.filter((o) => o.total < andando);
        return l;
      };
      const hastaCerca = paradasCerca(destino, radioDestino);
      let out = calcular(desde, hastaCerca);
      // Bajada algo más lejos del destino (hasta AMPLIO_M): una línea que no llega a radioDestino pero
      // con la que llegas igual de rápido o antes que con la mejor que sí llega, aunque esa mejor
      // salga de una parada a hasta ALPIE_M del origen (el 3A desde Av. da Habana, a 11 min a pie). Caso real (28 nov):
      // a la Torre de Hércules el 6 te deja en Monte Alto, a 560 m, y desde Av. de Fisterra 147 tardas
      // 29 min puerta a puerta frente a 30 con el 3A (que te deja a 390 m pero sales andando 11 min).
      // Sin esto salía de vuelta (subida a ≤ 600 m) pero no de ida (bajada a ≤ 400 m).
      const amplio = opts.radioDestinoAmplioM == null ? AMPLIO_M : opts.radioDestinoAmplioM;
      if (amplio > radioDestino) {
        const lineas = new Set(out.map((o) => o.linea));
        const ref = calcular(paradasCerca(origen, Math.max(opts.radioOrigenM || radio, ALPIE_M)), hastaCerca);
        const tope = ref.length ? Math.min.apply(null, ref.map((o) => o.total)) : Infinity;
        const extra = calcular(desde, paradasCerca(destino, amplio)).filter((o) => !lineas.has(o.linea) && o.total <= tope + AMPLIO_MIN);
        extra.forEach((o) => { o.amplio = true; });
        out = out.concat(extra);
      }
      out.sort((a, b) => a.total - b.total || a.minAndandoIni - b.minAndandoIni);
      return out;
    }

    /**
     * Una opción por línea: la parada de subida que antes te deja en el destino.
     * Es lo que enseña la pantalla «Tus paradas» (Nelle 109 para el 12, no también Nelle 73).
     */
    function mejoresPorLinea(opciones) {
      const vista = {};
      return opciones.filter((o) => (vista[o.linea] ? false : (vista[o.linea] = true)));
    }

    /** Las opciones agrupadas por parada de subida, como en la pantalla «Tus paradas». */
    function porParadaDeSubida(opciones) {
      const grupos = [];
      const idx = {};
      for (const o of opciones) {
        if (!(o.sube.id in idx)) {
          idx[o.sube.id] = grupos.length;
          grupos.push({ parada: o.sube, minAndando: o.minAndandoIni, total: o.total, opciones: [] });
        }
        grupos[idx[o.sube.id]].opciones.push(o);
      }
      return grupos;
    }

    /**
     * Viajes con un cambio: un bus hasta cerca de otra parada, como mucho `cambioM` andando
     * (250 m por defecto) y otro bus de otra línea hasta el destino.
     * Devuelve, por pareja de líneas y parada de subida, el mejor; ordenados por tiempo total,
     * que incluye la espera MEDIA al segundo bus (minEspera, la mitad de cada cuánto pasa;
     * la espera real se ve en vivo). Como en los directos, no cuenta la espera al primero. Quita los que no ahorran nada
     * frente a andar el tramo de antes o el de después.
     * opts: radioOrigenM (600), radioDestinoM (400), cambioM (250).
     */
    function opcionesConTransbordo(origen, destino, opts) {
      opts = opts || {};
      const desde = paradasCerca(origen, opts.radioOrigenM || 600);
      const hasta = paradasCerca(destino, opts.radioDestinoM || 400);
      const cambioM = opts.cambioM || 250;
      const todas = Object.keys(pos).filter((id) => porParada[id]).map((id) => ({ id, nombre: nombres[id] || 'Parada ' + id, minAndando: 0 }));
      // Segundo tramo: cualquier parada → cerca del destino, indexado por parada de subida.
      const segundo = {};
      for (const t of tramos(todas, hasta)) (segundo[t.ini.id] = segundo[t.ini.id] || []).push(t);
      const vecinas = {};
      const cerca = (id) => vecinas[id] || (vecinas[id] = pos[id] ? paradasCerca(pos[id], cambioM) : []);
      const mejor = {};
      // Espera media al segundo bus: la mitad de cada cuánto pasa. «n» = viajes del sentido en todo el GTFS
      // (6 tipos de día ≈ 5 laborables); en un laborable el bus va de ~7:00 a ~23:30 (990 min).
      const esperas = {};
      const espera = (r) => {
        const k = r.linea + '|' + r.sentido;
        if (!(k in esperas)) {
          const n = (routes[r.linea][r.sentido] || []).reduce((t, v) => t + (v.n || 0), 0);
          esperas[k] = n ? Math.round(Math.min(30, Math.max(4, (990 * 5) / n)) / 2) : 5;
        }
        return esperas[k];
      };
      for (const a of tramos(desde, todas)) {
        for (const c of cerca(a.fin.id)) {
          for (const b of segundo[c.id] || []) {
            if (b.r.linea === a.r.linea) continue;
            const pie = c.id === a.fin.id ? 0 : c.minAndando;
            const esp = espera(b.r);
            const total = a.ini.minAndando + a.minBus + pie + esp + b.minBus + b.fin.minAndando;
            // Si desde la bajada del primero llegas andando igual de rápido (contando la espera), el segundo bus sobra.
            // Salvo si a la parada del segundo también se llega andando desde el origen (≤ 1 km, como el Directo
            // «andando + el 11»): ahí el primer bus solo te acerca a un bus que ibas a coger igual (14 › 11 desde
            // Outeiro 249 en vez de 14 min a pie hasta Arteixo 105), y lo que decide es el filtro de abajo.
            const alPie = pos[c.id] && distM(origen, pos[c.id]) <= ALPIE_M;
            if (!alPie && minAndando(distM(pos[a.fin.id], destino)) <= pie + esp + b.minBus + b.fin.minAndando + 3) continue;
            // Y si andando hasta la parada del segundo tardas lo mismo que en el primer bus, el primero sobra.
            if (pos[c.id] && minAndando(distM(origen, pos[c.id])) <= a.ini.minAndando + a.minBus + pie) continue;
            const k = a.r.linea + '>' + b.r.linea + '|' + a.ini.id;
            if (mejor[k] && mejor[k].total <= total) continue;
            mejor[k] = {
              linea: a.r.linea, nombreLinea: nombreLinea(a.r.linea),
              sube: { id: a.ini.id, nombre: a.ini.nombre },
              baja: { id: a.fin.id, nombre: a.fin.nombre },
              minAndandoIni: a.ini.minAndando, minBus: a.minBus,
              minCambio: pie, minEspera: esp,
              linea2: b.r.linea, nombreLinea2: nombreLinea(b.r.linea),
              sube2: { id: c.id, nombre: c.nombre },
              baja2: { id: b.fin.id, nombre: b.fin.nombre },
              minBus2: b.minBus, minAndandoFin: b.fin.minAndando,
              total,
            };
          }
        }
      }
      // Una por pareja de líneas y parada de subida, las más rápidas primero.
      return Object.keys(mejor).map((k) => mejor[k])
        .sort((x, y) => x.total - y.total || x.minAndandoIni - y.minAndandoIni);
    }

    return { extremos, recorridoLinea, paradasCerca, opcionesDirectas, opcionesConTransbordo, mejoresPorLinea, porParadaDeSubida, tramos, lineasDe, distM, minAndando, dondeVa };
  }

  // ---------- Otro día u hora (horario programado del GTFS) ----------
  const GTFS_GRACE = 60, FESTIVOS_FIJOS = ['0101', '0106'];
  /** Tipo con ese nombre que rige más fechas fuera de Navidad (22 dic – 7 ene). Igual que en el Worker. */
  function tipoHabitual(idx, nombre) {
    const n = {};
    for (const f in idx.dias || {}) {
      const md = f.slice(4);
      if (md < '1222' && md > '0107') for (const p of idx.dias[f]) n[p] = (n[p] || 0) + 1;
    }
    return (idx.tipos || []).filter((x) => x.nombre === nombre)
      .sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || b.fechas - a.fechas)[0];
  }
  /**
   * Tipos de día que rigen una fecha YYYYMMDD según gtfs/index.json: { pats, tipo, estimado }, o null.
   * Los días con horario anunciado aparte (Nochevieja) llevan además `aviso` y `fuente`.
   * Hasta GTFS_GRACE días tras el final del GTFS se estima con el tipo habitual de ese día de la
   * semana (como el Worker: 1 y 6 de enero, festivo).
   */
  function tipoDelDia(idx, ymd) {
    if (!idx || !/^\d{8}$/.test(ymd)) return null;
    const pats = idx.dias && idx.dias[ymd];
    if (pats && pats.length) {
      const t = (idx.tipos || []).find((x) => x.id === pats[0]);
      return { pats, tipo: (t && t.nombre) || '', estimado: false, aviso: (t && t.aviso) || '', fuente: (t && t.fuente) || '' };
    }
    if (!idx.hasta || ymd <= idx.hasta) return null;
    const d = (x) => Date.UTC(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6, 8));
    if ((d(ymd) - d(idx.hasta)) / 864e5 > GTFS_GRACE) return null;
    const wd = new Date(d(ymd)).getUTCDay();
    const nombre = wd === 0 || FESTIVOS_FIJOS.indexOf(ymd.slice(4)) >= 0 ? 'domingo o festivo' : wd === 6 ? 'sábado' : 'laborable';
    const t = tipoHabitual(idx, nombre);
    return t ? { pats: [t.id], tipo: nombre, estimado: true } : null;
  }

  /** Horas de paso (minutos desde las 00:00) por línea en una parada (gtfs/stops/<id>.json) para esos tipos de día. */
  function horasEnParada(parada, pats) {
    const out = {};
    for (const l of Object.keys((parada && parada.l) || {})) {
      const set = new Set();
      for (const p of pats) for (const m of parada.l[l][p] || []) set.add(m);
      // En las cabeceras el GTFS trae la llegada de un sentido y la salida del otro con 1–2 min de
      // diferencia (el 20 en Juan Flórez 10: 9:31 y 9:32): se deja una, la última (la que sale).
      const ts = [...set].sort((a, b) => a - b).filter((m, i, a) => !(i + 1 < a.length && a[i + 1] - m <= 2));
      if (ts.length) out[l] = ts;
    }
    return out;
  }

  /**
   * Qué bus coger a una hora: cands = [{ parada, linea, minBus, minPie, minAndar|null }] (minAndar: de
   * donde sales a la parada, margen incluido), horas = { parada: { linea: [min] } }.
   * modo 'salir': sales a las `min` → el primer bus al que llegas, ordenados por hora de llegada.
   * modo 'llegar': tienes que estar a las `min` → los últimos que llegan a tiempo, el más tardío primero.
   * Con un cambio (ronda 2, n.º 15): el candidato lleva `cambio: { parada, linea, minBus, minFin }`; entonces
   * minBus es el primer bus y minPie lo que andas entre las dos paradas. Se coge el primer segundo bus que pasa
   * al menos 1 min después de llegar a su parada, y la opción lleva `cambio: { parada, linea, pasa }`.
   * Devuelve [{ parada, linea, pasa, llega, sal|null, cambio? }], como mucho `max` (4), sin repetir bus.
   */
  function opcionesHora(cands, horas, modo, min, max) {
    max = max || 4;
    const out = [];
    for (const c of cands) {
      const ts = (horas[c.parada] && horas[c.parada][c.linea]) || [];
      const andar = c.minAndar == null ? 0 : c.minAndar;
      const ts2 = c.cambio ? (horas[c.cambio.parada] && horas[c.cambio.parada][c.cambio.linea]) || [] : null;
      // Hora de llegada saliendo en el bus de las x (null si ese día no hay segundo bus que enlace).
      const viaje = (x) => {
        if (!c.cambio) return { llega: x + c.minBus + c.minPie };
        const t2 = ts2.find((y) => y >= x + c.minBus + c.minPie + 1);
        return t2 == null ? null : { llega: t2 + c.cambio.minBus + c.cambio.minFin, cambio: { parada: c.cambio.parada, linea: c.cambio.linea, pasa: t2 } };
      };
      const una = (x, v) => Object.assign({ parada: c.parada, linea: c.linea, pasa: x, llega: v.llega, sal: c.minAndar == null ? null : x - andar }, v.cambio ? { cambio: v.cambio } : {});
      const vs = ts.map((x) => [x, viaje(x)]).filter((p) => p[1]);
      if (modo === 'salir') vs.filter((p) => p[0] >= min + andar).slice(0, 2).forEach((p) => out.push(una(p[0], p[1])));
      else vs.filter((p) => p[1].llega <= min).slice(-2).forEach((p) => out.push(una(p[0], p[1])));
    }
    // El mismo bus visto en dos paradas tuyas (misma línea, misma llegada) es un solo viaje: se deja
    // el que te deja salir más tarde (ronda 2: «Sal a las 09:53 · llegas 10:17» salía dos veces).
    const sal = (o) => (o.sal == null ? o.pasa : o.sal);
    const mejor = new Map();
    for (const o of out) {
      const k = o.linea + '|' + (o.cambio ? o.cambio.linea + '|' : '') + o.llega, y = mejor.get(k);
      if (!y || sal(o) > sal(y)) mejor.set(k, o);
    }
    const uniq = [...mejor.values()];
    if (modo === 'salir') uniq.sort((a, b) => a.llega - b.llega || b.pasa - a.pasa);
    else uniq.sort((a, b) => sal(b) - sal(a) || a.llega - b.llega);
    // Las mejores, y se enseñan por hora de salida.
    return uniq.slice(0, max).sort((a, b) => sal(a) - sal(b) || a.llega - b.llega);
  }

  /** El último bus del día (o el primero) entre los candidatos: { parada, linea, pasa, llega } o null. */
  function extremoDelDia(cands, horas, cual) {
    let r = null;
    for (const c of cands) {
      const ts = (horas[c.parada] && horas[c.parada][c.linea]) || [];
      if (!ts.length) continue;
      const x = cual === 'primero' ? ts[0] : ts[ts.length - 1];
      if (!r || (cual === 'primero' ? x + c.minBus + c.minPie < r.llega : x > r.pasa)) r = { parada: c.parada, linea: c.linea, pasa: x, llega: x + c.minBus + c.minPie };
    }
    return r;
  }

  /** Último día con horario (publicado o estimado), como «20270131». */
  function ultimoDia(idx) {
    if (!idx || !idx.hasta) return null;
    const d = new Date(Date.UTC(+idx.hasta.slice(0, 4), +idx.hasta.slice(4, 6) - 1, +idx.hasta.slice(6, 8)) + GTFS_GRACE * 864e5);
    return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
  }

  return { crear, distM, minAndando, tipoDelDia, horasEnParada, opcionesHora, extremoDelDia, ultimoDia };
});
