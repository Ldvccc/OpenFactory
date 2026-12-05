# /// script
# requires-python = ">=3.11"
# dependencies = ["fastapi>=0.110,<0.120", "uvicorn>=0.29", "httpx>=0.27"]
# ///
"""Agents ops service: badges, tasks, market prices, agent memory, run scores.

The twin (Ludo) owns the simulation. This service owns the workflow state of the agents
(contract: docs/api-agents.md). It persists to SQLite so memory and scores survive restarts
and demo resets: that is what lets the agents improve from one incident to the next.

Run from the repo root:
    uv run --env-file agents/ops/.env agents/ops/server.py
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sqlite3
import sys
import uuid
from contextlib import asynccontextmanager, closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

import httpx
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).parent))
from rubric import score_incident

HERE = Path(__file__).parent
PORT = int(os.getenv("OPS_PORT", "8001"))
DB_PATH = Path(os.getenv("OPS_DB", HERE / ".data" / "ops.sqlite3"))
TWIN_URL = os.getenv("TWIN_URL", "http://127.0.0.1:8080").rstrip("/")
TWIN_API = f"{TWIN_URL}/api/v1"
# Agent key of the twin (optional): only used to mirror task events into the twin's agent trace.
TWIN_AGENT_KEY = os.getenv("TWIN_AGENT_KEY", "")
# Browsers may call this service only from these origins (agents and the mobile app call it server-side,
# without an Origin header). Any localhost port is allowed; add others comma-separated.
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("OPS_ALLOWED_ORIGINS", "").split(",") if o.strip()]
LOCAL_ORIGIN = r"https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?"
HOOK_URL = os.getenv("OPENCLAW_HOOK_URL", "")
HOOK_TOKEN = os.getenv("OPENCLAW_HOOK_TOKEN", "")
HOOK_AGENT = os.getenv("OPENCLAW_AGENT_ID", "of-chief")
# Temporary shim: wake the chief when a human approves in the twin (the twin should do it natively).
BRIDGE_APPROVALS = os.getenv("BRIDGE_APPROVALS", "1") == "1"
# Mirror task events into the twin journal so they show on the twin screen.
MIRROR_TO_TWIN = os.getenv("MIRROR_TO_TWIN", "1") == "1"

BADGES: list[dict] = json.loads((HERE / "badges.json").read_text())
MEMORY_KINDS = Literal["incident_summary", "lesson", "market_note", "proposal"]

SCHEMA = """
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, incident_id TEXT, badge TEXT, priority INTEGER,
  instruction TEXT, decision_id TEXT, status TEXT, ack_by TEXT, done_by TEXT, note TEXT,
  details TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS market_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, material TEXT, value REAL, unit TEXT, currency TEXT,
  trend TEXT, source_url TEXT, published TEXT, note TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS memory (
  id INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT, kind TEXT, incident_id TEXT, text TEXT,
  created_at TEXT);
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT, incident_id TEXT, score INTEGER, data TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, data TEXT, created_at TEXT);
"""


# ------------------------------------------------------------------ storage
def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(db()) as conn, conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.executescript(SCHEMA)
        # Idempotent migration: add tasks.details to databases created before it existed.
        cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks)")}
        if "details" not in cols:
            conn.execute("ALTER TABLE tasks ADD COLUMN details TEXT")


def rows(sql: str, params: tuple = ()) -> list[dict]:
    with closing(db()) as conn:
        return [dict(r) for r in conn.execute(sql, params)]


def write(sql: str, params: tuple = ()) -> int:
    with closing(db()) as conn, conn:
        return conn.execute(sql, params).lastrowid


def log_event(type_: str, **data: Any) -> None:
    write(
        "INSERT INTO events (type, data, created_at) VALUES (?, ?, ?)",
        (type_, json.dumps(data, ensure_ascii=False), now()),
    )


def task_out(r: dict) -> dict:
    out = {**r, "id": f"task-{r['id']}"}
    # details is stored as a JSON string: return it parsed (None if absent/invalid).
    raw = out.get("details")
    if raw:
        try:
            out["details"] = json.loads(raw)
        except (TypeError, ValueError):
            out["details"] = None
    return out


def get_task(task_id: str) -> dict:
    try:
        num = int(task_id.removeprefix("task-"))
    except ValueError:
        raise HTTPException(404, f"tâche inconnue : {task_id}") from None
    found = rows("SELECT * FROM tasks WHERE id = ?", (num,))
    if not found:
        raise HTTPException(404, f"tâche inconnue : {task_id}")
    return found[0]


def merge_details(task: dict, extra: dict | None) -> str | None:
    """Merge `extra` into the task's stored details JSON. Returns the JSON string (or unchanged)."""
    if not extra:
        return task.get("details")
    current: dict = {}
    raw = task.get("details")
    if raw:
        try:
            current = json.loads(raw) or {}
        except (TypeError, ValueError):
            current = {}
    current.update(extra)
    return json.dumps(current, ensure_ascii=False)


