import { Suspense } from "react";
import { Comparador, ComparadorPedido } from "@/features/explorador/Comparador";
import { meta } from "../meta";

export const metadata = meta(
  "/comparar",
  "Compara las compras de dos municipalidades u organismos",
  "Pon dos municipalidades, hospitales o servicios lado a lado: cuánto compran, en qué, cómo y cuánto gastan por habitante."
);

export default function Page() {
  return <Suspense fallback={<Comparador pedido="" anioPedido={null} />}><ComparadorPedido /></Suspense>;
}
