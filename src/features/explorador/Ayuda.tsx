"use client";

import Link from "next/link";
import { FORMAS_EXPLICADAS, PALABRAS } from "./Glosario";
import { useDatos, type Indice } from "./datos";
import { Cabecera, excluidas, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

const FORMAS = ["Licitación pública", "Trato directo", "Compra Ágil", "Convenio marco"];

export function Ayuda() {
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="ayuda" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Cómo leer los datos</h1>
          <p>Lo que conviene saber para no equivocarse al mirar una cifra.</p>
        </div>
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
            {[...FORMAS.map((m, i) => [m, FORMAS_EXPLICADAS[i]]), ...PALABRAS].map(([nombre, texto]) => (
              <details key={nombre}><summary>{nombre}</summary><p>{texto}</p></details>
            ))}
          </div>
        </section>
        <section className={`${s.bloque} ${s.leer}`}>
          <div>
            <h2>De dónde salen</h2>
            <ul>
              <li>De los <a href="https://datos-abiertos.chilecompra.cl/descargas">Datos Abiertos de ChileCompra</a>. Los revisamos cada día.</li>
              <li>Los montos están en pesos chilenos e incluyen impuestos. Mil millones son mil veces un millón, y un billón es un millón de millones.</li>
              <li>Cada orden se cuenta en el rubro de su línea de mayor monto.</li>
              <li>No mostramos nombres de personas naturales. Si el archivo oficial trae uno en lugar del nombre de la empresa, tampoco.</li>
            </ul>
          </div>
          <div>
            <h2>Lo que no sumamos</h2>
            <p>{indice ? `Dejamos fuera las órdenes con montos evidentemente equivocados: ${excluidas(indice)}.` : "Dejamos fuera las órdenes con montos evidentemente equivocados."}</p>
            <p>
              Las que revisamos una por una están en{" "}
              <a href="https://github.com/josefuentes54/compras-transparentes-cl/blob/main/scripts/ordenes_mal_cargadas.csv">esta lista pública</a>.
              Si ves otra, <Link href="/contacto">escríbenos</Link>.
            </p>
            <h2>Lo que falta en el archivo</h2>
            <p>
              Los totales de 2024 calzan con los que{" "}
              <a href="https://www.chilecompra.gob.cl/2025/06/montos-transados-en-la-plataforma-mercado-publico-superaron-los-us-17-643-millones-en-2024/">informó ChileCompra</a>{" "}
              en salud, municipalidades y gobierno central, con menos de 1% de diferencia. En Obras Públicas el archivo trae
              cerca de la mitad, casi todo por la Dirección General de Obras Públicas. En 2025 trae aún menos: cerca de un cuarto.
            </p>
            <p>
              En trato directo, <a href="https://www.chilecompra.gob.cl/2026/02/obras-publicas-y-salud-impulsan-dinamismo-de-las-compras-publicas-con-fuerte-retroceso-del-trato-directo/">ChileCompra informó</a> 12,8%
              del monto de 2025 y aquí verás cerca de 12%: usamos la forma de compra que el archivo marca en cada orden.
            </p>
            <p>Faltan las licitaciones de abril de 2014: el archivo oficial de ese mes repite las de marzo.</p>
          </div>
        </section>
      </main>
      <Pie indice={indice} />
    </div>
  );
}
