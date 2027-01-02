# Mi bus · A Coruña (corunauta)

Web-app ligera para ver en tiempo real cuándo llegan los buses urbanos de A Coruña. Dices a dónde vas y te da la parada, el bus, cuándo salir y dónde bajarte. Datos en vivo de iTranvías (Compañía de Tranvías de A Coruña) y horario programado del GTFS cuando no hay tiempo real.

- `index.html`: la app (GitHub Pages, sin build). `planner.js`, `buscador.js`, `mapa.js`, `voz.js` e `i18n.js` se cargan desde ella.
- `cloudflare/worker.js`: proxy a iTranvías (CORS y caché), servidor MCP y skill de Alexa. Su URL va en `const PROXY` de `index.html`. La app no prueba por otros proxies: sería saltarse el límite de iTranvías.
- `lugares.json`: calles, portales y sitios de A Coruña (© OpenStreetMap, ODbL) para el buscador, que los consulta en el móvil. Lo genera `tools/lugares_build.py`, el día 3 de cada mes o a mano (Actions → Generar calles y sitios). Solo si ahí no hay nada se pregunta a Photon a través del Worker.
- `gtfs/`: horario programado por parada, generado por `tools/gtfs_build.py`.

Todo lo del usuario se guarda en su navegador (`localStorage`, clave `mibus-trips-v1`); no hay cuentas ni servidor con datos personales.

## Cómo funciona la app

- **Inicio («¿A dónde vas?»).** Buscador de calles, sitios, paradas y líneas; destinos guardados (Casa, Trabajo…), sugeridos y recientes. Desde dónde sales: tu ubicación o un sitio elegido (se recuerda 30 min). Si estás fuera de A Coruña (a más de 1 km de cualquier parada), lo dice y ofrece tres salidas con un toque (`ENTRADAS`, en `index.html`).
- **Resultado de una ruta.** Tarjeta grande, en este orden: el próximo bus al que llegas, «¡Sal ya!» solo si vas justo, la parada (con lo que andas hasta ella), dónde bajas, los siguientes y, debajo, las paradas cercanas con sus líneas. Con transbordo, las dos opciones (bus + bus o andando + bus). «¿Otro día u hora?» planifica con el GTFS.
- **Guardar una parada (Mis paradas).** Una sola acción: «Guardar esta parada» en la tarjeta grande (o la estrella de cada parada) la guarda con su línea. Ya guardada, en la tarjeta queda solo la estrella llena, que la quita (con «Deshacer»). También desde «Mi parada» en el inicio, sin destino: buscas la parada, eliges la línea y guardas. Una parada guardada:
  - sale en el inicio, en Mis paradas, como «toca para ver» (sus horas se ven al tocarla, en el panel de la parada; al abrir el inicio no se consulta iTranvías);
  - va la primera («Próximo en tu parada guardada») en cualquier trayecto que pase por ella.
  Antes existía «fijar parada» aparte; lo fijado (`store.fijas`, `trip.pin`) se pasa a Mis paradas una vez al abrir la app.
- **Volver a la app más tarde.** Si pasó más de 1 h o es otro día, empieza de cero en «¿A dónde vas?» (no se queda la ruta de ayer). Lo guardado no se toca.
- **Búho (BUH).** Solo de madrugada en sábados, domingos y festivos; la hoja de la línea, el panel de la parada y el planificador lo avisan. Un test comprueba que el GTFS lo sigue diciendo.
- **«¿Qué bus viene?» (en voz alta).** Pensado para personas ciegas o con baja visión. Un botón busca la parada en la que estás y dice sus próximos buses; «Avísame a 2 minutos» sigue a un bus y avisa con pitido, voz y vibración, y otra vez cuando está llegando. Qué se dice y cuándo se avisa: `voz.js`. Se abre directo con `?voz=1`.
  - Límites del navegador: con el móvil bloqueado o la app en segundo plano no hay aviso (mientras hay uno puesto, la pantalla no se apaga sola), y en iPhone una web no puede vibrar.
  - Habla la app o el lector de pantalla, nunca los dos: se pregunta la primera vez y «Voz de la app» lo cambia.
  - Consulta una sola parada: cada 60 s, o cada 30 s si al bus le quedan 6 minutos o menos.
