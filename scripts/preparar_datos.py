"""Convierte un archivo mensual de órdenes de compra de ChileCompra en los JSON del explorador.

Uso: python scripts/preparar_datos.py <oc.zip> <public/data> <AAAA-MM>
Fuente: https://transparenciachc.blob.core.windows.net/oc-da/AAAA-M.zip

Cada orden se asigna al rubro de su línea de mayor monto, para que los totales sumen.
No se publican nombres de personas naturales ni los textos libres de la orden, que
pueden traer datos personales o de salud: solo el producto de la clasificación oficial.
"""
import csv
import io
import json
import re
import sys
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

# Bajo 50 millones el RUT es de una persona natural; entre 50 y 58 hay sucesiones,
# comunidades y sociedades de hecho, que suelen llevar nombres de personas.
RUT_EMPRESA = range(59_000_000, 100_000_000)
RUT_FORMATO = re.compile(r"(\d{1,2}(?:\.?\d{3}){2})-([\dkK])")
NOMBRE_DE_PERSONAS = re.compile(r"\b(sucesion|suc|comunidad|y otr[oa]s?)\b")
SHARDS = 128
TOP = 3000

REGIONES = [  # de norte a sur: (nombre visible, texto que lo identifica)
    ("Arica y Parinacota", "arica"), ("Tarapacá", "tarapaca"), ("Antofagasta", "antofagasta"),
    ("Atacama", "atacama"), ("Coquimbo", "coquimbo"), ("Valparaíso", "valparaiso"),
    ("Metropolitana", "metropolitana"), ("O'Higgins", "higgins"), ("Maule", "maule"),
    ("Ñuble", "nuble"), ("Biobío", "biobio"), ("La Araucanía", "araucania"),
    ("Los Ríos", "los rios"), ("Los Lagos", "los lagos"), ("Aysén", "aysen"),
    ("Magallanes", "magallanes"), ("Sin región", ""),
]
MODOS = ["Licitación pública", "Trato directo", "Compra Ágil", "Convenio marco", "Otras"]
MENORES = {"de", "del", "la", "las", "los", "el", "y", "e", "en", "para", "por", "a"}
SIGLAS = {"spa", "s.a.", "sa", "ltda", "eirl", "e.i.r.l."}


