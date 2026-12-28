"""Genera src/app/organismo/fichas.json: nombre y resumen del último año cerrado de cada organismo.

Uso: python scripts/fichas.py [sitio]
Lee los datos publicados. Con esto se arman las páginas /organismo/..., sus títulos y el mapa del
sitio. Conviene repetirlo cada enero, o cuando aparezcan organismos nuevos: mientras no estén
aquí, su ficha funciona igual, pero los buscadores no la conocen.
"""
import gzip
import json
import sys
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SITIO = "https://comprastransparentes.cl"
SALIDA = Path(__file__).parent.parent / "src/app/organismo/fichas.json"
SIN_CLASIFICAR = "Sin clasificar"


def leer(sitio, ruta):
    """None si no existe: un organismo sin compras no tiene archivo."""
    pedido = urllib.request.Request(f"{sitio}/data/{ruta}", headers={"User-Agent": "compras-transparentes", "Accept-Encoding": "gzip"})
    for intento in range(3):
        try:
            with urllib.request.urlopen(pedido, timeout=30) as r:
                datos = r.read()
            return json.loads(gzip.decompress(datos) if datos[:2] == b"\x1f\x8b" else datos)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if intento == 2:
                raise
        except OSError:
            if intento == 2:
                raise


def resumir(org, nombre, sector, filas, anio, rubros):
    """[organismo, nombre, último año con compras, monto y órdenes del año, rubro en que más gastó o "", sector]"""
    # Fila: [año, región, modo, rubro, n2, organismo, empresa, monto, cantidad]
    del_anio = [f for f in filas if f[0] == anio]
    gasto = Counter()
    for f in del_anio:
        gasto[f[3]] += f[7]
    mayor = max(gasto, key=gasto.get, default=-1)
    rubro = rubros[mayor] if 0 <= mayor < len(rubros) and rubros[mayor] != SIN_CLASIFICAR else ""
    return [org, nombre, max(f[0] for f in filas), sum(f[7] for f in del_anio), sum(f[8] for f in del_anio), rubro, sector]


def main(sitio=SITIO):
    catalogo = leer(sitio, "catalogo.json")
    anio = int(catalogo["meses"][-1]["periodo"][:4]) - 1
    organismos = [(i, nombre, sector) for i, (nombre, sector) in enumerate(catalogo["organismos"]) if nombre]
    with ThreadPoolExecutor(16) as hilos:
        series = list(hilos.map(lambda o: leer(sitio, f"anual/org/{o[0]}.json"), organismos))
    fichas = [resumir(i, nombre, sector, filas, anio, catalogo["rubros"]) for (i, nombre, sector), filas in zip(organismos, series) if filas]
    # Control: la suma de las fichas es el total publicado de ese año.
    total = sum(m["monto"] for m in catalogo["meses"] if m["periodo"].startswith(f"{anio}-"))
    suma = sum(f[3] for f in fichas)
    if abs(suma - total) > total * 0.001:
        raise SystemExit(f"Las fichas suman {suma} en {anio} y el total publicado es {total}")
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    lineas = ",\n".join(json.dumps(f, ensure_ascii=False, separators=(",", ":")) for f in fichas)
    SALIDA.write_text(f'{{"anio":{anio},"fichas":[\n{lineas}\n]}}\n', encoding="utf-8", newline="\n")
    print(f"{len(fichas)} fichas de {len(organismos)} organismos; {anio}: {suma} de {total}")


if __name__ == "__main__":
    main(*sys.argv[1:2])
