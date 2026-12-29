# Compras Transparentes

**[comprastransparentes.cl](https://comprastransparentes.cl)**

Explorador de las compras públicas del Estado de Chile, hecho con los [datos abiertos de ChileCompra](https://datos-abiertos.chilecompra.cl/descargas). Muestra solo datos oficiales: lo que no se puede calcular con ellos, no aparece.

## Qué se puede ver

- Cuánto compra el Estado cada mes y cada año, en pesos de cada año (sin ajustar por inflación).
- En qué gasta: todos los rubros oficiales, con sus subrubros y categorías.
- Dónde, cómo (licitación, trato directo, Compra Ágil, convenio marco), quién compra y quién vende.
- Cuántos oferentes compiten en las licitaciones públicas.
- Las órdenes de compra, con enlace a Mercado Público.
- La ficha de cada organismo: cuánto compra cada año, en qué gasta, cómo compra y qué parte va a sus mayores proveedores. En las municipalidades, también el gasto por habitante desde 2022.
- La comparación entre dos organismos y la lista de todos, ordenada por sector.
- El mapa de las compras según la región de la oficina que compra.
- «Cómo postular»: una guía para venderle al Estado.

Todo se filtra tocando los datos o con el buscador, y cada vista tiene su propio enlace.

## Cómo se calculan los datos

`scripts/preparar_datos.py` lee los archivos mensuales de órdenes de compra y licitaciones y genera los JSON que usa la página. No hay base de datos ni servidor propio.

- Cada orden cuenta completa en el rubro de su línea de mayor monto. Los montos incluyen impuestos.
- Quedan fuera de los totales las órdenes que ChileCompra marca como erróneas, las que superan 10 veces el tope legal de su tipo de compra, las que registran pesos como si fueran UF o UTM y las de monto negativo. La página informa cuántas son.
- También quedan fuera las de [`scripts/ordenes_mal_cargadas.csv`](scripts/ordenes_mal_cargadas.csv): órdenes de $10 millones o más con una cantidad, un precio o una moneda imposibles (por ejemplo, 46.794 litros de bencina para una camioneta). Se revisaron una por una contra el archivo oficial; las dudosas se siguen sumando. La página las muestra en `/errores-en-los-datos`.
- No se publican nombres de personas naturales ni los textos libres de las órdenes.
- La competencia se mide solo en licitaciones públicas ya adjudicadas.

## Instalación

Requisitos: [Node.js](https://nodejs.org/) 20.9 o superior y Python 3.12 o superior (sin paquetes adicionales).

```bash
git clone https://github.com/josefuentes54/compras-transparentes-cl.git
cd compras-transparentes-cl
npm install
```

`npm run dev` abre la página en [http://localhost:3000](http://localhost:3000) con los datos ya publicados.

### Con tus propios datos

Los datos no vienen en el repositorio. Se preparan por año, desde 2007. Para bajar los meses de 2026 (unos 100 MB cada uno):

```bash
python scripts/actualizar_datos.py descargar datos 2026
```

O descarga solo los que quieras en una carpeta con esta forma:

```
datos/
├── oc/2026-11.zip     # https://transparenciachc.blob.core.windows.net/oc-da/2026-11.zip
├── lic/2026-11.zip    # https://transparenciachc.blob.core.windows.net/lic-da/2026-11.zip
└── err/err.csv        # https://transparenciachc.blob.core.windows.net/oc-da/hist_OC_erroneas.csv
```

En el origen, los meses de un dígito van sin cero (`2026-1.zip`); en tu carpeta, con cero (`2026-01.zip`). Luego:

```bash
python scripts/preparar_datos.py datos public/data
DATOS=local npm run dev
```

En PowerShell, la última línea es `$env:DATOS = "local"; npm run dev`.

La carpeta debe tener meses de un solo año. Para sumar otro, copia `catalogo.json`, `anual/` y `nombres/` de `public/data` a `datos/previo/`, cambia los archivos de `oc/` y `lic/` y vuelve a correrlo.

El script guarda `ids.json` en la carpeta de datos. Consérvalo: mantiene estables los enlaces a organismos y empresas.

## Comandos

```bash
npm run dev          # Servidor de desarrollo
npm run build        # Build de producción
npm run lint         # ESLint
npm test             # Tests de la preparación de datos
```

## Estructura

```
scripts/preparar_datos.py    # De los archivos de ChileCompra a los JSON de la página
scripts/actualizar_datos.py  # Descarga, control y selección de lo que cambió
scripts/actualizar.sh        # Une los pasos y sube cada año a R2 (lo usa GitHub)
scripts/fichas.py            # Nombre y resumen anual de cada organismo, para sus páginas y el mapa del sitio
worker/index.ts              # Entrega /data/* desde Cloudflare R2 y recibe el formulario de contacto
src/app/                     # Direcciones, títulos y mapa del sitio
src/features/explorador/     # Vistas, gráficos, buscador y lectura de datos
```

## Publicación y actualización diaria

La página es estática (`npm run build` la deja en `out/`) y los datos viven aparte, en un bucket de Cloudflare R2. `wrangler.jsonc` une ambas partes en un Worker.

`.github/workflows/actualizar-datos.yml` corre una vez al día con el año actual y el anterior: descarga los archivos de ChileCompra, los procesa, los compara con la última publicación y sube solo lo que cambió. Se detiene, y la página sigue con los datos anteriores, si un mes pierde más de 2% de sus órdenes, si el monto de un mes cerrado varía más de 10% o si aparece una orden nueva de $100 mil millones o más. Tras revisar el aviso, se puede correr a mano marcando «forzar».

Para cargar años anteriores, córrela a mano con «desde» y «hasta»: hay archivos desde 2007. Los hace uno por uno, del más nuevo al más antiguo, y cada año queda completo antes de pasar al siguiente.

Para activarla:

1. Crea el bucket `compras-transparentes` (privado) y sube `datos/ids.json` como `estado/ids.json`.
2. Crea un token de R2 con permiso *Object Read & Write* solo sobre ese bucket.
3. En GitHub, guarda los secretos `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`, y las variables `CLOUDFLARE_ACCOUNT_ID` y `R2_BUCKET`. Sin `R2_BUCKET` la tarea no corre.
4. Corre la tarea a mano una vez, para la primera carga, y luego publica la página con `npx wrangler deploy`.

El formulario de contacto envía con Email Routing: guarda el correo que lo recibe, ya verificado en Cloudflare, con `npx wrangler secret put DESTINO`.

Cada enero, corre `python scripts/fichas.py` y vuelve a publicar: actualiza el resumen de cada organismo con el año recién cerrado y suma los organismos nuevos.

GitHub solo ejecuta tareas programadas desde la rama principal, y en repositorios públicos las desactiva tras 60 días sin actividad.

## Aviso

Esta plataforma no es un producto oficial de ChileCompra ni del Gobierno de Chile.

## Licencia

MIT
