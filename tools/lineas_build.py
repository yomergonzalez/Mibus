#!/usr/bin/env python3
"""Genera una página por línea (lineas/) y sus entradas en sitemap.xml a partir de gtfs/.

Uso:  python3 tools/lineas_build.py [CARPETA]

Lee lo que deja tools/gtfs_build.py; el workflow gtfs.yml lo ejecuta justo después. Con CARPETA
escribe ahí en vez de en la raíz del repo (lo usa el test que comprueba que lineas/ está al día).
No escribe la fecha de generación: si el horario no cambia, las páginas tampoco.
"""
import json
import os
import re
import shutil
import sys
from datetime import date
from html import escape

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
WEB = 'https://corunauta.es/'
MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
INI, FIN = '  <!-- lineas: lo escribe tools/lineas_build.py -->\n', '  <!-- /lineas -->\n'


def lee(rel):
    with open(os.path.join(RAIZ, rel), encoding='utf-8') as f:
        return json.load(f)


def hora(m):
    return f'{m // 60 % 24:02d}:{m % 60:02d}'


def fecha(s, anio=False):
    d = date(int(s[:4]), int(s[4:6]), int(s[6:]))
    return f'{d.day} de {MESES[d.month - 1]}' + (f' de {d.year}' if anio else '')


def slug(n):
    return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')


def orden(n):
    m = re.match(r'(\d+)(.*)', n)
    return (0, int(m[1]), m[2]) if m else (1, 0, n)


