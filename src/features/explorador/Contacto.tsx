"use client";

import { useState, type FormEvent } from "react";
import { CORREO } from "./correo";
import { useDatos, type Indice } from "./datos";
import { Cabecera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";
import c from "./contacto.module.css";

const FALLA = `No pudimos enviar tu mensaje. Inténtalo de nuevo o escríbenos a ${CORREO}.`;

export function Contacto() {
  const { dato: indice } = useDatos<Indice>("catalogo.json");
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>Contacto</h1>
          <p>¿Encontraste un error, tienes una duda o una idea para la página? Escríbenos.</p>
        </div>
        <section className={`${s.bloque} ${c.contacto}`}>
          <Formulario />
          <div className={c.otros}>
            <h2>También por correo</h2>
            <p><a href={`mailto:${CORREO}`}>{CORREO}</a></p>
            <h2>¿Es sobre una compra?</h2>
            <p>No somos ChileCompra ni un organismo del Estado: no recibimos cotizaciones, postulaciones ni reclamos.
              Para eso, entra a <a href="https://www.mercadopublico.cl/">Mercado Público</a>.</p>
          </div>
        </section>
      </main>
      <Pie indice={indice} />
    </div>
  );
}

function Formulario() {
  const [estado, setEstado] = useState<"listo" | "enviando" | "enviado">("listo");
  const [error, setError] = useState("");

  async function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const datos = Object.fromEntries(new FormData(ev.currentTarget));
    setEstado("enviando");
    setError("");
    try {
      const r = await fetch("/api/contacto", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
      });
      if (r.ok) return setEstado("enviado");
      const { error } = (await r.json()) as { error?: string };
      setError(error ?? FALLA);
    } catch {
      setError(FALLA);
    }
    setEstado("listo");
  }

  if (estado === "enviado") {
    return (
      <div className={c.enviado} role="status">
        <h2>Mensaje enviado</h2>
        <p>Gracias por escribir. Te responderemos al correo que dejaste.</p>
      </div>
    );
  }
  return (
    <form className={c.formulario} method="post" onSubmit={enviar}>
      <label>Tu nombre (opcional)<input name="nombre" autoComplete="name" maxLength={100} /></label>
      <label>Tu correo<input name="correo" type="email" autoComplete="email" required maxLength={160} /></label>
      <label>Mensaje<textarea name="mensaje" rows={6} required minLength={10} maxLength={4000} /></label>
      <label className={c.trampa} aria-hidden>No llenar<input name="sitio" tabIndex={-1} autoComplete="off" /></label>
      <p className={c.nota}>Usamos tu nombre y tu correo solo para responderte.</p>
      {error && <p className={c.error} role="alert">{error}</p>}
      <button type="submit" className={s.boton} disabled={estado === "enviando"}>{estado === "enviando" ? "Enviando…" : "Enviar mensaje"}</button>
    </form>
  );
}
