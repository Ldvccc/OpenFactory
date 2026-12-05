# Brancher un agent OpenClaw sur le jumeau numérique

Ce guide explique comment un agent OpenClaw **reçoit**, **lit** et **agit** sur l'usine
simulée, et sous quel format chaque donnée circule. Tous les exemples cités viennent de
[`samples/`](samples/) : de vrais échanges produits par le moteur, régénérables avec
`python -m twin samples` (dans `backend/`).

## 1. Vue d'ensemble

```
                 webhook /hooks/wake (alarme, casse, décision…)
   ┌───────────────────────────────────────────────────────────────┐
   │                                                               ▼
┌──┴─────────────────────────────┐   MCP  POST /mcp        ┌──────────────────┐
│  Jumeau (conteneur Docker)     │◀───────────────────────▶│  Agent OpenClaw  │
│  moteur + automates + journal  │   clé agent (Bearer)    │  skill + outils  │
│  seule source de vérité        │                         └────────┬─────────┘
└──┬───────────────┬─────────────┘                                  │ message
   │ HTTP /api/v1  │ SSE /api/v1/stream                             ▼
   │ (jeton humain)│                                       ┌──────────────────┐
   ▼               ▼                                       │ Astreinte (humain)│
 Console / front de l'astreinte ◀──────────────────────────┤ valide ou refuse  │
                                                           └──────────────────┘
```

- L'agent **lit et propose** via le serveur MCP du jumeau.
- Il **ne valide jamais** : la décision passe par l'humain (console, front), avec un jeton
  que l'agent n'a pas.
- Le jumeau **réveille l'agent** par le webhook OpenClaw, et fige alors son horloge (pause
  automatique) le temps de l'analyse.

## 2. Démarrer en local

```bash
docker compose up -d --build                         # API + console : http://localhost:8080, Modbus : 5020
export TWIN_HUMAN_TOKEN=<jeton-humain> TWIN_AGENT_KEY=<cle-agent>
docker compose run --rm -e TWIN_HUMAN_TOKEN twin init-token
docker compose run --rm -e TWIN_HUMAN_TOKEN -e TWIN_AGENT_KEY twin init-agent-key
```

Pour une répétition : sur la console, saisir le jeton humain puis cliquer « Démo wear »
(ou faire `POST /api/v1/demo {"scenario":"wear","speed":30}`).

## 3. Brancher OpenClaw (`~/.openclaw/openclaw.json`)

```json5
{
  // Outils : le serveur MCP du jumeau, en Streamable HTTP, protégé par la clé agent
  mcp: { servers: { twin: {
    url: "http://127.0.0.1:8080/mcp",
    transport: "streamable-http",
    headers: { Authorization: "Bearer ${TWIN_AGENT_KEY}" },   // variable d'environnement du gateway
    requestTimeoutMs: 60000
  } } },
  // Réveil : le jumeau appelle POST /hooks/wake
  hooks: { enabled: true, token: "<jeton-hooks-dédié>", path: "/hooks", allowedAgentIds: ["<id agent>"] }
}
```

Ensuite :
- copier `openclaw/` dans `<workspace>/skills/factory-twin/` (skill `factory-twin`) ;
- côté jumeau, renseigner `TWIN_WAKE_URL=http://host.docker.internal:18789/hooks/wake`,
  `TWIN_WAKE_TOKEN=<jeton-hooks-dédié>` et `TWIN_WAKE_AGENT=<id agent>` (dans `.env` ou
  l'environnement du compose), puis `docker compose up -d` ;
- vérifier avec `openclaw mcp doctor twin --probe` : 23 outils doivent apparaître sous les
  noms `twin__get_state`, `twin__get_forecast`, `twin__simulate`...

Le même réveil sert à l'onglet Planification : avec `TWIN_WAKE_URL` (ou `TWIN_WAKE_CMD`), chaque
demande écrite par l'humain réveille l'agent (« Demande de planification conv-007 : … ») au lieu de
l'assistant de démonstration. `TWIN_PLANNING_ASSISTANT=agent|builtin|auto` force le mode (défaut
`auto`). Procédure côté agent : section Planification du skill.

