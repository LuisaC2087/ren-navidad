import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Permite abrir el servidor de desarrollo desde celulares de la red local
  allowedDevOrigins: ["172.16.*.*", "192.168.*.*", "10.*.*.*", "172.25.*.*"],
};

export default nextConfig;
