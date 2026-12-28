import { useState } from "react";
import { irSiSePidio, pesos, porcentaje, type Indice, type ResumenGraficos } from "./datos";
import { FORMAS_EXPLICADAS, Termino } from "./Glosario";
import s from "./inicio.module.css";

const LICITACION = 0;
const TRATO_DIRECTO = 1;
const SIN_INFORMACION = 5;
/** De abajo hacia arriba. Los colores se distinguen también con daltonismo en este orden. */
export const CAPAS = [LICITACION, 2, 3, TRATO_DIRECTO, 4];
export const COLORES: Record<number, string> = {
  0: "var(--azul)", 2: "var(--forma-agil)", 3: "var(--forma-convenio)", 1: "var(--forma-trato)", 4: "var(--forma-otras)",
};
/** Una capa lleva su nombre encima solo si en algún año es así de gruesa. */
const GRUESA = 0.17;
/** El nombre se escribe lejos de los bordes, para que quepa también en un celular. */
const cabe = (x: number) => x >= 22 && x <= 78;

type Anio = { anio: number; total: number; parte: number[] };

/** Peso de cada forma de compra por año, sin los años en que el archivo casi no la informa. */
function porForma(filas: ResumenGraficos["formas"], modos: number): Anio[] {
  const sumas = new Map<number, number[]>();
  for (const f of filas) {
    let a = sumas.get(f[0]);
    if (!a) sumas.set(f[0], (a = Array(modos).fill(0)));
    a[f[1]] += f[2];
  }
  return [...sumas]
    .sort((a, b) => a[0] - b[0])
    .map(([anio, a]) => ({ anio, a, total: a.reduce((x, y) => x + y, 0) }))
    .map(({ anio, a, total }) => ({ anio, total, parte: a.map((v) => v / total) }))
    .filter((a) => a.parte[SIN_INFORMACION] < 0.1);
}

export function Formas({ indice, filas, anio }: { indice: Indice; filas: ResumenGraficos["formas"]; anio: number }) {
  const datos = porForma(filas, indice.modos.length);
  const ultimo = datos.findIndex((d) => d.anio === anio);
  const [elegido, setElegido] = useState(ultimo);
  if (ultimo < 1) return null;

  const n = datos.length - 1;
  const x = (i: number) => (i / n) * 100;
  // Borde superior de cada capa en cada año, de 0 (abajo) a 1.
  const techos = datos.map((d) => {
    let suma = 0;
    return CAPAS.map((c) => (suma += d.parte[c]));
  });
  const piso = (i: number, k: number) => (k ? techos[i][k - 1] : 0);
  const y = (v: number) => 100 - Math.min(v, 1) * 100;

  const actual = datos[ultimo];
  const mayor = datos.slice(0, ultimo).reduce((a, d) => (d.parte[TRATO_DIRECTO] > a.parte[TRATO_DIRECTO] ? d : a));
  const visto = datos[elegido];
  const mover = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setElegido(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n))));
  };

  return (
    <section className={s.bloque} id="formas" ref={irSiSePidio}>
      <h2>El {porcentaje(actual.parte[LICITACION], 1)} de lo que compra el Estado pasa por licitación pública</h2>
      <p className={s.texto}>
        En {anio} son {pesos(actual.parte[LICITACION] * actual.total)} de un total de {pesos(actual.total)}. El trato directo, que no pasa por
        licitación, es el {porcentaje(actual.parte[TRATO_DIRECTO], 1)}: {pesos(actual.parte[TRATO_DIRECTO] * actual.total)}.
        Su punto más alto fue en {mayor.anio}, con {porcentaje(mayor.parte[TRATO_DIRECTO], 1)}.
      </p>
      <div className={s.formas}>
        <div className={s.lectura}>
          <p className={s.anioVisto} aria-live="polite">{visto.anio}</p>
          <ul>
            {[...CAPAS].reverse().map((c) => (
              <li key={c}>
                <span className={s.muestra} style={{ background: COLORES[c] }} />
                <Termino nombre={indice.modos[c]} texto={FORMAS_EXPLICADAS[c]} />
                <strong>{porcentaje(visto.parte[c], 1)}</strong>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className={s.areas} onPointerMove={mover} onPointerDown={mover}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {CAPAS.map((c, k) => (
                <path
                  key={c}
                  fill={COLORES[c]}
                  d={`M${datos.map((_, i) => `${x(i)} ${y(techos[i][k])}`).join("L")}L${datos
                    .map((_, i) => `${x(n - i)} ${y(piso(n - i, k))}`).join("L")}Z`}
                />
              ))}
            </svg>
            <span className={s.guia} style={{ left: `${x(elegido)}%` }} />
            {CAPAS.map((c, k) => {
              const i = datos.reduce((a, d, j) => (cabe(x(j)) && d.parte[c] > datos[a].parte[c] ? j : a), Math.round(n / 2));
              if (datos[i].parte[c] < GRUESA) return null;
              return (
                <span key={c} className={s.nombreCapa} style={{ left: `${x(i)}%`, top: `${y((techos[i][k] + piso(i, k)) / 2)}%` }}>
                  {indice.modos[c]}
                </span>
              );
            })}
          </div>
          <input
            type="range" min={0} max={n} value={elegido} aria-label="Año" aria-valuetext={String(visto.anio)}
            className={s.deslizador} onChange={(e) => setElegido(Number(e.target.value))}
          />
          <div className={s.extremos} aria-hidden><span>{datos[0].anio}</span><span>{datos[n].anio}</span></div>
        </div>
      </div>
      <p className={s.fuente}>
        Porcentaje del monto de cada año. Parte en {datos[0].anio} porque los archivos anteriores casi no dicen cómo se compró.
      </p>
    </section>
  );
}
