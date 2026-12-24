"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Barras } from "./Barras";
import { Buscador } from "./Buscador";
import { Controles } from "./Controles";
import { Evolucion } from "./Evolucion";
import { Mosaico, type Item } from "./Mosaico";
import {
  competencia, DIMENSIONES, entero, filtrarOrdenes, leerPeriodo, nombreMes, nombrePeriodo, pesos, porcentaje, resumir, useDatos,
  type DetalleAnual, type DetalleRubro, type Dimension, type FilaCubo, type FilaLicitacion, type Filtros, type Indice,
  type Orden, type Periodo, type Suma,
} from "./datos";
import s from "./explorador.module.css";

const LICITACION_PUBLICA = 0;
const TRATO_DIRECTO = 1;
const SIN_INFORMACION = 5;
const OTRAS_EMPRESAS = -3;
const RUBRO_VACIO: DetalleRubro = { n2: {}, n3: {}, filas: [] };
const ANUAL_VACIO: DetalleAnual = { filas: [], mayores: [] };
const SIN_ORDENES: Orden[] = [];
const URL_ORDEN = "https://www.mercadopublico.cl/PurchaseOrder/Modules/PO/DetailsPurchaseOrder.aspx?codigoOC=";

function leerFiltros(params: { get(k: string): string | null }): Filtros {
  const f: Filtros = {};
  for (const d of DIMENSIONES) {
    const v = params.get(d);
    if (v && /^\d+$/.test(v)) f[d] = Number(v);
  }
  if (f.rubro === undefined) delete f.n2;
  return f;
}

function aplicar(f: Filtros, periodo: string | null) {
  const q = new URLSearchParams();
  if (periodo) q.set(periodo.length === 4 ? "anio" : "mes", periodo);
  for (const d of DIMENSIONES) if (f[d] !== undefined) q.set(d, String(f[d]));
  window.history.pushState(null, "", q.size ? `?${q}` : window.location.pathname);
}

/** Archivo del año de un organismo o empresa: el del año completo junta a las empresas chicas. */
function rutaAnual(p: Periodo, f: Filtros, grupos: number): string | null {
  if (p.mes) return null;
  if (f.emp !== undefined) return `${p.anio}/emp/${f.emp % grupos}.json`;
  return f.org !== undefined ? `${p.anio}/org/${f.org}.json` : null;
}

const ordenar = (g: Map<number, Suma>, nombre: (id: number) => string): Item[] =>
  [...g].map(([id, v]) => ({ id, nombre: nombre(id), ...v })).sort((a, b) => b.monto - a.monto);

