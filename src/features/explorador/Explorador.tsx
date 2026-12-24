"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Barras } from "./Barras";
import { Buscador } from "./Buscador";
import { Evolucion } from "./Evolucion";
import { Mosaico, type Item } from "./Mosaico";
import {
  competencia, DIMENSIONES, entero, filtrarOrdenes, mesPorDefecto, nombrePeriodo, pesos, porcentaje, resumir, useDatos,
  type DetalleRubro, type Dimension, type FilaCubo, type FilaLicitacion, type Filtros, type Indice, type Mes, type Orden, type Suma,
} from "./datos";
import s from "./explorador.module.css";

const LICITACION_PUBLICA = 0;
const TRATO_DIRECTO = 1;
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
  if (periodo) q.set("mes", periodo);
  for (const d of DIMENSIONES) if (f[d] !== undefined) q.set(d, String(f[d]));
  window.history.pushState(null, "", q.size ? `?${q}` : window.location.pathname);
}

const ordenar = (g: Map<number, Suma>, nombre: (id: number) => string): Item[] =>
  [...g].map(([id, v]) => ({ id, nombre: nombre(id), ...v })).sort((a, b) => b.monto - a.monto);

export function Explorador() {
  const params = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const indice = useDatos<Indice>("indice.json");
  const meses = indice.dato?.meses;
  const pedido = params.get("mes");
  const mes = meses && (meses.find((m) => m.periodo === pedido) ?? meses[mesPorDefecto(meses)]);
  const cubo = useDatos<FilaCubo[]>(mes && filtros.rubro === undefined ? `${mes.periodo}/cubo.json` : null);
  const empresas = useDatos<string[]>("empresas.json");
  const rubro = useDatos<DetalleRubro>(mes && filtros.rubro !== undefined ? `${mes.periodo}/rubro/${filtros.rubro}.json` : null);

  const filas = filtros.rubro === undefined ? cubo.dato : rubro.dato?.filas;
  const actual = useMemo(
    () => (filas && mes ? { resumen: resumir(filas, filtros), filtros, mes, detalle: rubro.dato } : null),
    [filas, filtros, mes, rubro.dato]
  );
  // Mientras carga el detalle de un rubro se sigue mostrando la vista anterior, sin parpadeo.
  const [ultima, setUltima] = useState(actual);
  if (actual && actual !== ultima) setUltima(actual);
  const vista = actual ?? ultima;
  const resumen = vista?.resumen;

  if (indice.error || cubo.error || rubro.error || empresas.error) {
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
  if (!i || !mes) return <div className={s.raiz}><div className={s.aviso} role="status">Cargando las compras del Estado…</div></div>;

  const nombreDe = (d: Dimension, id: number): string => {
    if (d === "org") return i.organismos[id]?.[0] ?? "Organismo";
    if (d === "region") return i.regiones[id] ?? "Región";
    if (d === "modo") return i.modos[id] ?? "Modalidad";
    if (d === "rubro") return i.rubros[id] ?? "Rubro";
    if (d === "n2") return (rubro.dato ?? vista?.detalle)?.n2[id] ?? "Subrubro";
    return id < 0 ? "Personas naturales y otros" : empresas.dato ? empresas.dato[id] || "Empresa" : "…";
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
            {sujeto} {verbo} <mark>{t && actual ? pesos(t.monto) : "…"}</mark> en {nombrePeriodo(mes.periodo)}
          </h1>
          <p className={s.bajada}>
            {t && actual
              ? `${incompleto(i.meses, mes) ? `Datos hasta el ${mes.hasta} de ${nombreMes(mes)}. ` : ""}${alcance.length ? `Solo ${alcance.join(", ")}. ` : ""}Son ${entero(t.ordenes)} órdenes de compra.${
                  filtros.modo === undefined && t.monto
                    ? ` ${porcentaje(resumen?.modo.get(TRATO_DIRECTO)?.monto ?? 0, t.monto)} del monto fue por trato directo, sin licitación.`
                    : ""
                }`
              : "Sumando órdenes de compra…"}
          </p>
          <div className={s.filtros} aria-label="Filtros activos">
            {activos.map((d) => (
              <button key={d} type="button" className={s.chip} onClick={() => quitar(d)}>
                {nombreDe(d, filtros[d]!)} <span aria-hidden>×</span>
                <span className={s.oculto}>, quitar filtro</span>
              </button>
            ))}
            {activos.length > 1 && (
              <button type="button" className={s.limpiar} onClick={() => ir({})}>Quitar todos</button>
            )}
            {!activos.length && <span className={s.pista}>Toca cualquier dato para filtrar toda la página.</span>}
          </div>
        </section>

        <Evolucion indice={i} filtros={filtros} elegido={mes} alElegir={(m) => aplicar(filtros, m.periodo)} />

        {vista && (
          <Paneles
            indice={i} mes={vista.mes} filtros={vista.filtros} resumen={vista.resumen} detalle={vista.detalle}
            nombreDe={nombreDe} elegir={elegir} quitar={quitar}
          />
        )}
      </main>

      <footer className={s.pie}>
        <p>
          Fuente: <a href="https://datos-abiertos.chilecompra.cl/descargas">Datos Abiertos, Dirección ChileCompra</a>.
          Los montos incluyen impuestos. En {nombrePeriodo(mes.periodo)} dejamos fuera de los totales{" "}
          {mes.fuera.chilecompra + mes.fuera.tope} órdenes con montos erróneos (marcadas por ChileCompra:{" "}
          {mes.fuera.chilecompra}; sobre 10 veces el tope legal de su tipo de compra: {mes.fuera.tope}).
        </p>
        <p>Cada orden se cuenta en el rubro de su línea de mayor monto. No mostramos nombres de personas naturales.</p>
      </footer>
    </div>
  );
}

const nombreMes = (m: Mes) => nombrePeriodo(m.periodo).split(" ")[0];
const incompleto = (meses: Mes[], m: Mes) => m === meses[meses.length - 1];

type PanelesProps = {
  indice: Indice;
  mes: Mes;
  filtros: Filtros;
  resumen: ReturnType<typeof resumir>;
  detalle: DetalleRubro | null;
  nombreDe: (d: Dimension, id: number) => string;
  elegir: (d: Dimension, id: number) => void;
  quitar: (d: Dimension) => void;
};

function Paneles({ indice, mes, filtros, resumen, detalle, nombreDe, elegir, quitar }: PanelesProps) {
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
        <Competencia mes={mes} filtros={filtros} />
      )}
      <Compras indice={indice} mes={mes} filtros={filtros} nombreDe={nombreDe} />
    </div>
  );
}

