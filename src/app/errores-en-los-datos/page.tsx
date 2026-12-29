import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Errores, type Erronea } from "@/features/explorador/Errores";
import { entero, numero } from "@/features/explorador/texto";
import { meta } from "../meta";
import { FICHAS } from "../organismo/fichas";

const MONEDAS: Record<string, string> = { USD: "dólares", EUR: "euros", CHF: "francos suizos", CLF: "UF", UTM: "UTM" };
const NUMEROS = new Map(FICHAS.map((f) => [f.nombre, f.org]));

/** Qué dice el archivo oficial, en palabras. */
function loQueDice([, , motivo, , cantidad, producto, precio, monedaPrecio, monedaOrden]: string[]): string {
  const valor = numero(Number(precio), 0);
  const n = Number(cantidad);
  if (motivo === "moneda") {
    if (monedaPrecio !== "CLP") return `Un precio en pesos quedó anotado como ${valor} ${MONEDAS[monedaPrecio]}.`;
    return n > 1
      ? `${numero(n, 1)} unidades a $${valor} cada una se sumaron como ${MONEDAS[monedaOrden]}.`
      : `Un precio de $${valor} se sumó como ${MONEDAS[monedaOrden]}.`;
  }
  return n === 1 ? `1 ${producto} por $${valor}.` : `${numero(n, 0)} ${producto} a $${valor} cada ${producto.startsWith("litros") ? "litro" : "unidad"}.`;
}

/** La misma lista que usa scripts/preparar_datos.py para no sumarlas: se lee al compilar. */
const ERRONEAS = readFileSync(join(process.cwd(), "scripts/ordenes_mal_cargadas.csv"), "utf8")
  .trim().split(/\r?\n/).slice(1)
  .map((linea): Erronea => {
    const c = linea.split(";");
    return { codigo: c[0], anio: c[1], organismo: c[3], org: NUMEROS.get(c[3]) ?? null, dice: loQueDice(c), monto: Number(c[9]) };
  });

export const metadata = meta(
  "/errores-en-los-datos",
  "Errores en los datos de compras públicas",
  `Las ${entero(ERRONEAS.length)} órdenes de compra del Estado con cantidades, precios o monedas imposibles que encontramos en los datos oficiales, y que no sumamos.`
);

export default function Page() {
  return <Errores lista={ERRONEAS} />;
}
