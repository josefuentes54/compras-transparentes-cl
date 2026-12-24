import { useEffect, useState } from "react";

export type Mes = {
  periodo: string;
  ordenes: number;
  monto: number;
  /** Último día con órdenes. */
  hasta: number;
  /** Órdenes excluidas por errores: marcadas por ChileCompra o sobre 10 veces su tope legal. */
  fuera: { chilecompra: number; tope: number };
};

export type Indice = {
  /** Cambia en cada actualización de los datos. */
  version: string;
  meses: Mes[];
  /** Cantidad de archivos en que se reparten las empresas. */
  grupos: number;
  regiones: string[];
  modos: string[];
  rubros: string[];
  organismos: [nombre: string, sector: string][];
};

/** [código, día, organismo, región, modo, rubro, n2, n3, producto, empresa (-1: no es empresa), monto] */
export type Orden = [string, number, number, number, number, number, number, number, number, number, number];

/** [organismo, región, modo, empresa, rubro, monto, cantidad] */
export type FilaCubo = number[];

export type DetalleRubro = {
  n2: Record<string, string>;
  n3: Record<string, string>;
  /** [organismo, región, modo, empresa, n2, n3, monto, cantidad] */
  filas: number[][];
};

export const DIMENSIONES = ["org", "region", "modo", "emp", "rubro", "n2"] as const;
export type Dimension = (typeof DIMENSIONES)[number];
export type Filtros = Partial<Record<Dimension, number>>;

const INDICE = "indice.json";
const cache = new Map<string, Promise<unknown>>();

/** El índice se revalida siempre; el resto lleva su versión en la dirección y se guarda en el navegador. */
async function direccion(ruta: string): Promise<string> {
  return ruta === INDICE ? `/data/${ruta}` : `/data/${ruta}?v=${(await pedir<Indice>(INDICE)).version}`;
}

function pedir<T>(ruta: string): Promise<T> {
  let p = cache.get(ruta);
  if (!p) {
    p = direccion(ruta).then((u) => fetch(u)).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(ruta));
    cache.set(ruta, p);
  }
  return p as Promise<T>;
}

/** Lee un JSON de /data. `dato` es null mientras carga la ruta pedida. */
export function useDatos<T>(ruta: string | null): { dato: T | null; error: boolean } {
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
  return estado && estado.ruta === ruta ? estado : { dato: null, error: false };
}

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

/** [mes, región, modo, rubro, n2, organismo, empresa, monto, cantidad]; -2: el archivo no lo distingue. */
export type FilaSerie = number[];

/** El archivo más chico que distingue todos los filtros puestos. */
export function rutaSerie(f: Filtros, grupos: number): string {
  if (f.emp !== undefined) return `serie/emp/${f.emp % grupos}.json`;
  if (f.org !== undefined) return `serie/org/${f.org}.json`;
  if (f.rubro !== undefined) return `serie/rubro/${f.rubro}.json`;
  return "serie/global.json";
}

export function porMes(filas: FilaSerie[], f: Filtros, meses: number): Suma[] {
  const r = Array.from({ length: meses }, () => ({ monto: 0, ordenes: 0 }));
  const filtro = [f.region, f.modo, f.rubro, f.n2, f.org, f.emp];
  for (const fila of filas) {
    if (filtro.some((v, i) => v !== undefined && v !== fila[i + 1])) continue;
    const mes = r[fila[0]];
    if (!mes) continue; // mes agregado después de abrir la página
    mes.monto += fila[7];
    mes.ordenes += fila[8];
  }
  return r;
}

/** Un mes está completo si ya hay datos de uno posterior. */
export function mesPorDefecto(meses: Mes[]): number {
  return Math.max(meses.length - 2, 0);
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

const n = (v: number, d: number) => v.toLocaleString("es-CL", { maximumFractionDigits: d });

/** Pesos en palabras, con los nombres que se usan en Chile (1 billón = un millón de millones). */
export function pesos(v: number): string {
  if (v >= 1e12) return `$${n(v / 1e12, 2)} billones`;
  if (v >= 1e9) return `$${n(v / 1e9, v >= 1e10 ? 0 : 1)} mil millones`;
  if (v >= 1e6) return `$${n(v / 1e6, v >= 1e7 ? 0 : 1)} millones`;
  return `$${n(v, 0)}`;
}

export const entero = (v: number) => n(v, 0);

export function porcentaje(parte: number, total: number): string {
  if (!total) return "0%";
  const p = (parte / total) * 100;
  return p > 0 && p < 0.1 ? "<0,1%" : `${n(p, p < 10 ? 1 : 0)}%`;
}

export const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function nombrePeriodo(p: string): string {
  const [a, m] = p.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}
