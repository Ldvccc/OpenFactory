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

    def __init__(self, store: Store, modbus_port: int | None = None, auto_pause: bool = True,
                 waker: Waker | None = None, assistant_async: bool = True):
        self.store = store
        self.modbus_port = modbus_port
        self.auto_pause = auto_pause  # pause automatique seulement si un agent est branché
        self.waker = waker  # réveil d'OpenClaw (alarmes, demandes de planification)
        self.assistant_async = assistant_async
        self.threads_path = store.home / "planning_threads.json"
        self._local = threading.local()  # personne qui agit, par requête (en-tête X-Twin-Actor, rôle humain)

    # ------------------------------------------------------------ accès à l'état
    def read(self) -> Engine:
        # Lectures sans verrou (state.json est écrit atomiquement) : elles ne font plus la queue derrière
        # l'horloge. Le verrou ne sert qu'au tout premier démarrage, quand l'état n'existe pas encore.
        eng = self.store.load_unlocked(auto_pause=self.auto_pause)
        if eng is not None:
            return eng
        with self.store.locked():
            eng = self.store.load(auto_pause=self.auto_pause)
            if not self.store.state_path.exists():
                self.store.save(eng)
            return eng

    @property
    def actor(self) -> str | None:
        return getattr(self._local, "actor", None)

    def set_actor(self, actor: str | None) -> None:
        self._local.actor = actor

    def mutate(self, fn):
        with self.store.locked():
            eng = self.store.load(auto_pause=self.auto_pause)
            eng.actor = self.actor
            result = fn(eng)
            self.store.save(eng)
            return eng, result

    # Conversations de planification : fichier à part (l'horloge réécrit l'état à chaque minute).
    def _threads_load(self) -> dict:
        from .assistant import empty_doc
        try:
            with open(self.threads_path, encoding="utf-8") as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return empty_doc()

    def threads_read(self) -> dict:
        with self.store.locked():
            return self._threads_load()

    def threads_mutate(self, fn):
        from .store import atomic_write
        with self.store.locked():
            doc = self._threads_load()
            result = fn(doc)
            atomic_write(self.threads_path, json.dumps(doc, ensure_ascii=False))
            return result

    # ------------------------------------------------------------ lecture
    def health(self, ctx) -> dict:
        return {"status": "up"}

    def state(self, ctx) -> dict:
        view = ctx["query"].get("view", "summary")
        if view not in ("summary", "all", "full"):
            raise TwinError("view: summary, all or full.")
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
                "method": f"Slope of the last {p['window_min']} minutes projected to the threshold; breakdown forecast from "
                          "the current wear rate. Computed by the engine, not estimated by the agent."}

    def events(self, ctx) -> dict:
        """Journal complet de la répétition en cours (JSON Lines persistant), depuis un numéro de séquence."""
        from .store import run_folder
        q = ctx["query"]
        since = int(q.get("since", 0))
        limit = max(1, min(500, int(q.get("limit", 100))))
        eng = self.read()
        run_id = (eng.state.get("export") or {}).get("run_id")
        folder = run_folder(self.store, run_id) if run_id else None
        recent = eng.state["events"]
        journal = folder / "journal.jsonl" if folder else None
        # Cas courant (le front demande les nouveautés chaque seconde) : tout est encore dans l'état en
        # mémoire, pas besoin de relire le journal complet de la répétition.
        if (recent and since >= recent[0]["seq"] - 1) or not (journal and journal.exists()):
            events = [e for e in recent if e["seq"] > since][: limit + 1]
        else:
            events = []
            with open(journal, encoding="utf-8") as f:
                for line in f:
                    try:
                        ev = json.loads(line)
                    except ValueError:  # dernière ligne en cours d'écriture par l'horloge
                        break
                    if ev["seq"] > since:
                        events.append(ev)
                        if len(events) > limit:
                            break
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
            raise HttpError(400, "Invalid run id.")
        folder = run_folder(self.store, run_id) if run_id else None
        path = folder / name if folder else None
        if not path or not path.exists():
            raise HttpError(404, "No file for this run (the plant has not run yet).")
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
                "note": "Simulated on a copy: real state unchanged."}

    # ------------------------------------------------------------ planification
    def planning_catalog(self, ctx) -> dict:
        from . import planning as planning_mod
        return {"catalog": planning_mod.catalog(self.read().cfg)}

    def planning_studies(self, ctx) -> dict:
        return {"studies": (self.read().state.get("planning") or {}).get("studies", [])}

    def planning_evaluate(self, ctx) -> dict:
        """Chiffre un réglage pour un ordre de production (usine neuve simulée, état réel inchangé).

        Avec thread_id, la simulation s'affiche comme une étape dans la conversation de planification.
        """
        from . import planning as planning_mod
        b = ctx["body"]
        tid = self._agent_thread(b)
        eng = self.read()
        res = planning_mod.evaluate(eng, b.get("order") or {}, b.get("params"), b.get("label"))
        res["id"] = str(b.get("id") or "custom")
        _, study = self.mutate(lambda e: planning_mod.record(e, "evaluate", res["order"], [res], ctx["role"], res["id"]))
        if tid:
            self._agent_step(tid, ctx, lambda a, names: a.step_from_result(res, names), res["order"])
        return {"study_id": study["id"], "result": res, "note": "Simulated on a fresh plant: real state unchanged."}

    def planning_optimize(self, ctx) -> dict:
        """Optimiseur de base (socle) : balaye des réglages bornés et les classe."""
        from . import planning as planning_mod
        b = ctx["body"]
        tid = self._agent_thread(b)
        out = planning_mod.optimize(self.read(), b.get("order") or {})
        _, study = self.mutate(lambda e: planning_mod.record(e, "optimize", out["order"], out["candidates"],
                                                             ctx["role"], out["best_id"]))
        if tid:
            def step(a, names):
                best = out["candidates"][0]
                return {"kind": "search", "title": "Engine baseline optimizer",
                        "text": f"{out['evaluated']} settings simulated. Best: {best['label']}. {a.describe(best, names)}",
                        "result": {"evaluated": out["evaluated"], "top": [a.compact(c) for c in out["candidates"][:3]]}}
            self._agent_step(tid, ctx, step, out["order"])
        return {"study_id": study["id"], **out}

    # ------------------------------------------------------------ assistant de planification
    def _assistant_mode(self, cfg: dict) -> str:
        from . import assistant
        return assistant.resolve_mode(cfg, bool(self.waker and self.waker.enabled))

    def _assistant_info(self, cfg: dict) -> dict:
        from . import assistant
        mode = self._assistant_mode(cfg)
        return {"mode": mode, "mode_label": assistant.MODE_LABELS[mode],
                "agent_timeout_s": assistant.settings(cfg)["agent_timeout_s"]}

    def planning_threads(self, ctx) -> dict:
        from . import assistant
        doc = self.threads_read()
        return {**self._assistant_info(self.read().cfg),
                "threads": [assistant.thread_summary(t) for t in reversed(doc["threads"])]}

    def planning_thread(self, ctx) -> dict:
        from . import assistant
        thread = assistant.get_thread(self.threads_read(), ctx["params"]["thread_id"])
        return {**self._assistant_info(self.read().cfg), "thread": thread}

    def planning_post(self, ctx) -> dict:
        """Demande de l'humain : nouvelle conversation ou suite. L'agent (ou la démonstration) répond."""
        from . import assistant
        cfg = self.read().cfg
        mode = self._assistant_mode(cfg)
        b = ctx["body"]
        thread = self.threads_mutate(lambda d: assistant.post_user_message(
            d, cfg, b.get("text"), "human", mode, b.get("thread_id"), self.actor))
        if mode == "builtin":
            self._start_builtin(thread["id"])
        elif self.waker and self.waker.enabled:
            self.waker.send(assistant.wake_text(thread))
        return {**self._assistant_info(cfg), "thread": self.threads_read_one(thread["id"])}

    def planning_fallback(self, ctx) -> dict:
        """Agent absent : l'assistant de démonstration répond à une demande restée en attente."""
        from . import assistant
        tid = ctx["params"]["thread_id"]

        def claim(d):
            t = assistant.get_thread(d, tid)
            if t["status"] != "waiting":
                raise TwinError("This request is no longer waiting: the agent is working on it or has answered.")
            t["handler"] = "builtin"
            return t
        self.threads_mutate(claim)
        self._start_builtin(tid)
        return {"thread": self.threads_read_one(tid)}

    def threads_read_one(self, tid: str) -> dict:
        from . import assistant
        return assistant.get_thread(self.threads_read(), tid)

    def _start_builtin(self, tid: str) -> None:
        if self.assistant_async:
            threading.Thread(target=self._run_builtin, args=(tid,), daemon=True).start()
        else:
            self._run_builtin(tid)

    def _run_builtin(self, tid: str) -> None:
        """Assistant de démonstration : chaque étape est écrite dès qu'elle est prête (l'écran la voit venir)."""
        from . import assistant
        from . import planning as planning_mod
        eng = self.read()
        cfg = eng.cfg
        try:
            thread = self.threads_mutate(lambda d: (assistant.open_reply(d, cfg, tid, "builtin"),
                                                    assistant.get_thread(d, tid))[1])
            for kind, payload in assistant.builtin_answer(eng, thread):
                if kind == "step":
                    self.threads_mutate(lambda d, p=payload: assistant.add_step(d, cfg, tid, p, "builtin"))
                    continue
                study_id = None
                if payload.get("study"):
                    st = payload["study"]
                    _, rec = self.mutate(lambda e: planning_mod.record(e, st["kind"], payload["order"], st["results"],
                                                                       "assistant", st["best_id"]))
                    study_id = rec["id"]
                self.threads_mutate(lambda d: assistant.finish_reply(
                    d, cfg, tid, "builtin", payload["text"], payload.get("proposal"), payload.get("alternatives"),
                    payload.get("order"), study_id))
        except Exception as e:  # une erreur de l'assistant ne doit jamais laisser le fil bloqué
            msg = f"The demo assistant hit an error: {e}"
            try:
                self.threads_mutate(lambda d: assistant.finish_reply(d, cfg, tid, "builtin", msg))
            except TwinError:
                pass

    def _agent_thread(self, body: dict) -> str | None:
        tid = body.get("thread_id")
        if tid:
            from . import assistant
            assistant.get_thread(self.threads_read(), str(tid))  # erreur claire si le fil n'existe pas
            return str(tid)
        return None

    def _agent_step(self, tid: str, ctx: dict, build, order: dict | None = None) -> dict:
        from . import assistant
        eng = self.read()
        names = {s["id"]: s["name"] for s in eng.cfg["line"]["stations"]}
        author = "agent" if ctx["role"] == "agent" else "human"

        def write(d):
            step = assistant.add_step(d, eng.cfg, tid, build(assistant, names), author)
            if order:
                assistant.get_thread(d, tid)["order"] = order
            return step
        return self.threads_mutate(write)

    def planning_requests(self, ctx) -> dict:
        """Pour l'agent : demandes à traiter (en attente ou en cours), avec leurs messages."""
        from . import assistant
        doc = self.threads_read()
        scope = ctx["query"].get("status") or ctx["body"].get("status") or "pending"
        threads = [t for t in doc["threads"] if scope == "all" or t["status"] in ("waiting", "working")]
        return {**self._assistant_info(self.read().cfg),
                "requests": [{**assistant.thread_summary(t), "messages": t["messages"][-12:]} for t in threads]}

    def planning_step(self, ctx) -> dict:
        """Note de raisonnement de l'agent, visible en direct dans la conversation."""
        b = ctx["body"]
        tid = ctx["params"].get("thread_id") or b.get("thread_id")
        if not tid:
            raise TwinError("thread_id requis.")
        self._agent_thread({"thread_id": tid})
        if not (b.get("text") or b.get("title")):
            raise TwinError("Empty step: provide title and/or text.")
        step = self._agent_step(str(tid), ctx, lambda a, names: {"kind": "note", "title": b.get("title") or "Thinking",
                                                                  "text": b.get("text") or ""})
        return {"step": step}

    def planning_reply(self, ctx) -> dict:
        """Réponse de l'agent. Le réglage proposé est chiffré ici par le moteur (l'agent ne donne que les paramètres)."""
        from . import assistant
        from . import planning as planning_mod
        b = ctx["body"]
        tid = str(ctx["params"].get("thread_id") or b.get("thread_id") or "")
        if not tid:
            raise TwinError("thread_id requis.")
        thread = assistant.get_thread(self.threads_read(), tid)
        text = (b.get("text") or "").strip()
        if not text:
            raise TwinError("Empty reply.")
        eng = self.read()
        order = b.get("order") or thread.get("order")
        proposal, alternatives, study_id = None, None, None
        if b.get("proposal"):
            if not order:
                raise TwinError("Unknown order: pass order (or simulate first with thread_id).")
            prop = b["proposal"]
            proposal = planning_mod.evaluate(eng, order, prop.get("params"), prop.get("label") or "Settings proposed by the agent")
            proposal["id"] = "agent"
            alts = []
            for i, alt in enumerate((b.get("alternatives") or [])[:4]):
                r = planning_mod.evaluate(eng, order, alt.get("params"), alt.get("label") or f"Variant {i + 1}")
                r["id"] = f"alt{i + 1}"
                alts.append(r)
            alternatives = [assistant.compact(r) for r in alts]
            _, rec = self.mutate(lambda e: planning_mod.record(e, "evaluate", proposal["order"], [proposal] + alts,
                                                               "agent", "agent"))
            study_id = rec["id"]
            order = proposal["order"]
        author = "agent" if ctx["role"] == "agent" else "human"
        msg = self.threads_mutate(lambda d: assistant.finish_reply(
            d, eng.cfg, tid, author, text, proposal, alternatives, order, study_id, b.get("done", True) is not False))
        return {"message": msg, "note": "Proposed settings priced by the engine." if proposal else None}

    def propose(self, ctx) -> dict:
        b = ctx["body"]
        if b.get("option"):
            option = {"id": str(b["option"])}
        elif isinstance(b.get("actions"), list):
            option = {"id": str(b.get("id") or "custom"), "label": str(b.get("label") or "Custom option"),
                      "actions": b["actions"]}
        else:
            raise TwinError("Provide 'option' (A, B, C) or 'actions' (list).")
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
            raise TwinError("Provide mode (pause or resume) and/or speed.")
        if speed is not None and ctx["role"] != "human":
            raise HttpError(403, "Human only (on-call): only the on-call operator sets the speed.")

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

    # ------------------------------------------------------------ historique simulé (archive.db)
    @property
    def archive_path(self) -> Path:
        from . import archive as archive_mod
        return Path(os.environ.get("TWIN_ARCHIVE") or archive_mod.default_path(self.store.home))

    def archive_status(self, ctx) -> dict:
        p = self.archive_path
        building = p.with_name(p.name + ".building").exists() or getattr(self, "archive_building", False)
        return {"status": "ready" if p.exists() else ("building" if building else "missing"),
                "note": "Simulated history (digital twin), not measured data. Build: python -m twin archive-build."}

    def archive_summary(self, ctx) -> dict:
        from . import archive as archive_mod
        return {"archive": archive_mod.summary(self.archive_path)}

    def archive_machines(self, ctx) -> dict:
        from . import archive as archive_mod
        return {"machines": archive_mod.machines(self.archive_path)}

    def archive_incidents(self, ctx) -> dict:
        from . import archive as archive_mod
        q = {**ctx["query"], **{k: v for k, v in ctx["body"].items() if v is not None}}
        return {"incidents": archive_mod.incidents(self.archive_path, q.get("station"), q.get("machine"), q.get("kind"),
                                                   q.get("since"), q.get("until"), q.get("q"), int(q.get("limit", 50)))}

    def archive_incident(self, ctx) -> dict:
        from . import archive as archive_mod
        iid = ctx["params"].get("incident_id") or ctx["body"].get("id")
        if not iid:
            raise TwinError("id required.")
        return {"incident": archive_mod.incident(self.archive_path, str(iid))}

    def archive_similar(self, ctx) -> dict:
        from . import archive as archive_mod
        q = {**ctx["query"], **{k: v for k, v in ctx["body"].items() if v is not None}}
        if not q.get("station"):
            raise TwinError("station required.")
        return {"similar": archive_mod.similar(self.archive_path, q["station"], q.get("machine"), q.get("kind"))}

    def archive_maintenance(self, ctx) -> dict:
        from . import archive as archive_mod
        return {"maintenance": archive_mod.maintenance(self.archive_path, ctx["query"].get("station"))}

    # ------------------------------------------------------------ audit
    def audit(self, ctx) -> dict:
        """Journal d'audit : événements signés par une personne connectée (?actor= pour filtrer)."""
        who = (ctx["query"].get("actor") or "").strip().lower()
        events = [e for e in self.read().state["events"] if e.get("actor")]
        if who:
            events = [e for e in events if who in e["actor"].lower()]
        return {"events": events[-200:]}

    # ------------------------------------------------------------ alarmes (ISA-18.2)
    def alarms(self, ctx) -> dict:
        """Liste des alarmes avec leur état ; ?scope=active (actives et non acquittées, défaut) ou all."""
        from .alarms import state_of
        eng = self.read()
        scope = ctx["query"].get("scope", "active")
        out = [{**a, "state": state_of(a)} for a in eng.state["alarms"]]
        if scope != "all":
            out = [a for a in out if a["state"] != "cleared"]
        out.sort(key=lambda a: (a["state"] == "cleared", -a["raised_at_min"]))
        return {"alarms": out, "counts": export_mod.alarm_counts(eng.state["alarms"]), "minute": eng.minute}

    def ack_alarm(self, ctx) -> dict:
        from . import alarms as alarms_mod
        _, alarm = self.mutate(lambda e: alarms_mod.acknowledge(e, ctx["params"]["alarm_id"], self.actor or "human",
                                                                ctx["body"].get("note")))
        return {"alarm": {**alarm, "state": alarms_mod.state_of(alarm)}}

    def ack_all_alarms(self, ctx) -> dict:
        from . import alarms as alarms_mod
        _, acked = self.mutate(lambda e: alarms_mod.acknowledge_all(e, self.actor or "human"))
        return {"acknowledged": [a["id"] for a in acked]}

    def tick(self, ctx) -> dict:
        n = ctx["body"].get("minutes", 1)
        if not isinstance(n, int) or not 0 <= n <= 480:
            raise TwinError("minutes: integer between 0 and 480.")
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
            eng.log("demo", f"Demo started: {b.get('scenario') or 'no fault'}, speed x{eng.state['speed']:g}.")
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
    th = r"(?P<thread_id>[A-Za-z0-9_-]+)"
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
        ("GET", "/planning/threads", "read", api.planning_threads),
        ("POST", "/planning/threads", "human", api.planning_post),
        ("GET", f"/planning/threads/{th}", "read", api.planning_thread),
        ("POST", f"/planning/threads/{th}/fallback", "human", api.planning_fallback),
        ("GET", "/planning/requests", "agent", api.planning_requests),
        ("POST", f"/planning/threads/{th}/steps", "agent", api.planning_step),
        ("POST", f"/planning/threads/{th}/reply", "agent", api.planning_reply),
        ("POST", "/actions", "agent", api.propose),
        ("GET", "/alarms", "read", api.alarms),
        ("GET", "/audit", "read", api.audit),
        ("GET", "/archive/status", "read", api.archive_status),
        ("GET", "/archive/summary", "read", api.archive_summary),
        ("GET", "/archive/machines", "read", api.archive_machines),
        ("GET", "/archive/incidents", "read", api.archive_incidents),
        ("GET", r"/archive/incidents/(?P<incident_id>INC-[0-9-]+)", "read", api.archive_incident),
        ("GET", "/archive/similar", "read", api.archive_similar),
        ("GET", "/archive/maintenance", "read", api.archive_maintenance),
        ("POST", "/alarms/ack-all", "human", api.ack_all_alarms),
        ("POST", r"/alarms/(?P<alarm_id>al-[0-9]+)/ack", "human", api.ack_alarm),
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
                raise HttpError(401, "Invalid token or key.")
            if need is None or (need == "read" and public_read):
                return role, token
            if role is None:
                raise HttpError(401, "Authentication required (Authorization: Bearer <key>).")
            if need == "human" and role != "human":
                raise HttpError(403, "Human only (on-call): the agent cannot perform this action.")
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
                    # Nom de la personne connectée (relais de la web app) : accepté seulement avec le jeton humain.
                    actor = (self.headers.get("X-Twin-Actor") or "").strip()[:80] if role == "human" else ""
                    api.set_actor(re.sub(r"[^\w .@'-]", "", actor) or None)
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
                    status = 403 if str(e).startswith("Refused") else 400
                    return self._error(status, str(e))
                except Exception as e:  # erreur inattendue : renvoyée sans tuer le serveur
                    return self._error(500, f"{type(e).__name__} : {e}")
            self._error(405 if allowed else 404, "Method not allowed." if allowed else "Unknown route.")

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
                return self._error(403, "Origin refused.")  # protection contre le DNS rebinding
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                self.close_connection = True
                return self._error(413, "Request too large.")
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
                raise HttpError(413, "Request too large.")
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                raise HttpError(400, "Corps JSON invalide.") from None
            if not isinstance(body, dict):
                raise HttpError(400, "The body must be a JSON object.")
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


