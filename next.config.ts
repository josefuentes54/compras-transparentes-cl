import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/** En desarrollo se leen los datos publicados; con DATOS=local, los de public/data. */
const publicados = async () => ({
  beforeFiles: [{ source: "/data/:ruta*", destination: "https://comprastransparentes.cl/data/:ruta*" }],
  afterFiles: [],
  fallback: [],
});

/** Direcciones de este equipo, para abrir la vista previa desde el celular. Sin comodines: "192.168.*.*" también acepta dominios. */
const propias = () => Object.values(networkInterfaces()).flatMap((r) => r ?? []).filter((d) => d.family === "IPv4" && !d.internal).map((d) => d.address);

const nextConfig: NextConfig = {
  // La página es estática; los datos los entrega worker/index.ts.
  ...(process.env.NODE_ENV === "development"
    ? process.env.DATOS === "local" ? {} : { rewrites: publicados }
    : { output: "export" as const }),
  allowedDevOrigins: propias(),
};

export default nextConfig;
