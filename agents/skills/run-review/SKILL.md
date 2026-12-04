---
name: run-review
description: Noter le déroulé d'un incident traité par les agents (barème automatique), puis écrire des leçons et des propositions d'amélioration dans la mémoire de l'usine.
metadata: {
  "openclaw": {
    "requires": { "bins": ["curl"] },
    "emoji": "🧭"
  }
}
---

# Skill run-review

Mêmes règles d'écriture que les autres skills : une seule commande `curl`, pas de `|`, `>`, `&&`
ni `$VARIABLE`, et jamais d'apostrophe droite dans les textes (utilise ’).

## Noter un incident

```bash
curl -s "{{OPS_URL}}/eval?incident_id=inc-1&save=true"
```

Réponse : `score` (sur 100), `checks` (chaque contrôle de 0 à 1), `violations` (les fautes, en français).

| Contrôle | Points | Ce qu'il vérifie |
| --- | --- | --- |
| `reaction` | 15 | Un agent a écrit dans le journal après l'incident |
| `two_options` | 15 | 2 actions différentes du catalogue simulées |
| `decision` | 15 | Une décision publiée |
| `best_option` | 15 | L'action choisie a le plus petit `cost_added` simulé |
| `short_lines` | 10 | Lignes de journal de 25 mots maximum |
| `grounded_numbers` | 20 | Chiffres cités présents dans les réponses du jumeau |
| `badge_task` | 10 | Une consigne envoyée à un badge |

Historique des scores (pour voir la progression) :

```bash
curl -s {{OPS_URL}}/eval/history
```

## Lire et écrire la mémoire

```bash
curl -s "{{OPS_URL}}/memory?kind=lesson&limit=10"
curl -s -X POST {{OPS_URL}}/memory -H 'Content-Type: application/json' -d '{"agent":"of-coach","kind":"lesson","incident_id":"inc-1","text":"Avant de décider, simule toujours les 2 actions du catalogue pour ce type d’incident."}'
curl -s -X POST {{OPS_URL}}/memory -H 'Content-Type: application/json' -d '{"agent":"of-coach","kind":"proposal","incident_id":"inc-1","text":"SOUL of-chief : ajouter à l’étape 5 « Cite uniquement cost_added, cars_ok_gained ou leur écart. »"}'
```

## Journal de l'écran

```bash
curl -s -X POST {{TWIN_URL}}/agents/log -H 'Content-Type: application/json' -d '{"agent":"coach","step":"thinking","text":"Revue inc-1 : 85/100. Leçon : simuler les deux actions avant de décider."}'
```
