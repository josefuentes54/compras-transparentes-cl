import { Contacto } from "@/features/explorador/Contacto";
import { meta } from "../meta";

export const metadata = meta(
  "/contacto",
  "Contacto: Compras Transparentes",
  "Escríbenos si encontraste un error, tienes una duda o una idea para Compras Transparentes."
);

export default function Page() {
  return <Contacto />;
}
