import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: {},
  serverExternalPackages: ["node:sqlite"],
};

export default nextConfig;
