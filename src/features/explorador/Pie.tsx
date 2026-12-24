import { entero, nombrePeriodo, type Periodo } from "./datos";
import s from "./explorador.module.css";

export function Pie({ periodo: { clave, fuera } }: { periodo: Periodo }) {
  return (
    <footer className={s.pie}>
      <p>
        Fuente: <a href="https://datos-abiertos.chilecompra.cl/descargas">Datos Abiertos, Dirección ChileCompra</a>.
        Los montos incluyen impuestos. En {nombrePeriodo(clave)} dejamos fuera de los totales{" "}
        {entero(fuera.chilecompra + fuera.tope + fuera.moneda)} órdenes con montos erróneos (marcadas por ChileCompra:{" "}
        {entero(fuera.chilecompra)}; sobre 10 veces el tope legal de su tipo de compra: {entero(fuera.tope)}; con pesos
        registrados como UF o UTM: {entero(fuera.moneda)}).
        Son pesos de cada año, sin ajustar por inflación.
      </p>
      <p>Cada orden se cuenta en el rubro de su línea de mayor monto. No mostramos nombres de personas naturales.</p>
      <p>Sitio independiente, sin relación con ChileCompra ni el Estado.</p>
    </footer>
  );
}
