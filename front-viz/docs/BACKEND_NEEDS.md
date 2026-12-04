# Besoins d'interface pour l'écran superviseur (Palier 3)

v0.1 · 2026-12-04 · Mathieu (front-viz) · À relire par Ludo (jumeau) et Sacha / Antoine (agents)

L'écran affiche uniquement ce que les interfaces exposent. Les manques ci-dessous apparaissent
aujourd'hui en **N/A** ou en **rôle déduit** à l'écran. Aucun de ces points n'a été modifié côté
backend ou agents : ce document décrit le besoin, les propriétaires décident.

## 1. Identité de l'agent dans le journal du jumeau (Ludo)

- Constat : `POST /api/v1/agent/trace`, `/agent/diagnosis` et `/chat` n'enregistrent pas quel agent
  écrit. La timeline rattache donc les traces à un rôle d'après l'étape (`observe`, `diagnose`,
  `monitor` → agent B ; `simulate`, `recommend`, `notify`, `escalate` → agent C) et l'affiche
  « rôle déduit ».
- Besoin : champ optionnel `agent` (`of-market` | `of-machine` | `of-chief` | …) dans ces trois routes,
  recopié dans l'événement (`agent_trace.agent`, `agent_diagnosis.agent`, `chat.agent`).
  Changement mineur et compatible du contrat.

## 2. Échanges entre agents (Sacha / Antoine)

- Constat : les messages `sessions_send` entre agents OpenClaw ne sont visibles nulle part. L'écran ne
  peut pas montrer « B transmet à C » sans l'inventer, donc il ne le montre pas.
- Besoin : un événement `agent_message {from, to, text, incident_id?}` dans `GET /events` du service ops
  (ou du jumeau), écrit par l'agent émetteur.

## 3. Agent B · Machine Health (Antoine)

- Constat : `of-machine` est « à créer » (docs/architecture.md). La carte B montre les variables hors
  seuil calculées par le jumeau, ses prévisions et le dernier diagnostic enregistré.
- Besoin quand l'agent existera : diagnostics avec `agent: "of-machine"` (voir 1), et si possible la
  machine concernée (`station`, `machine`) dans `POST /agent/diagnosis`.

## 4. Hardware : badges et voyant andon (Ludo / équipe badges)

| Donnée attendue à l'écran | Disponible ? | Besoin |
| --- | --- | --- |
| Nom, rôle, poste du dispositif | oui (`GET /badges`) | — |
| Dernière consigne, heure, priorité | oui (`GET /tasks`) | — |
| Réception (accusé) / acquittement (bouton « terminé ») | oui (`status` ack / done) | — |
| **État de connexion** du badge | non | `last_seen` par badge (heartbeat à chaque `GET /tasks?status=sent`) |
| **Machine concernée** par la consigne | partiel (`incident_id`) | `station` et `machine` dans `POST /tasks` |
| **Retour du voyant andon** (couleur réellement affichée) | non | heartbeat du M5Stack avec la couleur lue |

L'écran est en lecture seule : il n'envoie jamais `ack` ni `done` à la place d'un badge.

## 5. Agent A · Market Intelligence (Sacha)

- Disponible : `GET /market/prices` (dernière observation par matière, tendance, source).
- Manque : les **conséquences économiques** d'une hausse (impact sur le coût de production). Si l'équipe
  veut les afficher, elles doivent venir du moteur (`twin/config/line.json` reste la référence des
  coûts), par exemple un champ `impact_eur` calculé par le jumeau, pas par le front.

## 6. État individuel des robots (Ludo)

- Constat : la machine `weld.robots` regroupe les 4 robots (`weld.robots_in_cycle`, courant moteur
  commun). Le front ne peut pas animer ou alerter un robot seul.
- Besoin éventuel : variables par robot (`weld.r1.motor_current`…) si le scénario de démo doit montrer
  un robot arrêté pendant que les autres travaillent.

## 7. Données réelles FactoryNet

- Ce qui est fait : `public/factorynet/aursad-screwdriving.json` (2 cycles réels AURSAD, CC BY 4.0),
  affiché comme **référence visuelle** dans les fiches des robots de soudage et des visseuses, toujours
  étiqueté « FactoryNet · enregistrement réel rejoué ». Il ne pilote aucune décision.
- Si l'agent B doit s'en servir (comparer une signature mesurée à une signature saine ou anormale), la
  référence doit vivre côté agents ou jumeau (ex. `GET /reference/{station}/{machine}`), pour que la
  décision reste prise par le moteur ou l'agent et non par le front.

## 8. Configuration côté front

- `NEXT_PUBLIC_TWIN_URL` (défaut `http://127.0.0.1:8080`) et `NEXT_PUBLIC_OPS_URL` (défaut
  `http://127.0.0.1:8001`).
- Le service ops autorise toutes les origines (CORS `*`) ; le jumeau doit lister l'origine du front dans
  `TWIN_CORS_ORIGINS`.
