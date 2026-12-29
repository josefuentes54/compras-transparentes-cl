"""Convierte los archivos de un año de ChileCompra en los JSON del explorador.

Uso: python scripts/preparar_datos.py <carpeta> <public/data>

La carpeta tiene oc/AAAA-MM.zip, lic/AAAA-MM.zip (del mismo año) y err/err.csv, bajados de
https://transparenciachc.blob.core.windows.net/{oc-da,lic-da}/AAAA-M.zip y
.../oc-da/hist_OC_erroneas.csv. El script guarda ahí ids.json, que mantiene fijos los
números de cada organismo, empresa y rubro para que los enlaces compartidos no cambien.

Cada año se procesa solo. Lo que cruza años (catalogo.json, anual/ y nombres/) se lee de
<carpeta>/previo, se le reemplaza ese año y se vuelve a escribir.

Cada orden se asigna al rubro de su línea de mayor monto, para que los totales sumen.
No se publican nombres de personas naturales ni los textos libres de la orden, que
pueden traer datos personales o de salud: solo el producto de la clasificación oficial.
"""
import csv
import gzip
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
# Nombres y apellidos que se repiten entre proveedores que son personas: palabras sueltas, sin tildes.
NOMBRES = frozenset(Path(__file__).with_name("nombres_de_personas.txt").read_text(encoding="utf-8").split())
# ChileCompra trae nombres de organismos sin tildes o cortados: aquí va el corregido, por su clave.
# "ocultos" son números de organismos que en verdad son pruebas o personas: suman, pero sin nombre ni ficha.
ORGANISMOS = json.loads(Path(__file__).with_name("nombres_de_organismos.json").read_text(encoding="utf-8"))
UNIONES = {"de", "del", "la", "las", "los", "y", "e"}
TIPO_LEGAL = re.compile(
    r"\b(s\.? ?p\.? ?a|ltda|limitada|s\.? ?a|e\.? ?i\.? ?r\.? ?l)\b\.?|^(sociedad|soc|empresas?|comercial|compania|cia)\b")
# El nombre de fantasía lo escribe cada proveedor: puede ser una ciudad, un correo, un teléfono o una persona.
# Solo se usa si algo dice que es una empresa.
GIRO = re.compile(
    r"\b(chile|servicios|transportes|constructora|construccion(es)?|ingenieria|comercializadora|distribuidora|importadora"
    r"|consultor(a|es|ia)|laboratorios?|clinica|farmacia|tecnologias?|soluciones|inversiones|asesorias|capacitacion|editorial"
    r"|imprenta|ferreteria|automotriz|maquinarias?|alimentos|seguridad|equipos|insumos|telecomunicaciones|comunicaciones)\b")
# Palabras que solo encabezan el nombre de una institución o un negocio.
INSTITUCION = re.compile(
    r"(fundacion|fund|corporacion|corp|universidad|pontificia|instituto|institutos|centro|club|colegio|escuela|asociacion|asoc|agrupacion"
    r"|organizacion|ong|cooperativa|conjunto|hospital|sanatorio|municipalidad|parroquia|obispado|radio|diario|hotel|hotelera|hostal|hosteria"
    r"|restaurante?|restoran|panaderia|carniceria|supermercado|libreria|optica|funeraria|taller|buses|transporte|turismo|producciones"
    r"|productora|automotora|agrocomercial|administradora|inmobiliaria|jardin|hogar|vina|puerto|grupo)\b")
CON_CONTACTO = re.compile(r"@|www|https?:|(\d\W*){6}")
NOMBRE_DE_PERSONAS = re.compile(r"\b(sucesion|suc|comunidad|y\s+otr[oa]s?)\b")
GRUPOS = 256  # archivos en que se reparten las empresas
# Compras más grandes que se listan de cada forma de compra: sin separarlas, las licitaciones
# y tratos directos no dejarían ver ninguna Compra Ágil.
TOP = 1000
# En las vistas del año completo las empresas más chicas se juntan en una sola (id -3) y de cada
# organismo y empresa van solo sus órdenes más grandes: con todo, el archivo pesaría 5 MB.
EMPRESAS_ANIO = 1500
TOP_ORG, TOP_EMP = 40, 10
TOP_POSTULANTES = 30
OTRAS_EMPRESAS = -3

