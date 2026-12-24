import { useMemo } from "react";
import { entero, porcentaje, useDatos, type FilaLicitacion } from "./datos";
import { PALABRAS, Termino } from "./Glosario";
import s from "./inicio.module.css";

/** Personas que se dibujan antes de escribir "y más". */
const TOPE = 8;

/** Ordena las licitaciones por oferentes y toma 10 a intervalos iguales: cada una representa a un décimo. */
function diezTipicas(filas: FilaLicitacion[]) {
  const cuenta = new Map<number, number>();
  for (const f of filas) cuenta.set(f[4], (cuenta.get(f[4]) ?? 0) + f[5]);
  const orden = [...cuenta].sort((a, b) => a[0] - b[0]);
  const total = orden.reduce((a, [, c]) => a + c, 0);
  const diez = Array.from({ length: 10 }, (_, k) => {
    let suma = 0;
    return orden.find(([, c]) => (suma += c) >= ((k + 0.5) / 10) * total)?.[0] ?? 0;
  });
  return { diez, total, solas: cuenta.get(1) ?? 0 };
}

export const Persona = () => (
  <svg viewBox="0 0 20 24" aria-hidden><circle cx="10" cy="6" r="5" /><path d="M1 24c0-7 3.5-11 9-11s9 4 9 11z" /></svg>
);

export function Oferentes({ anio, parcial }: { anio: number; parcial: boolean }) {
  const { dato, error } = useDatos<FilaLicitacion[]>(`${anio}/licitaciones.json`);
  const r = useMemo(() => (dato ? diezTipicas(dato) : null), [dato]);
  const unas = r ? r.diez.filter((v) => v === 1).length : 0;
  return (
    <section className={s.bloque}>
      <h2>
        {!r ? "¿Cuántos compiten por una licitación?"
          : `${unas || "Menos de 1"} de cada 10 licitaciones ${unas > 1 ? "tuvieron" : "tuvo"} un solo oferente`}
      </h2>
      {error ? (
        <p className={s.texto}>No pudimos cargar las licitaciones. Recarga la página para reintentar.</p>
      ) : (
        <>
          <p className={s.texto}>
            Si las licitaciones de {anio} fueran solo 10, así se repartirían. Cada figura es un{" "}
            <Termino nombre="oferente" texto={PALABRAS[1][1]} />.
          </p>
          <ol className={s.diez} aria-label="Oferentes en 10 licitaciones representativas">
            {(r?.diez ?? Array<number>(10).fill(0)).map((v, k) => (
              <li key={k} data-sola={v === 1 || undefined} aria-label={r ? `Licitación ${k + 1}: ${v} oferentes` : undefined}>
                <span className={s.personas}>
                  {v > TOPE && <span className={s.yMas}>+</span>}
                  {Array.from({ length: Math.min(v, TOPE) }, (_, j) => <Persona key={j} />)}
                </span>
                <span className={s.cuantos}>{v || ""}</span>
              </li>
            ))}
          </ol>
          <p className={s.fuente}>
            {r && `Un solo oferente: ${porcentaje(r.solas, r.total)} de ${entero(r.total)} licitaciones públicas ${parcial ? "ya adjudicadas" : "adjudicadas"}. `}
            Que llegue una sola oferta no significa que haya algo irregular: a veces hay pocos proveedores.
          </p>
        </>
      )}
    </section>
  );
}
