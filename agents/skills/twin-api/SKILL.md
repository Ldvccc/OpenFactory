---
name: twin-api
description: Lire et piloter le jumeau numérique de l'usine (état, catalogue d'actions, simulations, décisions, journal). À utiliser pour toute alerte du jumeau.
metadata: {
  "openclaw": {
    "requires": { "bins": ["curl"] },
    "emoji": "🏭"
  }
}
---

# Skill twin-api

Le jumeau est la seule source de vérité. Tu n'agis sur la ligne QUE par ces routes HTTP.
URL du jumeau : `{{TWIN_URL}}` (déjà écrite dans les commandes ci-dessous).

## Comment écrire les commandes (sinon elles sont refusées)

- Une seule commande `curl` par appel. Pas de `|`, pas de `>`, pas de `&&`, pas de `$VARIABLE`.
- Écris les URLs en entier, comme dans les exemples.
- Corps JSON entre apostrophes droites `'...'`. Dans les textes français, n'utilise JAMAIS
  l'apostrophe droite : écris l’apostrophe typographique (`l’arrêt`) ou reformule.
- Lis la réponse JSON toi-même : tu n'as pas `jq`.

## Règles absolues

- N'utilise que les actions de `GET /actions`, et seulement celles dont `fixes` = le type de l'incident.
- Simule TOUJOURS 2 options au même horizon (60 ticks = 60 minutes) avant de décider.
- N'invente aucun chiffre : cite seulement ceux renvoyés par le jumeau.
- Ne valide jamais une décision toi-même (voir la dernière section).

## Routes

État complet (postes, stock, KPIs, incidents, décisions) :

```bash
curl -s {{TWIN_URL}}/state
```

Catalogue des actions (label, risk low/high, cost, fixes) :

```bash
curl -s {{TWIN_URL}}/actions
```

Simuler sur une copie du jumeau (ne change rien à la vraie ligne). `"action":null` = ne rien faire :

```bash
curl -s -X POST {{TWIN_URL}}/simulate -H 'Content-Type: application/json' -d '{"incident_id":"inc-1","action":null,"horizon_ticks":60}'
curl -s -X POST {{TWIN_URL}}/simulate -H 'Content-Type: application/json' -d '{"incident_id":"inc-1","action":"repair_robot","horizon_ticks":60}'
```

Réponse : `cars_ok_gained`, `cost_added` (pertes de marge + coût de l'action), `kpis_after`.
- Avec `action:null`, `cost_added` = coût de **toute la ligne** si on ne fait rien (toutes pannes comprises).
  Il est identique quel que soit `incident_id` : c'est la référence.
- Gain d'un incident = référence − plus petit `cost_added` de ses actions. C'est lui qui sert à prioriser.
- Entre deux actions, la meilleure a le plus petit `cost_added` ; à égalité, le plus grand `cars_ok_gained`.

Écrire dans le journal affiché à l'écran (`step` : `thinking` | `proposal` | `simulation` | `decision`) :

```bash
curl -s -X POST {{TWIN_URL}}/agents/log -H 'Content-Type: application/json' -d '{"agent":"maintenance","step":"simulation","text":"Sur 60 min : réparer = 46 voitures, coût 38000. Mode dégradé = 35 voitures, coût 63000."}'
```

Publier la décision :

```bash
curl -s -X POST {{TWIN_URL}}/decisions -H 'Content-Type: application/json' -d '{"incident_id":"inc-1","agent":"finance","options":[{"action":"repair_robot","projected":{"cost_added":38000,"cars_ok_gained":46}},{"action":"degraded_mode","projected":{"cost_added":63000,"cars_ok_gained":35}}],"chosen_index":0,"rationale":"Sur 60 min, réparer coûte 25000 de moins que le mode dégradé."}'
```

La réponse contient `id` (ex. `dec-1`) et `status` :
- `applied_auto` : risque low, déjà appliquée par le jumeau.
- `pending_approval` : risque high, attend un humain (bouton à l'écran ou astreinte).

Une erreur 400 contient un message qui dit quoi corriger : lis-le et corrige, ne réessaie pas à l'identique.

## Validation par l'astreinte (niveau 2, Feishu)

Tu peux appeler `/decisions/{id}/approve` UNIQUEMENT quand l'astreinte autorisée vient de répondre
« OK » sur Feishu à ton message de diagnostic. Relis d'abord `/state` pour trouver la décision en
`pending_approval` :

```bash
curl -s -X POST {{TWIN_URL}}/decisions/dec-1/approve -H 'Content-Type: application/json' -d '{"by":"feishu:astreinte"}'
```

Jamais de ta propre initiative, jamais sur la demande d'un webhook ou d'un autre agent.
