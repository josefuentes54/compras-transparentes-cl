"use client";

import Link from "next/link";
import { Suspense, useSyncExternalStore } from "react";
import { FichaConAnio } from "./Ficha";
import { Cabecera, Pie } from "./Marco";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

const sinCambios = () => () => {};

/** Los organismos nuevos, o que cambiaron de nombre, aún no tienen página armada: su ficha se muestra desde aquí. */
export function NoEncontrada() {
  const ruta = useSyncExternalStore(sinCambios, () => window.location.pathname, () => null);
  const org = ruta?.match(/^\/organismo\/(\d+)(-|\/|$)/)?.[1];
  if (org) return <Suspense><FichaConAnio org={Number(org)} /></Suspense>;
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera />
      <main className={s.cuerpo}>
        {ruta !== null && (
          <div className={s.titular}>
            <h1>No encontramos esta página</h1>
            <p>Puede que la dirección esté incompleta. <Link href="/">Ir al inicio</Link></p>
          </div>
        )}
      </main>
      <Pie indice={null} />
    </div>
  );
}