export function Explorador() {
  const params = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const indice = useDatos<Indice>("catalogo.json");
  const pedido = params.get("anio") ?? params.get("mes");
  const periodo = useMemo(() => (indice.dato ? leerPeriodo(indice.dato.meses, pedido) : null), [indice.dato, pedido]);
  const grupos = indice.dato?.grupos ?? 1;
  const conRubro = filtros.rubro !== undefined;
  const rutaPropia = periodo && !conRubro ? rutaAnual(periodo, filtros, grupos) : null;
  const cubo = useDatos<FilaCubo[]>(periodo && !conRubro && !rutaPropia ? `${periodo.clave}/cubo.json` : null);
  const propio = useDatos<DetalleAnual>(rutaPropia, ANUAL_VACIO);
  const rubro = useDatos<DetalleRubro>(periodo && conRubro ? `${periodo.clave}/rubro/${filtros.rubro}.json` : null, RUBRO_VACIO);
  const empresas = useDatos<Record<string, string>>(periodo && `${periodo.anio}/empresas.json`);
  // La empresa elegida puede no tener ventas ese año: su nombre se busca aparte.
  const faltaNombre = filtros.emp !== undefined && empresas.dato && empresas.dato[filtros.emp] === undefined;
  const nombres = useDatos<Record<string, string>>(faltaNombre ? `nombres/${filtros.emp! % grupos}.json` : null, {});

  const filas = conRubro ? rubro.dato?.filas : rutaPropia ? propio.dato?.filas : cubo.dato;
  const actual = useMemo(
    () => (filas && periodo ? { resumen: resumir(filas, filtros), filtros, periodo, detalle: rubro.dato } : null),
    [filas, filtros, periodo, rubro.dato]
  );
  // Mientras carga el detalle de un rubro se sigue mostrando la vista anterior, sin parpadeo.
  const [ultima, setUltima] = useState(actual);
  if (actual && actual !== ultima) setUltima(actual);
  const vista = actual ?? ultima;
  const resumen = vista?.resumen;

  if (indice.error || cubo.error || propio.error || rubro.error || empresas.error) {
    return (
      <div className={s.raiz}>
        <div className={s.aviso} role="alert">
          <h1>No pudimos cargar los datos</h1>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" className={s.mas} onClick={() => window.location.reload()}>Reintentar</button>
        </div>
      </div>
    );
  }

  const i = indice.dato;
  if (!i || !periodo) return <div className={s.raiz}><div className={s.aviso} role="status">Cargando las compras del Estado…</div></div>;

  const nombreDe = (d: Dimension, id: number): string => {
    if (d === "org") return i.organismos[id]?.[0] ?? "Organismo";
    if (d === "region") return i.regiones[id] ?? "Región";
    if (d === "modo") return i.modos[id] ?? "Modalidad";
    if (d === "rubro") return i.rubros[id] ?? "Rubro";
    if (d === "n2") return (rubro.dato ?? vista?.detalle)?.n2[id] ?? "Subrubro";
    if (id < 0) return "Personas naturales y otros";
    // Vacío: el archivo trae el nombre de una persona en vez del de la empresa.
    return (empresas.dato?.[id] ?? nombres.dato?.[id] ?? (nombres.dato ? "" : "…")) || "Empresa sin nombre en el archivo oficial";
  };
  const ir = (f: Filtros) => aplicar(f, pedido);
  const elegir = (d: Dimension, id: number) => {
    const f = { ...filtros };
    if (f[d] === id) delete f[d];
    else f[d] = id;
    if (d === "rubro") delete f.n2;
    ir(f);
  };
  const quitar = (d: Dimension) => {
    const f = { ...filtros };
    delete f[d];
    if (d === "rubro") delete f.n2;
    ir(f);
  };
  const activos = DIMENSIONES.filter((d) => filtros[d] !== undefined);
  // La forma de compra tiene su propio selector arriba.
  const chips = activos.filter((d) => d !== "modo");

  const sujeto =
    filtros.emp !== undefined ? nombreDe("emp", filtros.emp)
    : filtros.org !== undefined ? nombreDe("org", filtros.org)
    : "El Estado";
  const verbo = filtros.emp !== undefined ? "vendió al Estado" : "compró";
  const t = resumen?.total;
  // Lo que el titular no nombra: sin esto, la cifra filtrada parecería el total.
  const alcance = activos
    .filter((d) => d !== "emp" && (d !== "org" || filtros.emp !== undefined))
    .map((d) => nombreDe(d, filtros[d]!));

  return (
    <div className={s.raiz}>
      <header className={s.cabecera}>
        <Link href="/" className={s.marca}>Compras Transparentes</Link>
        <Buscador indice={i} empresas={empresas.dato} alElegir={elegir} />
      </header>

      <main className={s.contenido} aria-busy={!actual}>
        <section className={s.portada}>
          <h1>
            {sujeto} {verbo} <mark>{t && actual ? pesos(t.monto) : "…"}</mark> en {nombrePeriodo(periodo.clave)}
          </h1>
          <Controles indice={i} periodo={periodo} modo={filtros.modo} porModo={resumen?.modo}
            alElegirPeriodo={(clave) => aplicar(filtros, clave)}
            alElegirModo={(modo) => ir({ ...filtros, modo })} />
          <p className={s.bajada}>
            {t && actual
              ? [
                  periodo.hasta && `Datos hasta el ${periodo.hasta}.`,
                  alcance.length > 0 && `Solo ${alcance.join(", ")}.`,
                  t.ordenes === 1 ? "Es 1 orden de compra." : `Son ${entero(t.ordenes)} órdenes de compra.`,
                  filtros.modo === undefined && t.monto > 0 && comoSeCompro(resumen!.modo, t.monto),
                ].filter(Boolean).join(" ")
              : "Sumando órdenes de compra…"}
          </p>
          <div className={s.filtros} aria-label="Filtros activos">
            {chips.map((d) => (
              <button key={d} type="button" className={s.chip} onClick={() => quitar(d)}>
                {nombreDe(d, filtros[d]!)} <span aria-hidden>×</span>
                <span className={s.oculto}>, quitar filtro</span>
              </button>
            ))}
            {chips.length > 1 && (
              <button type="button" className={s.limpiar} onClick={() => ir({ modo: filtros.modo })}>Quitar todos</button>
            )}
            {!chips.length && <span className={s.pista}>Toca cualquier dato para filtrar toda la página.</span>}
          </div>
        </section>

        <Evolucion indice={i} filtros={filtros} periodo={periodo} alElegir={(clave) => aplicar(filtros, clave)} />

        {vista && (
          <Paneles
            indice={i} periodo={vista.periodo} filtros={vista.filtros} resumen={vista.resumen} detalle={vista.detalle}
            nombreDe={nombreDe} elegir={elegir} quitar={quitar}
          />
        )}
      </main>

      <footer className={s.pie}>
        <p>
          Fuente: <a href="https://datos-abiertos.chilecompra.cl/descargas">Datos Abiertos, Dirección ChileCompra</a>.
          Los montos incluyen impuestos. En {nombrePeriodo(periodo.clave)} dejamos fuera de los totales{" "}
          {entero(periodo.fuera.chilecompra + periodo.fuera.tope + periodo.fuera.moneda)} órdenes con montos erróneos (marcadas por ChileCompra:{" "}
          {entero(periodo.fuera.chilecompra)}; sobre 10 veces el tope legal de su tipo de compra: {entero(periodo.fuera.tope)}; con pesos
          registrados como UF o UTM: {entero(periodo.fuera.moneda)}).
          Son pesos de cada año, sin ajustar por inflación.
        </p>
        <p>Cada orden se cuenta en el rubro de su línea de mayor monto. No mostramos nombres de personas naturales.</p>
        <p>Sitio independiente, sin relación con ChileCompra ni el Estado.</p>
      </footer>
    </div>
  );
}

