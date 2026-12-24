"use client";

import { useSearchParams } from "next/navigation";
import { Ayuda } from "./Ayuda";
import { Comparador } from "./Comparador";
import { Explorador } from "./Explorador";
import { Ficha } from "./Ficha";
import { Graficos } from "./Graficos";
import { Inicio } from "./Inicio";
import { Licitaciones } from "./Licitaciones";
import { Postular } from "./Postular";

/** Qué página pide la dirección. Con un período o un filtro, y nada más, es el explorador. */
export function Pagina() {
  const q = useSearchParams();
  const ficha = q.get("ficha");
  if (ficha && /^\d+$/.test(ficha)) return <Ficha key={ficha} org={Number(ficha)} pedido={q.get("anio")} />;
  const comparar = q.get("comparar");
  if (comparar !== null) return <Comparador pedido={comparar} anioPedido={q.get("anio")} />;
  switch (q.get("ver")) {
    case "licitaciones": return <Licitaciones />;
    case "graficos": return <Graficos />;
    case "postular": return <Postular />;
    case "ayuda": return <Ayuda />;
  }
  return q.size ? <Explorador /> : <Inicio />;
}
