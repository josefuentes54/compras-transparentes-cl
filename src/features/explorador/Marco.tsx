import Link from "next/link";
import { CORREO } from "./correo";
import { entero, leerPeriodo, type Indice } from "./datos";
import s from "./marco.module.css";

const SECCIONES = [
  ["compras", "Compras", "/compras"],
  ["licitaciones", "Licitaciones", "/licitaciones"],
  ["comparar", "Comparar", "/comparar"],
  ["graficos", "Gráficos", "/graficos"],
  ["postular", "Cómo postular", "/como-postular"],
  ["errores", "Errores", "/errores-en-los-datos"],
  ["ayuda", "Ayuda", "/ayuda"],
] as const;
export type Seccion = (typeof SECCIONES)[number][0];

const Enlaces = ({ activa }: { activa?: Seccion }) => (
  <ul>
    {SECCIONES.map(([clave, nombre, href]) => (
      <li key={clave}><Link href={href} aria-current={clave === activa ? "page" : undefined}>{nombre}</Link></li>
    ))}
  </ul>
);

/** La C de Compras, que también es una lupa. El mismo dibujo que `src/app/icon.svg`. */
const Logo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="var(--sol)" />
    <path d="M20.6 8.6A8.8 8.8 0 1 0 20.6 19.4L26.6 26" fill="none" stroke="var(--tinta)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Barra de arriba, igual en todas las páginas. `children`: el buscador, donde haga falta. */
export function Cabecera({ activa, children }: { activa?: Seccion; children?: React.ReactNode }) {
  return (
    <header className={s.cabecera} data-buscador={children ? true : undefined}>
      <Link href="/" className={s.marca}><Logo />Compras Transparentes</Link>
      <nav className={s.barra} aria-label="Secciones"><Enlaces activa={activa} /></nav>
      <button type="button" className={s.menu} popoverTarget="menu">Menú</button>
      <nav popover="auto" id="menu" className={s.desplegado} aria-label="Secciones"
        onClick={(e) => (e.target as HTMLElement).closest("a") && e.currentTarget.hidePopover()}>
        <Enlaces activa={activa} />
      </nav>
      {children}
    </header>
  );
}

/** Día en que se actualizaron los datos, en hora de Chile. `version` es AAAAMMDDHHMM en UTC. */
function diaDeActualizacion({ version: v }: Indice): string {
  const [anio, mes, dia, hora, minuto] = [v.slice(0, 4), v.slice(4, 6), v.slice(6, 8), v.slice(8, 10), v.slice(10, 12)].map(Number);
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", timeZone: "America/Santiago" })
    .format(Date.UTC(anio, mes - 1, dia, hora, minuto));
}

export function Pie({ indice }: { indice: Indice | null }) {
  const hasta = indice && leerPeriodo(indice.meses, indice.meses[indice.meses.length - 1].periodo.slice(0, 4)).hasta;
  return (
    <footer className={s.pie}>
      <div className={s.pieCuerpo}>
        <div>
          <p className={s.pieMarca}>Compras Transparentes</p>
          <p>Las compras del Estado de Chile, a la vista de todos.</p>
          <p className={s.pieContacto}><Link href="/contacto">Contáctanos</Link><a href={`mailto:${CORREO}`}>{CORREO}</a></p>
        </div>
        <nav aria-label="Pie de página"><Enlaces /><Link href="/organismos" prefetch={false}>Todos los organismos</Link></nav>
        <div className={s.pieDatos}>
          <h2>¿Qué datos son?</h2>
          <p>
            Órdenes de compra y licitaciones que municipalidades, hospitales, ministerios y otros organismos hacen
            por Mercado Público, desde 2007. No incluyen sueldos ni subsidios.
          </p>
          <p>
            Se obtienen de los <a href="https://datos-abiertos.chilecompra.cl/descargas">Datos Abiertos de ChileCompra</a> y se actualizan solos todos los días.
            {indice && hasta && ` Última actualización: ${diaDeActualizacion(indice)}, con las compras que ChileCompra ha publicado hasta el ${hasta}.`}
          </p>
        </div>
      </div>
      <p className={s.pieFinal}>Sitio independiente, sin relación con ChileCompra ni con el Estado.</p>
    </footer>
  );
}

/** Órdenes que no se suman por un motivo, de todos los años. */
export const contarFuera = (indice: Indice, motivo: keyof Indice["meses"][number]["fuera"]) =>
  indice.meses.reduce((a, m) => a + (m.fuera[motivo] ?? 0), 0);

export function excluidas(indice: Indice): string {
  const suma = (k: Parameters<typeof contarFuera>[1]) => entero(contarFuera(indice, k));
  const revisadas = contarFuera(indice, "revisadas") ? `${suma("revisadas")} con cantidades, precios o monedas imposibles que revisamos una por una, ` : "";
  return `${suma("chilecompra")} que ChileCompra marcó como erróneas, ${revisadas}${suma("tope")} que superan 10 veces el tope legal de su tipo de compra, ${suma("moneda")} con pesos registrados como si fueran UF o UTM y ${suma("negativo")} con montos negativos`;
}

export function Aviso({ error }: { error: boolean }) {
  return error ? (
    <div className={s.aviso} role="alert">
      <h1>No pudimos cargar los datos</h1>
      <p>Revisa tu conexión y vuelve a intentarlo.</p>
      <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
    </div>
  ) : (
    <div className={s.aviso} role="status">Cargando las compras del Estado…</div>
  );
}