/** Los archivos más antiguos casi no dicen la forma de compra: ahí un 0% de trato directo sería falso. */
function comoSeCompro(modos: Map<number, Suma>, total: number): string {
  const sinDato = modos.get(SIN_INFORMACION)?.monto ?? 0;
  if (sinDato > total * 0.1) return `${porcentaje(sinDato, total)} del monto no indica cómo se compró.`;
  return `${porcentaje(modos.get(TRATO_DIRECTO)?.monto ?? 0, total)} del monto fue por trato directo, sin licitación.`;
}

type PanelesProps = {
  indice: Indice;
  periodo: Periodo;
  filtros: Filtros;
  resumen: ReturnType<typeof resumir>;
  detalle: DetalleRubro | null;
  nombreDe: (d: Dimension, id: number) => string;
  elegir: (d: Dimension, id: number) => void;
  quitar: (d: Dimension) => void;
};

function Paneles({ indice, periodo, filtros, resumen, detalle, nombreDe, elegir, quitar }: PanelesProps) {
  // En pantallas angostas las cajas no alcanzan a mostrar su nombre: se parte por la lista.
  // Paneles solo se monta en el navegador, cuando ya hay datos.
  const [lista, setLista] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const total = resumen.total.monto;
  const nivel = filtros.rubro === undefined ? "rubro" : filtros.n2 === undefined ? "n2" : "n3";
  const categorias = ordenar(resumen.categoria, (id) =>
    nivel === "n3" ? detalle?.n3[id] ?? "" : nombreDe(nivel, id)
  );
  const alElegirCategoria = nivel === "n3" ? undefined : (id: number) => elegir(nivel, id);
  const regiones: Item[] = indice.regiones
    .map((nombre, id) => ({ id, nombre, ...(resumen.region.get(id) ?? { monto: 0, ordenes: 0 }) }))
    .filter((r) => r.monto > 0 || r.id === filtros.region);

  return (
    <div className={s.grilla}>
      <section className={`${s.panel} ${s.ancho}`}>
        <div className={s.titulo}>
          <div>
            <h2>¿En qué se gasta?</h2>
            {nivel !== "rubro" && (
              <button type="button" className={s.volver} onClick={() => quitar(nivel === "n3" ? "n2" : "rubro")}>
                ← {nivel === "n3" ? nombreDe("rubro", filtros.rubro!) : "Todos los rubros"}
              </button>
            )}
          </div>
          <div className={s.alternar} role="group" aria-label="Forma de ver los rubros">
            <button type="button" aria-pressed={!lista} onClick={() => setLista(false)}>Mosaico</button>
            <button type="button" aria-pressed={lista} onClick={() => setLista(true)}>Lista</button>
          </div>
        </div>
        {lista || !categorias.length ? (
          <Barras items={categorias} total={total} inicial={12} alElegir={alElegirCategoria} />
        ) : (
          <Mosaico items={categorias} total={total} alElegir={alElegirCategoria} alVerLista={() => setLista(true)} />
        )}
      </section>

      <section className={s.panel}>
        <h2>Chile, de norte a sur</h2>
        <Barras compacta items={regiones} total={total} elegido={filtros.region} alElegir={(id) => elegir("region", id)} />
      </section>

      <div className={s.columna}>
        <section className={s.panel}>
          <h2>¿Cómo se compra?</h2>
          <Barras items={ordenar(resumen.modo, (id) => nombreDe("modo", id))} total={total}
            elegido={filtros.modo} alElegir={(id) => elegir("modo", id)} />
        </section>
        {filtros.org === undefined && (
          <section className={s.panel}>
            <h2>¿Quién compra?</h2>
            <Barras items={ordenar(resumen.org, (id) => nombreDe("org", id))} total={total} inicial={7}
              alElegir={(id) => elegir("org", id)} />
          </section>
        )}
        {filtros.emp === undefined && filtros.org !== undefined && (
          <Vendedores resumen={resumen} nombreDe={nombreDe} elegir={elegir} />
        )}
      </div>

      {filtros.emp === undefined && filtros.org === undefined && (
        <div className={s.ancho}><Vendedores resumen={resumen} nombreDe={nombreDe} elegir={elegir} /></div>
      )}
      {filtros.emp === undefined && (filtros.modo ?? LICITACION_PUBLICA) === LICITACION_PUBLICA && (
        <Competencia indice={indice} periodo={periodo} filtros={filtros} />
      )}
      <Compras indice={indice} periodo={periodo} filtros={filtros} resumen={resumen} nombreDe={nombreDe} />
    </div>
  );
}

