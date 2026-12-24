import Link from "next/link";
import { useMemo, useState } from "react";
import { pesos, type Indice, type Mes } from "./datos";
import { enlace } from "./filtros";
import s from "./ritmo.module.css";

const MINUTOS_DIA = 1440;
const DIA = 86_400_000;

type Anio = { anio: number; monto: number; porMinuto: number };

/** Lo comprado cada año y su promedio por minuto. El año en curso se divide solo por los días que ya tienen datos. */
function ritmo(meses: Mes[]): Anio[] {
  const suma = new Map<number, { monto: number; fin: number }>();
  meses.forEach((m, i) => {
    const [anio, mes] = m.periodo.split("-").map(Number);
    const fin = i === meses.length - 1 ? Date.UTC(anio, mes - 1, m.hasta + 1) : Date.UTC(anio, mes, 1);
    suma.set(anio, { monto: (suma.get(anio)?.monto ?? 0) + m.monto, fin });
  });
  return [...suma].map(([anio, { monto, fin }]) => (
    { anio, monto, porMinuto: monto / (((fin - Date.UTC(anio, 0, 1)) / DIA) * MINUTOS_DIA) }
  ));
}

/** Cuánto compra el Estado por minuto: una columna por año, y al elegir una cambia la cifra. */
export function Ritmo({ indice }: { indice: Indice | null }) {
  const anios = useMemo(() => (indice ? ritmo(indice.meses) : []), [indice]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [mirado, setMirado] = useState<number | null>(null);
  // Sin datos se reserva el espacio, para que nada se mueva al llegar.
  if (!anios.length) return <div className={s.ritmo} aria-hidden />;

  const ultimo = anios[anios.length - 1];
  const visto = anios.find((a) => a.anio === (mirado ?? elegido)) ?? ultimo;
  const tope = Math.max(...anios.map((a) => a.porMinuto));
  return (
    <section className={s.ritmo} aria-labelledby="ritmo">
      <h2 id="ritmo" aria-live="polite">
        Cada minuto, el Estado {visto === ultimo ? "compra" : "compró"} <strong>{pesos(visto.porMinuto)}</strong>
      </h2>
      <p>
        Promedio de {visto.anio}. {visto === ultimo ? "Lleva" : "En total,"} {pesos(visto.monto)}.
      </p>
      <div className={s.barras} onPointerLeave={() => setMirado(null)}>
        {anios.map((a) => (
          <button key={a.anio} type="button" aria-pressed={a === visto} aria-label={`${a.anio}: ${pesos(a.porMinuto)} por minuto`}
            onClick={() => setElegido(a.anio)} onPointerEnter={(ev) => ev.pointerType === "mouse" && setMirado(a.anio)}>
            <span style={{ height: `${(a.porMinuto / tope) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className={s.ejes} aria-hidden><span>{anios[0].anio}</span><span>{ultimo.anio}</span></div>
      <Link href={enlace({}, String(visto.anio))}>Ver en qué se fue en {visto.anio}</Link>
      <small>Pesos de cada año, sin ajustar por inflación.</small>
    </section>
  );
}
