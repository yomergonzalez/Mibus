"""destinos/ y su parte del sitemap tienen que ser lo que tools/destinos_build.py saca de gtfs/."""
import filecmp
import os
import re
import sys
import tempfile
import unittest

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(RAIZ, 'tools'))
import destinos_build as D  # noqa: E402
import lineas_build as L  # noqa: E402


class Destinos(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.red = D.Red()

    def test_al_dia(self):
        with tempfile.TemporaryDirectory() as d:
            D.main(d)
            paginas = [os.path.relpath(os.path.join(r, f), d) for r, _, fs in os.walk(d) for f in fs]
            aqui = [os.path.relpath(os.path.join(r, f), RAIZ) for r, _, fs in os.walk(os.path.join(RAIZ, 'destinos')) for f in fs]
            self.assertEqual(sorted(paginas), sorted(aqui + ['sitemap.xml']))
            for p in paginas:
                self.assertTrue(filecmp.cmp(os.path.join(d, p), os.path.join(RAIZ, p), False), f'{p}: ejecuta tools/destinos_build.py')

    def test_la_app_conoce_los_mismos(self):
        with open(os.path.join(RAIZ, 'buscador.js'), encoding='utf-8') as f:
            bloque = re.search(r'const DESTINOS = \{(.*?)\n  \};', f.read(), re.S)[1]
        js = {s: (float(a), float(b)) for s, a, b in re.findall(r"'([a-z-]+)': \['[^']+', \[([\d.-]+), ([\d.-]+)\]\]", bloque)}
        self.assertEqual(js, {d['slug']: d['puntos'][0][1] for d in D.DESTINOS})

    def test_enlaces_internos(self):
        for r, _, fs in os.walk(os.path.join(RAIZ, 'destinos')):
            for f in fs:
                with open(os.path.join(r, f), encoding='utf-8') as h:
                    html = h.read()
                self.assertEqual(html.count('<h1>'), 1)
                for href in re.findall(r'href="(\.\.?/[^"?]*|[a-z][a-z-]*/)', html):
                    p = os.path.join(r, href)
                    self.assertTrue(os.path.isfile(os.path.join(p, 'index.html') if href.endswith('/') else p), f'{r}: {href}')

    def test_cada_destino_tiene_buses(self):
        for d in D.DESTINOS:
            for p in d['puntos']:
                llegan, salen, _ = self.red.buses(p)
                self.assertTrue(llegan and salen, d['slug'])

    def test_marineda(self):
        llegan, salen, _ = self.red.buses(D.DESTINOS[0]['puntos'][0])
        self.assertEqual([x['n'] for x in llegan], ['11'])
        # La vuelta son las salidas desde Marineda, no las llegadas que gtfs/stops mezcla en la última parada.
        salidas = L.lee('gtfs/lines/1100.json')['d']['1']['s']['0']
        self.assertEqual(salen[0]['h']['Laborables'], salidas)


if __name__ == '__main__':
    unittest.main()
