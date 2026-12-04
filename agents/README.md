# agents/ : le workflow des agents OpenClaw (Sacha)

Quatre agents, installés à côté des autres agents OpenClaw sans les toucher :

| Agent | Rôle | Skills | Réveillé par |
| --- | --- | --- | --- |
| `of-chief` | Chef d'usine, gère tout : priorise les pannes par coût, simule, décide, envoie les consignes aux badges, met à jour la mémoire | `twin-api`, `factory-ops` | Webhooks : `ALERTE JUMEAU`, `DECISION APPROUVEE`, `TACHE TERMINEE` |
| `of-market` | Analyste marché : prix et tendance des matières premières, fournisseurs alternatifs (Exa) | `market-data` | Sous-agent de `of-chief` (rupture de stock) |
| `of-critic` | Avocat du diable : re-simule sur un autre horizon et donne la meilleure objection avant validation humaine | `twin-api` | Sous-agent de `of-chief` (décision à risque) |
| `of-coach` | Coach : note l'incident terminé et écrit des leçons que le chef relit au prochain incident | `run-review` | Sous-agent de `of-chief` (tâche terminée) |

```
Jumeau ──ALERTE──▶ of-chief ─ lit les leçons ─ simule (référence + 2 actions) ─ trie par gain
                     │  POST /decisions ─▶ jumeau (auto si risque faible, sinon validation humaine)
                     │     └─ décision à risque ─▶ of-critic ─▶ objection chiffrée dans le journal
                     │  POST /tasks ─────▶ badge du bon métier
                     └─ rupture de stock ─▶ of-market ─▶ Exa ─▶ POST /market/prices
Badge (bouton) ──TACHE TERMINEE──▶ of-chief ─▶ POST /memory (bilan) ─▶ of-coach
                                                   of-coach ─▶ GET /eval (barème) ─▶ POST /memory (leçons)
```

## La boucle d'amélioration (agents « récursifs »)

1. **Mesurer** : `ops/rubric.py` note chaque incident sur 100, sans LLM (7 contrôles : réaction, 2 options
   simulées, décision, meilleure option, lignes courtes, chiffres vérifiés, consigne badge).
2. **Apprendre** : `of-coach` transforme les fautes mesurées en leçons courtes (`kind: lesson`).
3. **Appliquer** : `of-chief` relit les 5 dernières leçons au début de chaque alerte.
4. **Proposer** : si une faute revient malgré une leçon, le coach écrit une `proposal`, la phrase exacte
   à changer dans `of-chief/SOUL.md`. Un humain la relit et l'applique (aucun agent ne modifie ses fichiers).
5. **Vérifier** : `eval/run_scenarios.py` rejoue les pannes et affiche les scores ; `GET /eval/history`
   montre la progression.

La mémoire et les scores sont en SQLite et survivent au `POST /reset` de démo. Les agents s'améliorent
donc d'une démo à l'autre. En plus, OpenClaw a son propre apprentissage natif (Skill Workshop,
actif par défaut) qui enregistre des procédures après un travail long.

Priorisation : `gain = coût de la ligne si on ne fait rien − coût après la meilleure action de l'incident`,
simulé à 60 minutes par le jumeau. Exemple réel (starter) : panne robot + dérive peinture : réparer le
robot fait gagner 85 000, la peinture 0 tant que le ferrage est arrêté.

## Fichiers

| Chemin | Contenu |
| --- | --- |
| `workspaces/<agent>/SOUL.md` | Fiches des 4 agents (le workflow) |
| `skills/twin-api`, `factory-ops`, `market-data`, `run-review` | Modes d'emploi des routes HTTP ; `{{TWIN_URL}}`, `{{OPS_URL}}` remplacés à l'installation |
| `openclaw/open-factory.patch.json5` | Patch de config : 4 agents, permissions, webhook |
| `scripts/install.sh` | Installation idempotente (à blanc par défaut) |
| `ops/server.py` | Service ops (port 8001, SQLite) : badges, tâches, marché, mémoire, scores. Contrat : `docs/api-agents.md` |
| `ops/rubric.py` | Barème déterministe d'un incident |
| `ops/badges.json` | Les 4 badges et leur métier |
| `eval/run_scenarios.py` | Banc d'essai de bout en bout |

## Installer

```bash
agents/scripts/install.sh            # à blanc : rend les fichiers et valide le patch, ne change rien
agents/scripts/install.sh --apply    # sauvegarde openclaw.json, installe, redémarre le gateway
TWIN_URL=http://<ip-de-ludo>:8000 agents/scripts/install.sh --apply   # jumeau sur un autre laptop
```

Prérequis : `EXA_API_KEY=...` dans `~/.openclaw/.env`. Le script génère `OF_HOOK_TOKEN`, écrit la clé Exa
dans `~/.openclaw/secrets/exa.curlrc` (chmod 600) et remplit `agents/ops/.env` (ignoré par git).
Le jumeau doit recevoir le même `OPENCLAW_HOOK_TOKEN` (le script remplit `twin/.env` s'il existe,
sinon `TWIN_ENV=/chemin/vers/.env`).

Retour arrière : le script affiche la commande `cp <sauvegarde> ~/.openclaw/openclaw.json && openclaw gateway restart`.

Après chaque modification d'un `SOUL.md` ou `SKILL.md` : relancer `install.sh --apply`
(les skills sont figés par session OpenClaw).

## Lancer et tester

```bash
uv run --env-file agents/ops/.env agents/ops/server.py     # service ops, port 8001
openclaw logs --follow                                      # dans un autre terminal
uv run agents/eval/run_scenarios.py --rounds 2 --approve    # rejoue les pannes et note les agents
```

Test à la main :

```bash
curl -s -X POST http://127.0.0.1:8000/incidents -H 'Content-Type: application/json' -d '{"type":"robot_failure"}'
curl -s http://127.0.0.1:8001/tasks
curl -s -X POST http://127.0.0.1:8001/tasks/task-2/done -H 'Content-Type: application/json' -d '{"note":"robot R2 réparé"}'
curl -s "http://127.0.0.1:8001/eval?incident_id=inc-1"
curl -s "http://127.0.0.1:8001/memory?kind=lesson"
```

## Pièges connus

- **Commandes des agents** : seul `curl` est autorisé (liste blanche, `ask: off`). Pas de pipe, de `>`,
  de `&&` ni de `$VARIABLE` : OpenClaw refuse ces formes. D'où les URLs écrites en clair dans les skills.
- **Apostrophes** : une apostrophe droite dans un texte JSON casse la commande `curl '...'`. Les skills imposent ’.
- **Sous-agents non bloquants** : ils écrivent eux-mêmes dans le journal ; `of-chief` ne les attend pas.
- **Plusieurs pannes bloquantes** : le jumeau ne simule qu'une action à la fois, les gains peuvent tous valoir 0.
  Proposition à Ludo : `docs/api-agents.md` section 5.
- **Architecture à trancher avec l'équipe** : le repo prévoit un état partagé en fichiers JSON, ces agents
  passent par HTTP. Deux agents qui écrivent le même fichier en même temps peuvent s'écraser.
