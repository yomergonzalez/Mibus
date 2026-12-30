/*
 * Mi bus · buscador de destinos («¿A dónde vas?»)
 *
 * Mezcla tres fuentes, de más a menos fiable:
 *   1. Sitios populares de A Coruña (sin red, salen como botones antes de escribir).
 *   2. Calles, portales y sitios de OpenStreetMap: lugares.json, que se descarga al buscar y se consulta en el
 *      móvil. Solo si ahí no hay nada se pregunta al Worker (/api/buscar → Photon), que puede fallar: el
 *      30 dic 2026 Photon rechazaba al Worker y calles que existen salían como «Sin resultados».
 *   3. Nombres de parada (sin red: sirve si el buscador no responde o ya sabes la parada).
 *
 * Todo devuelve { nombre, detalle, tipo, pos: [lat, lon] } con tipo
 * 'popular' | 'sitio' | 'direccion' | 'calle' | 'parada'. pos es lo que recibe
 * planner.opcionesDirectas() como destino.
 *
 * Funciona en el navegador (window.MiBusBuscador) y en Node (require('./buscador.js')).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiBusBuscador = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Coordenadas tomadas de las paradas más cercanas del GTFS; El Corte Inglés, aproximada.
  const POPULARES = [
    { nombre: 'Praza das Conchiñas', detalle: 'Agra do Orzán', pos: [43.36144, -8.41956], alias: ['conchinas', 'conchillas', 'plaza de las conchinas', 'mercado', 'agra', 'orzan'] }, // pin de Yomer (28 nov)
    // Turistas (usabilidad, 30 nov): «Torre de Hercules» sin tilde solo encontraba la parada, no el monumento.
    // Turistas en inglés (30 nov): «tower of hercules», «train station», «beach»…
    { nombre: 'Torre de Hércules', detalle: 'Monumento', pos: [43.3858, -8.4063], alias: ['torre', 'hercules', 'faro', 'torre de hercules', 'tower of hercules', 'tower', 'lighthouse'] },
    { nombre: 'El Corte Inglés', detalle: 'Ramón y Cajal', pos: [43.3535, -8.404], alias: ['corte ingles', 'eci', 'ramon y cajal'] },
    { nombre: 'Hospital (CHUAC)', detalle: 'As Xubias', pos: [43.3445, -8.388], alias: ['chuac', 'hospital', 'urgencias', 'xubias', 'materno', 'emergency'] },
    { nombre: 'Campus de Elviña', detalle: 'Universidade', pos: [43.3335, -8.41], alias: ['campus', 'elvina', 'universidad', 'universidade', 'udc', 'facultad', 'university'] },
    { nombre: 'Marineda City', detalle: 'Centro comercial', pos: [43.346, -8.429], alias: ['marineda', 'centro comercial', 'mall', 'shopping centre', 'shopping center'] },
    // La provisional, hasta que abra la de la Intermodal: Av. do Ferrocarril (sin fecha a 14 dic 2026).
    { nombre: 'Estación de tren', detalle: 'Av. do Ferrocarril', pos: [43.3497, -8.4119], alias: ['tren', 'renfe', 'adif', 'estacion de trens', 'san cristobal', 'train station', 'railway station', 'train'] },
    { nombre: 'Obelisco', detalle: 'Centro', pos: [43.3687, -8.4018], alias: ['obelisco', 'centro', 'cantones', 'marina', 'city centre', 'city center', 'downtown'] },
    // Desde el 3 nov 2026, en la Intermodal. A pie solo se entra por Av. da Sardiñeira, junto a Correos.
    { nombre: 'Estación de autobuses', detalle: 'Intermodal · Av. da Sardiñeira', pos: [43.3530, -8.4103], alias: ['autobuses', 'estacion de buses', 'alsa', 'monbus', 'intermodal', 'estacion intermodal', 'bus station', 'coach station'] },
    { nombre: 'Praza de María Pita', detalle: 'Concello · Cidade Vella', pos: [43.3709, -8.3961], alias: ['maria pita', 'plaza de maria pita', 'ayuntamiento', 'concello', 'ciudad vieja', 'cidade vella', 'town hall', 'city hall', 'old town'] },
    { nombre: 'Playa de Riazor', detalle: 'Riazor · Orzán', pos: [43.3686, -8.4108], alias: ['riazor', 'playa', 'praia', 'orzan', 'playa del orzan', 'estadio', 'beach', 'riazor beach', 'stadium'] },
    { nombre: 'Aquarium Finisterrae', detalle: 'Paseo Marítimo', pos: [43.3810, -8.4080], alias: ['aquarium', 'acuario', 'finisterrae', 'domus', 'casa del hombre'] },
    { nombre: 'Castillo de San Antón', detalle: 'Museo', pos: [43.3672, -8.3891], alias: ['san anton', 'castillo', 'castelo', 'museo arqueologico', 'castle', 'archaeology museum'] },
  ];

  // Los de las páginas destinos/ (?ir=…): los mismos que en tools/destinos_build.py; lo comprueba un test.
  const DESTINOS = {
    'marineda-city': ['Marineda City', [43.34436, -8.42854]],
    'hospital-chuac': ['Hospital (CHUAC)', [43.3445, -8.388]],
    'estacion-intermodal': ['Estación de autobuses', [43.353, -8.4103]],
    'campus-elvina': ['Campus de Elviña', [43.3335, -8.41]],
    'obelisco': ['Obelisco', [43.36866, -8.4022]],
    'praza-de-pontevedra': ['Praza de Pontevedra', [43.3675, -8.40775]],
    'cuatro-caminos': ['Cuatro Caminos', [43.35719, -8.40438]],
    'riazor': ['Playa de Riazor', [43.36915, -8.41138]],
    'torre-de-hercules': ['Torre de Hércules', [43.38594, -8.40652]],
    'espacio-coruna': ['Espacio Coruña', [43.33766, -8.41044]],
  };
  function destino(slug) {
    const d = Object.prototype.hasOwnProperty.call(DESTINOS, slug) ? DESTINOS[slug] : null;
    return d && { nombre: d[0], detalle: '', tipo: 'popular', pos: d[1].slice() };
  }

  function norm(v) {
    return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ¿Todas las palabras de la búsqueda empiezan alguna palabra del texto? («corte ingl» → «El Corte Inglés»)
  function encaja(q, texto) {
    const palabras = norm(texto).split(' ');
    return norm(q).split(' ').every((w) => palabras.some((p) => p.startsWith(w)));
  }

  function distM(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
  }

  function populares(q) {
    const sin = (p) => ({ nombre: p.nombre, detalle: p.detalle, tipo: 'popular', pos: p.pos });
    if (!q || !norm(q)) return POPULARES.map(sin);
    return POPULARES.filter((p) => encaja(q, p.nombre) || p.alias.some((a) => encaja(q, a))).map(sin);
  }

  /**
   * Líneas que nombra la búsqueda: «5», «línea 5», «el 5», «L5», «bus 1A», «UDC». Solo nombre exacto
   * («1» no es el «1A»). Una por nombre (la BUH tiene dos ids). Usabilidad (30 nov): «línea 5» daba
   * «Sin resultados» y «línea 1» sacaba «Linda», y quien ya sabe su línea no tenía por dónde entrar.
   */
  function lineas(q, meta) {
    if (!meta || !meta.lines) return [];
    const s = norm(q).replace(/^(la |el )?(lineas?|autobus|bus|l)(?= ?[0-9])\s*/, '').replace(/^(la |el )?(lineas?|autobus|bus) /, '').replace(/^(el|la) /, '').trim();
    // El búho (BUH) por su nombre: «búho», «nocturno», «bus nocturno», «night bus».
    if (/^(buho|nocturno|bus nocturno|night|night bus|owl)$/.test(s)) return lineas('BUH', meta);
    if (!s || s.length > 4 || s.indexOf(' ') >= 0) return [];
    const out = [];
    for (const id of Object.keys(meta.lines)) {
      const l = meta.lines[id];
      if (l && norm(l.n) === s && !out.some((x) => x.n === l.n)) out.push({ id, n: l.n, c: l.c });
    }
    return out;
  }

  /** Paradas cuyo nombre encaja con la búsqueda (meta = gtfs/meta.json). */
  function paradas(q, meta, max) {
    if (!q || !meta) return [];
    // Por número, el del poste: «529», «parada 529», «nº 529».
    const num = norm(q).match(/^(?:parada |paradas |p |n |no |num |numero )?(\d{1,4})$/);
    if (num) {
      const id = String(Number(num[1])), pos = meta.pos && meta.pos[id];
      return meta.stops && meta.stops[id] && pos ? [{ nombre: meta.stops[id], detalle: 'Parada nº ' + id, tipo: 'parada', pos, id }] : [];
    }
    if (norm(q).length < 3) return [];
    // Usabilidad (30 nov, ronda 2): «Plaza de Ourense» no encontraba «Pza. de Ourense» ni «Ronda de Outeiro»
    // a «Rda. de Outeiro». Se compara también sin el tipo de vía ni las abreviaturas.
    const nq = nucleoCalle(q);
    const out = [];
    for (const id of Object.keys(meta.stops || {})) {
      const pos = meta.pos && meta.pos[id], n = meta.stops[id];
      if (pos && (encaja(q, n) || (nq && encaja(nq, nucleoCalle(n))))) out.push({ nombre: n, detalle: 'Parada nº ' + id, tipo: 'parada', pos, id });
    }
    out.sort((a, b) => a.nombre.length - b.nombre.length);
    return out.slice(0, max || 3);
  }

  // «Rda. de Outeiro» y «Ronda de Outeiro» → «outeiro»: sin el tipo de vía, abreviaturas ni artículos.
  const TIPOS_VIA = new Set(['ronda', 'rda', 'avenida', 'avda', 'av', 'rua', 'r', 'calle', 'c', 'praza', 'pza', 'plaza', 'pr', 'paseo', 'pso',
    'travesia', 'trav', 'rolda', 'camino', 'cmno', 'glorieta', 'glor', 'estrada', 'ctra', 'carretera', 'de', 'da', 'do', 'das', 'dos', 'del', 'la', 'el', 'los', 'las', 'os', 'as', 'a', 'o']);
  function nucleoCalle(nombre) {
    return norm(nombre).split(' ').filter((w) => w && !TIPOS_VIA.has(w)).join(' ');
  }

  /** Número de portal al final de la búsqueda («ronda 200» → { calle: 'ronda', num: 200 }). */
  function conNumero(q) {
    const m = /^(.*?)[\s,]*(?:n(?:º|o|um)?\.?\s*)?(\d{1,4})\s*[a-z]?$/i.exec(String(q || '').trim());
    if (!m || !norm(m[1])) return null;
    return { calle: m[1], num: Number(m[2]) };
  }

  /**
   * Posición aproximada de un portal usando las paradas numeradas de la misma calle
   * («Rda. de Outeiro, 212», «…, 172»): se interpola entre las dos que lo rodean,
   * con las del mismo lado (pares o impares) si hay bastantes. null si no se puede.
   */
  function portal(calle, num, meta) {
    if (!meta || !meta.stops) return null;
    const nucleo = nucleoCalle(calle);
    if (!nucleo) return null;
    const pts = [];
    for (const id of Object.keys(meta.stops)) {
      const m = /^(.*),\s*(\d{1,4})\s*$/.exec(meta.stops[id]);
      const pos = meta.pos && meta.pos[id];
      if (m && pos && nucleoCalle(m[1]) === nucleo) pts.push({ n: Number(m[2]), pos });
    }
    const lado = pts.filter((x) => x.n % 2 === num % 2);
    const usa = (lado.length >= 2 ? lado : pts).sort((a, b) => a.n - b.n);
    if (usa.length < 2) return null;
    const ini = usa[0], fin = usa[usa.length - 1];
    if (num < ini.n - 20 || num > fin.n + 20) return null;
    if (num <= ini.n) return ini.pos;
    if (num >= fin.n) return fin.pos;
    let i = 0;
    while (usa[i + 1].n < num) i++;
    const a = usa[i], b = usa[i + 1], t = b.n === a.n ? 0 : (num - a.n) / (b.n - a.n);
    return [Math.round((a.pos[0] + (b.pos[0] - a.pos[0]) * t) * 1e6) / 1e6, Math.round((a.pos[1] + (b.pos[1] - a.pos[1]) * t) * 1e6) / 1e6];
  }

  /**
   * Si escribes un número y el buscador solo devuelve la calle (OpenStreetMap no tiene ese
   * portal), la fila lleva el número: «Ronda de Outeiro, 200», en su sitio aproximado si hay
   * paradas numeradas en esa calle; si no, la calle avisa de que no sabemos dónde cae el número.
   */
  function conPortal(q, remotos, meta) {
    const c = conNumero(q);
    if (!c || !remotos || !remotos.length) return remotos || [];
    const ya = remotos.some((r) => r.tipo === 'direccion' && new RegExp('\\b' + c.num + '\\b').test(r.nombre));
    if (ya) return remotos;
    const out = [];
    for (const r of remotos) {
      if (r.tipo !== 'calle' || !encaja(c.calle, r.nombre)) { out.push(r); continue; }
      const pos = portal(r.nombre, c.num, meta);
      if (pos) out.push({ nombre: r.nombre + ', ' + c.num, detalle: 'Ubicación aproximada' + (r.detalle && r.detalle !== 'Calle' ? ' · ' + r.detalle : ''), tipo: 'direccion', pos, aprox: true });
      else out.push(Object.assign({}, r, { detalle: 'Calle entera · no encontramos el ' + c.num }));
    }
    // Las que llevan tu número, primero.
    return out.filter((r) => r.aprox).concat(out.filter((r) => !r.aprox));
  }

  /**
   * Junta populares + remotos + paradas, quitando repetidos: mismo nombre (o uno contenido en
   * el otro) a menos de 400 m. Así «El Corte Inglés» no sale dos veces aunque OpenStreetMap
   * lo sitúe algo distinto que la lista de populares.
   */
  function mezclar(q, remotos, meta, max) {
    remotos = conPortal(q, remotos, meta);
    // Las paradas van antes que lo de OpenStreetMap: así no cambian de sitio cuando llega la respuesta
    // remota, y nunca se quitan por parecerse a un sitio («Os Mallos, Biscaia» junto al barrio Os Mallos):
    // una parada lleva a «Ver buses», un sitio a «cómo llegar».
    const pq = paradas(q, meta, 4);
    const todos = remotos.filter((r) => r.aprox).concat(populares(q), pq, remotos.filter((r) => !r.aprox));
    const out = [];
    for (const r of todos) {
      const rep = r.tipo !== 'parada' && out.some((o) => o.tipo !== 'parada' && distM(o.pos, r.pos) < 400 && (norm(o.nombre) === norm(r.nombre) || encaja(o.nombre, r.nombre) || encaja(r.nombre, o.nombre)));
      if (!rep) out.push(r);
    }
    return out.slice(0, max || 8);
  }

  // ---------- Calles y sitios propios (lugares.json, lo genera tools/lugares_build.py) ----------
  const pal = (n) => norm(n).split(' ').filter(Boolean);

  /** lugares.json → lista lista para buscar, con los nombres ya sin tildes y partidos en palabras. */
  function indice(datos) {
    const g = (n) => n / 1e5;
    const fila = (tipo, nombre, detalle, lat, lon, otros, num) => ({
      tipo, nombre, detalle, pos: [g(lat), g(lon)], num: num || [],
      n: [nombre].concat(otros || []).map((x) => ({ t: norm(x), w: pal(x), k: tipo === 'calle' ? nucleoCalle(x) : '' })),
    });
    return datos.calles.map((c) => fila('calle', c[0], datos.zonas[c[1]] || 'Calle', c[2], c[3], c[4], c[5]))
      .concat(datos.sitios.map((s) => fila('sitio', s[0], s[1], s[2], s[3], s[4])));
  }

  // ¿Difieren en una letra como mucho (cambiada, de más, de menos o dos cruzadas)?
  function casiIgual(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  const cabe = (qw, w) => qw.every((a) => w.some((b) => b.startsWith(a)));
  const cabeCasi = (qw, w) => qw.every((a) => w.some((b) => b.startsWith(a) || (a.length >= 5 && (casiIgual(a, b) || casiIgual(a, b.slice(0, a.length))))));

  // Nota de un nombre para la búsqueda: menos es mejor, null si no encaja.
  function nota(q, x, casi) {
    if (x.t === q.t) return 0;
    if (q.k && x.k === q.k) return 0.2; // «orillamar» es la calle, no el bar de ese nombre
    const va = casi ? cabeCasi : cabe;
    if (va(q.w, x.w)) return x.t.startsWith(q.t) ? 2 : 3;
    return q.k && x.k && va(q.k.split(' '), x.k.split(' ')) ? 3 : null;
  }

  function mejores(texto, idx, cerca, soloCalles) {
    // «calle real a coruña»: la ciudad sobra.
    const t = norm(texto).replace(/(.) (?:(?:en )?(?:a|la) )?coruna$/, '$1');
    const q = { t, w: pal(t), k: nucleoCalle(t) };
    if (t.length < 2) return [];
    const via = (n) => ({ rua: 'calle', r: 'calle', c: 'calle', praza: 'plaza', pza: 'plaza', av: 'avenida', avda: 'avenida', rda: 'ronda', rolda: 'ronda' }[n] || n);
    const v = TIPOS_VIA.has(q.w[0]) ? via(q.w[0]) : '';
    for (const casi of [false, true]) {
      const out = [];
      for (const e of idx) {
        if (soloCalles && e.tipo !== 'calle') continue;
        let m = null;
        for (let i = 0; i < e.n.length; i++) { let s = nota(q, e.n[i], casi); if (s != null && i) s += 0.5; /* otro nombre */ if (s != null && (m == null || s < m)) m = s; }
        if (m == null) continue;
        // A igual nombre: el tipo de vía que se escribió, las calles con más portales y lo que queda más cerca.
        if (v && !e.n.some((x) => via(x.w[0]) === v)) m += 0.9;
        m -= Math.min(e.num.length / 3, 60) / 200;
        if (cerca) m += Math.min(distM(cerca, e.pos) / 1000, 5) / 20;
        out.push({ e, m });
      }
      if (out.length) return out.sort((a, b) => a.m - b.m || a.e.nombre.length - b.e.nombre.length).map((x) => x.e);
    }
    return [];
  }

  // El portal `num` de una calle: el suyo, o el más cercano de la misma acera si no está a más de 10 números.
  function portalDe(e, num) {
    let m = null;
    for (let i = 0; i < e.num.length; i += 3) {
      const d = Math.abs(e.num[i] - num);
      if (d <= 10 && d % 2 === 0 && (!m || d < m.d)) m = { d, pos: [e.pos[0] + e.num[i + 1] / 1e5, e.pos[1] + e.num[i + 2] / 1e5] };
    }
    if (!m) return null;
    const r = { nombre: e.nombre + ', ' + num, detalle: (m.d ? 'Ubicación aproximada' : '') + (e.detalle !== 'Calle' ? (m.d ? ' · ' : '') + e.detalle : ''), tipo: 'direccion', pos: m.pos.map((v) => Math.round(v * 1e5) / 1e5) };
    if (m.d) r.aprox = true;
    return r;
  }

  /** Busca en lugares.json. idx = indice(datos); cerca = [lat, lon] para desempatar. */
  function locales(q, idx, cerca, max) {
    const sale = (e) => ({ nombre: e.nombre, detalle: e.detalle, tipo: e.tipo, pos: e.pos });
    const c = conNumero(q), out = [];
    if (c) for (const e of mejores(c.calle, idx, cerca, true).slice(0, 4)) out.push(portalDe(e, c.num) || sale(e));
    // Con el portal exacto en una calle, sobran los aproximados de otras parecidas.
    if (out.some((r) => r.tipo === 'direccion' && !r.aprox)) for (let i = out.length - 1; i >= 0; i--) if (out[i].aprox) out.splice(i, 1);
    // Con número, las calles que sí lo tienen van delante.
    out.sort((a, b) => (a.tipo === 'calle') - (b.tipo === 'calle'));
    for (const e of mejores(q, idx, cerca)) {
      if (out.length >= (max || 6)) break;
      if (!out.some((o) => o.nombre === e.nombre && distM(o.pos, e.pos) < 400)) out.push(sale(e));
    }
    return out.slice(0, max || 6);
  }

  // Una descarga para todas las búsquedas; si falla, se vuelve a intentar en la siguiente.
  let carga = null;
  function cargar(url, f) {
    f = f || (typeof fetch !== 'undefined' ? fetch : null);
    if (!url || !f) return Promise.resolve(null);
    if (!carga) {
      carga = f(url).then((r) => { if (!r.ok) throw new Error('lugares ' + r.status); return r.json(); }).then(indice)
        .catch(() => { carga = null; return null; });
    }
    return carga;
  }

  /**
   * Calles y sitios para lo escrito: primero lugares.json (opts.lugares = su URL) y, si ahí no hay nada, el
   * Worker. Si no contesta ninguno de los dos devuelve [] con `fallo: true`, para no decir «Sin resultados»
   * cuando en realidad no se ha podido buscar; populares y paradas siguen funcionando.
   */
  async function remoto(q, opts) {
    opts = opts || {};
    if (norm(q).length < 3) return [];
    const f = opts.fetch || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return [];
    // Con mala cobertura la descarga puede tardar: a los 8 s se pregunta al Worker, y ella sigue por detrás.
    let reloj = 0;
    const idx = await Promise.race([cargar(opts.lugares, f), new Promise((ok) => { reloj = setTimeout(() => ok(null), 8000); })]);
    clearTimeout(reloj);
    const mios = idx ? locales(q, idx, opts.cerca) : [];
    if (mios.length || !opts.base) return mios;
    const nada = () => (idx ? [] : Object.assign([], { fallo: true }));
    let u = opts.base.replace(/\/$/, '') + '/api/buscar?q=' + encodeURIComponent(q);
    if (opts.cerca) u += '&lat=' + opts.cerca[0].toFixed(2) + '&lon=' + opts.cerca[1].toFixed(2);
    try {
      const r = await f(u, { signal: opts.signal });
      if (!r.ok) return nada();
      const j = await r.json();
      return Array.isArray(j.resultados) ? j.resultados : [];
    } catch (e) {
      return nada();
    }
  }

  /** Buscar con todo: lo que se llama desde la pantalla, con un pequeño retardo al escribir. */
  async function buscar(q, opts) {
    opts = opts || {};
    return mezclar(q, await remoto(q, opts), opts.meta, opts.max);
  }

  return { POPULARES, DESTINOS, destino, populares, lineas, paradas, mezclar, remoto, cargar, indice, locales, buscar, norm, encaja, conNumero, portal, conPortal };
});
