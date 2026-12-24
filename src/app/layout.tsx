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
  // La imagen es opengraph-image.png, en esta carpeta.
  openGraph: {
    type: "website",
    locale: "es_CL",
    siteName: "Compras Transparentes",
    title: "Mira qué compra el Estado con la plata de todos",
    description: "Busca tu municipalidad, un hospital o una empresa y mira sus compras en gráficos fáciles de entender.",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL" className={`${titulares.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
