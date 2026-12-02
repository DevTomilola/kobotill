import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: {},
  serverExternalPackages: ["node:sqlite"],
  outputFileTracingIncludes: {
    "/pay/[id]/opengraph-image": ["./assets/fonts/NotoSans-Regular.ttf"],
  },
};

export default nextConfig;