# ------------------------------------------------------------------ models
class TaskIn(BaseModel):
    incident_id: str
    badge: str
    priority: int = Field(2, ge=1, le=3)
    instruction: str = Field(max_length=140)
    decision_id: str | None = None
    # Rich context shown on the badge / technician webapp: criticite, cause_probable,
    # score, echeance, variables, etc. (the chief fills it from of-maintenance's queue).
    # The spoken line stays in `instruction`.
    details: dict | None = None


class TaskUpdate(BaseModel):
    by: str | None = None
    note: str | None = Field(None, max_length=300)
    # Optional extra fields merged into the task's `details` (e.g. the technician's
    # `reason` when they pick a task, or `cause_confirmee`/`cause_validee` on done).
    details: dict | None = None


class PriceIn(BaseModel):
    material: str
    value: float | None = None
    unit: str | None = None
    currency: str | None = None
    trend: Literal["up", "down", "stable", "unknown"] = "unknown"
    source_url: str
    published: str | None = None
    note: str = Field(max_length=300)


class MemoryIn(BaseModel):
    agent: str
    kind: MEMORY_KINDS
    incident_id: str | None = None
    text: str = Field(max_length=600)


# ------------------------------------------------------- outbound helpers
async def wake_chief(message: str, key: str) -> None:
    """Webhook to OpenClaw. Never raises: the service must keep running."""
    if not HOOK_URL or not HOOK_TOKEN:
        log_event(
            "webhook_skipped", reason="OPENCLAW_HOOK_URL or OPENCLAW_HOOK_TOKEN empty"
        )
        return
    payload = {
        "message": message,
        "name": "factory-ops",
        "agentId": HOOK_AGENT,
        "deliver": False,
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                HOOK_URL,
                json=payload,
                headers={
                    "Authorization": f"Bearer {HOOK_TOKEN}",
                    "Idempotency-Key": key,
                },
            )
        log_event("webhook_sent", key=key, status=r.status_code)
    except Exception as e:  # noqa: BLE001
        log_event("webhook_error", key=key, error=str(e))


async def mirror(agent: str, text: str) -> None:
    """Copy a line into the twin's agent trace (best effort, needs the agent key)."""
    if not MIRROR_TO_TWIN or not TWIN_AGENT_KEY:
        return
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            await client.post(
                f"{TWIN_API}/agent/trace",
                json={"step": "notify", "text": f"[{agent}] {text}"[:1000]},
                headers={"Authorization": f"Bearer {TWIN_AGENT_KEY}"},
            )
    except Exception:  # noqa: BLE001, S110 - journal mirroring is best effort
        pass


async def twin_events(client: httpx.AsyncClient, since: int) -> dict:
    """GET /api/v1/events from `since`, following pages. Raises if the twin answers with an error."""
    out: list[dict] = []
    while True:
        r = await client.get(f"{TWIN_API}/events", params={"since": since, "limit": 500})
        r.raise_for_status()
        page = r.json()
        out += page["events"]
        if not page.get("truncated") or not page["events"]:
            return {**page, "events": out}
        since = page["events"][-1]["seq"]


