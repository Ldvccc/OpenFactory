import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The Next.js dev badge overlapped the sidebar.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Correctif Node 24.18 / Windows : le mode par défaut ('childProcesses') fait planter
    // `next dev` (segfault) dès qu'un loader Turbopack tourne (ici Tailwind). Ne pas retirer
    // sans avoir vérifié que la page d'accueil s'affiche.
    turbopackPluginRuntimeStrategy: "forceWorkerThreads",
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
