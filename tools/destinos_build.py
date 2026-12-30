#!/usr/bin/env python3
"""Genera destinos/ («Cómo ir a Marineda City en bus») y sus entradas en sitemap.xml a partir de gtfs/.

Uso:  python3 tools/destinos_build.py [CARPETA]

Va detrás de tools/lineas_build.py, en el mismo workflow semanal. Son pocos sitios y elegidos a mano: lo que
Google trata como spam son cientos de páginas casi iguales. Para añadir uno: DESTINOS aquí y en buscador.js.
"""
import json
import math
import os
import re
import shutil
import sys
from html import escape, unescape

import lineas_build as L

INI, FIN = '  <!-- destinos: lo escribe tools/destinos_build.py -->\n', '  <!-- /destinos -->\n'
BUHO = 'BUH'
MIN_VIAJE = 8  # un bus que sale o acaba a menos de esto no sirve ni para venir ni para volver
CERCA_M = 750  # más cerca que esto, entre dos destinos se va andando
NO_A_PIE = {'campus-elvina', 'espacio-coruna'}  # cerca en línea recta, pero con la avenida de Alfonso Molina en medio

# a: «Cómo ir {a}». puntos: (nombre con artículo, o '' si solo hay uno; posición, radio en metros, paradas que no valen aunque estén cerca en
# línea recta). El primero es el que abre la app. nota: solo lo comprobado. Posiciones: OpenStreetMap.
DESTINOS = [
    {'slug': 'marineda-city', 'nombre': 'Marineda City', 'a': 'a Marineda City', 'de': 'de Marineda City',
     'puntos': [('', (43.34436, -8.42854), 300, ())], 'nota': ''},
    {'slug': 'hospital-chuac', 'nombre': 'Hospital (CHUAC)', 'a': 'al Hospital de A Coruña (CHUAC)', 'de': 'del hospital',
     'puntos': [('', (43.34450, -8.38800), 350, ())],
     'nota': 'Si vas al Materno Infantil, sigue hasta la última parada de las líneas 12, 12A y 17: se llama Av. da Pasaxe, Materno Infantil.'},
    {'slug': 'estacion-intermodal', 'nombre': 'Estaciones de tren y autobuses', 'a': 'a la estación de autobuses o de tren de A Coruña', 'de': 'de las estaciones',
     'puntos': [('la estación de autobuses', (43.3530, -8.4103), 235, ()),
                ('la estación de tren', (43.3497, -8.4119), 170, ())],
     'nota': 'La estación de autobuses ya no está en Caballeros: desde el 3 de noviembre de 2026 está en la Intermodal, y a pie se entra por la avenida da Sardiñeira, junto a Correos. Los trenes salen de la estación provisional, en la avenida do Ferrocarril.'},
    {'slug': 'campus-elvina', 'nombre': 'Campus de Elviña', 'a': 'al campus de Elviña', 'de': 'del campus',
     'puntos': [('', (43.33350, -8.41000), 520, (595,))], 'nota': 'El bus UDC cruza el campus. El 24 para al lado, en Antonio Insua Rivas.'},
    {'slug': 'obelisco', 'nombre': 'Obelisco (centro)', 'a': 'al Obelisco y al centro de A Coruña', 'de': 'del Obelisco',
     'puntos': [('', (43.36866, -8.40220), 250, ())], 'nota': ''},
    {'slug': 'praza-de-pontevedra', 'nombre': 'Praza de Pontevedra', 'a': 'a la Praza de Pontevedra', 'de': 'de la Praza de Pontevedra',
     'puntos': [('', (43.36750, -8.40775), 220, ())], 'nota': ''},
    {'slug': 'cuatro-caminos', 'nombre': 'Cuatro Caminos', 'a': 'a Cuatro Caminos', 'de': 'de Cuatro Caminos',
     'puntos': [('', (43.35719, -8.40438), 170, ())], 'nota': 'En las paradas y en los buses lo verás en gallego: Catro Camiños.'},
    {'slug': 'riazor', 'nombre': 'Riazor (playa y estadio)', 'a': 'a la playa o al estadio de Riazor', 'de': 'de Riazor',
     'puntos': [('la playa de Riazor', (43.36915, -8.41138), 330, ()), ('el estadio de Riazor', (43.36867, -8.41751), 310, ())], 'nota': ''},
    {'slug': 'torre-de-hercules', 'nombre': 'Torre de Hércules', 'a': 'a la Torre de Hércules', 'de': 'de la Torre',
     'puntos': [('', (43.38594, -8.40652), 650, (170,))], 'nota': 'Ningún bus para al pie de la Torre: el último tramo se hace andando.'},
    {'slug': 'espacio-coruna', 'nombre': 'Espacio Coruña', 'a': 'a Espacio Coruña', 'de': 'de Espacio Coruña',
     'puntos': [('', (43.33766, -8.41044), 345, (497,))], 'nota': ''},
]


