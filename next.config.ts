import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Foto tirada no celular passa fácil dos 1 MB que as server actions
    // aceitam por padrão. Precisa acompanhar o TAMANHO_MAX_MB em lib/fotos.ts.
    serverActions: { bodySizeLimit: "8mb" },
  },
};

export default nextConfig;
