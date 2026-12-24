import { DIMENSIONES, type Filtros } from "./datos";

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

export const aplicar = (f: Filtros, periodo: string | null) => window.history.pushState(null, "", enlace(f, periodo));
