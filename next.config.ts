import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export", // la página es estática; los datos los entrega worker/index.ts
  allowedDevOrigins: ["192.168.0.29"],
};

export default nextConfig;
