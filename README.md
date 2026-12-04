# OpenFactory

**Votre usine, connectée. Vos agents, aux commandes.**

Jumeau numérique d'usine automobile piloté par des agents OpenClaw : le jumeau simule, les agents proposent,
un humain valide. Projet construit pendant le Claw Hack Shenzhen (4 et 5 décembre 2026).

## Architecture

```mermaid
flowchart TD
    site["Site vitrine<br/><code>site/</code>"] --> web
    subgraph produit["Produit"]
        web["Écran superviseur (front)<br/><code>front-viz/</code>"] <-->|"API v1 + SSE"| twin["Jumeau (back)<br/><code>backend/</code>"]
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
| [`front-viz/`](front-viz) | Écran superviseur Next.js : vue 3D, décisions A/B/C, journal des agents | Matthieu |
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
cd front-viz && npm ci && npm run dev               # écran superviseur : http://localhost:3000
cd site && npm ci && npm run dev -- --port 3002     # site vitrine : http://localhost:3002
# ou jumeau + écran en Docker : docker compose --profile front up -d --build
```

Trois pages sur le même lien :
- **`/` Synoptique** : vue 3D / 2D, KPI, panne en cours et propagation, décision A/B/C,
  centre de supervision des agents, journal ;
- **`/backend` Backend** : horloge, vitesse, démos, injection de pannes (dont les dégradations
  réelles rejouées sur l'élévateur du mariage), capteurs terrain, simulation, validation,
  toutes les variables par machine avec leurs fiches équipement et leurs courbes ;
- **`/planning` Planification** : une conversation où l'on décrit la production voulue
  (« 300 SUV et 200 électriques en 1 jour ») ; l'agent d'optimisation raisonne, lance des
  simulations sur le jumeau et propose le réglage des machines (cadence ligne, vitesse de chaque
  machine, heures sup), affiché figé et chiffré par le moteur. En attendant l'agent (outils MCP
  `planning_*`), un assistant de démonstration sans IA répond par les mêmes canaux.

Le serveur Next.js relaie l'API (`/api/v1`) vers le jumeau : le navigateur ne parle qu'au port 3000.
Jetons (une fois) : voir `backend/README.md` (`init-token`, `init-agent-key`).
Pour une démo : page Backend, jeton humain, « Démo wear ». Agents : `agents/README.md`.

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
