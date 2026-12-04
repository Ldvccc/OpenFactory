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
| Site vitrine | Présenter le produit, capter les demandes de démo, mener à la connexion | `site/` | Next.js 16, Tailwind 4 | 3000 |
| Web app | Vue de l'usine (3D et synoptique), KPIs, décisions à valider, journal des agents | `frontend/` | Next.js 16, React Three Fiber | 3001 |
| Simulateur | Source de vérité : état de la ligne, incidents, simulation des actions, décisions | `twin/` | Python, FastAPI | 8000 |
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

1. Le simulateur détecte une panne et réveille l'Agent C par webhook (`ALERTE JUMEAU.`).
2. L'Agent C lit l'état et les leçons passées, simule 2 actions du catalogue par panne et classe les pannes par gain.
3. Rupture de stock : il lance l'Agent A, qui cherche prix et fournisseurs.
4. Il publie la décision. Risque faible : appliquée seule. Risque élevé : validation humaine dans la web app,
   après l'objection de l'avocat du diable.
5. Il envoie la consigne au badge du bon métier (hardware).
6. L'opérateur appuie sur « terminé » : le chef écrit le bilan en mémoire, le coach note le déroulé et écrit des leçons.

## Contrats

| Contrat | Fichier | Fournisseur | Consommateurs |
| --- | --- | --- | --- |
| API du simulateur | `docs/api-twin.md` (à écrire) | Ludo | Web app, agents |
| API des agents (badges, tâches, mémoire, marché, scores) | [`docs/api-agents.md`](api-agents.md) | Sacha | Web app, hardware, agents |
| État partagé | [`data/README.md`](../data/README.md) | Équipe | Simulateur, agents |

## Décision ouverte : fichiers partagés ou API

`data/` décrit un état partagé en fichiers JSON que chacun lit et écrit. Les agents, eux, passent par des API HTTP.
Deux programmes qui écrivent le même fichier au même moment peuvent s'écraser.
Proposition : le simulateur reste le seul à écrire dans `data/` et expose cet état par son API ; les autres lisent par l'API.
À valider par Ludo, puis à noter dans le journal des décisions (`docs/roles-et-conventions.md`).
