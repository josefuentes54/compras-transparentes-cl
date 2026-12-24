"use client";

import { anioVigente, leerPeriodo, useDatos, type Indice } from "./datos";
import { Aviso, Cabecera, Pie } from "./Marco";
import { Oferentes } from "./Oferentes";
import { PanelPostulantes } from "./Postulantes";
import e from "./explorador.module.css";
import s from "./inicio.module.css";

export function Licitaciones() {
  const { dato: indice, error } = useDatos<Indice>("catalogo.json");
  const anio = indice && anioVigente(indice.meses);
  return (
    <div className={`${e.raiz} ${s.inicio}`}>
      <Cabecera activa="licitaciones" />
      <main className={s.cuerpo}>
        <div className={s.titular}>
          <h1>¿Quién postula y quién gana?</h1>
          <p>
            En una licitación pública, el organismo publica lo que necesita, las empresas presentan sus ofertas y se elige a una o más.
            Aquí ves cuántas compiten y cuáles ganan.
          </p>
        </div>
        {!indice || !anio ? <Aviso error={error} /> : (
          <>
            <Oferentes anio={anio} parcial={leerPeriodo(indice.meses, String(anio)).hasta !== null} />
            <PanelPostulantes ruta={`${anio}/postula/global.json`} anio={String(anio)} />
          </>
        )}
      </main>
      <Pie indice={indice} />
    </div>
  );
}
