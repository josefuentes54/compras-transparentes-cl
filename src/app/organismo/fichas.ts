import { claveFicha, entero, nombreSector, pesos } from "@/features/explorador/texto";
import datos from "./fichas.json";

/** Lo genera scripts/fichas.py. */
type Fila = [org: number, nombre: string, ultimo: number, monto: number, ordenes: number, rubro: string, sector: string];

export const FICHAS = (datos.fichas as Fila[]).map(([org, nombre, ultimo, monto, ordenes, rubro, sector]) => ({
  org,
  nombre,
  sector: nombreSector(sector),
  clave: claveFicha(org, nombre),
  texto: monto > 0
    ? `En ${datos.anio} compró ${pesos(monto)} en ${entero(ordenes)} ${ordenes === 1 ? "orden" : "órdenes"} de compra.${rubro && ` Lo que más compró: ${rubro.charAt(0).toLowerCase()}${rubro.slice(1)}.`}`
    : ultimo > datos.anio ? "Mira qué compra, a quién y cómo." : `No registra compras en Mercado Público después de ${ultimo}.`,
}));
