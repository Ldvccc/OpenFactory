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

## Pages (un seul lien, sans connexion)

- Menu : **Supervision** (`/supervision`, onglets Performance `/dashboard`, History `/history` et Backend `/backend`),
  **Alarms** (`/alarms`), **Console** (`/console`), **Chat** (`/chat`, agents + recherche web Exa, `/sources`),
  **Agents** (`/agents`), puis **Settings** (`/account`) seul en bas.
- Actions humaines : `/api/human/*` relaie vers le jumeau avec `TWIN_HUMAN_TOKEN` (serveur) ou le jeton saisi
  une fois dans le navigateur.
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

## Guide utilisateur (première prise en main)

L'app s'ouvre sans connexion. Menu de gauche, dans l'ordre d'usage :

1. **Supervision** : la ligne en un coup d'œil (synoptique et usine 3D). Cliquer un poste, puis une machine,
   ouvre sa fiche en temps réel. Onglets Performance (TRS, production, fiabilité), History (un an simulé), Backend.
2. **Alarms** : liste ISA-18.2. Acquitter confirme qu'on a vu l'alarme : cela ne l'efface pas et n'exécute rien.
   Le bouton **Sound on / off** active un bip à chaque nouvelle alarme critique.
3. **Console** : le jumeau au travail et la décision en attente : l'agent propose, l'humain valide ou refuse.
4. **Chat** : poser une question aux agents ; avec la recherche web, les sources sont citées.
5. **Agents** : l'équipe d'agents OpenClaw et le rôle de chacun.

- **Recherche** (barre du haut, `Ctrl K` / `⌘K`) : pages, onglets, rubriques de Settings et bascule du thème.
  Flèches pour se déplacer, `Entrée` pour ouvrir, `Échap` pour effacer puis fermer.
- **Settings** (dernière entrée du menu, en bas, `/account`) : General (usine, langue, horloge en lecture seule),
  Notifications (bip des alarmes critiques, compteur d'alarmes), Appearance (thème, menu compact), Connections
  (jumeau, gateway OpenClaw, agents, service ops : états réels), Security (autorisation humaine, jamais de
  secret affiché), System information (versions). Guide, limites et crédits : `docs/user-guide.md` ;
  brancher un agent MCP : `shared/AGENT_INTEGRATION.md`.
- Rappel : OpenFactory est un démonstrateur de hackathon. L'usine est simulée, aucune donnée n'est présentée comme
  réelle sans étiquette (`Simulation`, `KPI calculé`, `FactoryNet`, `N/A`).

## Lancer en local

```bash
npm ci
npm run dev        # http://localhost:3000
```

Sous Windows avec Node 24, si `next dev` plante (erreur de segmentation de Turbopack au chargement des polices),
lancer `npm run dev -- --webpack` : la configuration PostCSS de Tailwind doit alors être présente.