# Topes legales en UTM según cómo se compró. Una orden que supera 10 veces su tope tiene
# un error de digitación evidente (p. ej. decimales de UF) y queda fuera de los totales.
TOPE_UTM = {"L1": 100, "LE": 1000, "agil": 100}
UTM_PESOS = 70_000

# Algunas órdenes dicen estar en UF, UTM u otra moneda, pero sus líneas están en pesos: el archivo
# convierte pesos como si fueran UF. Con montos chicos la conversión sí es correcta; desde esta
# cantidad no hay compra real que calce (100.000 UTM son unos 7.000 millones de pesos de hoy).
UNIDADES_IMPOSIBLES = 100_000

# Órdenes con cantidad, precio o moneda imposibles, revisadas una por una en el archivo oficial. Van en
# una lista porque una regla automática también sacaría compras reales (obras, helicópteros, seguros en UF).
with open(Path(__file__).with_name("ordenes_mal_cargadas.csv"), encoding="utf-8", newline="") as _lista:
    MAL_CARGADAS = {f["codigo"] for f in csv.DictReader(_lista, delimiter=";")}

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
MODOS = ["Licitación pública", "Trato directo", "Compra Ágil", "Convenio marco", "Otras", "Sin información"]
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
    s = " ".join(s.split())
    s = re.sub(r"^(ilustre|i\.?)\s+municipalidad", "MUNICIPALIDAD" if s.isupper() else "Municipalidad", s, flags=re.I)
    return titulo(s)


def corregir_organismos(claves, valores):
    """valores: [nombre, sector] de cada organismo, en el orden de sus claves."""
    ocultos = set(ORGANISMOS["ocultos"])
    return [["" if i in ocultos else ORGANISMOS["nombres"].get(clave, nombre), sector]
            for i, (clave, (nombre, sector)) in enumerate(zip(claves, valores))]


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


def parece_persona(nombre):
    """Al menos la mitad de sus palabras son nombres o apellidos y nada dice que sea una empresa."""
    nombre = plano(nombre)
    palabras = [p for p in re.findall(r"[a-z]+", nombre) if p not in UNIONES]
    return (bool(palabras) and not TIPO_LEGAL.search(nombre) and not INSTITUCION.match(nombre) and not GIRO.match(nombre)
            and sum(p in NOMBRES for p in palabras) * 2 >= len(palabras))


def no_publicable(nombre):
    """La misma regla para los nombres nuevos y para los ya guardados."""
    p = plano(nombre)
    return bool(parece_persona(nombre) or CON_CONTACTO.search(p) or NOMBRE_DE_PERSONAS.search(p))


def nombre_empresa(f):
    """Casi una de cada diez empresas trae como razón social el nombre de pila de una persona:
    ahí se usa el nombre de fantasía y, si tampoco sirve, queda sin nombre."""
    if not no_publicable(f["NombreProveedor"]):
        return titulo(f["NombreProveedor"])
    fantasia = plano(f["Sucursal"])
    con_nombres = any(p in NOMBRES for p in re.findall(r"[a-z]+", fantasia))
    legal = TIPO_LEGAL.search(fantasia)
    if CON_CONTACTO.search(fantasia) or NOMBRE_DE_PERSONAS.search(fantasia) or not (legal or GIRO.search(fantasia) and not con_nombres):
        return ""
    return titulo(f["Sucursal"])


def modo(f):
    if f["EsCompraAgil"] == "Si":
        return 2
    if f["EsTratoDirecto"] == "Si":
        return 1
    if f["ProcedenciaOC"] in ("", "NA"):  # casi todo 2007 y la mitad de 2008
        return 5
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
        # Hasta 2014 algunos encabezados llevan tilde y después no.
        cab = ["".join(c for c in unicodedata.normalize("NFD", h) if unicodedata.category(c) != "Mn") for h in next(lector)]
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


def sin_repetidos(rutas):
    """Cambia por None los archivos con el mismo contenido que uno anterior: las licitaciones
    publicadas como abril de 2014 son otra vez las de marzo."""
    vistos, r = set(), []
    for ruta in rutas:
        with zipfile.ZipFile(ruta) as z:
            huella = tuple((i.CRC, i.file_size) for i in z.infolist())
        if huella in vistos:
            print(f"{ruta}: repite un mes anterior, no se cuenta", flush=True)
        r.append(None if huella in vistos else ruta)
        vistos.add(huella)
    return r


