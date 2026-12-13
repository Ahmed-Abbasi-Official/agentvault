import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages here show live database data, so we keep the classic dynamic rendering model
  // (pages use `export const dynamic = "force-dynamic"`).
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
