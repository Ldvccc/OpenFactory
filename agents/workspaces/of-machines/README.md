# of-machines : l'agent Machines (Antoine)

Les yeux de la ligne. L'agent `of-machines` surveille **en temps réel** les **6 postes** de la
ligne automobile (emboutissage, ferrage, peinture, habillage, mariage, contrôle qualité),
qualifie la **criticité dynamique** d'une anomalie et renvoie un **fait chiffré** au chef
d'usine (`of-chief`). Il fait de la **lecture et du diagnostic seulement** : il ne décide pas,
ne parle pas à l'astreinte humaine, ne propose ni n'escalade aucune action.

## Rôle

- **Surveiller les 6 postes** : lit les variables (`analog` / `enum` / `tor`) de chaque poste
  via le jumeau, compare `value` aux seuils `warn`/`crit` (sens `direction`) et donne le
  `status` (`normal` / `warning` / `critical`) et l'`andon`.
- **Détecter les alarmes** : via `twin__get_events` et les alarmes de `twin__get_state`. Les
  TOR de sécurité (`*.estop_ok`, `*.guard_closed`, `paint.fire_alarm`, `safety: true`) sont en
  lecture seule et signalées en premier.
- **Qualifier la criticité dynamique** : une panne n'est grave que selon le workflow. L'agent
  calcule la **marge** — marge aval (`buffer_out_veh` du poste / cadence du poste suivant × 60)
  et marge amont ((capacité − niveau) du tampon amont / cadence du poste précédent × 60) — et
  prend la plus courte : **bloquante immédiate** (< 5 min ou goulot), **court terme** (5–15 min)
  ou **non bloquante** (≥ 15 min). Le calcul **explique** le résultat ; le **délai annoncé**
  vient de `twin__get_forecast` (`eta_min`, `at_min`) et le **coût** de `twin__simulate`
  (`vehicles_lost`, `total_cost_eur`) — jamais d'un chiffre inventé.
- **Renvoyer un fait chiffré** à `of-chief` : poste, statut, variables en alarme, tendance,
  criticité, délai, coût, indices de diagnostic.

Le détail de la procédure est dans le skill [`etat-machines`](../../skills/etat-machines/SKILL.md).

## Source : le jumeau numérique live (pas de fichiers `data/`)

Le jumeau (`backend/`, conteneur Docker) est la **seule source de vérité**. L'agent ne lit
**aucun** fichier `data/` à l'exécution (ce sont des fixtures statiques). Il interroge le
jumeau par le serveur MCP `twin` :

| Outil MCP | Usage |
| --- | --- |
| `twin__get_state` / `twin__get_variables` | état live des postes et des variables |
| `twin__get_forecast` | délai avant seuil ou casse (`eta_min`, `at_min`) |
| `twin__get_events` | alarmes et événements |
| `twin__simulate` | impact chiffré (€, véhicules perdus) sur une copie |

Repli sans MCP : les routes de **lecture** REST sont publiques, p. ex.
`GET http://localhost:8080/api/v1/state?view=all`, `/forecast`, `/events`. La simulation exige
la clé agent, déclarée dans la config du serveur MCP (voir ci-dessous), jamais dans le skill.

Correspondance anciens noms → stations v1 : `P1_EMBOUTISSAGE`→`stamp`, `P2_FERRAGE`→`weld`,
`P3_PEINTURE`→`paint`, `P4_HABILLAGE`→`trim`, `P5_MARIAGE`→`marry` (goulot),
`P6_CONTROLE_QUALITE`→`qc`.

## Installer sur un OpenClaw

Prérequis : le jumeau v1 lancé (`docker compose up -d --build` à la racine → API sur
`http://localhost:8080`, cf. `backend/README.md` et `shared/AGENT_INTEGRATION.md`).

```bash
# 1. Créer l'agent isolé avec son workspace et son modèle
openclaw agents add of-machines \
  --workspace ~/.openclaw/workspace-machines \
  --model anthropic/claude-sonnet-5-5

# 2. Installer le skill dans le workspace de l'agent
mkdir -p ~/.openclaw/workspace-machines/skills/etat-machines
cp agents/skills/etat-machines/SKILL.md \
   ~/.openclaw/workspace-machines/skills/etat-machines/SKILL.md

# 3. Installer le skill factory-twin (procédure MCP partagée) depuis openclaw/
mkdir -p ~/.openclaw/workspace-machines/skills/factory-twin
cp -R openclaw/. ~/.openclaw/workspace-machines/skills/factory-twin/

# 4. Vérifier l'agent et les 12 outils du jumeau
openclaw agents list
openclaw mcp doctor twin --probe
```

Vérifie les options avec `openclaw agents add --help` si ta version du CLI diffère.

### Clé / variables nécessaires (aucune valeur secrète ici)

Le serveur MCP `twin` se déclare dans `~/.openclaw/openclaw.json` (hors dépôt) avec la **clé
agent** en en-tête `Authorization: Bearer ${TWIN_AGENT_KEY}` — la variable d'environnement du
gateway, jamais écrite dans le dépôt (voir `shared/AGENT_INTEGRATION.md` §3) :

| Variable | Rôle | Où |
| --- | --- | --- |
| `TWIN_AGENT_KEY` | clé agent (lecture + simulation) | env du gateway, référencée par `openclaw.json` |
| `TWIN_URL` | base du jumeau, défaut `http://localhost:8080` | config du skill / repli curl |

**Ne jamais** donner `TWIN_HUMAN_TOKEN` à OpenClaw : l'API refuse (403) toute validation,
injection ou avance du temps faite avec la clé agent.

### Modèle

Définis le modèle de l'agent sur **`anthropic/claude-sonnet-5-5`** (option `--model`, ou la
config OpenClaw de l'agent). C'est le modèle attendu, identique aux autres agents OpenFactory.

## Tester avec le conteneur

```bash
# Jumeau + console sur http://localhost:8080 (depuis la racine du dépôt)
docker compose up -d --build

# Répétition reproductible : usine neuve, vitesse, panne « wear » (ferrage), horloge en marche
#   via la console (saisir le jeton humain puis « Démo wear »), ou :
#   POST http://localhost:8080/api/v1/demo {"scenario":"wear","speed":30}

# Lecture publique directe (sans clé), pour vérifier la source live
curl -s http://localhost:8080/api/v1/state?view=all
curl -s http://localhost:8080/api/v1/forecast
```

Puis interroge l'agent (« État du ferrage ? ») : il doit lire le jumeau live (`weld`),
qualifier la criticité, et citer le délai (`get_forecast`) et le coût (`simulate`) sans jamais
proposer de décision.

## Ce qu'il ne fait pas

- Il ne choisit pas entre plusieurs options de réparation (le chef d'usine arbitre).
- Il n'appelle aucune route d'écriture, de proposition, d'escalade ou de validation.
- Il ne parle pas à l'astreinte humaine.
- Il n'invente aucune valeur : si une variable manque ou est ancienne, il le dit.
