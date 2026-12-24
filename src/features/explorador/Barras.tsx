import { useState } from "react";
import type { Item } from "./Mosaico";
import { pesos, porcentaje } from "./datos";
import s from "./explorador.module.css";

type Props = {
  items: Item[];
  total: number;
  elegido?: number;
  alElegir?: (id: number) => void;
  /** Cuántas filas mostrar antes de "Ver más"; sin valor, se muestran todas. */
  inicial?: number;
  compacta?: boolean;
  /** Cómo escribir el valor; por defecto, en pesos. */
  valor?: (v: number) => string;
};

export function Barras({ items, total, elegido, alElegir, inicial, compacta, valor = pesos }: Props) {
  const [extra, setExtra] = useState(0);
  const limite = inicial ? inicial + extra : items.length;
  const visibles = items.slice(0, limite);
  const max = items.reduce((a, i) => Math.max(a, i.monto), 1);
  if (!items.length) return <p className={s.vacio}>No hay compras con estos filtros.</p>;
  return (
    <>
      <ul className={s.barras} data-compacta={compacta || undefined}>
        {visibles.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              className={s.barra}
              disabled={!alElegir || i.id < 0}
              aria-pressed={alElegir ? elegido === i.id : undefined}
              data-apagada={(elegido !== undefined && elegido !== i.id) || undefined}
              onClick={() => alElegir?.(i.id)}
            >
              <span className={s.barraNombre}>{i.nombre}</span>
              <span className={s.barraValor}>
                {valor(i.monto)}
                <small>{elegido === undefined ? porcentaje(i.monto, total) : ""}</small>
              </span>
              <span className={s.riel}>
                <span style={{ transform: `scaleX(${i.monto / max})` }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {limite < items.length && (
        <button type="button" className={s.mas} onClick={() => setExtra((e) => e + 15)}>
          Ver 15 más
        </button>
      )}
    </>
  );
}
