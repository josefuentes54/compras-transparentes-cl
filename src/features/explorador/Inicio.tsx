import Link from "next/link";
import { useMemo, useState } from "react";
import { Barras } from "./Barras";
import { Buscador } from "./Buscador";
import { entero, leerPeriodo, pesos, useDatos, type Dimension, type FilaSerie, type Indice } from "./datos";
import { aplicar, enlace } from "./filtros";
import { Formas } from "./Formas";
import { FORMAS_EXPLICADAS, PALABRAS, Termino } from "./Glosario";
import { Mapa } from "./Mapa";
import { Oferentes } from "./Oferentes";
import { Pie } from "./Pie";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

/** Con menos meses que esto, el año en curso todavía no dice mucho: se muestra el anterior. */
const MESES_MINIMOS = 3;

export function Inicio() {
  const indice = useDatos<Indice>("catalogo.json");
  const anual = useDatos<FilaSerie[]>("anual/global.json");
  if (indice.error || anual.error) {
    return (
      <div className={e.raiz}>
        <div className={e.aviso} role="alert">
          <h1>No pudimos cargar los datos</h1>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" className={e.mas} onClick={() => window.location.reload()}>Reintentar</button>
        </div>
      </div>
    );
  }
  if (!indice.dato || !anual.dato) {
    return <div className={e.raiz}><div className={e.aviso} role="status">Cargando las compras del Estado…</div></div>;
  }
  return <Portada indice={indice.dato} filas={anual.dato} />;
}

function Portada({ indice, filas }: { indice: Indice; filas: FilaSerie[] }) {
  const ultimo = indice.meses[indice.meses.length - 1].periodo;
  const enCurso = Number(ultimo.slice(0, 4));
  const parcial = Number(ultimo.slice(5)) >= MESES_MINIMOS;
  const anio = parcial ? enCurso : enCurso - 1;
  const clave = String(anio);
  const periodo = leerPeriodo(indice.meses, clave);

  const [pregunta, setPregunta] = useState({ texto: "", vez: 0 });
  const [buscando, setBuscando] = useState(false);
  // Son 46 mil nombres: se piden recién cuando alguien va a buscar.
  const empresas = useDatos<Record<string, string>>(buscando ? `${clave}/empresas.json` : null);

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

  const abrir = (dim: Dimension, id: number) => {
    aplicar({ [dim]: id }, clave);
    window.scrollTo(0, 0);
  };
  const preguntar = (texto: string) => {
    setBuscando(true);
    setPregunta((p) => ({ texto, vez: p.vez + 1 }));
  };

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <header className={e.cabecera}>
        <Link href="/" className={e.marca}>Compras Transparentes</Link>
        <Link href={enlace({}, clave)} className={s.explorar}>Explorar todo</Link>
      </header>

      <main>
        <section className={s.entrada}>
          <h1>¿En qué compra el Estado de Chile?</h1>
          <Buscador key={pregunta.vez} inicial={pregunta.texto} indice={indice} empresas={empresas.dato}
            alElegir={abrir} alEnfocar={() => setBuscando(true)} />
          <ul className={s.preguntas}>
            <li><button type="button" onClick={() => preguntar("Municipalidad ")}>¿En qué gasta mi municipalidad?</button></li>
            <li><button type="button" onClick={() => preguntar("Hospital ")}>¿Qué compra mi hospital?</button></li>
            <li><Link href={`${enlace({}, clave)}#vende`}>¿Quién le vende al Estado?</Link></li>
          </ul>
        </section>

        <div className={s.cuerpo}>
          <p className={s.resumen}>
            En {anio}{periodo.hasta && `, hasta el ${periodo.hasta}`}, el Estado compró <strong>{pesos(monto)}</strong>.
            Son unos <strong>{pesos(porDia)} al día</strong>, en {entero(ordenes)}{" "}
            <Termino nombre="órdenes de compra" texto={PALABRAS[0][1]} />.
          </p>

          <Formas indice={indice} filas={filas} anio={anio} />
          <Oferentes anio={anio} parcial={parcial} />
          <Mapa indice={indice} filas={filas} anio={anio} />

          <section className={s.bloque}>
            <h2>De cada $1.000, ${Math.round((rubros[0].monto / monto) * 1000)} van a {rubros[0].nombre.toLowerCase()}</h2>
            <p className={s.texto}>Los rubros en que más se gastó en {anio}. Toca uno para ver quién lo compra y quién lo vende.</p>
            <Barras items={rubros.slice(0, 6)} total={monto} alElegir={(id) => abrir("rubro", id)} />
          </section>

          <section className={`${s.bloque} ${s.leer}`}>
            <div>
              <h2>Antes de sacar conclusiones</h2>
              <ul>
                <li>Un trato directo o una licitación con un solo oferente no son, por sí mismos, una irregularidad.</li>
                <li>Una orden puede cubrir varios años, como la construcción de un hospital, y se suma entera cuando se emite.</li>
                <li>Son pesos de cada año, sin ajustar por inflación: parte del alza se debe a los precios.</li>
                <li>Solo están las compras hechas por Mercado Público. No incluyen sueldos, subsidios ni otros gastos del Estado.</li>
              </ul>
            </div>
            <div>
              <h2>Las palabras difíciles</h2>
              {[...indice.modos.slice(0, 4).map((m, i) => [m, FORMAS_EXPLICADAS[i]]), ...PALABRAS].map(([nombre, texto]) => (
                <details key={nombre}><summary>{nombre}</summary><p>{texto}</p></details>
              ))}
            </div>
          </section>

          <p className={s.cierre}>
            <Link href={enlace({}, clave)} className={s.boton}>Explorar todas las compras, de {indice.meses[0].periodo.slice(0, 4)} a {enCurso}</Link>
          </p>
        </div>
      </main>
      <Pie periodo={periodo} />
    </div>
  );
}
