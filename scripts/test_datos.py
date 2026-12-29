"""Correr con: python -m unittest discover -s scripts -p "test_*.py" """
import csv
import gzip
import io
import json
import shutil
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
    def correr(self, anio, hoy, faltan=()):
        pedidos = []

        def abrir(url, timeout):
            ruta = url.removeprefix(act.ORIGEN + "/")
            pedidos.append(ruta)
            if ruta in faltan:
                raise urllib.error.HTTPError(url, 404, "no", {}, None)
            return respuesta(un_zip())

        with tempfile.TemporaryDirectory() as d, mock.patch("urllib.request.urlopen", abrir):
            act.descargar(d, anio, hoy)
            return pedidos, sorted(p.stem for p in Path(d, "oc").glob("*.zip"))

    def test_ano_en_curso_y_cerrado(self):
        pedidos, meses = self.correr(2027, datetime(2027, 2, 3))
        self.assertEqual(meses, ["2027-01", "2027-02"])
        self.assertIn("lic-da/2027-1.zip", pedidos)
        self.assertEqual(len(self.correr(2007, datetime(2027, 2, 3))[1]), 12)

    def test_mes_nuevo_sin_archivo(self):
        _, meses = self.correr(2027, datetime(2027, 1, 1), {"lic-da/2027-1.zip"})
        self.assertEqual(meses, [])

    def test_mes_cerrado_sin_archivo(self):
        with self.assertRaises(SystemExit):
            self.correr(2026, datetime(2027, 1, 1), {"oc-da/2026-12.zip"})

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

            def escribir(nombre, dato):
                ruta = s / nombre
                ruta.parent.mkdir(parents=True, exist_ok=True)
                ruta.write_text(json.dumps(dato))

            def enviados(envio):
                return {p.relative_to(envio).as_posix() for p in envio.rglob("*.json") if "estado" not in p.parts}

            escribir("2026-01/mayores.json", [])
            escribir("2026-01/org/1.json", [1])
            escribir("2026/empresas.json", [1])
            escribir("anual/org/1.json", [1])
            escribir("anual/org/2.json", [2])
            escribir("catalogo.json", {"meses": [
                {"periodo": "2025-01", "ordenes": 9, "monto": 9}, {"periodo": "2026-01", "ordenes": 1, "monto": 1}]})
            e1, e2 = Path(d, "e1"), Path(d, "e2")
            act.comparar(c, s, e1, 2026)
            self.assertEqual(len(enviados(e1)), 6)
            self.assertEqual(list(json.loads((e1 / "estado/resumen.json").read_text())["meses"]), ["2026-01"])

            c.mkdir()
            (e1 / "estado").rename(c / "estado")
            (e1 / "data").rename(c / "previo")
            escribir("2026/empresas.json", [2])
            escribir("anual/org/2.json", [3])
            (s / "2026-01/org/1.json").unlink()
            act.comparar(c, s, e2, 2026)
            self.assertEqual(enviados(e2), {
                "catalogo/catalogo.json", "data/2026/empresas.json", "data/anual/org/2.json", "data/2026-01/org/1.json"})
            self.assertEqual(gzip.decompress((e2 / "data/2026/empresas.json").read_bytes()), b"[2]")
            self.assertEqual(gzip.decompress((e2 / "data/2026-01/org/1.json").read_bytes()), b"null")


def orden(cod, dia, prov, monto, org="Hospital Uno", mod=0):
    rubros = ("Salud", "Medicamentos", "Vacunas")
    return (cod, dia, org, "Salud", 6, mod, rubros, "1", "Vacuna", prov and str(prov), prov and f"Empresa {prov}", monto)


class HiloFalso:
    """Reemplaza al grupo de procesos para poder simular leer_mes."""
    def __init__(self, **_): pass
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def submit(self, f, *a): return mock.Mock(result=lambda: f(*a))


