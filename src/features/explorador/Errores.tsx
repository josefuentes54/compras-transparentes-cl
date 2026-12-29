"use client";

import Link from "next/link";
import { useState } from "react";
import { entero, pesos, sinTildes, useDatos, type Indice } from "./datos";
import { enlaceFicha, URL_ORDEN } from "./filtros";
import { Cabecera, contarFuera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";
import o from "./organismos.module.css";
import r from "./errores.module.css";

export type Erronea = { codigo: string; anio: string; organismo: string; org: number | null; dice: string; monto: number };

const PRIMERAS = 20;
const REPOSITORIO = "https://github.com/josefuentes54/compras-transparentes-cl/blob/main/scripts/ordenes_mal_cargadas.csv";

/** Verificados en el archivo oficial. El porcentaje es de lo que sumaba el organismo ese año con el error incluido. */
const CASOS = [
  {
    titulo: "Una coma perdida", dato: "46.794 litros", codigo: "3265-307-SE09",
    texto: "de bencina para una camioneta municipal de Río Hurtado, en 2009. A los litros se les perdió la coma, y ese año pasó en 17 compras.",
    peso: "Eran el 93% de lo que sumaba la municipalidad ese año: $6,7 mil millones.",
  },
  {
    titulo: "Una cantidad de más", dato: "1.000 unidades", codigo: "1718-1305-SE19",
    texto: "de $21.200.000 por las conexiones eléctricas de las ferias navideñas de San Ramón, en 2019. Al día siguiente se emitió otra orden por una sola unidad.",
    peso: "Era el 93% de lo que sumaba la municipalidad ese año: $25 mil millones.",
  },
  {
    titulo: "Pesos por otra moneda", dato: "955.680 UF", codigo: "564162-1617-SE18",
    texto: "por asesoría legal en patentes para la Universidad de Santiago, en 2018. El número calza con pesos, no con UF.",
    peso: "Era el 41% de lo que sumaba la universidad ese año: $26 mil millones.",
  },
];

export function Errores({ lista }: { lista: Erronea[] }) {
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  const [q, setQ] = useState("");
  const [anio, setAnio] = useState("");
  const [todas, setTodas] = useState(false);
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const visibles = lista.filter((x) => {
    const n = sinTildes(`${x.organismo} ${x.codigo}`);
    return (!anio || x.anio === anio) && palabras.every((p) => n.includes(p));
  });
  const anios = [...new Set(lista.map((x) => x.anio))].sort().reverse();
  const mostradas = todas ? visibles : visibles.slice(0, PRIMERAS);
  const otras = indice && ([
    ["chilecompra", "que ChileCompra marcó como erróneas"],
    ["negativo", "con montos negativos"],
    ["tope", "que superan 10 veces el tope legal de su tipo de compra"],
    ["moneda", "con pesos registrados como si fueran UF o UTM, detectadas por una regla automática"],
  ] as const).map(([k, texto]) => [contarFuera(indice, k), texto] as const);

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="errores" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Errores en los datos</h1>
          <p>
            Los archivos oficiales de compras traen montos imposibles. Revisamos una por una las órdenes sospechosas y
            dejamos <strong>{entero(lista.length)} fuera de las sumas</strong>.
          </p>
        </div>

        <section className={s.bloque}>
          <h2>Cómo se ve un error</h2>
          <ul className={r.casos}>
            {CASOS.map((c) => (
              <li key={c.codigo}>
                <h3>{c.titulo}</h3>
                <p className={r.dato}>{c.dato}</p>
                <p>{c.texto}</p>
                <p className={r.peso}>{c.peso}</p>
                <a href={URL_ORDEN + c.codigo}>Ver la orden {c.codigo}</a>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${s.bloque} ${s.leer}`}>
          <div>
            <h2>Qué significan</h2>
            <ul>
              <li>Vienen así en los <a href="https://datos-abiertos.chilecompra.cl/descargas">datos abiertos de ChileCompra</a>. La mayoría parece error de digitación; no sabemos quién causó cada uno.</li>
              <li>Un monto mal cargado no significa que esa plata se haya gastado, ni es por sí mismo una irregularidad.</li>
              <li>Solo sacamos los errores claros. Si había dudas, la orden se sigue sumando.</li>
              <li>Revisamos las órdenes de $10 millones o más, desde 2007. Entre las más chicas puede haber otros errores.</li>
            </ul>
          </div>
          <div>
            <h2>Otras que tampoco sumamos</h2>
            {otras ? (
              <ul>{otras.map(([n, texto]) => <li key={texto}><strong>{entero(n)}</strong> {texto}.</li>)}</ul>
            ) : <p>Las que ChileCompra marcó como erróneas, las que superan 10 veces su tope legal y las de monto negativo.</p>}
          </div>
        </section>

        <section className={s.bloque}>
          <h2>Las {entero(lista.length)} órdenes, de mayor a menor</h2>
          <div className={r.filtros}>
            <label className={o.filtro}>
              Buscar por organismo o código
              <input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} autoComplete="off" />
            </label>
            <label className={o.filtro}>
              Año
              <select value={anio} onChange={(ev) => setAnio(ev.target.value)}>
                <option value="">Todos</option>
                {anios.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
          </div>
          <p className={o.cuantos} role="status">
            {visibles.length ? `${entero(visibles.length)} ${visibles.length === 1 ? "orden" : "órdenes"}` : "Ninguna con esa búsqueda. Prueba con menos palabras o con otro año."}
          </p>
          <ul className={r.lista}>
            {mostradas.map((x) => (
              <li key={x.codigo}>
                <p className={r.quien}>
                  {x.org === null ? x.organismo : <Link href={enlaceFicha(x.org, x.organismo)} prefetch={false}>{x.organismo}</Link>}
                  <span>{x.anio}</span>
                </p>
                <p className={r.monto}><span className={e.oculto}>Monto que traía: </span>{pesos(x.monto)}</p>
                <p className={r.dice}>{x.dice}</p>
                <a className={r.codigo} href={URL_ORDEN + x.codigo} aria-label={`Ver la orden ${x.codigo} en Mercado Público`}>{x.codigo}</a>
              </li>
            ))}
          </ul>
          {visibles.length > mostradas.length && (
            <button type="button" className={e.mas} onClick={() => setTodas(true)}>Ver las {entero(visibles.length)}</button>
          )}
          <p className={s.fuente}>
            El monto es el que traía el archivo, no lo que se pagó. También puedes <a href={REPOSITORIO}>ver la lista completa en GitHub</a>.
          </p>
        </section>

        <section className={`${s.bloque} ${s.vender}`}>
          <div>
            <h2>¿Encontraste otro?</h2>
            <p className={s.texto}>Mándanos el código de la orden y lo revisamos.</p>
          </div>
          <Link href="/contacto" className={s.boton}>Avisar de un error</Link>
        </section>
      </main>
      <Pie indice={indice} />
    </div>
  );
}
