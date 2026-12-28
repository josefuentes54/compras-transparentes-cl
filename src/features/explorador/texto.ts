/** Sin React: lo usan también las páginas que se arman al compilar. */

export const numero = (v: number, d: number) => v.toLocaleString("es-CL", { maximumFractionDigits: d });

/** Pesos en palabras, con los nombres que se usan en Chile (1 billón = un millón de millones). */
export function pesos(v: number): string {
  if (v >= 1e12) return `$${numero(v / 1e12, 2)} billones`;
  if (v >= 1e9) return `$${numero(v / 1e9, v >= 1e10 ? 0 : 1)} mil millones`;
  if (v >= 1e6) return `$${numero(v / 1e6, v >= 1e7 ? 0 : 1)} millones`;
  return `$${numero(v, 0)}`;
}

/** Los que ChileCompra registró como organismo pero son pruebas o personas. */
export const SIN_ORGANISMO = "Organismo sin identificar";

export const entero = (v: number) => numero(v, 0);

export const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** "69-municipalidad-de-puente-alto": manda el número; el nombre es para quien lee la dirección. */
export const claveFicha = (org: number, nombre: string) =>
  [org, ...sinTildes(nombre).split(/[^a-z0-9]+/).filter(Boolean)].join("-");

/** Sectores de ChileCompra, en el orden y con el nombre con que se muestran. */
const SECTORES: Record<string, string> = {
  Municipalidades: "Municipalidades",
  Salud: "Salud",
  "Gob. Central, Universidades": "Gobierno central y universidades",
  "Obras Públicas": "Obras públicas y vivienda",
  FFAA: "Fuerzas Armadas y de Orden",
  "Legislativo y judicial": "Legislativo y judicial",
};
const OTROS = "Otros organismos";
export const NOMBRES_SECTORES = [...Object.values(SECTORES), OTROS];
export const nombreSector = (sector: string) => SECTORES[sector] ?? OTROS;
export const claveSector = (nombre: string) => sinTildes(nombre).replaceAll(" ", "-");
