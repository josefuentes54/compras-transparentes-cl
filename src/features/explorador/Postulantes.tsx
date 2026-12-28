import Link from "next/link";
import { useMemo, useState } from "react";
import { entero, SIN_NOMBRE, SIN_ORGANISMO, useDatos, type Indice, type Postulantes } from "./datos";
import { enlace, enlaceFicha } from "./filtros";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

const NINGUNO: Postulantes = { licitaciones: 0, empresas: 0, postulaciones: 0, personas: [0, 0], nombres: {}, filas: [] };
const SIN_FILAS: number[][] = [];
const veces = (n: number, una: string, varias: string) => `${entero(n)} ${n === 1 ? una : varias}`;

type Fila = { id: number; nombre: string; href: string; postulo: number; gano: number };

/** Barra larga: a cuántas postuló. Parte pintada: cuántas ganó. */
function Resultados({ filas }: { filas: Fila[] }) {
  const [cuantas, setCuantas] = useState(8);
  const max = Math.max(1, ...filas.map((f) => f.postulo));
  return (
    <>
      <p className={s.clave} aria-hidden><span data-gano /> Ganó <span /> Postuló y no ganó</p>
      <ul className={s.postulan}>
        {filas.slice(0, cuantas).map((f) => (
          <li key={f.id}>
            <Link href={f.href}>
              <span>{f.nombre}</span>
              <span>ganó <strong>{entero(f.gano)}</strong> de {entero(f.postulo)}</span>
              <span className={s.pista} style={{ width: `${(f.postulo / max) * 100}%` }}>
                <span style={{ width: `${(f.gano / f.postulo) * 100}%` }} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {cuantas < filas.length && <button type="button" className={e.mas} onClick={() => setCuantas((c) => c + 15)}>Ver más</button>}
    </>
  );
}

export function PanelPostulantes({ ruta, anio }: { ruta: string; anio: string }) {
  const [porGanadas, setPorGanadas] = useState(false);
  const { dato, error } = useDatos<Postulantes>(ruta, NINGUNO);
  const filas = useMemo(() => {
    const k = porGanadas ? 2 : 1;
    return [...(dato?.filas ?? [])]
      .sort((a, b) => b[k] - a[k] || b[3 - k] - a[3 - k])
      .slice(0, 30)
      .map(([id, postulo, gano]) => ({ id, postulo, gano, nombre: dato!.nombres[id] || SIN_NOMBRE, href: enlace({ emp: id }, anio) }));
  }, [dato, porGanadas, anio]);

  return (
    <section className={s.bloque}>
      <h2>{porGanadas ? "Las empresas que más licitaciones ganan" : "Las empresas que más postulan"}</h2>
      {error ? <p className={s.texto}>No pudimos cargar los postulantes. Recarga la página para reintentar.</p>
        : !dato ? <p className={s.texto} role="status">Cargando postulantes…</p>
        : !filas.length ? <p className={s.texto}>No encontramos empresas en licitaciones públicas ya adjudicadas de {anio}.</p>
        : (
          <>
            <p className={s.texto}>
              En {anio}, {veces(dato.empresas, "empresa postuló", "empresas postularon")} a{" "}
              {veces(dato.licitaciones, "licitación pública ya adjudicada", "licitaciones públicas ya adjudicadas")}.
              Toca una para ver a quién le vende.
            </p>
            <div className={`${e.alternar} ${s.alternar}`} role="group" aria-label="Orden de las empresas">
              <button type="button" aria-pressed={!porGanadas} onClick={() => setPorGanadas(false)}>Más postulan</button>
              <button type="button" aria-pressed={porGanadas} onClick={() => setPorGanadas(true)}>Más ganan</button>
            </div>
            <Resultados key={String(porGanadas)} filas={filas} />
            <p className={s.fuente}>
              Ganar es quedarse con al menos una parte de la licitación. El año es el de publicación.
              Ganar mucho o poco no indica, por sí solo, algo irregular.
              {dato.personas[0] > 0 && ` Además, hubo ${veces(dato.personas[0], "postulación", "postulaciones")} de personas naturales y otros proveedores que no mostramos por su nombre.`}
            </p>
          </>
        )}
    </section>
  );
}

/** En la vista de una empresa: a qué organismos postuló y cuántas ganó. */
export function LicitacionesDeEmpresa({ indice, anio, empresa }: { indice: Indice; anio: string; empresa: number }) {
  // [empresa, organismo (-1: sin identificar), postuló, ganó]
  const { dato, error } = useDatos<number[][]>(`${anio}/postula/emp/${empresa % indice.grupos}.json`, SIN_FILAS);
  const suyas = useMemo(() => (dato ?? []).filter((f) => f[0] === empresa).sort((a, b) => b[2] - a[2] || b[3] - a[3]), [dato, empresa]);
  const postulo = suyas.reduce((a, f) => a + f[2], 0);
  const gano = suyas.reduce((a, f) => a + f[3], 0);
  return (
    <section className={`${e.panel} ${e.ancho}`}>
      <h2>¿A qué licitaciones postula?</h2>
      {error ? <p className={e.vacio}>No pudimos cargar sus licitaciones. Recarga la página para reintentar.</p>
        : !dato ? <p className={e.vacio} role="status">Cargando licitaciones…</p>
        : !postulo ? <p className={e.vacio}>No aparece en licitaciones públicas ya adjudicadas de {anio}.</p>
        : (
          <>
            <p className={e.nota}>
              De las licitaciones publicadas en {anio} que ya se adjudicaron, postuló a {entero(postulo)} y ganó {entero(gano)}. Por organismo:
            </p>
            <Resultados filas={suyas.filter((f) => f[1] >= 0).map(([, org, p, g]) => ({
              id: org, nombre: indice.organismos[org]?.[0] || SIN_ORGANISMO, href: enlaceFicha(org, indice.organismos[org]?.[0] ?? "", Number(anio)), postulo: p, gano: g,
            }))} />
          </>
        )}
    </section>
  );
}