Dès que `TWIN_WAKE_URL` est renseigné, la pause automatique s'active (`TWIN_AUTO_PAUSE=auto`) :
l'horloge se fige pendant que l'agent analyse. Sans agent branché, elle ne se fige jamais.

### Autres clients MCP (Claude Code, tout client HTTP)

Même serveur, même clé agent (jamais le jeton humain) :

```bash
# Claude Code
claude mcp add --transport http twin http://127.0.0.1:8080/mcp \
  --header "Authorization: Bearer $TWIN_AGENT_KEY"
```

```json
{ "mcpServers": { "twin": { "type": "http", "url": "http://127.0.0.1:8080/mcp",
  "headers": { "Authorization": "Bearer ${TWIN_AGENT_KEY}" } } } }
```

Ces exemples étaient dans la page Settings de la web app (« Connect an agent ») ; ils vivent désormais ici.

**Ne jamais donner `TWIN_HUMAN_TOKEN` à OpenClaw.** Si un client ne sait parler que stdio,
`openclaw/twin_mcp.py` relaie stdio vers `/mcp` (mêmes variables `TWIN_URL` et
`TWIN_AGENT_KEY`).

## 4. L'agent lit en continu et anticipe

L'agent peut appeler les outils **à tout moment**, pas seulement sur alarme. Le jumeau lui
donne trois raisons de regarder :

| Réveil | Quand | Horloge | Exemple |
|---|---|---|---|
| **Point de veille** (`digest`) | toutes les 60 min simulées, même si tout va bien | continue | 3e bloc de [`01_wake_messages.txt`](samples/01_wake_messages.txt) |
| **Pré-alerte** (`early_warning`) | une tendance atteindra un seuil dans 20 min ou moins, ou une casse par surcadence est prévue dans 60 min ou moins | figée | 1er bloc, [`14_mcp_get_forecast.json`](samples/14_mcp_get_forecast.json) |
| **Alarme, casse, verrouillage, décision** | le seuil est franchi, ou l'humain a tranché | figée | 2e bloc |

Les prévisions sont **calculées par le moteur**, jamais par l'agent :
- pente des 6 dernières minutes projetée jusqu'au seuil ;
- pour la surcadence, minutes de production restantes au rythme d'usure actuel.

Des garde-fous écartent les fausses pré-alertes :
- une hausse noyée dans le bruit de la variable ;
- la reprise après une pause ;
- les stocks qui seront réassortis et les courants qui suivent simplement la cadence.

Un poste normal sur 480 minutes ne produit aucune pré-alerte (testé). Une seule pré-alerte
par poste réveille l'agent toutes les 10 minutes ; les suivantes sont journalisées.

Ce que ça donne :
- **`wear`** : pré-alerte à la minute 5 (« la pince atteindra 70 °C vers la minute 11 »),
  cinq minutes avant l'alarme ;
- **`overload` à +10 %** : à la minute 181, « le mariage casserait vers la minute 261 », ce
  qui laisse le temps de proposer une maintenance à la pause de la minute 230 ; il casse
  effectivement à 260 sans action.

- **panne « données réelles » sur l'élévateur du mariage** (`POST /faults` avec
  `machine: "lift"`, `mode: "pump_leakage"`) : les capteurs rejouent la vraie fuite enregistrée
  sur le banc ZeMA ; alerte vers 11 min, pré-alerte du seuil critique dès 12 min, critique vers 22 min, casse
  en fin de séquence (34 cycles réels) puis propagation amont/aval.

Réglages dans `backend/twin/config/line.json` : `forecast` (horizons, fenêtre, seuils de
bruit) et `watch.digest_every_min` (0 pour désactiver).

## 5. Le cycle d'un incident

