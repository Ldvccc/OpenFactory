"""Interface web minimale de test (bibliothèque standard : http.server).

GET  /                      page de test
GET  /api/health            vivacité
GET  /api/state[?full=1]    état résumé (ou complet)
GET  /api/variables?station=weld
GET  /api/history?variable=weld.tip_temp
POST /api/tick      {"minutes": 1}
POST /api/simulate  {"options": [...]?}
POST /api/propose   {"option": "B"} ou {"actions": [...], "label": "..."}
POST /api/clock     {"mode": "pause"|"resume"}
POST /api/approve   {"action_id": "act-001", "token": "..."}   (humain)
POST /api/reject    {"action_id": "act-001", "token": "...", "reason": "..."}
POST /api/inject    {"scenario": "wear"|"overload", "x": 10, "token": "..."}
POST /api/reset     {"token": "..."}
POST /api/sensor    {"variable": "weld.estop_ok", "value": false, "token": "..."}
"""

from __future__ import annotations

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import export as export_mod
from .engine import Engine
from .errors import TwinError
from .runner import Waker, run_loop
from .store import Store

STATIC = Path(__file__).parent / "static"
MAX_BODY = 64 * 1024


class TwinAPI:
    """Opérations exposées par HTTP, toutes sous verrou et persistées comme la CLI."""

    def __init__(self, store: Store, modbus_port: int | None = None):
        self.store = store
        self.modbus_port = modbus_port

    def _read(self) -> Engine:
        with self.store.locked():
            eng = self.store.load()
            if not self.store.state_path.exists():
                self.store.save(eng)
            return eng

    def _mutate(self, fn):
        with self.store.locked():
            eng = self.store.load()
            result = fn(eng)
            self.store.save(eng)
            return eng, result

    def state(self, full: bool = False, all_variables: bool = False) -> dict:
        eng = self._read()
        return {"state": export_mod.build(eng) if full else export_mod.build_summary(eng, all_variables)}

    def modbus_map(self) -> dict:
        from .modbus import build_map
        return {"port": self.modbus_port, "units": build_map(self._read().cfg)}

    def variables(self, station: str | None) -> dict:
        out = export_mod.build(self._read(), history=False)["variables"]
        return {"variables": [v for v in out if not station or v["station"] == station]}

    def history(self, variable: str) -> dict:
        eng = self._read()
        if variable not in eng.cfg["variable_defs"]:
            raise TwinError(f"Variable inconnue : {variable}.")
        return {"variable": variable, "history": eng.state["history"].get(variable, [])}

    def tick(self, body: dict) -> dict:
        n = body.get("minutes", 1)
        if not isinstance(n, int) or not 0 <= n <= 480:
            raise TwinError("minutes : entier entre 0 et 480.")
        eng, events = self._mutate(lambda e: e.tick(n))
        return {"minute": eng.minute, "events": events}

    def simulate(self, body: dict) -> dict:
        return {"simulation": self._read().simulate(body.get("options"), body.get("horizon"))}

    def propose(self, body: dict) -> dict:
        if body.get("option"):
            option = {"id": str(body["option"])}
        elif isinstance(body.get("actions"), list):
            option = {"id": "custom", "label": str(body.get("label") or "Option personnalisée"),
                      "actions": body["actions"]}
        else:
            raise TwinError("Indiquez 'option' (A, B, C) ou 'actions' (liste).")
        _, rec = self._mutate(lambda e: e.propose(option, body.get("rationale")))
        return {"action": export_mod._action_view(rec)}

    def clock(self, body: dict) -> dict:
        if body.get("mode") not in ("pause", "resume"):
            raise TwinError("mode : pause ou resume.")
        eng, _ = self._mutate(lambda e: e.set_paused(body["mode"] == "pause"))
        return {"paused": eng.state["paused"]}

    def approve(self, body: dict) -> dict:
        _, rec = self._mutate(lambda e: e.approve(str(body.get("action_id")), body.get("token")))
        return {"action": export_mod._action_view(rec)}

    def reject(self, body: dict) -> dict:
        _, rec = self._mutate(lambda e: e.reject(str(body.get("action_id")), body.get("token"), body.get("reason")))
        return {"action": export_mod._action_view(rec)}

    def inject(self, body: dict) -> dict:
        params = {"x": body["x"]} if body.get("x") is not None else {}

        def run(e):
            e.require_human(body.get("token"))
            return e.inject(str(body.get("scenario")), params)
        _, sc = self._mutate(run)
        return {"scenario": sc}

    def reset(self, body: dict) -> dict:
        with self.store.locked():
            eng = Engine()
            eng.require_human(body.get("token"))
            self.store.save(eng)
        return {"minute": 0}

    def sensor(self, body: dict) -> dict:
        _, _ = self._mutate(lambda e: e.force_sensor(str(body.get("variable")), body.get("value"), body.get("token")))
        return {"variable": body.get("variable"), "value": body.get("value")}


