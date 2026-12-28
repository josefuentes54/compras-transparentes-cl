"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Buscador } from "./Buscador";
import {
  anioVigente, entero, leerPeriodo, pesos, porcentaje, resumir, useDatos, useVarios,
  type DetalleAnual, type Indice,
} from "./datos";
import { enlaceComparar, enlaceFicha } from "./filtros";
import { mayoresEmpresas } from "./Ficha";
import { FORMAS_EXPLICADAS, Termino } from "./Glosario";
import { comuna, habitantesDe, SALVEDAD } from "./Habitantes";
import { Aviso, Cabecera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";
import c from "./comparador.module.css";

const RUBROS = 7;
const SIN_INFORMACION = 5;
/** Sus números son fijos. */
const EJEMPLOS: [a: number, b: number, nombre: string][] = [
  [69, 151, "Puente Alto y Maipú"], [72, 133, "Santiago y Providencia"], [40, 226, "Universidad de Chile y Usach"],
];

type Lado = number | undefined;

/** La comparación que pide la dirección. */
export function ComparadorPedido() {
  const q = useSearchParams();
  return <Comparador pedido={q.get("organismos") ?? ""} anioPedido={q.get("anio")} />;
}

/** Dos organismos lado a lado. `pedido` viene de la dirección: "72,40", "72" o ",40". */
export function Comparador({ pedido, anioPedido }: { pedido: string; anioPedido: string | null }) {
  const { dato: indice, error } = useDatos<Indice>("catalogo.json");
  const lados = useMemo(() => {
    const [a, b] = pedido.split(",").map((t) => (/^\d+$/.test(t) && indice?.organismos[Number(t)]?.[0] ? Number(t) : undefined));
    return [a, b] as [Lado, Lado];
  }, [pedido, indice]);
  const anios = useMemo(() => [...new Set(indice?.meses.map((m) => Number(m.periodo.slice(0, 4))))], [indice]);
  const anio = anios.find((a) => a === Number(anioPedido)) ?? (indice ? anioVigente(indice.meses) : 0);
  const ir = ([a, b]: [Lado, Lado], y = anio) => window.history.pushState(null, "", enlaceComparar(a, b, y));

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="comparar" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Compara dos organismos</h1>
          <p>Dos municipalidades, dos hospitales o los que quieras: cuánto compran, en qué y cómo.</p>
        </div>
        {!indice ? <Aviso error={error} /> : (
          <>
            <section className={`${s.bloque} ${c.elegir}`} aria-label="Qué comparar">
              {([0, 1] as const).map((i) => (
                <div key={i} className={c.lado} data-lado={i}>
                  {lados[i] === undefined ? (
                    <Buscador indice={indice} empresas={null} solo="org" etiqueta={i ? "Busca el segundo" : "Busca el primero"}
                      alElegir={(_, id) => ir(i ? [lados[0], id] : [id, lados[1]])} />
                  ) : (
                    <>
                      <Link href={enlaceFicha(lados[i], indice.organismos[lados[i]][0], anio)}>{indice.organismos[lados[i]][0]}</Link>
                      <button type="button" className={c.cambiar} onClick={() => ir(i ? [lados[0], undefined] : [undefined, lados[1]])}>
                        Cambiar<span className={e.oculto}> {indice.organismos[lados[i]][0]}</span>
                      </button>
                    </>
                  )}
                </div>
              ))}
              <label className={c.anio}>
                Año
                <select value={anio} onChange={(ev) => ir(lados, Number(ev.target.value))}>
                  {anios.toReversed().map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
            </section>
            {lados[0] !== undefined && lados[1] !== undefined ? (
              <Resultado key={`${lados}${anio}`} indice={indice} a={lados[0]} b={lados[1]} anio={anio} />
            ) : lados[0] === undefined && lados[1] === undefined && (
              <section className={c.ejemplos}>
                <h2>O parte por uno de estos</h2>
                <ul>{EJEMPLOS.map(([a, b, nombre]) => <li key={nombre}><Link href={enlaceComparar(a, b)}>{nombre}</Link></li>)}</ul>
              </section>
            )}
          </>
        )}
      </main>
      <Pie indice={indice} />
    </div>
  );
}

function Resultado({ indice, a, b, anio }: { indice: Indice; a: number; b: number; anio: number }) {
  const { dato, error } = useVarios<DetalleAnual>([`${anio}/org/${a}.json`, `${anio}/org/${b}.json`]);
  const { hasta } = leerPeriodo(indice.meses, String(anio));
  const lados = useMemo(() => dato && [a, b].map((org, i) => {
    const filas = dato[i]?.filas ?? [];
    const r = resumir(filas, {});
    const habitantes = habitantesDe(org, anio);
    return {
      org, nombre: comuna(indice.organismos[org][0]), monto: r.total.monto, ordenes: r.total.ordenes,
      rubros: r.categoria, modos: r.modo, cinco: mayoresEmpresas(filas).parte, habitantes,
      porHabitante: habitantes && r.total.monto / habitantes,
    };
  }), [dato, a, b, anio, indice]);
  if (!lados) return <Aviso error={error} />;

  const vacio = lados.find((l) => !l.monto);
  if (vacio) {
    return (
      <section className={s.bloque}>
        <h2>{vacio.nombre} no registra compras en {anio}</h2>
        <p className={s.texto}>Elige otro año para compararlos.</p>
      </section>
    );
  }
  const parte = (l: (typeof lados)[number], g: "rubros" | "modos", id: number) => (l[g].get(id)?.monto ?? 0) / l.monto;
  const ids = (g: "rubros" | "modos") => [...new Set(lados.flatMap((l) => [...l[g].keys()]))]
    .sort((x, y) => lados.reduce((t, l) => t + parte(l, g, y) - parte(l, g, x), 0));
  const rubros = ids("rubros").slice(0, RUBROS);
  // Una sola escala para todos los rubros: si no, 8% y 37% se verían iguales.
  const mayorRubro = Math.max(...rubros.flatMap((id) => lados.map((l) => parte(l, "rubros", id))));
  const [p, q] = lados.map((l) => l.porHabitante);
  const direccion = `${window.location.origin}${enlaceComparar(a, b, anio)}`;

  return (
    <>
      <section className={s.bloque}>
        <h2>{p && q ? "Cuánto compran por habitante" : "Cuánto compran"}</h2>
        <p className={s.texto}>En {anio}{hasta && `, hasta el ${hasta}`}.</p>
        {p && q ? (
          <>
            <Par lados={lados} valores={[p, q]} texto={(v) => pesos(Math.round(v))} />
            <h3 className={c.sub}>En total</h3>
          </>
        ) : null}
        <Par lados={lados} valores={lados.map((l) => l.monto)} texto={pesos}
          nota={(i) => `${entero(lados[i].ordenes)} órdenes${p && q ? `, ${entero(lados[i].habitantes!)} habitantes` : ""}`} />
        {p && q ? <p className={s.fuente}>Población del <a href="https://censo2024.ine.gob.cl/">Censo 2024</a> del INE. {SALVEDAD}</p> : null}
        <div className={s.acciones}>
          <a className={s.boton} target="_blank" rel="noopener noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(`Mira cómo compran ${lados[0].nombre} y ${lados[1].nombre}: ${direccion}`)}`}>Compartir por WhatsApp</a>
        </div>
      </section>

      <section className={s.bloque}>
        <h2>En qué gasta cada uno</h2>
        <p className={s.texto}>Como parte de su propio total, para poder comparar aunque uno compre mucho más que el otro.</p>
        <Clave lados={lados} />
        <ul className={c.filas}>
          {rubros.map((id) => (
            <li key={id}>
              <h3>{indice.rubros[id]}</h3>
              <Par lados={lados} valores={lados.map((l) => parte(l, "rubros", id))} texto={(v) => porcentaje(v, 1)} tope={mayorRubro} sinNombre />
            </li>
          ))}
        </ul>
      </section>

      <div className={s.dos}>
        <section className={s.bloque}>
          <h2>Cómo compra cada uno</h2>
          <p className={s.texto}>Porcentaje de lo que compró cada uno.</p>
          <Clave lados={lados} />
          <ul className={c.filas}>
            {ids("modos").filter((id) => id !== SIN_INFORMACION || lados.some((l) => parte(l, "modos", id) > 0.001)).map((id) => (
              <li key={id}>
                <h3><Termino nombre={indice.modos[id]} texto={FORMAS_EXPLICADAS[id]} /></h3>
                <Par lados={lados} valores={lados.map((l) => parte(l, "modos", id))} texto={(v) => porcentaje(v, 1)} tope={1} sinNombre />
              </li>
            ))}
          </ul>
        </section>
        <section className={s.bloque}>
          <h2>Cuánto va a pocas empresas</h2>
          <p className={s.texto}>Parte del gasto que se llevan sus 5 mayores empresas proveedoras.</p>
          <Par lados={lados} valores={lados.map((l) => l.cinco)} texto={(v) => porcentaje(v, 1)} tope={1} />
          <p className={s.fuente}>Comprarle mucho a pocas empresas no es, por sí solo, un problema. En la ficha de cada uno están sus nombres.</p>
        </section>
      </div>
    </>
  );
}

const Clave = ({ lados }: { lados: { nombre: string }[] }) => (
  <p className={c.clave} aria-hidden>{lados.map((l, i) => <span key={i} data-lado={i}>{l.nombre}</span>)}</p>
);

/** Dos barras con la misma escala. `tope`: valor de la barra llena; si falta, el mayor de los dos. */
function Par({ lados, valores, texto, nota, tope, sinNombre }: {
  lados: { nombre: string }[]; valores: number[]; texto: (v: number) => string;
  nota?: (i: number) => string; tope?: number; sinNombre?: boolean;
}) {
  const max = tope ?? Math.max(...valores);
  return (
    <dl className={c.par} data-compacto={sinNombre || undefined}>
      {lados.map((l, i) => (
        <div key={i} data-lado={i}>
          <dt className={sinNombre ? e.oculto : undefined}>{l.nombre}{nota && <small>{nota(i)}</small>}</dt>
          <dd><span style={{ width: `${(valores[i] / max) * 100}%` }} /><strong>{texto(valores[i])}</strong></dd>
        </div>
      ))}
    </dl>
  );
}