function Vendedores({ resumen, nombreDe, elegir }: Pick<PanelesProps, "resumen" | "nombreDe" | "elegir">) {
  return (
    <section className={s.panel}>
      <h2>¿Quién vende?</h2>
      <Barras items={ordenar(resumen.emp, (id) => nombreDe("emp", id))} total={resumen.total.monto} inicial={8}
        alElegir={(id) => elegir("emp", id)} />
    </section>
  );
}

function Competencia({ mes, filtros }: Pick<PanelesProps, "mes" | "filtros">) {
  const { dato, error } = useDatos<FilaLicitacion[]>(`${mes.periodo}/licitaciones.json`);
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
            licitaciones públicas publicadas en {nombrePeriodo(mes.periodo)} que ya se adjudicaron; las que tardan más aún no están.
          </p>
          <Barras items={tramos} total={total} valor={entero} />
        </>
      )}
    </section>
  );
}

function Compras({ indice, mes, filtros, nombreDe }: Pick<PanelesProps, "indice" | "mes" | "filtros" | "nombreDe">) {
  const [cuantas, setCuantas] = useState(10);
  const completa = filtros.org !== undefined || filtros.emp !== undefined;
  const ruta =
    filtros.emp !== undefined ? `${mes.periodo}/emp/${filtros.emp % indice.grupos}.json`
    : filtros.org !== undefined ? `${mes.periodo}/org/${filtros.org}.json`
    : `${mes.periodo}/mayores.json`;
  const ordenes = useDatos<Orden[]>(ruta);
  const productos = useDatos<string[]>("productos.json");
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
          {completa ? "No hay compras con estos filtros." : "Ninguna de las 3.000 compras más grandes del mes cumple estos filtros. Elige un organismo para ver todas las suyas."}
        </p>
      ) : (
        <>
          <ul className={s.compras}>
            {filtradas.slice(0, cuantas).map((o) => (
              <li key={o[0]}>
                <a href={URL_ORDEN + encodeURIComponent(o[0])} target="_blank" rel="noopener noreferrer">
                  <span className={s.compraQue}>{productos.dato![o[8]]}</span>
                  <span className={s.compraMonto}>{pesos(o[10])}</span>
                  <span className={s.compraQuien}>
                    {nombreDe("org", o[2])} a {o[9] < 0 ? "una persona natural u otro proveedor" : nombreDe("emp", o[9])}
                  </span>
                  <span className={s.compraDato}>{o[1]} de {nombreMes(mes)}, {indice.modos[o[4]].toLowerCase()}</span>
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
