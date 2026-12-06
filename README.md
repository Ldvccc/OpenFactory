# OpenFactory

**Votre usine, connectée. Vos agents, aux commandes.**

Jumeau numérique d'usine automobile piloté par des agents OpenClaw : le jumeau simule, les agents proposent,
un humain valide. Projet construit pendant le Claw Hack Shenzhen (4 et 5 décembre 2026).

## Architecture

```mermaid
flowchart TD
    site["Site vitrine<br/><code>site/</code>"] --> web
    subgraph produit["Produit"]
        web["Web app (front)<br/><code>front-viz/</code>"] <-->|"API v1 + SSE"| twin["Jumeau (back)<br/><code>backend/</code>"]
    end
    twin <-->|"MCP + webhook"| market["Agent A · Marché<br/><code>agents/</code>"]
    twin <-->|"MCP + webhook"| machine["Agent B · Machine<br/><code>agents/</code>"]
    market --> ceo["Agent C · CEO<br/><code>agents/</code>"]
    machine --> ceo
    ceo --> hw["Hardware (badges, andon)<br/><code>hardware/</code>"]
    machine --> hw
```

Détails : [`docs/architecture.md`](docs/architecture.md). Contrats : [`shared/`](shared).

## Le dépôt

| Dossier | Contenu | Responsable |
| --- | --- | --- |
| [`backend/`](backend) | Jumeau : moteur de simulation, API HTTP v1 à rôles, serveur MCP, Modbus, CLI `python -m twin` | Ludo |
| [`front-viz/`](front-viz) | Web app Next.js : dashboard, console, supervision 3D, agents et alertes | Matthieu |
| [`shared/`](shared) | Contrats : API, schéma de l'état, guide d'intégration des agents, exemples réels | Ludo |
| [`openclaw/`](openclaw) | Skill `factory-twin` : procédure de base d'un agent branché sur le jumeau | Ludo |
| [`agents/`](agents) | Équipe d'agents OpenClaw (marché, machine, CEO, critique, coach), service ops, banc d'essai | Sacha, Antoine |
| [`site/`](site) | Site vitrine : accueil en direct, sign-in, docs, équipe | Sacha |
| [`hardware/`](hardware) | Badges opérateurs, voyant andon | Ludo |
| [`data/`](data) | Plan de la ligne et stocks d'origine (référence de conception) | Antoine |
| [`docs/`](docs) | Vision, architecture, rôles et conventions, design | Équipe |

## Lancer l'ensemble : un seul lien, http://localhost:3000

```bash
docker compose up -d --build                        # jumeau (API interne 8080, Modbus 5020)
agents/scripts/install.sh --apply                   # agents OpenClaw (une fois ; macOS, Linux, Windows Git Bash)
openclaw gateway                                    # gateway OpenClaw : garde les agents chauds (réponses en ~1 min)
python agents/ops/server.py                         # service ops :8001 (dépendances : fastapi, uvicorn, httpx ; uv run le fait seul)
cd site && npm ci && npm run dev                    # site vitrine (servi via :3000, écoute sur :3002)
cd front-viz && npm ci && npm run dev               # web app : http://localhost:3000, l'unique adresse
# ou tout en Docker (jumeau + site + web app) : docker compose --profile front up -d --build
```

Une seule adresse, http://localhost:3000 : `/` est l'accueil du site vitrine, `/docs` et `/team` aussi
(Next.js multi-zones, voir `front-viz/next.config.ts`). **Sign in** (`/signin`) demande un email, pose le cookie
`of_session` et ouvre la web app sur `/chat`. Sans ce cookie, `front-viz/src/proxy.ts` renvoie les pages de l'app
vers `/signin` et ses routes `/api/*` répondent 401. **Sign out** (menu ou page Profile) efface le cookie.
C'est une porte légère de démonstrateur, pas un vrai compte : pas de mot de passe, l'email est seulement noté
dans `site/.data/signups.jsonl` (ignoré par git).

Secrets, jamais dans git : `ANTHROPIC_API_KEY`, `EXA_API_KEY` et `TWIN_AGENT_KEY` (clé agent du jumeau) dans
`~/.openclaw/.env` ; `TWIN_HUMAN_TOKEN`, `EXA_API_KEY` et `OPENCLAW_COPILOT=1` dans `front-viz/.env.local`.
La page **API & Connections** de la web app vérifie chaque liaison en vrai (jumeau, MCP, OpenClaw, Claude, Exa,
service ops) et lance un test réel par agent.

