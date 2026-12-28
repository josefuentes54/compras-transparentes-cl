"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Barras } from "./Barras";
import { Buscador } from "./Buscador";
import {
  anioVigente, entero, leerPeriodo, pesos, porcentaje, resumir, SIN_NOMBRE, useDatos, useVarios,
  type DetalleAnual, type FilaCubo, type FilaSerie, type Indice, type Suma,
} from "./datos";
import { enlace, enlaceComparar, enlaceFicha } from "./filtros";
import { CAPAS, COLORES } from "./Formas";
import { FORMAS_EXPLICADAS, Termino } from "./Glosario";
import { habitantesDe, PorHabitante } from "./Habitantes";
import { Aviso, Cabecera, Pie } from "./Marco";
import { PanelPostulantes } from "./Postulantes";
import { claveSector, nombreSector } from "./texto";
import { useAbrir } from "./useAbrir";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

const SIN_COMPRAS: FilaSerie[] = [];
const ANUAL_VACIO: DetalleAnual = { filas: [], mayores: [] };
const TRATO_DIRECTO = 1;
const SIN_INFORMACION = 5;
const MAYORES = 5;
/** Organismos con menos compras en el archivo que en las cifras de ChileCompra. Sus números son fijos. */
const INCOMPLETOS = [13]; // Dirección General de Obras Públicas

/** Cambia el año sin salir de la ficha. */
const irAlAnio = (a: number) => window.history.pushState(null, "", `?anio=${a}`);

const ordenar = (g: Map<number, Suma>) => [...g].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.monto - a.monto);

type Props = {
  org: number;
  /** Año pedido en la dirección. */
  pedido: string | null;
  /** Lo que ya se sabe del organismo al armar la página: se ve mientras llegan los datos, y es lo que lee un buscador. */
  previa?: { nombre: string; sector: string; texto: string };
};

/** La ficha con el año que pide la dirección. */
export function FichaConAnio(props: Omit<Props, "pedido">) {
  return <Ficha {...props} pedido={useSearchParams().get("anio")} />;
}

export function Ficha({ org, pedido, previa }: Props) {
  const abrir = useAbrir();
  const { dato: indice, error } = useDatos<Indice>("catalogo.json");
  const serie = useDatos<FilaSerie[]>(`anual/org/${org}.json`, SIN_COMPRAS);
  const [buscando, setBuscando] = useState(false);
  const empresas = useDatos<Record<string, string>>(buscando && indice ? `${anioVigente(indice.meses)}/empresas.json` : null);
  const nombre = indice?.organismos[org]?.[0];
  const falla = error || serie.error;

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera>
        <Buscador indice={indice} empresas={empresas.dato} alElegir={abrir} alEnfocar={() => setBuscando(true)} />
      </Cabecera>
      <main className={s.cuerpo}>
        {!indice || !serie.dato ? (
          <>
            {previa && !falla && <div className={s.titular}><Sector nombre={previa.sector} /><h1>{previa.nombre}</h1><p>{previa.texto}</p></div>}
            <Aviso error={falla} />
          </>
        )
          : !nombre || !serie.dato.length ? (
            <div className={s.titular}>
              <h1>{nombre || "No encontramos este organismo"}</h1>
              <p>{nombre ? "No tiene compras registradas." : "Búscalo por su nombre aquí arriba."}</p>
            </div>
          ) : <Contenido indice={indice} org={org} serie={serie.dato} pedido={pedido} />}
      </main>
      <Pie indice={indice} />
    </div>
  );
}

const Sector = ({ nombre }: { nombre: string }) => (
  <p className={s.sector}><Link href={`/organismos#${claveSector(nombre)}`} prefetch={false}>{nombre}</Link></p>
);

