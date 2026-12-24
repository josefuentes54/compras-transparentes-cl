import { Suspense } from "react";
import { Antiguas } from "@/features/explorador/Antiguas";
import { Inicio } from "@/features/explorador/Inicio";
import { meta } from "./meta";

export const metadata = meta(
  "/",
  "Compras Transparentes: en qué compra el Estado de Chile",
  "Busca tu municipalidad, un hospital o una empresa y mira sus compras en gráficos fáciles de entender, con los datos oficiales de ChileCompra desde 2007.",
  "Mira qué compra el Estado con la plata de todos"
);

export default function Page() {
  return (
    <>
      <Suspense><Antiguas /></Suspense>
      <Inicio />
    </>
  );
}
