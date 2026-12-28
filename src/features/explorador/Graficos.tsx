"use client";

import { useMemo } from "react";
import { Barras } from "./Barras";
import { anioVigente, entero, leerPeriodo, pesos, porcentaje, sumarMeses, useDatos, type ResumenGraficos, type Indice } from "./datos";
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
  const resumen = useDatos<ResumenGraficos>("anual/resumen/graficos.json");
  const error = indice.error || resumen.error;
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="graficos" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>{TITULO}</h1>
          {indice.dato && !error ? <Total indice={indice.dato} /> : <p>Cuánto compra, en qué y cómo elige a quién comprarle.</p>}
        </div>
        {indice.dato && resumen.dato ? <Contenido indice={indice.dato} resumen={resumen.dato} /> : <Aviso error={error} />}
      </main>
      <Pie indice={indice.dato} />
    </div>
  );
}

function Total({ indice }: { indice: Indice }) {
  const anio = anioVigente(indice.meses);
  const periodo = leerPeriodo(indice.meses, String(anio));
  const { monto, ordenes } = sumarMeses(indice, periodo);
  const mes = indice.meses.findLast((m) => m.periodo.startsWith(`${anio}-`))!;
  const dias = (Date.UTC(anio, Number(mes.periodo.slice(5)) - 1, mes.hasta) - Date.UTC(anio, 0, 0)) / 864e5;
  return (
    <p>
      En {anio}{periodo.hasta && `, hasta el ${periodo.hasta}`}, el Estado compró <strong>{pesos(monto)}</strong>. Son unos {pesos(monto / dias)} al
      día, en {entero(ordenes)} <Termino nombre="órdenes de compra" texto={PALABRAS[0][1]} />.
    </p>
  );
}

function Contenido({ indice, resumen }: { indice: Indice; resumen: ResumenGraficos }) {
  const abrir = useAbrir();
  const anio = anioVigente(indice.meses);
  const { monto, rubros } = useMemo(() => {
    const rubro = new Map<number, { monto: number; ordenes: number }>();
    let monto = 0;
    for (const f of resumen.regiones) {
      if (f[0] !== anio) continue;
      monto += f[3];
      const r = rubro.get(f[2]) ?? { monto: 0, ordenes: 0 };
      rubro.set(f[2], { monto: r.monto + f[3], ordenes: r.ordenes + f[4] });
    }
    return { monto, rubros: [...rubro].map(([id, v]) => ({ id, nombre: indice.rubros[id], ...v })).sort((a, b) => b.monto - a.monto) };
  }, [resumen, anio, indice]);

  return (
    <>
      <Formas indice={indice} filas={resumen.formas} anio={anio} />
      <Mapa indice={indice} filas={resumen.regiones} anio={anio} />
      <section className={s.bloque}>
        <h2>El {porcentaje(rubros[0].monto, monto)} de las compras del Estado va a {rubros[0].nombre.toLowerCase()}</h2>
        <p className={s.texto}>Los rubros en que más se gastó en {anio}, con su monto y su parte del total. Toca uno para ver quién lo compra y quién lo vende.</p>
        <Barras items={rubros.slice(0, 6)} total={monto} alElegir={(id) => abrir("rubro", id)} />
      </section>
    </>
  );
}