def metros(a, b):
    return math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * math.cos(math.radians(43.36)))


def andando(m):
    return max(1, round(m * 1.2 / 72))  # lo mismo que minAndando() en planner.js


def a_(x):
    return 'al ' + x[3:] if x.startswith('el ') else 'a ' + x


def titular(x):
    x = re.sub(r'^(la|el) ', '', x)
    return x[0].upper() + x[1:]


def a_pie(m):
    n = andando(m)
    return f'{"unos " if n > 1 else ""}{n} min andando'


class Red:
    def __init__(self):
        self.meta, self.rutas, self.indice = L.lee('gtfs/meta.json'), L.lee('gtfs/routes.json'), L.lee('gtfs/index.json')
        self.pos = {int(k): v for k, v in self.meta['pos'].items()}
        self.n = {rid: self.meta['lines'][rid]['n'] for rid in self.rutas}

    def nombre(self, sid):
        return escape(self.meta['stops'][str(sid)])

    def mejor(self, p, punto, desde, hasta):
        """(posición en p, metros) de la parada más cercana al punto entre desde y hasta, o None."""
        _, c, radio, no = punto
        xs = [(metros(self.pos[p[i][0]], c), i) for i in range(desde, hasta) if p[i][0] not in no]
        m, i = min(xs, default=(1e9, -1))
        return (i, m) if m <= radio else None

    def horas(self, rid, did, i):
        """{tipo de día: minutos} de una línea en la parada i de su recorrido, solo en ese sentido."""
        p = self.rutas[rid][did][0]['p']
        sid = p[i][0]
        if i == 0:
            return dict(L.tipos_de_dia(self.indice['tipos'], L.lee(f'gtfs/lines/{rid}.json')['d'][did]['s'], self.indice['dias']))
        # gtfs/stops no separa sentidos: solo vale si por aquí la línea pasa en uno (o acaba, que no se usa para volver).
        for d, vs in self.rutas[rid].items():
            if d != did and any(sid == s for v in vs for s, _ in v['p']):
                raise SystemExit(f'La línea {self.n[rid]} pasa en los dos sentidos por la parada {sid}: ponla en las que no valen')
        return dict(L.tipos_de_dia(self.indice['tipos'], L.lee(f'gtfs/stops/{sid}.json')['l'][rid], self.indice['dias']))

    def buses(self, punto):
        """(llegan, salen, búho): cada uno con línea, extremo, parada, metros…"""
        llegan, salen, buho = [], [], {}
        for rid in sorted(self.rutas, key=lambda r: (L.orden(self.n[r]), int(r))):
            for did, vs in self.rutas[rid].items():
                p, n = vs[0]['p'], self.n[rid]
                if n == BUHO:
                    x = self.mejor(p, punto, 0, len(p))
                    if x:
                        buho[p[x[0]][0]] = x[1]
                    continue
                x = self.mejor(p, punto, 1, len(p))
                if x and p[x[0]][1] >= MIN_VIAJE:
                    llegan.append({'n': n, 'de': p[0][0], 'sid': p[x[0]][0], 'm': x[1], 'rid': rid, 'did': did})
                x = self.mejor(p, punto, 0, len(p) - 1)
                if x and p[-1][1] - p[x[0]][1] >= MIN_VIAJE:
                    salen.append({'n': n, 'a': p[-1][0], 'sid': p[x[0]][0], 'm': x[1], 'h': self.horas(rid, did, x[0])})
        return llegan, salen, buho

    def directos(self, o, d):
        """[(minutos, línea, primero, último)] de los buses que van del punto o al d sin cambiar, un laborable."""
        out = {}
        for rid, sentidos in self.rutas.items():
            if self.n[rid] == BUHO:
                continue
            for did, vs in sentidos.items():
                p = vs[0]['p']
                a, b = self.mejor(p, o, 0, len(p) - 1), self.mejor(p, d, 1, len(p))
                t = p[b[0]][1] - p[a[0]][1] if a and b else 0
                h = self.horas(rid, did, a[0]).get('Laborables') if t >= 3 else None
                if h and t < out.get(self.n[rid], (999,))[0]:
                    out[self.n[rid]] = (t, self.n[rid], h[0], h[-1])
        return sorted(out.values(), key=lambda x: (x[0], L.orden(x[1])))


def enlace(n):
    return f'<a href="../../lineas/{L.slug(n)}/">{n}</a>'


def ultimo(h, dia):
    t = h.get(dia) or []
    return L.hora(t[-1]) if t else 'No hay'