class PorAno(unittest.TestCase):
    def procesar(self, d, anio, meses, postulan=(("7", True), ("9", False), (None, True), (None, False)), rut=None):
        c, s = Path(d, "c"), Path(d, f"s{anio}")
        for t in ("oc", "lic"):
            (c / t).mkdir(parents=True, exist_ok=True)
            for viejo in (c / t).iterdir():
                viejo.unlink()
            for m in meses:
                with zipfile.ZipFile(c / t / f"{m}.zip", "w") as z:
                    z.writestr("a.csv", m)
        fuera = {"chilecompra": {}, "revisadas": {}, "tope": {}, "moneda": {}, "negativo": {}}
        postulan = [("99", "nombre antiguo", *p) for p in postulan]
        with mock.patch.object(prep, "leer_erroneas", lambda r: set()), mock.patch.object(prep, "ProcessPoolExecutor", HiloFalso), \
                mock.patch.object(prep, "leer_mes", lambda oc, lic, e: (meses[oc.stem], [("99", "nombre antiguo", 6, "salud", "medicamentos", 2)], fuera, {"99": "hospital uno"}, postulan, {"7": "Razón Siete SpA", "9": "Nueve Ltda", "76-1": "", "77-2": ""}, rut or {})):
            prep.main(c, s)
        for nombre in ("catalogo.json", "anual", "nombres"):  # lo que cruza años queda como "previo"
            (c / "previo").mkdir(exist_ok=True)
            destino = c / "previo" / nombre
            if destino.exists():
                shutil.rmtree(destino) if destino.is_dir() else destino.unlink()
            origen = s / nombre
            shutil.copytree(origen, destino) if origen.is_dir() else shutil.copy(origen, destino)
        return lambda ruta: json.loads((s / ruta).read_text(encoding="utf-8"))

    def test_suma_y_une_los_anos(self):
        with tempfile.TemporaryDirectory() as d:
            leer = self.procesar(d, 2026, {
                "2026-01": [orden("A", 5, 7, 100), orden("B", 6, None, 50)],
                "2026-02": [orden("C", 12, 7, 300, mod=2)],
            })
            self.assertEqual(sum(f[-2] for f in leer("2026/cubo.json")), 450)
            self.assertEqual([o[:2] for o in leer("2026/org/0.json")["mayores"]], [["C", 212], ["A", 105], ["B", 106]])
            self.assertEqual(leer("2026/licitaciones.json"), [[0, 6, 0, 0, 2, 2]])
            self.assertEqual(sorted({f[0] for f in leer("2026/serie/org/0.json")}), [0, 1])

            leer = self.procesar(d, 2015, {"2015-03": [orden("D", 1, 7, 10), orden("E", 1, 8, 5, org="Servicio Viejo")]})
            anual = leer("anual/global.json")
            self.assertEqual({a: sum(f[-2] for f in anual if f[0] == a) for a in (2015, 2026)}, {2015: 15, 2026: 450})
            catalogo = leer("catalogo.json")
            self.assertEqual([m["periodo"] for m in catalogo["meses"]], ["2015-03", "2026-01", "2026-02"])
            self.assertEqual([o[0] for o in catalogo["organismos"]], ["Hospital Uno", "Servicio Viejo"])
            self.assertEqual(leer("nombres/0.json"), {"0": "Empresa 7"})
            self.assertEqual(leer("nombres/2.json"), {"2": "Empresa 8"})  # el 1 es de quien solo postuló

            # Volver a procesar un año reemplaza sus cifras, no las duplica, y saca lo que desapareció.
            leer = self.procesar(d, 2015, {"2015-03": [orden("D", 1, 7, 20)]})
            self.assertEqual(sum(f[-2] for f in leer("anual/global.json") if f[0] == 2015), 20)
            self.assertEqual(leer("anual/org/1.json"), [])

    def test_postulantes_y_razon_social(self):
        with tempfile.TemporaryDirectory() as d:
            sin_nombre = (*orden("A", 1, 7, 10)[:10], "", 10)
            leer = self.procesar(d, 2026, {"2026-01": [sin_nombre], "2026-02": [orden("B", 1, 8, 5)]})
            self.assertEqual(leer("2026/empresas.json"), {"0": "Razón Siete SpA", "1": "Empresa 8", "2": "Nueve Ltda"})
            r = leer("2026/postula/org/0.json")
            self.assertEqual(r["filas"], [[0, 2, 2], [2, 2, 0]])  # [empresa, postuló, ganó]
            self.assertEqual((r["licitaciones"], r["empresas"], r["postulaciones"], r["personas"]), (2, 2, 8, [4, 2]))
            self.assertEqual(r["nombres"], {"0": "Razón Siete SpA", "2": "Nueve Ltda"})
            self.assertEqual(leer("2026/postula/global.json"), r)
            self.assertEqual(leer("2026/postula/emp/2.json"), [[2, 0, 2, 0]])

    def test_los_resumenes_suman_lo_mismo_que_el_detalle(self):
        with tempfile.TemporaryDirectory() as d:
            self.procesar(d, 2024, {"2024-05": [orden("Z", 1, 8, 7)]})
            self.procesar(d, 2025, {"2025-05": [orden("Y", 1, 7, 20, mod=1)]})
            leer = self.procesar(d, 2026, {
                "2026-01": [orden("A", 5, 7, 100), orden("B", 6, None, 50)],
                "2026-02": [orden("C", 12, 8, 300, org="Hospital Dos", mod=2)],
            })
            r, detalle = leer("2026/resumen.json"), leer("2026/cubo.json")
            for i, dim in enumerate(("org", "region", "modo", "emp", "categoria")):
                esperado = {}
                for f in detalle:
                    monto, cantidad = esperado.get(f[i], (0, 0))
                    esperado[f[i]] = (monto + f[-2], cantidad + f[-1])
                self.assertEqual({k: (m, n) for k, m, n in r[dim]}, esperado)
                self.assertEqual(sum(f[1] for f in r[dim]), 450)
            nombres = leer("2026/empresas.json")
            self.assertEqual(r["nombres"], {str(f[0]): nombres[str(f[0])] for f in r["emp"] if f[0] >= 0})

            g, anual = leer("anual/resumen/graficos.json"), leer("anual/global.json")
            self.assertEqual(sum(f[-2] for f in g["formas"]), sum(f[-2] for f in anual))
            self.assertEqual({(f[0], f[1]) for f in g["formas"]}, {(f[0], f[2]) for f in anual})
            self.assertEqual({f[0] for f in g["regiones"]}, {2025, 2026})
            self.assertEqual(sum(f[-2] for f in g["regiones"]), 470)

    def test_une_por_rut_a_quien_viene_sin_codigo(self):
        with tempfile.TemporaryDirectory() as d:
            postulan = [("7", True), ("76-1", False), ("77-2", True)]  # el 77-2 no aparece con código en todo el año
            leer = self.procesar(d, 2014, {"2014-03": [orden("A", 1, 7, 10)]}, postulan, {"76-1": "7"})
            r = leer("2014/postula/global.json")
            self.assertEqual(r["filas"], [[0, 2, 1], [1, 1, 1]])
            self.assertEqual(r["nombres"], {"0": "Empresa 7", "1": ""})

    def test_borra_el_nombre_de_quien_ya_no_es_empresa(self):
        with tempfile.TemporaryDirectory() as d:
            self.procesar(d, 2015, {"2015-03": [orden("D", 1, 7, 10)]})
            leer = self.procesar(d, 2026, {"2026-01": [orden("A", 1, 7, 10)]})
            leer = self.procesar(d, 2026, {"2026-01": [orden("A", 1, None, 10)]})
            self.assertEqual(leer("nombres/0.json"), {"0": "Empresa 7"})  # aún vale en 2015
            leer = self.procesar(d, 2015, {"2015-03": [orden("D", 1, None, 10)]})
            self.assertEqual(leer("nombres/0.json"), {})
            self.assertEqual(leer("2015/empresas.json"), {"0": "Razón Siete SpA", "1": "Nueve Ltda"})  # solo postulantes, sin el nombre viejo


    def test_no_conserva_un_nombre_de_pila_ya_guardado(self):
        with tempfile.TemporaryDirectory() as d:
            self.procesar(d, 2026, {"2026-01": [orden("A", 1, 7, 10)]})
            guardado = Path(d, "c/previo/nombres/0.json")
            casos = [(a, m, n) for a, m in ((2015, "2015-03"), (2026, "2026-01"))
                     for n in ("Marco Antonio", "ventas@empresa.cl SpA", "9 1234 5678 Ltda", "Sucesion Apellidoraro")]
            for anio, mes, nombre in casos:
                guardado.write_text(json.dumps({"0": nombre}), encoding="utf-8")
                sin_nombre = (*orden("D", 1, 7, 10)[:10], "", 10)
                leer = self.procesar(d, anio, {mes: [sin_nombre]})
                self.assertEqual(leer("nombres/0.json"), {"0": "Razón Siete SpA"})


