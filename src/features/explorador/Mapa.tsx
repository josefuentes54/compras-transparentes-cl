import Link from "next/link";
import { useState } from "react";
import { CONTORNOS, MAPA_ALTO, MAPA_ANCHO } from "./contornos";
import { irSiSePidio, pesos, porcentaje, type Indice, type ResumenGraficos } from "./datos";
import { enlace } from "./filtros";
import s from "./inicio.module.css";

const METROPOLITANA = 6;

/** Monto y rubro principal de cada región en un año. */
function porRegion(filas: ResumenGraficos["regiones"], anio: number, regiones: number) {
  const rubros = Array.from({ length: regiones }, () => new Map<number, number>());
  for (const f of filas) if (f[0] === anio) rubros[f[1]].set(f[2], (rubros[f[1]].get(f[2]) ?? 0) + f[3]);
  return rubros.map((m, id) => {
    const orden = [...m].sort((a, b) => b[1] - a[1]);
    return { id, monto: orden.reduce((a, [, v]) => a + v, 0), rubro: orden[0]?.[0] };
  });
}

export function Mapa({ indice, filas, anio }: { indice: Indice; filas: ResumenGraficos["regiones"]; anio: number }) {
  const [elegida, setElegida] = useState(METROPOLITANA);
  const datos = porRegion(filas, anio, indice.regiones.length);
  const total = datos.reduce((a, d) => a + d.monto, 0);
  const regiones = datos.slice(0, CONTORNOS.length);
  const puesto = new Map([...regiones].sort((a, b) => b.monto - a.monto).map((d, i) => [d.id, i]));
  const nivel = (id: number) => 1 + Math.floor((puesto.get(id)! * 4) / regiones.length);
  const r = regiones[elegida];
  const sinRegion = total - regiones.reduce((a, d) => a + d.monto, 0);

  return (
    <section className={s.bloque} id="mapa" ref={irSiSePidio}>
      <h2>El {porcentaje(datos[METROPOLITANA].monto, total)} de las compras del Estado se hace desde la Región Metropolitana</h2>
      <p className={s.texto}>
        Es la región de la oficina que compra, no siempre la que recibe: muchos servicios nacionales compran desde Santiago para todo el país.
      </p>
      <div className={s.mapa}>
        <svg viewBox={`0 0 ${MAPA_ANCHO} ${MAPA_ALTO}`} aria-hidden>
          {CONTORNOS.map((d, id) => (
            <path key={id} d={d} data-nivel={nivel(id)} data-elegida={id === elegida || undefined} onClick={() => setElegida(id)}>
              <title>{indice.regiones[id]}</title>
            </path>
          ))}
          {/* Encima de las demás, para que su borde se vea completo. */}
          <path d={CONTORNOS[elegida]} className={s.borde} />
        </svg>
        <div className={s.ficha} aria-live="polite">
          <h3>{indice.regiones[elegida]}</h3>
          <p className={s.fichaMonto}>{pesos(r.monto)}</p>
          <p>{porcentaje(r.monto, total)} de las compras de {anio}.{r.rubro !== undefined && ` Lo principal: ${indice.rubros[r.rubro].toLowerCase()}.`}</p>
          <Link href={enlace({ region: elegida }, String(anio))} className={s.boton}>Ver sus compras</Link>
        </div>
        <ul className={s.regiones} aria-label="Regiones, de norte a sur">
          {regiones.map((d) => (
            <li key={d.id}>
              <button type="button" aria-pressed={d.id === elegida} onClick={() => setElegida(d.id)}>
                <span className={s.punto} data-nivel={nivel(d.id)} />
                {indice.regiones[d.id]}
                <span className={s.regionMonto}>{porcentaje(d.monto, total)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className={s.fuente}>
        Más oscuro, más compras: cada tono agrupa a cuatro regiones.
        {sinRegion > total * 0.001 && ` ${porcentaje(sinRegion, total)} del monto no indica región.`}
      </p>
    </section>
  );
}