def supera_tope(f, monto):
    m = re.search(r"-(L1|LE)\d\d$", f["CodigoLicitacion"])
    tope = TOPE_UTM["agil"] if f["EsCompraAgil"] == "Si" else TOPE_UTM[m[1]] if m else None
    return tope is not None and monto > 10 * tope * UTM_PESOS


def moneda_equivocada(f):
    return (f["TipoMonedaOC"] in ("CLF", "UTM") and f["monedaItem"] == "CLP"
            and numero(f["MontoTotalOC"]) >= UNIDADES_IMPOSIBLES)


def clave_rut(rut):
    return rut.strip().replace(".", "").lower()


def leer_mes(ruta_oc, ruta_lic, erroneas):
    """Reduce un mes a una tupla por orden y una por licitación, con los nombres aún en texto.
    Entrega también el nombre de cada código de organismo (hasta 2014 las licitaciones usan otros),
    una tupla por postulante de cada licitación, las razones sociales que traen las licitaciones y el
    código de proveedor de cada RUT de empresa."""
    ordenes, mayor, codigos = {}, {}, {}
    fuera = {"chilecompra": {}, "revisadas": {}, "tope": {}, "moneda": {}, "negativo": {}}
    codigo_rut = {}
    for f in leer(ruta_oc):
        cod, linea = f["Codigo"], numero(f["totalLineaNeto"])
        codigos[f["CodigoOrganismoPublico"]] = plano(organismo(f["OrganismoPublico"]))
        if cod in mayor and linea <= mayor[cod]:
            continue
        mayor[cod] = linea
        monto = round(numero(f["MontoTotalOC_PesosChilenos"]))
        motivo = ("chilecompra" if cod in erroneas else "revisadas" if cod in MAL_CARGADAS else "tope" if supera_tope(f, monto)
                  else "moneda" if moneda_equivocada(f) else "negativo" if monto < 0 else None)
        fuera["moneda"].pop(cod, None)  # decide la línea mayor
        if motivo:
            ordenes.pop(cod, None)
            fuera[motivo][cod] = monto
            continue
        rubros = tuple(titulo("" if f[c] == "NA" else f[c]) or "Sin clasificar" for c in ("RubroN1", "RubroN2", "RubroN3"))
        empresa = es_empresa(f["RutSucursal"], f["NombreProveedor"])
        if empresa:
            codigo_rut[clave_rut(f["RutSucursal"])] = f["CodigoProveedor"]
        ordenes[cod] = (
            cod, int(f["FechaEnvio"][8:10]), organismo(f["OrganismoPublico"]),
            "Otros" if f["sector"] in ("", "NA") else f["sector"],
            region(f["RegionUnidadCompra"]), modo(f), rubros,
            f["codigoProductoONU"], titulo(f["NombreroductoGenerico"]),
            f["CodigoProveedor"] if empresa else None, nombre_empresa(f) if empresa else None, monto,
        )

    # Solo cuenta oferentes: los montos adjudicados del archivo traen valores imposibles.
    fichas, rubros, ofertas, razones = {}, defaultdict(dict), defaultdict(dict), {}
    for f in leer(ruta_lic, 0.01, FORMATO_LIC) if ruta_lic else ():
        if plano(f["Tipo de Adquisicion"]).startswith("licitacion publica"):
            cod = f["CodigoExterno"]
            fichas.setdefault(cod, f)
            rubros[cod][f["Codigoitem"]] = (plano(titulo(f["Rubro1"])), plano(titulo(f["Rubro2"])))
            # Quién postuló y si ganó al menos una línea. A las personas naturales no se las distingue.
            # Marzo y abril de 2014 no traen código ni razón social: ahí se identifica por RUT y el año lo une a su código.
            rut = clave_rut(f["RutProveedor"])
            prov, razon = f.get("CodigoProveedor") or rut, f.get("RazonSocialProveedor", "")
            if es_empresa(f["RutProveedor"], razon or f["NombreProveedor"]):
                if prov != rut:
                    codigo_rut[rut] = prov
                if prov not in razones:
                    razones[prov] = "" if no_publicable(razon) else titulo(razon)
                quien = (prov, True)
            else:
                quien = (prov, False)
            ofertas[cod][quien] = ofertas[cod].get(quien, False) or f["Oferta seleccionada"] == "Seleccionada"
    lics = [
        (f["CodigoOrganismo"], plano(organismo(f["NombreOrganismo"])), region(f["RegionUnidad"]),
         *Counter(rubros[cod].values()).most_common(1)[0][0], int(f["NumeroOferentes"]))
        for cod, f in fichas.items() if f["Estado"] == "Adjudicada"
    ]
    postulaciones = [
        (fichas[cod]["CodigoOrganismo"], plano(organismo(fichas[cod]["NombreOrganismo"])), prov if empresa else None, gano)
        for cod, suyas in ofertas.items() if fichas[cod]["Estado"] == "Adjudicada" for (prov, empresa), gano in suyas.items()
    ]
    return list(ordenes.values()), lics, fuera, codigos, postulaciones, razones, codigo_rut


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


