"""lineas/ y sitemap.xml tienen que ser lo que tools/lineas_build.py saca de gtfs/."""
import filecmp
import os
import re
import sys
import tempfile
import unittest

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(RAIZ, 'tools'))
import lineas_build as L  # noqa: E402


class Lineas(unittest.TestCase):
    def test_al_dia(self):
        with tempfile.TemporaryDirectory() as d:
            L.main(d)
            paginas = [os.path.relpath(os.path.join(r, f), d) for r, _, fs in os.walk(d) for f in fs]
            aqui = [os.path.relpath(os.path.join(r, f), RAIZ) for r, _, fs in os.walk(os.path.join(RAIZ, 'lineas')) for f in fs]
            self.assertEqual(sorted(paginas), sorted(aqui + ['sitemap.xml']))
            for p in paginas:
                self.assertTrue(filecmp.cmp(os.path.join(d, p), os.path.join(RAIZ, p), False), f'{p}: ejecuta tools/lineas_build.py')

    def test_enlace_a_la_app(self):
        with open(os.path.join(RAIZ, 'index.html'), encoding='utf-8') as f:
            botones = set(re.findall(r'data-linea="([^"]+)"', f.read()))
        numeros = {L.lee('gtfs/meta.json')['lines'][r]['n'] for r in L.lee('gtfs/routes.json')}
        self.assertLessEqual(numeros, botones)

    def test_frecuencia(self):
        self.assertEqual(L.frecuencia(list(range(420, 1260, 18))), 'cada 18 min')
        self.assertEqual(L.frecuencia([30, 90]), '')
        self.assertEqual(L.hora(1450), '00:10')

    def test_laborables_distintos_llevan_fechas(self):
        tipos = [{'id': 0, 'nombre': 'laborable', 'desde': '20261113', 'hasta': '20261221'},
                 {'id': 3, 'nombre': 'laborable', 'desde': '20261222', 'hasta': '20261231'}]
        # El 24 rige el normal: corta el tramo. El 25 (festivo) no.
        dias = {'20261221': [0], '20261222': [3], '20261223': [3], '20261224': [0], '20261225': [5], '20261228': [3], '20261229': [3]}
        self.assertEqual([n for n, _ in L.tipos_de_dia(tipos, {'0': [1], '3': [1]}, dias)], ['Laborables'])
        self.assertEqual([n for n, _ in L.tipos_de_dia(tipos, {'0': [1], '3': [2]}, dias)],
                         ['Laborables', 'Laborables del 22 de diciembre al 23 de diciembre y del 28 de diciembre al 29 de diciembre'])


if __name__ == '__main__':
    unittest.main()
