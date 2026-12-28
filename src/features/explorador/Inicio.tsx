"use client";

import Link from "next/link";
import { useState } from "react";
import { Buscador } from "./Buscador";
import { CONTORNOS, MAPA_ALTO, MAPA_ANCHO } from "./contornos";
import { anioVigente, useDatos, type Indice } from "./datos";
import { enlace, enlaceFicha } from "./filtros";
import { Cabecera, Pie } from "./Marco";
import { Persona } from "./Oferentes";
import { Ritmo } from "./Ritmo";
import { useAbrir } from "./useAbrir";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

/** Organismos conocidos, para quien no sabe qué buscar. Sus números son fijos. */
const EJEMPLOS: [org: number, nombre: string, oficial?: string][] = [
  [72, "Municipalidad de Santiago"], [40, "Universidad de Chile"],
  [100, "Junaeb", "Junta Nacional de Auxilio Escolar y Becas (JUNAEB)"], [211, "Carabineros", "Dirección de Logística de Carabineros"],
];

export function Inicio() {
  const abrir = useAbrir();
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  const [pregunta, setPregunta] = useState({ texto: "", vez: 0 });
  const [buscando, setBuscando] = useState(false);
  // Son 46 mil nombres: se piden recién cuando alguien va a buscar.
  const empresas = useDatos<Record<string, string>>(buscando && indice ? `${anioVigente(indice.meses)}/empresas.json` : null);

  const preguntar = (texto: string) => {
    setBuscando(true);
    setPregunta((p) => ({ texto, vez: p.vez + 1 }));
    window.scrollTo(0, 0);
  };

  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera />
      <main>
        <section className={s.entrada}>
          <div className={s.buscar}>
            <Link href="/ayuda" className={s.oficial}>Datos oficiales de ChileCompra desde 2007, al día</Link>
            <h1>Mira qué compra el Estado con la plata de todos</h1>
            <p className={s.bajada}>
              Busca una municipalidad, un hospital, un ministerio o una empresa. Verás sus compras en gráficos fáciles de entender.
            </p>
            <Buscador key={pregunta.vez} inicial={pregunta.texto} indice={indice} empresas={empresas.dato}
              alElegir={abrir} alEnfocar={() => setBuscando(true)} />
            <p className={s.ejemplos}>
              <span>Por ejemplo:</span>
              {EJEMPLOS.map(([org, nombre, oficial]) => <Link key={org} href={enlaceFicha(org, oficial ?? nombre)}>{nombre}</Link>)}
              <Link href="/organismos" prefetch={false}>Ver todos los organismos</Link>
            </p>
          </div>
          <Ritmo indice={indice} />
          <Chile indice={indice} />
        </section>

        <div className={s.cuerpo}>
          <section className={s.temas}>
            <h2>¿Qué quieres saber?</h2>
            <ul>
              <li>
                <button type="button" onClick={() => preguntar("Municipalidad ")}>
                  <Dibujo><Monedas /></Dibujo>
                  <strong>En qué gasta mi municipalidad</strong>
                  <span>O cualquier otro organismo: qué compra, a quién y cuánto depende de pocos proveedores.</span>
                </button>
              </li>
              <li>
                <Link href="/licitaciones">
                  <Dibujo><Gente /></Dibujo>
                  <strong>Quién postula y quién gana</strong>
                  <span>Cuántas empresas compiten por cada licitación, y cuáles se la llevan.</span>
                </Link>
              </li>
              <li>
                <Link href="/graficos#formas">
                  <Dibujo><Capas /></Dibujo>
                  <strong>Cuánto se compra sin licitar</strong>
                  <span>Licitación, trato directo o Compra Ágil: qué son y cómo han cambiado.</span>
                </Link>
              </li>
              <li>
                <Link href="/compras#vende">
                  <Dibujo><Ranking /></Dibujo>
                  <strong>Quién le vende al Estado</strong>
                  <span>Las empresas que más venden y a qué organismos.</span>
                </Link>
              </li>
            </ul>
          </section>

          <section className={`${s.bloque} ${s.vender}`}>
            <div>
              <h2>¿Y si quiero venderle al Estado?</h2>
              <p className={s.texto}>
                Puede postular una empresa o una persona. Mira paso a paso cómo funciona Mercado Público y cómo se elige a quien gana.
              </p>
            </div>
            <Link href="/como-postular" className={s.boton}>Ver cómo postular</Link>
          </section>

          <section className={s.pasos}>
            <h2>Así se usa</h2>
            <ol>
              <li><strong>Busca un nombre</strong> Tu municipalidad, un hospital, una empresa o un tema, como «medicamentos».</li>
              <li><strong>Mira su ficha</strong> Un resumen de cuánto compra, en qué y a quién. Toca lo que te interese para ver el detalle.</li>
              <li><strong>Compárala y compártela</strong> <span><Link href="/comparar">Ponla al lado de otra</Link>, o envía su enlace por WhatsApp.</span></li>
            </ol>
          </section>
        </div>
      </main>
      <Pie indice={indice} />
    </div>
  );
}