def leer_json(ruta):
    """Lee un JSON, comprimido (como está en R2) o no. None si no existe."""
    if not ruta.exists():
        return None
    datos = ruta.read_bytes()
    return json.loads(gzip.decompress(datos) if datos[:2] == b"\x1f\x8b" else datos)


def agrupar(filas, clave):
    r = defaultdict(list)
    for f in filas:
        r[clave(f)].append(f)
    return r


def proyectar(filas, *cats):
    """Vuelve a sumar filas [..., monto, cantidad] dejando solo las columnas dadas; -2: no se distingue."""
    acum = defaultdict(lambda: [0, 0])
    for f in filas:
        a = acum[tuple(-2 if c is None else f[c] for c in cats)]
        a[0] += f[-2]
        a[1] += f[-1]
    return [[*k, *v] for k, v in sorted(acum.items())]


def resumen_del_anio(filas, ordenes, nombres):
    """Lo que muestra /compras sin filtros, para no bajar el cubo completo. Fila: [organismo, región, modo, empresa, rubro, ...]"""
    sumas = {dim: proyectar(filas, i) for i, dim in enumerate(("org", "region", "modo", "emp", "categoria"))}
    empresas = {f[0] for f in sumas["emp"]} | {o[9] for o in ordenes}
    return {**sumas, "nombres": {e: nombres(e) for e in sorted(empresas) if e >= 0}}


def resumen_de_graficos(filas):
    """Lo que muestra /graficos. Fila: [año, región, modo, rubro, ...]. Las regiones, solo de los dos últimos años."""
    ultimo = max(f[0] for f in filas)
    return {"formas": proyectar(filas, 0, 2), "regiones": proyectar((f for f in filas if f[0] >= ultimo - 1), 0, 1, 3)}


def mayores(ordenes, n):
    """Las n órdenes más grandes de cada forma de compra, todas de mayor a menor."""
    vistas, r = Counter(), []
    for o in sorted(ordenes, key=lambda o: (-o[10], o[0])):
        vistas[o[4]] += 1
        if vistas[o[4]] <= n:
            r.append(o)
    return r