Les actions humaines (validation, acquittement, pannes,
horloge) passent par le relais `/api/human` du serveur Next : jeton humain lu dans `TWIN_HUMAN_TOKEN`
(`front-viz/.env.local`, côté serveur) ou demandé une fois dans le navigateur. Voir `front-viz/.env.local.example`
(`EXA_API_KEY` pour la recherche web du Chat, `OPENCLAW_COPILOT=1` pour parler aux agents).

La web app (en anglais). Menu du haut : Chat, Console, Supervision, Agents ; en bas : Docs, API & Connections,
Settings, Profile.
- **Chat** : une conversation par agent, chacun avec ses questions suggérées et ses actions en un clic (MERCURY
  cherche sur le web avec Exa, sources citées) ; conversations gardées dans le navigateur, avec recherche ;
  commandes `/sources`, `/web <requête>`, `/help` ;
- **Console** : le jumeau numérique (horloge, scénarios, décision en attente, activité des agents) ;
- **Supervision** : ligne et vue 3D en temps réel, onglets **Performance**, **Alarms** (ISA-18.2, acquittement),
  **History** (un an de production simulé : bilan mensuel, fiabilité MTBF/MTTR, incidents passés avec la décision
  prise et les mesures autour ; mémoire des agents, outils MCP `archive_*`) et **Instrumentation** (chaque machine,
  capteurs, pannes) ;
- **Agents** : l'équipe avec qui l'on parle, ATLAS (directeur d'usine), MERCURY (achats, Exa) et TITAN (opérations
  machines) ; un clic ouvre la fiche (rôle, outils, limites, état réel dans OpenClaw, test en direct). ORACLE
  (revue des incidents, leçons), MEDIC (ordre des dépannages, agent d'Antoine) et SENTINEL (contestation des actions
  à risque) tournent **en arrière-plan** : ATLAS les appelle lui-même (`sessions_send`, voir
  `agents/workspaces/of-chief/SOUL.md`) ; leur état et leur test sont sur **API & Connections**. Identifiants
  OpenClaw inchangés ;
- **Docs** (la documentation du site), **API & Connections** (vérifications réelles), **Settings** (préférences,
  notifications, accès et sécurité, versions), **Profile** (le nom signe vos actions dans le journal d'audit ;
  bouton Sign out).

Quand le jumeau ne répond plus, l'app garde les dernières valeurs reçues en les signalant comme telles ; elle
n'invente jamais de données.

Le site vitrine est en anglais par défaut (FR / 中文 via l'icône planète), avec des compteurs lus en direct
sur le jumeau, une page **`/docs`**, une page **`/team`** et la page **Sign in** qui ouvre la web app.

Le serveur Next.js relaie l'API (`/api/v1`) vers le jumeau : le navigateur ne parle qu'au port 3000.
Jetons (une fois) : voir `backend/README.md` (`init-token`, `init-agent-key`). Agents : `agents/README.md`.

## Documentation

- `shared/AGENT_INTEGRATION.md` : brancher un agent OpenClaw (serveur MCP, réveil, formats, exemples réels dans `shared/samples/`)
- `shared/API.md` : API HTTP v1 (rôles, routes, flux SSE, journal JSONL, export CSV), à lire avant de brancher un front
- `shared/REFERENCES.md` : réalisme des variables (valeurs, sources industrielles, statut de chaque valeur)
- `shared/schema/factory_state.schema.json` : contrat de l'état (v2.1) et `shared/factory_state.example.json`
- `openclaw/SKILL.md` : procédure de l'agent
- `docs/` : vision, architecture, rôles et conventions, design

## Travailler ensemble

Lis [`CONTRIBUTING.md`](CONTRIBUTING.md) avant ton premier push : une branche par sujet, une PR vers `main`,
on ne touche pas le dossier d'un autre sans lui, aucun secret dans git.

## Règles qui ne bougent pas

- `main` lance toujours la démo.
- Le jumeau est la seule source de vérité. Aucun chiffre inventé : les agents ne citent que des valeurs du moteur ou sourcées.
- L'agent propose, l'humain valide : le jeton humain n'est jamais donné à un agent.
- Aucune clé API dans le code, le Drive ou le front : uniquement des fichiers `.env` locaux.
