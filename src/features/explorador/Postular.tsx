"use client";

import Link from "next/link";
import { useState } from "react";
import { useDatos, type Indice } from "./datos";
import { Cabecera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";
import p from "./postular.module.css";

type Paso = { quien: "Tú" | "El organismo" | "ChileCompra"; titulo: string; texto: string };
type Forma = { nombre: string; resumen: string; pasos: Paso[]; clave: string };

/** Revisado en diciembre de 2026 con las fuentes que se listan al final de la página. */
const FORMAS: Forma[] = [
  {
    nombre: "Compra Ágil",
    resumen: "Para compras de hasta 100 UTM, cerca de $7 millones. Suele ser la forma más simple de partir.",
    pasos: [
      { quien: "El organismo", titulo: "Pide cotizaciones", texto: "Publica qué necesita y da al menos 24 horas para responder." },
      { quien: "Tú", titulo: "Cotizas", texto: "Respondes en Mercado Público con tu precio y lo que ofreces." },
      { quien: "El organismo", titulo: "Compara y elige", texto: "Si no escoge la más barata, tiene que explicar por qué." },
      { quien: "El organismo", titulo: "Emite la orden", texto: "La orden de compra es el encargo formal." },
      { quien: "Tú", titulo: "Aceptas y entregas", texto: "Aceptas la orden, entregas y envías la factura." },
    ],
    clave: "El primer llamado es solo para empresas de menor tamaño: micro, pequeñas y medianas. Una persona natural también cuenta si tributa en primera categoría. Si nadie de ese grupo cotiza, el organismo puede abrirlo a todos.",
  },
  {
    nombre: "Licitación pública",
    resumen: "Un concurso abierto. Es la regla general, y obligatoria sobre 1.000 UTM, con algunas excepciones.",
    pasos: [
      { quien: "El organismo", titulo: "Publica las bases", texto: "Dicen qué necesita, los plazos, los documentos y cómo dará puntaje." },
      { quien: "Tú", titulo: "Lees y preguntas", texto: "Hay un foro para las dudas. Las respuestas quedan a la vista de todos." },
      { quien: "Tú", titulo: "Envías tu oferta", texto: "Por Mercado Público, con todos los documentos y antes del cierre." },
      { quien: "El organismo", titulo: "Evalúa", texto: "Sobre 1.000 UTM lo hace una comisión de al menos tres funcionarios." },
      { quien: "El organismo", titulo: "Adjudica", texto: "Gana la oferta más conveniente según las bases, no siempre la más barata." },
      { quien: "Tú", titulo: "Cumples y entregas", texto: "Con una orden de compra y, si las bases lo piden, un contrato." },
    ],
    clave: "Sobre 1.000 UTM te pedirán una garantía de que cumplirás el contrato. Dos o más empresas de menor tamaño pueden unirse y presentar una sola oferta.",
  },
  {
    nombre: "Convenio marco",
    resumen: "Un catálogo de productos y servicios de uso frecuente. Primero se gana un lugar; después llegan las compras.",
    pasos: [
      { quien: "ChileCompra", titulo: "Licita el catálogo", texto: "Abre un concurso para un tipo de producto o servicio." },
      { quien: "Tú", titulo: "Envías tu oferta", texto: "Según las bases de ese convenio." },
      { quien: "ChileCompra", titulo: "Adjudica y habilita", texto: "Si ganas, entregas tus documentos y entras a la tienda electrónica." },
      { quien: "El organismo", titulo: "Compra del catálogo", texto: "Elige entre los productos publicados y te envía una orden." },
      { quien: "Tú", titulo: "Entregas", texto: "En las condiciones que comprometiste en el convenio." },
    ],
    clave: "Solo se puede entrar cuando ChileCompra abre la licitación de ese convenio. Estar en el catálogo no asegura ventas.",
  },
  {
    nombre: "Trato directo",
    resumen: "El organismo contrata a un proveedor sin licitar. Es una excepción: no se postula como en las otras.",
    pasos: [
      { quien: "El organismo", titulo: "Ve si corresponde", texto: "Solo vale en casos que fija la ley, como una urgencia o un proveedor único." },
      { quien: "El organismo", titulo: "Pide cotización", texto: "Contacta a quien puede resolver lo que necesita." },
      { quien: "Tú", titulo: "Respondes", texto: "Con tu cotización, en Mercado Público." },
      { quien: "El organismo", titulo: "Lo justifica", texto: "Dicta una resolución con los motivos y emite la orden." },
      { quien: "Tú", titulo: "Aceptas y entregas", texto: "Igual que en cualquier otra compra." },
    ],
    clave: "Un trato directo no es, por sí mismo, una irregularidad. Pero el organismo siempre tiene que explicar por qué no licitó.",
  },
];

const DUDAS: [string, string][] = [
  ["¿Puede postular una persona natural?", "Sí. Pueden inscribirse personas y empresas, chilenas o extranjeras. Una persona natural entra con su ClaveÚnica y necesita tener inicio de actividades en el Servicio de Impuestos Internos."],
  ["¿Cuánto cuesta?", "Inscribirse en Mercado Público es gratis. Acreditarse en el Registro de Proveedores tiene una tarifa que depende del tamaño de la empresa. Revisa el valor vigente en Mercado Público antes de pagar."],
  ["¿Qué significa estar «hábil»?", "Que cumples los requisitos para contratar con el Estado. Se pierde, por ejemplo, por ciertas condenas, por prácticas antisindicales o por deudas tributarias importantes sin convenio de pago."],
  ["¿Siempre gana el precio más bajo?", "No. En una licitación cada criterio tiene un puntaje que está en las bases: además del precio, suelen contar la experiencia o el plazo de entrega. Por eso conviene leerlas antes de ofertar."],
  ["¿Cuándo pagan?", "La regla general es 30 días corridos desde que el organismo recibe la factura. Las bases o el contrato pueden fijar hasta 60, si lo justifican."],
  ["¿Todo el Estado compra por aquí?", "Casi todo: ministerios, servicios públicos, hospitales, municipalidades, universidades estatales y Fuerzas Armadas y de Orden. Desde diciembre de 2024 también el Congreso, el Poder Judicial y las corporaciones municipales. Las empresas públicas creadas por ley tienen sus propias reglas de compra."],
];

const FUENTES: [string, string][] = [
  ["Cómo vender al Estado", "https://www.chilecompra.gob.cl/como-vender-al-estado/"],
  ["Registro de Proveedores", "https://www.chilecompra.gob.cl/registro-de-proveedores/"],
  ["Compra Ágil", "https://www.chilecompra.gob.cl/compra-agil-proveedor/"],
  ["Licitaciones", "https://www.chilecompra.gob.cl/licitacion-proveedor/"],
  ["Convenio marco", "https://www.chilecompra.gob.cl/convenio-marco-proveedor/"],
  ["Trato directo", "https://www.chilecompra.gob.cl/trato-directo-proveedor/"],
  ["Reglamento de compras", "https://www.bcn.cl/leychile/navegar?idNorma=1209290"],
  ["Ley de pago a 30 días", "https://www.bcn.cl/leychile/navegar?idNorma=1127890"],
];

export function Postular() {
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  const [elegida, setElegida] = useState(0);
  const forma = FORMAS[elegida];
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="postular" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Cómo venderle al Estado</h1>
          <p>
            Mercado Público es el sitio donde los organismos del Estado publican lo que necesitan comprar, y donde personas
            y empresas ofrecen venderlo. Lo administra ChileCompra, un servicio del Ministerio de Hacienda.
          </p>
        </div>

        <section className={s.bloque}>
          <h2>Primero, inscríbete</h2>
          <ol className={p.requisitos}>
            <li><strong>Inicia actividades</strong> En el Servicio de Impuestos Internos, como persona o como empresa.</li>
            <li><strong>Crea tu cuenta</strong> En mercadopublico.cl, con tu ClaveÚnica. Es gratis.</li>
            <li><strong>Queda «hábil»</strong> En el Registro de Proveedores. Es obligatorio para participar y tiene un costo según tu tamaño.</li>
          </ol>
          <a className={s.boton} href="https://www.mercadopublico.cl">Ir a Mercado Público</a>
        </section>

        <section className={s.bloque}>
          <h2>Después, elige cómo participar</h2>
          <div className={p.formas} role="group" aria-label="Forma de compra">
            {FORMAS.map((f, i) => (
              <button key={f.nombre} type="button" aria-pressed={i === elegida} onClick={() => setElegida(i)}>{f.nombre}</button>
            ))}
          </div>
          <div aria-live="polite">
            <p className={s.texto}>{forma.resumen}</p>
            <ol key={elegida} className={p.flujo} style={{ "--pasos": forma.pasos.length } as React.CSSProperties}>
              {forma.pasos.map((paso) => (
                <li key={paso.titulo} data-tuyo={paso.quien === "Tú" || undefined}>
                  <div>
                    <span className={p.quien}>{paso.quien}</span>
                    <strong>{paso.titulo}</strong>
                    <p>{paso.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className={p.clave}>{forma.clave}</p>
          </div>
        </section>

        <section className={`${s.bloque} ${s.leer}`}>
          <div>
            <h2>Dudas frecuentes</h2>
            {DUDAS.map(([duda, texto]) => <details key={duda}><summary>{duda}</summary><p>{texto}</p></details>)}
          </div>
          <div>
            <h2>Antes de ofertar, mira los datos</h2>
            <ul>
              <li><Link href="/compras">Quién compra lo que vendes</Link>, cuánto gasta y a qué empresas.</li>
              <li><Link href="/licitaciones">Cuántos compiten</Link> por cada licitación.</li>
              <li>Aquí solo ves compras ya hechas. Las oportunidades abiertas y las ofertas están en Mercado Público.</li>
            </ul>
          </div>
        </section>

        <p className={s.fuente}>
          Es una guía general, revisada en diciembre de 2026: siempre mandan las bases de cada compra. Fuentes oficiales:{" "}
          {FUENTES.map(([nombre, url], i) => <span key={url}>{i > 0 && ", "}<a href={url}>{nombre}</a></span>)}.
        </p>
      </main>
      <Pie indice={indice} />
    </div>
  );
}
