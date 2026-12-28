"""python3 -m unittest discover -s test -p 'test_*.py'"""
import io
import json
import os
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
import gtfs_build  # noqa: E402
from gtfs_build import build_routes  # noqa: E402


class BuildRoutes(unittest.TestCase):
    def test_orden_minutos_y_variantes(self):
        trips = {f't{i}': {'route_id': '1200', 'direction_id': '0'} for i in range(10)}
        trips['v'] = {'route_id': '1200', 'direction_id': '0'}
        trips['b'] = {'route_id': '1200', 'direction_id': '1'}
        seqs = {}
        for i in range(10):  # recorrido normal, desordenado a propósito
            t0 = 400 + i * 20
            seqs[f't{i}'] = [(3, '40', t0 + 14 + (i % 2)), (1, '50', t0), (2, '80', t0 + 3)]
        seqs['v'] = [(1, '50', 900), (2, '99', 905)]   # variante rara (<10 %): se ignora
        seqs['b'] = [(1, '40', 500), (2, '50', 515)]   # el otro sentido
        r = build_routes(trips, seqs)
        self.assertEqual(len(r['1200']['0']), 1)
        v = r['1200']['0'][0]
        self.assertEqual(v['n'], 10)
        self.assertEqual(v['p'], [[50, 0], [80, 3], [40, 15]])  # mediana de 14 y 15
        self.assertEqual(r['1200']['1'][0]['p'], [[40, 0], [50, 15]])


class FeedCaducado(unittest.TestCase):
    def test_conserva_los_datos_que_hay(self):
        with tempfile.TemporaryDirectory() as tmp:
            feed = os.path.join(tmp, 'gtfs.zip')
            with zipfile.ZipFile(feed, 'w') as z:
                z.writestr('calendar.txt', 'service_id,start_date,end_date\nA,20200101,20200131\n')
                z.writestr('calendar_dates.txt', 'service_id,date,exception_type\n')
                z.writestr('routes.txt', 'route_id\n')
                z.writestr('stops.txt', 'stop_id\n')
                z.writestr('trips.txt', 'trip_id\n')
            out = os.path.join(tmp, 'gtfs')
            os.makedirs(os.path.join(out, 'stops'))
            viejo = os.path.join(out, 'stops', '119.json')
            open(viejo, 'w').close()
            with mock.patch.object(gtfs_build, 'OUT', out), redirect_stdout(io.StringIO()) as txt:
                gtfs_build.main(feed)
            self.assertTrue(os.path.exists(viejo))
            self.assertFalse(os.path.exists(os.path.join(out, 'index.json')))
            self.assertIn('20200131', txt.getvalue())


