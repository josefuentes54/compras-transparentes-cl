import { useId } from "react";
import s from "./inicio.module.css";

/** En el orden de `modos` del catálogo. */
export const FORMAS_EXPLICADAS = [
  "El organismo publica lo que necesita y cualquier proveedor puede ofertar. Es la regla general.",
  "El organismo contrata a un proveedor sin licitar. La ley lo permite en casos específicos, como una urgencia o cuando existe un único proveedor.",
  "Compra de monto bajo: el organismo pide cotizaciones por Mercado Público y elige entre las que llegan.",
  "Un catálogo de productos que ChileCompra ya licitó. Los organismos compran directo desde ahí.",
  "Formas menos usadas, que el archivo oficial registra con otro nombre.",
  "El archivo oficial no dice cómo se compró. Pasa con casi todo 2007 y cerca de la mitad de 2008.",
];

export const PALABRAS: [string, string][] = [
  ["Orden de compra", "El documento con que un organismo le encarga una compra a un proveedor. Es lo que sumamos aquí: indica lo comprometido, no lo ya pagado."],
  ["Oferente", "Una empresa o persona que presentó una oferta en una licitación."],
  ["Adjudicar", "Elegir la oferta ganadora de una licitación."],
  ["Rubro", "El tipo de producto o servicio, según la clasificación que usa Mercado Público."],
];

/** Palabra que se explica al tocarla. */
export function Termino({ nombre, texto }: { nombre: string; texto: string }) {
  const id = useId();
  return (
    <>
      <button type="button" className={s.termino} popoverTarget={id}>{nombre}</button>
      <span popover="auto" id={id} className={s.explicacion}>
        <strong>{nombre}</strong>
        {texto}
      </span>
    </>
  );
}
