import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 纯客户端 + IndexedDB：静态导出，避免 Cloudflare Workers SSR / OpenNext 崩溃
  output: "export",
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
