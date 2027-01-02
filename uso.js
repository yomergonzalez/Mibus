/*
 * Qué se usa y qué no: cuenta toques por botón, sin saber de quién son.
 *
 * Solo sale del navegador el nombre del botón (de la lista EV) y cuántas veces. Nunca lo escrito en el buscador, la
 * ubicación ni un identificador. Aparte, y cada cosa en su envío: de los destinos buscados, el número de la parada más
 * cercana (destino()), y de las líneas abiertas, su nombre (linea()). Lo escrito solo se envía si la persona pulsa
 * «Dínoslo» en una búsqueda sin resultados, y no pasa por aquí (faltaEnvia() en index.html). El Worker (/api/uso) lo suma en un total por día y,
 * solo aperturas y búsquedas, también por hora. Por eso no puede decir cuántas personas hay ni si alguien vuelve.
 *
 * De dónde viene cada apertura se reduce aquí a una palabra de ORIGENES (de_google, de_anuncio…); la dirección de la
 * que viene no sale del navegador. ve_<origen>: esa apertura llegó a ver algún bus. Nada se guarda en el dispositivo.
 *
 * No cuenta en localhost, con «No rastrear» o Global Privacy Control activos, ni si se pulsó «No contar mi uso»
 * en el pie (clave skipgc, la misma que respeta GoatCounter: un solo botón apaga los dos).
 *
 * Botón nuevo: su línea en EV y su nombre en USO_EVENTOS (cloudflare/worker.js); test/clics.test.js compara las dos.
 */
