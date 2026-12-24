"""Descarga un año de ChileCompra y prepara solo lo que cambió para subirlo.

Uso: python scripts/actualizar_datos.py descargar <carpeta> <año>
     python scripts/actualizar_datos.py comparar <carpeta> <salida> <envio> <año> [--forzar]

`descargar` deja la carpeta lista para preparar_datos.py. `comparar` revisa la salida contra la
última publicación de ese año (resumen.json y huellas.json en <carpeta>/estado, y <carpeta>/previo)
y copia a <envio>, comprimidos, los archivos que cambiaron. Si algo no cuadra termina con error
y no hay nada que subir.
"""
import gzip
import hashlib
import json
import shutil
import sys
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from preparar_datos import leer_json

ORIGEN = "https://transparenciachc.blob.core.windows.net"
INTENTOS = 4

# Una publicación se detiene si un mes pierde órdenes, si un mes cerrado cambia mucho de monto
# o si aparece una orden nueva tan grande que conviene mirarla antes.
MINIMO_ORDENES = 0.98
CAMBIO_MONTO = 0.10
ORDEN_GRANDE = 100_000_000_000


def meses_de(anio, hoy):
    return [(anio, m) for m in range(1, 13) if (anio, m) <= (hoy.year, hoy.month)]


def bajar(ruta, destino):
    """Devuelve False si el archivo no existe en el origen."""
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_suffix(".parcial")
    for intento in range(INTENTOS):
        try:
            with urllib.request.urlopen(f"{ORIGEN}/{ruta}", timeout=120) as r, open(parcial, "wb") as f:
                shutil.copyfileobj(r, f, 1 << 20)
                esperado = int(r.headers["Content-Length"])
            if parcial.stat().st_size != esperado:
                raise OSError(f"{ruta}: llegó incompleto")
            if destino.suffix == ".zip" and not zipfile.is_zipfile(parcial):
                raise OSError(f"{ruta}: no es un zip")
            parcial.replace(destino)
            return True
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
            error = e
        except OSError as e:
            error = e
        if intento < INTENTOS - 1:
            time.sleep(10 * 2**intento)
    raise error


def descargar(carpeta, anio, hoy=None):
    carpeta = Path(carpeta)
    hoy = hoy or datetime.now(timezone.utc)
    meses = meses_de(anio, hoy)
    if not meses:
        raise SystemExit(f"{anio} todavía no empieza")

    def mes(am):
        a, m = am
        rutas = [carpeta / t / f"{a}-{m:02}.zip" for t in ("oc", "lic")]
        ok = [bajar(f"{t}-da/{a}-{m}.zip", r) for t, r in zip(("oc", "lic"), rutas)]
        if not all(ok):
            for r in rutas:
                r.unlink(missing_ok=True)
        return all(ok)

    if not bajar("oc-da/hist_OC_erroneas.csv", carpeta / "err" / "err.csv"):
        raise SystemExit("No está la lista de órdenes erróneas")
    with ThreadPoolExecutor(4) as grupo:
        listos = list(grupo.map(mes, meses))
    # Los primeros días del mes su archivo puede no existir todavía; los demás deben estar.
    faltan = [f"{a}-{m:02}" for (a, m), ok in zip(meses, listos) if not ok and (a, m) != (hoy.year, hoy.month)]
    if faltan:
        raise SystemExit(f"Faltan meses en el origen: {', '.join(faltan)}")
    print(f"{anio}: {sum(listos)} meses descargados")


def resumir(salida, anio):
    meses = [m for m in leer_json(salida / "catalogo.json")["meses"] if m["periodo"].startswith(f"{anio}-")]
    grandes = [
        [o[0], o[10]] for m in meses
        for o in leer_json(salida / m["periodo"] / "mayores.json")
        if o[10] >= ORDEN_GRANDE
    ]
    return {"meses": {m["periodo"]: [m["ordenes"], m["monto"]] for m in meses}, "grandes": grandes}


def problemas(antes, ahora):
    r = []
    ultimo = max(antes["meses"])
    for mes, (ordenes, monto) in antes["meses"].items():
        if mes not in ahora["meses"]:
            r.append(f"{mes}: desapareció")
            continue
        o, m = ahora["meses"][mes]
        if o < ordenes * MINIMO_ORDENES:
            r.append(f"{mes}: bajó de {ordenes} a {o} órdenes")
        if mes != ultimo and abs(m - monto) > monto * CAMBIO_MONTO:
            r.append(f"{mes}: el monto pasó de ${monto:,} a ${m:,}")
    vistas = {cod for cod, _ in antes["grandes"]}
    r += [f"orden nueva muy grande: {cod}, ${monto:,}" for cod, monto in ahora["grandes"] if cod not in vistas]
    return r


def comparar(carpeta, salida, envio, anio, forzar=False):
    carpeta, salida, envio = Path(carpeta), Path(salida), Path(envio)

    estado = carpeta / "estado"
    antes, ahora = leer_json(estado / "resumen.json"), resumir(salida, anio)
    if antes and (lista := problemas(antes, ahora)):
        print("Revisar antes de publicar:", *lista, sep="\n- ")
        if not forzar:
            raise SystemExit("No se publica nada. Si está bien, vuelve a correr la tarea marcando «forzar».")

    def enviar(nombre, datos):
        destino = envio / ("catalogo" if nombre == "catalogo.json" else "data") / nombre
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(gzip.compress(datos, 9, mtime=0))

    viejas, huellas, cambios = leer_json(estado / "huellas.json") or {}, {}, 0
    for ruta in sorted(salida.rglob("*.json")):
        nombre, datos = ruta.relative_to(salida).as_posix(), ruta.read_bytes()
        if nombre == "catalogo.json":  # se sube al final, para no anunciar datos que aún no están
            enviar(nombre, datos)
            continue
        if nombre.startswith(("anual/", "nombres/")):  # cruzan años: se comparan con lo ya publicado
            igual = leer_json(carpeta / "previo" / nombre) == json.loads(datos)
        else:
            huellas[nombre] = hashlib.md5(datos).hexdigest()
            igual = viejas.get(nombre) == huellas[nombre]
        if not igual:
            enviar(nombre, datos)
            cambios += 1
    # Un organismo o empresa que se quedó sin órdenes: su archivo se reemplaza por uno vacío.
    for nombre in viejas.keys() - huellas.keys():
        huellas[nombre] = hashlib.md5(b"null").hexdigest()
        if viejas[nombre] != huellas[nombre]:
            enviar(nombre, b"null")
            cambios += 1
    nuevo = envio / "estado"
    nuevo.mkdir(parents=True, exist_ok=True)
    for nombre, dato in (("huellas.json", huellas), ("resumen.json", ahora)):
        (nuevo / nombre).write_text(json.dumps(dato), encoding="utf-8")
    print(f"{anio}: cambiaron {cambios} archivos")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    match sys.argv[1:]:
        case ["descargar", carpeta, anio]:
            descargar(carpeta, int(anio))
        case ["comparar", carpeta, salida, envio, anio, *resto] if resto in ([], ["--forzar"]):
            comparar(carpeta, salida, envio, int(anio), bool(resto))
        case _:
            raise SystemExit(__doc__)