class Ranking(unittest.TestCase):
    def test_guarda_las_mayores_de_cada_forma(self):
        ordenes = [[str(i), 1, 0, 0, i % 2 * 2, 0, 0, 0, 0, 0, 100 - i] for i in range(10)]
        self.assertEqual([o[0] for o in prep.mayores(ordenes, 2)], ["0", "1", "2", "3"])
        chicas = [["a", 1, 0, 0, 0, 0, 0, 0, 0, 0, 9], ["b", 1, 0, 0, 0, 0, 0, 0, 0, 0, 8], ["c", 1, 0, 0, 2, 0, 0, 0, 0, 0, 1]]
        self.assertEqual([o[0] for o in prep.mayores(chicas, 1)], ["a", "c"])


class Lectura(unittest.TestCase):
    def test_archivo_que_repite_otro_mes(self):
        with tempfile.TemporaryDirectory() as d:
            rutas = [Path(d, f"{m}.zip") for m in "123"]
            for ruta, texto in zip(rutas, ("marzo", "marzo", "mayo")):
                with zipfile.ZipFile(ruta, "w") as z:
                    z.writestr(f"{ruta.stem}.csv", texto)
            self.assertEqual(prep.sin_repetidos(rutas), [rutas[0], None, rutas[2]])

    def test_encabezado_con_tilde(self):
        with tempfile.TemporaryDirectory() as d:
            ruta = Path(d, "a.zip")
            with zipfile.ZipFile(ruta, "w") as z:
                z.writestr("a.csv", "Tipo de Adquisición;Otro\nx;1\n".encode("latin-1"))
            self.assertEqual(list(prep.leer(ruta)), [{"Tipo de Adquisicion": "x", "Otro": "1"}])

    def test_pesos_tomados_como_utm(self):
        f = {"TipoMonedaOC": "UTM", "monedaItem": "CLP", "MontoTotalOC": "216063,54"}
        self.assertTrue(prep.moneda_equivocada(f))
        self.assertFalse(prep.moneda_equivocada({**f, "MontoTotalOC": "4204"}))
        self.assertFalse(prep.moneda_equivocada({**f, "monedaItem": "UTM"}))
        self.assertFalse(prep.moneda_equivocada({**f, "TipoMonedaOC": "CLP"}))

    def test_forma_de_compra(self):
        f = {"EsCompraAgil": "No", "EsTratoDirecto": "NA", "ProcedenciaOC": "NA"}
        self.assertEqual(prep.MODOS[prep.modo(f)], "Sin información")
        self.assertEqual(prep.MODOS[prep.modo({**f, "EsCompraAgil": "Si"})], "Compra Ágil")


