import { Ayuda } from "@/features/explorador/Ayuda";
import { meta } from "../meta";

export const metadata = meta(
  "/ayuda",
  "Cómo leer los datos de compras públicas",
  "Qué es una licitación, un trato directo o una Compra Ágil, de dónde salen los datos de compras públicas y qué conviene saber antes de sacar conclusiones."
);

export default function Page() {
  return <Ayuda />;
}
