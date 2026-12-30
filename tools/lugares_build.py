#!/usr/bin/env python3
"""Genera lugares.json: calles, portales y sitios de A Coruña y alrededores para el buscador.

    python tools/lugares_build.py            # descarga de Overpass (OpenStreetMap)
    python tools/lugares_build.py osm.json   # usa una descarga ya hecha

Datos © colaboradores de OpenStreetMap (ODbL). El buscador los lee en el móvil (buscador.js), así
buscar no depende de ningún servicio externo: el 30 dic 2026 Photon dejó de responder al Worker y
la app decía «Sin resultados» con calles que existen.

Formato (posiciones como enteros, grados × 1e5):
  zonas:  ["Os Mallos", …]
  calles: [[nombre, zona, lat, lon, [otros nombres], [portal, Δlat, Δlon, portal, …]], …]  (Δ desde la calle)
  sitios: [[nombre, detalle, lat, lon, [otros nombres]], …]
Los campos del final se omiten si están vacíos.
"""
import datetime as dt
import json
import math
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

BBOX = (43.30, -8.48, 43.40, -8.35)  # sur, oeste, norte, este (la misma zona que CORUNA_BBOX del Worker)
VECINOS = ('Culleredo', 'Arteixo', 'Oleiros', 'Cambre')
SERVIDORES = ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter')
CLAVES = ('amenity', 'shop', 'tourism', 'leisure', 'historic', 'office', 'healthcare', 'craft', 'building',
          'railway', 'natural', 'man_made', 'landuse', 'place', 'public_transport', 'aeroway', 'club')
ZONAS = ('suburb', 'quarter', 'neighbourhood', 'village', 'hamlet', 'town')
FUERA = {('tourism', 'information'), ('place', 'city'), ('place', 'municipality'), ('place', 'island'),
         ('public_transport', 'platform'), ('public_transport', 'stop_position'), ('public_transport', 'stop_area'),
         ('railway', 'tram_stop'), ('railway', 'abandoned'), ('railway', 'rail'), ('railway', 'switch'),
         ('amenity', 'bicycle_parking'), ('amenity', 'recycling'), ('amenity', 'charging_station')}
SALIDA = Path(__file__).resolve().parent.parent / 'lugares.json'


def consulta():
    b = ','.join(str(x) for x in BBOX)
    partes = [f'way["highway"]["name"]({b});', f'nwr["addr:housenumber"]["addr:street"]({b});']
    partes += [f'nwr["{k}"]["name"]({b});' for k in CLAVES]
    q = f'[out:json][timeout:180];({"".join(partes)});out center tags;'
    # Municipio de las calles de fuera de A Coruña: hay nombres repetidos («Rúa Real»).
    for m in VECINOS:
        q += f'area["boundary"="administrative"]["admin_level"="8"]["name"="{m}"]->.a;.a out tags;way["highway"]["name"]({b})(area.a);out ids;'
    return q


def descarga():
    datos = urllib.parse.urlencode({'data': consulta()}).encode()
    for intento in range(3):
        for s in SERVIDORES:
            try:
                req = urllib.request.Request(s, data=datos, headers={'User-Agent': 'osm-extract-script/1.0', 'Accept': 'application/json'})
                with urllib.request.urlopen(req, timeout=240) as r:
                    j = json.load(r)
                if j.get('remark'):
                    raise RuntimeError(j['remark'])
                return j
            except Exception as e:  # noqa: BLE001 - se prueba el siguiente servidor
                print(f'{s}: {e}', file=sys.stderr)
        time.sleep(30 * (intento + 1))
    sys.exit('Overpass no responde')


def norm(v):
    v = ''.join(c for c in unicodedata.normalize('NFD', str(v or '')) if not unicodedata.combining(c)).lower()
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', v)).strip()


def dist(a, b):
    dx = (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0]))
    return math.hypot(dx, (a[0] - b[0]) * 110570)


def posicion(e):
    c = e.get('center') or e
    return (c['lat'], c['lon']) if 'lat' in c else None


def otros(t, nombre):
    """Nombres en castellano, gallego, inglés, antiguos… que no repiten el principal."""
    vistos, out = {norm(nombre)}, []
    for k in ('name:es', 'name:gl', 'name:en', 'alt_name', 'alt_name:es', 'alt_name:gl', 'old_name', 'old_name:es', 'official_name', 'short_name', 'loc_name', 'brand'):
        for v in str(t.get(k, '')).split(';'):
            v = v.strip()
            if v and norm(v) not in vistos:
                vistos.add(norm(v))
                out.append(v)
    return out


def e5(p):
    return [round(p[0] * 1e5), round(p[1] * 1e5)]


def grupos(puntos, tope):
    """Une los tramos que están a menos de `tope` metros unos de otros (la misma calle)."""
    pend, out = list(range(len(puntos))), []
    while pend:
        cola, g = [pend.pop()], []
        while cola:
            i = cola.pop()
            g.append(i)
            cerca = [j for j in pend if dist(puntos[i], puntos[j]) < tope]
            pend = [j for j in pend if j not in cerca]
            cola += cerca
        out.append(g)
    return out


# Siguen en OpenStreetMap, pero ya no dan servicio: la app mandaba allí a quien buscaba la estación.
CERRADOS = [
    ('estacion de autobuses', (43.35363, -8.40600)),  # Cabaleiros: desde el 3 nov 2026, en la Intermodal
    ('avenida de alfonso molina estacion de autobuses', (43.35321, -8.40653)),
    ('estacion de trens', (43.35283, -8.40914)),  # hoy, la provisional de Av. do Ferrocarril
]