def main(carpeta, destino):
    sys.stdout.reconfigure(encoding="utf-8")
    carpeta, destino = Path(carpeta), Path(destino)
    previo = carpeta / "previo"
    ruta_ids = carpeta / "ids.json"
    ids = leer_json(ruta_ids) or {}
    # Las claves compuestas (rubro/subrubro) se guardan como texto separado por "|".
    orgs, provs, prods, n1, n2, n3 = (Indice(ids.get(k, ())) for k in ("org", "emp", "prod", "n1", "n2", "n3"))
    meses = sorted(p.stem for p in (carpeta / "oc").glob("*.zip"))
    faltan = [m for m in meses if not (carpeta / "lic" / f"{m}.zip").exists()]
    if not meses or faltan:
        raise SystemExit(f"Faltan archivos de licitaciones u órdenes: {faltan or 'todos'}")
    anio = meses[0][:4]
    if meses[-1][:4] != anio:
        raise SystemExit("La carpeta debe tener los meses de un solo año")
    erroneas = leer_erroneas(carpeta / "err" / "err.csv")

    def guardar(nombre, dato):
        ruta = destino / nombre
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_text(json.dumps(dato, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    def guardar_rubros(carpeta_rubro, por_rubro, *cats):
        for r in range(len(n1.valores)):
            filas = por_rubro.get(r, [])
            guardar(f"{carpeta_rubro}/{r}.json", {
                "n2": {f[5]: n2.valores[f[5]] for f in filas}, "n3": {f[6]: n3.valores[f[6]] for f in filas}, "filas": filas and proyectar(filas, *cats),
            })

    def guardar_postulantes():
        licitaciones = Counter()
        for (org, *_), cantidad in lics_anio.items():
            licitaciones[org] += cantidad
        filas = sorted([org, -1 if prov is None else provs(prov, razones[prov]), *v] for (org, prov), v in postula.items())

        listados = {}  # las que alguna ficha nombra y enlaza

        def ficha(nombre, suyas, cuantas):
            """`suyas`: [empresa (-1: personas naturales), postuló, ganó]"""
            empresas = [f for f in suyas if f[0] >= 0]
            # Las que más postulan y las que más ganan.
            listadas = sorted({tuple(f) for i in (1, 2) for f in sorted(empresas, key=lambda f: (-f[i], -f[3 - i], f[0]))[:TOP_POSTULANTES]},
                              key=lambda f: (-f[1], -f[2], f[0]))
            nombres = {f[0]: provs.valores[f[0]] for f in listadas}
            listados.update(nombres)
            guardar(f"{anio}/postula/{nombre}.json", {
                "licitaciones": cuantas, "empresas": len(empresas), "postulaciones": sum(f[1] for f in suyas),
                "personas": next((f[1:] for f in suyas if f[0] < 0), [0, 0]),
                "nombres": nombres, "filas": listadas,
            })

        ficha("global", proyectar(filas, 1), sum(licitaciones.values()))
        for org, suyas in agrupar(filas, lambda f: f[0]).items():
            if org >= 0:
                ficha(f"org/{org}", [f[1:] for f in suyas], licitaciones[org])
        for g, suyas in agrupar((f for f in filas if f[1] >= 0), lambda f: f[1] % GRUPOS).items():
            guardar(f"{anio}/postula/emp/{g}.json", sorted([f[1], f[0], *f[2:]] for f in suyas))
        return listados

    fichas, top, top_org, top_emp, lics_anio, nombre_cod = [], [], defaultdict(list), defaultdict(list), Counter(), {}
    codigo_rut = {}  # RUT de empresa: código de proveedor
    razones, postula = {}, defaultdict(lambda: [0, 0])  # (organismo, código de proveedor o None): [postuló, ganó]
    # Suma del año por [organismo, región, modo, empresa, rubro, n2, n3].
    anual = defaultdict(lambda: [0, 0])
    # Series [mes del 0 al 11, región, modo, rubro, n2, organismo, empresa, monto, cantidad]; -2: no se distingue.
    serie = {"global": [], "rubro": defaultdict(list), "org": defaultdict(list), "emp": defaultdict(list)}
    licitaciones = sin_repetidos([carpeta / "lic" / f"{m}.zip" for m in meses])
    with ProcessPoolExecutor(max_workers=3) as grupo:
        tareas = [grupo.submit(leer_mes, carpeta / "oc" / f"{m}.zip", lic, erroneas) for m, lic in zip(meses, licitaciones)]
        for tarea, mes in enumerate(meses):
            crudas, lics, fuera, codigos, postulaciones, nuevas_razones, nuevos_rut = tareas[tarea].result()
            tareas[tarea] = None
            im = int(mes[5:]) - 1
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
            base = cubo(todas, 2, 3, 4, 9, 5, 6, 7)
            for *k, monto, cantidad in base:
                a = anual[tuple(k)]
                a[0] += monto
                a[1] += cantidad
            guardar(f"{mes}/cubo.json", proyectar(base, 0, 1, 2, 3, 4))
            guardar(f"{mes}/mayores.json", mayores(todas, TOP))
            nombre_cod |= codigos
            conteo = Counter(
                (orgs.pos.get(nombre_cod.get(c, o), -1), r, n1.pos.get(a, -1), n2.pos.get(f"{a}|{b}", -1), of)
                for c, o, r, a, b, of in lics
            )
            lics_anio += conteo
            codigo_rut |= nuevos_rut
            razones |= {k: v for k, v in nuevas_razones.items() if v or k not in razones}
            for c, o, prov, gano in postulaciones:
                p = postula[orgs.pos.get(nombre_cod.get(c, o), -1), prov]
                p[0] += 1
                p[1] += gano
            guardar(f"{mes}/licitaciones.json", [[*k, v] for k, v in sorted(conteo.items())])
            por_rubro = agrupar(base, lambda f: f[4])
            guardar_rubros(f"{mes}/rubro", por_rubro, 0, 1, 2, 3, 5, 6)
            for r, filas in por_rubro.items():
                serie["rubro"][r] += [[im, *f] for f in proyectar(filas, 1, 2, 4, 5, None, None)]
            for k, filas in agrupar(base, lambda f: f[0]).items():
                serie["org"][k] += [[im, *f] for f in proyectar(filas, 1, 2, 4, 5, 0, None)]
            for k, filas in agrupar((f for f in base if f[3] >= 0), lambda f: f[3] % GRUPOS).items():
                serie["emp"][k] += [[im, *f] for f in proyectar(filas, 1, 2, 4, 5, 0, 3)]
            serie["global"] += [[im, *f] for f in proyectar(base, 1, 2, 4, None, None, None)]
            por_org = agrupar(todas, lambda o: o[2])
            por_grupo = agrupar((o for o in todas if o[9] >= 0), lambda o: o[9] % GRUPOS)
            for k, filas in por_org.items():
                guardar(f"{mes}/org/{k}.json", filas)
            for k, filas in por_grupo.items():
                guardar(f"{mes}/emp/{k}.json", filas)
            # En los archivos del año el día va junto al mes: 612 es el 12 de junio.
            fechadas = [[o[0], (im + 1) * 100 + o[1], *o[2:]] for o in todas]
            top = mayores(top + mayores(fechadas, TOP), TOP)
            for k, filas in agrupar(fechadas, lambda o: o[2]).items():
                top_org[k] = mayores(top_org[k] + filas, TOP_ORG)
            for k, filas in agrupar((o for o in fechadas if o[9] >= 0), lambda o: o[9]).items():
                top_emp[k] = mayores(top_emp[k] + filas, TOP_EMP)
            print(f"{mes}: {len(todas)} órdenes, ${sum(o[10] for o in todas) / 1e9:,.1f} mil millones, {len(lics)} licitaciones adjudicadas,"
                  f" fuera: " + ", ".join(f"{k} {len(v)} (${sum(v.values()) / 1e9:,.1f} mil MM)" for k, v in fuera.items()), flush=True)

    # Quien quedó identificado por su RUT pasa a su código, si algún mes del año lo trae.
    for org, prov in [k for k in postula if k[1] in codigo_rut]:
        postulo, gano = postula.pop((org, prov))
        p = postula[org, codigo_rut[prov]]
        p[0] += postulo
        p[1] += gano
        razones.setdefault(codigo_rut[prov], "")

    # Una empresa sin nombre utilizable en sus órdenes puede traerlo en las licitaciones.
    for clave, razon in razones.items():
        i = provs.pos.get(clave)
        if razon and i is not None and provs.valores[i] == "":
            provs.valores[i] = razon
    postulantes = guardar_postulantes()

    total = [[*k, *v] for k, v in sorted(anual.items())]
    ventas = Counter()
    for f in total:
        if f[3] >= 0:
            ventas[f[3]] += f[7]
    visibles = {k for k, _ in ventas.most_common(EMPRESAS_ANIO)} | {-1}
    juntas = [f if f[3] in visibles else [*f[:3], OTRAS_EMPRESAS, *f[4:]] for f in total]
    guardar(f"{anio}/cubo.json", proyectar(juntas, 0, 1, 2, 3, 4))
    guardar(f"{anio}/mayores.json", top)
    guardar(f"{anio}/resumen.json", resumen_del_anio(juntas, top, provs.valores.__getitem__))
    guardar(f"{anio}/licitaciones.json", [[*k, v] for k, v in sorted(lics_anio.items())])
    por_rubro = agrupar(total, lambda f: f[4])
    por_org = agrupar(total, lambda f: f[0])
    por_grupo = agrupar((f for f in total if f[3] >= 0), lambda f: f[3] % GRUPOS)
    guardar_rubros(f"{anio}/rubro", por_rubro, 0, 1, 2, 3, 5, 6)
    for k, filas in por_org.items():
        guardar(f"{anio}/org/{k}.json", {"filas": proyectar(filas, 0, 1, 2, 3, 4), "mayores": top_org[k]})
    for k, filas in por_grupo.items():
        suyas = sorted((o for e in {f[3] for f in filas} for o in top_emp[e]), key=lambda o: (-o[10], o[0]))
        guardar(f"{anio}/emp/{k}.json", {"filas": proyectar(filas, 0, 1, 2, 3, 4), "mayores": suyas})
    guardar(f"{anio}/serie/global.json", serie["global"])
    for tipo in ("rubro", "org", "emp"):
        for k, filas in serie[tipo].items():
            guardar(f"{anio}/serie/{tipo}/{k}.json", filas)
    # También las que solo postularon: su página se abre desde las fichas.
    guardar(f"{anio}/empresas.json", {k: provs.valores[k] for k in sorted({*ventas, *postulantes})})
    guardar(f"{anio}/productos.json", {i: v for i, v in enumerate(prods.valores) if v is not None})

    # Series por año, con la misma forma que las del mes pero el año en la primera columna.
    nuevas = {"global": {"global": proyectar(total, 1, 2, 4, None, None, None)}}
    nuevas["rubro"] = {k: proyectar(v, 1, 2, 4, 5, None, None) for k, v in por_rubro.items()}
    nuevas["org"] = {k: proyectar(v, 1, 2, 4, 5, 0, None) for k, v in por_org.items()}
    nuevas["emp"] = {k: proyectar(v, 1, 2, 4, 5, 0, 3) for k, v in por_grupo.items()}
    for tipo, grupos in nuevas.items():
        ruta = "anual" if tipo == "global" else f"anual/{tipo}"
        for k in {str(k) for k in grupos} | {p.stem for p in (previo / ruta).glob("*.json")}:
            otras = [f for f in leer_json(previo / ruta / f"{k}.json") or [] if f[0] != int(anio)]
            propias = grupos.get(k if tipo == "global" else int(k), [])
            guardar(f"{ruta}/{k}.json", sorted(otras + [[int(anio), *f] for f in propias]))

    # En su propia carpeta: los .json sueltos de anual/ son series, y arriba se recorren como tales.
    guardar("anual/resumen/graficos.json", resumen_de_graficos(leer_json(destino / "anual" / "global.json")))

    # Manda el nombre del año más reciente en que aparece cada uno.
    catalogo = leer_json(previo / "catalogo.json") or {"meses": [], "rubros": [], "organismos": [], "versiones": {}}
    anteriores = [m for m in catalogo["meses"] if m["periodo"][:4] != anio]
    reciente = not anteriores or anio >= anteriores[-1]["periodo"][:4]

    def unir(indice, viejos, defecto):
        viejos = viejos + [None] * (len(indice.valores) - len(viejos))
        pares = zip(indice.pos, indice.valores, viejos)
        return [(nuevo or viejo if reciente else viejo or nuevo) or defecto(k) for k, nuevo, viejo in pares]

    for g in range(GRUPOS):
        # Los guardados pasan por la regla de hoy, y uno vacío nunca tapa a uno que sirve.
        viejos = {k: v for k, v in (leer_json(previo / "nombres" / f"{g}.json") or {}).items() if v and not no_publicable(v)}
        propios = {str(k): provs.valores[k] for k in ventas if k % GRUPOS == g}
        unidos = {**propios, **viejos, **({k: v for k, v in propios.items() if v} if reciente else {})}
        # Solo quedan los que tienen ventas en algún año ya con las reglas de hoy: si un proveedor
        # deja de contar como empresa, su nombre se va al reprocesar sus años.
        vigentes = {str(f[6]) for f in leer_json(destino / "anual" / "emp" / f"{g}.json") or []}
        unidos = {k: v for k, v in unidos.items() if k in vigentes}
        guardar(f"nombres/{g}.json", dict(sorted(unidos.items(), key=lambda x: int(x[0]))))
    version = f"{datetime.now(timezone.utc):%Y%m%d%H%M}"
    guardar("catalogo.json", {
        "version": version, "versiones": {**catalogo["versiones"], anio: version},
        "meses": sorted(anteriores + fichas, key=lambda m: m["periodo"]),
        "regiones": [r for r, _ in REGIONES], "modos": MODOS, "grupos": GRUPOS,
        "rubros": unir(n1, catalogo["rubros"], str.capitalize),
        "organismos": corregir_organismos(orgs.pos, unir(orgs, catalogo["organismos"], lambda k: [k.capitalize(), "Otros"])),
    })
    ruta_ids.write_text(json.dumps({
        k: list(v.pos) for k, v in (("org", orgs), ("emp", provs), ("prod", prods), ("n1", n1), ("n2", n2), ("n3", n3))
    }, ensure_ascii=False), encoding="utf-8")
    print(f"{anio}: {len(por_org)} organismos, {len(ventas)} empresas, {len(por_rubro)} rubros. Órdenes más grandes:")
    for o in top[:10]:
        print(f"  {o[0]}: ${o[10] / 1e9:,.1f} mil millones, {orgs.valores[o[2]][0]}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