function Contenido({ indice, org, serie, pedido }: { indice: Indice; org: number; serie: FilaSerie[]; pedido: string | null }) {
  const [nombre, sector] = indice.organismos[org];
  const porAnio = useMemo(() => {
    const r = new Map<number, number>();
    for (const f of serie) r.set(f[0], (r.get(f[0]) ?? 0) + f[7]);
    return r;
  }, [serie]);
  const anios = [...porAnio.keys()].sort((a, b) => a - b);
  const preferido = [Number(pedido), anioVigente(indice.meses)].find((a) => porAnio.has(a));
  const anio = preferido ?? anios[anios.length - 1];
  const ordenes = serie.reduce((a, f) => (f[0] === anio ? a + f[8] : a), 0);
  const { hasta } = leerPeriodo(indice.meses, String(anio));
  const { dato, error } = useDatos<DetalleAnual>(`${anio}/org/${org}.json`, ANUAL_VACIO);
  const r = useMemo(() => (dato ? resumir(dato.filas, {}) : null), [dato]);
  const router = useRouter();
  const direccion = `${window.location.origin}${enlaceFicha(org, nombre, anio)}`;

  return (
    <>
      <div className={s.titular}>
        <Sector nombre={nombreSector(sector)} />
        <h1>{nombre}</h1>
        <p>
          {hasta ? `En ${anio}, hasta el ${hasta},` : `En ${anio}`} compró <strong>{pesos(porAnio.get(anio)!)}</strong>
          {` en ${entero(ordenes)} ${ordenes === 1 ? "orden" : "órdenes"} de compra`}.
        </p>
        {INCOMPLETOS.includes(org) && (
          <p>Ojo: ChileCompra informa montos bastante mayores para este organismo que los que trae su archivo de datos abiertos. <Link href="/ayuda">Más detalles</Link></p>
        )}
        <div className={s.acciones}>
          <a className={s.boton} target="_blank" rel="noopener noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(`Mira en qué compra ${nombre}: ${direccion}`)}`}>Compartir por WhatsApp</a>
          <Link className={s.secundario} href={enlace({ org }, String(anio))}>Ver todas sus compras</Link>
          <Link className={s.secundario} href={enlaceComparar(org, undefined, anio)}>Comparar con otro</Link>
        </div>
      </div>

      <section className={s.bloque}>
        <h2>Cuánto compra cada año</h2>
        <p className={s.texto}>Elige un año para ver su ficha. Son pesos de cada año, sin ajustar por inflación.</p>
        <Columnas elegido={anio} alElegir={irAlAnio} items={anios.map((a) => ({ anio: a, valor: porAnio.get(a)!, texto: pesos(porAnio.get(a)!) }))} />
      </section>

      {habitantesDe(org, anio) && <PorHabitante indice={indice} org={org} anio={anio} hasta={hasta} />}

      {error ? <Aviso error /> : !r ? <Aviso error={false} /> : (
        <>
          <Dependencia key={anio} indice={indice} org={org} anio={anio} anios={anios} filas={dato!.filas} />
          <div className={s.dos}>
            <section className={s.bloque}>
              <h2>En qué gasta</h2>
              <Barras items={ordenar(r.categoria).map((i) => ({ ...i, nombre: indice.rubros[i.id] ?? "Rubro" }))} total={r.total.monto} inicial={6}
                alElegir={(rubro) => {
                  router.push(enlace({ org, rubro }, String(anio)));
                }} />
            </section>
            <ComoCompra indice={indice} modos={r.modo} total={r.total.monto} />
          </div>
          <PanelPostulantes key={`p${anio}`} ruta={`${anio}/postula/org/${org}.json`} anio={String(anio)} />
        </>
      )}
    </>
  );
}

/** `cifra`: valor corto que se escribe sobre la columna. */
type Columna = { anio: number; valor: number; texto: string; cifra?: string };

function Columnas({ items, elegido, alElegir, max }: { items: Columna[]; elegido: number; alElegir: (anio: number) => void; max?: number }) {
  const tope = max ?? Math.max(1, ...items.map((i) => i.valor));
  return (
    <div className={s.columnas} ref={(el) => { if (el) el.scrollLeft = el.scrollWidth; }}>
      {items.map((i) => (
        <button key={i.anio} type="button" aria-pressed={i.anio === elegido} aria-label={`${i.anio}: ${i.texto}`} title={i.texto} onClick={() => alElegir(i.anio)}>
          {i.cifra}
          <span><span style={{ height: `${(i.valor / tope) * 100}%` }} /></span>
          {i.anio}
        </button>
      ))}
    </div>
  );
}

/** Las empresas a las que más se les compró. Las personas naturales van juntas en el archivo y no compiten por un lugar. */
export function mayoresEmpresas(filas: FilaCubo[]) {
  const suma = new Map<number, number>();
  let total = 0;
  for (const f of filas) {
    suma.set(f[3], (suma.get(f[3]) ?? 0) + f[5]);
    total += f[5];
  }
  const lista = [...suma].filter(([id]) => id >= 0).sort((a, b) => b[1] - a[1]);
  const cinco = lista.slice(0, MAYORES);
  return { cinco, total, empresas: lista.length, parte: total ? cinco.reduce((a, [, v]) => a + v, 0) / total : 0 };
}

