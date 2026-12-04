# Architecture

v1.0 · 2026-12-04 · Sacha · D'après le schéma d'équipe au tableau blanc.

```mermaid
flowchart TD
    site["Site vitrine"] --> web
    subgraph produit["Produit"]
        web["Web app (front)"] <--> twin["Simulateur (back)"]
    end
    twin <--> market["Agent A · Marché"]
    twin <--> machine["Agent B · Machine"]
    market --> ceo["Agent C · CEO"]
    machine --> ceo
    ceo --> hw["Hardware"]
    machine --> hw
```

## Les briques

| Brique | Rôle | Dossier | Techno | Port local |
| --- | --- | --- | --- | --- |
| Site vitrine | Présenter le produit, capter les demandes de démo, mener à la connexion | `site/` | Next.js 16, Tailwind 4 | 3002 |
| Écran superviseur | Vue de l'usine (3D et synoptique), KPIs, décisions à valider, journal des agents | `front-viz/` | Next.js 16, React Three Fiber | 3000 |
| Jumeau | Source de vérité : moteur, automates, API v1 à rôles, serveur MCP, Modbus | `backend/` | Python, Docker | 8080 (Modbus 5020) |
| Service ops | État du workflow des agents : badges, tâches, prix marché, mémoire, scores | `agents/ops/` | Python, FastAPI, SQLite | 8001 |
| Agents | Raisonner et agir à travers les API, jamais directement sur la ligne | `agents/` | OpenClaw | 18789 (gateway) |
| Hardware | Badges opérateurs (consignes), voyant andon | `hardware/` | M5Stack / ESP32 | |

## Les agents

| Schéma | Agent OpenClaw | Rôle | Responsable |
| --- | --- | --- | --- |
| Agent A · Marché | `of-market` | Prix des matières, fournisseurs alternatifs (recherche Exa), toujours sourcés | Sacha |
| Agent B · Machine | à créer (`of-machine`) | État des machines, diagnostic des pannes, propositions d'actions | Antoine |
| Agent C · CEO | `of-chief` | Priorise les pannes par coût simulé, décide, envoie les consignes aux badges | Sacha |
| Support | `of-critic` | Avocat du diable : conteste une décision à risque avant la validation humaine | Sacha |
| Support | `of-coach` | Note chaque incident et écrit des leçons : les agents s'améliorent d'un incident à l'autre | Sacha |

Les agents se parlent entre eux (`sessions_send`) et seulement entre eux. Détails : [`agents/README.md`](../agents/README.md).

## Le flux d'un incident

1. Le jumeau détecte une pré-alerte ou une alarme, fige son horloge et réveille l'agent par webhook (`/hooks/wake`).
2. L'agent lit l'état, les variables, l'historique et les prévisions par MCP (`twin__get_state`, `twin__get_forecast`...).
3. Il pose un diagnostic, fait chiffrer les options A/B/C par le moteur (`twin__simulate`) et propose la meilleure
   (`twin__propose_action`) : l'action reste en attente.
4. Rupture ou hausse de coût : l'Agent Marché cherche prix et fournisseurs (Exa). Décision à risque : l'avocat du diable conteste.
5. L'humain valide ou refuse sur l'écran superviseur (jeton humain, que l'agent n'a pas). Sans réponse, l'horloge repart après 120 s.
6. L'agent envoie la consigne au badge du bon métier, surveille le retour à la normale, puis le coach note le déroulé.

## Contrats

| Contrat | Fichier | Fournisseur | Consommateurs |
| --- | --- | --- | --- |
| API du jumeau | [`shared/API.md`](../shared/API.md), [`shared/schema/`](../shared/schema) | Ludo | Écran superviseur, agents |
| Intégration des agents (MCP, réveil) | [`shared/AGENT_INTEGRATION.md`](../shared/AGENT_INTEGRATION.md) | Ludo | Agents |
| API des agents (badges, tâches, mémoire, marché, scores) | [`docs/api-agents.md`](api-agents.md) | Sacha | Web app, hardware, agents |
| État partagé | [`data/README.md`](../data/README.md) | Équipe | Simulateur, agents |

## Décision prise : le jumeau est la seule source de vérité

Le jumeau (`backend/`) écrit l'état ; le front et les agents le lisent par l'API v1, le flux SSE ou MCP.
Les fichiers de `data/` restent la référence de conception de la ligne (postes, variables, stocks).
