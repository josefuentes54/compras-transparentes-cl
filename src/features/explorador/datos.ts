import { useEffect, useState } from "react";
import { numero } from "./texto";

export { entero, pesos, SIN_ORGANISMO, sinTildes } from "./texto";

export type Mes = {
  periodo: string;
  ordenes: number;
  monto: number;
  /** Último día con órdenes. */
  hasta: number;
  /** Órdenes excluidas por errores: marcadas por ChileCompra o sobre 10 veces su tope legal. */
  fuera: { chilecompra: number; tope: number; moneda: number };
};

export type Indice = {
  /** Cambia en cada actualización de los datos. */
  version: string;
  /** Última actualización de cada año. */
  versiones: Record<string, string>;
  meses: Mes[];
  /** Cantidad de archivos en que se reparten las empresas. */
  grupos: number;
  regiones: string[];
  modos: string[];
  rubros: string[];
  organismos: [nombre: string, sector: string][];
};

/** Lo que se está mirando: un mes, o un año completo si `mes` es null. */
export type Periodo = {
  /** "2019" o "2019-06": también es la carpeta de sus datos. */
  clave: string;
  anio: string;
  mes: Mes | null;
  /** Solo el último mes con datos, y su año, están sin terminar. */
  hasta: string | null;
  fuera: Mes["fuera"];
};

/** El día es 612 (12 de junio) en los archivos del año. [código, día, organismo, región, modo, rubro, n2, n3, producto, empresa (-1: no es empresa), monto] */
export type Orden = [string, number, number, number, number, number, number, number, number, number, number];

/** [organismo, región, modo, empresa (-3: las más chicas del año, juntas), rubro, monto, cantidad] */
export type FilaCubo = number[];

export type DetalleRubro = {
  n2: Record<string, string>;
  n3: Record<string, string>;
  /** [organismo, región, modo, empresa, n2, n3, monto, cantidad] */
  filas: number[][];
};

/** Lo que compró un organismo, o vendió un grupo de empresas, en un año. */
export type DetalleAnual = { filas: FilaCubo[]; mayores: Orden[] };

export const DIMENSIONES = ["org", "region", "modo", "emp", "rubro", "n2"] as const;
export type Dimension = (typeof DIMENSIONES)[number];
export type Filtros = Partial<Record<Dimension, number>>;
export const conFiltros = (f: Filtros) => DIMENSIONES.some((d) => f[d] !== undefined);

const INDICE = "catalogo.json";
const cache = new Map<string, Promise<unknown>>();

/** El índice se revalida siempre; el resto lleva su versión en la dirección y se guarda en el navegador. */
async function direccion(ruta: string): Promise<string> {
  if (ruta === INDICE) return `/data/${ruta}`;
  const { version, versiones } = (await pedir<Indice>(INDICE))!;
  // Un año cerrado no cambia: conserva su versión y sigue guardado aunque se actualice el actual.
  return `/data/${ruta}?v=${versiones[ruta.slice(0, 4)] ?? version}`;
}

