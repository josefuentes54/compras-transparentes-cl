"use client";

import Link from "next/link";
import { useState } from "react";
import { useDatos, type Indice } from "./datos";
import { enlaceFicha } from "./filtros";
import { Cabecera, Pie } from "./Marco";
import { claveSector, entero, sinTildes } from "./texto";
import e from "./explorador.module.css";
import s from "./inicio.module.css";
import o from "./organismos.module.css";

export type GrupoOrganismos = { nombre: string; organismos: [org: number, nombre: string][] };

/** Todos los organismos con ficha, por sector. La lista viene escrita en la página: también la recorren los buscadores. */
export function Organismos({ sectores }: { sectores: GrupoOrganismos[] }) {
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  const [q, setQ] = useState("");
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const visibles = !palabras.length ? sectores : sectores
    .map((g) => ({ ...g, organismos: g.organismos.filter(([, nombre]) => { const n = sinTildes(nombre); return palabras.every((p) => n.includes(p)); }) }))
    .filter((g) => g.organismos.length);
  const total = visibles.reduce((a, g) => a + g.organismos.length, 0);

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Todos los organismos</h1>
          <p>Municipalidades, hospitales, ministerios y otros organismos que compran por Mercado Público. Elige uno para ver su ficha.</p>
          <label className={o.filtro}>
            Filtrar por nombre
            <input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} autoComplete="off" />
          </label>
          <p className={o.cuantos} role="status">
            {total ? `${entero(total)} ${total === 1 ? "organismo" : "organismos"}` : "Ninguno con ese nombre. Prueba con menos palabras."}
          </p>
          {!palabras.length && (
            <ul className={o.sectores} aria-label="Sectores">
              {sectores.map((g) => <li key={g.nombre}><a href={`#${claveSector(g.nombre)}`}>{g.nombre}</a></li>)}
            </ul>
          )}
        </div>
        {visibles.map((g) => (
          <section key={g.nombre} id={claveSector(g.nombre)} className={s.bloque}>
            <h2>{g.nombre}</h2>
            <ul className={o.lista}>
              {/* Sin precarga: son más de mil enlaces. */}
              {g.organismos.map(([org, nombre]) => <li key={org}><Link href={enlaceFicha(org, nombre)} prefetch={false}>{nombre}</Link></li>)}
            </ul>
          </section>
        ))}
      </main>
      <Pie indice={indice} />
    </div>
  );
}