async def approval_bridge() -> None:
    """Poll the twin journal; forward each new human approval (action_approved) to the chief agent."""
    last_seq, run_id, first_poll = 0, None, True
    async with httpx.AsyncClient(timeout=5) as client:
        while True:
            await asyncio.sleep(1)
            try:
                page = await twin_events(client, last_seq)
            except Exception:  # noqa: BLE001, S112 - twin not started yet
                continue
            if page.get("run_id") != run_id or page["last_seq"] < last_seq:
                # New run (twin reset): sequence numbers restart, act-001 comes back.
                if run_id is not None:
                    last_seq = 0
                    page = await twin_events(client, 0)
                run_id = page.get("run_id")
            if first_poll:  # skip history that existed before this service started
                first_poll = False
                last_seq = page["last_seq"]
                continue
            for ev in page["events"]:
                last_seq = max(last_seq, ev["seq"])
                if ev["type"] == "action_approved":
                    act = ev.get("action_id", "?")
                    await wake_chief(
                        f"DECISION APPROUVEE. Action {act} approuvée par {ev.get('actor') or 'l’astreinte'}. "
                        f"Relis get_state, puis envoie la consigne d'exécution au badge du bon métier.",
                        key=f"approved-{run_id}-{act}",
                    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    task = asyncio.create_task(approval_bridge()) if BRIDGE_APPROVALS else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="OpenFactory agents ops service", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=LOCAL_ORIGIN,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def same_site_writes(request: Request, call_next):
    """CORS does not stop a 'simple' cross-site POST (e.g. /reset?all=true from any web page the operator
    opens). Writes are accepted without an Origin (agents, curl, the mobile app server) or from an allowed one."""
    origin = request.headers.get("origin")
    if request.method == "POST" and origin and not (
        origin in ALLOWED_ORIGINS or re.fullmatch(LOCAL_ORIGIN, origin)
    ):
        return JSONResponse({"detail": "Origin not allowed."}, status_code=403)
    return await call_next(request)


# ------------------------------------------------------------------ routes
@app.get("/badges")
def get_badges():
    return BADGES


@app.post("/tasks")
async def create_task(body: TaskIn):
    if body.badge not in {b["id"] for b in BADGES}:
        raise HTTPException(400, f"badge inconnu : {body.badge}. Lis GET /badges.")
    num = write(
        "INSERT INTO tasks (incident_id, badge, priority, instruction, decision_id, status, "
        "details, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'sent', ?, ?, ?)",
        (
            body.incident_id,
            body.badge,
            body.priority,
            body.instruction,
            body.decision_id,
            json.dumps(body.details, ensure_ascii=False) if body.details else None,
            now(),
            now(),
        ),
    )
    log_event("task_sent", task=f"task-{num}", badge=body.badge, priority=body.priority)
    await mirror("badge", f"{body.badge} (P{body.priority}) : {body.instruction}")
    return task_out(get_task(f"task-{num}"))


@app.get("/tasks")
def list_tasks(status: str | None = None, badge: str | None = None):
    clauses, params = [], []
    if status:
        clauses.append("status = ?")
        params.append(status)
    # lets the chief check for an existing open task before creating a duplicate
    if badge:
        clauses.append("badge = ?")
        params.append(badge)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    return [
        task_out(r)
        for r in rows(f"SELECT * FROM tasks{where} ORDER BY id", tuple(params))
    ]


@app.post("/tasks/{task_id}/ack")
async def ack_task(task_id: str, body: TaskUpdate | None = None):
    task = get_task(task_id)
    extra = body.details if body else None
    if task["status"] == "sent" or extra:
        write(
            "UPDATE tasks SET status=CASE WHEN status='sent' THEN 'ack' ELSE status END, "
            "ack_by=?, details=?, updated_at=? WHERE id=?",
            (
                (body.by if body else None) or task["badge"],
                merge_details(task, extra),
                now(),
                task["id"],
            ),
        )
        log_event("task_ack", task=task_id)
        # A reasoned ack = the technician picked this task: wake the chief to re-rank the queue.
        if extra and extra.get("reason"):
            await wake_chief(
                f"CHOIX TECHNICIEN. Tâche {task_id} (incident {task['incident_id']}) prise en priorité. "
                f"Raison : {extra['reason']}. Réévalue l'ordre des consignes.",
                key=f"choix-{task_id}-{uuid.uuid4().hex[:8]}",
            )
    return task_out(get_task(task_id))


@app.post("/tasks/{task_id}/done")
async def done_task(task_id: str, body: TaskUpdate | None = None):
    task = get_task(task_id)
    if task["status"] == "done":
        # idempotent: a double button press must not wake the agent twice
        return task_out(task)
    by = (body.by if body else None) or task["badge"]
    note = (body.note if body else None) or ""
    merged = merge_details(task, body.details if body else None)
    write(
        "UPDATE tasks SET status='done', done_by=?, note=?, details=?, updated_at=? WHERE id=?",
        (by, note, merged, now(), task["id"]),
    )
    # The journal (/supervision) shows which machine and the technician's confirmed cause.
    d = json.loads(merged) if merged else {}
    log_event(
        "task_done",
        task=task_id,
        by=by,
        machine=d.get("machine") or d.get("poste"),
        cause_confirmee=d.get("cause_confirmee"),
    )
    await mirror("badge", f"{task['badge']} : tâche {task_id} terminée. {note}".strip())
    await wake_chief(
        f"TACHE TERMINEE. Tâche {task_id} (incident {task['incident_id']}) terminée par {by}. "
        f"Note : {note or 'aucune'}. Mets à jour la mémoire, lance la revue, puis traite la panne suivante.",
        key=f"done-{task_id}",
    )
    return task_out(get_task(task_id))


@app.post("/tasks/{task_id}/progress")
async def progress_task(task_id: str, body: TaskUpdate | None = None):
    """Technician started the job (EN COURS). Only from a pending status."""
    task = get_task(task_id)
    if task["status"] in ("sent", "ack"):
        by = (body.by if body else None) or task["badge"]
        write(
            "UPDATE tasks SET status='en_cours', ack_by=?, updated_at=? WHERE id=?",
            (by, now(), task["id"]),
        )
        log_event("task_progress", task=task_id, by=by)
        await mirror("badge", f"{task['badge']} : tâche {task_id} en cours.")
    return task_out(get_task(task_id))


@app.post("/tasks/{task_id}/refuse")
async def refuse_task(task_id: str, body: TaskUpdate | None = None):
    """Technician could not do it (PAS FAIT). Wakes the chief so it escalates."""
    task = get_task(task_id)
    if task["status"] == "refused":
        # idempotent: a double press must not wake the agent twice
        return task_out(task)
    by = (body.by if body else None) or task["badge"]
    note = (body.note if body else None) or ""
    write(
        "UPDATE tasks SET status='refused', done_by=?, note=?, details=?, updated_at=? WHERE id=?",
        (
            by,
            note,
            merge_details(task, body.details if body else None),
            now(),
            task["id"],
        ),
    )
    log_event("task_refused", task=task_id, by=by)
    await mirror("badge", f"{task['badge']} : tâche {task_id} PAS FAIT. {note}".strip())
    await wake_chief(
        f"TACHE PAS FAITE. Tâche {task_id} (incident {task['incident_id']}) non réalisée par {by}. "
        f"Note : {note or 'aucune'}. Escalade : propose une autre option (technicien, pièce, cadence).",
        key=f"refused-{task_id}",
    )
    return task_out(get_task(task_id))


@app.post("/market/prices")
def add_price(body: PriceIn):
    num = write(
        "INSERT INTO market_prices (material, value, unit, currency, trend, source_url, published, "
        "note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            body.material,
            body.value,
            body.unit,
            body.currency,
            body.trend,
            body.source_url,
            body.published,
            body.note,
            now(),
        ),
    )
    log_event(
        "market_price", material=body.material, value=body.value, trend=body.trend
    )
    return rows("SELECT * FROM market_prices WHERE id = ?", (num,))[0]


