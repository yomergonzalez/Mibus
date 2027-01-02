/*
 * Interfaz en inglés sin paso de build (usabilidad, 30 nov: turistas). El español del código sigue siendo
 * la fuente: este fichero traduce lo que se pinta, buscando cada texto en EN (texto exacto) o en PAT (textos
 * con números o nombres). Un MutationObserver traduce el HTML estático mientras se lee y todo lo que la app
 * pinta después, antes de que el navegador lo muestre.
 *
 * Idioma: ?lang=en|es en la URL, si no el que se eligió con el botón ES · EN (localStorage), si no el del
 * navegador (español, gallego, catalán o euskera → español; cualquier otro → inglés).
 * No se traducen nombres de paradas, calles ni sitios: son los que se ven en la calle.
 */
(function () {
  'use strict';
  var KEY = 'mibus-lang';
  function elegir() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) {}
    if (q === 'en' || q === 'es') return q;
    var g = null;
    try { g = localStorage.getItem(KEY); } catch (e) {}
    if (g === 'en' || g === 'es') return g;
    var ls = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'es']);
    return /^(es|gl|ca|eu)\b/i.test(ls[0] || 'es') ? 'es' : 'en';
  }
  var NODE = typeof document === 'undefined';
  var lang = NODE ? 'en' : elegir();

  // ---------- Textos exactos y con partes variables ([regex sobre el texto entero, reemplazo]) ----------
  var EN = {
    // Cabecera, arranque y pie
    'Cargando…': 'Loading…', 'Actualizar': 'Refresh', 'Actualizando…': 'Updating…', 'Actualizando': 'Updating', 'Sin hora real': 'No live times', 'probando otra vez…': 'trying again…', 'No llegan las horas reales': 'Live times aren’t coming through', 'No llegan las horas reales. Reintentar': 'Live times aren’t coming through. Retry', 'Cambiar margen': 'Change buffer', 'Datos actualizados ahora': 'Updated just now', 'ahora': 'now',
    'No hace falta saber tu parada.': 'No need to know your stop.', 'Buscando tu bus…': 'Finding your bus…',
    '¿A dónde vas?': 'Where are you going?', 'A dónde vas': 'Where are you going', 'Bus de vuelta': 'Bus back', 'Bus de ida': 'Bus there',
    'Tus destinos': 'Your destinations', 'Nuevo destino': 'New destination', 'Un destino más': 'One more destination', 'Sin trayectos': 'No trips',
    'Bus urbano de A Coruña en tiempo real': 'A Coruña city buses in real time',
    'Cómo ir a Marineda, el hospital, las estaciones…': 'How to get to Marineda, the hospital, the stations… (in Spanish)',
    'Todas las líneas, con paradas y horarios': 'All lines, with stops and timetables (in Spanish)',
    'Bus en voz alta para personas ciegas o con baja visión': 'Buses out loud for blind and low-vision people (in Spanish)', 'Usarlo desde Claude o ChatGPT': 'Use it from Claude or ChatGPT (in Spanish)',
    // Compartir
    'Compartir Corunauta': 'Share Corunauta', 'Que lo escanee con la cámara del móvil': 'Let them scan it with their phone camera',
    'Código QR con el enlace a corunauta.es': 'QR code with the link to corunauta.es', 'Enviar el enlace': 'Send the link', 'Copiar enlace': 'Copy link',
    'Enlace copiado': 'Link copied', 'Tenlo como una app': 'Keep it as an app', 'No se pudo cargar el QR. Copia el enlace.': 'Couldn’t load the QR code. Copy the link.',
    'Al abrirlo, en el menú del navegador: «Añadir a pantalla de inicio». En iPhone, en Safari: botón Compartir → «Añadir a pantalla de inicio».': 'Once it’s open, in the browser menu: “Add to Home screen”. On iPhone, in Safari: Share button → “Add to Home Screen”.',
    'Al abrirlo en Safari: botón Compartir → «Añadir a pantalla de inicio».': 'Once it’s open in Safari: Share button → “Add to Home Screen”.',
    'Cuándo pasa tu bus en A Coruña y cuándo tienes que salir.': 'When your bus comes in A Coruña and when you need to leave.',
    'Paradas cerca de ti': 'Stops near you', 'Compartir parada': 'Share stop', 'Tu línea': 'Your line', 'Otras líneas en esta parada': 'Other lines at this stop', 'Quitar de Mis paradas': 'Remove from My stops',
    'Dinos a dónde vas: te damos la parada buena, en el sentido correcto, y cuándo salir para no perder el bus. No hace falta saber tu parada.': 'Tell us where you are going: we give you the right stop, in the right direction, and when to leave so you don’t miss the bus. No need to know your stop.',
    'Horas reales de iTranvías (Compañía de Tranvías de A Coruña). Se actualiza cada 30 s. Contamos de forma anónima y sin cookies las visitas, su hora, de qué web llegan, los botones pulsados, hasta dónde se baja en el inicio, las líneas abiertas y la parada más cercana al destino buscado. Lo que escribes en el buscador no se guarda, salvo que pulses «Dínoslo».': 'Live times from iTranvías (Compañía de Tranvías de A Coruña). Updates every 30 s. We count visits, their time, the site they come from, button taps, how far down the home screen people scroll, the lines opened and the stop nearest to the destination searched, anonymously and without cookies. What you type in the search box isn’t stored unless you tap “Tell us”.', 'No contar mi uso': 'Don’t count my use', 'Volver a contar mi uso': 'Count my use again',
    // «¿Qué bus viene?» (lo que se dice en voz alta está en voz.js)
    '¿Qué bus viene?': 'Which bus is coming?', 'Te lo decimos en voz alta': 'We say it out loud', 'Buses en tu parada': 'Buses at your stop',
    'Escuchar y avisarme': 'Listen and alert me', 'Buscar mi parada': 'Find my stop', 'Próximos buses': 'Next buses', 'Otras paradas cerca': 'Other stops nearby',
    'Recargar la página': 'Reload the page',
    '¿Usas VoiceOver, TalkBack u otro lector de pantalla?': 'Do you use VoiceOver, TalkBack or another screen reader?', 'Sí, que lo lea mi lector': 'Yes, let my screen reader read it', 'No, que hable la app': 'No, let the app speak',
    'Voz de la app': 'App voice', 'Si usas VoiceOver o TalkBack y prefieres que lo lea él, apágala.': 'If you use VoiceOver or TalkBack and would rather it read this, turn it off.',
    'Avísame a 2 minutos': 'Alert me at 2 minutes', 'Quitar aviso': 'Remove alert', 'Horas cargadas': 'Times loaded',
    'El aviso suena con esta pantalla abierta y el móvil desbloqueado. También vibra, si tu móvil lo permite.': 'The alert sounds with this screen open and the phone unlocked. It also vibrates, if your phone allows it.',
    'El aviso suena con esta pantalla abierta y el móvil desbloqueado. En iPhone suena pero no vibra: las webs no pueden.': 'The alert sounds with this screen open and the phone unlocked. On iPhone it sounds but doesn’t vibrate: websites can’t.',
    // Planificador clásico
    '¿Qué bus cojo?': 'Which bus do I take?', 'Llegar a las': 'Arrive by', 'Salir a las': 'Leave at', 'Quiero llegar a las': 'I want to arrive by', 'Quiero salir a las': 'I want to leave at',
    'Día': 'Day', 'Hoy': 'Today', 'Mañana': 'Tomorrow', 'Pasado': 'Day after', 'Calcular': 'Calculate', 'Cambiar': 'Change', 'Calculando…': 'Calculating…',
    '«Llegada»: contando lo que andas desde que bajas. Son las horas del horario de Tranvías; con tráfico pueden cambiar.': '“Arrival” includes the walk after you get off. These are Tranvías timetable times; traffic can change them.',
    '«Sal»: llegas a la parada justo cuando pasa': '“Leave”: you reach the stop just as it comes',
    'No hay buses para esa hora.': 'No buses at that time.', 'llegada': 'arrival', 'Sal': 'Leave',
    'Hace falta el Worker para el horario.': 'The timetable needs the Worker.', 'No se pudo consultar el horario. Prueba otra vez.': 'Couldn’t load the timetable. Try again.',
    'Añadir parada: calle, sitio o nombre': 'Add a stop: street, place or name', 'Buscar parada por calle, sitio o nombre': 'Search a stop by street, place or name',
    'Volver a calcular las paradas de este trayecto': 'Recalculate the stops for this trip', 'Editar paradas': 'Edit stops', 'Listo': 'Done',
    // Margen
    '¿Cuánto antes quieres llegar a la parada?': 'How early do you want to get to the stop?',
    'Por si el bus se adelanta o tardas en salir. Lo sumamos a lo que tardas andando.': 'In case the bus is early or you’re slow to leave. We add it to your walking time.',
    'Justo': 'Just in time', 'Nada a tiempo': 'Nothing in time',
    // Lista principal
    'Próximo bus': 'Next bus', 'Próximo al que llegas': 'Next one you can catch', 'Próximo en tu parada guardada': 'Next at your saved stop', 'Próximo en tu parada': 'Next at your stop', 'Pasa a las': 'Comes at', 'Línea': 'Line', 'margen': 'margin', 'Ya está aquí': 'It’s here', 'Sin datos ahora mismo': 'No data right now',
    'Llegando': 'Arriving', 'Si pierdes este': 'If you miss this one', 'el': 'the', 'Subes en': 'Get on at', 'Bajas en': 'Get off at', 'Llegas a las': 'You arrive at', 'a las': 'at', 'Está llegando, no te da tiempo:': 'Arriving now, you won’t make it:', 'Antes pasa uno, no te da tiempo:': 'One comes earlier, you won’t make it:',
    '¿Otro día u hora?': 'Another day or time?', 'Ver parada': 'See stop', 'Dónde coger el bus': 'Where to get the bus', 'Parada cerca de ti': 'Stop near you',
    'hora real': 'live time', '(hora real)': '(live time)', 'Sin resultados': 'No results', 'Mapa de la parada': 'Stop map', 'Hora real': 'Live time', 'hora aproximada': 'rough time', 'Hora aproximada': 'Rough time', 'según el horario': 'from the timetable', 'Según el horario': 'From the timetable', 'llegando': 'arriving',
    '(pasa antes del que te da tiempo)': '(comes before the one you can catch)', '(según el horario)': '(from the timetable)', '(hora aproximada)': '(rough time)', '(aprox.)': '(approx.)',
    '¿Cómo se paga el bus?': 'How do I pay for the bus?', 'Mirando…': 'Checking…', 'Sin datos de iTranvías ahora mismo.': 'No data from iTranvías right now.',
    'Sin buses próximos': 'No buses coming', 'Sin buses próximos ahora mismo.': 'No buses coming right now.', 'No se pudo conectar con iTranvías. Prueba a actualizar.': 'Couldn’t reach iTranvías. Try refreshing.',
    'No hay paradas. Añade una abajo.': 'No stops. Add one below.', 'No hay paradas. Pulsa «Editar paradas» para añadir una.': 'No stops. Tap “Edit stops” to add one.',
    'Dinos a dónde vas y te damos la parada y el bus.': 'Tell us where you are going and we give you the stop and the bus.', 'Buscar destino': 'Find a destination', '＋ Configura tu trayecto': '＋ Set up your trip',
    'Llegas justo': 'You’ll just make it', '¿Te da tiempo a llegar?': 'Can you make it?', 'Llegas a la parada justo cuando pasa': 'You reach the stop just as it comes', 'Activa la ubicación y te lo digo': 'Turn on location and I’ll tell you',
    'Quizá no llegas': 'You might not make it', 'No llegas andando': 'You can’t make it walking', 'Es el próximo, pero no da tiempo': 'It’s the next one, but there isn’t time', 'Ya estás en la parada': 'You’re already at the stop',
    '¡Sal ya!': 'Leave now!', 'en bus': 'on the bus', 'si sales ya, llegas justo': 'if you leave now, you’ll just make it', 'estás aquí': 'you’re here',
    '¿Cómo quieres ir?': 'How do you want to go?', 'Fijar arriba': 'Pin to top', 'Guardar esta parada': 'Save this stop', 'esta parada': 'this stop', 'Parada guardada': 'Stop saved', 'Sale en el inicio · toca para quitarla': 'Shows on the home screen · tap to remove', 'Guardada. La verás en el inicio': 'Saved. You’ll see it on the home screen', 'La verás en el inicio y la primera en tus trayectos': 'You’ll see it on the home screen and first in your trips',
    'No sabemos qué líneas paran aquí.': 'We don’t know which lines stop here.', 'Líneas': 'Lines', 'Quitar parada': 'Remove stop', 'Deshacer': 'Undo', 'Mostrar': 'Show',
    'Deja al menos una línea. Si esta parada no te sirve, quítala.': 'Keep at least one line. If this stop is no use, remove it.',
    // Instalar
    'Tenlo a mano como una app': 'Keep it handy like an app', 'Ábrelo desde tu pantalla de inicio, sin buscarlo.': 'Open it from your home screen, no searching.',
    'En Safari: botón Compartir → «Añadir a pantalla de inicio».': 'In Safari: Share button → “Add to Home Screen”.', 'En el menú del navegador (⋮) → «Añadir a pantalla de inicio».': 'In the browser menu (⋮) → “Add to Home screen”.',
    'Añadir': 'Add', 'Añadir un sitio': 'Add a place', 'Destino guardado': 'Saved destination', 'Ayer': 'Yesterday', 'Lugar guardado': 'Saved place', 'No, gracias': 'No, thanks',
    // Mapa y parada
    'Cargando el mapa…': 'Loading the map…', 'Centrar en ti y la parada': 'Centre on you and the stop', 'Cerrar': 'Close', 'Todos los buses de esta parada': 'All buses at this stop',
    'Se abre en tu app de mapas': 'Opens in your maps app', 'Cómo llegar': 'Directions', 'Cómo llegar andando': 'Walking directions', 'Toca para mover el mapa': 'Tap to move the map',
    'No se pudo cargar el mapa. Con «Cómo llegar» lo ves en tu app de mapas.': 'Couldn’t load the map. “Directions” shows it in your maps app.', 'Aquí': 'Here', 'Ruta:': 'Route:',
    'Guardar parada': 'Save stop', 'Guardada en Mis paradas': 'Saved in My stops', 'Quitada de Mis paradas': 'Removed from My stops', 'Mis paradas': 'My stops', 'Inicio': 'Start', 'corunauta: ir al inicio': 'corunauta: go to start', 'Guardada': 'Saved', '¿Cuál es tu línea? Toca su número y la guardamos con la parada.': 'Which is your line? Tap its number and we’ll save it with the stop.', 'Guardada en Mis paradas. Toca el número de tu línea para guardarla también': 'Saved in My stops. Tap your line’s number to save it too', 'Este trayecto no tiene buses que calcular.': 'This trip has no buses to work out.', 'Cómo llegar desde la parada': 'Directions from the stop', 'Ver buses': 'See buses',
    'Sin datos de iTranvías ahora mismo. Lo volvemos a intentar en 30 s.': 'No data from iTranvías right now. We’ll try again in 30 s.',
    // Otro día u hora
    'Ir otro día u hora': 'Go another day or time', 'Sales de': 'You leave from', 'Sales de donde estás ahora': 'You leave from where you are now', 'Elige': 'Choose', '¿A dónde vas ese día?': 'Where are you going that day?', 'Calle, sitio o parada…': 'Street, place or stop…',
    'Elige desde dónde sales y te decimos qué bus coger.': 'Choose where you leave from and we’ll tell you which bus to take.', 'Elige a dónde vas y te decimos qué bus coger.': 'Choose where you’re going and we’ll tell you which bus to take.',
    'Cómo': 'How', 'Hora': 'Time', 'Otro día': 'Another day', 'Tengo que estar allí a las': 'I need to be there by', 'Salgo a las': 'I leave at',
    'Son las horas del horario de Tranvías. Ese día, mira la app un rato antes por si cambian.': 'These are Tranvías timetable times. On the day, check the app a little before in case they change.',
    'Buscando en el horario…': 'Searching the timetable…', 'No se pudo cargar el horario. Comprueba la conexión.': 'Couldn’t load the timetable. Check your connection.',
    'No tenemos el horario de ese día todavía.': 'We don’t have that day’s timetable yet.', 'Este trayecto no tiene buses directos que calcular.': 'This trip has no direct buses to work out.',
    'Lunes': 'Monday', 'Martes': 'Tuesday', 'Miércoles': 'Wednesday', 'Jueves': 'Thursday', 'Viernes': 'Friday', 'Sábado': 'Saturday', 'Domingo': 'Sunday',
    // Línea
    'Elige tu parada para ver cuándo pasa': 'Pick your stop to see when it comes', 'Sentido': 'Direction', 'No tenemos el recorrido de esa línea': 'We don’t have that line’s route',
    // Pagar
    'Cómo pagar el bus': 'How to pay for the bus', 'Bus urbano de A Coruña · precios de 2026': 'A Coruña city bus · 2026 fares',
    '1,30 € en efectivo': '€1.30 in cash', 'Pagas al conductor al subir. Acepta billetes de hasta 5 €.': 'Pay the driver when you get on. Notes up to €5 accepted.',
    'Con tarjeta bancaria, no': 'No bank cards', 'En el bus no se puede pagar con la tarjeta del banco.': 'You can’t pay with a bank card on the bus.',
    '0,45 € con la tarjeta Millennium o el QR de la app Coruña': '€0.45 with the Millennium card or the Coruña app QR code',
    'La Millennium cuesta 3 € y se pide con cita previa (con DNI) en la antigua estación de autobuses (Caballeros), María Pita o Ágora. Se recarga en cajeros de Abanca.': 'The Millennium card costs €3. Book an appointment (bring ID) at the old bus station (Caballeros), María Pita or Ágora. Top it up at Abanca cash machines.',
    'Menores de 15 años, gratis': 'Free for under-15s', 'Hay tarifas reducidas para jóvenes, universitarios y otros grupos con la Millennium.': 'Reduced fares for young people, students and other groups with the Millennium card.',
    'Precios del Concello para 2026. Pueden cambiar: si dudas, pregunta al conductor.': 'City Council fares for 2026. They can change: if in doubt, ask the driver.',
    '1,30 € en efectivo · 0,45 € con Millennium': '€1.30 cash · €0.45 with Millennium',
    // Asistente
    '‹ Atrás': '‹ Back', '‹ Volver': '‹ Back', '✕ Cerrar': '✕ Close', '¿Desde dónde sales?': 'Where are you leaving from?', 'Desde dónde sales': 'Where are you leaving from',
    'Primero, ¿desde dónde sales?': 'First, where are you leaving from?', 'Escribe tu calle con número, o tu parada.': 'Type your street and number, or your stop.',
    'Una calle, un número o un sitio. No hace falta saber la parada.': 'A street, a number or a place. No need to know the stop.', 'Ej.: Ronda de Outeiro 200, Hospital…': 'E.g. Ronda de Outeiro 200, Hospital…',
    'Usar mi ubicación': 'Use my location', 'Sitios populares': 'Popular places', '¿No sabes la dirección? Vuelve cuando estés allí y busca por el nombre de la calle.': 'Don’t know the address? Come back when you’re there and search by street name.',
    'Buscando más…': 'Searching for more…', 'Buscando…': 'Searching…', 'Tu casa o el sitio desde el que sueles salir. Al final le pones el nombre que quieras.': 'Your home or wherever you usually leave from. You can name it at the end.',
    'Buscando tu ubicación…': 'Finding your location…', 'Si el móvil te pregunta, permite la ubicación.': 'If your phone asks, allow location.', 'Tu ubicación': 'Your location', 'Ubicación actual': 'Current location', 'Mi ubicación': 'My location',
    'Paradas a menos de 10 min andando': 'Stops within a 10-minute walk', 'Cargando paradas…': 'Loading stops…', 'Reintentar': 'Try again', 'No hay paradas de bus a menos de 10 minutos de aquí.': 'No bus stops within 10 minutes of here.',
    'No tienes que elegir ahora: en el paso 3 marcamos solas las que te llevan a tu destino.': 'No need to choose now: in step 3 we tick the ones that take you to your destination.',
    'Siguiente: ¿a dónde vas?': 'Next: where are you going?', 'Prefiero escribir mi calle': 'I’d rather type my street', 'Elige cómo quieres ir.': 'Choose how you want to go.', 'Estas líneas te llevan directo.': 'These lines take you directly.',
    'Ida': 'There', 'Vuelta': 'Back', 'Elige al menos una parada para volver.': 'Pick at least one stop for the way back.', 'Directo': 'Direct', 'Con un cambio': 'With one change',
    'El tiempo de las opciones con cambio cuenta lo que esperas de media al segundo bus. Cuando vayas, te decimos la de verdad.': 'Times with a change include the average wait for the second bus. When you go, we’ll tell you the real one.',
    'No hay bus de vuelta; la vuelta quedará vacía.': 'There’s no bus back; the way back will be empty.', 'Sales desde': 'Leaving from', 'Salir desde': 'Leave from', 'Sales y vas al mismo sitio': 'You’re leaving from where you’re going', 'Vas a': 'Going to', 'Más rápido': 'Fastest',
    'Elegir otro destino': 'Choose another destination', 'Andando llegas antes': 'Walking is quicker', 'Ver los buses igualmente': 'Show the buses anyway', 'Mejor andando': 'Better to walk', 'Mis paradas': 'My stops', 'Editar': 'Edit', 'Hecho': 'Done', 'Ver en el mapa': 'See on the map', 'Quitada de Mis paradas': 'Removed from My stops', 'Búho, bus nocturno': 'Owl night bus',
    'Leyenda': 'Key', 'De madrugada, ya el día siguiente': 'After midnight, the next day', 'Mi parada': 'My stop', 'Sin destino: tu parada y tu línea, con sus horas': 'No destination: your stop and your line, with its times', 'Sin destino: solo tu parada': 'No destination: just your stop',
    '¿Cuál es tu parada?': 'Which is your stop?', 'Número, nombre, calle o barrio…': 'Number, name, street or area…', 'Tu parada: número, nombre, calle o barrio': 'Your stop: number, name, street or area',
    'Escribe el número que pone en el poste de la parada, su nombre, la calle o el barrio. Luego eliges tu línea y la guardas.': 'Type the number on the stop’s pole, its name, the street or the area. Then pick your line and save it.',
    'Sin paradas con ese nombre. Prueba con el número del poste, la calle o el barrio.': 'No stops with that name. Try the number on the pole, the street or the area.',
    'Buscando calles y barrios…': 'Looking for streets and areas…', '1 parada': '1 stop', 'Guardada. Tócala para ver cuándo pasa': 'Saved. Tap it to see when it comes',
    'Solo de madrugada los sábados, domingos y festivos (las noches de viernes, sábado y vísperas de festivo), más o menos cada hora entre las 00:30 y las 05:20.': 'Only in the early hours of Saturdays, Sundays and holidays (Friday and Saturday nights and nights before a holiday), roughly every hour between 00:30 and 05:20.',
    'Solo de madrugada los sábados, domingos y festivos': 'Only in the early hours of Saturdays, Sundays and holidays',
    'Las noches de viernes, sábado y vísperas de festivo pasa el búho (línea BUH), más o menos cada hora hasta las 05:20. Búscalo en Líneas.': 'On Friday and Saturday nights and nights before a holiday, the owl night bus (line BUH) runs roughly every hour until 05:20. Find it under Lines.', 'Elige tu parada': 'Pick your stop',
    'No hay bus hasta aquí': 'No bus goes here', 'Ni directo ni con un cambio cerca de ti. Prueba con un destino cercano.': 'Not direct, nor with one change near you. Try a nearby destination.',
    'Trayecto guardado, con la ida y la vuelta.': 'Trip saved, there and back.', 'Trayecto guardado. No hay bus de vuelta.': 'Trip saved. There’s no bus back.',
    'Escribe el nombre de la calle de la parada.': 'Type the street name of the stop.', 'Sin resultados.': 'No results.', 'Paradas': 'Stops', 'Cerca de ti': 'Near you', 'Ver paradas cerca de mí': 'See stops near me',
    'Sin permiso de ubicación. Busca tu calle arriba.': 'No location permission. Search your street above.', 'No pudimos ver tu ubicación. Busca tu calle arriba.': 'We couldn’t get your location. Search your street above.',
    'No se pudieron cargar las paradas. Comprueba la conexión y vuelve a intentarlo.': 'Couldn’t load the stops. Check your connection and try again.',
    'Tu navegador no da la ubicación. Escribe tu calle o tu parada.': 'Your browser doesn’t share location. Type your street or your stop.', 'No pudimos ver tu ubicación. Escribe tu calle o tu parada.': 'We couldn’t get your location. Type your street or your stop.',
    // Inicio «¿A dónde vas?»
    'Una calle, un sitio, un barrio…': 'A street, a place, a neighbourhood…', 'Tu calle y número…': 'Your street and number…', 'Tu calle, una parada…': 'Your street, a stop…',
    '¿Dónde está tu casa?': 'Where is your home?', 'Dirección de tu casa': 'Your home address', 'Busca la dirección de tu casa': 'Search your home address', 'Cancelar': 'Cancel',
    'Elige el punto de salida': 'Choose where you leave from', 'Usando tu ubicación': 'Using your location', 'Salgo de otro sitio': 'I’m leaving from somewhere else',
    'Estás fuera de A Coruña': 'You’re outside A Coruña', 'Elige un sitio y después dinos a dónde vas.': 'Pick a place, then tell us where you’re going.',
    'Solo tenemos los buses urbanos de A Coruña. Elige otro punto de salida.': 'We only have A Coruña’s city buses. Choose another starting point.',
    'Sin tu ubicación': 'Without your location', 'Elegir desde dónde sales': 'Choose where you leave from', 'No encontramos tu ubicación': 'We can’t find your location',
    'Desde tu ubicación': 'From your location', 'En cuanto te encontremos, seguimos solos': 'As soon as we find you, we’ll carry on', 'Dinos a dónde vas.': 'Tell us where you’re going.',
    'La parada y el bus te los damos nosotros.': 'We’ll give you the stop and the bus.', 'Donde estás ahora': 'Where you are now', 'Sin permiso: actívalo en el navegador y reintenta': 'No permission: turn it on in your browser and try again',
    'Últimos puntos de salida': 'Recent starting points', 'Guarda tu casa': 'Save your home', 'Para volver con un toque desde donde estés': 'To get home with one tap from wherever you are',
    'Escribe tu dirección y vuelve con un toque': 'Type your address and get home with one tap', 'Hazlo cuando estés en casa, con la ubicación activada': 'Do it when you’re home, with location on',
    'Guardados': 'Saved', 'Recientes': 'Recent', 'Sugeridos': 'Suggested', 'Cargando sitios…': 'Loading places…', 'Volver a casa': 'Go home',
    'Sin resultados. Prueba con el nombre de la calle o de un sitio conocido.': 'No results. Try a street name or a well-known place.',
    'No hemos podido buscar. Mira si tienes conexión y vuelve a escribirlo.': 'We couldn’t search. Check your connection and type it again.',
    '¿No encuentras tu sitio?': 'Can’t find your place?', 'Dínoslo': 'Tell us', 'Enviando…': 'Sending…', 'No se pudo enviar': 'Couldn’t send it',
    'Dínoslo y nos ayudas a mejorar el buscador. Solo se envía lo que has escrito, sin saber quién eres.': 'Tell us and you’ll help improve the search. We only get what you typed, not who you are.',
    'Mira si tienes conexión y vuelve a intentarlo.': 'Check your connection and try again.', 'Gracias, nos ha llegado': 'Thanks, we got it',
    'Mientras, prueba con una calle o un sitio que esté cerca.': 'Meanwhile, try a street or a place nearby.',
    'Guardar destino': 'Save destination', 'Aunque no lo guardes, lo tendrás en Recientes.': 'Even if you don’t save it, it’ll be in Recent.', 'Comprueba la conexión y vuelve a intentarlo.': 'Check your connection and try again.',
    'Necesitamos tu ubicación: hazlo cuando estés allí.': 'We need your location: do it when you’re there.', 'Lo usamos como punto de salida y para «Volver a casa».': 'We use it as your starting point and for “Go home”.',
    'Nombre': 'Name', 'Así lo verás en tus destinos. Puedes cambiarlo.': 'This is how you’ll see it in your destinations. You can change it.', 'Guardar': 'Save', 'Ahora no': 'Not now',
    'Guardado en tus destinos': 'Saved in your destinations',
    // Tipos y sitios populares
    'Sitio': 'Place', 'Dirección': 'Address', 'Calle': 'Street', 'Parada': 'Stop', 'Casa': 'Home', 'Trabajo': 'Work', 'Clase': 'Class', 'Gimnasio': 'Gym',
    'Monumento': 'Monument', 'Museo': 'Museum', 'Centro comercial': 'Shopping centre', 'Centro': 'City centre', 'Concello': 'City Hall', 'Cidade Vella': 'Old Town',
    'Torre de Hércules': 'Tower of Hercules', 'Estación de tren': 'Train station', 'Estación de autobuses': 'Bus station', 'Playa de Riazor': 'Riazor Beach', 'Castillo de San Antón': 'San Antón Castle',
    'Guarda un sitio': 'Save a place', 'Trabajo, clase… para ir con un toque': 'Work, class… to get there with one tap', 'Tu casa, tu trabajo… para ir con un toque desde donde estés': 'Your home, your work… to get there with one tap from wherever you are',
    'Escribe la dirección y ve con un toque': 'Type the address and get there with one tap', '¿Qué sitio quieres guardar?': 'Which place do you want to save?', 'Calle y número…': 'Street and number…',
    'Dirección del sitio': 'Address of the place', 'Busca la dirección del sitio': 'Search the address of the place', 'Otro': 'Other', 'Así lo verás en Guardados. Puedes cambiarlo.': 'This is how you’ll see it in Saved. You can change it.',
    'Guardar trayecto': 'Save trip', 'De': 'From', 'a': 'to',
    'Pasa por': 'Goes past', 'y': 'and', 'Salida': 'Start', 'Final': 'Last stop',
    'Calle, sitio, parada o línea…': 'Street, place, stop or line…', '¿Ya sabes tu línea?': 'Know your line?', 'O busca tu parada arriba, por su nombre o su número.': 'Or search your stop above, by its name or number.',
    'Ningún bus llega antes de esa hora.': 'No bus gets there by that time.', 'No hay ningún bus después de esa hora.': 'No bus after that time.', 'Aún no está publicado el horario de ese día.': 'That day’s timetable isn’t out yet.',
    // Nochevieja y Año Nuevo: AVISOS en index.html y ESPECIALES en tools/gtfs_build.py
    'Aviso de Tranvías': 'Notice from the bus company (in Spanish)',
    'Horario especial de Nochevieja': 'New Year’s Eve timetable', 'Horario especial de Año Nuevo': 'New Year’s Day timetable',
    'El 31, el último bus sale de cada cabecera a las 21:30. Búho de 00:30 a 07:30, cada 30 minutos. El 1 de enero, buses desde las 10:00 y menos de lo normal.': 'On the 31st, the last bus leaves each terminus at 21:30. Night bus (BUH) from 00:30 to 07:30, every 30 minutes. On 1 January, buses start at 10:00 and there are fewer than usual.',
    'Búho hasta las 07:30, cada 30 minutos. Los demás buses salen de cocheras a las 10:00 y hay menos de lo normal.': 'Night bus (BUH) until 07:30, every 30 minutes. Other buses leave the depot at 10:00 and there are fewer than usual.',
    'El 31 de diciembre el último bus sale de cada cabecera a las 21:30. El búho empieza a las 00:30.': 'On 31 December the last bus leaves each terminus at 21:30. The night bus (BUH) starts at 00:30.',
    'El 1 de enero los buses salen de cocheras a las 10:00 y hay menos de lo normal: las horas son aproximadas. El búho circula de 00:30 a 07:30 con dos buses, uno en cada sentido: aquí solo sale el recorrido habitual hasta las 05:20, porque Tranvías no ha publicado las demás horas.': 'On 1 January buses leave the depot at 10:00 and there are fewer than usual, so times are approximate. The night bus (BUH) runs from 00:30 to 07:30 with two buses, one in each direction: only the usual route until 05:20 is shown here, because the company hasn’t published the other times.',
    'tu origen': 'your starting point', 'tu destino': 'your destination', 'donde estás': 'where you are', 'de allí': 'there',
  };
  // Nombres que pone la app (no los de las paradas): «Aquí → Marineda City», «Guardado: Casa»…
  var P = function (x) { return Object.prototype.hasOwnProperty.call(EN, x) ? EN[x] : x; };
  var MES = { enero: 'January', febrero: 'February', marzo: 'March', abril: 'April', mayo: 'May', junio: 'June', julio: 'July', agosto: 'August', septiembre: 'September', octubre: 'October', noviembre: 'November', diciembre: 'December' };
  var DIA = { 'laborable': 'weekdays', 'día laborable': 'weekdays', 'sábado': 'Saturdays', 'domingo o festivo': 'Sundays and holidays', 'festivo': 'a public holiday', 'Nochevieja': 'New Year’s Eve', 'Año Nuevo': 'New Year’s Day' };
  // «1,2 km» → «1.2 km»; «250 metros» (lo que oye quien usa lector de pantalla) → «250 metres».
  function dist(d) { return d.replace(/^(\d+),(\d)/, '$1.$2').replace('kilómetro', 'kilometre').replace('metros', 'metres'); }
  // «El 14, el 20 y el 1A» → «The 14, the 20 and the 1A».
  function las(l) { return l.replace(/^El /, 'The ').replace(/\bel /g, 'the ').replace(' y ', ' and '); }
  var PAT = [
    [/^Bus de vuelta: de (.+) a (.+)$/, 'Bus back: from $1 to $2'],
    [/^Bus de ida: de (.+) a (.+)$/, 'Bus there: from $1 to $2'],
    [/^Mapa: parada (.+)$/, 'Map: stop $1'],
    [/^(\d+) resultados?$/, function (m, n) { return n + (n === '1' ? ' result' : ' results'); }],
    [/^(El \w+(?:(?:, | y )el \w+)*) está(n?) ocultos?$/, function (_, l, n) { return las(l) + (n ? ' are hidden' : ' is hidden'); }],
    [/^Mostrar (el \w+(?:(?:, | y )el \w+)*)$/, function (_, l) { return 'Show ' + las(l); }],
    [/^Ya salen? (el \w+(?:(?:, | y )el \w+)*)$/, function (_, l) { return 'Now showing ' + las(l); }],
    [/^Parada nº (\w+)$/, 'Stop $1'],
    [/^‹ Línea (\w+)$/, '‹ Line $1'],
    [/^Guardar parada · línea (\w+)$/, 'Save stop · line $1'],
    [/^Guardada · línea (\w+)$/, 'Saved · line $1'],
    [/^Ver las otras (\d+) líneas?$/, function (m, n) { return 'See the other ' + n + (n === '1' ? ' line' : ' lines'); }],
    [/^Solo la (\w+)$/, 'Only the $1'],
    [/^Guardada con la línea (\w+), la primera en tus trayectos$/, 'Saved with line $1, first in your trips'],
    [/^Guardada con la línea (\w+)\. La verás en el inicio$/, 'Saved with line $1. You’ll see it on the home screen'],
    [/^La verás en el inicio con el (\w+) y la primera en tus trayectos$/, 'You’ll see it on the home screen with the $1 and first in your trips'],
    [/^Guardar en Mis paradas (.+)$/, 'Save $1 in My stops'],
    [/^Quitar de Mis paradas (.+)$/, 'Remove $1 from My stops'],
    [/^(\d+) min a pie hasta (.+)$/, '$1 min walk to $2'],
    [/^\d+(,\d)? (m|km|metros|kilómetros?)$/, function (d) { return dist(d); }],
    [/^a (\d+(?:,\d)? (?:m|km|metros|kilómetros?))(?: de (.+))?$/, function (_, d, x) { return dist(d) + (!x ? ' away' : ' from ' + (x === 'ti' ? 'you' : x === 'allí' ? 'there' : P(x))); }],
    [/^Añadir (.+), (a \d.+)$/, function (_, x, d) { return 'Add ' + x + ', ' + t(d); }],
    [/^La más cerca de ti · (.+)$/, function (m, d) { return 'Closest to you · ' + dist(d); }],
    [/^El (\w+) de las (\d\d:\d\d) en (.+) · cambias al (\w+) de las (\d\d:\d\d) en (.+)$/, 'The $1 at $2 from $3 · change to the $4 at $5 at $6'],
    [/^En (.+) · cambias al (\w+) de las (\d\d:\d\d) en (.+)$/, 'From $1 · change to the $2 at $3 at $4'],
    [/^El bus pone «(.+)»$/, 'The bus says “$1”'],
    [/^De (.+) a (.+)\. Ver tus trayectos$/, function (_, a, b) { return 'From ' + P(a) + ' to ' + P(b) + '. See your trips'; }],
    [/^Elegimos el (\w+): con el (\w+) llegas a las (\d\d:\d\d)\.$/, 'We picked the $1: with the $2 you arrive at $3.'],
    [/^Parada nº (\w+) · aquí bajas$/, 'Stop $1 · get off here'],
    [/^andando hasta (.+)$/, 'walk to $1'],
    [/^Volver a la línea (\w+)$/, 'Back to line $1'],
    [/^Guardada con la línea (\w+)$/, 'Saved with line $1'],
    [/^Tu línea: (\w+)\. Guarda la parada para tenerla en Mis paradas$/, 'Your line: $1. Save the stop to keep it in My stops'],
    [/^Línea (\w+), tu línea$/, 'Line $1, your line'],
    [/^Línea (\w+), marcar como tu línea$/, 'Line $1, mark as your line'],
    [/^Subir (.+)$/, 'Move up $1'], [/^Bajar (.+)$/, 'Move down $1'], [/^Quitar (.+)$/, 'Remove $1'],
    [/^Parada nº (\w+) · consultando…$/, 'Stop $1 · checking…'],
    [/^Parada nº (\w+) · toca para ver$/, 'Stop $1 · tap to see'],
    [/^Parada nº (\w+) · línea (\w+)$/, 'Stop $1 · line $2'],
    [/^(\w+) → (\d\d:\d\d) \((\d+) min\)( · \d\d:\d\d)?( · horario)?$/, function (m, l, h, n, h2, p) { return l + ' → ' + h + ' (' + n + ' min)' + (h2 || '') + (p ? ' · scheduled' : ''); }],
    [/^(\w+) → (\d\d:\d\d) \(llegando\)( · \d\d:\d\d)?( · horario)?$/, function (m, l, h, h2, p) { return l + ' → ' + h + ' (arriving)' + (h2 || '') + (p ? ' · scheduled' : ''); }],
    [/^· Parada nº (\w+)$/, '· Stop $1'],
    [/^Parada nº (\w+) · (\d+) línea(s?)$/, 'Stop $1 · $2 line$3'],
    [/^Parada nº (\w+) · ver buses$/, 'Stop $1 · see buses'],
    [/^Línea (\w+)$/, 'Line $1'],
    [/^(\d+) min andando( ·)?$/, '$1 min walk$2'],
    [/^(\d+) min a pie$/, '$1 min walk'],
    [/^Llegas sobre las (\d\d:\d\d)$/, 'You arrive around $1'],
    [/^Andando tardarías (\d+) min\.$/, 'Walking would take $1 min.'],
    [/^El (\w+) no pasa cerca de (.+) \(su parada más cercana está a (.+)\)\.$/, function (m, l, x, d) { return 'Line ' + l + ' doesn’t run near ' + (x === 'ti' ? 'you' : x) + ' (its nearest stop is ' + dist(d) + ' away).'; }],
    [/^Solo de madrugada los sábados, domingos y festivos: (.+)$/, function (m, x) { return 'Only in the early hours of Saturdays, Sundays and holidays: ' + x.replace(' y ', ' and '); }],
    [/^(.*\d\d:\d\d) y (\d\d:\d\d)$/, '$1 and $2'],
    [/^(\d+) m · sentido (.+)$/, function (_, m, d) { return m + ' m · towards ' + P(d); }],
    [/^Sentido (.+)$/, function (_, d) { return 'Towards ' + P(d); }],
    [/^(\d+) que ya no alcanzas$/, function (_, n) { return n + (n === '1' ? ' you can’t catch any more' : ' you can’t catch any more'); }],
    [/^Bajas en (.+)$/, 'Get off at $1'],
    [/^(\d+) paradas$/, '$1 stops'],
    [/^Paradas cerca de (.+)$/, 'Stops near $1'],
    [/^Parada (.+): ver buses$/, 'Stop $1: see buses'],
    [/^Cuándo pasa el bus por (.+)$/, 'When the bus comes at $1'],
    [/^Parada nº (\w+) · (\d+) línea(s?) · a (.+)$/, function (m, n, k, pl, d) { return 'Stop ' + n + ' · ' + k + ' line' + pl + ' · ' + dist(d) + ' away'; }],
    [/^Parada nº (\w+) · a (.+)$/, function (m, n, d) { return 'Stop ' + n + ' · ' + dist(d) + ' away'; }],
    [/^Guardada con la línea (\w+)\. Tócala para ver cuándo pasa$/, 'Saved with line $1. Tap it to see when it comes'],
    [/^Cómo llegar a (.+)$/, 'Directions to $1'],
    [/^Esta hora es la del horario y puede variar\. El siguiente con hora real: (\d\d:\d\d)$/, 'This time is from the timetable and may change. Next one with a live time: $1'],
    [/^Te vale cualquier (\w+) hasta las (\d\d:\d\d) \(también (\d\d:\d\d)(?: y (\d\d:\d\d))?\)$/, function (m, l, h, a, b) { return 'Any ' + l + ' up to ' + h + ' works (also ' + a + (b ? ' and ' + b : '') + ')'; }],
    [/^Buscando cómo llegar a (.+)…$/, function (_, x) { return 'Finding how to get to ' + P(x) + '…'; }],
    [/^Buscando tu ubicación para ir a (.+)…$/, function (_, x) { return 'Finding your location to go to ' + P(x) + '…'; }],
    [/^Cambiar a (.+)$/, function (_, x) { return 'Switch to ' + t(x); }],
    [/^(.+), abierto\. Ver tus trayectos$/, function (_, x) { return P(x) + ', open. See your trips'; }],
    [/^Con el (\w+) de las (\d\d:\d\d)$/, 'With the $1 at $2'],
    [/^Datos actualizados hace (\d+) s$/, 'Updated $1 s ago'],
    [/^hace (\d+) s$/, '$1 s ago'],
    [/^hace (\d+) min$/, '$1 min ago'],
    [/^De (.+) a (.+)$/, function (_, a, b) { return 'From ' + P(a) + ' to ' + P(b); }],
    [/^Desde tu ubicación · (.+?)( \(aprox\.\))?$/, function (_, x, a) { return 'From your location · ' + x + (a ? ' (approx.)' : ''); }],
    [/^El (\w+) de las (\d\d:\d\d) en (.+) · bajas en (.+)$/, 'The $1 at $2 from $3 · get off at $4'],
    [/^El (\w+) va por (.+)$/, 'The $1 is around $2'],
    [/^Elige tu parada y te decimos cuándo pasa\. O dinos a dónde vas y te decimos si el (\w+) te lleva\.$/, 'Pick your stop and we’ll tell you when it comes. Or tell us where you’re going and we’ll tell you if the $1 takes you there.'],
    [/^(?:Sin permiso de ubicación\. |No vemos tu ubicación\. )?Escribe tu calle o elige un sitio y te decimos cómo llegar a (.+?)\.( También puedes reintentarlo\.)?$/, function (s, x, r) {
      return (/^Sin permiso/.test(s) ? 'No location permission. ' : /^No vemos/.test(s) ? 'We can’t see your location. ' : '') + 'Type your street or pick a place and we’ll tell you how to get to ' + P(x) + '.' + (r ? ' You can also try again.' : ''); }],
    [/^Elige desde dónde sales y te decimos cómo llegar a (.+)\.$/, function (_, x) { return 'Choose where you leave from and we’ll tell you how to get to ' + P(x) + '.'; }],
    [/^Desde (.+) no hay bus urbano$/, function (_, x) { return 'There’s no city bus from ' + P(x); }],
    [/^Salir desde (.+)$/, function (_, x) { return 'Leave from ' + P(x); }],
    [/^Estás en (.+)$/, function (_, x) { return 'You’re at ' + P(x); }],
    [/^Estás cerca de (.+)$/, 'You’re near $1'],
    [/^(.+): estás cerca de (.+)$/, function (_, a, b) { return t(a) + ': you’re near ' + b; }],
    [/^Te pongo la (ida|vuelta)$/, function (_, x) { return 'Showing the way ' + (x === 'ida' ? 'there' : 'back'); }],
    [/^Fijar arriba (.+)$/, 'Pin $1 to the top'],
    [/^Guardado: (.+)$/, function (_, x) { return 'Saved: ' + P(x); }],
    [/^Añadida: (.+)$/, 'Added: $1'],
    [/^Quitada: (.+)$/, 'Removed: $1'],
    [/^Hacia (.+)$/, 'To $1'],
    // Antes que «Horario de …»: si no, ese se lo come entero y deja la mitad en español (ronda 2).
    [/^(Horario de .+)\. No hay ningún bus (que llegue a esa hora|después de esa hora)\.?$/, function (_, h, w) { return t(h) + '. No bus ' + (/llegue/.test(w) ? 'gets there by that time' : 'after that time') + '.'; }],
    [/^Primer bus ese día: llega a las (\d\d:\d\d)$/, 'First bus that day: arrives at $1'],
    [/^Último bus ese día: (\d\d:\d\d)$/, 'Last bus that day: $1'],
    [/^En (.+)$/, 'At $1'],
    [/^Elige una fecha entre hoy y el (\d+) de (\w+)\.$/, function (_, d, m) { return 'Pick a date between today and ' + d + ' ' + (MES[m] || m) + '.'; }],
    [/^Horario de (.+?)( \(estimado: aún no está publicado el de ese día\))?$/, function (_, d, e) { return 'Timetable for ' + (DIA[d] || d) + (e ? ' (estimated: that day’s timetable isn’t out yet)' : ''); }],
    [/^Margen: (\d+) min$/, 'Buffer: $1 min'],
    [/^Margen: llegas (\d+) minutos? antes a la parada\. Cambiar$/, 'Buffer: you reach the stop $1 min early. Change'],
    [/^Para (.+) → (.+)\. La vuelta tiene su propio ajuste\.$/, function (_, a, b) { return 'For ' + P(a) + ' → ' + P(b) + '. The way back has its own setting.'; }],
    [/^Para (.+) → (.+)\. La ida tiene su propio ajuste\.$/, function (_, a, b) { return 'For ' + P(a) + ' → ' + P(b) + '. The way there has its own setting.'; }],
    [/^Paradas y buses desde (.+)$/, function (_, x) { return 'Stops and buses from ' + P(x); }],
    [/^Paso (\d) de (\d)$/, 'Step $1 of $2'],
    [/^Ej\.: (.+)$/, 'E.g. $1'],
    [/^Sal a las (\d\d:\d\d) · llegas (\d\d:\d\d)$/, 'Leave at $1 · arrive $2'],
    [/^Sal en (\d+) min$/, 'Leave in $1 min'],
    [/^Sales desde (.+)$/, function (_, x) { return 'Leaving from ' + P(x); }],
    [/^Ver (.+) en el mapa$/, 'See $1 on the map'],
    [/^Ver buses de (.+)$/, 'See buses at $1'],
    [/^Ver paradas del (\w+)$/, 'See line $1 stops'],
    [/^Ver más paradas de (.+)$/, 'More stops at $1'],
    [/^Vuelta a (.+)$/, function (_, x) { return 'Back to ' + P(x); }],
    [/^Parada(s?) cerca de (.+)$/, function (_, k, x) { return 'Stop' + k + ' near ' + P(x); }],
    [/^desde (.+[^·])$/, function (_, x) { return 'from ' + P(x); }],
    [/^desde (.+) ·$/, function (_, x) { return 'from ' + P(x) + ' ·'; }],
    [/^en (\d+) min$/, 'in $1 min'],
    [/^Llegas (\d+) min antes del bus$/, 'You get there $1 min before the bus'],
    [/^llegas (\d+) min antes del bus$/, 'you reach it $1 min before the bus'],
    [/^Llegas a la parada (\d+) min antes del bus$/, 'You reach the stop $1 min before the bus'],
    [/^«Sal»: llegas a la parada (\d+) min antes del bus$/, '“Leave”: you reach the stop $1 min before the bus'],
    [/^pasa a las (\d\d:\d\d)$/, 'comes at $1'],
    [/^Pasa (.+)$/, 'Comes $1'],
    [/^si sales ya, llegas (\d+) min antes$/, 'if you leave now, you get there $1 min early'],
    [/^si sales ya, llegas (\d+) min antes \(no da para tus (\d+) de margen\)$/, 'if you leave now, you get there $1 min early (less than your $2-min buffer)'],
    [/^si sales ya, llegas justo \(no da para tus (\d+) de margen\)$/, 'if you leave now, you’ll just make it (less than your $1-min buffer)'],
    [/^Sal en (\d+) min · (.+)$/, function (_, n, r) { return 'Leave in ' + n + ' min · ' + t(r); }],
    [/^Llegas a las (\d\d:\d\d)$/, 'You arrive at $1'],
    [/^Así llegas a (.+)$/, function (_, x) { return 'How to get to ' + P(x); }],
    [/^Te llevan a (.+)$/, function (_, x) { return 'These take you to ' + P(x); }],
    [/^Ninguna va directa a (.+)\.$/, function (_, x) { return 'None go directly to ' + P(x) + '.'; }],
    [/^(\d+) líneas? no van? a (.+)$/, function (_, n, x) { return n + (n === '1' ? ' line doesn’t' : ' lines don’t') + ' go to ' + P(x); }],
    [/^Con cambio al (\w+) en (.+)$/, 'Change to the $1 at $2'],
    [/^Sin datos ahora de: (.+)$/, 'No data right now for: $1'],
    [/^(\d+) destinos más$/, '$1 more destinations'],
    [/^Paradas cerca de (.+)$/, function (_, x) { return 'Stops near ' + P(x); }],
    [/^Cerca de (.+), con bus directo a (.+)$/, function (_, a, b) { return 'Near ' + P(a) + ', with a direct bus to ' + P(b); }],
    [/^Debajo saldrá también «(.+)»\.$/, function (_, x) { return '“' + P(x) + '” will also show below it.'; }],
    [/^Cerca de (.+)$/, function (_, x) { return 'Near ' + P(x); }],
    [/^El (\w+) de las (\d\d:\d\d) no llega al (\w+) de las (\d\d:\d\d)\. Mejor ve andando hasta su parada\.$/, 'The $1 at $2 doesn’t make the $3 at $4. Better walk to its stop.'],
    [/^Ahora no hay ningún (\w+) que llegue a tiempo\.$/, 'No $1 gets there in time right now.'],
    [/^Si lo pierdes, el siguiente (\w+) pasa a las$/, 'If you miss it, the next $1 comes at'],
    [/^En el (\w+) y luego el (\w+)(, no llega)?$/, function (_, a, b, n) { return 'On the ' + a + ', then the ' + b + (n ? ', doesn’t connect' : ''); }],
    [/^Está a (.+?), unos (\d+) min a pie\. En bus tardarías más, contando lo que andas hasta la parada y desde ella\.$/, 'It’s $1 away, about $2 min on foot. The bus would take longer, counting the walk to and from the stops.'],
    [/^Está a (.+?), unos (\d+) min a pie, y no hay ningún bus directo que te acerque\.$/, 'It’s $1 away, about $2 min on foot, and no direct bus gets you closer.'],
    [/^Está a (.+?), unos (\d+) min a pie\. En bus tardarías lo mismo o más\.$/, 'It’s $1 away, about $2 min on foot. The bus would take as long or longer.'],
    [/^Tu ubicación está a (.+?)\. Si no es así o sales de otro sitio, cambia el punto de salida\.$/, 'Your location is $1 away. If that’s wrong or you’re leaving from somewhere else, change the starting point.'],
    [/^Tienes (.+) como punto de salida\. Cámbialo y te decimos cómo llegar\.$/, function (_, x) { return 'Your starting point is set to ' + P(x) + '. Change it and we’ll tell you how to get there.'; }],
    [/^Ya estás en (.+)$/, function (_, x) { return 'You’re already at ' + P(x); }],
    [/^Andando tardas unos (\d+) min\. Estas son las opciones en bus, aunque tarden más\.$/, 'Walking takes about $1 min. These are the bus options, even if they take longer.'],
    [/^(.+) Quita las que no quieras ver\. Revisa también la vuelta\.$/, function (_, a) { return t(a) + ' Remove the ones you don’t want to see. Check the way back too.'; }],
    [/^(.+) es una calle entera y hemos tomado el tramo más cercano a ti\. Si vas a un número concreto, escríbelo con la calle completa \(por ejemplo, «(.+)»\)\.$/, '$1 is a whole street and we took the stretch nearest you. If you’re going to a specific number, type it with the full street (for example, “$2”).'],
    [/^(.+) → (.+)$/, function (_, a, b) { return P(a) + ' → ' + P(b); }],
  ];

  var parte = false, hecho = new Set();
  function t(s) {
    if (lang !== 'en' || !s || hecho.has(s)) return s;
    var r = t0(s);
    if (r !== s) { if (hecho.size > 3000) hecho.clear(); hecho.add(r); }
    return r;
  }
  function t0(s) {
    if (Object.prototype.hasOwnProperty.call(EN, s)) return EN[s];
    for (var i = 0; i < PAT.length; i++) {
      var m = s.match(PAT[i][0]);
      if (m) return typeof PAT[i][1] === 'function' ? PAT[i][1].apply(null, m) : s.replace(PAT[i][0], PAT[i][1]);
    }
    // «a · b · c»: cada trozo por separado («pasa a las 13:05 · en 3 min · en vivo»).
    if (s.indexOf(' · ') > 0 && !parte) {
      parte = true;
      var ps = s.split(' · '), out = ps.map(t), cambio = out.some(function (x, i) { return x !== ps[i]; });
      parte = false;
      if (cambio) return out.join(' · ');
    }
    if (miss && !parte) miss.add(s);
    return s;
  }

  var miss = null;
  if (NODE) { miss = new Set(); module.exports = { t: t, EN: EN, PAT: PAT, miss: miss }; return; }
  var ATTRS = ['aria-label', 'placeholder', 'title'];
  function quieto(el) { return el && el.closest && el.closest('script,style,[translate=no]'); }
  function texto(n) {
    var v = n.data, k = v.trim();
    if (!k || !/[A-Za-zÁÉÍÓÚáéíóúñ¿¡]/.test(k) || quieto(n.parentNode)) return;
    var r = t(k);
    if (r !== k) n.data = v.slice(0, v.indexOf(k)) + r + v.slice(v.indexOf(k) + k.length);
  }
  function attr(el, a) {
    var v = el.getAttribute(a);
    if (!v || quieto(el)) return;
    var r = t(v.trim());
    if (r !== v.trim()) el.setAttribute(a, r);
  }
  function arbol(root) {
    if (root.nodeType === 3) return texto(root);
    if (root.nodeType !== 1) return;
    if (quieto(root)) return;
    for (var i = 0; i < ATTRS.length; i++) if (root.hasAttribute(ATTRS[i])) attr(root, ATTRS[i]);
    var w = document.createTreeWalker(root, 5), n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) texto(n);
      else for (var j = 0; j < ATTRS.length; j++) if (n.hasAttribute(ATTRS[j])) attr(n, ATTRS[j]);
    }
  }

  // ---------- Cabecera y SEO de la versión inglesa ----------
  var HEAD = {
    title: 'Corunauta · A Coruña city buses in real time',
    desc: 'Which bus to take in A Coruña and when to leave. Tell us where you are going: we give you the right stop, in the right direction, with live times from iTranvías.',
  };
  function cabecera() {
    document.documentElement.lang = 'en';
    document.title = HEAD.title;
    var set = function (sel, a, v) { var m = document.querySelector(sel); if (m) m.setAttribute(a, v); };
    set('meta[name=description]', 'content', HEAD.desc);
    set('meta[property="og:title"]', 'content', HEAD.title);
    set('meta[property="og:description"]', 'content', HEAD.desc);
    set('meta[property="og:url"]', 'content', 'https://corunauta.es/?lang=en');
    set('meta[property="og:locale"]', 'content', 'en_GB');
    set('link[rel=canonical]', 'href', 'https://corunauta.es/?lang=en');
  }

  function cambiar(l) {
    try { localStorage.setItem(KEY, l); sessionStorage.setItem('mibus-sinsplash', '1'); } catch (e) {} // sin la animación de arranque al recargar (ronda 2: «creí que lo había roto»)
    var u = new URL(location.href);
    u.searchParams.set('lang', l);
    location.replace(u.toString());
  }
  // El botón ES · EN: <button data-lang> en la cabecera y en «¿A dónde vas?».
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang]');
    if (b) cambiar(lang === 'en' ? 'es' : 'en');
  });
  function botones(root) {
    var bs = (root || document).querySelectorAll ? (root || document).querySelectorAll('[data-lang]') : [];
    for (var i = 0; i < bs.length; i++) {
      bs[i].innerHTML = '<span>ES</span><span>EN</span>'; bs[i].children[lang === 'en' ? 1 : 0].className = 'on'; // subrayado, el que está puesto
      bs[i].setAttribute('aria-label', lang === 'en' ? 'ES EN, cambiar a español' : 'ES EN, switch to English');
      bs[i].setAttribute('lang', lang === 'en' ? 'es' : 'en');
    }
  }

  window.I18N = { lang: lang, t: t, cambiar: cambiar, EN: EN, PAT: PAT, miss: null };
  if (lang === 'en') {
    // Para traducir HTML antes de ponerlo en la página (pinta(), en index.html).
    window.I18N.arbol = function (frag) { for (var n = frag.firstChild; n; n = n.nextSibling) arbol(n); };
    miss = window.I18N.miss = new Set();
    cabecera();
    new MutationObserver(function (rs) {
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i];
        if (r.type === 'characterData') texto(r.target);
        else if (r.type === 'attributes') attr(r.target, r.attributeName);
        else for (var j = 0; j < r.addedNodes.length; j++) arbol(r.addedNodes[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  document.addEventListener('DOMContentLoaded', function () { botones(); });
})();
