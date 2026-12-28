/*
 * Qué se usa y qué no: cuenta toques por botón, sin saber de quién son.
 *
 * Solo sale del navegador el nombre del botón (de la lista EV) y cuántas veces. Nunca qué parada, línea o destino,
 * lo escrito en el buscador, la ubicación, la hora ni un identificador. El Worker (/api/uso) lo suma en un total
 * por día. Por eso no puede decir cuántas personas hay ni si alguien vuelve: solo totales.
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
    ['inicio_ultimo_origen', '#hbody [data-o]'],
    ['inicio_sugerido', '#hbody [data-p]'],
    ['inicio_linea', '#hbody [data-ln]'],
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

  function nombre(el) {
    if (!el || !el.closest) return null;
    for (var i = 0; i < EV.length; i++) if (el.closest(EV[i][1])) return EV[i][0];
    return null;
  }
  if (typeof document === 'undefined') { module.exports = { EV: EV, SUELTOS: SUELTOS, nombre: nombre }; return; }

  var cola = {}, timer = 0;
  function apagado() { try { return localStorage.getItem(NO) === 't'; } catch (e) { return false; } }
  function cuenta() {
    return !/^(localhost|127\.|\[::1\]|$)/.test(location.hostname) && !navigator.globalPrivacyControl &&
      navigator.doNotTrack !== '1' && !navigator.webdriver && !apagado();
  }
  function n(ev) {
    if (!cuenta()) return;
    cola[ev] = (cola[ev] || 0) + 1;
    if (!timer) timer = setTimeout(envia, 15000); // junta los toques: una petición, no una por botón
  }
  function envia() {
    clearTimeout(timer); timer = 0;
    var c = cola; cola = {};
    if (!Object.keys(c).length || !cuenta()) return;
    // Texto plano: así no hay consulta previa de CORS. Si falla, se pierde: contar nunca estorba a la app.
    try { navigator.sendBeacon(URL_USO, JSON.stringify(c)); } catch (e) {}
  }
  window.USO = { n: n };

  // En captura: antes de que el botón actúe y se repinte. isTrusted: solo toques de verdad, no los .click() del código.
  document.addEventListener('click', function (e) {
    if (!e.isTrusted) return;
    var ev = nombre(e.target); if (ev) n(ev);
  }, true);

  var fuera = 0;
  function abre() {
    var app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    n(app ? 'abre_app' : 'abre_web');
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { fuera = Date.now(); envia(); return; }
    if (fuera && Date.now() - fuera > 30 * 60000) abre(); // media hora fuera: otra apertura
  });
  addEventListener('pagehide', envia);
  abre();
  if (/[?&]parada=\d/.test(location.search)) n('abre_enlace_parada');

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('usono'); if (!b) return;
    function pinta() { b.textContent = apagado() ? 'Volver a contar mi uso' : 'No contar mi uso'; }
    b.onclick = function () {
      cola = {};
      try { if (apagado()) localStorage.removeItem(NO); else localStorage.setItem(NO, 't'); } catch (e) {}
      pinta();
    };
    pinta();
  });
})();
