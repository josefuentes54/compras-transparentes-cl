import { DIMENSIONES, type Filtros } from "./datos";
import { claveFicha } from "./texto";

export function leerFiltros(params: { get(k: string): string | null }): Filtros {
  const f: Filtros = {};
  for (const d of DIMENSIONES) {
    const v = params.get(d);
    if (v && /^\d+$/.test(v)) f[d] = Number(v);
  }
  if (f.rubro === undefined) delete f.n2;
  return f;
}

/** Dirección de una vista del explorador. */
export function enlace(f: Filtros, periodo: string | null): string {
  const q = new URLSearchParams();
  if (periodo) q.set(periodo.length === 4 ? "anio" : "mes", periodo);
  for (const d of DIMENSIONES) if (f[d] !== undefined) q.set(d, String(f[d]));
  return q.size ? `/compras?${q}` : "/compras";
}

/** Dirección de la ficha de un organismo. */
export const enlaceFicha = (org: number, nombre: string, anio?: number) =>
  `/organismo/${claveFicha(org, nombre)}${anio ? `?anio=${anio}` : ""}`;

/** Dirección de una comparación; puede faltar cualquiera de los dos. */
export const enlaceComparar = (a?: number, b?: number, anio?: number) =>
  `/comparar?organismos=${a ?? ""},${b ?? ""}${anio ? `&anio=${anio}` : ""}`;

/** Cambia los filtros sin salir del explorador. */
export const aplicar = (f: Filtros, periodo: string | null) => window.history.pushState(null, "", enlace(f, periodo));

/** Una orden en Mercado Público: falta agregarle su código. */
export const URL_ORDEN = "https://www.mercadopublico.cl/PurchaseOrder/Modules/PO/DetailsPurchaseOrder.aspx?codigoOC=";
