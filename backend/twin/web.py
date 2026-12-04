"""API HTTP v1 du jumeau et page de test (bibliothèque standard : http.server).

Le conteneur est la seule source de vérité : front, agent et Modbus lisent le même état.
Authentification : en-tête `Authorization: Bearer <secret>`.
  - lecture        : libre (sauf TWIN_PUBLIC_READ=0)
  - rôle agent     : clé agent ou jeton humain
  - rôle humain    : jeton humain uniquement
Voir shared/API.md pour le détail des routes.
"""

from __future__ import annotations

import json
import os
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from . import auth
from . import export as export_mod
from .engine import Engine
from .errors import TwinError
from .runner import Waker, run_loop
from .store import Store

STATIC = Path(__file__).parent / "static"
MAX_BODY = 64 * 1024
API = "/api/v1"


class HttpError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


class RawResponse:
    """Réponse non JSON (téléchargement CSV / JSON Lines)."""

    def __init__(self, data: bytes, content_type: str, filename: str | None = None):
        self.data, self.content_type, self.filename = data, content_type, filename


class TwinAPI:
    """Opérations exposées par HTTP, toutes sous verrou et persistées comme la CLI."""

    def __init__(self, store: Store, modbus_port: int | None = None, auto_pause: bool = True):
        self.store = store
        self.modbus_port = modbus_port
        self.auto_pause = auto_pause  # pause automatique seulement si un agent est branché

    # ------------------------------------------------------------ accès à l'état
    def read(self) -> Engine:
        with self.store.locked():
            eng = self.store.load(auto_pause=self.auto_pause)
            if not self.store.state_path.exists():
                self.store.save(eng)
            return eng

    def mutate(self, fn):
        with self.store.locked():
            eng = self.store.load(auto_pause=self.auto_pause)
            result = fn(eng)
            self.store.save(eng)
            return eng, result

    # ------------------------------------------------------------ lecture
    def health(self, ctx) -> dict:
        return {"status": "up"}

    def state(self, ctx) -> dict:
        view = ctx["query"].get("view", "summary")
        if view not in ("summary", "all", "full"):
            raise TwinError("view : summary, all ou full.")
        eng = self.read()
        if view == "full":
            return {"state": export_mod.build(eng)}
        return {"state": export_mod.build_summary(eng, all_variables=view == "all")}

    def variables(self, ctx) -> dict:
        q = ctx["query"]
        eng = self.read()
        out = export_mod.build(eng, history=False)["variables"]
        if q.get("station"):
            out = [v for v in out if v["station"] == q["station"]]
        if q.get("machine"):
            out = [v for v in out if v["machine"] == q["machine"]]
        if q.get("abnormal") == "1":
            out = [v for v in out if v["status"] != "normal"]
        return {"minute": eng.minute, "variables": out}

    def history(self, ctx) -> dict:
        variable = ctx["params"]["variable"]
        eng = self.read()
        if variable not in eng.cfg["variable_defs"]:
            raise HttpError(404, f"Variable inconnue : {variable}.")
        last = int(ctx["query"].get("last", 60))
        d = eng.cfg["variable_defs"][variable]
        return {"variable": variable, "unit": d.get("unit"), "history": eng.state["history"].get(variable, [])[-last:]}

    def actions(self, ctx) -> dict:
        eng = self.read()
        return {"actions": [export_mod._action_view(a) for a in eng.state["actions"]]}

    def forecast(self, ctx) -> dict:
        """Prévisions du moteur : tendances qui atteindront un seuil, casses prévues par surcadence."""
        from . import forecast as forecast_mod
        eng = self.read()
        p = forecast_mod.settings(eng.cfg)
        return {"minute": eng.minute, "forecasts": eng.state.get("forecasts", []),
                "horizon_min": p["horizon_min"], "health_horizon_min": p["health_horizon_min"],
                "method": f"Pente des {p['window_min']} dernières minutes projetée jusqu'au seuil ; casse prévue à partir "
                          "du rythme d'usure actuel. Calcul du moteur, pas une estimation de l'agent."}

    def events(self, ctx) -> dict:
        """Journal complet de la répétition en cours (JSON Lines persistant), depuis un numéro de séquence."""
        from .store import run_folder
        q = ctx["query"]
        since = int(q.get("since", 0))
        limit = max(1, min(500, int(q.get("limit", 100))))
        eng = self.read()
        run_id = (eng.state.get("export") or {}).get("run_id")
        folder = run_folder(self.store, run_id) if run_id else None
        events = []
        if folder and (folder / "journal.jsonl").exists():
            with open(folder / "journal.jsonl", encoding="utf-8") as f:
                for line in f:
                    ev = json.loads(line)
                    if ev["seq"] > since:
                        events.append(ev)
        else:
            events = [e for e in eng.state["events"] if e["seq"] > since]
        return {"run_id": run_id, "events": events[:limit], "last_seq": eng.state["seq"]["event"],
                "truncated": len(events) > limit}

    def runs(self, ctx) -> dict:
        root = self.store.home / "runs"
        current = (self.read().state.get("export") or {}).get("run_id")
        out = []
        if root.exists():
            for d in sorted(p for p in root.iterdir() if p.is_dir()):
                files = {f.name: f.stat().st_size for f in d.iterdir() if f.is_file()}
                out.append({"run_id": d.name, "current": d.name == current, "files": files})
        return {"runs": out}

    def export_file(self, ctx):
        from .store import run_folder
        name = ctx["params"]["file"]
        run_id = ctx["query"].get("run") or (self.read().state.get("export") or {}).get("run_id")
        if run_id and not re.fullmatch(r"[0-9A-Za-z_-]+", run_id):
            raise HttpError(400, "Identifiant de répétition invalide.")
        folder = run_folder(self.store, run_id) if run_id else None
        path = folder / name if folder else None
        if not path or not path.exists():
            raise HttpError(404, "Aucun fichier pour cette répétition (l'usine n'a pas encore tourné).")
        ctype = "text/csv; charset=utf-8" if name.endswith(".csv") else "application/x-ndjson; charset=utf-8"
        return RawResponse(path.read_bytes(), ctype, f"{folder.name}-{name}")

    def modbus_map(self, ctx) -> dict:
        from .modbus import build_map
        return {"port": self.modbus_port, "units": build_map(self.read().cfg)}

    # ------------------------------------------------------------ agent
    def simulate(self, ctx) -> dict:
        b = ctx["body"]
        options = b.get("options")
        if b.get("option_ids"):
            options = (options or []) + [{"id": str(o)} for o in b["option_ids"]]
        return {"simulation": self.read().simulate(options, b.get("horizon")),
                "note": "Simulation sur copie : état réel inchangé."}

    # ------------------------------------------------------------ planification
    def planning_catalog(self, ctx) -> dict:
        from . import planning as planning_mod
        return {"catalog": planning_mod.catalog(self.read().cfg)}

    def planning_studies(self, ctx) -> dict:
        return {"studies": (self.read().state.get("planning") or {}).get("studies", [])}

    def planning_evaluate(self, ctx) -> dict:
        """Chiffre un réglage pour un ordre de production (usine neuve simulée, état réel inchangé)."""
        from . import planning as planning_mod
        b = ctx["body"]
        res = planning_mod.evaluate(self.read(), b.get("order") or {}, b.get("params"), b.get("label"))
        res["id"] = str(b.get("id") or "custom")
        _, study = self.mutate(lambda e: planning_mod.record(e, "evaluate", res["order"], [res], ctx["role"], res["id"]))
        return {"study_id": study["id"], "result": res, "note": "Simulation sur une usine neuve : état réel inchangé."}

    def planning_optimize(self, ctx) -> dict:
        """Optimiseur de base (socle) : balaye des réglages bornés et les classe."""
        from . import planning as planning_mod
        out = planning_mod.optimize(self.read(), ctx["body"].get("order") or {})
        _, study = self.mutate(lambda e: planning_mod.record(e, "optimize", out["order"], out["candidates"],
                                                             ctx["role"], out["best_id"]))
        return {"study_id": study["id"], **out}

    def propose(self, ctx) -> dict:
        b = ctx["body"]
        if b.get("option"):
            option = {"id": str(b["option"])}
        elif isinstance(b.get("actions"), list):
            option = {"id": str(b.get("id") or "custom"), "label": str(b.get("label") or "Option personnalisée"),
                      "actions": b["actions"]}
        else:
            raise TwinError("Indiquez 'option' (A, B, C) ou 'actions' (liste).")
        try:
            comparison = self.read().simulate()["options"]
        except TwinError:
            comparison = None

        def run(eng):
            rec = eng.propose(option, b.get("rationale"))
            if comparison is not None:
                eng.state["agent"]["options"] = [
                    {k: o[k] for k in ("id", "label", "actions", "delta_veh", "vehicles_lost", "extra_cost_eur",
                                       "total_cost_eur", "net_eur", "risk", "risk_label", "breakdowns")}
                    for o in comparison]
            return rec
        _, rec = self.mutate(run)
        return {"action": export_mod._action_view(rec)}

    def escalate(self, ctx) -> dict:
        reason = ctx["body"].get("reason")
        action = {"type": "escalate", "reason": reason} if reason else {"type": "escalate"}
        eng, rec = self.mutate(lambda e: e.apply(action))
        roles = eng.cfg["line"]["escalation"]["roles"]
        return {"action": export_mod._action_view(rec), "escalation_role": roles[eng.state["escalation_level"]]}

    def chat(self, ctx) -> dict:
        b = ctx["body"]
        author = "human" if ctx["role"] == "human" else "agent"
        relayed = ctx["role"] == "agent" and b.get("author") == "human"

        def run(eng):
            msg = eng.add_chat("human" if relayed else author, str(b.get("text", "")))
            if relayed:
                msg["relayed_by"] = "agent"  # message de l'astreinte recopié par l'agent
            return msg
        _, msg = self.mutate(run)
        return {"message": msg}

    def trace(self, ctx) -> dict:
        b = ctx["body"]
        _, item = self.mutate(lambda e: e.add_trace(str(b.get("step")), str(b.get("text", ""))))
        return {"trace": item}

    def diagnosis(self, ctx) -> dict:
        b = ctx["body"]
        _, diag = self.mutate(lambda e: e.set_diagnosis(str(b.get("root_cause", "")), float(b.get("confidence", -1)),
                                                        [str(x) for x in b.get("evidence", [])]))
        return {"diagnosis": diag}

    def clock(self, ctx) -> dict:
        b = ctx["body"]
        mode, speed = b.get("mode"), b.get("speed")
        if mode not in (None, "pause", "resume") or (mode is None and speed is None):
            raise TwinError("Indiquez mode (pause ou resume) et/ou speed.")
        if speed is not None and ctx["role"] != "human":
            raise HttpError(403, "Réservé à l'humain (astreinte) : seule l'astreinte règle la vitesse.")

        def run(e):
            if speed is not None:
                e.set_speed(speed)
            if mode:
                e.set_paused(mode == "pause", by=ctx["role"])
        eng, _ = self.mutate(run)
        return {"paused": eng.state["paused"], "speed": eng.state["speed"], "minute": eng.minute}

    # ------------------------------------------------------------ humain
    def approve(self, ctx) -> dict:
        _, rec = self.mutate(lambda e: e.approve(ctx["params"]["action_id"], ctx["token"]))
        return {"action": export_mod._action_view(rec)}

    def reject(self, ctx) -> dict:
        reason = ctx["body"].get("reason")
        _, rec = self.mutate(lambda e: e.reject(ctx["params"]["action_id"], ctx["token"], reason))
        return {"action": export_mod._action_view(rec)}

    def tick(self, ctx) -> dict:
        n = ctx["body"].get("minutes", 1)
        if not isinstance(n, int) or not 0 <= n <= 480:
            raise TwinError("minutes : entier entre 0 et 480.")
        eng, events = self.mutate(lambda e: e.tick(n))
        return {"minute": eng.minute, "events": events}

    def inject(self, ctx) -> dict:
        b = ctx["body"]
        params = b.get("params") or ({"x": b["x"]} if b.get("x") is not None else {})

        def run(e):
            e.require_human(ctx["token"])
            return e.inject(ctx["params"]["scenario"], params)
        _, sc = self.mutate(run)
        return {"scenario": sc}

    def reset(self, ctx) -> dict:
        with self.store.locked():
            eng = Engine(auto_pause=self.auto_pause)
            eng.require_human(ctx["token"])
            self.store.save(eng)
        return {"minute": 0}

    def demo(self, ctx) -> dict:
        """Répétition reproductible : usine neuve, vitesse, panne injectée, horloge en marche."""
        b = ctx["body"]
        with self.store.locked():
            eng = Engine(auto_pause=self.auto_pause)
            eng.require_human(ctx["token"])
            if b.get("speed") is not None:
                eng.set_speed(b["speed"])
            sc = None
            if b.get("scenario"):
                params = b.get("params") or ({"x": b["x"]} if b.get("x") is not None else {})
                sc = eng.inject(str(b["scenario"]), params)
            eng.log("demo", f"Démo lancée : {b.get('scenario') or 'sans panne'}, vitesse x{eng.state['speed']:g}.")
            self.store.save(eng)
        return {"minute": eng.minute, "speed": eng.state["speed"], "scenario": sc, "paused": eng.state["paused"]}

    def inject_fault(self, ctx) -> dict:
        b = ctx["body"]
        duration = b.get("duration_min")
        _, rec = self.mutate(lambda e: e.inject_fault(str(b.get("station", "")), b.get("machine") or None,
                                                      duration if duration not in ("", None) else None, ctx["token"],
                                                      b.get("mode") or None))
        return {"fault": rec}

    def repair_fault(self, ctx) -> dict:
        _, rec = self.mutate(lambda e: e.repair_fault(ctx["params"]["fault_id"], ctx["token"]))
        return {"fault": rec}

    def sensor(self, ctx) -> dict:
        value = ctx["body"].get("value")
        variable = ctx["params"]["variable"]
        self.mutate(lambda e: e.force_sensor(variable, value, ctx["token"]))
        return {"variable": variable, "value": value}


