# OpenFactory

**Votre usine, connectée. Vos agents, aux commandes.**

Un jumeau numérique pour simuler, des agents OpenClaw pour agir, une plateforme open source pour garder la main.
Projet construit pendant le Claw Hack Shenzhen (4 et 5 décembre 2026).

## Architecture

```mermaid
flowchart TD
    site["Site vitrine<br/><code>site/</code>"] --> web
    subgraph produit["Produit"]
        web["Web app (front)<br/><code>frontend/</code>"] <--> twin["Simulateur (back)<br/><code>twin/</code>"]
    end
    twin <--> market["Agent A · Marché<br/><code>agents/</code>"]
    twin <--> machine["Agent B · Machine<br/><code>agents/</code>"]
    market --> ceo["Agent C · CEO<br/><code>agents/</code>"]
    machine --> ceo
    ceo --> hw["Hardware (badges, andon)<br/><code>hardware/</code>"]
    machine --> hw
```

Détails, flux et contrats : [`docs/architecture.md`](docs/architecture.md).

## Le dépôt

| Dossier | Contenu | Responsable | État |
| --- | --- | --- | --- |
| [`site/`](site) | Site vitrine (Next.js) : accueil, contact sales, connexion | Sacha | Prêt |
| [`frontend/`](frontend) | Web app : vue 3D de l'usine, KPIs, décisions, journal des agents | Matthieu | Sur la branche `front-end-v1`, à déplacer ici |
| [`twin/`](twin) | Simulateur (FastAPI) : état de l'usine, incidents, simulations | Ludo | À venir |
| [`agents/`](agents) | Agents OpenClaw, service ops (tâches, mémoire, scores), banc d'essai | Sacha, Antoine | Prêt (Agent B Machine : Antoine) |
| [`hardware/`](hardware) | Badges opérateurs, voyant andon (M5Stack) | Ludo | À venir |
| [`data/`](data) | État partagé de l'usine (layout, stocks, état global) | Équipe | Prêt |
| [`docs/`](docs) | Vision, architecture, contrats d'API, conventions, design | Équipe | Prêt |

Chaque dossier a son propre `README.md` : comment le lancer et ce qu'il attend des autres.

## Démarrer

```bash
git clone https://github.com/Ldvccc/OpenFactory.git && cd OpenFactory
```

| Partie | Commande | Adresse |
| --- | --- | --- |
| Site vitrine | `cd site && npm install && npm run dev` | http://localhost:3000 |
| Service ops des agents | `uv run --env-file agents/ops/.env agents/ops/server.py` | http://127.0.0.1:8001 |
| Agents dans OpenClaw | `agents/scripts/install.sh` (à blanc), puis `--apply` | gateway local |

## Travailler ensemble

Lis [`CONTRIBUTING.md`](CONTRIBUTING.md) avant ton premier push. En résumé :
une branche par sujet, une PR vers `main`, on ne touche pas le dossier d'un autre sans lui, aucun secret dans git.

## Règles qui ne bougent pas

- `main` lance toujours la démo.
- Aucune clé API dans le code, le Drive ou le frontend : uniquement des fichiers `.env` locaux.
- Aucun chiffre inventé : les agents ne citent que des valeurs simulées par le jumeau ou sourcées.
- Un humain valide toute décision à risque.
