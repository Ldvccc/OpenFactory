# agents/ : le workflow des agents OpenClaw (Sacha)

Six agents, installés à côté des autres agents OpenClaw sans les toucher. Les identifiants `of-*` ne
changent jamais (la web app et les scripts s'appuient dessus) ; les noms affichés viennent de `IDENTITY.md`.
Tous lisent le jumeau par son serveur MCP (`twin__*`, skill `factory-twin`), sur Claude Sonnet 5.5.

| Nom | Id | Rôle | Skills en plus | Lancé par |
| --- | --- | --- | --- | --- |
| ATLAS | `of-chief` | Directeur d'usine : diagnostique, simule, propose une action à valider, envoie les consignes aux badges | `factory-ops` | Réveil du jumeau (`[Jumeau numérique]`), service ops (`TACHE TERMINEE`…), Chat (`COPILOTE.`) |
| TITAN | `of-machines` | Opérations (Antoine) : état des 6 postes, marges des tampons, criticité dynamique, lecture seule | `etat-machines` | ATLAS à chaque alarme, Chat |
| MEDIC | `of-maintenance` | Maintenance (Antoine) : ordre des dépannages, technicien, file de consignes rendue à ATLAS | `priorisation-maintenance` | ATLAS sur panne machine, Chat |
| MERCURY | `of-market` | Achats : prix des matières et fournisseurs via Exa (seul accès web) | `market-data` | ATLAS (stock, coût matière), Chat |
| ORACLE | `of-coach` | Amélioration continue : note l'incident, écrit les leçons relues au suivant | `run-review` | ATLAS en arrière-plan (alarme résolue) |
| SENTINEL | `of-critic` | Risques : re-simule une action en attente sur deux horizons, objection chiffrée | aucun | ATLAS en arrière-plan (action à risque) |

```
Jumeau ──réveil──▶ ATLAS ─ diagnostic ─┬─▶ TITAN  (marges, criticité)      ─┐
                                       ├─▶ MEDIC  (file de dépannages)      ─┤ faits rendus à ATLAS
                                       └─▶ MERCURY (prix, si stock en jeu)  ─┘
                   ATLAS ─ simulate A/B/C ─ propose_action ─▶ validation humaine (Console)
                   ATLAS ─ POST /tasks ─▶ badge / appli technicien (mobile-app/)
Badge FAIT ──TACHE TERMINEE──▶ ATLAS ─▶ ORACLE (score /eval, leçons en mémoire)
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
docker compose up -d                                        # jumeau (8080), depuis la racine
uv run --env-file agents/ops/.env agents/ops/server.py     # service ops, port 8001
TWIN_URL=http://127.0.0.1:8080 OPS_URL=http://127.0.0.1:8001 agents/scripts/install.sh          # à blanc
TWIN_URL=http://127.0.0.1:8080 OPS_URL=http://127.0.0.1:8001 agents/scripts/install.sh --apply  # installe
openclaw logs --follow                                      # dans un autre terminal
```

### Tester TITAN (méthode d'Antoine) et le voir dans la console OpenClaw

1. Provoquer une panne (action humaine, jeton humain) :
   `curl -s -X POST http://127.0.0.1:8080/api/v1/faults -H "Authorization: Bearer $TWIN_HUMAN_TOKEN" -H 'Content-Type: application/json' -d '{"station":"weld","duration_min":60}'`
   (ou le bouton de panne de la Console de la web app).
2. Interroger TITAN par le gateway, dans sa session principale :
   `openclaw agent --agent of-machines "--message=Diagnostic : poste weld, panne en cours."`
3. Ouvrir http://127.0.0.1:18789/chat/of-machines : la question, les appels d'outils `twin__*` et la
   réponse y sont. Attendu : tableau des postes avec marges amont et aval, criticité (immédiate, court
   terme ou non bloquante), délai du moteur (`get_forecast`), coût simulé, indices de cause.

Depuis la web app : Chat, agent TITAN, action « Station diagnosis ». Ces questions passent par une
session dédiée (`webapp-…`), visible dans la liste des sessions de la console OpenClaw.

## Pièges connus

- **Commandes des agents** : seul `curl` est autorisé (liste blanche, `ask: off`). Pas de pipe, de `>`,
  de `&&` ni de `$VARIABLE` : OpenClaw refuse ces formes. D'où les URLs écrites en clair dans les skills.
- **Apostrophes** : une apostrophe droite dans un texte JSON casse la commande `curl '...'`. Les skills imposent ’.
- **Sous-agents non bloquants** : ils écrivent eux-mêmes dans le journal ; `of-chief` ne les attend pas.
- **Langue** : les agents répondent dans la langue de la question ; tout ce qui s'affiche (consignes de
  badge, journal, messages à l'astreinte) est en anglais, comme la web app.