def plano(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def region(s):
    p = plano(s)
    return next((i for i, (_, clave) in enumerate(REGIONES) if clave and clave in p), len(REGIONES) - 1)


def titulo(s):
    """Pasa a formato legible los nombres que vienen en mayúsculas."""
    s = " ".join(s.split())
    if not s.isupper():
        return s
    partes = []
    for i, p in enumerate(s.split(" ")):
        b = p.lower()
        partes.append(b if i and b in MENORES else p if b in SIGLAS else p.capitalize())
    return re.sub(r"\bS\.? ?a\.?$", "S.A.", " ".join(partes))


def organismo(s):
    s = re.sub(r"^(ilustre|i\.?)\s+municipalidad", "MUNICIPALIDAD", " ".join(s.split()), flags=re.I)
    return titulo(s)


def numero(s):
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return 0.0


def digito_verificador(n):
    suma = sum(int(d) * (2 + i % 6) for i, d in enumerate(reversed(str(n))))
    return "0k987654321"[suma % 11]


def es_empresa(rut, nombre):
    """Ante la duda responde False: el proveedor queda sin nombre."""
    m = RUT_FORMATO.fullmatch(rut.strip())
    if not m:
        return False
    n = int(m[1].replace(".", ""))
    return (
        n in RUT_EMPRESA
        and digito_verificador(n) == m[2].lower()
        and not NOMBRE_DE_PERSONAS.search(plano(nombre))
    )


def modo(f):
    if f["EsCompraAgil"] == "Si":
        return 2
    if f["EsTratoDirecto"] == "Si":
        return 1
    p = plano(f["ProcedenciaOC"])
    return 0 if "licitacion publica" in p else 3 if "convenio marco" in p else 4


class Indice:
    def __init__(self):
        self.pos, self.valores = {}, []

    def __call__(self, clave, valor):
        if clave not in self.pos:
            self.pos[clave] = len(self.valores)
            self.valores.append(valor)
        return self.pos[clave]


def main(origen, destino, periodo):
    sys.stdout.reconfigure(encoding="utf-8")
    orgs, provs, prods, n1, n2, n3 = (Indice() for _ in range(6))
    ordenes, mayor = {}, {}
    z = zipfile.ZipFile(origen)
    with io.TextIOWrapper(z.open(z.namelist()[0]), encoding="latin-1", newline="") as t:
        lector = csv.reader(t, delimiter=";")
        cab = next(lector)
        for fila in lector:
            if len(fila) != len(cab):
                raise SystemExit(f"Fila con {len(fila)} columnas; se esperaban {len(cab)}")
            f = dict(zip(cab, fila))
            cod, linea = f["Codigo"], numero(f["totalLineaNeto"])
            if cod in mayor and linea <= mayor[cod]:
                continue
            mayor[cod] = linea
            vacio = lambda s: "" if s in ("", "NA") else s  # noqa: E731
            a = titulo(vacio(f["RubroN1"])) or "Sin clasificar"
            b = titulo(vacio(f["RubroN2"])) or "Sin clasificar"
            c = titulo(vacio(f["RubroN3"])) or "Sin clasificar"
            prov = provs(f["CodigoProveedor"], titulo(f["NombreProveedor"])) if es_empresa(f["RutSucursal"], f["NombreProveedor"]) else -1
            sector = vacio(f["sector"]) or "Otros"
            ordenes[cod] = [
                cod, int(f["FechaEnvio"][8:10]),
                orgs(plano(organismo(f["OrganismoPublico"])), [organismo(f["OrganismoPublico"]), sector]),
                region(f["RegionUnidadCompra"]), modo(f), n1(a, a), n2((a, b), b), n3((a, b, c), c),
                prods(f["codigoProductoONU"], titulo(f["NombreroductoGenerico"])), prov,
                round(numero(f["MontoTotalOC_PesosChilenos"])),
            ]

    destino = Path(destino)
    for sub in ("rubro", "org", "emp"):
        (destino / sub).mkdir(parents=True, exist_ok=True)

    def guardar(nombre, dato):
        (destino / nombre).write_text(json.dumps(dato, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    def cubo(filas, *cats):
        """Filas [org, región, modo, proveedor, ...categorías, monto, cantidad]."""
        acum = defaultdict(lambda: [0, 0])
        for o in filas:
            k = (o[2], o[3], o[4], o[9], *(o[c] for c in cats))
            acum[k][0] += o[10]
            acum[k][1] += 1
        return [[*k, *v] for k, v in sorted(acum.items())]

    todas = sorted(ordenes.values(), key=lambda o: -o[10])
    guardar("indice.json", {
        "periodo": periodo, "ordenes": len(todas), "monto": sum(o[10] for o in todas),
        "regiones": [r for r, _ in REGIONES], "modos": MODOS,
        "rubros": n1.valores, "organismos": orgs.valores,
    })
    guardar("empresas.json", provs.valores)
    guardar("productos.json", prods.valores)
    guardar("cubo.json", cubo(todas, 5))
    guardar("mayores.json", todas[:TOP])
    por = {"rubro": defaultdict(list), "org": defaultdict(list), "emp": defaultdict(list)}
    for o in todas:
        por["rubro"][o[5]].append(o)
        por["org"][o[2]].append(o)
        if o[9] >= 0:
            por["emp"][o[9] % SHARDS].append(o)
    for r, filas in por["rubro"].items():
        guardar(f"rubro/{r}.json", {
            "n2": {o[6]: n2.valores[o[6]] for o in filas}, "n3": {o[7]: n3.valores[o[7]] for o in filas},
            "filas": cubo(filas, 6, 7),
        })
    for tipo in ("org", "emp"):
        for k, filas in por[tipo].items():
            guardar(f"{tipo}/{k}.json", filas)
    print(f"{len(todas)} órdenes, {len(orgs.valores)} organismos, {len(provs.valores)} empresas, {len(n1.valores)} rubros")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
