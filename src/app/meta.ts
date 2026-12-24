import type { Metadata } from "next";

export const SITIO = "https://comprastransparentes.cl";

/** Título, descripción y dirección oficial de una página. `social`: título al compartirla, si es otro. */
export function meta(ruta: string, titulo: string, descripcion: string, social = titulo): Metadata {
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: ruta },
    openGraph: {
      type: "website", locale: "es_CL", siteName: "Compras Transparentes", url: ruta, title: social, description: descripcion,
      // Al definir openGraph, la página deja de heredar la imagen de la carpeta.
      images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Mira qué compra el Estado con la plata de todos" }],
    },
    twitter: { card: "summary_large_image" },
  };
}