class Excluidas(unittest.TestCase):
    def leer(self, *filas, erroneas=frozenset()):
        base = {"totalLineaNeto": "1", "CodigoOrganismoPublico": "9", "OrganismoPublico": "Hospital Uno", "sector": "Salud", "FechaEnvio": "2008-06-05",
                "RubroN1": "NA", "RubroN2": "NA", "RubroN3": "NA", "RutSucursal": "", "NombreProveedor": "", "RegionUnidadCompra": "", "CodigoLicitacion": "",
                "EsCompraAgil": "No", "EsTratoDirecto": "NA", "ProcedenciaOC": "NA", "codigoProductoONU": "1", "NombreroductoGenerico": "Uno",
                "CodigoProveedor": "", "TipoMonedaOC": "CLP", "monedaItem": "CLP", "MontoTotalOC": "1"}
        filas = [{**base, "Codigo": c, "MontoTotalOC_PesosChilenos": m, **otros} for c, m, otros in filas]
        with mock.patch.object(prep, "leer", lambda *a: filas):
            ordenes, _, fuera, *_ = prep.leer_mes("oc", None, erroneas)
        return ordenes, fuera

    def test_un_monto_negativo_se_cuenta_aparte_y_no_se_suma(self):
        ordenes, fuera = self.leer(("A", "100", {}), ("B", "-30,5", {}), ("C", "0", {}))
        self.assertEqual([(o[0], o[-1]) for o in ordenes], [("A", 100), ("C", 0)])
        self.assertEqual(fuera["negativo"], {"B": -30})

    def test_una_orden_revisada_no_se_suma_y_se_cuenta_una_sola_vez(self):
        utm = {"TipoMonedaOC": "UTM", "MontoTotalOC": "200000", "totalLineaNeto": "2"}
        with mock.patch.object(prep, "MAL_CARGADAS", {"A", "B"}):
            ordenes, fuera = self.leer(("A", "900", {}), ("A", "900", utm), ("B", "800", {}), ("C", "100", {}), erroneas={"B"})
        self.assertEqual([o[0] for o in ordenes], ["C"])
        self.assertEqual({k: v for k, v in fuera.items() if v}, {"chilecompra": {"B": 800}, "revisadas": {"A": 900}})

    def test_la_lista_de_ordenes_revisadas_es_valida(self):
        with open(Path(prep.__file__).with_name("ordenes_mal_cargadas.csv"), encoding="utf-8", newline="") as t:
            filas = list(csv.DictReader(t, delimiter=";"))
        self.assertEqual(len(filas), len(prep.MAL_CARGADAS))  # sin repetidas
        for f in filas:
            self.assertRegex(f["codigo"], r"^\d+-\d+-[A-Z]+\d+$")
            self.assertIn(f["motivo"], ("cantidad o precio", "moneda"))