def cerrado(nombre, p):
    return any(norm(nombre) == n and dist(q, p) < 100 for n, q in CERRADOS)


def construye(osm):
    vias, sitios, portales, zonas, municipio, actual = [], [], [], [], {}, None
    for e in osm['elements']:
        t = e.get('tags') or {}
        if e['type'] == 'area':
            actual = t.get('name')
            continue
        if not t:  # «out ids»: calles del municipio que se acaba de nombrar
            if actual:
                municipio[e['id']] = actual
            continue
        p = posicion(e)
        if not p or not (BBOX[0] <= p[0] <= BBOX[2] and BBOX[1] <= p[1] <= BBOX[3]):
            continue
        nombre = (t.get('name') or '').strip()
        if t.get('addr:housenumber') and t.get('addr:street'):
            for n in re.findall(r'\d+', t['addr:housenumber'])[:1]:
                if 0 < int(n) < 2000:
                    portales.append((t['addr:street'].strip(), int(n), p))
        if not nombre or cerrado(nombre, p):
            continue
        if e['type'] == 'way' and t.get('highway'):
            vias.append((e['id'], nombre, p, t))
            continue
        clave = next((k for k in CLAVES if t.get(k) and (k, t[k]) not in FUERA), None)
        if not clave or any((k, t.get(k)) in FUERA for k in CLAVES):
            continue
        if t.get('place') in ZONAS:
            zonas.append((nombre, p))
        sitios.append((nombre, p, t))

    def zona(p):
        z = min(zonas, key=lambda x: dist(x[1], p), default=None)
        return z[0] if z and dist(z[1], p) < 700 else ''

    # Calles: los tramos con el mismo nombre, en el mismo municipio y seguidos son una sola.
    porNombre = {}
    for v in vias:
        porNombre.setdefault((norm(v[1]), municipio.get(v[0], '')), []).append(v)
    calles = []
    for (_, muni), vs in porNombre.items():
        for g in grupos([v[2] for v in vs], 500):
            ps = [vs[i][2] for i in g]
            medio = (sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))
            pos = min(ps, key=lambda p: dist(p, medio))
            # Otros nombres: solo los que llevan al menos un cuarto de los tramos con alguno. Un tramo mal
            # etiquetado hacía que «Ronda de Outeiro» llevase a la Avenida de Fisterra.
            veces = {}
            for i in g:
                for o in otros(vs[i][3], vs[i][1]):
                    veces.setdefault(norm(o), [o, 0])[1] += 1
            con = sum(1 for i in g if otros(vs[i][3], vs[i][1]))
            alias = [o for o, n in veces.values() if n * 4 >= con]
            calles.append({'n': vs[g[0]][1], 'z': muni or zona(pos), 'p': pos, 'ps': ps, 'o': alias, 'num': {}})

    # Portales: a la calle de ese nombre que tengan más cerca.
    indice = {}
    for c in calles:
        for n in [c['n']] + c['o']:
            indice.setdefault(norm(n), []).append(c)
    sueltos = 0
    for calle, num, p in portales:
        cs = indice.get(norm(calle))
        c = min(cs, key=lambda x: min(dist(q, p) for q in x['ps'])) if cs else None
        if not c or min(dist(q, p) for q in c['ps']) > 600:
            sueltos += 1
            continue
        c['num'].setdefault(num, p)

    noms = sorted({c['z'] for c in calles if c['z']})
    jc = []
    for c in sorted(calles, key=lambda c: (norm(c['n']), c['z'], c['p'])):
        f = [c['n'], noms.index(c['z']) if c['z'] else -1] + e5(c['p'])
        base = e5(c['p'])
        nums = [x for n in sorted(c['num']) for x in [n] + [a - b for a, b in zip(e5(c['num'][n]), base)]]
        if c['o'] or nums:
            f.append(c['o'])
        if nums:
            f.append(nums)
        jc.append(f)

    js = []
    porSitio = {}
    for nombre, p, t in sorted(sitios, key=lambda s: (norm(s[0]), -len(s[2]), s[1])):
        k = norm(nombre)
        if not k or k in ('a coruna', 'coruna') or any(dist(q, p) < 150 for q in porSitio.get(k, [])):
            continue
        if any(min(dist(q, p) for q in c['ps']) < 150 for c in indice.get(k, [])):  # la plaza ya está como calle
            continue
        porSitio.setdefault(k, []).append(p)
        calle = t.get('addr:street', '')
        det = calle + (', ' + t['addr:housenumber'] if calle and t.get('addr:housenumber') else '')
        if not det:
            det = zona(p)
            det = '' if norm(det) == k else det
        f = [nombre, det] + e5(p)
        o = otros(t, nombre)
        js.append(f + [o] if o else f)
    print(f'{len(jc)} calles, {len(js)} sitios, {sum(len(c["num"]) for c in calles)} portales ({sueltos} sin calle), {len(noms)} zonas')
    return {'fuente': '© colaboradores de OpenStreetMap (ODbL)', 'zonas': noms, 'calles': jc, 'sitios': js}


def main():
    osm = json.load(open(sys.argv[1], encoding='utf8')) if len(sys.argv) > 1 else descarga()
    out = construye(osm)
    # Una descarga a medias no debe dejar el buscador sin calles.
    if len(out['calles']) < 800 or len(out['sitios']) < 500:
        sys.exit('Muy pocos datos: no se guarda')
    out['generado'] = dt.date.today().isoformat()
    SALIDA.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{SALIDA.name}: {SALIDA.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
