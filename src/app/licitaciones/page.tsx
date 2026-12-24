import { Licitaciones } from "@/features/explorador/Licitaciones";
import { meta } from "../meta";

export const metadata = meta(
  "/licitaciones",
  "Licitaciones públicas en Chile: quién postula y quién gana",
  "Cuántas empresas compiten en las licitaciones públicas de Chile, cuáles postulan más y cuáles ganan, con los datos oficiales de ChileCompra."
);

export default function Page() {
  return <Licitaciones />;
}