- **Lector de pantalla.** Lo que se repinta solo pasa por `pinta()`, que cambia lo que ha cambiado y conserva el resto; con `innerHTML` VoiceOver y TalkBack pierden el sitio. Las hojas se abren y cierran con `capa()`, que deja inerte lo de detrás.
- **Idiomas.** Español e inglés (`i18n.js` traduce lo pintado; botón ES · EN). Cada texto nuevo en español necesita su entrada en `i18n.js`. Los nombres de paradas y calles no se traducen.

## Que se encuentre (Google y asistentes de IA)

- `bus-personas-ciegas/` y `asistentes-ia/`: páginas de texto, sin JavaScript, con `paginas.css`. Están en `sitemap.xml` y enlazadas al pie de la app. Si cambia «¿Qué bus viene?» o las herramientas de `/mcp/public`, hay que actualizarlas.
- `lineas/`: una página por línea (paradas, primer y último bus, frecuencia). **No se edita a mano**: la escribe `tools/lineas_build.py` desde `gtfs/`, y el workflow semanal la regenera. No hay páginas por cada combinación de origen y destino, porque Google trata como spam las páginas casi iguales hechas en masa.
- `destinos/`: «Cómo ir a Marineda City en bus» y otros nueve sitios que la gente busca: dónde bajarse, el último bus de vuelta y qué bus va desde los demás. **No se edita a mano**: la escribe `tools/destinos_build.py`, también en el workflow semanal. Los sitios van en `DESTINOS`, ahí y en `buscador.js`. Su botón abre la app con `?ir=<sitio>`, como si lo eligieras en el inicio.
- `llms.txt`: resumen para agentes. Google no lo usa; es para los que sí lo leen.
- `server.json`: ficha del MCP público para el [registro oficial](https://registry.modelcontextprotocol.io). Se publica a mano: Actions → «Publicar en el registro de MCP». Para cambiarla, sube antes `version`.

## Tests

```
node --test test/*.test.js
python3 -m unittest discover -s test -p 'test_*.py'
```

## Estadísticas de uso

`index.html` carga [GoatCounter](https://www.goatcounter.com/) (`corunauta.goatcounter.com`): cuenta visitas sin cookies ni datos personales, así que no hace falta banner. No cuenta visitas desde `localhost`. Panel: https://corunauta.goatcounter.com

`uso.js` cuenta además qué botones se pulsan. Al Worker (`POST /api/uso`) solo le llega el nombre del botón y cuántas veces; lo suma en la tabla `uso_web` de D1 (`dia`, `evento`, `n`). No guarda lo que se escribe, IP ni identificador, así que da totales, no personas ni quién vuelve. «No contar mi uso», en el pie, lo apaga en ese navegador junto con GoatCounter.

- Leerlo: `curl -H 'x-debug-key: <DEBUG_KEY>' 'https://mibus.ygmessiah.workers.dev/debug/clics?dias=30'`. `total` incluye los botones a 0, los que nadie pulsa.
- O en D1 (`mibus-logs`): `SELECT evento, SUM(n) AS n FROM uso_web GROUP BY evento ORDER BY n DESC`.
- **A qué hora:** aperturas y búsquedas se suman además por hora de Madrid en `uso_hora` (`dia`, `hora`, `evento`, `n`), 90 días y sin cruzar con nada: `SELECT dia, hora, evento, n FROM uso_hora ORDER BY dia DESC, hora DESC`.
- **De dónde vienen y si ven un bus:** `de_<origen>` es una apertura y `ve_<origen>`, una apertura que llegó a tener un bus en pantalla. `ve_anuncio / de_anuncio` dice si el anuncio sirve. Los orígenes y los `?ref=` que se reconocen están en `ORIGENES` y `REF` de `uso.js`; uno que no esté ahí sale como `otro_enlace`.
- **Hasta dónde llega la gente:** `paso_busca`, `paso_destino`, `paso_guarda` y `paso_inicio` (vuelve al inicio) cuentan una vez por apertura, así que se comparan con las aperturas (`abre_web` + `abre_app`); ver un bus es la suma de los `ve_`. Son totales sueltos: no dicen qué pasos dio cada persona.
- **Hasta dónde se baja en el inicio** («¿A dónde vas?»), una vez por apertura: `mira_inicio` es que se vio esa pantalla y `mira_misparadas`, `mira_guardados`, `mira_guardar` (la tarjeta «Guarda un sitio»), `mira_recientes`, `mira_sugeridos`, `mira_lineas` y `mira_final`, que ese apartado llegó a verse. `mira_lineas / mira_inicio` dice cuánta gente llega a ver las líneas; `inicio_lineas_abrir / mira_lineas`, cuántos toques reciben por cada vez que se ven. «Mis paradas», «Guardados» y «Recientes» solo salen a quien los tiene, y la tarjeta, a quien no tiene sitios guardados. `desliza_inicio` y `desliza_lineas`: movió la pantalla, o la fila de líneas. Desde que existe `inicio_lineas_abrir`, `linea_abrir` son solo las del pie.
- **A dónde quieren ir:** `uso_destino` (`dia`, `parada`, `n`) suma la parada más cercana a cada destino buscado, sin hora ni origen. Quien elige un destino guardado no cuenta.
- **Qué líneas miran:** `uso_linea` (`dia`, `linea`, `n`) suma cada vez que se abre una línea, sin hora ni parada: `SELECT linea, SUM(n) AS n FROM uso_linea GROUP BY linea ORDER BY n DESC`.
- **Qué no encuentran:** `uso_falta` (`dia`, `texto`, `n`) guarda lo escrito en una búsqueda sin resultados, solo si la persona pulsa «Dínoslo» (`POST /api/falta`). Sin hora ni ubicación, se borra a los 90 días y vale aunque se haya pulsado «No contar mi uso», porque es un envío a propósito: `SELECT dia, texto, n FROM uso_falta ORDER BY dia DESC, n DESC`. Las búsquedas sin resultado que nadie envía solo suman en `busca_sin_resultado`, sin el texto.
- **Cuándo falta cupo de iTranvías:** en `uso_hora`, `sin_real` = respuestas que dieron el horario en vez de la hora real por falta de cupo (`sin_real_sec`, en paradas secundarias de un trayecto). `sincupo` y `sincupo_sec` = consultas que no se hicieron; a menudo no se nota, porque aún vale el último dato. Son respuestas del servidor, no personas, y «No contar mi uso» no las apaga.
- Un botón nuevo se añade a `EV` en `uso.js` y a `USO_EVENTOS` en `cloudflare/worker.js`.

## Horario programado (GTFS)

`gtfs/` tiene el horario programado de todas las paradas, sacado del GTFS de Tranvías ("Autobús urbano de la Coruña" en [nap.transportes.gob.es](https://nap.transportes.gob.es)). Se publica con GitHub Pages y no gasta cupo de iTranvías. El Worker lo usa para:

- dar "qué bus cojo" y "qué bus pasa a las 9" con la hora exacta de cada parada (sin pedir `func=8`);
- responder "según horario" cuando iTranvías no responde y no hay un dato reciente;
- tener un catálogo de líneas y paradas de respaldo.

Los IDs de parada y línea son los mismos que en iTranvías. El GTFS actual llega hasta el 31/12/2027.

**Días con horario anunciado aparte.** Tranvías no mete en el GTFS algunos cambios (en Nochevieja, último bus a las 21:30). Van en `ESPECIALES`, en `tools/gtfs_build.py`: qué viajes circulan ese día y el aviso que ven la app, las páginas de línea y el MCP. Se aplican al generar `gtfs/`, así que la actualización semanal no los pisa, y pasada la fecha dejan de aplicarse. El aviso del inicio es `AVISOS`, en `index.html`.

**Se actualiza solo.** El workflow `.github/workflows/gtfs.yml` corre cada lunes (y a mano desde Actions → «Generar datos GTFS» → Run workflow): descarga el GTFS, regenera `gtfs/`, pasa los tests y hace commit. Si los datos caducan en menos de 21 días, el run falla para que llegue el aviso.

- Fuente: el NAP (`nap.transportes.gob.es`, fichero 1574) si existe el secret de GitHub `NAP_API_KEY` (la API key de tu cuenta del NAP, en Settings → Secrets and variables → Actions). Sin él, o si falla, usa la copia de Mobility Database.

A mano:

```
python3 tools/gtfs_build.py RUTA/AL/GTFS.zip
```

Haz commit de `gtfs/` y súbelo a `main`.

## Despliegue

- **App:** GitHub Pages desde `main` (dominio en `CNAME`).
- **Worker:** `.github/workflows/deploy-worker.yml` lo despliega al hacer push a `main` con cambios en `cloudflare/`. Necesita los secrets de GitHub `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.

## Servidor MCP (Alexa+ y otros asistentes)

El Worker expone un servidor [MCP](https://modelcontextprotocol.io) en `POST /mcp` (Streamable HTTP, sin estado) con cuatro herramientas que reutilizan la lógica de la skill:

| Herramienta | Para qué |
|---|---|
| `proximos_buses` | Próximos buses en vivo de tu trayecto (`ida` casa → trabajo, `vuelta` trabajo → casa) |
| `consultar_parada` | Llegadas en vivo de una línea y/o parada (nombre o número) |
| `planificar_viaje` | Qué bus coger para llegar a una hora (`ida`) o al salir a una hora (`vuelta`) |
| `buses_a_una_hora` | Buses programados en tus paradas alrededor de una hora |

**Tarjeta en el chat.** `UI_HTML` en `cloudflare/worker.js`, la misma para los dos MCP. Usa la letra y los colores de la web (la letra se pide a corunauta.es) y nunca los colores que manda el chat: llegan como `light-dark()` y de noche no se leían. Si no hay buses a la vista, dice cuándo pasa el siguiente según el horario.

**Autenticación.** Sin secrets, `/mcp` queda abierto (los datos de iTranvías son públicos), y sirve para conectarlo como conector personalizado en Claude u otro cliente. Para Alexa+ define los secrets `MCP_CLIENT_ID` y `MCP_CLIENT_SECRET` (Cloudflare → Workers → mibus → Settings → Variables and Secrets): entonces `/mcp` exige un token OAuth 2.1 `client_credentials` (scope `mcp:service`, 1 h) que emite `POST /oauth/token`. Metadatos en `/.well-known/oauth-protected-resource` y `/.well-known/oauth-authorization-server`.

**Diagnóstico.** `/debug/upstream?id=40` muestra la respuesta cruda de iTranvías al Worker. Es privado: define el secret `DEBUG_KEY` y llama con `curl -H 'x-debug-key: <DEBUG_KEY>' https://mibus.ygmessiah.workers.dev/debug/upstream?id=40`. Sin el secret, o con otra clave, devuelve 404.

**Uso de iTranvías por día.** `/debug/uso` (mismo secret) devuelve las consultas hechas a iTranvías cada día (UTC) de los últimos 60 días, con los 429 y las veces que no se llamó por quedarse sin presupuesto propio (límite 1.950/día): `curl -H 'x-debug-key: <DEBUG_KEY>' https://mibus.ygmessiah.workers.dev/debug/uso?dias=7`. El historial empieza a guardarse con este cambio.

**Cómo se reparte el cupo.** iTranvías admite 1 consulta por segundo, 4 por minuto, 199 por hora y 1.999 por día (lo dice su página de error 429). El Worker se queda un poco por debajo y hace una sola consulta por parada para todos los que la miran. Con poca gente, cada parada se refresca cada 60 s; con mucha, se espacian: primero las paradas principales con un bus a punto de llegar. Un dato de hasta 3 min sale como hora real, con los minutos descontados; más viejo, como hora aproximada; pasados 15 min, el horario. `node tools/simula-cupo.mjs` simula cuánta gente a la vez aguanta, sin llamar a iTranvías (con la ruta de otro `worker.js`, lo compara).

**Conectar a Alexa+** (MCP Toolkit, necesita macOS o Ubuntu, Node 24+ y cuenta de AWS):

```sh
npm install -g @alexa-ai/cli
alexa-ai configure
alexa-ai new mcp --name "Mi bus" --locale es-US --mcp-server-url "https://mibus.<subdominio>.workers.dev/mcp"
alexa-ai deploy
```

Prueba rápida del servidor: `npx @modelcontextprotocol/inspector` → Streamable HTTP → `https://mibus.<subdominio>.workers.dev/mcp`.

### MCP público y genérico (`POST /mcp/public`)

Versión para compartir con cualquiera: sin autenticación y sin datos personales (no hay alias de "casa"/"trabajo" ni trayectos fijos). El servidor no guarda nada del usuario; sus paradas habituales las recuerda el cliente.

- `buscar_parada` — paradas por calle, lugar o número.
- `paradas_cercanas` — paradas más cercanas a una latitud/longitud, con tiempos en vivo de las 3 primeras.
- `proximos_buses` — llegadas en vivo en una parada (nombre o número), con filtro de línea opcional.
- `horario_linea` — horario programado de salidas desde cabecera para una fecha.

Una respuesta compartida por parada (60 s o más, según la gente que haya; 6 h para el catálogo y horarios; `caches.default` no funciona en `*.workers.dev`) y tope de 600 peticiones por minuto en total. Conéctalo como conector personalizado con `https://mibus.<subdominio>.workers.dev/mcp/public`.
