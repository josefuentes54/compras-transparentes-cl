# Compras Transparentes

Explorador de las compras públicas del Estado de Chile, hecho con los [datos abiertos de ChileCompra](https://datos-abiertos.chilecompra.cl/descargas). Muestra solo datos oficiales: lo que no se puede calcular con ellos, no aparece.

## Qué se puede ver

- Cuánto compra el Estado cada mes y cómo cambia durante el año.
- En qué gasta: todos los rubros oficiales, con sus subrubros y categorías.
- Dónde, cómo (licitación, trato directo, Compra Ágil, convenio marco), quién compra y quién vende.
- Cuántos oferentes compiten en las licitaciones públicas.
- Las órdenes de compra, con enlace a Mercado Público.

Todo se filtra tocando los datos o con el buscador, y cada vista tiene su propio enlace.

## Cómo se calculan los datos

`scripts/preparar_datos.py` lee los archivos mensuales de órdenes de compra y licitaciones y genera los JSON que usa la página. No hay base de datos ni servidor propio.

- Cada orden cuenta completa en el rubro de su línea de mayor monto. Los montos incluyen impuestos.
- Quedan fuera de los totales las órdenes que ChileCompra marca como erróneas y las que superan 10 veces el tope legal de su tipo de compra. La página informa cuántas son.
- No se publican nombres de personas naturales ni los textos libres de las órdenes.
- La competencia se mide solo en licitaciones públicas ya adjudicadas.

## Instalación

Requisitos: [Node.js](https://nodejs.org/) 20.9 o superior y Python 3.12 o superior (sin paquetes adicionales).

```bash
git clone https://github.com/josefuentes54/compras-transparentes-cl.git
cd compras-transparentes-cl
npm install
```

Los datos no vienen en el repositorio. Descarga los meses que quieras (unos 100 MB cada uno) en una carpeta con esta forma:

```
datos/
├── oc/2026-11.zip     # https://transparenciachc.blob.core.windows.net/oc-da/2026-11.zip
├── lic/2026-11.zip    # https://transparenciachc.blob.core.windows.net/lic-da/2026-11.zip
└── err/err.csv        # https://transparenciachc.blob.core.windows.net/oc-da/hist_OC_erroneas.csv
```

En el origen, los meses de un dígito van sin cero (`2026-1.zip`); en tu carpeta, con cero (`2026-01.zip`). Luego:

```bash
python scripts/preparar_datos.py datos public/data
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

El script guarda `ids.json` en la carpeta de datos. Consérvalo: mantiene estables los enlaces a organismos y empresas.

## Comandos

```bash
npm run dev          # Servidor de desarrollo
npm run build        # Build de producción
npm run lint         # ESLint
```

## Estructura

```
scripts/preparar_datos.py    # De los archivos de ChileCompra a los JSON de la página
src/app/                     # Página y estilos base
src/features/explorador/     # Vistas, gráficos, buscador y lectura de datos
src/lib/mercadopublico.ts    # Cliente de la API de Mercado Público (aún sin uso)
```

## Aviso

Esta plataforma no es un producto oficial de ChileCompra ni del Gobierno de Chile.

## Licencia

MIT