def build_routes(api: TwinAPI) -> list:
    v = r"(?P<variable>[A-Za-z0-9_.]+)"
    a = r"(?P<action_id>[A-Za-z0-9_-]+)"
    table = [
        ("GET", "/health", None, api.health),
        ("GET", "/state", "read", api.state),
        ("GET", "/variables", "read", api.variables),
        ("GET", f"/history/{v}", "read", api.history),
        ("GET", "/actions", "read", api.actions),
        ("GET", "/modbus-map", "read", api.modbus_map),
        ("GET", "/events", "read", api.events),
        ("GET", "/forecast", "read", api.forecast),
        ("GET", "/runs", "read", api.runs),
        ("GET", r"/export/(?P<file>journal\.jsonl|timeseries\.csv)", "read", api.export_file),
        ("POST", "/simulate", "agent", api.simulate),
        ("GET", "/planning/catalog", "read", api.planning_catalog),
        ("GET", "/planning/studies", "read", api.planning_studies),
        ("POST", "/planning/evaluate", "agent", api.planning_evaluate),
        ("POST", "/planning/optimize", "agent", api.planning_optimize),
        ("POST", "/actions", "agent", api.propose),
        ("POST", f"/actions/{a}/approve", "human", api.approve),
        ("POST", f"/actions/{a}/reject", "human", api.reject),
        ("POST", "/escalate", "agent", api.escalate),
        ("POST", "/chat", "agent", api.chat),
        ("POST", "/agent/trace", "agent", api.trace),
        ("POST", "/agent/diagnosis", "agent", api.diagnosis),
        ("POST", "/clock", "agent", api.clock),
        ("POST", "/tick", "human", api.tick),
        ("POST", r"/scenarios/(?P<scenario>[a-z_]+)/inject", "human", api.inject),
        ("POST", "/reset", "human", api.reset),
        ("POST", "/demo", "human", api.demo),
        ("POST", f"/sensors/{v}", "human", api.sensor),
        ("POST", "/faults", "human", api.inject_fault),
        ("POST", r"/faults/(?P<fault_id>[A-Za-z0-9_-]+)/repair", "human", api.repair_fault),
    ]
    return [(m, re.compile(f"^{re.escape(API)}{p}$"), role, fn) for m, p, role, fn in table]


