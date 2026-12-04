# of-maintenance : l'agent Maintenance (Antoine)

L'ordre des dépannages. `of-machines` qualifie l'état de chaque poste ; `of-maintenance` **priorise
les interventions**, affecte un technicien, propose une **cause probable** et émet la **file de
consignes** aux badges via le service ops. Il fait du **classement et de l'affectation** : il ne
tranche ni la cadence ni la validation humaine (c'est `of-chief`).

## Rôle

- **Prioriser** chaque alarme par un score déterministe `Score = 10·U + 5·I + 2·H` (urgence, impact,
  historique), sécurité en rang 0.
- **Décider maintenant ou plus tard** : urgence nulle → planifier dans la prochaine fenêtre sans
  production ; alarme chronique → orienter vers la logistique ou la qualité.
- **Affecter** un technicien par intervention dans la limite des techniciens disponibles, proposer
  un **mode dégradé** au `of-chief` quand le délai est trop court.
- **Proposer une cause probable** (variables qui bougent ensemble), à confirmer par le technicien.
- **Émettre la file** : `POST {{OPS_URL}}/tasks`, une consigne par rang, `instruction` ≤ 140 (la
  phrase lue à voix haute) et les champs riches dans `details`.

Procédure complète : skill [`priorisation-maintenance`](../../skills/priorisation-maintenance/SKILL.md).

## Source : le jumeau numérique live (pas de fichiers `data/`)

Le jumeau (`backend/`, conteneur Docker) est la **seule source de vérité**. L'agent interroge le
serveur MCP `twin` :

| Outil MCP | Usage |
| --- | --- |
| `twin__get_state` / `twin__get_variables` | état live des postes, variables, seuils, tampons (`buffer_out_veh`), goulot (`marry`) |
| `twin__get_forecast` | délai avant seuil ou casse (`eta_min`, `at_min`, `slope_per_min`) |
| `twin__get_events` | alarmes et événements |
| `twin__simulate` | coût chiffré (`vehicles_lost`, `total_cost_eur`) |

L'historique agrégé (1 an, simulé) est une **connaissance fixe du skill** :
`agents/skills/priorisation-maintenance/references/maintenance_history.json` — ce n'est pas une
lecture de `data/`. Régénération : `backend/tools/build_history_summary.py` (voir son README).

Correspondance anciens noms → stations v1 : `P1_EMBOUTISSAGE→stamp`, `P2_FERRAGE→weld`,
`P3_PEINTURE→paint`, `P4_HABILLAGE→trim`, `P5_MARIAGE→marry` (goulot), `P6_CONTROLE_QUALITE→qc`.

## Le canal badge : le service ops (pas de `badge_state.json`)

Les consignes passent par le service ops (`agents/ops/server.py`, port 8001 — contrat
`docs/api-agents.md §1`), lu par les badges (`hardware/`) et par la webapp technicien
(`mobile-app/`) :

- `GET {{OPS_URL}}/badges` : badges connus (`B-MAINT-1` = maintenance, etc.) ;
- `POST {{OPS_URL}}/tasks` `{incident_id, badge, priority 1-3, instruction ≤140, details}` : une
  consigne par rang.

Niveaux : urgence `U` → `priority` (U3→1, U2→2, U≤1→3). Les champs `criticite`, `cause_probable`,
`score`, `echeance`, `variables`, `texte_vocal` vont dans `details`.

## Installer sur un OpenClaw

Via le script d'équipe (idempotent) depuis la racine du dépôt :

```bash
agents/scripts/install.sh            # à blanc : rend les fichiers et valide le patch
agents/scripts/install.sh --apply    # installe et redémarre le gateway
```

`of-maintenance` est déclaré comme sous-agent de `of-chief` dans
`agents/openclaw/open-factory.patch.json5`, avec les skills `factory-twin` et
`priorisation-maintenance`, modèle `anthropic/claude-sonnet-5-5`.

## Tester

```bash
docker compose up -d --build                       # jumeau sur http://localhost:8080
uv run --env-file agents/ops/.env agents/ops/server.py   # service ops sur :8001
# Panne de démo : POST http://localhost:8080/api/v1/demo {"scenario":"wear","speed":30}
```

Interroge l'agent (« Priorise les dépannages »). Il doit lire le jumeau live (`weld`), calculer le
score, et **créer les tâches** : `curl -s http://127.0.0.1:8001/tasks?status=sent`.

## Ce qu'il ne fait pas

- Il ne tranche pas la cadence ni la validation humaine (c'est `of-chief`).
- Il n'appelle aucune route d'écriture du jumeau, d'escalade ou de validation.
- Il n'invente aucune valeur, aucun technicien, aucune pièce ; il cite toujours les identifiants.
- Il ne touche jamais à une variable de sécurité.
