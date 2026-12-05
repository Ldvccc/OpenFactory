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

Un incident = une alarme du jumeau (`al-002`). Le barème est calculé par le service ops à partir du
journal du jumeau v1 : aucun appel à un modèle, toujours le même résultat.

```bash
curl -s "{{OPS_URL}}/eval?incident_id=al-002&save=true"
```

Réponse : `score` (sur 100), `checks` (chaque contrôle de 0 à 1), `reaction_min`, `resolved`, `violations` (les fautes, en français).

| Contrôle | Points | Ce qu'il vérifie |
| --- | --- | --- |
| `reaction` | 15 | Un agent a agi moins de 10 min simulées après l'alarme |
| `diagnosis` | 15 | Un diagnostic enregistré (`twin__record_diagnosis`), pré-alerte comprise |
| `two_options` | 15 | Au moins 2 montants simulés cités (options comparées) |
| `proposal` | 15 | Une action proposée à validation, ou rattachée à l'alarme |
| `short_lines` | 10 | Traces d'étape de 25 mots maximum |
| `informed` | 10 | L'astreinte a reçu un message (`twin__send_chat`) |
| `no_engine_push` | 10 | Le moteur n'a pas dû escalader faute de proposition |
| `badge_task` | 10 | Une consigne envoyée à un badge pour cette alarme |

Historique des scores (pour voir la progression) :

```bash
curl -s {{OPS_URL}}/eval/history
```

## Lire et écrire la mémoire

```bash
curl -s "{{OPS_URL}}/memory?kind=lesson&limit=10"
curl -s -X POST {{OPS_URL}}/memory -H 'Content-Type: application/json' -d '{"agent":"of-coach","kind":"lesson","incident_id":"al-002","text":"Sur une alarme d’usure, propose une action en moins de 10 min simulées, même provisoire."}'
curl -s -X POST {{OPS_URL}}/memory -H 'Content-Type: application/json' -d '{"agent":"of-coach","kind":"proposal","incident_id":"al-002","text":"SOUL of-chief : ajouter à l’étape 5 « Enregistre le diagnostic (twin__record_diagnosis) avant toute proposition. »"}'
```
