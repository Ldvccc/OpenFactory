import type { NextConfig } from "next";

// Adresse de l'API du jumeau vue par le serveur Next.js (relais : le navigateur ne parle qu'au port 3000).
// En local : conteneur twin sur 8080 ; dans docker compose : http://twin:8000.
const TWIN_API_URL = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
// Marketing site (site/, :3002). Its public pages are served on this same address (Next.js multi-zones),
// so visitors see one website: / is the landing page, /signin leads into the app.
const SITE_URL = (process.env.SITE_URL ?? "http://127.0.0.1:3002").replace(/\/$/, "");
// /docs: the public documentation lives on the site (the app's own /docs page is no longer reached).
const SITE_PAGES = ["/", "/signin", "/docs", "/team", "/api/live", "/api/signin"];

const nextConfig: NextConfig = {
  /* config options here */
  // The Next.js dev badge overlapped the sidebar.
  devIndicators: false,
  cacheComponents: true,
  async rewrites() {
    return {
      // beforeFiles: these win over the app's own pages (the app's "/" only redirects to /chat).
      beforeFiles: [
        ...SITE_PAGES.map((p) => ({ source: p, destination: `${SITE_URL}${p}` })),
        { source: "/site-static/:path+", destination: `${SITE_URL}/site-static/:path+` },
      ],
      afterFiles: [{ source: "/api/v1/:path*", destination: `${TWIN_API_URL}/api/v1/:path*` }],
      fallback: [],
    };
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
