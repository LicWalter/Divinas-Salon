import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingExcludes: { "/*": ["./.local/**/*"] },
  devIndicators: false,
  poweredByHeader: false,
  images: { unoptimized: true },
  turbopack: { root: process.cwd() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