@app.get("/market/prices")
def latest_prices():
    return rows(
        "SELECT * FROM market_prices WHERE id IN (SELECT MAX(id) FROM market_prices GROUP BY material) "
        "ORDER BY material"
    )


@app.post("/memory")
def write_memory(body: MemoryIn):
    num = write(
        "INSERT INTO memory (agent, kind, incident_id, text, created_at) VALUES (?, ?, ?, ?, ?)",
        (body.agent, body.kind, body.incident_id, body.text, now()),
    )
    log_event("memory_written", kind=body.kind, agent=body.agent)
    return rows("SELECT * FROM memory WHERE id = ?", (num,))[0]


@app.get("/memory")
def read_memory(limit: int = 10, kind: str | None = None):
    limit = max(1, min(limit, 100))
    if kind:
        found = rows(
            "SELECT * FROM memory WHERE kind = ? ORDER BY id DESC LIMIT ?",
            (kind, limit),
        )
    else:
        found = rows("SELECT * FROM memory ORDER BY id DESC LIMIT ?", (limit,))
    return list(reversed(found))


def rubric_events(events: list[dict], state: dict) -> list[dict]:
    """Translate the twin's journal into the events the rubric scores.

    incident          = a fault or a scenario injected in the twin (id: fault_id or scenario id)
    agent_log         = an agent trace or diagnosis line
    decision_proposed = an action the chief proposed (option chosen + rationale)
    simulation        = the options the twin compared when that action was proposed
    """
    actions = {a["id"]: a for a in state.get("actions", [])}
    compared = (state.get("agent") or {}).get("options") or []
    latest = max(actions, default=None)  # the twin keeps only the comparison of the latest proposal
    out: list[dict] = []
    incident = None
    for ev in events:
        t, seq = ev["type"], ev["seq"]
        if t in ("fault_injected", "scenario_injected"):
            incident = ev.get("fault_id") or ev.get("scenario")
            out.append({"id": seq, "type": "incident", "incident": incident})
        elif t in ("agent_trace", "agent_diagnosis"):
            out.append({"id": seq, "type": "agent_log", "agent": "of-chief", "text": ev.get("text", "")})
        elif t in ("approval_requested", "action_recorded") and ev.get("action_id") in actions:
            rec = actions[ev["action_id"]]
            if rec["id"] == latest:
                for i, o in enumerate(compared):
                    out.append({
                        "id": seq - 1 + i / 100, "type": "simulation", "incident": incident, "action": o.get("id"),
                        "cost_added": o.get("total_cost_eur") or 0, "cars_ok_gained": o.get("delta_veh") or 0,
                    })
            out.append({"id": seq, "type": "decision_proposed", "chosen": rec["option_id"],
                        "rationale": rec.get("rationale") or ""})
    return out


