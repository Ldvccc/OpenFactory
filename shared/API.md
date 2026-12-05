# API du jumeau numérique (v1)

Contrat entre le moteur, le front et l'agent. Le conteneur `twin` est la **seule source de
vérité** : le front, l'agent OpenClaw et les clients Modbus lisent tous la même usine.

- Base : `http://localhost:8080/api/v1` (port hôte réglable avec `TWIN_PORT`)
- Format : JSON UTF-8. Toute réponse contient `"ok": true|false` ; en cas d'erreur, `"error"`
  donne un message en français, prêt à afficher.
- État : [`schema/factory_state.schema.json`](schema/factory_state.schema.json) (JSON Schema
  2020-12, contrat **v2.1**, ajout de `forecasts`). Exemple de référence :
  [`factory_state.example.json`](factory_state.example.json) (ferrage en alerte à la minute 10,
  option B en attente de validation).
- Types TypeScript : `npx json-schema-to-typescript shared/schema/factory_state.schema.json > factoryState.d.ts`

## Authentification et rôles

En-tête `Authorization: Bearer <secret>`.

| Rôle | Secret | Peut faire |
|---|---|---|
| lecture | aucun (sauf `TWIN_PUBLIC_READ=0`) | `GET` : état, variables, historique, actions, flux, table Modbus |
| agent | clé agent (`TWIN_AGENT_KEY`) | lecture + simuler, proposer, escalader, chat, trace, diagnostic, pause et reprise de l'horloge |
| humain | jeton humain (`TWIN_HUMAN_TOKEN`) | tout : valider, refuser, injecter, réinitialiser, démo, forcer un capteur, avancer le temps, régler la vitesse |

**Actions signées** : avec le jeton humain, l'en-tête `X-Twin-Actor: <Nom> <email>` (posé par le relais
`/api/human` de la web app pour la personne connectée) signe les événements produits par la requête
(`actor`) et les décisions (`decided_by_name`, `acked_by`). Il est ignoré avec une clé agent.

Codes d'erreur :
- `401` : secret absent ou invalide.
- `403` : rôle insuffisant, par exemple l'agent qui tente de valider.
- `400` : requête refusée par le moteur (action hors liste, borne dépassée...).
- `404` : route ou variable inconnue.
- `405` : méthode non autorisée.

CORS : origines autorisées dans `TWIN_CORS_ORIGINS` (liste séparée par des virgules, par
exemple `http://localhost:5173`).

## Lecture