def frecuencia(t):
    """«cada 18 min» o «cada 32 a 48 min»: la mitad central de las esperas entre las 7:00 y las 21:00."""
    g = sorted(b - a for a, b in zip(t, t[1:]) if 420 <= a < 1260)
    if len(g) < 4:
        return ''
    a, b = g[len(g) // 4], g[3 * len(g) // 4]
    return f'cada {a} min' if a == b else f'cada {a} a {b} min'


def tramos(tipos, dias, id_):
    """«del 1 de julio al 30 de julio y el 3 de agosto»: cuándo rige un tipo de laborable. Lo corta otro laborable."""
    lab = {t['id'] for t in tipos if t['nombre'] == 'laborable'}
    out, abierto = [], False
    for d, ids in sorted(dias.items()):
        if id_ in ids:
            if abierto:
                out[-1][1] = d
            else:
                out.append([d, d])
            abierto = True
        elif lab & set(ids):
            abierto = False
    txt = [f'el {fecha(a)}' if a == b else f'del {fecha(a)} al {fecha(b)}' for a, b in out]
    return ', '.join(txt[:-1]) + (' y ' if len(txt) > 1 else '') + txt[-1]


def tipos_de_dia(tipos, salidas, dias):
    """[(nombre, minutos)] para una línea y sentido. salidas: {id de tipo: [minutos]}.

    Los laborables con otro horario (Navidad, sin clases) solo salen si cambian algo, con sus fechas.
    Los festivos de un solo día no salen: la página lo avisa y la app los calcula.
    """
    out, lab = [], None
    for t in tipos:  # vienen del más común al menos
        s = salidas.get(str(t['id']))
        if t['nombre'] == 'laborable':
            if lab is None:
                lab = s or []
                nombre = 'Laborables'
            elif (s or []) != lab:
                nombre = 'Laborables ' + tramos(tipos, dias, t['id'])
            else:
                continue
        elif t['nombre'] == 'sábado':
            nombre = 'Sábados'
        elif t['nombre'] == 'domingo o festivo':
            nombre = 'Domingos y festivos'
        else:
            continue
        if nombre not in [n for n, _ in out]:
            out.append((nombre, s or []))
    pos = lambda n: 0 if n == 'Laborables' else 1 if n.startswith('Lab') else 2 if n == 'Sábados' else 3
    return sorted(out, key=lambda x: pos(x[0]))


def pagina(ruta, titulo, desc, cuerpo):
    up, url = '../' * ruta.count('/'), WEB + ruta
    t, d = escape(titulo), escape(desc)
    return f'''<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t}</title>
<meta name="description" content="{d}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0f2a44">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Corunauta">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{WEB}og.png">
<meta property="og:locale" content="es_ES">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{up}apple-touch-icon.png">
<link rel="stylesheet" href="{up}paginas.css">
</head><body>
<header><a href="{up}">Corunauta, ir a la app</a></header>
<main>
{cuerpo}
</main>
<footer>
<p>Corunauta es un proyecto independiente de Yomer González. No es la web oficial de la Compañía de Tranvías ni del Ayuntamiento de A Coruña. Horarios y recorridos sacados de los datos abiertos de Tranvías de A Coruña.</p>
</footer>
<script data-goatcounter="https://corunauta.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</body></html>
'''


def main(destino):
    meta, rutas, indice = lee('gtfs/meta.json'), lee('gtfs/routes.json'), lee('gtfs/index.json')
    # Días sueltos con horario anunciado aparte (Nochevieja, Año Nuevo): ESPECIALES en gtfs_build.py.
    avisos = [t for t in indice['tipos'] if t.get('aviso')]
    especial = ''.join(f'<p><b>{escape(t["nombre"])}.</b> {escape(t["aviso"])}</p>\n' for t in avisos)
    if avisos:
        especial += f'<p><a href="{escape(avisos[0]["fuente"])}">Aviso de Tranvías</a></p>\n'
    nombre = lambda sid: escape(meta['stops'][str(sid)])
    vale = f"del {fecha(indice['desde'], True)} al {fecha(indice['hasta'], True)}"

    grupos = {}  # número → [route_id]: el búho son dos recorridos con el mismo número
    for rid in sorted(rutas, key=int):
        grupos.setdefault(meta['lines'][rid]['n'], []).append(rid)
    numeros = sorted(grupos, key=orden)
    por_parada = {}  # parada → números de línea que paran
    for n in numeros:
        for rid in grupos[n]:
            for vs in rutas[rid].values():
                for v in vs:
                    for sid, _ in v['p']:
                        por_parada.setdefault(sid, set()).add(n)

    carpeta = os.path.join(destino, 'lineas')
    shutil.rmtree(carpeta, ignore_errors=True)
    os.makedirs(carpeta)
    filas = []

    for n in numeros:
        rids = grupos[n]
        linea = 'Búho (BUH)' if n == 'BUH' else f'Línea {n}'
        largo = 'Bus búho (BUH) de A Coruña' if n == 'BUH' else f'Línea {n} de bus en A Coruña'
        sentidos = []  # (variantes, tipos de día) de cada recorrido y sentido
        for rid in rids:
            deps = lee(f'gtfs/lines/{rid}.json')['d']
            for did, vs in rutas[rid].items():
                sentidos.append((vs, tipos_de_dia(indice['tipos'], deps[did]['s'], indice['dias'])))
        extremos = [(nombre(vs[0]['p'][0][0]), nombre(vs[0]['p'][-1][0])) for vs, _ in sentidos]
        de, a = extremos[0]
        viaje = f'{de} – {a}' if len(rids) == 1 else ' y '.join(f'{x} – {y}' for x, y in extremos[::2])

        trozos = []
        for (vs, dias), (x, y) in zip(sentidos, extremos):
            p = vs[0]['p']
            h = [f'<h2>De {x} a {y}</h2>', f'<p>{len(p)} paradas y unos {p[-1][1]} minutos de punta a punta.</p>']
            h.append(f'<table><caption>Salidas desde {x}</caption><thead><tr><th scope="col">Días</th><th scope="col">Primero</th><th scope="col">Último</th><th scope="col">Frecuencia</th></tr></thead><tbody>')
            for dia, t in dias:
                if t:
                    h.append(f'<tr><th scope="row">{dia}</th><td>{hora(t[0])}</td><td>{hora(t[-1])}</td><td>{frecuencia(t) or f"{len(t)} salidas"}</td></tr>')
                else:
                    h.append(f'<tr><th scope="row">{dia}</th><td colspan="3">No circula</td></tr>')
            h.append('</tbody></table>')
            h.append('<details><summary>Todas las salidas</summary>')
            for dia, t in dias:
                if t:
                    h.append(f'<h3>{dia}</h3><p class="horas">{" · ".join(map(hora, t))}</p>')
            h.append('</details>')
            base = [s for s, _ in p]
            for v in vs[1:]:
                otra = [s for s, _ in v['p']]
                nb, no = {nombre(s) for s in base}, {nombre(s) for s in otra}  # por nombre: a veces solo cambia el poste
                mas = [x for x in dict.fromkeys(map(nombre, otra[1:-1])) if x not in nb]
                menos = [x for x in dict.fromkeys(map(nombre, base[1:-1])) if x not in no]
                frase = []
                if otra[0] != base[0]:
                    frase.append(f'salen de {nombre(otra[0])}')
                if otra[-1] != base[-1]:
                    frase.append(f'acaban en {nombre(otra[-1])}')
                if mas:
                    frase.append('paran también en ' + ' y '.join(mas))
                if menos:
                    frase.append('no paran en ' + ' y '.join(menos))
                if frase:
                    h.append(f'<p>Algunos viajes hacen otro recorrido: {"; ".join(frase)}.</p>')
            h.append(f'<h3>Paradas en orden</h3><ol class="paradas" style="--lc:{meta["lines"][rids[0]]["c"] or "#c8102e"}">')
            for sid, m in p:
                otras = sorted(por_parada[sid] - {n}, key=orden)
                con = f' · también {", ".join(otras)}' if otras else ''
                h.append(f'<li><a href="../../?parada={sid}">{nombre(sid)}</a> <small>Parada {sid} · {"inicio" if m == 0 and sid == base[0] else f"minuto {m}"}{con}</small></li>')
            h.append('</ol>')
            trozos.append('\n'.join(h))

        noche = '<p>El búho solo circula de madrugada, los sábados, domingos y festivos. Las 00:30 del sábado son la noche del viernes al sábado.</p>\n' if n == 'BUH' else ''
        otras = ' '.join(f'<li><a href="../{slug(o)}/">{o}</a></li>' for o in numeros if o != n)
        cuerpo = f'''<h1>{largo}: paradas y horarios</h1>
<p>{"Une" if len(rids) == 1 else "Son dos recorridos:"} {viaje}. Aquí tienes sus paradas en orden, el primer y el último bus de cada sentido y cada cuánto pasa.</p>
{noche}<a class="go" href="../../?linea={n}">Abrir la {"línea " + n if n != "BUH" else "línea del búho"} en vivo</a>
<p>Horario previsto que publica Tranvías, {vale}. Después puede cambiar. Algunos festivos, como Navidad, tienen horario propio.</p>
{especial}{chr(10).join(trozos)}
<h2>Otras líneas</h2>
<ul class="lineas">{otras}</ul>
<p><a href="../">Todas las líneas de bus de A Coruña</a></p>'''
        lab = next((t for d, t in sentidos[0][1] if t), [])
        dia = next((d for d, t in sentidos[0][1] if t), '')
        desc = f'{linea} de A Coruña, {viaje.replace("&#x27;", chr(39))}: paradas en los dos sentidos, frecuencia y horarios. {dia}: primer bus {hora(lab[0])}, último {hora(lab[-1])}.'
        os.makedirs(os.path.join(carpeta, slug(n)))
        with open(os.path.join(carpeta, slug(n), 'index.html'), 'w', encoding='utf-8') as f:
            f.write(pagina(f'lineas/{slug(n)}/', f'{largo}: paradas, horario y frecuencia · Corunauta', desc, cuerpo))
        fr = frecuencia(lab)
        filas.append(f'<li><a href="{slug(n)}/">{linea}</a> <small>{viaje}{f" · {dia.lower()}, {fr}" if fr else ""}</small></li>')

    cuerpo = f'''<h1>Líneas de bus urbano de A Coruña</h1>
<p>Las {len(numeros)} líneas, con sus paradas en orden, el primer y el último bus y cada cuánto pasan. Si solo quieres llegar a un sitio, no hace falta saber la línea: díselo a la app.</p>
<a class="go" href="../">¿A dónde vas?</a>
<ul class="todas">
{chr(10).join(filas)}
</ul>
<p>Horario previsto que publica Tranvías, {vale}. Después puede cambiar.</p>'''
    with open(os.path.join(carpeta, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(pagina('lineas/', 'Líneas de bus de A Coruña: paradas y horarios · Corunauta', f'Las {len(numeros)} líneas de bus urbano de A Coruña con sus paradas en orden, el primer y el último bus y su frecuencia.', cuerpo))

    with open(os.path.join(RAIZ, 'sitemap.xml'), encoding='utf-8') as f:
        mapa = f.read()
    mapa = re.sub(re.escape(INI) + '.*?' + re.escape(FIN), '', mapa, flags=re.S)
    urls = ''.join(f'  <url><loc>{WEB}lineas/{x}</loc></url>\n' for x in [''] + [slug(n) + '/' for n in numeros])
    with open(os.path.join(destino, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write(mapa.replace('</urlset>', INI + urls + FIN + '</urlset>'))
    print(f'{len(numeros)} líneas → {carpeta}')


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else RAIZ)