def seccion(red, punto):
    titulo = punto[0]
    llegan, salen, buho = red.buses(punto)
    h2 = 'h3' if titulo else 'h2'
    h = [f'<h2>{escape(titular(titulo))}</h2>'] if titulo else []
    h.append(f'<{h2}>Dónde bajarte</{h2}>')
    h.append('<table><caption>Lo que andas es aproximado</caption><thead><tr><th scope="col">Parada</th><th scope="col">Buses</th></tr></thead><tbody>')
    paradas = {}
    for x in llegan:
        paradas.setdefault((x['m'], x['sid']), []).append(x['n'])
    for (m, sid), ns in sorted(paradas.items()):
        h.append(f'<tr><th scope="row">{red.nombre(sid)} <small>{a_pie(m)}</small></th><td>{", ".join(map(enlace, ns))}</td></tr>')
    h.append('</tbody></table>')
    h.append(f'<{h2}>El último bus de vuelta</{h2}>')
    h.append('<table class="ult"><caption>Hora a la que pasa el último. Los festivos, como los domingos</caption><thead><tr><th scope="col">Bus y parada</th><th scope="col">Laborables</th><th scope="col">Sábados</th><th scope="col">Domingos</th></tr></thead><tbody>')
    for x in salen:
        horas = ''.join(f'<td>{ultimo(x["h"], d)}</td>' for d in ('Laborables', 'Sábados', 'Domingos y festivos'))
        h.append(f'<tr><th scope="row">{enlace(x["n"])} hacia {red.nombre(x["a"])} <small>Parada: {red.nombre(x["sid"])}</small></th>{horas}</tr>')
    h.append('</tbody></table>')
    if buho:
        ps = L.y_lista([red.nombre(s) for s in sorted(buho, key=buho.get)])
        h.append(f'<p>De madrugada, los sábados, domingos y festivos, tienes el <a href="../../lineas/buh/">bus búho</a>. Para en {ps}.</p>')
    return '\n'.join(h), llegan, salen


def lineas_de(xs):
    return sorted({x['n'] for x in xs}, key=L.orden)


def por_linea(red=None):
    """{número de línea: [(slug, nombre)]}: los destinos a los que llega cada línea (para lineas/)."""
    red, out = red or Red(), {}
    for d in DESTINOS:
        for n in lineas_de([x for p in d['puntos'] for x in red.buses(p)[0]]):
            out.setdefault(n, []).append((d['slug'], d['nombre']))
    return out


