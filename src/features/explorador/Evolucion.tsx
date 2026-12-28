import { useMemo, useState } from "react";
import {
  nombreMes, nombrePeriodo, pesos, porTiempo, rutaSerie, serieTotal, useDatos,
  type FilaSerie, type Filtros, type Indice, type Periodo,
} from "./datos";
import s from "./explorador.module.css";

type Props = { indice: Indice; filtros: Filtros; periodo: Periodo; alElegir: (clave: string) => void };

const SIN_COMPRAS: FilaSerie[] = [];

/** Escribe todos los valores en la misma unidad, para poder compararlos de un vistazo. */
function unidad(max: number): [divisor: number, nombre: string] {
  if (max >= 1e12) return [1e12, "billones de pesos"];
  if (max >= 1e9) return [1e9, "miles de millones de pesos"];
  return [1e6, "millones de pesos"];
}

/** Si no caben todas las columnas, parte mostrando las últimas. */
const irAlFinal = (e: HTMLElement | null) => {
  if (e) e.scrollLeft = e.scrollWidth;
};

export function Evolucion({ indice, filtros, periodo, alElegir }: Props) {
  const [porAnio, setPorAnio] = useState(false);
  const base = porAnio ? "anual" : `${periodo.anio}/serie`;
  const ruta = rutaSerie(base, filtros, indice.grupos);
  const { dato, error } = useDatos<FilaSerie[]>(ruta, SIN_COMPRAS);
  const actual = useMemo(() => {
    if (!ruta) return { porAnio, serie: serieTotal(indice.meses, porAnio ? null : periodo.anio) };
    return dato ? { porAnio, serie: porTiempo(dato, filtros) } : null;
  }, [ruta, dato, filtros, porAnio, indice, periodo.anio]);
  // Mientras carga otra serie se deja la anterior, para que las columnas pasen de un valor a otro.
  const [ultima, setUltima] = useState(actual);
  if (actual && actual !== ultima) setUltima(actual);
  const vista = actual ?? ultima;
  const serie = vista?.porAnio === porAnio ? vista.serie : null;

  const ultimo = indice.meses[indice.meses.length - 1];
  const claves = porAnio
    ? [...new Set(indice.meses.map((m) => m.periodo.slice(0, 4)))]
    : indice.meses.map((m) => m.periodo).filter((p) => p.startsWith(`${periodo.anio}-`));
  const parcial = claves.find((c) => ultimo.periodo.startsWith(c));
  const max = Math.max(1, ...[...(serie?.values() ?? [])].map((x) => x.monto));
  const [divisor, nombreUnidad] = unidad(max);
  const decimales = divisor === 1e12 ? (porAnio ? 1 : 2) : max / divisor < 100 ? 1 : 0;

  return (
    <section className={`${s.panel} ${s.evolucion}`} aria-busy={!actual}>
      <div className={s.titulo}>
        <h2>{porAnio ? "Año a año" : `${periodo.anio}, mes a mes`}</h2>
        <div className={s.alternar} role="group" aria-label="Forma de ver la evolución">
          <button type="button" aria-pressed={!porAnio} onClick={() => setPorAnio(false)}>Meses</button>
          <button type="button" aria-pressed={porAnio} onClick={() => setPorAnio(true)}>Años</button>
        </div>
      </div>
      {error ? (
        <p className={s.vacio}>No pudimos cargar la evolución. Recarga la página para reintentar.</p>
      ) : (
        <>
          <p className={s.nota}>
            En {nombreUnidad}{porAnio && " de cada año, sin ajustar por inflación"}. Elige un {porAnio ? "año" : "mes"} para ver su detalle
            {parcial && `; ${porAnio ? parcial : nombreMes(parcial)} va hasta el ${ultimo.hasta} de ${nombreMes(ultimo.periodo)}`}.
          </p>
          <div className={s.meses} data-anios={porAnio || undefined} ref={irAlFinal} key={base}>
            {claves.map((clave) => {
              const v = serie?.get(porAnio ? Number(clave) : Number(clave.slice(5)) - 1)?.monto ?? 0;
              return (
                <button
                  key={clave}
                  type="button"
                  className={s.mes}
                  aria-pressed={clave === (porAnio ? periodo.anio : periodo.clave)}
                  aria-label={`${nombrePeriodo(clave)}: ${serie ? pesos(v) : "cargando"}`}
                  title={serie ? pesos(v) : undefined}
                  data-parcial={clave === parcial || undefined}
                  onClick={() => alElegir(clave)}
                >
                  <span className={s.mesValor}>
                    {serie ? (v / divisor).toLocaleString("es-CL", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) : ""}
                  </span>
                  <span className={s.mesRiel}>
                    <span style={{ transform: `scaleY(${v / max})` }} />
                  </span>
                  <span className={s.mesNombre}>{porAnio ? clave : nombreMes(clave).slice(0, 3)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