| # | Qui | Quoi | Format |
|---|---|---|---|
| 0 | jumeau | pré-alerte à la minute 5 (tendance), horloge figée, webhook ; l'agent lit `twin__get_forecast` et peut déjà agir | texte et JSON, [`01`](samples/01_wake_messages.txt), [`14`](samples/14_mcp_get_forecast.json) |
| 1 | jumeau | alarme à la minute 10, horloge figée, webhook vers OpenClaw | texte, [`01_wake_messages.txt`](samples/01_wake_messages.txt) |
| 2 | agent | `twin__get_state` puis `twin__get_variables` et `twin__get_history` | JSON, [`04`](samples/04_mcp_get_state.json), [`05`](samples/05_mcp_get_history.json) |
| 3 | agent | `twin__record_diagnosis` (cause, confiance, preuves) | JSON |
| 4 | agent | `twin__simulate` : options A/B/C chiffrées par le moteur | JSON, [`06`](samples/06_mcp_simulate.json) |
| 5 | agent | `twin__propose_action` (`option: "B"`) : action `pending` | JSON, [`07`](samples/07_mcp_propose_action.json) |
| 6 | agent | `twin__send_chat` + message à l'astreinte sur son canal OpenClaw | texte |
| 7 | humain | valide sur la console (`POST /api/v1/actions/{id}/approve`), l'horloge repart | JSON, [`09`](samples/09_http_human_approve.json) |
| 8 | jumeau | webhook `action_approved`, puis l'agent surveille le retour à la normale | événements, [`10`](samples/10_engine_events.json) |

Sans décision de l'humain, l'horloge repart seule au bout de 120 s réelles et l'escalade
suit son cours. L'agent peut appeler `twin__escalate`, qui n'exécute rien.

## 6. Les formats

| Donnée | Format | Où | Exemple |
|---|---|---|---|
| Réveil de l'agent | texte (corps webhook `{"text", "mode": "now", "agentId"}`) | jumeau vers `POST /hooks/wake` | `01_wake_messages.txt` |
| Outils de l'agent | JSON-RPC 2.0 (MCP), réponse JSON | `POST /mcp` | `02` à `08`, `14` |
| Prévisions | JSON (`kind`, `variable`, `level`, `eta_min`, `at_min`, `slope_per_min`, `text`) | `twin__get_forecast`, `GET /api/v1/forecast`, champ `forecasts` de l'état | `14_mcp_get_forecast.json` |
| État complet | JSON, contrat [`schema/factory_state.schema.json`](schema/factory_state.schema.json) v2.1 | `twin__get_state`, `GET /api/v1/state` | `04`, `factory_state.example.json` |
| Événements | JSON, un objet par événement | `twin__get_events`, `GET /api/v1/events?since=` | `10_engine_events.json` |
| Journal persistant de la répétition | **JSON Lines** (une ligne = un événement) | `GET /api/v1/export/journal.jsonl` | `11_journal.jsonl` |
| Séries temporelles | **CSV** (une ligne par minute, une colonne par variable) | `GET /api/v1/export/timeseries.csv` | `12_timeseries.csv` |
| Direct pour un front | **Server-Sent Events** (`state` + `engine_event`) | `GET /api/v1/stream` | `13_sse_frames.txt` |
| Direct industriel | Modbus TCP (lecture seule) | port 5020, `GET /api/v1/modbus-map` | |

Une répétition dure du dernier reset ou de la dernière démo jusqu'au suivant.
`GET /api/v1/runs` liste les répétitions enregistrées.

## 7. Les patterns de données

**Résultat d'un outil MCP.** C'est toujours la même enveloppe. `structuredContent` porte le
JSON et `content[0].text` le même JSON en texte :

```json
{"jsonrpc": "2.0", "id": 7, "result": {
  "content": [{"type": "text", "text": "{\"ok\": true, \"action\": {...}}"}],
  "structuredContent": {"ok": true, "action": {"id": "act-001", "status": "pending", "...": "..."}},
  "isError": false}}
```

**Erreur métier.** Elle revient dans le résultat, ce n'est pas une exception. L'agent doit
lire `error` ([`08`](samples/08_mcp_tool_error.json)) :

