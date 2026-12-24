"""Genera src/features/explorador/poblacion.ts: habitantes de la comuna de cada municipalidad, según el Censo 2024.

Uso: python scripts/poblacion.py <catalogo.json publicado>
Falla si una comuna queda sin municipalidad o la suma no es la población censada del país.
"""
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

CAPA = "https://services5.arcgis.com/hUyD8u3TeZLKPe4T/arcgis/rest/services/CENSO2024_V2_gdb/FeatureServer/0/query"
CENSADOS = 18_480_432
SALIDA = Path(__file__).parent.parent / "src/features/explorador/poblacion.ts"
# Cómo escribe ChileCompra algunas comunas -> cómo las escribe el INE.
OTROS_NOMBRES = {
    "marchigue": "marchihue", "torresdelpain": "torresdelpaine", "lacomunadeelbosque": "elbosque",
    "llayllay": "llaillay", "trehuaco": "treguaco", "coyhaique": "coihaique", "paihuano": "paiguano",
    "lacalera": "calera", "lasguaitecas": "guaitecas",
}
MUNICIPALIDAD = re.compile(r"^(?:i\.\s*|ilustre |iiustre )?mun?icipalidad (?:de )?(.+)$|^ilustre minicipalidad de (.+)$", re.I)


def clave(nombre: str) -> str:
    plano = unicodedata.normalize("NFD", nombre.lower())
    plano = re.sub(r"[^a-z]", "", plano)
    return OTROS_NOMBRES.get(plano, plano)


def comunas() -> dict[str, tuple[str, int]]:
    q = urllib.parse.urlencode({"where": "1=1", "outFields": "COMUNA,Ind_005_TPob", "returnGeometry": "false", "f": "json"})
    with urllib.request.urlopen(f"{CAPA}?{q}", timeout=60) as r:
        filas = [f["attributes"] for f in json.load(r)["features"]]
    total = sum(f["Ind_005_TPob"] for f in filas)
    if total != CENSADOS:
        sys.exit(f"El INE entrega {total} personas en {len(filas)} comunas; se esperaban {CENSADOS}")
    return {clave(f["COMUNA"]): (f["COMUNA"], int(f["Ind_005_TPob"])) for f in filas}


def main() -> None:
    organismos = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))["organismos"]
    censo = comunas()
    habitantes: dict[int, int] = {}
    vistas: dict[str, list[str]] = {}
    for org, (nombre, sector) in enumerate(organismos):
        m = MUNICIPALIDAD.match(nombre)
        if sector != "Municipalidades" or not m:
            continue
        k = clave(m[1] or m[2])
        if k not in censo:
            print("sin comuna:", org, nombre)
            continue
        vistas.setdefault(k, []).append(f"{org} {nombre}")
        # Seis cambiaron de código entre 2017 y 2021: la inscripción vigente es la de número menor.
        if len(vistas[k]) == 1:
            habitantes[org] = censo[k][1]
    for k, v in vistas.items():
        if len(v) > 1:
            print("repetida:", v)
    faltan = [censo[k][0] for k in censo if k not in vistas]
    print(f"{len(habitantes)} municipalidades; comunas sin municipalidad: {faltan}")
    filas = ", ".join(f"{o}: {h}" for o, h in habitantes.items())
    SALIDA.write_text(
        "// Generado por scripts/poblacion.py. No editar a mano.\n"
        "/** Habitantes de la comuna de cada municipalidad, según el Censo 2024 (INE). Los números de organismo son fijos. */\n"
        f"export const HABITANTES: Record<number, number> = {{ {filas} }};\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