def make_handler(api: TwinAPI, routes: list | None = None):
    from .mcp import McpServer

    routes = routes or build_routes(api)
    mcp_server = McpServer(api)
    public_read = os.environ.get("TWIN_PUBLIC_READ", "1") != "0"
    cors = {o.strip() for o in os.environ.get("TWIN_CORS_ORIGINS", "").split(",") if o.strip()}

    class Handler(BaseHTTPRequestHandler):
        server_version = "TwinAPI/1.0"
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

        # -------------------------------------------------------- réponses
        def _headers(self, code: int, content_type: str, length: int | None = None):
            self.send_response(code)
            self.send_header("Content-Type", content_type)
            if length is not None:
                self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            origin = self.headers.get("Origin")
            if origin and (origin in cors or "*" in cors):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.end_headers()

        def _send(self, code: int, payload, content_type="application/json; charset=utf-8"):
            data = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._headers(code, content_type, len(data))
            self.wfile.write(data)

        def _error(self, code: int, message: str):
            self._send(code, {"ok": False, "error": message})

        # -------------------------------------------------------- authentification
        def _token(self) -> str | None:
            h = self.headers.get("Authorization", "")
            return h[7:].strip() if h.lower().startswith("bearer ") else None

        def _authorize(self, need: str | None):
            token = self._token()
            role = auth.role_for(token) if token else None
            if token and role is None:
                raise HttpError(401, "Jeton ou clé invalide.")
            if need is None or (need == "read" and public_read):
                return role, token
            if role is None:
                raise HttpError(401, "Authentification requise (Authorization: Bearer <clé>).")
            if need == "human" and role != "human":
                raise HttpError(403, "Réservé à l'humain (astreinte) : l'agent ne peut pas faire cette action.")
            return role, token

        # -------------------------------------------------------- flux temps réel (SSE)
        def _stream(self, query: dict):
            try:
                self._authorize("read")
            except HttpError as e:
                return self._error(e.status, str(e))
            view = query.get("view", "all")
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Accel-Buffering", "no")
            origin = self.headers.get("Origin")
            if origin and (origin in cors or "*" in cors):
                self.send_header("Access-Control-Allow-Origin", origin)
            self.end_headers()
            stop = getattr(self.server, "stop_event", None) or threading.Event()
            last_mtime = last_seq = None
            last_write = time.monotonic()
            try:
                while not stop.is_set():
                    try:
                        mtime = os.stat(api.store.state_path).st_mtime_ns
                    except OSError:
                        mtime = None
                    if mtime is None or mtime != last_mtime:
                        eng = api.read()
                        last_mtime = os.stat(api.store.state_path).st_mtime_ns
                        if last_seq is not None:
                            for ev in eng.state["events"]:
                                if ev["seq"] > last_seq:
                                    self._sse("engine_event", ev, ev["seq"])
                        last_seq = eng.state["seq"]["event"]
                        if view == "full":
                            state = export_mod.build(eng)
                        else:
                            state = export_mod.build_summary(eng, all_variables=view == "all")
                        self._sse("state", state, last_seq)
                        last_write = time.monotonic()
                    elif time.monotonic() - last_write > 15:
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
                        last_write = time.monotonic()
                    stop.wait(0.25)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError, ValueError):
                pass  # client parti ou serveur arrêté

        def _sse(self, event: str, data, event_id=None):
            chunk = f"event: {event}\n"
            if event_id is not None:
                chunk += f"id: {event_id}\n"
            chunk += f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
            self.wfile.write(chunk.encode("utf-8"))
            self.wfile.flush()

        # -------------------------------------------------------- routage
        def _dispatch(self, method: str):
            url = urlparse(self.path)
            path = unquote(url.path)
            if method == "GET" and path == f"{API}/stream":
                return self._stream({k: v[0] for k, v in parse_qs(url.query).items()})
            if method == "GET" and path in ("/", "/index.html"):
                return self._send(200, (STATIC / "index.html").read_bytes(), "text/html; charset=utf-8")
            if path == "/mcp":
                return self._mcp(method)
            allowed = False
            for m, rx, need, fn in routes:
                match = rx.match(path)
                if not match:
                    continue
                allowed = True
                if m != method:
                    continue
                try:
                    # Corps lu AVANT l'autorisation : répondre 401/403 sans le lire ferait couper la connexion
                    # (RST) avant que le client ne reçoive la réponse.
                    body = self._read_body() if method == "POST" else {}
                    role, token = self._authorize(need)
                    ctx = {"query": {k: v[0] for k, v in parse_qs(url.query).items()}, "params": match.groupdict(),
                           "body": body, "role": role, "token": token}
                    result = fn(ctx)
                    if isinstance(result, RawResponse):
                        self._headers_raw(result)
                        return self.wfile.write(result.data)
                    return self._send(200, {"ok": True, **result})
                except HttpError as e:
                    return self._error(e.status, str(e))
                except TwinError as e:
                    status = 403 if str(e).startswith("Refusé") else 400
                    return self._error(status, str(e))
                except Exception as e:  # erreur inattendue : renvoyée sans tuer le serveur
                    return self._error(500, f"{type(e).__name__} : {e}")
            self._error(405 if allowed else 404, "Méthode non autorisée." if allowed else "Route inconnue.")

        def _headers_raw(self, raw: "RawResponse"):
            self.send_response(200)
            self.send_header("Content-Type", raw.content_type)
            self.send_header("Content-Length", str(len(raw.data)))
            self.send_header("Cache-Control", "no-store")
            if raw.filename:
                self.send_header("Content-Disposition", f'attachment; filename="{raw.filename}"')
            origin = self.headers.get("Origin")
            if origin and (origin in cors or "*" in cors):
                self.send_header("Access-Control-Allow-Origin", origin)
            self.end_headers()

        # -------------------------------------------------------- MCP (Streamable HTTP)
        def _mcp(self, method: str):
            if method != "POST":
                self.send_response(405)
                self.send_header("Allow", "POST")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            origin = self.headers.get("Origin")
            if origin and origin not in cors and "*" not in cors:
                return self._error(403, "Origine refusée.")  # protection contre le DNS rebinding
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                self.close_connection = True
                return self._error(413, "Requête trop volumineuse.")
            raw = self.rfile.read(length) or b"null"  # lu avant l'autorisation (voir _dispatch)
            try:
                role, token = self._authorize("agent")
            except HttpError as e:
                return self._error(e.status, str(e))
            try:
                message = json.loads(raw)
            except ValueError:
                return self._send(400, {"jsonrpc": "2.0", "id": None,
                                        "error": {"code": -32700, "message": "JSON invalide."}})
            try:
                response = mcp_server.handle(message, role, token)
            except Exception as e:  # erreur inattendue : réponse JSON-RPC, le serveur continue
                response = {"jsonrpc": "2.0", "id": message.get("id") if isinstance(message, dict) else None,
                            "error": {"code": -32603, "message": f"{type(e).__name__} : {e}"}}
            if response is None:  # notification seule : accusé de réception sans corps
                self.send_response(202)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self._send(200, response)

        def _read_body(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                self.close_connection = True  # corps non lu : on ferme la connexion après la réponse
                raise HttpError(413, "Requête trop volumineuse.")
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                raise HttpError(400, "Corps JSON invalide.") from None
            if not isinstance(body, dict):
                raise HttpError(400, "Le corps doit être un objet JSON.")
            return body

        def do_GET(self):
            self._dispatch("GET")

        def do_POST(self):
            self._dispatch("POST")

        def do_OPTIONS(self):
            self.send_response(204)
            origin = self.headers.get("Origin")
            if origin and (origin in cors or "*" in cors):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Content-Length", "0")
            self.end_headers()

    return Handler


def serve(store: Store, host: str = "127.0.0.1", port: int = 8000, live: bool = False, speed: float = 60.0,
          until: int = 480, waker: Waker | None = None, ready=None, modbus_port: int | None = None) -> None:
    from .runner import auto_pause_enabled
    auto_pause = auto_pause_enabled(waker)
    api = TwinAPI(store, modbus_port, auto_pause)
    server = ThreadingHTTPServer((host, port), make_handler(api))
    server.daemon_threads = True
    stop = threading.Event()
    server.stop_event = stop
    mb = None
    if modbus_port:
        from .modbus import make_server
        mb = make_server(store, host, modbus_port)
        threading.Thread(target=mb.serve_forever, daemon=True).start()
    if live:
        threading.Thread(target=run_loop, args=(store, speed, until, waker),
                         kwargs={"stop": stop, "auto_pause": auto_pause}, daemon=True).start()
    print(json.dumps({"ok": True, "message": f"API et page de test sur http://{host}:{server.server_port}/",
                      "live": live, "speed": speed, "modbus_port": modbus_port, "auto_pause": auto_pause},
                     ensure_ascii=False), flush=True)
    if ready:
        ready(server)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        server.server_close()
        if mb:
            mb.shutdown()
            mb.server_close()
