import { nombreMes, nombrePeriodo, type Indice, type Periodo, type Suma } from "./datos";
import s from "./explorador.module.css";

/** Orden en que se muestran las formas de compra; las dos últimas, solo si pesan en el período. */
const FORMAS = [0, 2, 3, 1, 4, 5];
const SECUNDARIAS = [4, 5];
const PESO_MINIMO = 0.01;

type Props = {
  indice: Indice;
  periodo: Periodo;
  modo: number | undefined;
  porModo: Map<number, Suma> | undefined;
  alElegirPeriodo: (clave: string) => void;
  alElegirModo: (modo: number | undefined) => void;
};

export function Controles({ indice, periodo, modo, porModo, alElegirPeriodo, alElegirModo }: Props) {
  const anios = [...new Set(indice.meses.map((m) => m.periodo.slice(0, 4)))].reverse();
  const meses = indice.meses.filter((m) => m.periodo.startsWith(`${periodo.anio}-`));
  const total = [...(porModo?.values() ?? [])].reduce((a, v) => a + v.monto, 0);
  return (
    <div className={s.controles}>
      <div className={s.periodo}>
        <select aria-label="Año" value={periodo.anio} onChange={(e) => alElegirPeriodo(e.target.value)}>
          {anios.map((a) => <option key={a}>{a}</option>)}
        </select>
        <select aria-label="Mes" value={periodo.clave} onChange={(e) => alElegirPeriodo(e.target.value)}>
          <option value={periodo.anio}>Todo el año</option>
          {meses.map((m) => <option key={m.periodo} value={m.periodo}>{nombreMes(m.periodo)}</option>)}
        </select>
      </div>
      <div className={s.formas} role="group" aria-label="Forma de compra">
        <button type="button" aria-pressed={modo === undefined} onClick={() => alElegirModo(undefined)}>Todo</button>
        {FORMAS.map((id) => {
          const suma = porModo?.get(id);
          const sinDatos = porModo !== undefined && !suma?.ordenes;
          if (SECUNDARIAS.includes(id) && modo !== id && (suma?.monto ?? 0) <= total * PESO_MINIMO) return null;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={modo === id}
              disabled={sinDatos && modo !== id}
              title={sinDatos ? `Sin compras de este tipo en ${nombrePeriodo(periodo.clave)}` : undefined}
              onClick={() => alElegirModo(id)}
            >
              {indice.modos[id]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