class Organismos(unittest.TestCase):
    def test_corrige_por_clave_y_oculta_por_numero(self):
        reglas = {"ocultos": [2], "nombres": {"corp uno": "Corporación Uno"}}
        with mock.patch.object(prep, "ORGANISMOS", reglas):
            self.assertEqual(
                prep.corregir_organismos(["corp uno", "dos", "prueba"], [["Corp Uno", "Salud"], ["Dos", "Otros"], ["Prueba", "Otros"]]),
                [["Corporación Uno", "Salud"], ["Dos", "Otros"], ["", "Otros"]])

    def test_las_claves_estan_como_las_guarda_la_tarea(self):
        for clave, nombre in prep.ORGANISMOS["nombres"].items():
            self.assertEqual(clave, prep.plano(clave))
            self.assertEqual(nombre, " ".join(nombre.split()))


class Privacidad(unittest.TestCase):
    def test_y_otros_con_doble_espacio(self):
        self.assertTrue(prep.no_publicable("Ferreteria Sur S.A.  y  otros"))

    def test_solo_empresas_con_rut_valido(self):
        dv = prep.digito_verificador
        self.assertTrue(prep.es_empresa(f"76.123.456-{dv(76123456)}", "Comercial SpA"))
        self.assertFalse(prep.es_empresa(f"12.345.678-{dv(12345678)}", "Persona"))
        self.assertFalse(prep.es_empresa(f"76.123.456-{dv(76123457)}", "Dígito malo"))
        self.assertFalse(prep.es_empresa(f"76.123.456-{dv(76123456)}", "Sucesión Pérez"))
        self.assertFalse(prep.es_empresa("", ""))

    def test_nombre_de_pila_en_vez_de_razon_social(self):
        def nombre(razon, sucursal=""):
            return prep.nombre_empresa({"NombreProveedor": razon, "Sucursal": sucursal})

        self.assertEqual(nombre("MARCO ANTONIO", "Fantasía Chile"), "Fantasía Chile")
        self.assertEqual(nombre("Marco Antonio", "Casa Matriz"), "")
        self.assertEqual(nombre("Marco Antonio", "Marco Pérez"), "")
        for dudoso in ("76123456k", "76.123.456-0 SpA", "9 1234 5678 Ltda", "ventas@empresa.cl SpA", "Temuco", "Apellidoraro Otroraro"):
            self.assertEqual(nombre("Marco Antonio", dudoso), "", dudoso)
        self.assertEqual(nombre("Marco", "Servicios Pérez SpA"), "Servicios Pérez SpA")
        self.assertEqual(nombre("Marco Antonio Apellidoraro", ""), "")
        self.assertEqual(nombre("Pérez y Soto Ltda.", "Casa Matriz"), "Pérez y Soto Ltda.")
        self.assertEqual(nombre("Laboratorio Vicente", "Casa Matriz"), "Laboratorio Vicente")
        self.assertEqual(nombre("Fundacion Vicente", "Casa Matriz"), "Fundacion Vicente")
        self.assertEqual(nombre("Xyz Vicente", "Casa Matriz"), "")  # el nombre conocido puede no ir primero


if __name__ == "__main__":
    unittest.main()