| Méthode et route | Réponse |
|---|---|
| `GET /health` | `{"status": "up", "api": "v1", "version"}` (version du serveur MCP du jumeau) |
| `GET /state?view=summary\|all\|full` | `{"state": FactoryState}`. `summary` (défaut) : variables hors nominal seulement, sans historique ; `all` : toutes les variables ; `full` : tout, avec `history` |
| `GET /variables?station=weld&machine=cooling&abnormal=1` | `{"minute", "variables": [Variable]}` |
| `GET /history/{variable}?last=60` | `{"variable", "unit", "history": [{"min", "value"}]}` |
| `GET /actions` | `{"actions": [Action]}` (50 dernières) |
| `GET /modbus-map` | table d'adresses Modbus (unités 1-6 = automates, 100 = ligne) |
| `GET /stream?view=all\|summary\|full` | flux **Server-Sent Events**, voir ci-dessous |
| `GET /forecast` | `{"minute", "forecasts": [Forecast], "horizon_min", "health_horizon_min", "method"}` : prévisions du moteur (tendances jusqu'au seuil, casses prévues) |
| `GET /events?since=<seq>&limit=100` | `{"run_id", "events": [Event], "last_seq", "truncated"}` : journal complet de la répétition |
| `GET /runs` | répétitions enregistrées (`run_id`, `current`, fichiers) |
| `GET /planning/catalog` | `{"catalog"}` : espace de décision de la planification (modèles et contenu de travail par poste, leviers et bornes, paramètre physique de chaque machine, calendrier, coûts) |
| `GET /planning/studies` | `{"studies": [...]}` : 10 dernières études de planification (qui, ordre, résumé des réglages) |
| `GET /audit` | `{"events": [...]}` : journal d'audit, événements signés par une personne connectée (`actor`) ; `?actor=<nom>` pour filtrer. Les événements produits par l'usine elle-même (alarmes, casses…) ne sont jamais signés |
| `GET /alarms` | `{"alarms": [...], "counts", "minute"}` : liste des alarmes avec leur état ISA-18.2 (`active_unack`, `active_ack`, `rtn_unack`, `cleared`), actives et non acquittées d'abord ; `?scope=all` pour l'historique. `counts` = actives, non acquittées, revenues à la normale non acquittées, critiques actives (aussi dans l'état : `alarm_counts`) |
| `GET /planning/threads` | `{"mode", "mode_label", "agent_timeout_s", "threads": [...]}` : conversations de planification, plus récentes d'abord. `mode` : `agent` (OpenClaw répond) ou `builtin` (assistant de démonstration, sans IA) |
| `GET /planning/threads/<id>` | `{"thread"}` : fil complet. Messages `user` / `assistant` ; une réponse porte `steps` (raisonnement et simulations), `proposal` (PlanResult du réglage proposé), `alternatives`, `done`. `status` : `waiting`, `working`, `answered` |
| `GET /archive/status` | `{"status": "ready" \| "building" \| "missing", "note"}` : historique d'un an simulé par le jumeau (`archive.db`, généré au démarrage du conteneur ou par `python -m twin archive-build`) |
| `GET /archive/summary` | `{"archive": {"meta", "totals", "monthly", "incidents", "decisions"}}` : bilan de l'année (postes, production, TRS moyen, valeur perdue, mois par mois, qualité des décisions prises à l'époque) |
| `GET /archive/machines` | `{"machines": [...]}` : fiabilité par machine (pannes, MTBF en h, MTTR en min, arrêt cumulé, véhicules perdus, coût, causes principales) |
| `GET /archive/incidents?station=&machine=&kind=&since=&until=&q=&limit=` | `{"incidents": [...]}` : incidents passés filtrés. `kind` : `stop`, `degraded`, `real_degradation`, `cooling_wear`, `overload_request`, `overspeed_breakdown` |
| `GET /archive/incidents/<INC-…>` | `{"incident"}` : détail, options simulées à l'époque (`chosen`, `best`), mesures minute par minute de −30 à +90 min (`trace`), événements |
| `GET /archive/similar?station=<id>&machine=&kind=` | `{"similar"}` : incidents comparables (durées, coûts, issue selon la décision prise, causes, pré-alertes) : à lire avant de recommander |
| `GET /archive/maintenance` | `{"maintenance": [...]}` : maintenances préventives planifiées |
| `GET /export/journal.jsonl?run=<id>` | journal **JSON Lines** (un événement par ligne), répétition en cours par défaut |
| `GET /export/timeseries.csv?run=<id>` | **CSV** : une ligne par minute simulée, une colonne par variable (TOR en 0/1) |

## MCP (agents)

`POST /mcp` (hors du préfixe `/api/v1`) : serveur **Model Context Protocol** en Streamable
HTTP (JSON-RPC 2.0), protégé par la clé agent. Il expose 23 outils agent (`get_state`,
`get_variables`, `get_history`, `get_forecast`, `get_events`, `simulate`, `propose_action`, `escalate`,
`send_chat`, `record_diagnosis`, `record_trace`, `clock`, `planning_catalog`, `evaluate_plan`, `optimize_plan`,
`planning_requests`, `planning_step`, `planning_reply`, `archive_summary`, `archive_machines`,
`archive_incidents`, `archive_incident`, `archive_similar`) et aucun outil humain. Voir
[`AGENT_INTEGRATION.md`](AGENT_INTEGRATION.md) pour la configuration OpenClaw et les formats.

### Flux temps réel (SSE)

```js
const es = new EventSource('http://localhost:8080/api/v1/stream?view=all');
es.addEventListener('state', e => render(JSON.parse(e.data)));               // FactoryState complet à chaque changement
es.addEventListener('engine_event', e => toast(JSON.parse(e.data).text));    // chaque événement moteur (alarme, casse, décision...)
```
- `state` : envoyé à la connexion, puis à chaque modification de l'usine (en général une fois
  par minute simulée).
- `engine_event` : `{seq, min, type, text, notify, ...}`. `notify: true` signale un événement
  important.
- Un commentaire `: ping` est envoyé toutes les 15 s. `EventSource` se reconnecte seul.

## Agent (clé agent ou jeton humain)

