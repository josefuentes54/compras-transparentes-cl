import { Organismos } from "@/features/explorador/Organismos";
import { entero, NOMBRES_SECTORES } from "@/features/explorador/texto";
import { meta } from "../meta";
import { FICHAS } from "../organismo/fichas";

export const metadata = meta(
  "/organismos",
  "Todos los organismos del Estado que compran, por sector",
  `Municipalidades, hospitales, ministerios y universidades: los ${entero(FICHAS.length)} organismos que compran por Mercado Público, cada uno con su ficha de compras.`
);

const SECTORES = NOMBRES_SECTORES.map((nombre) => ({
  nombre,
  organismos: FICHAS.filter((f) => f.sector === nombre)
    .map((f): [number, string] => [f.org, f.nombre])
    .sort((a, b) => a[1].localeCompare(b[1], "es")),
}));

export default function Page() {
  return <Organismos sectores={SECTORES} />;
}
