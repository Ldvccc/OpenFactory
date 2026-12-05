"""Serveur MCP (Model Context Protocol) du jumeau, transport Streamable HTTP sur POST /mcp.

JSON-RPC 2.0, bibliothèque standard uniquement. Mince couche au-dessus de l'API : mêmes
opérations, mêmes droits (clé agent), même source de vérité. Seuls les outils de l'agent
sont exposés : aucun outil ne permet de valider, refuser, injecter ou réinitialiser.
"""

from __future__ import annotations

import json

from .errors import TwinError

SUPPORTED_VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
SERVER_INFO = {"name": "openfactory-twin", "title": "Jumeau numérique d'usine", "version": "1.0.0"}

INSTRUCTIONS = (
    "Jumeau numérique d'une ligne automobile de 6 postes (stamp, weld, paint, trim, marry, qc). "
    "Le moteur calcule tous les chiffres : n'annonce jamais un nombre qui ne vient pas d'un outil "
    "(get_state, simulate, propose_action). Cite les variables par leur identifiant (ex. weld.water_flow). "
    "Boucle : get_state -> get_variables/get_history -> record_diagnosis -> simulate -> propose_action -> "
    "send_chat à l'astreinte. Planification : planning_requests -> planning_catalog -> evaluate_plan / "
    "optimize_plan (thread_id) -> planning_step -> planning_reply. Mémoire de l'usine (historique simulé d'un an) : "
    "archive_similar avant de recommander, archive_machines pour la fiabilité. Anticipe : aux points de veille et pré-alertes (early_warning), lis get_forecast et "
    "propose une action préventive si une simulation la justifie. "
    "Tu ne peux ni valider ni refuser : seul l'humain décide (console ou téléphone). "
    "Sans réponse, escalate (n'exécute rien). Quand tu es réveillé, l'horloge est en pause automatique "
    "(clock.paused, pause_reason=auto) : prends le temps d'analyser. Les verrouillages d'automate et "
    "défauts de sécurité ne se contournent pas."
)

STATIONS = ["stamp", "weld", "paint", "trim", "marry", "qc"]
THREAD_HINT = ("Conversation de planification (planning_requests) : la simulation s'y affiche comme une étape "
               "de ton raisonnement.")
ORDER_SCHEMA = {"type": "object", "description": "Ordre de production", "properties": {
    "lines": {"type": "array", "items": {"type": "object", "properties": {
        "model": {"type": "string", "description": "id de modèle (voir planning_catalog)"},
        "qty": {"type": "integer", "minimum": 0}}, "required": ["model", "qty"]}},
    "days": {"type": "number", "description": "Délai en jours"},
    "shifts_per_day": {"type": "integer", "minimum": 1, "maximum": 3}}, "required": ["lines", "days"]}
PLAN_CHOICE = {"type": "object", "properties": {
    "label": {"type": "string"},
    "params": {"type": "object", "properties": {
        "rate_increase_pct": {"type": "number"}, "overtime_min": {"type": "integer"},
        "station_speed_pct": {"type": "object", "additionalProperties": {"type": "number"}}}}},
    "required": ["params"]}
ACTION_ITEM = {
    "type": "object",
    "description": "Action de la liste fermée. Raccourcis de temps : 'now', 'next_break', 'until_next_break'.",
    "properties": {
        "type": {"type": "string", "enum": ["stop_station", "set_capacity", "set_target_increase",
                                             "schedule_repair", "schedule_maintenance", "escalate"]},
        "station": {"type": "string", "enum": STATIONS},
        "duration_min": {"type": ["number", "string"]},
        "capacity_vph": {"type": "number", "description": "50 à 100 % de la capacité nominale"},
        "pct": {"type": "number", "minimum": 0, "maximum": 20},
        "at_min": {"type": ["integer", "string"]},
        "reason": {"type": "string"},
    },
    "required": ["type"],
}

