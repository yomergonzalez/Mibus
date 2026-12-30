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

    def test_primero_y_ultimo(self):
        L_, S, D = 'Laborables', 'Sábados', 'Domingos y festivos'
        f = L.primero_y_ultimo
        self.assertEqual(f([[(L_, [1, 5, 9]), (S, [1, 9]), (D, [2, 9])]]), ('los laborables y sábados', [(1, 9)], True, []))
        self.assertEqual(f([[(L_, [1, 9]), (S, [1, 9]), (D, [1, 9])]]), ('todos los días', [(1, 9)], False, []))
        # Búho: sin laborables. UDC: sin domingos.
        self.assertEqual(f([[(L_, []), (S, [30, 270]), (D, [30, 270])]]),
                         ('los sábados, domingos y festivos', [(30, 270)], False, ['laborables']))
        self.assertEqual(f([[(L_, [1, 9]), (S, [2, 9]), (D, [])]]), ('los laborables', [(1, 9)], True, ['domingos y festivos']))
        # Basta con que cambie un sentido.
        self.assertEqual(f([[(L_, [1, 9]), (S, [1, 9])], [(L_, [3, 7]), (S, [3, 8])]]), ('los laborables', [(1, 9), (3, 7)], True, []))


if __name__ == '__main__':
    unittest.main()
