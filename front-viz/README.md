# front-viz/ : web app OpenFactory

L'écran de l'usine (Next.js 16, Tailwind 4, three.js), en anglais. C'est **l'unique adresse** du projet :
http://localhost:3000. Elle sert aussi les pages du site vitrine (`/`, `/signin`, `/docs`, `/team`) grâce aux
rewrites de `next.config.ts` (Next.js multi-zones), et relaie l'API du jumeau (`/api/v1`) : le navigateur ne parle
qu'au port 3000, sans CORS.

## Lancer en local

```bash
npm ci
npm run dev        # http://localhost:3000 (le site doit tourner sur :3002 et le jumeau sur :8080)
```

Configuration : copier `.env.local.example` en `.env.local` (jamais commité). Image Docker :
`docker compose --profile front up -d --build` depuis la racine (services `front` et `site`).

Sous Windows avec Node 24, si `next dev` plante (segfault de Turbopack), lancer `npm run dev -- --webpack`.
Le correctif `turbopackPluginRuntimeStrategy` de `next.config.ts` ne doit pas être retiré.

## Connexion

`/signin` (site vitrine) pose le cookie `of_session`. `src/proxy.ts` renvoie les pages de l'app vers `/signin`
tant que ce cookie manque, et ses routes `/api/*` répondent 401 (celles qui utilisent les secrets du serveur).
**Sign out** (menu ou page Profile) efface le cookie, le profil local et le chat. Porte légère de démonstrateur :
pas de mot de passe.

## Pages

| Menu | Route | Contenu |
| --- | --- | --- |
| Chat | `/chat` | Une conversation par agent, recherche web Exa avec sources, commandes `/sources`, `/web`, `/help` |
| Console | `/console` | Le jumeau au travail : horloge, scénarios, décision en attente (l'agent propose, l'humain valide) |
| Supervision | `/supervision` | Ligne et usine 3D ; onglets Performance (`/dashboard`), Alarms (`/alarms`, ISA-18.2), History (`/history`, un an simulé), Instrumentation (`/backend`) |
| Agents | `/agents` | L'équipe OpenClaw, rôle et test en direct de chaque agent |
| Docs | `/docs` | Documentation publique (servie par le site) |
| API & Connections | `/connections` | Vérifications réelles : jumeau, MCP, OpenClaw, Claude, Exa, service ops |
| Settings | `/settings` | Préférences, notifications, accès et sécurité, à propos |
| Profile | `/profile` | Nom qui signe vos actions dans le journal d'audit, Sign out |

Recherche globale : `Ctrl K` / `⌘K`.

## Routes serveur

- `/api/human/*` : actions humaines relayées au jumeau avec `TWIN_HUMAN_TOKEN` (serveur) ou le jeton saisi une fois
  dans le navigateur. Jamais donné à un agent.
- `/api/chat` : recherche Exa (`EXA_API_KEY`) puis réponse de l'agent OpenClaw choisi (`OPENCLAW_COPILOT=1`). Le
  processus OpenClaw ne reçoit aucun secret de la web app (`src/lib/openclaw.ts`).
- `/api/status`, `/api/status/test`, `/api/gateway` : santé des liaisons et tests à la demande.
- Toutes refusent les requêtes venant d'un autre site (`src/lib/sameOrigin.ts`).

## Données

- `src/lib/twinClient.ts` lit l'API v1 du jumeau (voir `shared/API.md`) : état, événements, historique, décisions.
- Origine toujours affichée : `Simulation`, `FactoryNet` (mesure réelle rejouée), `KPI calculé`, `N/A`. Si le
  jumeau ne répond plus, l'app garde les dernières valeurs en le signalant : elle n'invente jamais de données.
- Vignettes des machines (`public/machines/*.png`) : `python scripts/machine_thumbs.py`, à relancer si un modèle 3D change.
- Besoins encore ouverts côté backend : `docs/BACKEND_NEEDS.md`.