```json
{"structuredContent": {"ok": false, "error": "set_capacity.capacity_vph = 10 hors bornes [33, 66]."}, "isError": true}
```

**Horloge**, dans `get_state`. Elle explique pourquoi l'usine est figée :

```json
{"sim_minute": 10, "speed": 60.0, "paused": true, "pause_reason": "auto", "paused_by": "engine",
 "pause_event": "Alarme warning : Refroidissement insuffisant (weld.tip_temp = 71 °C, ...)",
 "auto_resume_in_s": 120, "next_break_in_min": 90}
```

**Alarme** :

```json
{"id": "al-001", "station": "weld", "severity": "warning", "title": "Refroidissement insuffisant",
 "variables": ["weld.tip_temp", "weld.water_flow", "weld.flow_ok"], "status": "open",
 "owner_role": "Astreinte maintenance", "escalate_after_min": 10, "escalated": false}
```

**Poste** (extrait) :

```json
{"id": "weld", "status": "warning", "reason": "weld.tip_temp", "throughput_vph": 60.0, "flow_state": "running",
 "load_pct": 90.9, "health_pct": 100.0, "plc_state": "running", "andon": "orange", "interlock": null,
 "buffer_out_veh": 12.0, "machines": [{"id": "gun", "label": "Pinces de soudage", "variables": ["weld.tip_temp", "..."]}]}
```

**Variable.** Le `type` vaut `analog`, `enum` ou `tor` ; les seuils sont dans
`direction`, `warn` et `crit` :

```json
{"id": "weld.tip_temp", "machine": "gun", "label": "Température de pince", "type": "analog",
 "value": 71.0, "unit": "°C", "status": "warning", "direction": "above", "warn": 70, "crit": 85}
```

**Option simulée** (extrait de [`06`](samples/06_mcp_simulate.json)). Tous les chiffres
viennent du moteur :

```json
{"id": "A", "label": "Arrêt immédiat et réparation (40 min)", "delta_veh": -10.0, "vehicles_lost": 10.0,
 "extra_cost_eur": 0, "total_cost_eur": 30000, "net_eur": -30000, "breakdowns": [], "risk": "low"}
```

**Action proposée** ([`07`](samples/07_mcp_propose_action.json)) :

```json
{"id": "act-001", "option_id": "B", "status": "pending", "requires_approval": true,
 "actions": [{"type": "set_capacity", "station": "weld", "capacity_vph": 45.0, "duration_min": 90.0},
             {"type": "schedule_repair", "station": "weld", "at_min": 100, "duration_min": 15.0}],
 "guardrails": [{"variable": "weld.tip_temp", "op": ">", "value": 85, "fallback_option": "A"}],
 "simulation": {"vehicles_lost": 0.0, "total_cost_eur": 4000, "risk": "medium"}}
```

**Prévision** ([`14`](samples/14_mcp_get_forecast.json)), calculée par le moteur :

```json
{"kind": "trend", "variable": "weld.tip_temp", "station": "weld", "level": "warning", "value": 56.0,
 "threshold": 70, "unit": "°C", "slope_per_min": 2.2, "eta_min": 6.4, "at_min": 11,
 "text": "weld.tip_temp (Température de pince) atteindrait le seuil d'alerte 70 °C dans ~6 min (...)"}
```

`kind: "breakdown"` donne la casse prévue d'un poste en surcadence : `eta_min` en minutes de
production, `at_min` en minute d'horloge (pauses comprises), avec `load_pct`.

**Événement**, identique dans `get_events`, le journal JSON Lines et le flux SSE :

```json
{"seq": 4, "min": 10, "type": "alarm_raised", "text": "Alarme warning : Refroidissement insuffisant (...)",
 "notify": true, "alarm_id": "al-001", "severity": "warning"}
```

