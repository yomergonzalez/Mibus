# Mi bus · A Coruña

Web-app ligera para ver en tiempo real cuándo llegan los buses urbanos de A Coruña a tus paradas, con dos trayectos (ir al trabajo / volver a casa). Datos en vivo de iTranvías (Compañía de Tranvías de A Coruña).

- `index.html`: la app (GitHub Pages). Consulta iTranvías directamente desde el navegador.
- `cloudflare/worker.js`: alternativa con proxy en Cloudflare Workers, por si iTranvías bloquea las peticiones del navegador (CORS). Pon su URL en `const PROXY` dentro de `index.html`.

Las paradas se editan desde la propia app (se guardan en el navegador).

## Estadísticas de uso

`index.html` carga [GoatCounter](https://www.goatcounter.com/) (`corunauta.goatcounter.com`): cuenta visitas sin cookies ni datos personales, así que no hace falta banner. No cuenta visitas desde `localhost`. Panel: https://corunauta.goatcounter.com

## Horario programado (GTFS)

`gtfs/` tiene el horario programado de todas las paradas, sacado del GTFS de Tranvías ("Autobús urbano de la Coruña" en [nap.transportes.gob.es](https://nap.transportes.gob.es)). Se publica con GitHub Pages y no gasta cupo de iTranvías. El Worker lo usa para:

- dar "qué bus cojo" y "qué bus pasa a las 9" con la hora exacta de cada parada (sin pedir `func=8`);
- responder "según horario" cuando iTranvías no responde y no hay un dato reciente;
- tener un catálogo de líneas y paradas de respaldo.

Los IDs de parada y línea son los mismos que en iTranvías. El GTFS actual llega hasta el 31/12/2026. Para actualizarlo, descarga el zip nuevo y ejecuta:

```
python3 tools/gtfs_build.py RUTA/AL/GTFS.zip
```

Haz commit de `gtfs/` y súbelo a `main`.

## Servidor MCP (Alexa+ y otros asistentes)

El Worker expone un servidor [MCP](https://modelcontextprotocol.io) en `POST /mcp` (Streamable HTTP, sin estado) con cuatro herramientas que reutilizan la lógica de la skill:

| Herramienta | Para qué |
|---|---|
| `proximos_buses` | Próximos buses en vivo de tu trayecto (`ida` casa → trabajo, `vuelta` trabajo → casa) |
| `consultar_parada` | Llegadas en vivo de una línea y/o parada (nombre o número) |
| `planificar_viaje` | Qué bus coger para llegar a una hora (`ida`) o al salir a una hora (`vuelta`) |
| `buses_a_una_hora` | Buses programados en tus paradas alrededor de una hora |

**Autenticación.** Sin secrets, `/mcp` queda abierto (los datos de iTranvías son públicos), y sirve para conectarlo como conector personalizado en Claude u otro cliente. Para Alexa+ define los secrets `MCP_CLIENT_ID` y `MCP_CLIENT_SECRET` (Cloudflare → Workers → mibus → Settings → Variables and Secrets): entonces `/mcp` exige un token OAuth 2.1 `client_credentials` (scope `mcp:service`, 1 h) que emite `POST /oauth/token`. Metadatos en `/.well-known/oauth-protected-resource` y `/.well-known/oauth-authorization-server`.

**Diagnóstico.** `/debug/upstream?id=40` muestra la respuesta cruda de iTranvías al Worker. Es privado: define el secret `DEBUG_KEY` y llama con `curl -H 'x-debug-key: <DEBUG_KEY>' https://mibus.ygmessiah.workers.dev/debug/upstream?id=40`. Sin el secret, o con otra clave, devuelve 404.

**Uso de iTranvías por día.** `/debug/uso` (mismo secret) devuelve las consultas hechas a iTranvías cada día (UTC) de los últimos 60 días, con los 429 y las veces que no se llamó por quedarse sin presupuesto propio (límite 1.950/día): `curl -H 'x-debug-key: <DEBUG_KEY>' https://mibus.ygmessiah.workers.dev/debug/uso?dias=7`. El historial empieza a guardarse con este cambio.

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

Caché en memoria (25 s por parada, 6 h para el catálogo y horarios; `caches.default` no funciona en `*.workers.dev`) y límite de 60 peticiones/min por IP. Conéctalo como conector personalizado con `https://mibus.<subdominio>.workers.dev/mcp/public`.