function Dependencia({ indice, org, anio, anios, filas }: { indice: Indice; org: number; anio: number; anios: number[]; filas: FilaCubo[] }) {
  const { cinco, total, empresas, parte } = useMemo(() => mayoresEmpresas(filas), [filas]);
  const rutas = [...new Set(cinco.map(([id]) => `nombres/${id % indice.grupos}.json`))];
  const nombres = useVarios<Record<string, string>>(rutas);
  const [historia, setHistoria] = useState(false);
  if (!cinco.length) return null;

  const nombreDe = (id: number) =>
    nombres.dato || nombres.error ? nombres.dato?.map((n) => n?.[id]).find(Boolean) || SIN_NOMBRE : "…";
  // Reparte 100 monedas según lo acumulado, para que el redondeo no sume ni pierda ninguna.
  const cortes = cinco.map((_, k) => Math.round((cinco.slice(0, k + 1).reduce((a, [, v]) => a + v, 0) / total) * 100));
  const monedas = cortes[cortes.length - 1];
  const quienes = cinco.length === 1 ? "una sola empresa" : `sus ${cinco.length} mayores empresas proveedoras`;

  return (
    <section className={s.bloque}>
      <h2>El {monedas}% de lo que compró fue a {quienes}</h2>
      <p className={s.texto}>
        Le compró a {entero(empresas)} {empresas === 1 ? "empresa" : "empresas"} en {anio}. Cada moneda es el 1% de sus compras: unos {pesos(total / 100)}.
      </p>
      <div className={s.dependencia}>
        <div className={s.monedas} role="img" aria-label={`${monedas} de 100 monedas`}>
          {Array.from({ length: 100 }, (_, i) => {
            const k = cortes.findIndex((c) => i < c);
            return <span key={i} data-puesto={k < 0 ? undefined : k + 1} />;
          })}
        </div>
        <ol className={s.proveedores}>
          {cinco.map(([id, monto], k) => (
            <li key={id}>
              <Link href={enlace({ org, emp: id }, String(anio))}>
                <span className={s.moneda} data-puesto={k + 1} />
                <span>{nombreDe(id)}<small>{pesos(monto)}</small></span>
                <strong>{porcentaje(monto, total)}</strong>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      {historia ? <Historia org={org} anio={anio} anios={anios} /> : anios.length > 1 && (
        <button type="button" className={e.mas} onClick={() => setHistoria(true)}>Ver cómo ha cambiado</button>
      )}
      <p className={s.fuente}>
        Comprarle mucho a pocas empresas no es, por sí solo, un problema: una obra grande o un contrato de varios años puede explicarlo.
        {parte < 1 && " El resto se reparte entre sus demás proveedores."}
      </p>
    </section>
  );
}

/** Qué parte se llevaron las cinco mayores de cada año (no siempre son las mismas). */
function Historia({ org, anio, anios }: { org: number; anio: number; anios: number[] }) {
  const { dato, error } = useVarios<DetalleAnual>(anios.map((a) => `${a}/org/${org}.json`));
  if (error) return <p className={s.texto}>No pudimos cargar los demás años. Recarga la página para reintentar.</p>;
  if (!dato) return <p className={s.texto} role="status">Cargando los demás años…</p>;
  const items = anios.map((a, i) => {
    const { parte } = mayoresEmpresas(dato[i]?.filas ?? []);
    return { anio: a, valor: parte, cifra: porcentaje(parte, 1), texto: `${porcentaje(parte, 1)} a sus ${MAYORES} mayores` };
  });
  return (
    <div className={s.historia}>
      <h3>Parte del gasto que se llevan las {MAYORES} mayores de cada año</h3>
      <Columnas items={items} max={1} elegido={anio} alElegir={irAlAnio} />
    </div>
  );
}

function ComoCompra({ indice, modos, total }: { indice: Indice; modos: Map<number, Suma>; total: number }) {
  const parte = (m: number) => (modos.get(m)?.monto ?? 0) / (total || 1);
  const sinDato = parte(SIN_INFORMACION);
  return (
    <section className={s.bloque}>
      <h2>Cómo compra</h2>
      {sinDato > 0.1 ? <p className={s.texto}>El {porcentaje(sinDato, 1)} del monto no indica cómo se compró.</p> : (
        <p className={s.texto}>El {porcentaje(parte(TRATO_DIRECTO), 1)} de lo que compró fue por trato directo, sin licitación.</p>
      )}
      <div className={s.franja} aria-hidden>
        {CAPAS.map((c) => parte(c) > 0 && <span key={c} style={{ flexGrow: parte(c), background: COLORES[c] }} />)}
        {sinDato > 0 && <span style={{ flexGrow: sinDato, background: "var(--linea)" }} />}
      </div>
      <ul className={s.lectura}>
        {[...CAPAS, SIN_INFORMACION].filter((c) => parte(c) > 0).map((c) => (
          <li key={c}>
            <span className={s.muestra} style={{ background: COLORES[c] ?? "var(--linea)" }} />
            <Termino nombre={indice.modos[c]} texto={FORMAS_EXPLICADAS[c]} />
            <strong>{porcentaje(parte(c), 1)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
