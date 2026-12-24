"""Convierte los archivos mensuales de ChileCompra en los JSON del explorador.

Uso: python scripts/preparar_datos.py <carpeta> <public/data>

La carpeta tiene oc/AAAA-MM.zip, lic/AAAA-MM.zip y err/err.csv, bajados de
https://transparenciachc.blob.core.windows.net/{oc-da,lic-da}/AAAA-M.zip y
.../oc-da/hist_OC_erroneas.csv. El script guarda ahí ids.json, que mantiene fijos los
números de cada organismo, empresa y rubro para que los enlaces compartidos no cambien.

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
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

# Bajo 50 millones el RUT es de una persona natural; entre 50 y 58 hay sucesiones,
# comunidades y sociedades de hecho, que suelen llevar nombres de personas.
RUT_EMPRESA = range(59_000_000, 100_000_000)
RUT_FORMATO = re.compile(r"(\d{1,2}(?:\.?\d{3}){2})-([\dkK])")
NOMBRE_DE_PERSONAS = re.compile(r"\b(sucesion|suc|comunidad|y otr[oa]s?)\b")
GRUPOS = 256  # archivos en que se reparten las empresas
TOP = 3000

# Topes legales en UTM según cómo se compró. Una orden que supera 10 veces su tope tiene
# un error de digitación evidente (p. ej. decimales de UF) y queda fuera de los totales.
TOPE_UTM = {"L1": 100, "LE": 1000, "agil": 100}
UTM_PESOS = 70_000

# Columnas que delatan una fila de licitaciones corrida.
FORMATO_LIC = {"CodigoExterno": re.compile(r"\d+-\d+-\w+"), "NumeroOferentes": re.compile(r"\d+")}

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
    """Números fijos por clave; el valor visible es el último que se vio."""

    def __init__(self, claves=()):
        self.pos = {k: i for i, k in enumerate(claves)}
        self.valores = [None] * len(self.pos)

    def __call__(self, clave, valor):
        i = self.pos.setdefault(clave, len(self.pos))
        if i == len(self.valores):
            self.valores.append(valor)
        elif self.valores[i] is None:
            self.valores[i] = valor
        return i


def leer(origen, tolerancia=0.0, clave=None):
    """Entrega las filas como dict. Las que no calzan con el encabezado (comillas mal cerradas
    en textos libres) se descartan; si pasan de la tolerancia, el proceso se detiene."""
    z = zipfile.ZipFile(origen)
    total = malas = 0
    with io.TextIOWrapper(z.open(z.namelist()[0]), encoding="latin-1", newline="") as t:
        lector = csv.reader(t, delimiter=";")
        cab = next(lector)
        for fila in lector:
            total += 1
            f = dict(zip(cab, fila))
            if len(fila) != len(cab) or (clave and not all(p.fullmatch(f[c]) for c, p in clave.items())):
                malas += 1
                continue
            yield f
    if malas > total * tolerancia:
        raise ValueError(f"{origen}: {malas} filas dañadas de {total}")
    if malas:
        print(f"{origen}: {malas} filas dañadas de {total}, descartadas", flush=True)


def supera_tope(f, monto):
    m = re.search(r"-(L1|LE)\d\d$", f["CodigoLicitacion"])
    tope = TOPE_UTM["agil"] if f["EsCompraAgil"] == "Si" else TOPE_UTM[m[1]] if m else None
    return tope is not None and monto > 10 * tope * UTM_PESOS


def leer_mes(ruta_oc, ruta_lic, erroneas):
    """Reduce un mes a una tupla por orden y una por licitación, con los nombres aún en texto."""
    ordenes, mayor, fuera = {}, {}, {"chilecompra": {}, "tope": {}}
    for f in leer(ruta_oc):
        cod, linea = f["Codigo"], numero(f["totalLineaNeto"])
        if cod in mayor and linea <= mayor[cod]:
            continue
        mayor[cod] = linea
        monto = round(numero(f["MontoTotalOC_PesosChilenos"]))
        motivo = "chilecompra" if cod in erroneas else "tope" if supera_tope(f, monto) else None
        if motivo:
            fuera[motivo][cod] = monto
            continue
        rubros = tuple(titulo("" if f[c] == "NA" else f[c]) or "Sin clasificar" for c in ("RubroN1", "RubroN2", "RubroN3"))
        empresa = es_empresa(f["RutSucursal"], f["NombreProveedor"])
        ordenes[cod] = (
            cod, int(f["FechaEnvio"][8:10]), organismo(f["OrganismoPublico"]),
            "Otros" if f["sector"] in ("", "NA") else f["sector"],
            region(f["RegionUnidadCompra"]), modo(f), rubros,
            f["codigoProductoONU"], titulo(f["NombreroductoGenerico"]),
            f["CodigoProveedor"] if empresa else None, titulo(f["NombreProveedor"]) if empresa else None, monto,
        )

    # Solo cuenta oferentes: los montos adjudicados del archivo traen valores imposibles.
    fichas, rubros = {}, defaultdict(dict)
    for f in leer(ruta_lic, 0.01, FORMATO_LIC):
        if plano(f["Tipo de Adquisicion"]).startswith("licitacion publica"):
            cod = f["CodigoExterno"]
            fichas.setdefault(cod, f)
            rubros[cod][f["Codigoitem"]] = (plano(titulo(f["Rubro1"])), plano(titulo(f["Rubro2"])))
    lics = [
        (plano(organismo(f["NombreOrganismo"])), region(f["RegionUnidad"]),
         *Counter(rubros[cod].values()).most_common(1)[0][0], int(f["NumeroOferentes"]))
        for cod, f in fichas.items() if f["Estado"] == "Adjudicada"
    ]
    return list(ordenes.values()), lics, fuera


def leer_erroneas(ruta):
    with open(ruta, encoding="latin-1", newline="") as t:
        return {f["numoc"] for f in csv.DictReader(t, delimiter=";")}


def cubo(filas, *cats):
    """Suma monto y cantidad por las columnas dadas."""
    acum = defaultdict(lambda: [0, 0])
    for o in filas:
        a = acum[tuple(o[c] for c in cats)]
        a[0] += o[10]
        a[1] += 1
    return [[*k, *v] for k, v in sorted(acum.items())]


def main(carpeta, destino):
    sys.stdout.reconfigure(encoding="utf-8")
    carpeta, destino = Path(carpeta), Path(destino)
    ruta_ids = carpeta / "ids.json"
    previos = json.loads(ruta_ids.read_text(encoding="utf-8")) if ruta_ids.exists() else {}
    # Las claves compuestas (rubro/subrubro) se guardan como texto separado por "|".
    orgs, provs, prods, n1, n2, n3 = (Indice(previos.get(k, ())) for k in ("org", "emp", "prod", "n1", "n2", "n3"))
    meses = sorted(p.stem for p in (carpeta / "oc").glob("*.zip"))
    faltan = [m for m in meses if not (carpeta / "lic" / f"{m}.zip").exists()]
    if not meses or faltan:
        raise SystemExit(f"Faltan archivos de licitaciones u órdenes: {faltan or 'todos'}")
    erroneas = leer_erroneas(carpeta / "err" / "err.csv")

    def guardar(nombre, dato):
        ruta = destino / nombre
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_text(json.dumps(dato, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    fichas = []
    # Series [mes, región, modo, rubro, n2, organismo, empresa, monto, cantidad]; -2: no se distingue.
    serie = {"global": [], "rubro": defaultdict(list), "org": defaultdict(list), "emp": defaultdict(list)}
    with ProcessPoolExecutor(max_workers=3) as grupo:
        tareas = [grupo.submit(leer_mes, carpeta / "oc" / f"{m}.zip", carpeta / "lic" / f"{m}.zip", erroneas) for m in meses]
        for im, mes in enumerate(meses):
            crudas, lics, fuera = tareas[im].result()
            tareas[im] = None
            todas = []
            for cod, dia, org, sector, reg, mod, (a, b, c), prod, nombre_prod, prov, nombre_prov, monto in crudas:
                pa, pb, pc = plano(a), plano(b), plano(c)
                todas.append([
                    cod, dia, orgs(plano(org), [org, sector]), reg, mod,
                    n1(pa, a), n2(f"{pa}|{pb}", b), n3(f"{pa}|{pb}|{pc}", c), prods(prod, nombre_prod),
                    -1 if prov is None else provs(prov, nombre_prov), monto,
                ])
            todas.sort(key=lambda o: -o[10])
            fichas.append({
                "periodo": mes, "ordenes": len(todas), "monto": sum(o[10] for o in todas),
                "hasta": max(o[1] for o in todas), "fuera": {k: len(v) for k, v in fuera.items()},
            })
            guardar(f"{mes}/cubo.json", cubo(todas, 2, 3, 4, 9, 5))
            guardar(f"{mes}/mayores.json", todas[:TOP])
            guardar(f"{mes}/licitaciones.json", [[*k, v] for k, v in sorted(Counter(
                (orgs.pos.get(o, -1), r, n1.pos.get(a, -1), n2.pos.get(f"{a}|{b}", -1), of) for o, r, a, b, of in lics
            ).items())])
            por = {"rubro": defaultdict(list), "org": defaultdict(list), "emp": defaultdict(list)}
            for o in todas:
                por["rubro"][o[5]].append(o)
                por["org"][o[2]].append(o)
                if o[9] >= 0:
                    por["emp"][o[9] % GRUPOS].append(o)
            for r in range(len(n1.valores)):
                filas = por["rubro"][r]
                guardar(f"{mes}/rubro/{r}.json", {
                    "n2": {o[6]: n2.valores[o[6]] for o in filas}, "n3": {o[7]: n3.valores[o[7]] for o in filas},
                    "filas": cubo(filas, 2, 3, 4, 9, 6, 7),
                })
                serie["rubro"][r] += [[im, a, b, r, c, -2, -2, *v] for a, b, c, *v in cubo(filas, 3, 4, 6)]
            for k, filas in por["org"].items():
                guardar(f"{mes}/org/{k}.json", filas)
                serie["org"][k] += [[im, a, b, c, d, k, -2, *v] for a, b, c, d, *v in cubo(filas, 3, 4, 5, 6)]
            for k in range(GRUPOS):
                guardar(f"{mes}/emp/{k}.json", por["emp"][k])
                serie["emp"][k] += [[im, *v] for v in cubo(por["emp"][k], 3, 4, 5, 6, 2, 9)]
            serie["global"] += [[im, a, b, c, -2, -2, -2, *v] for a, b, c, *v in cubo(todas, 3, 4, 5)]
            print(f"{mes}: {len(todas)} órdenes, ${sum(o[10] for o in todas) / 1e9:,.1f} mil millones, {len(lics)} licitaciones adjudicadas,"
                  f" fuera: " + ", ".join(f"{k} {len(v)} (${sum(v.values()) / 1e9:,.1f} mil MM)" for k, v in fuera.items()), flush=True)

    guardar("serie/global.json", serie["global"])
    for tipo in ("rubro", "org", "emp"):
        for k, filas in serie[tipo].items():
            guardar(f"serie/{tipo}/{k}.json", filas)
    # Un número ya publicado puede quedar sin órdenes en un mes o en todos: su archivo va vacío.
    vacios = (("org", len(orgs.valores), []), ("rubro", len(n1.valores), {"n2": {}, "n3": {}, "filas": []}))
    for tipo, cantidad, vacio in vacios:
        for k in range(cantidad):
            for mes in meses:
                if not (destino / mes / tipo / f"{k}.json").exists():
                    guardar(f"{mes}/{tipo}/{k}.json", vacio)
            if k not in serie[tipo]:
                guardar(f"serie/{tipo}/{k}.json", [])
    # Y sin nombre visto en estos archivos, se usa su clave.
    orgs.valores = [v or [k.capitalize(), "Otros"] for k, v in zip(orgs.pos, orgs.valores)]
    n1.valores = [v or k.capitalize() for k, v in zip(n1.pos, n1.valores)]
    guardar("empresas.json", [v or "" for v in provs.valores])
    guardar("productos.json", [v or "" for v in prods.valores])
    guardar("indice.json", {
        "version": f"{datetime.now(timezone.utc):%Y%m%d%H%M}",
        "meses": fichas, "regiones": [r for r, _ in REGIONES], "modos": MODOS, "grupos": GRUPOS,
        "rubros": n1.valores, "organismos": orgs.valores,
    })
    ruta_ids.write_text(json.dumps({
        k: list(v.pos) for k, v in (("org", orgs), ("emp", provs), ("prod", prods), ("n1", n1), ("n2", n2), ("n3", n3))
    }, ensure_ascii=False), encoding="utf-8")
    print(f"{len(orgs.valores)} organismos, {len(provs.valores)} empresas, {len(n1.valores)} rubros")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
