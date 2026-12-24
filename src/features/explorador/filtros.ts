import { DIMENSIONES, type Dimension, type Filtros } from "./datos";

export function leerFiltros(params: { get(k: string): string | null }): Filtros {
  const f: Filtros = {};
  for (const d of DIMENSIONES) {
    const v = params.get(d);
    if (v && /^\d+$/.test(v)) f[d] = Number(v);
  }
  if (f.rubro === undefined) delete f.n2;
  return f;
}

/** Dirección de una vista del explorador; sin período ni filtros es la portada. */
export function enlace(f: Filtros, periodo: string | null): string {
  const q = new URLSearchParams();
  if (periodo) q.set(periodo.length === 4 ? "anio" : "mes", periodo);
  for (const d of DIMENSIONES) if (f[d] !== undefined) q.set(d, String(f[d]));
  return q.size ? `/?${q}` : "/";
}

/** Dirección de la ficha de un organismo. */
export const enlaceFicha = (org: number, anio?: number) => `/?ficha=${org}${anio ? `&anio=${anio}` : ""}`;

/** Dirección de una comparación; puede faltar cualquiera de los dos. */
export const enlaceComparar = (a?: number, b?: number, anio?: number) =>
  `/?comparar=${a ?? ""},${b ?? ""}${anio ? `&anio=${anio}` : ""}`;

/** Lo que se abre al elegir en el buscador: un organismo tiene ficha; lo demás se ve en el explorador. */
export function abrir(d: Dimension, id: number) {
  window.history.pushState(null, "", d === "org" ? enlaceFicha(id) : enlace({ [d]: id }, null));
  window.scrollTo(0, 0);
}

export const aplicar = (f: Filtros, periodo: string | null) => window.history.pushState(null, "", enlace(f, periodo));
