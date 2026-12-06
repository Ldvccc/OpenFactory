import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  // Multi-zones: the web app (front-viz, :3000) serves this site on the same address. Our build files live
  // under /site-static so they never collide with the app's own /_next files. Static images go in
  // public/site-static/ for the same reason.
  assetPrefix: "/site-static",
  cacheComponents: true,
  partialPrefetching: true,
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
