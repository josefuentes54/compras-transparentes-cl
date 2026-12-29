import type { MetadataRoute } from "next";
import { SITIO } from "./meta";
import { FICHAS } from "./organismo/fichas";

export const dynamic = "force-static";

const SECCIONES = ["", "/compras", "/licitaciones", "/graficos", "/como-postular", "/comparar", "/errores-en-los-datos", "/ayuda", "/organismos", "/contacto"];

export default function sitemap(): MetadataRoute.Sitemap {
  return [...SECCIONES, ...FICHAS.map(({ clave }) => `/organismo/${clave}`)].map((ruta) => ({ url: `${SITIO}${ruta}` }));
}
