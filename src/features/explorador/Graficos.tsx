"use client";

import { useMemo } from "react";
import { Barras } from "./Barras";
import { anioVigente, entero, leerPeriodo, pesos, useDatos, type FilaSerie, type Indice } from "./datos";
import { useAbrir } from "./useAbrir";
import { Formas } from "./Formas";
import { PALABRAS, Termino } from "./Glosario";
import { Mapa } from "./Mapa";
import { Aviso, Cabecera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

const TITULO = "Las compras del Estado en tres gráficos";

/** El Estado completo en pocos gráficos, para leer de corrido. */
export function Graficos() {
  const indice = useDatos<Indice>("catalogo.json");
  const anual = useDatos<FilaSerie[]>("anual/global.json");
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="graficos" />
      <main className={s.cuerpo}>
        {indice.dato && anual.dato ? <Contenido indice={indice.dato} filas={anual.dato} /> : (
          <>
            <div className={s.titular}><h1>{TITULO}</h1><p>Cuánto compra, en qué y cómo elige a quién comprarle.</p></div>
            <Aviso error={indice.error || anual.error} />
          </>
        )}
      </main>
      <Pie indice={indice.dato} />
    </div>
  );
}

function Contenido({ indice, filas }: { indice: Indice; filas: FilaSerie[] }) {
  const abrir = useAbrir();
  const anio = anioVigente(indice.meses);
  const { hasta } = leerPeriodo(indice.meses, String(anio));
  const { monto, ordenes, porDia, rubros } = useMemo(() => {
    const rubro = new Map<number, { monto: number; ordenes: number }>();
    let monto = 0;
    let ordenes = 0;
    for (const f of filas) {
      if (f[0] !== anio) continue;
      monto += f[7];
      ordenes += f[8];
      const r = rubro.get(f[3]) ?? { monto: 0, ordenes: 0 };
      rubro.set(f[3], { monto: r.monto + f[7], ordenes: r.ordenes + f[8] });
    }
    const mes = indice.meses.findLast((m) => m.periodo.startsWith(`${anio}-`))!;
    const dias = (Date.UTC(anio, Number(mes.periodo.slice(5)) - 1, mes.hasta) - Date.UTC(anio, 0, 0)) / 864e5;
    return {
      monto, ordenes, porDia: monto / dias,
      rubros: [...rubro].map(([id, v]) => ({ id, nombre: indice.rubros[id], ...v })).sort((a, b) => b.monto - a.monto),
    };
  }, [filas, anio, indice]);

  return (
    <>
      <div className={s.titular}>
        <h1>{TITULO}</h1>
        <p>
          En {anio}{hasta && `, hasta el ${hasta}`}, el Estado compró <strong>{pesos(monto)}</strong>. Son unos {pesos(porDia)} al
          día, en {entero(ordenes)} <Termino nombre="órdenes de compra" texto={PALABRAS[0][1]} />.
        </p>
      </div>
      <Formas indice={indice} filas={filas} anio={anio} />
      <Mapa indice={indice} filas={filas} anio={anio} />
      <section className={s.bloque}>
        <h2>De cada $1.000, ${Math.round((rubros[0].monto / monto) * 1000)} van a {rubros[0].nombre.toLowerCase()}</h2>
        <p className={s.texto}>Los rubros en que más se gastó en {anio}. Toca uno para ver quién lo compra y quién lo vende.</p>
        <Barras items={rubros.slice(0, 6)} total={monto} alElegir={(id) => abrir("rubro", id)} />
      </section>
    </>
  );
}
