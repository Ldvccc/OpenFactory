This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Jumeau numérique — vue 3D et repli 2D

- `npm run dev` puis http://localhost:3000. Le jumeau est attendu sur `NEXT_PUBLIC_TWIN_URL` (`.env.local`) ;
  sans lui, le front passe en **mode démo** (badge orange, données générées localement, aucune décision ni journal).
- **Vue 3D** par défaut. Bouton « Vue 2D (repli) » en haut à droite : le choix est mémorisé dans le navigateur.
- Forcer une vue par l'URL (utile pour tester le repli avant la démo) : `/?view=2d` ou `/?view=3d`.
- Repli automatique en 2D si WebGL est absent ou si le contexte WebGL est perdu.
- Toujours visibles, quelle que soit la vue : barre de KPI (dont « pertes depuis l'incident »),
  panneau « Décision en cours » (options A/B/C, Valider / Refuser) et journal des agents (`GET /events`).
- `next.config.ts` contient un correctif pour Node 24.18 (`turbopackPluginRuntimeStrategy`) : ne pas le retirer.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
