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
| [`site/`](site) | Site vitrine : accueil, contact sales, connexion | Sacha |
| [`hardware/`](hardware) | Badges opérateurs, voyant andon | Ludo |
| [`data/`](data) | Plan de la ligne et stocks d'origine (référence de conception) | Antoine |
| [`docs/`](docs) | Vision, architecture, rôles et conventions, design | Équipe |

## Lancer l'ensemble : un seul lien, http://localhost:3000

```bash
docker compose up -d --build                        # jumeau (API interne 8080, Modbus 5020)
cd front-viz && npm ci && npm run dev               # web app : http://localhost:3000
cd site && npm ci && npm run dev -- --port 3002     # site vitrine : http://localhost:3002
# ou tout en Docker (jumeau + web app) : docker compose --profile front up -d --build
```

On arrive par le site vitrine (« Sign in », compte de démo dans `site/.env.local`, voir `site/.env.example`),
puis la web app ouvre quatre pages sur le même lien :
- **`/dashboard`** : KPI, ligne en direct, décision en attente, alertes, activité des agents, emplacement du modèle 3D ;
- **`/console`** : commandes de l'astreinte (démos, vitesse, pause), variables, prévisions, flux d'événements ;
  l'instrumentation avancée de Ludo (pannes, capteurs terrain, simulation, courbes) est sur **`/backend`** ;
- **`/supervision`** : vue 3D / 2D, KPI, panne et propagation, décision A/B/C, journal des agents ;
- **`/planning`** : ordre de production, réglage des machines, plans chiffrés par le jumeau (outils MCP `planning_*`) ;
- **`/agents`** : équipe d'agents OpenClaw, alertes, consignes aux badges, journal.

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