/** El país acostado, con el norte a la izquierda. Cada región lleva a sus compras. */
function Chile({ indice }: { indice: Indice | null }) {
  const abrir = useAbrir();
  const [vista, setVista] = useState<number | null>(null);
  return (
    <div className={s.chile}>
      <select aria-label="Elige tu región" disabled={!indice} value={vista ?? ""} onChange={(ev) => abrir("region", Number(ev.target.value))}>
        <option value="" disabled>O elige tu región</option>
        {CONTORNOS.map((_, id) => <option key={id} value={id}>{indice?.regiones[id]}</option>)}
      </select>
      <svg viewBox={`0 0 ${MAPA_ALTO} ${MAPA_ANCHO}`} role="group" aria-label="Regiones, de norte a sur" onPointerLeave={() => setVista(null)}>
        <g transform={`translate(0 ${MAPA_ANCHO}) rotate(-90)`}>
          {CONTORNOS.map((d, id) => (
            <Link key={id} href={enlace({ region: id }, null)} aria-label={indice?.regiones[id] ?? "Región"}
              onPointerEnter={() => setVista(id)} onFocus={() => setVista(id)} onBlur={() => setVista(null)}>
              <path d={d} />
            </Link>
          ))}
        </g>
      </svg>
    </div>
  );
}

const Dibujo = ({ children }: { children: React.ReactNode }) => (
  <svg className={s.dibujo} viewBox="0 0 240 110" aria-hidden>{children}</svg>
);

const Monedas = () => Array.from({ length: 40 }, (_, i) => (
  <circle key={i} cx={21 + (i % 10) * 22} cy={22 + Math.floor(i / 10) * 22} r={8.5} data-tono={i < 14 ? "fuerte" : i < 21 ? "medio" : "vacio"} />
));

const Gente = () => [0, 1, 2, 3, 4].map((i) => (
  <svg key={i} x={16 + i * 43} y={i === 2 ? 14 : 34} width={36} height={i === 2 ? 82 : 62} viewBox="0 0 20 24"
    preserveAspectRatio="xMidYMax meet" data-tono={i === 2 ? "sol" : "medio"}><Persona /></svg>
));

const Capas = () => (
  <>
    <path data-tono="medio" d="M10 14H230V100H10Z" />
    <path data-tono="sol" d="M10 30L65 40 120 26 175 46 230 34V100H10Z" />
    <path data-tono="fuerte" d="M10 58L65 68 120 74 175 60 230 50V100H10Z" />
  </>
);

const Ranking = () => [210, 150, 104, 66].map((ancho, i) => (
  <rect key={i} x={12} y={14 + i * 22} width={ancho} height={15} rx={4} data-tono={i ? "medio" : "fuerte"} />
));
