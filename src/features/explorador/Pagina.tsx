"use client";

import { useSearchParams } from "next/navigation";
import { Ayuda } from "./Ayuda";
import { Explorador } from "./Explorador";
import { Ficha } from "./Ficha";
import { Graficos } from "./Graficos";
import { Inicio } from "./Inicio";
import { Licitaciones } from "./Licitaciones";

/** Qué página pide la dirección. Con un período o un filtro, y nada más, es el explorador. */
export function Pagina() {
  const q = useSearchParams();
  const ficha = q.get("ficha");
  if (ficha && /^\d+$/.test(ficha)) return <Ficha key={ficha} org={Number(ficha)} pedido={q.get("anio")} />;
  switch (q.get("ver")) {
    case "licitaciones": return <Licitaciones />;
    case "graficos": return <Graficos />;
    case "ayuda": return <Ayuda />;
  }
  return q.size ? <Explorador /> : <Inicio />;
}
