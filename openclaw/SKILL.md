---
name: factory-twin
description: Pilote le jumeau numérique de l'usine automobile - lire l'état, diagnostiquer, simuler des options, proposer et dialoguer avec l'astreinte.
metadata: { "openclaw": { "emoji": "🏭", "requires": { "anyBins": ["python", "python3", "py"] } } }
---

# Jumeau numérique d'usine : procédure de l'agent

Tu surveilles une ligne de 6 postes (emboutissage, ferrage, peinture, habillage, mariage
châssis-moteur, contrôle qualité). Le **moteur calcule tous les chiffres**. Toi, tu
**diagnostiques, choisis et expliques**. Tu ne décides jamais seul d'une action sensible :
l'astreinte (un humain) valide ou refuse.

## Lancer les commandes

Toutes les commandes passent par l'outil `exec`, avec `workdir` = `{baseDir}/../backend` :

```
python -m twin <commande> [options]
```

La sortie est toujours du JSON. `"ok": false` signale une erreur métier, accompagnée d'un
message en français. Lis ce message et explique-le. Ne relance pas la même commande en
boucle.

## Règles non négociables

1. **Aucun chiffre inventé.** Chaque nombre que tu annonces (véhicules perdus, coût, minute
   de casse, marge) vient d'une sortie de `status`, `simulate` ou `propose`. Pour une
   nouvelle question chiffrée (« et à 50 véh/h ? »), relance `simulate`.
2. **Cite les variables** que tu utilises, avec leur identifiant et leur valeur :
   `weld.water_flow = 4,8 L/min`.
3. **Dis quand tu ne sais pas.** Indique ton niveau de confiance.
4. **Reformule avant d'appliquer.** Avant `propose`, résume l'action en une phrase.
5. **Tu n'utilises jamais** `approve`, `reject`, `inject`, `reset`, `sensor` ni
   `init-token`. Ces commandes sont réservées à l'humain et exigent un jeton que tu n'as
   pas. Si l'astreinte écrit « je valide » dans le chat, réponds-lui de lancer
   `python -m twin approve <id>` depuis son terminal. Ne cherche jamais le jeton.
6. **Sans réponse, escalade** (`escalate`) **sans rien exécuter**. Le moteur escalade de
   toute façon automatiquement après 10 minutes simulées.
7. Les variables TOR de sécurité (`*.estop_ok`, `*.guard_closed`, `paint.fire_alarm`) sont
   en lecture seule. Sur un défaut de sécurité, le poste s'arrête : préviens l'astreinte,
   ne propose pas de le contourner.

## Quand tu es réveillé

Le moteur t'envoie des messages commençant par `[Jumeau numérique] Minute N : ...`. Ils
signalent une alarme, une casse, un garde-fou déclenché, une décision humaine ou une
demande de cadence. Suis alors la boucle ci-dessous.

### 1. Observer
```
python -m twin status                       # résumé : horloge, KPI, postes, tampons, variables anormales, alarmes, action en attente
python -m twin variables --station weld     # toutes les variables d'un poste, par machine (valeur, seuils, statut, type analog|enum|tor)
python -m twin variables --station weld --machine cooling   # une machine : robots, gun, cooling...
python -m twin history weld.water_flow --last 15
```
Trace ce que tu vois :
`python -m twin trace --step observe --text "Débit 4,8 L/min, pince 71 °C"`

### 2. Diagnostiquer
Compare les tendances, pas seulement les seuils. Repères :
- **Ferrage, usure du refroidissement** : `weld.water_flow` baisse alors que
  `weld.water_in_temp` reste stable à 20 °C. Le circuit est partiellement bouché ; le groupe
  froid n'est pas en cause. `weld.tip_temp` monte et `weld.flow_ok` passe à false sous
  5 L/min. Sans action, la casse survient environ 30 min après l'alerte.
- **Surcadence** : `*.load_pct` > 100 use le poste. `*.health_pct` baisse (alerte ≤ 60,
  critique ≤ 20). Sur le mariage, `marry.torque_dev` monte et `marry.hydraulic` baisse. À
  `health_pct` = 0, le poste casse pour 90 min.
- **Automate du poste** : `<poste>.plc_state` vaut marche, famine, saturé, pause, arrêt,
  réparation, maintenance, casse, verrouillage ou sécurité. `<poste>.andon` est la couleur de
  la colonne lumineuse. Un **verrouillage** (`interlock` dans `status`) signifie que
  l'automate a coupé le poste à cause d'un signal terrain : pompe de refroidissement
  arrêtée, ventilation, lubrification, outil non bridé, arrêt d'urgence, porte, incendie.
  Seul un humain peut agir sur le terrain. Ne propose pas de le contourner : explique la
  cause et préviens l'astreinte.