| Méthode et route | Corps | Réponse |
|---|---|---|
| `POST /planning/evaluate` | `{"order": {"lines": [{"model": "suv", "qty": 250}], "days": 1, "shifts_per_day": 2}, "params": {"rate_increase_pct": -5, "overtime_min": 0, "station_speed_pct": {"marry": 104}}, "label": "..."}` | `{"study_id", "result": PlanResult}` : ordre joué sur une usine neuve (pauses, usure, casses) ; délai tenu, fin, production par modèle, goulot, capacité et utilisation par poste, FPY, coûts, risque. État réel inchangé |
| `POST /planning/optimize` | `{"order": {...}, "thread_id"?}` | `{"study_id", "method", "evaluated", "required_rate_vph", "best_id", "candidates": [PlanResult]}` : optimiseur de base (balayage borné), socle de l'agent d'optimisation. Avec `thread_id` (aussi sur `evaluate`), la simulation s'affiche comme une étape dans la conversation |
| `GET /planning/requests` | `?status=all` facultatif | `{"requests": [...]}` : conversations en attente de réponse, avec leurs 12 derniers messages (pour l'agent) |
| `POST /planning/threads/<id>/steps` | `{"title"?, "text"}` | `{"step"}` : note de raisonnement de l'agent, visible en direct |
| `POST /planning/threads/<id>/reply` | `{"text", "order"?, "proposal"?: {"params", "label"}, "alternatives"?: [...], "done"?}` | `{"message"}` : réponse de l'agent ; le moteur chiffre lui-même `proposal` et `alternatives` (l'agent ne fournit que les paramètres) |
| `POST /simulate` | `{}` pour les options standard du scénario actif, ou `{"options": [{"id","label","actions":[...]}], "option_ids": ["B"], "horizon": 480}` | `{"simulation": {"from_min", "horizon_min", "options": [OptionResult], "unavailable"?}}`. Calcul sur une copie, l'état réel ne change pas. Une option standard devenue impossible (réparation « à la prochaine pause » après la dernière pause du poste) est écartée et listée dans `unavailable` (`id`, `label`, `reason`) |
| `POST /actions` | `{"option": "B", "rationale": "..."}` ou `{"actions": [...], "label": "...", "rationale": "..."}` | `{"action": Action}` : `pending` si une validation est nécessaire, `executed` sinon (escalade, « ne rien faire ») |
| `POST /escalate` | `{"reason": "..."}` | `{"action", "escalation_role"}`. N'exécute **aucune** action |
| `POST /chat` | `{"text": "..."}`. Avec la clé agent, `"author": "human"` recopie un message de l'astreinte (marqué `relayed_by: "agent"`) | `{"message"}` |
| `POST /agent/trace` | `{"step": "observe\|diagnose\|simulate\|recommend\|notify\|monitor\|escalate", "text": "..."}` | `{"trace"}` |
| `POST /agent/diagnosis` | `{"root_cause", "confidence": 0..1, "evidence": ["..."]}` | `{"diagnosis"}` |
| `POST /clock` | `{"mode": "pause"\|"resume"}` | `{"paused", "speed", "minute"}` |

Actions possibles (liste fermée, bornes vérifiées par le moteur) :
- `stop_station` : `station`, `duration_min` 1–240.
- `set_capacity` : `station`, `capacity_vph` 50–100 % du nominal, `duration_min` optionnel.
- `set_target_increase` : `pct` 0–20.
- `schedule_repair` : `station`, `at_min` (défaut `"now"`), `duration_min` 5–120.
- `schedule_maintenance` : `station`, `at_min` (défaut `"next_break"`), `duration_min` 5–60 ; coûte 5 000 €.
- `escalate` : `reason` optionnel.

Raccourcis de temps : `"now"`, `"next_break"`, `"until_next_break"`.

## Humain (jeton humain)

