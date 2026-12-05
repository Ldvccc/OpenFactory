# site/ : site vitrine OpenFactory

Le site public du projet, sur le port **3002** (la web app `front-viz` reste sur 3000). Fidèle aux
maquettes Figma de l'équipe (`docs/design/`) : bleu saturé, titres à empattement, angles droits, accueil
sans scroll. Anglais par défaut, français et chinois via le sélecteur de langue.

| Route | Contenu |
| --- | --- |
| `/` | « The factory your AI agents can read. », l'usine isométrique et 4 compteurs **en direct** lus dans le jumeau |
| `/docs` | Démarrage, architecture, les agents (ATLAS, TITAN, MERCURY ; MEDIC, SENTINEL, ORACLE en arrière-plan), MCP, KPI, sécurité |
| `/signin` | « Open the app » : présente l'équipe d'agents et ouvre la web app (pas de compte : l'appli n'en a plus) |
| `/contact` | Formulaire de demande de démo |

## Lancer en local

```bash
cd site
npm install
npm run dev        # http://localhost:3002
```

Variables (facultatives, voir `.env.example`) : `APP_URL` (web app, défaut `http://localhost:3000`) et
`TWIN_API_URL` (jumeau, défaut `http://127.0.0.1:8080`). Build de vérification : `npm run build`.

## Choix techniques

- **Next.js 16 + Tailwind 4**, même stack que `front-viz/`.
- **Compteurs en direct** : `src/app/api/live/route.ts` lit `GET /api/v1/state?view=summary` côté serveur
  (lecture publique, aucune clé), au plus une lecture toutes les 2 s quel que soit le nombre de visiteurs.
  Jumeau éteint ou en erreur : `{ live: false }`, la page affiche des tirets, jamais « live ».
- **Polices embarquées** (`geist`, `@fontsource-variable/newsreader`) : aucun appel à Google Fonts.
- **Formulaire de contact** : Server Action `src/app/contact/actions.ts`, validation côté serveur, champ
  piège anti-robot, stockage local dans `site/.data/leads.jsonl` (ignoré par git).

## Règles de contenu

- Aucun témoignage, logo client ou chiffre inventé : les chiffres affichés viennent du jumeau ou ne sont pas affichés.
- Noms et couleurs des agents identiques à `front-viz/src/lib/agentRoster.ts`.
