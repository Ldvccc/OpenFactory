---
name: factory-ops
description: Envoyer des consignes aux badges des opérateurs (tâches), lire leur avancement, et écrire dans la mémoire de l'usine. À utiliser après chaque décision et quand une tâche est terminée.
metadata: {
  "openclaw": {
    "requires": { "bins": ["curl"] },
    "emoji": "📟"
  }
}
---

# Skill factory-ops

Routes des badges, des tâches et de la mémoire. URL : `{{OPS_URL}}` (déjà écrite ci-dessous).
Contrat complet : `docs/api-agents.md` du repo.

Mêmes règles d'écriture que le skill twin-api : une seule commande `curl`, pas de `|`, `>`, `&&`
ni `$VARIABLE`, et jamais d'apostrophe droite dans les textes (utilise ’).

## Badges

```bash
curl -s {{OPS_URL}}/badges
```

Chaque badge a un `role` : `maintenance` (robots, ferrage), `logistique` (stock, magasin),
`qualite` (peinture, défauts), `production` (chef de ligne : validations). Choisis le badge
dont le `role` correspond au métier de l'incident.

## Envoyer une consigne (tâche)

```bash
curl -s -X POST {{OPS_URL}}/tasks -H 'Content-Type: application/json' -d '{"incident_id":"inc-1","badge":"B-MAINT-1","priority":1,"decision_id":"dec-1","instruction":"Ferrage : réparez le robot R2 maintenant. Arrêt prévu 20 minutes. Appuyez sur le bouton quand c’est fini."}'
```

- `instruction` : 140 caractères maximum, phrase parlée (lue à voix haute par le badge),
  verbe d'action à l'impératif, le poste et l'objet nommés. Pas d'abréviation, pas de code.
- `priority` : 1 pour l'incident au coût d'inaction le plus élevé, puis 2, puis 3.
- Une seule tâche active par incident et par badge : vérifie `GET /tasks` avant d'en créer une.

## Suivre les tâches

```bash
curl -s {{OPS_URL}}/tasks
curl -s "{{OPS_URL}}/tasks?status=done"
```

Statuts : `sent` → `ack` (lue par l'opérateur) → `done` (bouton du badge).

## Mémoire de l'usine

Lire les 5 dernières leçons du coach (à faire au début de chaque alerte, et à appliquer) :

```bash
curl -s "{{OPS_URL}}/memory?kind=lesson&limit=5"
```

Types de mémoire : `incident_summary` (bilan, écrit par le chef), `lesson` et `proposal` (écrits par le
coach), `market_note` (écrit par l'analyste marché). La mémoire survit aux `/reset` de démo.

Écrire un bilan quand une tâche est terminée (`kind` : `incident_summary`) :

```bash
curl -s -X POST {{OPS_URL}}/memory -H 'Content-Type: application/json' -d '{"agent":"of-chief","kind":"incident_summary","incident_id":"inc-1","text":"inc-1 robot_failure R2 : repair_robot choisi (coût simulé 38000 contre 63000). Validé par humain, fait par B-MAINT-1."}'
```

Un bilan cite uniquement des faits lus dans le jumeau ou dans `/tasks` : incident, action,
chiffres simulés, qui a validé, qui a exécuté.
