import type { NextConfig } from "next";

// Adresse de l'API du jumeau vue par le serveur Next.js (relais : le navigateur ne parle qu'au port 3000).
// En local : conteneur twin sur 8080 ; dans docker compose : http://twin:8000.
const TWIN_API_URL = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  // The Next.js dev badge overlapped the sidebar.
  devIndicators: false,
  cacheComponents: true,
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${TWIN_API_URL}/api/v1/:path*` }];
  },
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