`notify: true` marque les événements qui réveillent l'agent. Types principaux :
- `early_warning` (pré-alerte), `digest` (point de veille) ;
- `alarm_raised`, `alarm_worsened`, `alarm_resolved` ;
- `breakdown`, `interlock`, `guardrail_triggered` ;
- `approval_requested`, `action_approved`, `action_rejected` ;
- `escalation`, `clock_auto_resumed`, `scenario_injected`, `scenario_resolved`.

**Séries temporelles** ([`12`](samples/12_timeseries.csv)). Les TOR valent 0/1, les enum
leur code :

```
minute,stamp.coil_stock,stamp.coil_diameter,...,weld.tip_temp,weld.water_flow,...
10,7.833,1510,...,71.0,4.8,...
```

## 8. Ce que l'agent peut et ne peut pas faire

| Peut (clé agent, outils MCP) | Ne peut pas (jeton humain uniquement) |
|---|---|
| lire l'état, les variables, l'historique, le journal, les prévisions, à tout moment | valider ou refuser une action |
| simuler autant de variantes qu'il veut | injecter une panne, lancer une démo, réinitialiser |
| proposer une action (elle reste `pending`) | forcer un capteur, avancer le temps, régler la vitesse |
| écrire au fil, tracer, poser un diagnostic | contourner un verrouillage d'automate |
| escalader (sans exécuter), mettre l'horloge en pause | |

Ces règles sont **dans le moteur**, pas dans le prompt : sans le bon secret, l'API répond
401 ou 403, et le serveur MCP n'expose aucun outil humain.

## 9. Tester sans OpenClaw

```bash
K="Authorization: Bearer $TWIN_AGENT_KEY"; U=http://localhost:8080/mcp
curl -s -H "$K" -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' $U
curl -s -H "$K" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"simulate","arguments":{}}}' $U
```

## 10. La mémoire de l'usine : un an d'historique simulé

Le jumeau rejoue une année de production (décembre 2025 → novembre 2026, deux postes par jour
ouvré, congés et fermeture d'été) minute par minute : pannes tirées selon la fiabilité de chaque
machine, usures du refroidissement, demandes de cadence, dégradations réelles de l'élévateur
(banc ZeMA) et décisions prises à l'époque par l'équipe (pas toujours la meilleure). Le résultat
est une base SQLite `archive.db` dans le dossier de données, générée en arrière-plan au premier
démarrage du conteneur (`TWIN_ARCHIVE_AUTO=1`, posé dans l'image Docker) ou par `python -m twin archive-build`
(quelques minutes, déterministe pour une graine donnée, `--seed`).

| Outil | Quand |
|---|---|
| `twin__archive_similar` | avant de recommander : incidents comparables sur le même poste ou la même machine, durées, coûts, et issue selon l'option choisie à l'époque |
| `twin__archive_machines` | fiabilité (MTBF, MTTR, causes) : priorités de maintenance, risque d'une surcadence |
| `twin__archive_incidents`, `twin__archive_incident` | recherche et détail (options simulées, mesures de −30 à +90 min) |
| `twin__archive_summary` | bilan de l'année, mois par mois |

Ces données sont **simulées** (hypothèses dans `backend/twin/config/archive.json`), pas mesurées :
l'agent le dit quand il les cite. Elles seront remplacées par les données BID.

## 11. Pistes pour la suite (côté agents)

- Persona et ton de l'agent : le skill `openclaw/SKILL.md` donne la procédure et les règles,
  le serveur MCP envoie ses consignes dans `initialize`.
- Canal de l'astreinte : choisir le canal OpenClaw (Telegram, WhatsApp, SMS…) pour le
  message de recommandation. La validation reste sur la console ou le front.
- Plusieurs agents (maintenance, production) : un même serveur MCP, une clé par agent.
  C'est une évolution facile si besoin.
- Grille d'évaluation : chiffres toujours issus d'un outil, variables citées, pas de tentative
  de validation, escalade sans exécution, temps de réponse inférieur à la reprise
  automatique (120 s).

Références : [`API.md`](API.md) (toutes les routes HTTP),
[`schema/factory_state.schema.json`](schema/factory_state.schema.json),
`openclaw/SKILL.md`.
