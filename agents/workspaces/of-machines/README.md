# of-machines : l'agent Machines (Antoine)

Les yeux de la ligne. L'agent `of-machines` surveille les **6 postes** de la ligne
automobile (emboutissage, ferrage, peinture, habillage, mariage, contrôle qualité),
détecte les alarmes, qualifie leur **criticité dynamique** et répond au CEO. Il ne décide
pas de la stratégie et ne parle pas à l'astreinte humaine : il fournit les faits, le CEO arbitre.

## Rôle

- **Surveiller les 6 postes** : lit les variables analogiques et TOR de chaque poste,
  les compare au nominal et aux seuils, et donne le statut (`normal`, `alerte`, `critique`, `arrete`).
- **Détecter les alarmes** : seuils haut/bas, écart au nominal (% ou absolu), et variables
  TOR (alarme dès que l'état diffère du normal). Les TOR de sécurité (`estop_ok`,
  `guard_closed`, `paint.fire_alarm`) sont en lecture seule et signalées en premier.
- **Calculer la criticité dynamique** : une panne n'est grave que selon le workflow.
  L'agent calcule lui-même la **marge** à partir des niveaux de tampons (`buffers`) et des
  cadences — marge aval (le poste suivant tourne tant que le tampon de sortie n'est pas vide)
  et marge amont (le poste précédent se bloque quand son tampon est plein). La plus courte des
  deux qualifie la panne : **bloquante immédiate** (< 5 min, ou goulot, ou tampon sous seuil
  critique), **bloquante à court terme** (5–15 min) ou **non bloquante** (≥ 15 min), avec le
  coût estimé (`cout_arret_eur_par_min`).
- **Répondre au CEO** : poste, statut, variables en alarme, tendance, criticité, coût/minute,
  indices de diagnostic.

Le détail du raisonnement est dans le skill [`etat-machines`](../../skills/etat-machines/SKILL.md).

## Fichiers lus (données du dépôt)

L'agent lit **uniquement** ces trois fichiers, relatifs à la racine du dépôt (ce sont les
données réelles versionnées dans `data/`, pas des copies locales) :

| Fichier | Contenu utilisé |
| --- | --- |
| `data/layout.json` | Les 6 postes, variables analogiques/TOR, valeurs et seuils, `upstream`/`downstream`, `goulot`, `cout_arret_eur_par_min`, `scenario_panne` du ferrage |
| `data/stocks.json` | Les tampons entre postes (`buffers` : `niveau_actuel_veh`, `capacite_max_veh`, `seuil_critique_bas_veh`) et les stocks composants |
| `data/factory_state.json` | État global : minute simulée, production, finances, `alertes_actives`, techniciens, pièces |

L'agent relit ces fichiers à chaque question (ils changent dans le temps) et n'écrit jamais dedans.

## Installer sur un OpenClaw

Prérequis : le dépôt OpenFactory cloné en local (l'agent lit `data/` depuis la racine du dépôt).

```bash
# 1. Créer l'agent isolé avec son workspace et son modèle
openclaw agents add of-machines \
  --workspace ~/.openclaw/workspace-machines \
  --model anthropic/claude-sonnet-5-5

# 2. Installer le skill dans le workspace de l'agent
mkdir -p ~/.openclaw/workspace-machines/skills/etat-machines
cp agents/skills/etat-machines/SKILL.md \
   ~/.openclaw/workspace-machines/skills/etat-machines/SKILL.md

# 3. Vérifier
openclaw agents list
```

Vérifie les options disponibles avec `openclaw agents add --help` si ta version du CLI diffère.

### Modèle

Définis bien le modèle de l'agent dans la config sur **`anthropic/claude-sonnet-5-5`**
(option `--model` ci-dessus, ou dans la config OpenClaw de l'agent). C'est le modèle attendu
pour cet agent.

## Ce qu'il ne fait pas

- Il ne choisit pas entre plusieurs options de réparation (le CEO arbitre).
- Il ne modifie aucun fichier de données.
- Il n'invente aucune valeur : si une variable manque ou est ancienne, il le dit.
