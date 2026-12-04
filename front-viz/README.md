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

## Pages (un seul lien, connexion nominative)

- Menu : **Chat** (`/chat`, agents + recherche web Exa, `/sources`), **Supervision** (`/supervision`, onglets
  Performance `/dashboard` et Backend `/backend`), **Console** (`/console`, onglets Planning `/planning` et
  Workflows `/workflows`), **Agents** (`/agents`), **Alarms** (`/alarms`), **Compte** (`/account`).
- Connexion : `/login`, session signée (`AUTH_SECRET`), comptes `OF_ACCOUNTS` (scrypt, `scripts/hash_password.mjs`).
  `src/proxy.ts` protège toutes les pages. Les actions humaines passent par `/api/human/*` : le serveur ajoute
  `TWIN_HUMAN_TOKEN` et le nom de la personne (`X-Twin-Actor`), le navigateur ne voit jamais le jeton.
- Chat : `/api/chat` fait la recherche Exa (`EXA_API_KEY`) puis interroge l'agent OpenClaw choisi ; le processus
  OpenClaw ne reçoit aucun secret de la web app (`src/lib/openclaw.ts`).
- `next.config.ts` relaie `/api/v1/*` vers le jumeau (`TWIN_API_URL`, par défaut `http://127.0.0.1:8080` ;
  `http://twin:8000` dans docker compose) : le navigateur n'appelle que le port 3000, sans CORS.
- Image Docker : `docker compose --profile front up -d --build` (service `front`).
- Vignettes des équipements (`public/machines/*.png`) : générées depuis les modèles 3D du synoptique par
  `python scripts/machine_thumbs.py` (serveur de dev lancé, Pillow, Edge ou Chrome) ; à relancer si un modèle change.

## Branché sur le jumeau réel (backend v1)

- Le client `src/lib/twinClient.ts` lit l'API v1 du conteneur `twin` (voir `shared/API.md`) :
  `GET /api/v1/state?view=all` (postes, KPI, variables, alarmes, actions, options A/B/C, prévisions),
  `GET /api/v1/events?since=` (journal, y compris les traces de l'agent OpenClaw) et
  `POST /api/v1/actions/{id}/approve|reject` (décision humaine).
- Par défaut, même origine (relais Next.js). `NEXT_PUBLIC_TWIN_URL` dans `front-viz/.env.local` permet de viser
  directement un jumeau (voir `.env.local.example`).
- **Valider / Refuser** demande le jeton humain de l'astreinte au premier clic. Il est gardé pour la session du
  navigateur, jamais dans le code ni dans un fichier `.env`.
- Correspondances : alarmes du jumeau -> incidents (dérive process, casse, verrouillage automate, demande de cadence,
  pré-alerte) ; propositions de l'agent -> décisions ; état de l'automate -> statut visuel du poste ;
  variables réelles groupées par machine dans la fiche poste (repère ISA, valeur, seuils).
- Sans jumeau joignable, le mode démo d'origine reste disponible.

## Palier 3 — usine 3D, fiches machines, supervision des agents

- **Navigation** usine → poste → machine : clic sur un poste ou une machine (3D, étiquette ou bouton « Fiche → »
  de la fiche poste), fil d'Ariane en haut à gauche, `Échap` remonte d'un niveau.
- **Fiche machine** : variables du jumeau pour cet équipement (`stations[].machines`), historique 60 min
  (`GET /api/v1/history/{variable}`), alarmes et pré-alertes, impact sur le poste.
- **Origine des données** toujours indiquée : `Simulation` (jumeau), `FactoryNet` (enregistrement réel rejoué),
  `KPI calculé`, `N/A`, `Démo` / `Illustratif` (mode démo uniquement).
- **Centre de supervision** (colonne droite, repliable) : agents A · Marché, B · Santé machines, C · Superviseur,
  et dispositif hardware (badges, voyant andon). Service ops des agents attendu sur `NEXT_PUBLIC_OPS_URL`
  (défaut `http://127.0.0.1:8001`) ; s'il ne répond pas, ces données sont affichées N/A.
- **Timeline des échanges** : journal du jumeau + événements du service ops, avec acteur et destinataire explicite.
- Référence FactoryNet : `public/factorynet/` (provenance et licence dans son README).
- Interfaces backend manquantes (identité des agents, état de connexion des badges…) : `docs/BACKEND_NEEDS.md`.
- Qualité 3D adaptative : ombres coupées et résolution réduite si la machine peine (drei `PerformanceMonitor`).

## Palier 4 — vue extérieure (écran d'entrée)

- L'app s'ouvre sur la **vue extérieure** du site (bâtiment, quais et camions, parking, route, panneau,
  arbres) : orbite douce, zoom borné, pas de translation. `?scene=interior` entre directement dans l'usine.
- Clic sur le bâtiment ou bouton « Entrer dans l'usine » : transition caméra (~0,9 s, easing doux) pendant
  que murs, toit et abords s'estompent. « Vue extérieure » en tête du fil d'Ariane pour revenir.
- Surimpression : production, statut général et alarmes actives, repris des données déjà affichées.
- En repli 2D, la vue extérieure n'existe pas : le synoptique reste affiché.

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