def main(destino):
    red = Red()
    ix = red.indice
    avisos = [t for t in ix['tipos'] if t.get('aviso')]
    especial = ''
    if avisos:  # se quita solo al pasar el último día, como en lineas/
        dias = L.y_lista([escape(t['nombre']) for t in avisos])
        especial = f'<p data-hasta="{max(t["hasta"] for t in avisos)}"><b>{dias}</b> {"tienen" if len(avisos) > 1 else "tiene"} otro horario: <a href="{escape(avisos[0]["fuente"])}">aviso de Tranvías</a>.</p>\n{L.CADUCA}\n'
    carpeta = os.path.join(destino, 'destinos')
    shutil.rmtree(carpeta, ignore_errors=True)
    os.makedirs(carpeta)
    filas = []
    for d in DESTINOS:
        partes = [seccion(red, p) for p in d['puntos']]
        llegan, salen = [x for p in partes for x in p[1]], [x for p in partes for x in p[2]]
        ns = lineas_de(llegan)
        cerca = min(partes[0][1], key=lambda x: x['m'])
        tarde, dom = [max((x for x in partes[0][2] if x['h'].get(q)), key=lambda x: x['h'][q][-1]) for q in ('Laborables', 'Domingos y festivos')]
        una = len(ns) == 1
        frase = [f'{"Te lleva la línea" if una else "Te llevan las líneas"} <b>{L.y_lista(ns)}</b>.']
        if len(d['puntos']) == 1:
            frase.append(f'La parada más cercana es <b>{red.nombre(cerca["sid"])}</b>, a {a_pie(cerca["m"])}.')
        else:
            frase.append(f'Mira abajo dónde bajarte según vayas {" o ".join(a_(p[0]) for p in d["puntos"])}.')
        sitio = '' if len(d['puntos']) == 1 else f' desde {d["puntos"][0][0]}'
        frase.append(f'Los laborables, el <b>último bus de vuelta</b>{sitio} pasa a las <b>{L.hora(tarde["h"]["Laborables"][-1])}</b>: el {tarde["n"]} hacia {red.nombre(tarde["a"])}. Los domingos y festivos, a las <b>{L.hora(dom["h"]["Domingos y festivos"][-1])}</b>{"" if (dom["n"], dom["a"]) == (tarde["n"], tarde["a"]) else f": el {dom['n']} hacia {red.nombre(dom['a'])}"}.')

        otros, cambio = [], []
        for o in DESTINOS:
            if o is d:
                continue
            nom = titular(o['puntos'][0][0]) if o['puntos'][0][0] else o['nombre']
            nom = f'<a href="../{o["slug"]}/">{escape(nom)}</a>'
            m = metros(o['puntos'][0][1], d['puntos'][0][1])
            if {o['slug'], d['slug']} == NO_A_PIE:
                como = 'Está cerca: mira en la app cómo llegar'
            elif m < CERCA_M:
                como = titular(a_pie(m))
            else:
                ds = red.directos(o['puntos'][0], d['puntos'][0])[:3]
                como = '<br>'.join(f'{enlace(n)}: {t} min, de {L.hora(p)} a {L.hora(u)}' for t, n, p, u in ds)
            if como:
                otros.append(f'<tr><th scope="row">{nom}</th><td>{como}</td></tr>')
            else:
                cambio.append(nom)

        cuerpo = f'''<h1>Cómo ir {escape(d["a"])} en bus</h1>
<p>{" ".join(frase)}</p>
{f"<p>{escape(d['nota'])}</p>{chr(10)}" if d['nota'] else ''}<a class="go" href="../../?ir={d["slug"]}">Qué bus cojo desde donde estoy</a>
{especial}{chr(10).join(p[0] for p in partes)}
<h2>Desde otros sitios, sin cambiar de bus</h2>
<table><caption>Un laborable: lo que tarda el bus{" hasta " + d["puntos"][0][0] if d["puntos"][0][0] else ""} y a qué horas pasan el primero y el último</caption><thead><tr><th scope="col">Desde</th><th scope="col">Bus</th></tr></thead><tbody>
{chr(10).join(otros)}
</tbody></table>
{f'<p>Con un cambio de bus: {L.y_lista(cambio)}. La app te dice dónde cambiar.</p>{chr(10)}' if cambio else ''}<p>Horario previsto que publica Tranvías, del {L.fecha(ix["desde"], True)} al {L.fecha(ix["hasta"], True)}. En verano, Navidad y algunos festivos puede cambiar: la app te da la hora real.</p>
<p><a href="../">Otros destinos en bus</a> · <a href="../../lineas/">Todas las líneas</a></p>'''
        titulo = f'Cómo ir {d["a"]} en bus{"" if "Coruña" in d["a"] else " (A Coruña)"}: líneas y último bus'
        desc = unescape(f'{"Línea" if una else "Líneas"} {L.y_lista(ns)}. Dónde bajarte, cuánto andas y a qué hora pasa el último bus de vuelta {d["de"]}.')
        os.makedirs(os.path.join(carpeta, d['slug']))
        with open(os.path.join(carpeta, d['slug'], 'index.html'), 'w', encoding='utf-8') as f:
            f.write(L.pagina(f'destinos/{d["slug"]}/', titulo, desc, cuerpo))
        filas.append(f'<li><a href="{d["slug"]}/">{escape(d["nombre"])}</a> <small>{"Línea" if una else "Líneas"} {L.y_lista(ns)}</small></li>')

    cuerpo = f'''<h1>Cómo ir en bus a los sitios más buscados de A Coruña</h1>
<p>Qué líneas te llevan, en qué parada bajarte y a qué hora pasa el último bus de vuelta. Para cualquier otro sitio, díselo a la app.</p>
<a class="go" href="../">¿A dónde vas?</a>
<ul class="todas">
{chr(10).join(filas)}
</ul>
<p><a href="../lineas/">Todas las líneas de bus de A Coruña</a></p>'''
    with open(os.path.join(carpeta, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(L.pagina('destinos/', 'Cómo ir en bus por A Coruña: Marineda, hospital, estaciones…', 'Líneas, parada en la que bajarte y último bus de vuelta para ir a Marineda City, el hospital, las estaciones, el campus, Riazor o la Torre de Hércules.', cuerpo))

    # Su bloque va siempre delante del de lineas/, para que dé igual cuál de los dos se genere el último.
    base = os.path.join(destino, 'sitemap.xml')
    with open(base if os.path.exists(base) else os.path.join(L.RAIZ, 'sitemap.xml'), encoding='utf-8') as f:
        mapa = re.sub(re.escape(INI) + '.*?' + re.escape(FIN), '', f.read(), flags=re.S)
    urls = ''.join(f'  <url><loc>{L.WEB}destinos/{x}</loc></url>\n' for x in [''] + [d['slug'] + '/' for d in DESTINOS])
    antes = L.INI if L.INI in mapa else '</urlset>'
    with open(base, 'w', encoding='utf-8') as f:
        f.write(mapa.replace(antes, INI + urls + FIN + antes))
    print(f'{len(DESTINOS)} destinos → {carpeta}')


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else L.RAIZ)
