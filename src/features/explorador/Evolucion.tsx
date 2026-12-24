import { useMemo, useState } from "react";
import { nombrePeriodo, pesos, porMes, rutaSerie, useDatos, type FilaSerie, type Filtros, type Indice, type Mes, type Suma } from "./datos";
import s from "./explorador.module.css";

type Props = { indice: Indice; filtros: Filtros; elegido: Mes; alElegir: (m: Mes) => void };

/** Escribe todos los valores en la misma unidad, para poder compararlos de un vistazo. */
function unidad(max: number): [divisor: number, nombre: string] {
  if (max >= 1e12) return [1e12, "billones de pesos"];
  if (max >= 1e9) return [1e9, "miles de millones de pesos"];
  return [1e6, "millones de pesos"];
}

/** Si no caben todos los meses, parte mostrando los últimos. */
const irAlFinal = (e: HTMLElement | null) => {
  if (e) e.scrollLeft = e.scrollWidth;
};

export function Evolucion({ indice, filtros, elegido, alElegir }: Props) {
  const { dato, error } = useDatos<FilaSerie[]>(rutaSerie(filtros, indice.grupos));
  const actual = useMemo(() => (dato ? porMes(dato, filtros, indice.meses.length) : null), [dato, filtros, indice]);
  // Mientras carga otra serie se deja la anterior, para que las columnas pasen de un valor a otro.
  const [ultima, setUltima] = useState<Suma[] | null>(actual);
  if (actual && actual !== ultima) setUltima(actual);
  const serie = actual ?? ultima;

  const max = Math.max(1, ...(serie ?? []).map((x) => x.monto));
  const [divisor, nombreUnidad] = unidad(max);
  const decimales = divisor === 1e12 ? 2 : max / divisor < 100 ? 1 : 0;
  const variosAnos = indice.meses[0].periodo.slice(0, 4) !== indice.meses[indice.meses.length - 1].periodo.slice(0, 4);
  const parcial = indice.meses[indice.meses.length - 1];

  return (
    <section className={`${s.panel} ${s.evolucion}`} aria-busy={!actual}>
      <h2>Mes a mes</h2>
      {error ? (
        <p className={s.vacio}>No pudimos cargar la evolución. Recarga la página para reintentar.</p>
      ) : (
        <>
          <p className={s.nota}>
            En {nombreUnidad}. Elige un mes para ver su detalle; {nombrePeriodo(parcial.periodo).split(" ")[0]} va hasta el día {parcial.hasta}.
          </p>
          <div className={s.meses} ref={irAlFinal}>
            {indice.meses.map((m, i) => {
              const v = serie?.[i].monto ?? 0;
              return (
                <button
                  key={m.periodo}
                  type="button"
                  className={s.mes}
                  aria-pressed={m === elegido}
                  aria-label={`${nombrePeriodo(m.periodo)}: ${serie ? pesos(v) : "cargando"}`}
                  title={serie ? pesos(v) : undefined}
                  data-parcial={m === parcial || undefined}
                  onClick={() => alElegir(m)}
                >
                  <span className={s.mesValor}>
                    {serie ? (v / divisor).toLocaleString("es-CL", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) : ""}
                  </span>
                  <span className={s.mesRiel}>
                    <span style={{ transform: `scaleY(${v / max})` }} />
                  </span>
                  <span className={s.mesNombre}>
                    {nombrePeriodo(m.periodo).slice(0, 3)}
                    {variosAnos && (i === 0 || m.periodo.endsWith("-01")) && <small>{m.periodo.slice(0, 4)}</small>}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
