import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { Suspense } from "react";
import { Explorador } from "@/features/explorador/Explorador";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-titulo" });
const texto = Instrument_Sans({ subsets: ["latin"], variable: "--f-texto" });

export const metadata: Metadata = {
  title: "En qué compra el Estado · Compras Transparentes",
  description: "Explora las órdenes de compra del Estado de Chile por rubro, región, organismo y empresa.",
  robots: { index: false },
};

export default function Page() {
  return (
    <div className={`${titulares.variable} ${texto.variable}`}>
      <Suspense>
        <Explorador />
      </Suspense>
    </div>
  );
}