TOOLS = [
    {"name": "get_state", "title": "Lire l'état de l'usine",
     "description": "Horloge (pause auto ?), KPI (écart, coûts), postes (automate, andon, flux), tampons, alarmes "
                    "ouvertes, action en attente, derniers événements. view=summary (défaut) ne garde que les variables "
                    "hors nominal ; view=all les renvoie toutes.",
     "inputSchema": {"type": "object", "properties": {"view": {"type": "string", "enum": ["summary", "all"]}}},
     "annotations": {"readOnlyHint": True}},
    {"name": "get_variables", "title": "Variables d'un poste ou d'une machine",
     "description": "Valeur, unité, seuils (direction/warn/crit), statut et type (analog|enum|tor) des variables, "
                    "filtrables par poste, machine et anomalie.",
     "inputSchema": {"type": "object", "properties": {
         "station": {"type": "string", "enum": STATIONS}, "machine": {"type": "string"},
         "abnormal_only": {"type": "boolean"}}},
     "annotations": {"readOnlyHint": True}},
    {"name": "get_history", "title": "Historique d'une variable",
     "description": "Dernières valeurs minute par minute (60 au plus) d'une variable, pour lire une tendance.",
     "inputSchema": {"type": "object", "properties": {
         "variable": {"type": "string", "description": "ex. weld.water_flow"},
         "last": {"type": "integer", "minimum": 1, "maximum": 60}}, "required": ["variable"]},
     "annotations": {"readOnlyHint": True}},
    {"name": "get_forecast", "title": "Prévisions (anticiper)",
     "description": "Ce qui va mal tourner si rien ne change, calculé par le moteur : variables dont la tendance "
                    "atteindra un seuil d'alerte ou critique (eta_min, at_min, pente) et postes en surcadence dont la casse "
                    "est prévue (minutes de production restantes). À consulter à chaque point de veille pour anticiper.",
     "inputSchema": {"type": "object", "properties": {}},
     "annotations": {"readOnlyHint": True}},
    {"name": "get_events", "title": "Journal des événements",
     "description": "Événements du moteur depuis un numéro de séquence (alarmes, casses, verrouillages, propositions, "
                    "décisions humaines...). Journal complet de la répétition en cours.",
     "inputSchema": {"type": "object", "properties": {
         "since_seq": {"type": "integer", "minimum": 0}, "limit": {"type": "integer", "minimum": 1, "maximum": 500}}},
     "annotations": {"readOnlyHint": True}},
    {"name": "simulate", "title": "Simuler des options",
     "description": "Joue des options sur une copie de l'usine jusqu'à la fin du poste (l'usine réelle ne change pas). "
                    "Sans argument : options standard A/B/C du scénario actif. Renvoie par option : delta_veh, "
                    "vehicles_lost, extra_cost_eur, total_cost_eur, net_eur, breakdowns, guardrail_triggers, risk.",
     "inputSchema": {"type": "object", "properties": {
         "option_ids": {"type": "array", "items": {"type": "string"}, "description": "Options standard, ex. ['B']"},
         "options": {"type": "array", "description": "Options libres", "items": {"type": "object", "properties": {
             "id": {"type": "string"}, "label": {"type": "string"},
             "actions": {"type": "array", "items": ACTION_ITEM}}, "required": ["actions"]}},
         "horizon": {"type": "integer", "description": "Minute de fin (défaut : fin du poste)"}}},
     "annotations": {"readOnlyHint": True}},
    {"name": "planning_catalog", "title": "Planification : espace de décision",
     "description": "Modèles de véhicules (contenu de travail par poste), leviers réglables et leurs bornes (cadence "
                    "ligne, vitesse de chaque machine avec son paramètre physique, heures sup), calendrier et coûts.",
     "inputSchema": {"type": "object", "properties": {}},
     "annotations": {"readOnlyHint": True}},
    {"name": "evaluate_plan", "title": "Planification : chiffrer un réglage",
     "description": "Simule un ordre de production avec un réglage sur une usine neuve (l'usine réelle ne change pas). "
                    "Renvoie : feasible, completion, produced_by_model, shortfall_veh, bottleneck, capacité et "
                    "utilisation par poste, breakdowns, first_pass_yield_pct, costs_eur, total_cost_eur, risk.",
     "inputSchema": {"type": "object", "properties": {
         "order": {"type": "object", "description": "Ordre de production", "properties": {
         "lines": {"type": "array", "items": {"type": "object", "properties": {
             "model": {"type": "string", "description": "id de modèle (voir planning_catalog)"},
             "qty": {"type": "integer", "minimum": 0}}, "required": ["model", "qty"]}},
         "days": {"type": "number", "description": "Délai en jours"},
         "shifts_per_day": {"type": "integer", "minimum": 1, "maximum": 3}}, "required": ["lines", "days"]},
         "params": {"type": "object", "properties": {
             "rate_increase_pct": {"type": "number"}, "overtime_min": {"type": "integer"},
             "station_speed_pct": {"type": "object", "additionalProperties": {"type": "number"}}}},
         "label": {"type": "string"},
         "thread_id": {"type": "string", "description": THREAD_HINT}}, "required": ["order"]}},
    {"name": "optimize_plan", "title": "Planification : recherche de base",
     "description": "Optimiseur de base du moteur (balayage borné) : candidats classés, meilleur en tête. Point de "
                    "départ : affine ensuite avec evaluate_plan et explique ton choix.",
     "inputSchema": {"type": "object", "properties": {"order": {"type": "object", "description": "Ordre de production", "properties": {
         "lines": {"type": "array", "items": {"type": "object", "properties": {
             "model": {"type": "string", "description": "id de modèle (voir planning_catalog)"},
             "qty": {"type": "integer", "minimum": 0}}, "required": ["model", "qty"]}},
         "days": {"type": "number", "description": "Délai en jours"},
         "shifts_per_day": {"type": "integer", "minimum": 1, "maximum": 3}}, "required": ["lines", "days"]},
         "thread_id": {"type": "string", "description": THREAD_HINT}}, "required": ["order"]}},
    {"name": "planning_requests", "title": "Planification : demandes à traiter",
     "description": "Conversations de l'écran Planification en attente de réponse (status waiting ou working) avec leurs "
                    "messages : l'humain y décrit la production voulue en langage naturel. Comprends la demande, "
                    "simule (evaluate_plan / optimize_plan avec thread_id), commente (planning_step) et réponds "
                    "(planning_reply). status='all' pour tout l'historique.",
     "inputSchema": {"type": "object", "properties": {"status": {"type": "string", "enum": ["pending", "all"]}}},
     "annotations": {"readOnlyHint": True}},
    {"name": "planning_step", "title": "Planification : note de raisonnement",
     "description": "Ajoute une étape visible en direct dans la conversation (ce que tu as compris, ce que tu vas "
                    "tester et pourquoi). Pas de chiffre inventé : cite ceux des outils.",
     "inputSchema": {"type": "object", "properties": {
         "thread_id": {"type": "string"}, "title": {"type": "string"}, "text": {"type": "string"}},
         "required": ["thread_id", "text"]}},
    {"name": "planning_reply", "title": "Planification : répondre et proposer un réglage",
     "description": "Répond dans la conversation. proposal = le réglage recommandé (params, label) : le moteur le "
                    "chiffre lui-même et l'écran affiche ses résultats et le réglage machine figé. alternatives = "
                    "jusqu'à 4 variantes à comparer. order = l'ordre compris (sinon celui de ta dernière simulation "
                    "avec thread_id). done=false pour une réponse intermédiaire.",
     "inputSchema": {"type": "object", "properties": {
         "thread_id": {"type": "string"},
         "text": {"type": "string", "description": "Réponse à l'humain (français, **gras** et listes '- ' acceptés)"},
         "order": ORDER_SCHEMA,
         "proposal": PLAN_CHOICE,
         "alternatives": {"type": "array", "maxItems": 4, "items": PLAN_CHOICE},
         "done": {"type": "boolean"}}, "required": ["thread_id", "text"]}},
    {"name": "archive_summary", "title": "Historique : bilan de l'année",
     "description": "Historique simulé d'un an de production (jumeau) : production, TRS, pertes, incidents par type, "
                    "bilan mensuel, qualité des décisions passées, machines les plus coûteuses. À citer comme simulé.",
     "inputSchema": {"type": "object", "properties": {}}, "annotations": {"readOnlyHint": True}},
    {"name": "archive_machines", "title": "Historique : fiabilité des machines",
     "description": "Par machine sur l'année : pannes, MTBF (h), MTTR (min), arrêt total, véhicules perdus, coût, causes principales.",
     "inputSchema": {"type": "object", "properties": {}}, "annotations": {"readOnlyHint": True}},
    {"name": "archive_incidents", "title": "Historique : rechercher des incidents",
     "description": "Incidents passés filtrés (station, machine, kind : stop|degraded|real_degradation|cooling_wear|"
                    "overload_request|overspeed_breakdown, since/until AAAA-MM-JJ, q texte libre), les plus récents d'abord.",
     "inputSchema": {"type": "object", "properties": {
         "station": {"type": "string", "enum": STATIONS}, "machine": {"type": "string"}, "kind": {"type": "string"},
         "since": {"type": "string"}, "until": {"type": "string"}, "q": {"type": "string"},
         "limit": {"type": "integer", "minimum": 1, "maximum": 200}}}, "annotations": {"readOnlyHint": True}},
    {"name": "archive_incident", "title": "Historique : détail d'un incident",
     "description": "Un incident passé : cause, durées, perte, coût, options A/B/C simulées à l'époque, décision prise "
                    "et meilleure option, événements, mesures minute par minute autour de l'incident.",
     "inputSchema": {"type": "object", "properties": {"id": {"type": "string"}}, "required": ["id"]},
     "annotations": {"readOnlyHint": True}},
    {"name": "archive_similar", "title": "Historique : incidents comparables",
     "description": "Ce qui s'est passé les fois précédentes sur ce poste / cette machine : fréquence, durée et coût moyens, "
                    "décisions prises et leur coût moyen, causes, pré-alertes (délai moyen avant l'incident).",
     "inputSchema": {"type": "object", "properties": {
         "station": {"type": "string", "enum": STATIONS}, "machine": {"type": "string"}, "kind": {"type": "string"}},
         "required": ["station"]}, "annotations": {"readOnlyHint": True}},
    {"name": "propose_action", "title": "Proposer une action à l'astreinte",
     "description": "Soumet une option standard (option='B') ou une liste d'actions. Les actions sensibles restent "
                    "'pending' jusqu'à la décision humaine ; l'agent ne peut pas les valider. Une nouvelle proposition "
                    "remplace la précédente.",
     "inputSchema": {"type": "object", "properties": {
         "option": {"type": "string"}, "actions": {"type": "array", "items": ACTION_ITEM},
         "label": {"type": "string"}, "rationale": {"type": "string", "description": "Justification courte"}},
         "required": ["rationale"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
    {"name": "escalate", "title": "Escalader au rôle suivant",
     "description": "Prévient le rôle suivant (astreinte -> responsable de production -> directeur). N'exécute aucune "
                    "action en attente.",
     "inputSchema": {"type": "object", "properties": {"reason": {"type": "string"}}, "required": ["reason"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
    {"name": "send_chat", "title": "Écrire dans le fil de dialogue",
     "description": "Ajoute ton message au fil affiché sur la console ; from_human=true recopie un message de l'astreinte.",
     "inputSchema": {"type": "object", "properties": {
         "text": {"type": "string"}, "from_human": {"type": "boolean"}}, "required": ["text"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
    {"name": "record_diagnosis", "title": "Enregistrer le diagnostic",
     "description": "Cause probable, confiance (0 à 1) et preuves (variables citées).",
     "inputSchema": {"type": "object", "properties": {
         "root_cause": {"type": "string"}, "confidence": {"type": "number", "minimum": 0, "maximum": 1},
         "evidence": {"type": "array", "items": {"type": "string"}}}, "required": ["root_cause", "confidence"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
    {"name": "record_trace", "title": "Tracer une étape de raisonnement",
     "description": "Étape affichée sur la console : observe, diagnose, simulate, recommend, notify, monitor, escalate.",
     "inputSchema": {"type": "object", "properties": {
         "step": {"type": "string", "enum": ["observe", "diagnose", "simulate", "recommend", "notify", "monitor",
                                             "escalate"]},
         "text": {"type": "string"}}, "required": ["step", "text"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
    {"name": "clock", "title": "Pause ou reprise de l'horloge",
     "description": "Fige l'horloge pendant un échange (pause) ou la relance (resume).",
     "inputSchema": {"type": "object", "properties": {"mode": {"type": "string", "enum": ["pause", "resume"]}},
                     "required": ["mode"]},
     "annotations": {"readOnlyHint": False, "destructiveHint": False}},
]


class McpError(Exception):
    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code


class McpServer:
    def __init__(self, api):
        self.api = api

    # ------------------------------------------------------------ JSON-RPC
    def handle(self, message, role: str, token: str):
        """Traite un message (ou un lot). Retourne la réponse, ou None pour une notification."""
        if isinstance(message, list):
            out = [r for r in (self._one(m, role, token) for m in message) if r is not None]
            return out or None
        return self._one(message, role, token)

    def _one(self, msg, role, token):
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or "method" not in msg:
            return _error(msg.get("id") if isinstance(msg, dict) else None, -32600, "Requête JSON-RPC invalide.")
        if "id" not in msg:
            return None  # notification (ex. notifications/initialized)
        try:
            result = self._dispatch(msg["method"], msg.get("params") or {}, role, token)
            return {"jsonrpc": "2.0", "id": msg["id"], "result": result}
        except McpError as e:
            return _error(msg["id"], e.code, str(e))

    def _dispatch(self, method, params, role, token):
        if method == "initialize":
            asked = params.get("protocolVersion")
            version = asked if asked in SUPPORTED_VERSIONS else SUPPORTED_VERSIONS[0]
            return {"protocolVersion": version, "capabilities": {"tools": {"listChanged": False}},
                    "serverInfo": SERVER_INFO, "instructions": INSTRUCTIONS}
        if method == "ping":
            return {}
        if method == "tools/list":
            return {"tools": TOOLS}
        if method == "tools/call":
            return self.call_tool(params.get("name"), params.get("arguments") or {}, role, token)
        raise McpError(-32601, f"Méthode inconnue : {method}")

    # ------------------------------------------------------------ outils
    def call_tool(self, name, args, role, token) -> dict:
        handlers = {t["name"]: getattr(self, f"_t_{t['name']}") for t in TOOLS}
        if name not in handlers:
            raise McpError(-32602, f"Outil inconnu : {name}")
        if not isinstance(args, dict):
            raise McpError(-32602, "Les arguments doivent être un objet.")
        try:
            data = handlers[name](args, role, token)
            data = {"ok": True, **data}
            is_error = False
        except TwinError as e:
            data, is_error = {"ok": False, "error": str(e)}, True
        except (KeyError, TypeError, ValueError) as e:
            data, is_error = {"ok": False, "error": f"Arguments invalides : {e}"}, True
        return {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
                "structuredContent": data, "isError": is_error}

    def _ctx(self, role, token, body=None, query=None, params=None):
        return {"role": role, "token": token, "body": body or {}, "query": query or {}, "params": params or {}}

    def _t_get_state(self, a, role, token):
        return self.api.state(self._ctx(role, token, query={"view": a.get("view", "summary")}))

    def _t_get_variables(self, a, role, token):
        q = {"station": a.get("station"), "machine": a.get("machine"),
             "abnormal": "1" if a.get("abnormal_only") else None}
        return self.api.variables(self._ctx(role, token, query={k: v for k, v in q.items() if v}))

    def _t_get_history(self, a, role, token):
        try:
            return self.api.history(self._ctx(role, token, query={"last": a.get("last", 60)},
                                              params={"variable": str(a["variable"])}))
        except Exception as e:  # HttpError 404 -> erreur d'outil lisible
            if type(e).__name__ == "HttpError":
                raise TwinError(str(e)) from None
            raise

    def _t_get_forecast(self, a, role, token):
        return self.api.forecast(self._ctx(role, token))

    def _t_get_events(self, a, role, token):
        return self.api.events(self._ctx(role, token, query={"since": a.get("since_seq", 0),
                                                             "limit": a.get("limit", 100)}))

    def _t_simulate(self, a, role, token):
        return self.api.simulate(self._ctx(role, token, body={k: a[k] for k in ("options", "option_ids", "horizon")
                                                              if k in a}))

    def _t_planning_catalog(self, a, role, token):
        return self.api.planning_catalog(self._ctx(role, token))

    def _t_evaluate_plan(self, a, role, token):
        return self.api.planning_evaluate(self._ctx(role, token, body=a))

    def _t_optimize_plan(self, a, role, token):
        return self.api.planning_optimize(self._ctx(role, token, body=a))

    def _t_planning_requests(self, a, role, token):
        return self.api.planning_requests(self._ctx(role, token, body=a))

    def _t_planning_step(self, a, role, token):
        return self.api.planning_step(self._ctx(role, token, body=a))

    def _t_planning_reply(self, a, role, token):
        return self.api.planning_reply(self._ctx(role, token, body=a))

    def _t_archive_summary(self, a, role, token):
        return self.api.archive_summary(self._ctx(role, token))

    def _t_archive_machines(self, a, role, token):
        return self.api.archive_machines(self._ctx(role, token))

    def _t_archive_incidents(self, a, role, token):
        return self.api.archive_incidents(self._ctx(role, token, body=a))

    def _t_archive_incident(self, a, role, token):
        return self.api.archive_incident(self._ctx(role, token, body=a))

    def _t_archive_similar(self, a, role, token):
        return self.api.archive_similar(self._ctx(role, token, body=a))

    def _t_propose_action(self, a, role, token):
        return self.api.propose(self._ctx(role, token, body=a))

    def _t_escalate(self, a, role, token):
        return self.api.escalate(self._ctx(role, token, body={"reason": a.get("reason")}))

    def _t_send_chat(self, a, role, token):
        body = {"text": a.get("text", ""), "author": "human" if a.get("from_human") else "agent"}
        return self.api.chat(self._ctx("agent" if role == "agent" else role, token, body=body))

    def _t_record_diagnosis(self, a, role, token):
        return self.api.diagnosis(self._ctx(role, token, body=a))

    def _t_record_trace(self, a, role, token):
        return self.api.trace(self._ctx(role, token, body=a))

    def _t_clock(self, a, role, token):
        return self.api.clock(self._ctx(role, token, body={"mode": a.get("mode")}))


def _error(msg_id, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}
