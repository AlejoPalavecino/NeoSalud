import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen Docker mínima (docs/10 §6).
  output: "standalone",
  poweredByHeader: false,
  // Planillas de importación de hasta 2 MB (más el sobrante del multipart).
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // Encabezados base. La CSP completa con nonce llega con el login (etapa 0, TASK-003).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
