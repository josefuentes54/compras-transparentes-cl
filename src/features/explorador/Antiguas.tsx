"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { DIMENSIONES, useDatos, type Indice } from "./datos";
import { enlaceFicha } from "./filtros";
import { Aviso } from "./Marco";
import s from "./marco.module.css";

const SECCIONES: Record<string, string> = {
  compras: "/compras", licitaciones: "/licitaciones", graficos: "/graficos", postular: "/como-postular", ayuda: "/ayuda",
};

/** Hasta diciembre de 2026 todo vivía en la portada (/?ficha=69, /?ver=ayuda, /?org=5): esos enlaces siguen compartidos. */
export function Antiguas() {
  const q = useSearchParams();
  const router = useRouter();
  const anio = q.get("anio");
  const ficha = /^\d+$/.test(q.get("ficha") ?? "") ? Number(q.get("ficha")) : null;
  const { dato: indice, error } = useDatos<Indice>(ficha === null ? null : "catalogo.json");

  let destino: string | null = null;
  if (ficha !== null) {
    if (indice || error) destino = enlaceFicha(ficha, indice?.organismos[ficha]?.[0] ?? "", Number(anio) || undefined);
  } else if (q.has("comparar")) {
    destino = `/comparar?organismos=${encodeURIComponent(q.get("comparar")!)}${anio ? `&anio=${encodeURIComponent(anio)}` : ""}`;
  } else if (q.has("ver")) destino = SECCIONES[q.get("ver")!] ?? null;
  // Otros parámetros, como los que agregan las redes sociales, no cambian la portada.
  else if (["anio", "mes", ...DIMENSIONES].some((d) => q.has(d))) destino = `/compras?${q}`;

  useEffect(() => {
    if (destino) router.replace(destino + window.location.hash);
  }, [destino, router]);

  return destino || ficha !== null ? <div className={s.cambio}><Aviso error={false} /></div> : null;
}
