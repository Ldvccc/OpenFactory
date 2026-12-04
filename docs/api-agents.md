# Contrat d'API : extension pour le workflow des agents (PROPOSITION)

v0.2 · 2026-12-04 · Sacha · À relire par Ludo (jumeau) et par l'équipe badges

Ce document complète le contrat du jumeau. Il décrit le **service ops des agents**
(`agents/ops/server.py`, port 8001, base SQLite) : badges, tâches, prix marché, mémoire et scores.
Proposition de répartition : le jumeau (Ludo) garde la simulation, le service ops (Sacha) garde l'état
du workflow. Si l'équipe préfère tout mettre dans le jumeau, ces routes s'y déplacent telles quelles.

Principe : **l'état vit dans le jumeau**, pas dans la conversation des agents. Un badge, l'écran
ou un agent peut redémarrer : il relit l'état et reprend.

## 1. Badges et tâches (consignes envoyées aux opérateurs)

| Méthode et route | Appelée par | Corps | Réponse |
| --- | --- | --- | --- |
| `GET /badges` | Agent chef | — | `[{id, name, role, station}]` ; `role` ∈ `maintenance`, `logistique`, `qualite`, `production` |
| `POST /tasks` | Agent chef | `{incident_id, badge, priority, instruction, decision_id?, details?}` | La tâche créée, `status: "sent"` |
| `GET /tasks?status=&badge=` | Badge, front, agent | — | Liste des tâches (filtres facultatifs `status`, `badge`), la plus récente en dernier |
| `POST /tasks/{id}/ack` | Badge | `{by?, details?}` | `status: "ack"`. Avec `details.reason` (choix du technicien), réveille le chef (`CHOIX TECHNICIEN`) pour réordonner |
| `POST /tasks/{id}/progress` | Badge (bouton) | `{by?}` | `status: "en_cours"` (intervention en cours) |
| `POST /tasks/{id}/done` | Badge (bouton) | `{by?, note?, details?}` | `status: "done"` ; `details` fusionné (p. ex. `cause_confirmee`) ; déclenche `task_done` |
| `POST /tasks/{id}/refuse` | Badge (bouton) | `{by?, note?, details?}` | `status: "refused"` ; réveille le chef (`TACHE PAS FAITE`, escalade) |

- `priority` : 1 (urgent) à 3. L'agent la calcule à partir du coût simulé de l'inaction.
- `instruction` : 140 caractères maximum, en français parlé (elle est lue par la synthèse vocale du badge).
- `details` (facultatif, ajouté pour `of-maintenance` et la webapp technicien) : objet libre de contexte
  affiché sur le badge (`criticite`, `cause_probable`, `score`, `echeance`, `variables`, `probleme`…).
  Il ne remplace pas `instruction` (la phrase lue à voix haute).
- Statuts : `sent → ack → en_cours → done`, ou `refused` (PAS FAIT). `refused` réveille le chef pour escalade.
- Un badge interroge `GET /tasks?status=sent` chaque seconde, filtre sur son `id`, puis `ack`/`progress`/`done`/`refuse`.

## 2. Données marché (écrites par l'agent `of-market`)

| Méthode et route | Appelée par | Corps | Réponse |
| --- | --- | --- | --- |
| `POST /market/prices` | Agent marché | `{material, value?, unit?, currency?, trend?, source_url, published?, note}` | L'observation enregistrée (`id`, `t`) |
| `GET /market/prices` | Front, agents | — | Dernière observation par matière |

- `value` est **nul** si aucune source ne donne de chiffre explicite. L'agent n'invente jamais de prix.
- `trend` ∈ `up`, `down`, `stable`, `unknown`.
- Ces données servent au contexte et au pitch. Elles ne remplacent jamais les coûts de `twin/config/line.json`.

## 3. Mémoire des agents (la « DB » de l'équipe Alerte)

| Méthode et route | Appelée par | Corps | Réponse |
| --- | --- | --- | --- |
| `POST /memory` | Agents | `{agent, kind, incident_id?, text}` ; `kind` ∈ `incident_summary`, `lesson`, `proposal`, `market_note` | L'entrée créée |
| `GET /memory?kind=&limit=` | Agents, front (historique) | — | Les `limit` dernières entrées (10 par défaut), filtrables par type |

La mémoire survit au `POST /reset` de démo (sauf `?all=true`) : c'est elle qui fait progresser les agents.

## 3 bis. Scores des déroulés (boucle d'amélioration)

| Méthode et route | Appelée par | Réponse |
| --- | --- | --- |
| `GET /eval?incident_id=&save=` | Agent coach, banc d'essai | `{score, checks, violations, reaction_ticks}` calculé par `agents/ops/rubric.py` |
| `GET /eval/history` | Front, pitch | Les derniers scores, pour montrer la progression |

## 4. Webhooks vers OpenClaw (le jumeau réveille l'agent chef)

Même format que l'existant (`POST {OPENCLAW_HOOK_URL}`, `agentId: of-chief`, `deliver: false`), avec un
message qui commence par un mot-clé lisible par l'agent :

| Événement du jumeau | Début du message | Ce que fait l'agent |
| --- | --- | --- |
| Incident créé (existe déjà) | `ALERTE JUMEAU.` | Priorise, simule, décide, envoie la consigne |
| Décision approuvée par un humain | `DECISION APPROUVEE.` | Envoie la consigne d'exécution au badge |
| Tâche terminée sur un badge | `TACHE TERMINEE.` | Met à jour la mémoire, traite la panne suivante |

Variable côté jumeau : `OPENCLAW_AGENT_ID=of-chief`.

**Clé anti-doublon (`Idempotency-Key`) : obligatoire et unique par démo.** OpenClaw ignore pendant
5 minutes un webhook dont la clé et le message ont déjà été vus. Comme les ids repartent à `inc-1`
après `/reset`, la clé `twin-inc-1` fait disparaître la 2e alerte (bug mesuré au banc d'essai : agent
jamais réveillé, score 0). Format recommandé : `twin-<id de run renouvelé à chaque /reset>-<incident>`.

## 5. Optionnel : simuler plusieurs actions à la fois

Constat sur le jumeau actuel : avec une panne robot + une rupture de pare-brise, réparer l'une OU l'autre
ne change rien au coût (153 000 dans les deux cas), car l'autre bloque toujours la ligne. L'agent ne peut
donc pas mesurer l'effet combiné. Proposition rétrocompatible :
`POST /simulate` accepte aussi `{"actions":[{"incident_id","action"}...], "horizon_ticks"}`.

## 6. Nouveaux types d'événements (`GET /events`)

`task_sent`, `task_ack`, `task_done`, `market_price`, `memory_written`.
Le front peut les afficher dans le journal comme les `agent_log`.