class DiasEspeciales(unittest.TestCase):
    """Nochevieja y Año Nuevo: Tranvías los anuncia aparte y el GTFS no los trae."""

    def genera(self, tmp, hoy, base='20261225'):
        # (viaje, línea, sentido, servicio, salida de cabecera); cada uno tarda 20 min hasta la parada 2.
        viajes = [('a', '100', '0', 'LAB', '21:30'), ('b', '100', '0', 'LAB', '21:31'),
                  ('c', '100', '0', 'NAV', '09:59'), ('d', '100', '0', 'NAV', '10:05'), ('e', '100', '0', 'NAV', '23:00'),
                  ('f', '1801', '0', 'DOM', '00:05'), ('g', '1800', '0', 'DOM', '00:30'), ('h', '1801', '1', 'DOM', '00:40'),
                  ('i', '1801', '0', 'DOM', '01:00'), ('j', '100', '0', 'DOM', '12:00')]
        feed = os.path.join(tmp, 'gtfs.zip')
        mas = lambda h: '%02d:%02d:00' % divmod(int(h[:2]) * 60 + int(h[3:]) + 20, 60)
        with zipfile.ZipFile(feed, 'w') as z:
            dias = 'monday,tuesday,wednesday,thursday,friday,saturday,sunday'
            z.writestr('calendar.txt', f'service_id,{dias},start_date,end_date\n' + ''.join(
                f'{s},{"0," * 7}20261220,20261231\n' for s in ('LAB', 'NAV', 'DOM')))
            z.writestr('calendar_dates.txt', 'service_id,date,exception_type\n' + ''.join(
                f'{s},{d},1\n' for s, d in (('LAB', '20261230'), ('LAB', '20261231'), ('NAV', base), ('DOM', '20261220'), ('DOM', '20261227'))))
            z.writestr('routes.txt', 'route_id,route_short_name,route_long_name\n100,1,A-B\n1800,BUH,A-B\n1801,BUH,A-C\n')
            z.writestr('stops.txt', 'stop_id,stop_name,stop_desc,stop_lat,stop_lon\n1,Uno,,43.3,-8.4\n2,Dos,,43.4,-8.4\n')
            z.writestr('trips.txt', 'trip_id,route_id,direction_id,service_id,trip_headsign\n' + ''.join(f'{t},{r},{d},{s},X\n' for t, r, d, s, _ in viajes))
            z.writestr('stop_times.txt', 'trip_id,stop_sequence,stop_id,arrival_time,departure_time\n' + ''.join(
                f'{t},1,1,{h}:00,{h}:00\n{t},2,2,{mas(h)},{mas(h)}\n' for t, _, _, _, h in viajes))
        out = os.path.join(tmp, 'gtfs')
        os.makedirs(out, exist_ok=True)
        with mock.patch.object(gtfs_build, 'OUT', out), redirect_stdout(io.StringIO()) as txt:
            gtfs_build.main(feed, hoy)
        self.out, self.txt = out, txt.getvalue()

    def lee(self, rel):
        with open(os.path.join(self.out, rel), encoding='utf-8') as f:
            return json.load(f)

    def horas(self, parada, fecha):
        tipos = self.lee('index.json')['dias'][fecha]
        return {l: sorted(m for t in tipos for m in pp.get(str(t), [])) for l, pp in self.lee(f'stops/{parada}.json')['l'].items()}

    def test_nochevieja_y_anio_nuevo(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.genera(tmp, '20261228')
            # El de las 21:30 sale y pasa por la parada 2 a las 21:50; el de las 21:31 no sale.
            self.assertEqual(self.horas(1, '20261231')['100'], [1290])
            self.assertEqual(self.horas(2, '20261231')['100'], [1310])
            self.assertEqual(self.horas(1, '20261230')['100'], [1290, 1291])  # el 30, normal
            # Año Nuevo: lo del 25 desde las 10:00, y el búho desde las 00:30.
            self.assertEqual(self.horas(1, '20270101'), {'100': [605, 1380], '1800': [30], '1801': [60]})
            self.assertEqual(self.horas(1, '20261225')['100'], [599, 605, 1380])
            idx = self.lee('index.json')
            self.assertEqual(idx['hasta'], '20261231')  # lo demás de enero se sigue estimando
            esp = [t for t in idx['tipos'] if t.get('aviso')]
            self.assertEqual([t['nombre'] for t in esp], ['Nochevieja', 'Año Nuevo'])

    def test_pasada_la_fecha_no_se_aplica(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(gtfs_build, 'ESPECIALES', [dict(e, fecha='20261224') for e in gtfs_build.ESPECIALES]):
            self.genera(tmp, '20261228')
            self.assertFalse([t for t in self.lee('index.json')['tipos'] if t.get('aviso')])
            self.assertEqual(self.horas(1, '20261231')['100'], [1290, 1291])

    def test_sin_el_25_en_el_feed_se_conservan_los_datos(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.genera(tmp, '20261228', base='20261223')
            self.assertFalse(os.path.exists(os.path.join(self.out, 'index.json')))
            self.assertIn('20261225', self.txt)


if __name__ == '__main__':
    unittest.main()
