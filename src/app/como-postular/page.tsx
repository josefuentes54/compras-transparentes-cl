import { Postular } from "@/features/explorador/Postular";
import { meta } from "../meta";

export const metadata = meta(
  "/como-postular",
  "Cómo postular en Mercado Público, paso a paso",
  "Cómo venderle al Estado de Chile: inscripción, Compra Ágil, licitación pública, convenio marco y trato directo, y cómo se elige a quien gana."
);

export default function Page() {
  return <Postular />;
}
