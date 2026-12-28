# Logo de Corunauta

Propuesta B, «Parada en vivo»: un poste de parada con el punto verde de «en vivo» de la app.

- Azul marino `#0f2a44`, verde `#2bd47d`, blanco.
- Nombre en minúsculas, `corunauta`, en Torre 700 (en `og.html`, todavía DM Sans).

## Archivos

| Archivo | Uso |
|---|---|
| `../icon.svg` | Icono principal (manifest, favicon) |
| `favicon.svg` | Versión sin el anillo del pulso, para 16–32 px |
| `maskable.svg` | Icono maskable de Android (fondo completo, símbolo al 80 %) |
| `apple.svg` | Icono de iPhone (fondo completo, símbolo al 90 %) |
| `og.html` | Imagen para compartir el enlace (1200 × 630) |

## Regenerar los PNG

```
rsvg-convert -w 192 -h 192 icon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png
rsvg-convert -w 512 -h 512 brand/maskable.svg -o icon-maskable-512.png
rsvg-convert -w 180 -h 180 brand/apple.svg -o apple-touch-icon.png
rsvg-convert -w 32 -h 32 brand/favicon.svg -o favicon-32.png
google-chrome --headless=new --hide-scrollbars --window-size=1200,630 --screenshot=og.png "file://$PWD/brand/og.html"
```

Para `og.png` hace falta la fuente DM Sans instalada.

## Letras

Se sirven desde `../fonts/`; la app no pide nada a Google Fonts.

- **Torre**: la letra propia, solo en el logo `corunauta` (Yomer, 28 dic 2026: en textos pequeños cansaba). Se genera con `python3 tools/letra-torre.py` (necesita `fonttools brotli shapely`). El punto verde de la primera «o» lo dibuja `faro.css` (con el carácter `U+E001` de la fuente no salía en iPhone). La normal, `torre-regular.woff2`, solo la usa la tarjeta del MCP.
- **Figtree**: todo lo demás. Sale de `@fontsource-variable/figtree` 6.0.0. `Texto` es la misma letra sin negritas (llega a 500); la gruesa se pide como `Figtree`, solo en lo que se mira de un vistazo.

## Iconos

Dibujados para la app, en una rejilla de 24 × 24 con trazo redondo. El rasgo común es el punto verde del logo (`class="pto"`); en botones de color toma el color del texto. Están al principio del `<body>` de `index.html` como `<symbol id="i-…">` y se usan con `<use href="#i-…"/>`. Los sitios con dibujo propio (Torre de Hércules, Playa de Riazor…) se eligen por el nombre en `SITIO_ICO`. Aspas, flechas y «+» son las de siempre.

## El faro

Pequeño, plano y quieto, de pie sobre la línea que cierra la cabecera: `<symbol id="i-faro">` en `index.html`. La ola de la base (`<g class="ola">`) también es plana y quieta. Colores y aros de línea: `faro.css`. La escena en 3D con olas (`faro.js`) se quitó el 28 dic 2026; está en el historial, PR #116.
