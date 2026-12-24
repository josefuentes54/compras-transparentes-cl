import { Suspense } from "react";
import { Explorador, PortadaCompras } from "@/features/explorador/Explorador";
import { meta } from "../meta";

export const metadata = meta(
  "/compras",
  "Compras del Estado de Chile por rubro, región y empresa",
  "Explora las órdenes de compra del Estado desde 2007 por rubro, región, organismo y empresa, con los datos oficiales de ChileCompra."
);

export default function Page() {
  return <Suspense fallback={<PortadaCompras />}><Explorador /></Suspense>;
}
