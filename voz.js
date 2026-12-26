/*
 * «¿Qué bus viene?»: la parada en la que estás y sus próximos buses, dichos en voz alta, y el aviso a 2 minutos.
 * Para quien no ve la pantalla o no quiere mirarla.
 *
 * Aquí va lo que no toca la página (qué parada, qué se dice y cuándo se avisa), para poder probarlo en Node:
 * test/voz.test.js. La hoja, el altavoz y la vibración están en index.html.
 *
 * Las frases van en los dos idiomas aquí y no en i18n.js: se dicen enteras, no se pintan por trozos.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiBusVoz = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const AVISO_MS = 2 * 60000;   // se avisa cuando faltan 2 minutos
  const LLEGA_MS = 30000;       // y otra vez cuando está llegando: es cuando hay que levantar la mano
  const MISMO_MS = 8 * 60000;   // entre dos consultas, el mismo bus no se mueve más que esto
  const CERCA_M = 1000;         // más lejos, no es «tu parada»
  const GPS_MIN_M = 25;         // un móvil en la calle rara vez acierta más: la acera de enfrente entra aquí

  // Las abreviaturas de los nombres, enteras: el sintetizador lee «Rda.» como «erre de a».
  const ABREV = [[/\bRda\./gi, 'Ronda'], [/\bAvda\./gi, 'Avenida'], [/\bAv\./gi, 'Avenida'], [/\bPza\./gi, 'Plaza'], [/\bGlor\./gi, 'Glorieta'],
    [/\bCarret\./gi, 'Carretera'], [/\bUrb\./gi, 'Urbanización'], [/\bEdif\./gi, 'Edificio'], [/\bFdez\./gi, 'Fernández'], [/\bRonda\./gi, 'Ronda']];
  function hablado(nombre) {
    let s = String(nombre == null ? '' : nombre);
    for (const [re, x] of ABREV) s = s.replace(re, x);
    return s.trim();
  }

  /*
   * Qué parada es la tuya. cerca: planner.paradasCerca (de más cerca a más lejos). acc: error del GPS en metros.
   * Con el error del GPS no se distingue una acera de la otra, y enfrente el bus va al revés: si entre las que
   * podrían ser hay una guardada, es esa; si no, la más cercana, y `duda` dice que hay otra igual de posible.
   */
  function elegirParada(cerca, acc, guardadas) {
    const ps = (cerca || []).filter((p) => p.metros <= CERCA_M);
    if (!ps.length) return null;
    const margen = Math.max(GPS_MIN_M, Math.min(acc || 0, 150));
    const posibles = ps.filter((p) => p.metros <= ps[0].metros + margen);
    const g = (guardadas || []).map(String);
    const mia = posibles.find((p) => g.includes(String(p.id)));
    const parada = mia || ps[0];
    return { parada, enElla: parada.metros <= Math.max(40, margen), duda: mia ? null : posibles[1] || null };
  }

  // Hacia dónde va una línea al salir de una parada: nombres de final de recorrido (vacío = termina ahí).
  function destinos(plan, linea, parada) {
    const out = [];
    for (const r of plan.recorridoLinea(String(linea))) {
      const pasa = r.paradas.slice(0, -1).some((p) => String(p.id) === String(parada));
      if (pasa && !out.includes(r.hacia)) out.push(r.hacia);
    }
    return out;
  }

  // Qué decir de la otra parada posible: adónde va allí una línea, mejor si es una que también pasa por la tuya (las dos
  // aceras). El número del cartel no le sirve a quien no lo ve. null = ninguna línea sigue desde allí.
  function haciaDuda(plan, mia, otra) {
    const m = (mia.lineas || []).map(String), ls = (otra.lineas || []).map(String);
    for (const l of ls.filter((x) => m.includes(x)).concat(ls.filter((x) => !m.includes(x)))) {
      const h = destinos(plan, l, otra.id);
      if (h.length) return { linea: l, hacia: h };
    }
    return null;
  }

  // El próximo bus de cada línea, por orden de llegada. buses: [{ linea, at, prog, old }] ya ordenados.
  function porLinea(buses) {
    const vistas = new Set();
    return buses.filter((b) => !vistas.has(Number(b.linea)) && vistas.add(Number(b.linea)));
  }

  const minutos = (at, now) => Math.max(0, Math.round((at - now) / 60000));

  // ---------- Aviso ----------
  // Sigue al mismo bus entre consultas (la hora baila uno o dos minutos). buses: los de esa parada, recién pedidos.
  function seguir(aviso, buses) {
    let mejor = null;
    for (const b of buses) {
      if (Number(b.linea) !== Number(aviso.linea)) continue;
      const d = Math.abs(b.at - aviso.at);
      if (d <= MISMO_MS && (!mejor || d < Math.abs(mejor.at - aviso.at))) mejor = b;
    }
    if (!mejor) return Object.assign({}, aviso, { faltas: (aviso.faltas || 0) + 1 });
    return Object.assign({}, aviso, { at: mejor.at, prog: !!mejor.prog, old: !!mejor.old, faltas: 0 });
  }
  // Qué toca ahora: 'avisar' (2 minutos), 'llega', 'perdido' (dos consultas buenas seguidas sin ese bus, o ya pasó) o null.
  // aviso.avisado: el de 2 minutos ya sonó.
  function toca(aviso, now) {
    if (aviso.at < now - 60000 || aviso.faltas >= 2) return 'perdido';
    if (aviso.at - now <= LLEGA_MS) return 'llega';
    return !aviso.avisado && aviso.at - now <= AVISO_MS ? 'avisar' : null;
  }
  // Cada cuánto se pregunta: iTranvías admite pocas consultas, y lejos de la hora no hace falta más.
  function cadaMs(aviso, now) { return aviso && aviso.at - now <= 6 * 60000 ? 30000 : 60000; }

  // Dónde se da el permiso de ubicación: cambia con el móvil y el navegador, y «actívalo en el navegador» no le dice nada
  // a quien no ve la pantalla. En iPhone es el ajuste del sistema: { ios, app }; app vacía = Safari (o la app instalada).
  function navegador(ua, ios) {
    const m = /(CriOS|FxiOS|EdgiOS)/.exec(ua || '');
    return { ios: !!ios, app: m ? { CriOS: 'Chrome', FxiOS: 'Firefox', EdgiOS: 'Edge' }[m[1]] : '' };
  }

  // ---------- Frases ----------
  const FR = {
    es: {
      buscando: 'Buscando tu parada.',
      consultando: (p) => 'Consultando ' + p + '.',
      sinPermiso: (n) => 'No tengo permiso para ver tu ubicación. ' + (n.ios
        ? 'En el iPhone, abre Ajustes, Privacidad y seguridad, Localización, ' + (n.app || 'Sitios web de Safari') + ', y elige «Al usar la app».'
        : 'En los ajustes del navegador, abre Configuración de sitios, Ubicación, y permite corunauta.es.') +
        ' Después vuelve aquí, pulsa «Recargar la página» y, cuando te pregunte, elige Permitir. Si prefieres no darlo, pulsa «Buscar mi parada».',
      sinUbicacion: 'No encuentro tu ubicación. Prueba otra vez, o pulsa «Buscar mi parada».',
      lejos: 'No hay ninguna parada a menos de un kilómetro de ti. Pulsa «Buscar mi parada».',
      sinConexion: 'No he podido cargar las paradas. Comprueba la conexión y prueba otra vez.',
      sinDatos: 'No hay datos de iTranvías ahora mismo. Prueba otra vez en medio minuto.',
      sinBuses: 'No viene ningún bus ahora mismo.',
      linea: (n) => (n === 'BUH' ? 'Búho' : 'Línea ' + n),
      la: (n) => (n === 'BUH' ? 'el búho' : 'la línea ' + n),
      lineas: (ns, hacia) => (ns.length > 1 ? 'Líneas ' + ns.join(', ') + (hacia ? '. La ' + ns[0] + ', ' + hacia : '') : 'Línea ' + ns[0] + (hacia ? ', ' + hacia : '')) + '.',
      hacia: (h) => (h.length ? 'hacia ' + h.join(' o ') : ''),
      finaliza: 'termina aquí',
      en: (m, prog) => (m < 1 ? (prog ? 'en menos de un minuto' : 'llegando') : m === 1 ? 'en 1 minuto' : 'en ' + m + ' minutos'),
      prog: 'según horario', old: 'sin señal, hora aproximada',
      estas: (p, id) => 'Parece que estás en ' + p + ', parada número ' + id + '.',
      cercana: (p, id, m) => 'Tu parada más cercana es ' + p + ', parada número ' + id + ', a ' + m + ' metros.',
      elegida: (p, id) => p + ', parada número ' + id + '.',
      duda: (p, id, l, h) => 'Muy cerca hay otra, ' + p + ', parada número ' + id + '. ' + (h ? 'Allí, ' + l + ' va ' + h + '. ' : '') + 'Si estás en esa, elígela en «Otras paradas cerca».',
      mas: (n) => (n === 1 ? 'Y una línea más en la lista.' : 'Y ' + n + ' líneas más en la lista.'),
      avisoOn: (l, m) => 'Aviso puesto. Te avisaré cuando falten 2 minutos para que llegue ' + l + ', y otra vez cuando esté llegando. Ahora faltan ' + m + '. Deja esta pantalla abierta.',
      avisoYa: (l, cuando) => l + ' ya llega, ' + cuando + '.',
      avisoCerca: (l, cuando) => 'Aviso puesto. ' + l + ', ' + cuando + '. Te avisaré cuando esté llegando. Deja esta pantalla abierta.',
      avisoOff: 'Aviso quitado.',
      avisar: (l, cuando) => 'Atención. ' + l + ', ' + cuando + '. Te aviso otra vez cuando esté llegando.',
      // seguro = dato en vivo y reciente; si no, no se dice que el bus está ahí.
      llega: (l, seguro) => 'Atención. ' + l + (seguro ? ', está llegando.' : ', debería estar llegando. No tengo su posición en vivo.'),
      perdido: (l) => 'Ya no veo ese bus: ' + l + '. Puede que haya pasado. Pulsa «¿Qué bus viene?» para saber el siguiente.',
    },
    en: {
      buscando: 'Finding your stop.',
      consultando: (p) => 'Checking ' + p + '.',
      sinPermiso: (n) => 'I don’t have permission to see your location. ' + (n.ios
        ? 'On your iPhone, open Settings, Privacy & Security, Location Services, ' + (n.app || 'Safari Websites') + ', and choose “While Using the App”.'
        : 'In your browser settings, open Site settings, Location, and allow corunauta.es.') +
        ' Then come back here, press “Reload the page” and, when asked, choose Allow. If you’d rather not, press “Find my stop”.',
      sinUbicacion: 'I can’t find your location. Try again, or press “Find my stop”.',
      lejos: 'There is no stop within a kilometre of you. Press “Find my stop”.',
      sinConexion: 'I couldn’t load the stops. Check your connection and try again.',
      sinDatos: 'No data from iTranvías right now. Try again in half a minute.',
      sinBuses: 'No buses coming right now.',
      linea: (n) => (n === 'BUH' ? 'Night bus' : 'Line ' + n),
      la: (n) => (n === 'BUH' ? 'the night bus' : 'line ' + n),
      lineas: (ns, hacia) => (ns.length > 1 ? 'Lines ' + ns.join(', ') + (hacia ? '. The ' + ns[0] + ', ' + hacia : '') : 'Line ' + ns[0] + (hacia ? ', ' + hacia : '')) + '.',
      hacia: (h) => (h.length ? 'towards ' + h.join(' or ') : ''),
      finaliza: 'ends here',
      en: (m, prog) => (m < 1 ? (prog ? 'in less than a minute' : 'arriving now') : m === 1 ? 'in 1 minute' : 'in ' + m + ' minutes'),
      prog: 'timetable only', old: 'no signal, approximate time',
      estas: (p, id) => 'You seem to be at ' + p + ', stop number ' + id + '.',
      cercana: (p, id, m) => 'Your nearest stop is ' + p + ', stop number ' + id + ', ' + m + ' metres away.',
      elegida: (p, id) => p + ', stop number ' + id + '.',
      duda: (p, id, l, h) => 'There is another one very close, ' + p + ', stop number ' + id + '. ' + (h ? 'There, ' + l + ' goes ' + h + '. ' : '') + 'If you are at that one, choose it under “Other stops nearby”.',
      mas: (n) => (n === 1 ? 'And one more line in the list.' : 'And ' + n + ' more lines in the list.'),
      avisoOn: (l, m) => 'Alert set. I’ll tell you when ' + l + ' is 2 minutes away, and again when it is arriving. It is now ' + m + ' away. Keep this screen open.',
      avisoYa: (l, cuando) => l + ' is almost here, ' + cuando + '.',
      avisoCerca: (l, cuando) => 'Alert set. ' + l + ', ' + cuando + '. I’ll tell you when it is arriving. Keep this screen open.',
      avisoOff: 'Alert removed.',
      avisar: (l, cuando) => 'Attention. ' + l + ', ' + cuando + '. I’ll tell you again when it is arriving.',
      llega: (l, seguro) => 'Attention. ' + l + (seguro ? ', is arriving.' : ', should be arriving. I don’t have its live position.'),
      perdido: (l) => 'I can’t see that bus any more: ' + l + '. It may have passed. Press “Which bus is coming?” for the next one.',
    },
  };
  const DICHOS = 4; // líneas que se dicen; las demás quedan en la lista
  function frases(lang) {
    const F = FR[lang] || FR.es;
    // «en 4 minutos, según horario»: un horario nunca se dice como si fuera en vivo.
    const cuando = (b, now) => F.en(minutos(b.at, now), b.prog) + (b.prog ? ', ' + F.prog : b.old ? ', ' + F.old : '');
    // b.n: número de línea; b.hacia: destinos().
    const bus = (b) => F.linea(b.n) + ', ' + (F.hacia((b.hacia || []).map(hablado)) || F.finaliza);
    // sitio: { id, nombre, metros, enElla, elegida, duda: { id, nombre, n, hacia } }
    const donde = (s) => {
      const p = hablado(s.nombre);
      return s.elegida ? F.elegida(p, s.id) : s.enElla ? F.estas(p, s.id) : F.cercana(p, s.id, Math.max(10, Math.round(s.metros / 10) * 10));
    };
    const resumen = (s, buses, now) => {
      const ls = porLinea(buses), out = [donde(s)];
      if (!ls.length) out.push(F.sinBuses);
      for (const b of ls.slice(0, DICHOS)) out.push(bus(b) + ', ' + cuando(b, now) + '.');
      if (ls.length > DICHOS) out.push(F.mas(ls.length - DICHOS));
      if (s.duda) {
        const h = s.duda.hacia || [];
        out.push(F.duda(hablado(s.duda.nombre), s.duda.id, h.length ? F.la(s.duda.n) : '', F.hacia(h.map(hablado))));
      }
      return out.join(' ');
    };
    return Object.assign({}, F, { cuando, bus, donde, resumen });
  }

  return { AVISO_MS, LLEGA_MS, navegador, hablado, elegirParada, destinos, haciaDuda, porLinea, minutos, seguir, toca, cadaMs, frases };
});