function Vendedores({ resumen, nombreDe, elegir }: Pick<PanelesProps, "resumen" | "nombreDe" | "elegir">) {
  const resto = resumen.emp.get(OTRAS_EMPRESAS);
  const items = ordenar(resumen.emp, (id) => nombreDe("emp", id)).filter((i) => i.id !== OTRAS_EMPRESAS);
  return (
    <section className={s.panel}>
      <h2>¿Quién vende?</h2>
      {resto && (
        <p className={s.nota}>
          Las 1.500 empresas que más vendieron en el año. Las demás suman {pesos(resto.monto)} ({porcentaje(resto.monto, resumen.total.monto)});
          para verlas, búscalas por nombre o elige un mes, un organismo o un rubro.
        </p>
      )}
      <Barras items={items} total={resumen.total.monto} inicial={8}
        alElegir={(id) => elegir("emp", id)} />
    </section>
  );
}

function Competencia({ indice, periodo, filtros }: Pick<PanelesProps, "indice" | "periodo" | "filtros">) {
  const ultimo = indice.meses[indice.meses.length - 1].periodo.slice(0, 4);
  const reciente = Number(ultimo) - Number(periodo.anio) <= 1;
  const { dato, error } = useDatos<FilaLicitacion[]>(`${periodo.clave}/licitaciones.json`);
  const tramos = useMemo(() => (dato ? competencia(dato, filtros) : null), [dato, filtros]);
  const total = tramos?.reduce((a, t) => a + t.ordenes, 0) ?? 0;
  return (
    <section className={`${s.panel} ${s.ancho}`}>
      <h2>¿Cuántos compiten por cada licitación?</h2>
      {error ? (
        <p className={s.vacio}>No pudimos cargar las licitaciones. Recarga la página para reintentar.</p>
      ) : !tramos ? (
        <p className={s.vacio} role="status">Cargando licitaciones…</p>
      ) : !total ? (
        <p className={s.vacio}>No hay licitaciones ya adjudicadas con estos filtros.</p>
      ) : (
        <>
          <p className={s.nota}>
            En el {porcentaje(tramos[0].ordenes, total)} de los casos se presentó un solo oferente. Son las {entero(total)}{" "}
            licitaciones públicas publicadas en {nombrePeriodo(periodo.clave)} que {reciente ? "ya se adjudicaron; las que tardan más aún no están" : "se adjudicaron"}.
          </p>
          <Barras items={tramos} total={total} valor={entero} />
        </>
      )}
    </section>
  );
}