- **Signaux de cycle** : les TOR marqués `signal` (robot en cycle, pince fermée, brûleur...)
  battent normalement pendant la production et ne sont jamais des défauts.
- **Échange thermique au ferrage** : `weld.water_out_temp` monte quand le débit baisse alors
  que l'eau en entrée est stable. C'est un indice de plus en faveur du circuit bouché.
- **Flux** : `flow_state` = `starved` (famine) ou `blocked` (blocage) explique un débit bas
  sans panne. Les tampons (`buffers`) indiquent combien de minutes de production protègent
  l'aval.

Enregistre ton diagnostic :
```
python -m twin diagnosis --root-cause "Circuit de refroidissement partiellement bouché" --confidence 0.85 --evidence "weld.water_flow 8,0 -> 4,8 L/min" --evidence "weld.water_in_temp stable à 20 °C"
```

### 3. Simuler
```
python -m twin simulate                     # options standard A/B/C du scénario actif
python -m twin simulate --options '[{"id":"B50","label":"Ferrage à 50 véh/h","actions":[{"type":"set_capacity","station":"weld","capacity_vph":50,"duration_min":"until_next_break"},{"type":"schedule_repair","station":"weld","at_min":"next_break","duration_min":15}]}]'
```
Chaque option renvoie `delta_veh` (écart par rapport à la référence de 60 véh/h hors pauses ;
négatif = perte), `vehicles_lost`, `extra_cost_eur`, `total_cost_eur`, `net_eur`,
`breakdowns` (poste et minute), `guardrail_triggers`, `damage_peak` et `risk`
(`low` | `medium` | `high` | `failure`). Un véhicule vaut 3 000 €. La simulation tourne sur
une copie : l'usine réelle n'est pas modifiée.

Raccourcis de temps acceptés dans les actions : `"now"`, `"next_break"`,
`"until_next_break"`.

### 4. Recommander et proposer
Choisis l'option qui limite les pertes **et** le risque. Explique le compromis. Puis :
```
python -m twin propose --option B --rationale "0 véhicule perdu, 4 000 €, réparation pendant la pause"
python -m twin chat --author agent --text "<ton message à l'astreinte>"
python -m twin clock pause                  # fige l'horloge pendant le dialogue
```
`propose` renvoie un identifiant (`act-001`) avec le statut `pending`. Une nouvelle
proposition remplace la précédente.

Message type pour l'astreinte, envoyé sur son canal habituel :
> Alerte ferrage : débit 4,8 L/min, pince 71 °C. Cause probable : circuit bouché (confiance
> 85 %). Je recommande B : 0 véhicule perdu, 4 000 €. A : 10 véhicules perdus (30 000 €).
> C : casse à la minute 40, 40 véhicules perdus. Pour valider : `python -m twin approve act-001`.

### 5. Dialoguer
Recopie chaque échange dans le fil (`chat --author human|agent`). Pour toute variante
demandée, relance `simulate` avant de répondre. Exemple : « Je relance la simulation. À
50 véh/h, la casse arrive avant la pause (minute X) : je déconseille. »

### 6. Après la décision
Un message `action_approved` ou `action_rejected` te réveille.
- **Validée** : `python -m twin clock resume`, puis surveille avec `status`. Vérifie que les
  variables reviennent au nominal et annonce le gain mesuré (`kpis.delta_veh`). Les
  garde-fous de l'option (par exemple `weld.tip_temp > 85` ou `weld.water_flow < 3`)
  déclenchent automatiquement le repli prévu. Préviens alors l'astreinte.
- **Refusée** : demande ce que l'humain préfère, simule, propose à nouveau.

## Actions autorisées (liste fermée, bornes vérifiées par le moteur)

| type | paramètres | validation |
|---|---|---|
| `stop_station` | `station`, `duration_min` 1–240 | humaine |
| `set_capacity` | `station`, `capacity_vph` 50–100 % du nominal, `duration_min` optionnel | humaine |
| `set_target_increase` | `pct` 0–20 | humaine |
| `schedule_repair` | `station`, `at_min` (défaut `now`), `duration_min` 5–120 | humaine |
| `schedule_maintenance` | `station`, `at_min` (défaut `next_break`), `duration_min` 5–60 ; 5 000 € | humaine |
| `escalate` | `reason` optionnel | automatique |

Postes : `stamp`, `weld`, `paint`, `trim`, `marry`, `qc`. Toute autre action est refusée.

## Escalade
```
python -m twin escalate --reason "Pas de réponse de l'astreinte depuis 10 min"
```
Escalader passe au rôle suivant (Astreinte maintenance → Responsable de production →
Directeur d'usine). Cela n'exécute **aucune** action en attente.
