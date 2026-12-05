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

Pas de connexion : l'app s'ouvre directement. Les actions humaines (validation, acquittement, pannes,
horloge) passent par le relais `/api/human` du serveur Next : jeton humain lu dans `TWIN_HUMAN_TOKEN`
(`front-viz/.env.local`, côté serveur) ou demandé une fois dans le navigateur. Voir `front-viz/.env.local.example`
(`EXA_API_KEY` pour la recherche web du Chat, `OPENCLAW_COPILOT=1` pour parler aux agents).

La web app (en anglais) :
- **Chat** : on parle aux agents (ATLAS par défaut), avec recherche web Exa côté serveur ; les sources sont
  citées sous chaque réponse, commandes `/sources`, `/web <requête>`, `/help` ;
- **Supervision** : synoptique de ligne simplifié et vue 3D (détail de chaque machine, données en temps réel),
  onglets **Performance** (TRS, production, fiabilité), **History** (un an de production simulé par le jumeau :
  bilan mois par mois, fiabilité MTBF/MTTR de chaque machine, incidents passés avec la décision prise à l'époque et
  les mesures autour ; c'est la mémoire des agents, outils MCP `archive_*`) et **Backend** (instrumentation, pannes,
  variables par machine). L'historique se génère tout seul au premier démarrage du conteneur Docker du jumeau, ou à la main :
  `python -m twin archive-build` (quelques minutes) ;
- **Console** : le jumeau numérique (commandes, variables, flux d'événements) où humains et agents travaillent
  ensemble (décision en attente, activité des agents) ;
- **Agents** : ATLAS (directeur d'usine), MERCURY (achats, web Exa), TITAN (opérations machines), SENTINEL
  (risques), ORACLE (amélioration continue), MEDIC (maintenance : ordre des dépannages et consignes vers l'appli technicien, agent `of-maintenance` d'Antoine) ; à venir : VIGIL, PULSE, LOGOS, NEXUS, FORGE.
  Noms d'affichage : les identifiants OpenClaw (`of-chief`…) ne changent pas ;
- **Alarms** : liste ISA-18.2, acquittement ;
- **Settings** (en bas du menu) : préférences, connexions (jumeau, gateway, agents, service ops), sécurité et versions. Guide, limites et crédits : `docs/user-guide.md`.

Le site vitrine (port 3002) est en FR / EN / 中文 (icône planète), avec une page **`/docs`** et des compteurs lus en direct sur le jumeau.

Le serveur Next.js relaie l'API (`/api/v1`) vers le jumeau : le navigateur ne parle qu'au port 3000.
Jetons (une fois) : voir `backend/README.md` (`init-token`, `init-agent-key`). Agents : `agents/README.md`.

## Documentation

- `shared/AGENT_INTEGRATION.md` : brancher un agent OpenClaw (serveur MCP, réveil, formats, exemples réels dans `shared/samples/`)
- `shared/API.md` : API HTTP v1 (rôles, routes, flux SSE, journal JSONL, export CSV), à lire avant de brancher un front
- `shared/REFERENCES.md` : réalisme des variables (valeurs, sources industrielles, statut de chaque valeur)
- `shared/schema/factory_state.schema.json` : contrat de l'état (v2.1) et `shared/factory_state.example.json`
- `openclaw/SKILL.md` : procédure de l'agent
- `docs/user-guide.md` : guide de la web app (pages, parcours, provenance des données, limites, crédits)
- `agents/README.md` : l'équipe d'agents OpenClaw (ATLAS, MERCURY, TITAN, MEDIC, ORACLE, SENTINEL), installation et tests
- `docs/maintenance-handoff.md` : chaîne panne → MEDIC → technicien (`mobile-app/`) → réparation
- `backend/README.md` : moteur du jumeau, maîtrise du temps, enchaînement des postes et incidents automatiques
- `docs/` : vision, architecture, rôles et conventions, design
- `CHANGELOG.md` : historique des versions

## Travailler ensemble

Lis [`CONTRIBUTING.md`](CONTRIBUTING.md) avant ton premier push : une branche par sujet, une PR vers `main`,
on ne touche pas le dossier d'un autre sans lui, aucun secret dans git.

## Règles qui ne bougent pas

- `main` lance toujours la démo.
- Le jumeau est la seule source de vérité. Aucun chiffre inventé : les agents ne citent que des valeurs du moteur ou sourcées.
- L'agent propose, l'humain valide : le jeton humain n'est jamais donné à un agent.
- Aucune clé API dans le code, le Drive ou le front : uniquement des fichiers `.env` locaux.
