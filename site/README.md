# site/ : site vitrine OpenFactory

Le site public du projet. Il écoute sur le port **3002**, mais on le visite sur **http://localhost:3000** : la web app
(`front-viz`) sert ses pages à la même adresse (Next.js multi-zones, `assetPrefix: "/site-static"`). Fidèle aux
maquettes Figma de l'équipe (`docs/design/`) : bleu saturé, titres à empattement, angles droits, accueil
sans scroll. Anglais par défaut, français et chinois via le sélecteur de langue.

| Route | Contenu |
| --- | --- |
| `/` | « The factory your AI agents can read. », l'usine isométrique et 4 compteurs **en direct** lus dans le jumeau |
| `/docs` | Démarrage, architecture, les agents (ATLAS, TITAN, MERCURY ; MEDIC, SENTINEL, ORACLE en arrière-plan), MCP, KPI, sécurité |
| `/team` | L'équipe et les photos du hackathon |
| `/signin` | « Sign in » : un email, sans mot de passe. `POST /api/signin` pose le cookie `of_session` et ouvre `/chat` |

## Lancer en local

```bash
cd site
npm install
npm run dev        # :3002, à ouvrir via la web app sur http://localhost:3000
```

Ouvert directement sur :3002, le site renvoie vers la même page sur :3000 (`src/proxy.ts`) : seule la web app
connaît `/chat`. `APP_PORT` change ce port si besoin.

Variable (facultative, voir `.env.example`) : `TWIN_API_URL` (jumeau, défaut `http://127.0.0.1:8080`). Build de vérification : `npm run build`.

## Choix techniques

- **Next.js 16 + Tailwind 4**, même stack que `front-viz/`.
- **Compteurs en direct** : `src/app/api/live/route.ts` lit `GET /api/v1/state?view=summary` côté serveur
  (lecture publique, aucune clé), au plus une lecture toutes les 2 s quel que soit le nombre de visiteurs.
  Jumeau éteint ou en erreur : `{ live: false }`, la page affiche des tirets, jamais « live ».
- **Polices embarquées** (`geist`, `@fontsource-variable/newsreader`) : aucun appel à Google Fonts.
- **Sign in** : `src/app/api/signin/route.ts` valide l'email côté serveur, le note dans `site/.data/signups.jsonl`
  (ignoré par git, volume `site-data` en Docker) et redirige vers `/chat`. Porte légère de démonstrateur, pas un compte.

## Règles de contenu

- Aucun témoignage, logo client ou chiffre inventé : les chiffres affichés viennent du jumeau ou ne sont pas affichés.
- Noms et couleurs des agents identiques à `front-viz/src/lib/agentRoster.ts`.
