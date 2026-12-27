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

- **Torre** normal y negrita (la negrita, solo con peso 900): toda la interfaz. Es la letra propia, dibujada con código desde cero: estrecha, con trazos que se abren arriba y abajo como el faro, cifras del mismo ancho. Se genera con `python3 tools/letra-torre.py` (necesita `fonttools brotli shapely`). El carácter `U+E001`, de ancho cero, es el punto verde de la primera «o» de `corunauta`.
- **Figtree**: solo lo que Torre no tiene dibujado (€, flechas raras). Sale de `@fontsource-variable/figtree` 6.0.0.

## Iconos

Dibujados para la app, en una rejilla de 24 × 24 con trazo redondo. El rasgo común es el punto verde del logo (`class="pto"`); en botones de color toma el color del texto. Están al principio del `<body>` de `index.html` como `<symbol id="i-…">` y se usan con `<use href="#i-…"/>`. Los sitios con dibujo propio (Torre de Hércules, Playa de Riazor…) se eligen por el nombre en `SITIO_ICO`. Aspas, flechas y «+» son las de siempre.

## El faro

La cabecera de la app es la Torre de Hércules con el mar: `faro.js` (WebGL2, sin librerías) sobre una imagen fija, `faro/*.webp`, que es lo que ven los móviles justos. El haz lleva los minutos; cuanto menos falta, más mar. Colores, cristal y aros de línea: `faro.css`.

Si cambia la escena hay que volver a sacar las cuatro imágenes: `node tools/faro-fotos.js` (necesita Playwright).
