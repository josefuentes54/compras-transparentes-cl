import type { NextConfig } from "next";

/** En desarrollo se leen los datos publicados; con DATOS=local, los de public/data. */
const publicados = async () => ({
  beforeFiles: [{ source: "/data/:ruta*", destination: "https://comprastransparentes.cl/data/:ruta*" }],
  afterFiles: [],
  fallback: [],
});

const nextConfig: NextConfig = {
  // La página es estática; los datos los entrega worker/index.ts.
  ...(process.env.NODE_ENV === "development"
    ? process.env.DATOS === "local" ? {} : { rewrites: publicados }
    : { output: "export" as const }),
  allowedDevOrigins: ["192.168.*.*"], // para abrirla desde el celular en la misma red
};

export default nextConfig;