(function () {
  'use strict';
  var URL_USO = 'https://mibus.ygmessiah.workers.dev/api/uso', NO = 'skipgc';
  // [evento, selector]. Gana el primero que encaje, así que lo concreto va antes que lo general.
  var EV = [
    ['parada_inicio', '.pie [data-inicio]'],
    ['cabecera_inicio', '[data-inicio]'],
    ['cabecera_idioma', '[data-lang]'],
    ['cabecera_actualizar', '#refresh, #upd'],
    ['compartir_abrir', '[data-share]'],
    ['compartir_parada', '#pbshare, #stshare'],
    ['compartir_enviar', '#shgo'],
    ['compartir_copiar', '#shcopy'],
    ['pago_ver', '[data-pay]'],
    ['otro_dia_abrir', '[data-hz]'],
    ['otro_dia_elegir', '#hzdays [data-d]'],
    ['otro_dia_modo', '#hzmode [data-m]'],
    // «¿Qué bus viene?»
    ['voz_abrir', '[data-voz], #pbvoz'],
    ['voz_repetir', '#vzgo'],
    ['voz_aviso', '#vzbody [data-avisa]'],
    ['voz_otra_parada', '#vzbody [data-vzp]'],
    ['voz_buscar', '#vzbuscar'],
    ['voz_apagar', '#vzvoz'],
    ['voz_lector', '#vzquien [data-vq]'],
    // Inicio: «¿A dónde vas?»
    ['inicio_cerca', '#home [data-h="parada"]'],
    ['inicio_otro_origen', '#home [data-h="otro"]'],
    ['inicio_ubicacion', '#home [data-h="loc"]'],
    ['inicio_ir_igualmente', '#home [data-h="anyway"]'],
    ['inicio_guardar_sitio', '#home [data-h="lugar"]'],
    ['inicio_cancelar', '#home [data-h="cancel"]'],
    ['inicio_cerrar', '#hclose'],
    ['inicio_resultado', '#hbody [data-k]'],
    ['inicio_guardado', '#hbody [data-g]'],
    ['inicio_reciente', '#hbody [data-r]'],
    ['inicio_fuera_salida', '#hbody [data-fs]'], // fuera de A Coruña: eligió de dónde sale
    ['inicio_ultimo_origen', '#hbody [data-o]'],
    ['inicio_sugerido', '#hbody [data-p]'],
    ['inicio_falta_enviar', '#hbody [data-h="falta"]'],
    ['inicio_linea', '#hbody [data-ln]'],
    ['inicio_lineas_abrir', '#hbody [data-linea]'],
    ['inicio_buscador', '#hq'],
    ['aviso_ver', '.avisol'],
    ['misparadas_editar', '#hbody [data-mp]'],
    ['misparadas_o_parada_abrir', '#hbody [data-pb]'],
    // Trayecto (pantalla principal)
    ['trayecto_inicio', '#godest'],
    ['trayecto_nuevo', '[data-new], #newtrip, #list [data-a="wizard"]'],
    ['trayecto_cambiar', '#drow [data-dest], #triplist [data-trip]'],
    ['trayecto_lista', '#drow [data-more], #route [data-more]'],
    ['trayecto_borrar', '#triplist .armed[data-del]'],
    ['trayecto_ida_vuelta', '#swap'],
    ['trayecto_guardar_destino', '[data-a="savetemp"]'],
    ['trayecto_ubicacion', '#list [data-a="loc"]'],
    ['trayecto_margen', '[data-a="mg"], #mgplan'],
    ['trayecto_margen_elegir', '#mgopts [data-m]'],
    ['trayecto_bajas_en', '#list [data-baja]'],
    ['trayecto_ver_parada', '#list [data-map]'],
    ['trayecto_guardar_parada', '#list [data-save]'],
    ['trayecto_bus_o_andando', '#list [data-via]'],
    ['trayecto_que_bus_cojo', '#pb'],
    ['trayecto_instalar', '#list [data-a="a2hs"]'],
    ['trayecto_instalar_no', '#list [data-a="a2hsno"]'],
    // Editar paradas y asistente
    ['editar_abrir', '#editbtn'],
    ['editar_recalcular', '#reset'],
    ['editar_linea', '#list [data-l]'],
    ['editar_quitar', '#list [data-rm]'],
    ['editar_anadir', '#res [data-add]'],
    ['asistente_guardar', '#wb [data-a="save"]'],
    // Parada, mapa y línea
    ['parada_guardar', '#pbsave'],
    ['parada_mi_linea', '#pbbody [data-mia]'],
    ['parada_mapa', '#pbmap'],
    ['parada_como_llegar', '#pbgo'],
    ['mapa_como_llegar', '#stgo'],
    ['mapa_todos_los_buses', '#stall'],
    ['mapa_centrar', '#srec'],
    ['linea_abrir', '.alines [data-linea]'],
    ['linea_sentido', '#lnseg [data-k]'],
    ['linea_parada', '#lnlist [data-lp]'],
    ['guardar_confirmar', '#svok'],
    ['guardar_ahora_no', '#svno']
  ];
  // Sin botón: los apunta el código con USO.n('…').
  var SUELTOS = ['abre_web', 'abre_app', 'abre_enlace_parada', 'busca', 'busca_sin_resultado',
    'ruta_ok', 'ruta_mejor_andando', 'ruta_sin_bus', 'ruta_sin_origen'];
  // paginas: desde nuestras páginas de líneas y demás (a ellas se suele llegar por Google). otro_enlace: un ?ref= que
  // no está en REF. directo: no se sabe (enlace por WhatsApp, dirección escrita, favorito, pestaña recargada).
  var ORIGENES = ['anuncio', 'facebook', 'pagina_fb', 'instagram', 'google', 'buscador', 'ia', 'qr', 'compartido',
    'paginas', 'otra_web', 'otro_enlace', 'directo', 'app'];
  SUELTOS = SUELTOS.concat(ORIGENES.map(function (o) { return 'de_' + o; }), ORIGENES.map(function (o) { return 've_' + o; }));
  // Hasta dónde llega la gente: cada paso cuenta una vez por apertura, por muchos toques que haga (ver el bus es ve_).
  // Son totales sueltos: no se sabe qué pasos dio cada cual ni en qué orden.
  var PASOS = {
    paso_busca: ['busca'],
    paso_destino: ['ruta_ok', 'ruta_mejor_andando', 'ruta_sin_bus'],
    paso_guarda: ['trayecto_guardar_destino', 'trayecto_guardar_parada', 'parada_guardar', 'guardar_confirmar', 'asistente_guardar'],
    paso_inicio: ['cabecera_inicio', 'parada_inicio', 'trayecto_inicio']
  };
  SUELTOS = SUELTOS.concat(Object.keys(PASOS));
  // Hasta dónde se baja en «¿A dónde vas?» (hMira() en index.html), una vez por apertura: mira_inicio es que se vio esa
  // pantalla y cada mira_, que ese apartado llegó a verse; desliza_, que se movió la pantalla o la fila de líneas.
  SUELTOS = SUELTOS.concat(['mira_inicio', 'mira_misparadas', 'mira_guardados', 'mira_guardar', 'mira_recientes', 'mira_sugeridos', 'mira_lineas', 'mira_final', 'desliza_inicio', 'desliza_lineas']);
  var REF = { 'anuncio': 'anuncio', 'facebook': 'facebook', 'pagina-fb': 'pagina_fb', 'instagram': 'instagram', 'qr': 'qr',
    'share': 'compartido', 'link': 'compartido', 'parada-qr': 'qr', 'parada-share': 'compartido', 'parada-link': 'compartido' };
  // El ?ref= de nuestros enlaces manda; si no hay, la web de la que viene. Devuelve null si no es una visita nueva:
  // cambiar de idioma recarga la página desde ella misma.
  function origen(busca, viene, casa) {
    var m = /[?&]ref=([^&#]*)/.exec(busca || ''), h = /^[a-z-]+:\/\/([^\/?#:]+)([^?#]*)/i.exec(viene || ''), host = h ? h[1].toLowerCase() : '';
    if (host && host === casa) { if (/^(\/(index\.html)?)?$/.test(h[2])) return null; if (!m) return 'paginas'; }
    if (m) return Object.prototype.hasOwnProperty.call(REF, m[1]) ? REF[m[1]] : 'otro_enlace';
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\./.test(host) || /[?&]fbclid=/.test(busca || '')) return /instagram/.test(host) ? 'instagram' : 'facebook';
    if (!host) return 'directo';
    if (/(^|\.)instagram\.com$|^com\.instagram\./.test(host)) return 'instagram';
    if (/(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai)$|^(gemini\.google|copilot\.microsoft)\.com$/.test(host)) return 'ia';
    if (/^(www\.)?google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/.test(host)) return 'google';
    if (/(^|\.)(bing\.com|duckduckgo\.com|ecosia\.org|qwant\.com|search\.yahoo\.com|search\.brave\.com|yandex\.[a-z]+)$/.test(host)) return 'buscador';
    return 'otra_web';
  }

  function nombre(el) {
    if (!el || !el.closest) return null;
    for (var i = 0; i < EV.length; i++) if (el.closest(EV[i][1])) return EV[i][0];
    return null;
  }
  if (typeof document === 'undefined') { module.exports = { EV: EV, SUELTOS: SUELTOS, ORIGENES: ORIGENES, PASOS: PASOS, nombre: nombre, origen: origen }; return; }

  var cola = {}, destinos = {}, lineas = {}, dados = {}, timer = 0;
  function apagado() { try { return localStorage.getItem(NO) === 't'; } catch (e) { return false; } }
  function cuenta() {
    return !/^(localhost|127\.|\[::1\]|$)/.test(location.hostname) && !navigator.globalPrivacyControl &&
      navigator.doNotTrack !== '1' && !navigator.webdriver && !apagado();
  }
  function n(ev) {
    if (!cuenta()) return;
    cola[ev] = (cola[ev] || 0) + 1;
    for (var p in PASOS) if (!dados[p] && PASOS[p].indexOf(ev) >= 0) { dados[p] = true; cola[p] = 1; }
    if (!timer) timer = setTimeout(envia, 15000); // junta los toques: una petición, no una por botón
  }
  // Lo mismo, pero una sola vez por apertura.
  function una(ev) { if (dados[ev] || !cuenta()) return; dados[ev] = true; n(ev); }
  // Parada más cercana al destino buscado: solo su número, nunca lo escrito ni el punto exacto.
  function destino(id) {
    if (!cuenta() || !/^\d{1,5}$/.test(id)) return;
    destinos[id] = (destinos[id] || 0) + 1;
    if (!timer) timer = setTimeout(envia, 15000);
  }
  // Línea abierta («1A»), desde el inicio, el pie o nuestras páginas de líneas.
  function linea(l) {
    if (!cuenta() || !/^[A-Z0-9]{1,4}$/.test(l)) return;
    lineas[l] = (lineas[l] || 0) + 1;
    if (!timer) timer = setTimeout(envia, 15000);
  }
  // Van en su propio envío: el Worker no recibe el destino ni la línea junto a los toques ni al origen.
  function manda(o) { try { navigator.sendBeacon(URL_USO, JSON.stringify(o)); } catch (e) {} }
  function envia() {
    clearTimeout(timer); timer = 0;
    var c = cola, d = destinos, l = lineas; cola = {}; destinos = {}; lineas = {};
    if (!cuenta()) return;
    // Texto plano: así no hay consulta previa de CORS. Si falla, se pierde: contar nunca estorba a la app.
    if (Object.keys(c).length) manda(c);
    if (Object.keys(d).length) manda({ destinos: d });
    if (Object.keys(l).length) manda({ lineas: l });
  }
  // La pantalla ya enseña algún bus (lo llama index.html en cada repintado): se cuenta una vez por apertura.
  var de = null, visto = false;
  function vio() { if (visto || document.hidden) return; visto = true; if (de) n('ve_' + de); }
  window.USO = { n: n, una: una, vio: vio, destino: destino, linea: linea };

  // En captura: antes de que el botón actúe y se repinte. isTrusted: solo toques de verdad, no los .click() del código.
  document.addEventListener('click', function (e) {
    if (!e.isTrusted) return;
    var ev = nombre(e.target); if (ev) n(ev);
  }, true);

  var fuera = 0;
  function abre(otraVez) {
    var app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    // Recargar o volver a una pestaña de antes no es llegar otra vez desde el anuncio.
    var nav = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (nav && nav.type !== 'navigate') otraVez = true;
    var o = otraVez ? 'directo' : origen(location.search, document.referrer, location.hostname);
    visto = false; dados = {};
    // Cambio de idioma: no es otra apertura. Si el enlace traía ?ref=, aún puede llegar a ver un bus.
    if (!o) { de = !app && /[?&]ref=/.test(location.search) ? origen(location.search, '', '') : null; return; }
    de = app ? 'app' : o;
    n(app ? 'abre_app' : 'abre_web');
    n('de_' + de);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { fuera = Date.now(); envia(); return; }
    if (fuera && Date.now() - fuera > 30 * 60000) abre(true); // media hora fuera: otra apertura
  });
  addEventListener('pagehide', envia);
  abre();
  if (/[?&]parada=\d/.test(location.search)) n('abre_enlace_parada');

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('usono'); if (!b) return;
    function pinta() { b.textContent = apagado() ? 'Volver a contar mi uso' : 'No contar mi uso'; }
    b.onclick = function () {
      cola = {}; destinos = {}; lineas = {};
      try { if (apagado()) localStorage.removeItem(NO); else localStorage.setItem(NO, 't'); } catch (e) {}
      pinta();
    };
    pinta();
  });
})();
