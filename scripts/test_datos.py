"""Correr con: python -m unittest discover -s scripts -p "test_*.py" """
import gzip
import io
import json
import tempfile
import unittest
import urllib.error
import zipfile
from datetime import datetime
from pathlib import Path
from unittest import mock

import actualizar_datos as act
import preparar_datos as prep


def respuesta(datos, largo=None):
    r = io.BytesIO(datos)
    r.headers = {"Content-Length": str(largo or len(datos))}
    return r


def un_zip():
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("a.csv", "x")
    return b.getvalue()


class Descarga(unittest.TestCase):
    def correr(self, hoy, faltan=()):
        pedidos = []

        def abrir(url, timeout):
            ruta = url.removeprefix(act.ORIGEN + "/")
            pedidos.append(ruta)
            if ruta in faltan:
                raise urllib.error.HTTPError(url, 404, "no", {}, None)
            return respuesta(un_zip())

        with tempfile.TemporaryDirectory() as d, mock.patch("urllib.request.urlopen", abrir):
            act.descargar(d, hoy)
            return pedidos, sorted(p.stem for p in Path(d, "oc").glob("*.zip"))

    def test_cruza_el_ano(self):
        pedidos, meses = self.correr(datetime(2027, 2, 3))
        self.assertEqual(len(meses), 14)
        self.assertEqual(meses[-1], "2027-02")
        self.assertIn("lic-da/2027-1.zip", pedidos)

    def test_mes_nuevo_sin_archivo(self):
        _, meses = self.correr(datetime(2027, 1, 1), {"lic-da/2027-1.zip"})
        self.assertEqual(meses[-1], "2026-12")

    def test_mes_cerrado_sin_archivo(self):
        with self.assertRaises(SystemExit):
            self.correr(datetime(2027, 1, 1), {"oc-da/2026-5.zip"})

    def test_archivo_incompleto(self):
        with tempfile.TemporaryDirectory() as d, mock.patch("time.sleep"), \
                mock.patch("urllib.request.urlopen", lambda *a, **k: respuesta(un_zip(), 9999)):
            with self.assertRaises(OSError):
                act.bajar("oc-da/2026-1.zip", Path(d, "x.zip"))
            self.assertFalse(Path(d, "x.zip").exists())


class Control(unittest.TestCase):
    antes = {"meses": {"2026-11": [1000, 100], "2026-12": [500, 50]}, "grandes": [["A", 1]]}

    def revisar(self, meses, grandes=()):
        return len(act.problemas(self.antes, {"meses": meses, "grandes": list(grandes)}))

    def test_dia_normal(self):
        self.assertEqual(self.revisar({"2026-11": [1001, 101], "2026-12": [600, 90], "2027-01": [3, 1]}, [["A", 1]]), 0)

    def test_detiene(self):
        self.assertEqual(self.revisar({"2026-11": [1000, 100]}), 1)
        self.assertEqual(self.revisar({"2026-11": [900, 100], "2026-12": [500, 50]}), 1)
        self.assertEqual(self.revisar({"2026-11": [1000, 120], "2026-12": [500, 50]}), 1)
        self.assertEqual(self.revisar({"2026-11": [1000, 100], "2026-12": [500, 50]}, [["B", 1]]), 1)


class Comparacion(unittest.TestCase):
    def test_solo_envia_lo_que_cambio(self):
        with tempfile.TemporaryDirectory() as d:
            c, s = Path(d, "c"), Path(d, "s")
            (s / "2026-01").mkdir(parents=True)
            c.mkdir()
            (s / "2026-01" / "mayores.json").write_text("[]")
            (s / "empresas.json").write_text("[1]")
            (s / "indice.json").write_text(json.dumps({"meses": [{"periodo": "2026-01", "ordenes": 1, "monto": 1}]}))
            act.comparar(c, s, Path(d, "e1"))
            self.assertEqual(len(list(Path(d, "e1", "data").rglob("*.json"))), 2)
            for f in Path(d, "e1", "estado").iterdir():
                f.rename(c / f.name)
            (s / "empresas.json").write_text("[2]")
            act.comparar(c, s, Path(d, "e2"))
            enviados = [p for p in Path(d, "e2", "data").rglob("*.json")]
            self.assertEqual([p.name for p in enviados], ["empresas.json"])
            self.assertEqual(gzip.decompress(enviados[0].read_bytes()), b"[2]")
            self.assertTrue(Path(d, "e2", "indice", "indice.json").exists())


class Privacidad(unittest.TestCase):
    def test_solo_empresas_con_rut_valido(self):
        dv = prep.digito_verificador
        self.assertTrue(prep.es_empresa(f"76.123.456-{dv(76123456)}", "Comercial SpA"))
        self.assertFalse(prep.es_empresa(f"12.345.678-{dv(12345678)}", "Persona"))
        self.assertFalse(prep.es_empresa(f"76.123.456-{dv(76123457)}", "Dígito malo"))
        self.assertFalse(prep.es_empresa(f"76.123.456-{dv(76123456)}", "Sucesión Pérez"))
        self.assertFalse(prep.es_empresa("", ""))


if __name__ == "__main__":
    unittest.main()
