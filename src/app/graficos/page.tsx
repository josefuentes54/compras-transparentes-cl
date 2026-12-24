import { Graficos } from "@/features/explorador/Graficos";
import { meta } from "../meta";

export const metadata = meta(
  "/graficos",
  "El gasto en compras públicas de Chile, en gráficos",
  "Cuánto compra el Estado de Chile, en qué, en qué regiones y cuánto se compra por licitación, trato directo o Compra Ágil, en gráficos fáciles de entender."
);

export default function Page() {
  return <Graficos />;
}
