import { useRouter } from "next/navigation";
import type { Dimension } from "./datos";
import { enlace, enlaceFicha } from "./filtros";

/** Lo que se abre al elegir en el buscador: un organismo tiene ficha; lo demás se ve en el explorador. */
export function useAbrir() {
  const router = useRouter();
  return (d: Dimension, id: number, nombre = "") => router.push(d === "org" ? enlaceFicha(id, nombre) : enlace({ [d]: id }, null));
}
