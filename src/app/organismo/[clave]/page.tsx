import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Ficha, FichaConAnio } from "@/features/explorador/Ficha";
import { meta } from "../../meta";
import { FICHAS } from "../fichas";

type Props = { params: Promise<{ clave: string }> };

const POR_CLAVE = new Map(FICHAS.map((f) => [f.clave, f]));

export const dynamicParams = false;
export const generateStaticParams = () => FICHAS.map(({ clave }) => ({ clave }));

export async function generateMetadata({ params }: Props) {
  const ficha = POR_CLAVE.get((await params).clave);
  if (!ficha) return {};
  return meta(`/organismo/${ficha.clave}`, `${ficha.nombre}: qué compra y a quién`, `${ficha.texto} Mira sus compras y sus proveedores desde 2007, en gráficos.`);
}

export default async function Page({ params }: Props) {
  const ficha = POR_CLAVE.get((await params).clave);
  if (!ficha) notFound();
  const datos = { org: ficha.org, previa: { nombre: ficha.nombre, sector: ficha.sector, texto: ficha.texto } };
  return <Suspense key={ficha.org} fallback={<Ficha {...datos} pedido={null} />}><FichaConAnio {...datos} /></Suspense>;
}