def _maybe_build_archive(api: "TwinAPI") -> None:
    """Pas encore d'historique : on le génère en arrière-plan (quelques minutes), le service reste disponible."""
    if os.environ.get("TWIN_ARCHIVE_AUTO", "0") != "1" or api.archive_path.exists():
        return

    def run():
        from . import archive as archive_mod
        from .config import load_config
        api.archive_building = True
        try:
            meta = archive_mod.build(api.archive_path, load_config(), seed=int(os.environ.get("TWIN_ARCHIVE_SEED", "42")))
            print(json.dumps({"type": "archive_built", **meta}, ensure_ascii=False), flush=True)
        except Exception as e:  # l'historique est un plus : son échec n'arrête jamais le jumeau
            print(json.dumps({"type": "archive_error", "error": str(e)}, ensure_ascii=False), file=sys.stderr, flush=True)
        finally:
            api.archive_building = False

    threading.Thread(target=run, daemon=True).start()


def serve(store: Store, host: str = "127.0.0.1", port: int = 8000, live: bool = False, speed: float = 60.0,
          until: int = 480, waker: Waker | None = None, ready=None, modbus_port: int | None = None) -> None:
    from .runner import auto_pause_enabled
    auto_pause = auto_pause_enabled(waker)
    api = TwinAPI(store, modbus_port, auto_pause, waker=waker)
    _maybe_build_archive(api)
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