def make_handler(api: TwinAPI):
    posts = {"/api/tick": api.tick, "/api/simulate": api.simulate, "/api/propose": api.propose,
             "/api/clock": api.clock, "/api/approve": api.approve, "/api/reject": api.reject,
             "/api/inject": api.inject, "/api/reset": api.reset, "/api/sensor": api.sensor}

    class Handler(BaseHTTPRequestHandler):
        server_version = "TwinWeb/1.0"

        def log_message(self, fmt, *args):  # journal discret
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

        def _send(self, code: int, payload, content_type="application/json; charset=utf-8"):
            data = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def _guard(self, fn):
            try:
                self._send(200, {"ok": True, **fn()})
            except TwinError as e:
                self._send(400, {"ok": False, "error": str(e)})
            except Exception as e:  # erreur inattendue : on la renvoie sans tuer le serveur
                self._send(500, {"ok": False, "error": f"{type(e).__name__} : {e}"})

        def do_GET(self):
            url = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            if url.path in ("/", "/index.html"):
                self._send(200, (STATIC / "index.html").read_bytes(), "text/html; charset=utf-8")
            elif url.path == "/api/health":
                self._send(200, {"ok": True})
            elif url.path == "/api/state":
                self._guard(lambda: api.state(q.get("full") == "1", q.get("vars") == "all"))
            elif url.path == "/api/modbus-map":
                self._guard(api.modbus_map)
            elif url.path == "/api/variables":
                self._guard(lambda: api.variables(q.get("station")))
            elif url.path == "/api/history":
                self._guard(lambda: api.history(q.get("variable", "")))
            else:
                self._send(404, {"ok": False, "error": "Route inconnue."})

        def do_POST(self):
            fn = posts.get(urlparse(self.path).path)
            if fn is None:
                return self._send(404, {"ok": False, "error": "Route inconnue."})
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                return self._send(413, {"ok": False, "error": "Requête trop volumineuse."})
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
                if not isinstance(body, dict):
                    raise ValueError
            except ValueError:
                return self._send(400, {"ok": False, "error": "Corps JSON invalide."})
            self._guard(lambda: fn(body))

    return Handler


def serve(store: Store, host: str = "127.0.0.1", port: int = 8000, live: bool = False, speed: float = 60.0,
          until: int = 480, waker: Waker | None = None, ready=None, modbus_port: int | None = None) -> None:
    server = ThreadingHTTPServer((host, port), make_handler(TwinAPI(store, modbus_port)))
    stop = threading.Event()
    mb = None
    if modbus_port:
        from .modbus import make_server
        mb = make_server(store, host, modbus_port)
        threading.Thread(target=mb.serve_forever, daemon=True).start()
    if live:
        threading.Thread(target=run_loop, args=(store, speed, until, waker), kwargs={"stop": stop},
                         daemon=True).start()
    print(json.dumps({"ok": True, "message": f"Interface de test sur http://{host}:{server.server_port}/",
                      "live": live, "speed": speed, "modbus_port": modbus_port}, ensure_ascii=False), flush=True)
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