| Méthode et route | Corps | Effet |
|---|---|---|
| `POST /actions/{id}/approve` | `{}` | applique l'action en attente ; relance l'horloge si elle était en pause automatique |
| `POST /actions/{id}/reject` | `{"reason": "..."}` | refuse ; rien n'est exécuté |
| `POST /alarms/<id>/ack` | `{"note"?}` | `{"alarm"}` : acquitte l'alarme (ISA-18.2). N'efface rien et n'exécute rien ; une alarme revenue à la normale reste listée tant qu'elle n'est pas acquittée. L'agent ne peut pas acquitter (403) |
| `POST /alarms/ack-all` | `{}` | `{"acknowledged": [ids]}` : acquitte toutes les alarmes non acquittées |
| `POST /planning/threads` | `{"text", "thread_id"?}` | `{"thread", "mode"}` : demande de planification en langage naturel (nouvelle conversation, ou suite avec `thread_id`). En mode `agent`, réveille OpenClaw ; en mode `builtin`, l'assistant de démonstration répond en quelques secondes (étapes écrites au fil de l'eau). L'agent ne peut pas écrire à la place de l'humain (403) |
| `POST /planning/threads/<id>/fallback` | `{}` | agent absent : l'assistant de démonstration répond à une demande restée `waiting` |
| `POST /scenarios/{wear\|overload}/inject` | `{}` ou `{"x": 10}` | injecte une panne |
| `POST /demo` | `{"scenario": "wear"\|"overload"\|null, "x": 10, "speed": 30}` | usine neuve, vitesse, panne, horloge en marche (répétition reproductible) |
| `POST /reset` | `{}` | usine neuve |
| `POST /faults` | `{"station": "weld", "machine": "gun" \| null, "duration_min": 30 \| null, "mode": "pump_leakage" \| null}` | panne sur un poste ou une machine (`null` = jusqu'à réparation) ; une machine redondante (robots de soudage) ralentit le poste ; une machine à **données réelles** (élévateur du mariage) rejoue une vraie dégradation (`mode` : `pump_leakage`, `valve`, `accumulator`, `cooler`) |
| `POST /faults/{id}/repair` | `{}` | répare la panne maintenant : le poste redémarre |
| `POST /sensors/{variable}` | `{"value": true\|false}` | force un signal terrain TOR (`weld.pump_on`, `weld.estop_ok`...) ; l'automate applique ses verrouillages |
| `POST /tick` | `{"minutes": 1..480}` | avance le temps à la main |
| `POST /clock` | `{"speed": 1..600}` et/ou `{"mode": ...}` | règle la vitesse (minutes simulées par minute réelle) |

## Horloge et pause automatique

Si un agent est branché (réveil configuré ; variable `TWIN_AUTO_PAUSE`, `auto` par défaut,
`clock.auto_pause_enabled`), l'horloge **se fige toute seule** quand l'agent est réveillé : alarme, aggravation, casse,
verrouillage, garde-fou, demande de cadence ou action en attente. Elle est alors marquée
`clock.paused = true` et `clock.pause_reason = "auto"`, et `clock.auto_resume_in_s` donne le
temps restant avant reprise. Elle repart à la décision de l'humain, sinon automatiquement au
bout de `auto_pause.max_real_s` secondes réelles (120 par défaut) : le délai d'escalade
reprend alors. Une pause posée par l'humain (`paused_by = "human"`) n'est jamais levée
automatiquement. Le front doit afficher cet état, car c'est lui qui explique pourquoi l'usine
« ne bouge plus ».

## Pannes et propagation

Ligne en série avec tampons : un poste arrêté **bloque l'amont** quand les tampons jusqu'à lui
sont pleins, et **affame l'aval** quand leur stock est épuisé. Le moteur l'expose dans l'état :
- `faults[]` : pannes injectées (poste, machine, effet `stop` ou `degraded`, statut) ;
- `stations[].blocked_by` / `starved_by` : poste arrêté responsable du blocage ou de la famine ;
- `impacts[]` : chaîne d'impact de chaque poste arrêté ou ralenti, avec `effect`
  (`blocked`, `starved`, `limited`), `eta_min` et `at_min` (stock des tampons ÷ cadence), `already` et un
  `text` prêt à afficher.

## Repères pour l'affichage

- `stations[].andon` (`green` / `orange` / `red` / `blue` pendant la pause) et
  `stations[].plc_state` résument chaque poste.
- `stations[].machines[]` donne l'ordre d'affichage des variables par machine.
- `variables[].type` : `analog`, `enum` (libellés dans `values`) ou `tor`.
- `variables[].status` : `normal` / `warning` / `critical` / `unknown` ; les seuils sont dans
  `direction`, `warn` et `crit`.
- TOR avec `signal: true` : signal de cycle qui bat pendant la production, jamais un défaut.
  TOR avec `safety: true` : sécurité, en lecture seule.
- `kpis.delta_veh` : écart avec la référence de 60 véh/h hors pauses (négatif = perte).
  `cumulated_cost_eur` = pertes × 3 000 € + coûts engagés.
- `pending_action` : ce que l'astreinte doit valider. Les chiffres de `simulation` viennent
  tous du moteur.

## Évolution du contrat

- Ajouter un champ ou une route : version mineure, compatible.
- Retirer, renommer ou changer un type : version majeure (`schema_version`), annoncée au
  front.
- Les tests `backend/tests/test_contract.py` valident chaque vue contre le schéma et
  vérifient que l'exemple de référence est à jour (`python -m twin export-example`).
