import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-titulo" });
const texto = Instrument_Sans({ subsets: ["latin"], variable: "--f-texto" });

export const metadata: Metadata = {
  // La página responde en varias direcciones: esta es la que deben mostrar los buscadores.
  metadataBase: new URL("https://comprastransparentes.cl"),
  alternates: { canonical: "/" },
  title: "Compras Transparentes: en qué compra el Estado de Chile",
  description:
    "Explora las órdenes de compra del Estado de Chile por rubro, región, organismo y empresa, con los datos abiertos de ChileCompra.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL" className={`${titulares.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