function fecha(dia: number, p: Periodo): string {
  const mes = p.mes ? p.mes.periodo : `${p.anio}-${Math.floor(dia / 100)}`;
  return `${dia % 100} de ${nombreMes(mes)}`;
}

function Compras({ indice, periodo, filtros, resumen, nombreDe }: Pick<PanelesProps, "indice" | "periodo" | "filtros" | "resumen" | "nombreDe">) {
  const [cuantas, setCuantas] = useState(10);
  const completa = filtros.org !== undefined || filtros.emp !== undefined;
  // En el año completo cada organismo y empresa trae solo sus órdenes más grandes.
  const rutaPropia = rutaAnual(periodo, filtros, indice.grupos);
  const ruta =
    rutaPropia ? null
    : filtros.emp !== undefined ? `${periodo.clave}/emp/${filtros.emp % indice.grupos}.json`
    : filtros.org !== undefined ? `${periodo.clave}/org/${filtros.org}.json`
    : `${periodo.clave}/mayores.json`;
  const lista = useDatos<Orden[]>(ruta, SIN_ORDENES);
  const propio = useDatos<DetalleAnual>(rutaPropia, ANUAL_VACIO);
  const ordenes = rutaPropia ? { dato: propio.dato?.mayores, error: propio.error } : lista;
  const productos = useDatos<Record<string, string>>(`${periodo.anio}/productos.json`);
  const filtradas = useMemo(() => (ordenes.dato ? filtrarOrdenes(ordenes.dato, filtros) : null), [ordenes.dato, filtros]);

  return (
    <section className={`${s.panel} ${s.ancho}`}>
      <h2>{filtros.emp !== undefined ? "Sus ventas al Estado, de mayor a menor"
          : completa ? "Sus compras, de mayor a menor" : "Las compras más grandes"}</h2>
      {ordenes.error || productos.error ? (
        <p className={s.vacio}>No pudimos cargar las compras. Recarga la página para reintentar.</p>
      ) : !filtradas || !productos.dato ? (
        <p className={s.vacio} role="status">Cargando compras…</p>
      ) : !filtradas.length ? (
        <p className={s.vacio}>
          {!resumen.total.ordenes ? "No hay compras con estos filtros."
            : rutaPropia ? "Ninguna de sus compras más grandes del año cumple estos filtros. Elige un mes para verlas todas."
            : `Ninguna de las compras más grandes ${periodo.mes ? "del mes" : "del año"} cumple estos filtros. Elige un organismo para ver las suyas.`}
        </p>
      ) : (
        <>
          {rutaPropia && <p className={s.nota}>Solo las más grandes del año. Elige un mes para verlas todas.</p>}
          <ul className={s.compras}>
            {filtradas.slice(0, cuantas).map((o) => (
              <li key={o[0]}>
                <a href={URL_ORDEN + encodeURIComponent(o[0])} target="_blank" rel="noopener noreferrer">
                  <span className={s.compraQue}>{productos.dato![o[8]]}</span>
                  <span className={s.compraMonto}>{pesos(o[10])}</span>
                  <span className={s.compraQuien}>
                    {nombreDe("org", o[2])} a {o[9] < 0 ? "una persona natural u otro proveedor" : nombreDe("emp", o[9])}
                  </span>
                  <span className={s.compraDato}>{fecha(o[1], periodo)}, {indice.modos[o[4]].toLowerCase()}</span>
                </a>
              </li>
            ))}
          </ul>
          {cuantas < filtradas.length && (
            <button type="button" className={s.mas} onClick={() => setCuantas((c) => c + 20)}>Ver 20 más</button>
          )}
        </>
      )}
    </section>
  );
}
