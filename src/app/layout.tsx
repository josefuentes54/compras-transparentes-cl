import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { SITIO } from "./meta";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-titulo" });
const texto = Instrument_Sans({ subsets: ["latin"], variable: "--f-texto" });

// La página responde en varias direcciones: esta es la que deben mostrar los buscadores.
export const metadata: Metadata = { metadataBase: new URL(SITIO) };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL" className={`${titulares.variable} ${texto.variable}`}>
      <body>
        {/* Todas las páginas parten por este archivo: se pide junto con el código, sin esperar a que corra. */}
        <link rel="preload" href="/data/catalogo.json" as="fetch" crossOrigin="anonymous" />
        {children}
      </body>
    </html>
  );
}
