# Compras Transparentes

Dashboard open source para explorar las compras públicas del Estado de Chile con la [API de Mercado Público](https://www.chilecompra.cl/api/) (ChileCompra).

Es un prototipo en desarrollo: **Mi Rubro** y **Transparencia** consultan la API real; las demás secciones usan datos de ejemplo para validar el diseño.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss)

---

## Secciones

| Sección | Para quién | Qué muestra | Datos |
|---|---|---|---|
| **Mi Rubro** | Proveedores | Distribución por rubro de una muestra de hasta 50 licitaciones publicadas el día anterior, con el monto estimado promedio | API real |
| **Transparencia** | Periodistas | Licitaciones del día (totales, abiertas y desiertas) y actividad de los últimos 7 días | API real (MiPyme, señales de alerta y concentración: de ejemplo) |
| **Oportunidades** | Proveedores | Licitaciones abiertas filtradas por rubro y región | De ejemplo |
| **Gestión** | Funcionarios | Comparación entre organismos: días de adjudicación, MiPymes, eficiencia | De ejemplo |
| **Ciudadanía** | Ciudadanos | En qué gasta cada municipalidad | De ejemplo |
| **Sectores** | Todos | Vista panorámica por sector del Estado | De ejemplo |

## Cómo funciona

- Las rutas `/api/stats/mirubro` y `/api/stats/transparencia` consultan la API de Mercado Público desde el servidor (Route Handlers de Next.js), así que el ticket no se expone en el navegador.
- Los datos de ejemplo están en `src/lib/data.ts`.
- No hay base de datos: cada consulta va directo a la API.

## Pendiente

- Conectar Oportunidades, Gestión, Ciudadanía y Sectores a la API.
- Guardar un histórico diario para calcular con datos reales la concentración de proveedores y los tratos directos.

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router) |
| Lenguaje | TypeScript 5 |
| Estilos | Tailwind CSS 4 |
| Gráficos | Recharts |
| Datos | API de Mercado Público (ChileCompra) |

## Estructura

```
src/
├── app/
│   ├── api/stats/
│   │   ├── mirubro/route.ts        # Distribución por rubro (API real)
│   │   └── transparencia/route.ts  # Actividad diaria y semanal (API real)
│   ├── layout.tsx
│   └── page.tsx                    # Shell principal con navegación por tabs
│
├── components/
│   ├── common/                     # AnimNum, Stat, Badge, Section, ChartTooltip
│   └── layout/                     # Header, NavBar, Footer
│
├── features/                       # Un directorio por sección del dashboard
│
└── lib/
    ├── mercadopublico.ts           # Cliente de la API de Mercado Público
    ├── data.ts                     # Datos de ejemplo de las secciones sin API
    ├── tokens.ts                   # Design tokens
    └── types.ts                    # Tipos compartidos
```

## Instalación

### Requisitos

- [Node.js](https://nodejs.org/) 20.9 o superior (lo exige Next.js 16)
- Un ticket de la API de Mercado Público ([solicitar aquí](https://api.mercadopublico.cl/modules/IniciarSesion.aspx))

### Pasos

```bash
git clone https://github.com/josefuentes54/compras-transparentes-cl.git
cd compras-transparentes-cl
npm install
```

Crea un archivo `.env.local` en la raíz con tu ticket (está en `.gitignore`):

```bash
MERCADO_PUBLICO_TICKET=tu_ticket
```

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Comandos

```bash
npm run dev          # Servidor de desarrollo
npm run build        # Build de producción
npm run lint         # ESLint
```

## Aviso

Esta plataforma no es un producto oficial de ChileCompra ni del Gobierno de Chile.

## Licencia

MIT
