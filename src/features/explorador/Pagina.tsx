"use client";

import { useSearchParams } from "next/navigation";
import { Explorador } from "./Explorador";
import { Inicio } from "./Inicio";

/** Sin nada en la dirección se ve la portada; con un período o un filtro, el explorador. */
export function Pagina() {
  return useSearchParams().size ? <Explorador /> : <Inicio />;
}