/** Entrega null si el archivo no existe: un organismo sin compras en el período no tiene archivo. */
function pedir<T>(ruta: string): Promise<T | null> {
  let p = cache.get(ruta);
  if (!p) {
    p = direccion(ruta).then((u) => fetch(u)).then((r) => {
      if (r.status === 404 && ruta !== INDICE) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(ruta));
    cache.set(ruta, p);
  }
  return p as Promise<T | null>;
}

/**
 * Lee un JSON de /data. `dato` es null mientras carga la ruta pedida. `vacio` es lo que
 * se entrega si el archivo no existe; sin él, que falte es un error.
 */
export function useDatos<T>(ruta: string | null, vacio?: T): { dato: T | null; error: boolean } {
  const [estado, setEstado] = useState<{ ruta: string; dato: T | null; error: boolean } | null>(null);
  useEffect(() => {
    if (!ruta) return;
    let vigente = true;
    pedir<T>(ruta).then(
      (dato) => vigente && setEstado({ ruta, dato, error: false }),
      () => vigente && setEstado({ ruta, dato: null, error: true })
    );
    return () => {
      vigente = false;
    };
  }, [ruta]);
  if (!estado || estado.ruta !== ruta) return { dato: null, error: false };
  const dato = estado.dato ?? (estado.error ? null : vacio ?? null);
  return { dato, error: dato === null };
}

/** Igual que `useDatos`, para varios archivos a la vez; los que no existen llegan como null. */
export function useVarios<T>(rutas: string[]): { dato: (T | null)[] | null; error: boolean } {
  const clave = rutas.join("|");
  const [estado, setEstado] = useState<{ clave: string; dato: (T | null)[] | null } | null>(null);
  useEffect(() => {
    let vigente = true;
    Promise.all(clave ? clave.split("|").map((r) => pedir<T>(r)) : []).then(
      (dato) => vigente && setEstado({ clave, dato }),
      () => vigente && setEstado({ clave, dato: null })
    );
    return () => {
      vigente = false;
    };
  }, [clave]);
  if (estado?.clave !== clave) return { dato: null, error: false };
  return { dato: estado.dato, error: !estado.dato };
}

/** Con menos meses que esto, el año en curso todavía no dice mucho: se parte por el anterior. */
const MESES_MINIMOS = 3;

/** El año que se muestra si la dirección no pide otro. */
export function anioVigente(meses: Mes[]): number {
  const [anio, mes] = meses[meses.length - 1].periodo.split("-").map(Number);
  return mes >= MESES_MINIMOS ? anio : anio - 1;
}

export const SIN_NOMBRE = "Empresa cuyo nombre no mostramos";

export type Suma = { monto: number; ordenes: number };
type Grupo = Map<number, Suma>;
export type Resumen = {
  total: Suma;
  org: Grupo;
  region: Grupo;
  modo: Grupo;
  emp: Grupo;
  /** Rubros; con un rubro elegido, sus subrubros (n2); con un n2 elegido, sus categorías (n3). */
  categoria: Grupo;
};

function sumar(g: Grupo, k: number, monto: number, ordenes: number) {
  const s = g.get(k);
  if (s) {
    s.monto += monto;
    s.ordenes += ordenes;
  } else g.set(k, { monto, ordenes });
}

/**
 * Suma las filas por cada dimensión. Cada lista ignora su propio filtro, para que
 * al elegir una región se sigan viendo las demás y se pueda cambiar.
 */
export function resumir(filas: number[][], f: Filtros): Resumen {
  const r: Resumen = {
    total: { monto: 0, ordenes: 0 },
    org: new Map(), region: new Map(), modo: new Map(), emp: new Map(), categoria: new Map(),
  };
  const conDetalle = f.rubro !== undefined;
  const grupos = [r.org, r.region, r.modo, r.emp];
  const filtro = [f.org, f.region, f.modo, f.emp];
  for (const fila of filas) {
    if (conDetalle && f.n2 !== undefined && fila[4] !== f.n2) continue;
    let fallas = 0;
    let cual = -1;
    for (let i = 0; i < 4; i++) {
      if (filtro[i] !== undefined && filtro[i] !== fila[i]) {
        fallas++;
        cual = i;
      }
    }
    if (fallas > 1) continue;
    const ordenes = fila[fila.length - 1];
    const monto = fila[fila.length - 2];
    if (fallas === 1) {
      sumar(grupos[cual], fila[cual], monto, ordenes);
      continue;
    }
    for (let i = 0; i < 4; i++) sumar(grupos[i], fila[i], monto, ordenes);
    sumar(r.categoria, conDetalle && f.n2 !== undefined ? fila[5] : fila[4], monto, ordenes);
    r.total.monto += monto;
    r.total.ordenes += ordenes;
  }
  return r;
}

export function filtrarOrdenes(ordenes: Orden[], f: Filtros): Orden[] {
  return ordenes.filter(
    (o) =>
      (f.org === undefined || o[2] === f.org) &&
      (f.region === undefined || o[3] === f.region) &&
      (f.modo === undefined || o[4] === f.modo) &&
      (f.rubro === undefined || o[5] === f.rubro) &&
      (f.n2 === undefined || o[6] === f.n2) &&
      (f.emp === undefined || o[9] === f.emp)
  );
}

/** [organismo, región, rubro, n2, oferentes, cantidad] */
export type FilaLicitacion = [number, number, number, number, number, number];

/** Quiénes postularon a las licitaciones adjudicadas de un año. Ganar es quedarse con al menos una línea. */
export type Postulantes = {
  licitaciones: number;
  empresas: number;
  postulaciones: number;
  /** Personas naturales, juntas: [postularon, ganaron] */
  personas: [number, number];
  nombres: Record<string, string>;
  /** Las que más postulan y las que más ganan: [empresa, postuló, ganó] */
  filas: [number, number, number][];
};

/** [mes (del 0 al 11) o año, región, modo, rubro, n2, organismo, empresa, monto, cantidad]; -2: el archivo no lo distingue. */
export type FilaSerie = number[];

/** Las sumas de un año ya hechas, sin filtros. Cada una: [número, monto, cantidad]. */
export type ResumenAnual = Record<"org" | "region" | "modo" | "emp" | "categoria", [number, number, number][]> & {
  /** Solo de las empresas que se muestran sin filtrar. */
  nombres: Record<string, string>;
};

export function desdeResumen(r: ResumenAnual): Resumen {
  const grupo = (filas: [number, number, number][]): Grupo => new Map(filas.map(([id, monto, ordenes]) => [id, { monto, ordenes }]));
  const total = { monto: 0, ordenes: 0 };
  for (const [, monto, ordenes] of r.modo) {
    total.monto += monto;
    total.ordenes += ordenes;
  }
  return { total, org: grupo(r.org), region: grupo(r.region), modo: grupo(r.modo), emp: grupo(r.emp), categoria: grupo(r.categoria) };
}

export type ResumenGraficos = {
  /** [año, modo, monto, cantidad] */
  formas: [number, number, number, number][];
  /** [año, región, rubro, monto, cantidad], solo de los dos últimos años. */
  regiones: [number, number, number, number, number][];
};

/** El archivo más chico que distingue todos los filtros puestos; null si no hay, porque basta el índice. Base: "2019/serie" (sus meses) o "anual". */
export function rutaSerie(base: string, f: Filtros, grupos: number): string | null {
  if (!conFiltros(f)) return null;
  if (f.emp !== undefined) return `${base}/emp/${f.emp % grupos}.json`;
  if (f.org !== undefined) return `${base}/org/${f.org}.json`;
  if (f.rubro !== undefined) return `${base}/rubro/${f.rubro}.json`;
  return `${base}/global.json`;
}

/** Suma la serie por su primera columna: el mes o el año. */
export function porTiempo(filas: FilaSerie[], f: Filtros): Map<number, Suma> {
  const r: Grupo = new Map();
  const filtro = [f.region, f.modo, f.rubro, f.n2, f.org, f.emp];
  for (const fila of filas) {
    if (filtro.some((v, i) => v !== undefined && v !== fila[i + 1])) continue;
    sumar(r, fila[0], fila[7], fila[8]);
  }
  return r;
}

/** La serie de todo el Estado: viene en el índice. */
export function serieTotal(meses: Mes[], anio: string | null): Map<number, Suma> {
  const r: Grupo = new Map();
  for (const m of meses) {
    const [a, mes] = m.periodo.split("-");
    if (anio === null) sumar(r, Number(a), m.monto, m.ordenes);
    else if (a === anio) sumar(r, Number(mes) - 1, m.monto, m.ordenes);
  }
  return r;
}

/** Todo lo comprado en un período, sin filtros. */
export function sumarMeses({ meses }: Indice, { clave }: Periodo): Suma {
  const suyos = meses.filter((m) => m.periodo.startsWith(clave));
  return { monto: suyos.reduce((a, m) => a + m.monto, 0), ordenes: suyos.reduce((a, m) => a + m.ordenes, 0) };
}

/** El período de la dirección; si no hay o no existe, el último mes completo (el que tiene otro después). */
export function leerPeriodo(meses: Mes[], pedido: string | null): Periodo {
  const ultimo = meses[meses.length - 1];
  const delAnio = pedido?.length === 4 ? meses.filter((m) => m.periodo.startsWith(`${pedido}-`)) : [];
  const mes = delAnio.length ? null : meses.find((m) => m.periodo === pedido) ?? meses[Math.max(meses.length - 2, 0)];
  const incluidos = mes ? [mes] : delAnio;
  return {
    clave: mes ? mes.periodo : pedido!,
    anio: incluidos[0].periodo.slice(0, 4),
    mes,
    hasta: incluidos.includes(ultimo) ? `${ultimo.hasta} de ${nombreMes(ultimo.periodo)}` : null,
    fuera: {
      chilecompra: incluidos.reduce((a, m) => a + m.fuera.chilecompra, 0),
      tope: incluidos.reduce((a, m) => a + m.fuera.tope, 0),
      // Los meses procesados antes de esta regla no traen el dato.
      moneda: incluidos.reduce((a, m) => a + (m.fuera.moneda ?? 0), 0),
    },
  };
}

const TRAMOS: [nombre: string, hasta: number][] = [
  ["1 oferente", 1], ["2", 2], ["3", 3], ["4 o 5", 5], ["6 a 10", 10], ["11 o más", Infinity],
];

/** Licitaciones adjudicadas por tramo de oferentes, con los filtros que les aplican. */
export function competencia(filas: FilaLicitacion[], f: Filtros): { id: number; nombre: string; monto: number; ordenes: number }[] {
  const tramos = TRAMOS.map(([nombre], id) => ({ id, nombre, monto: 0, ordenes: 0 }));
  for (const [org, region, rubro, n2, oferentes, cantidad] of filas) {
    if (f.org !== undefined && f.org !== org) continue;
    if (f.region !== undefined && f.region !== region) continue;
    if (f.rubro !== undefined && f.rubro !== rubro) continue;
    if (f.n2 !== undefined && f.n2 !== n2) continue;
    const t = tramos[TRAMOS.findIndex(([, hasta]) => oferentes <= hasta)];
    t.monto += cantidad;
    t.ordenes += cantidad;
  }
  return tramos;
}

export function porcentaje(parte: number, total: number): string {
  if (!total) return "0%";
  const p = (parte / total) * 100;
  return p > 0 && p < 0.1 ? "<0,1%" : `${numero(p, p < 10 ? 1 : 0)}%`;
}

/** "2019-06" pasa a "junio de 2019"; "2019" queda igual. */
export function nombrePeriodo(p: string): string {
  if (p.length === 4) return p;
  const [a, m] = p.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

export const nombreMes = (p: string) => nombrePeriodo(p).split(" ")[0];

/** Lleva a la sección que pide la dirección (#vende) cuando ya tiene datos. */
export const irSiSePidio = (e: HTMLElement | null) => {
  if (e && window.location.hash === `#${e.id}`) e.scrollIntoView();
};