@app.get("/eval")
async def evaluate(incident_id: str | None = None, save: bool = False):
    """Score how the agents handled one incident (agents/ops/rubric.py). Default: the latest incident."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            page = await twin_events(client, 0)
            state_r = await client.get(f"{TWIN_API}/state", params={"view": "full"})
            state_r.raise_for_status()
    except Exception as e:
        raise HTTPException(502, f"jumeau injoignable : {e}") from e
    events = rubric_events(page["events"], state_r.json()["state"])
    if not incident_id:
        incident_id = next((e["incident"] for e in reversed(events) if e["type"] == "incident"), None)
        if not incident_id:
            return {"incident_id": None, "score": 0, "checks": {}, "violations": ["Aucun incident dans ce run du jumeau."]}
    tasks = rows("SELECT incident_id FROM tasks")
    prices = rows(
        "SELECT value FROM market_prices WHERE value IS NOT NULL AND source_url != ''"
    )
    sourced = {int(p["value"]) for p in prices}
    result = score_incident(events, tasks, incident_id, sourced)
    if (
        save and result["checks"]
    ):  # never store a score for an incident that no longer exists
        write(
            "INSERT INTO scores (incident_id, score, data, created_at) VALUES (?, ?, ?, ?)",
            (
                incident_id,
                result["score"],
                json.dumps(result, ensure_ascii=False),
                now(),
            ),
        )
    return result


@app.get("/eval/history")
def eval_history(limit: int = 20):
    found = rows(
        "SELECT incident_id, score, created_at FROM scores ORDER BY id DESC LIMIT ?",
        (limit,),
    )
    return list(reversed(found))


@app.get("/events")
def events(since: int = 0):
    return [
        {
            "id": r["id"],
            "type": r["type"],
            **json.loads(r["data"]),
            "created_at": r["created_at"],
        }
        for r in rows("SELECT * FROM events WHERE id > ? ORDER BY id", (since,))
    ]


@app.post("/reset")
def reset(all: bool = False):
    """Demo reset: clears tasks and events. Memory, prices and scores are kept (learning),
    unless ?all=true."""
    tables = ["tasks", "events"] + (
        ["memory", "market_prices", "scores"] if all else []
    )
    with closing(db()) as conn, conn:
        for t in tables:
            conn.execute(f"DELETE FROM {t}")
    return {"ok": True, "cleared": tables}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT)
