"""Serveur MCP (Streamable HTTP), relais stdio, journal JSON Lines et export CSV."""
import csv
import io
import json
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from twin import auth
from twin.store import Store
from twin.web import serve

HUMAN = "jeton-astreinte-demo"
AGENT = "cle-agent-openclaw"
RELAY = Path(__file__).resolve().parents[2] / "openclaw" / "twin_mcp.py"


@pytest.fixture
def base(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    monkeypatch.setenv("TWIN_AUTO_PAUSE", "on")  # comme si un agent était branché
    auth.init_token(HUMAN)
    auth.init_agent_key(AGENT, HUMAN)
    holder, ready = {}, threading.Event()
    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": lambda s: (holder.update(srv=s), ready.set())}, daemon=True).start()
    assert ready.wait(10)
    yield f"http://127.0.0.1:{holder['srv'].server_port}"
    holder["srv"].stop_event.set()
    holder["srv"].shutdown()


def http(base, path, body=None, key=AGENT, method=None, headers=None, raw=False):
    data = None if body is None else json.dumps(body).encode()
    h = {"Content-Type": "application/json", **(headers or {})}
    if key:
        h["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(base + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            content = r.read()
            return r.status, (content if raw else (json.loads(content) if content else None)), r.headers
    except urllib.error.HTTPError as e:
        content = e.read()
        return e.code, (json.loads(content) if content else None), e.headers


def rpc(base, method, params=None, msg_id=1, key=AGENT):
    msg = {"jsonrpc": "2.0", "id": msg_id, "method": method}
    if params is not None:
        msg["params"] = params
    return http(base, "/mcp", msg, key=key)


def call_tool(base, name, arguments=None):
    code, out, _ = rpc(base, "tools/call", {"name": name, "arguments": arguments or {}})
    assert code == 200, out
    return out["result"]


def test_handshake_and_discovery(base):
    code, out, _ = rpc(base, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                            "clientInfo": {"name": "test", "version": "0"}})
    assert code == 200 and out["result"]["protocolVersion"] == "2025-06-18"
    assert out["result"]["capabilities"]["tools"] is not None
    assert "valider" in out["result"]["instructions"] and len(out["result"]["instructions"]) <= 2000
    _, out, _ = rpc(base, "initialize", {"protocolVersion": "1999-01-01"})
    assert out["result"]["protocolVersion"] == "2025-11-25"
    _, out, _ = rpc(base, "server/discover")  # OpenClaw tente d'abord cette méthode, puis initialize
    assert out["error"]["code"] == -32601
    code, out, _ = http(base, "/mcp", {"jsonrpc": "2.0", "method": "notifications/initialized"})
    assert code == 202 and out is None
    assert rpc(base, "ping")[1]["result"] == {}


def test_transport_security(base):
    assert rpc(base, "tools/list", key=None)[0] == 401
    assert rpc(base, "tools/list", key="mauvaise-cle")[0] == 401
    code, _, _ = http(base, "/mcp", {"jsonrpc": "2.0", "id": 1, "method": "ping"},
                      headers={"Origin": "http://evil.example"})
    assert code == 403
    assert http(base, "/mcp", method="GET")[0] == 405


def test_tools_are_agent_only(base):
    _, out, _ = rpc(base, "tools/list")
    names = {t["name"] for t in out["result"]["tools"]}
    assert names == {"get_state", "get_variables", "get_history", "get_forecast", "get_events", "simulate", "propose_action",
                     "escalate", "send_chat", "record_diagnosis", "record_trace", "clock",
                     "planning_catalog", "evaluate_plan", "optimize_plan",
                     "planning_requests", "planning_step", "planning_reply",
                     "archive_summary", "archive_machines", "archive_incidents", "archive_incident", "archive_similar"}
    assert not any(w in n for n in names for w in ("approve", "reject", "inject", "reset", "sensor", "tick"))
    for t in out["result"]["tools"]:
        assert t["inputSchema"]["type"] == "object" and t["description"]


def test_full_agent_loop_over_mcp(base):
    assert http(base, "/api/v1/scenarios/wear/inject", {}, key=HUMAN)[0] == 200
    assert http(base, "/api/v1/tick", {"minutes": 10}, key=HUMAN)[0] == 200
    early = call_tool(base, "get_state")["structuredContent"]["state"]
    assert early["clock"]["sim_minute"] == 5 and early["clock"]["pause_reason"] == "auto"  # pré-alerte
    fc = call_tool(base, "get_forecast")["structuredContent"]["forecasts"]
    assert {"weld.tip_temp", "weld.water_flow"} <= {f["variable"] for f in fc}
    assert all(f["at_min"] <= 25 for f in fc)
    http(base, "/api/v1/clock", {"mode": "resume"}, key=HUMAN)
    assert http(base, "/api/v1/tick", {"minutes": 5}, key=HUMAN)[0] == 200
    state = call_tool(base, "get_state")
    assert not state["isError"]
    s = state["structuredContent"]["state"]
    assert s["clock"]["sim_minute"] == 10 and s["alarms"][0]["title"] == "Insufficient cooling"
    assert json.loads(state["content"][0]["text"]) == state["structuredContent"]
    hist = call_tool(base, "get_history", {"variable": "weld.water_flow", "last": 3})["structuredContent"]
    assert [p["value"] for p in hist["history"]][-1] == 4.8
    var = call_tool(base, "get_variables", {"station": "weld", "abnormal_only": True})["structuredContent"]
    assert {"weld.tip_temp", "weld.water_flow"} <= {v["id"] for v in var["variables"]}
    call_tool(base, "record_diagnosis", {"root_cause": "Circuit bouché", "confidence": 0.85,
                                         "evidence": ["weld.water_in_temp stable"]})
    sim = call_tool(base, "simulate")["structuredContent"]["simulation"]["options"]
    assert {o["id"]: o["vehicles_lost"] for o in sim} == pytest.approx({"A": 10, "B": 0, "C": 40}, abs=3)
    prop = call_tool(base, "propose_action", {"option": "B", "rationale": "0 véhicule perdu"})
    action = prop["structuredContent"]["action"]
    assert action["status"] == "pending" and action["requires_approval"]
    call_tool(base, "send_chat", {"text": "Je recommande B. Validez sur la console."})
    events = call_tool(base, "get_events", {"since_seq": 0})["structuredContent"]["events"]
    assert {"scenario_injected", "alarm_raised", "approval_requested"} <= {e["type"] for e in events}


def test_tool_errors_are_reported_not_raised(base):
    bad = call_tool(base, "propose_action", {"actions": [{"type": "open_valve"}], "rationale": "x"})
    assert bad["isError"] and "not allowed" in bad["structuredContent"]["error"]
    bad = call_tool(base, "get_history", {"variable": "weld.nope"})
    assert bad["isError"]
    _, out, _ = rpc(base, "tools/call", {"name": "approve_action", "arguments": {}})
    assert out["error"]["code"] == -32602


def test_stdio_relay(base):
    env = {k: v for k, v in os.environ.items() if not k.startswith("TWIN_")}
    env.update(TWIN_URL=base, TWIN_AGENT_KEY=AGENT)
    lines = [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
             {"jsonrpc": "2.0", "method": "notifications/initialized"},
             {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "get_state", "arguments": {}}}]
    p = subprocess.run([sys.executable, str(RELAY)], input="\n".join(json.dumps(m) for m in lines) + "\n",
                       env=env, capture_output=True, encoding="utf-8", timeout=120)
    replies = [json.loads(line) for line in p.stdout.splitlines()]
    assert [r["id"] for r in replies] == [1, 2]  # la notification n'a pas de réponse
    assert replies[1]["result"]["structuredContent"]["state"]["clock"]["sim_minute"] == 0


def test_journal_jsonl_and_timeseries_csv(base):
    http(base, "/api/v1/scenarios/wear/inject", {}, key=HUMAN)
    for _ in range(5):
        http(base, "/api/v1/tick", {"minutes": 3}, key=HUMAN)
    _, out, _ = http(base, "/api/v1/events?since=0", key=None)
    assert out["events"][0]["type"] == "scenario_injected" and out["run_id"]
    first_seq = out["events"][0]["seq"]
    _, later, _ = http(base, f"/api/v1/events?since={first_seq}", key=None)
    assert all(e["seq"] > first_seq for e in later["events"])
    code, raw, headers = http(base, "/api/v1/export/timeseries.csv", key=None, raw=True)
    assert code == 200 and headers["Content-Type"].startswith("text/csv")
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8"))))
    assert rows[0][0] == "minute" and "weld.water_flow" in rows[0]
    minutes = [int(r[0]) for r in rows[1:]]
    _, st, _ = http(base, "/api/v1/state", key=None)
    end = st["state"]["clock"]["sim_minute"]  # 13 : la pause auto arrête le tick à l'alarme de la minute 10
    assert end == 14 and minutes == list(range(0, end + 1))  # une ligne par minute, sans trou ni doublon
    flow = rows[0].index("weld.water_flow")
    assert float(rows[11][flow]) == pytest.approx(4.8)  # minute 10
    code, raw, headers = http(base, "/api/v1/export/journal.jsonl", key=None, raw=True)
    lines = [json.loads(x) for x in raw.decode("utf-8").splitlines()]
    assert code == 200 and lines[0]["type"] == "scenario_injected"
    assert [x["seq"] for x in lines] == sorted({x["seq"] for x in lines})
    _, runs, _ = http(base, "/api/v1/runs", key=None)
    assert runs["runs"][-1]["current"] and "timeseries.csv" in runs["runs"][-1]["files"]
    http(base, "/api/v1/reset", {}, key=HUMAN)
    http(base, "/api/v1/tick", {"minutes": 1}, key=HUMAN)
    _, runs, _ = http(base, "/api/v1/runs", key=None)
    assert len(runs["runs"]) == 2  # un reset ouvre une nouvelle répétition


def test_planning_tools_for_the_optimization_agent(base):
    names = {t["name"] for t in rpc(base, "tools/list")[1]["result"]["tools"]}
    assert {"planning_catalog", "evaluate_plan", "optimize_plan",
                     "planning_requests", "planning_step", "planning_reply",
                     "archive_summary", "archive_machines", "archive_incidents", "archive_incident", "archive_similar"} <= names
    cat = call_tool(base, "planning_catalog")["structuredContent"]["catalog"]
    assert cat["models"] and cat["levers"]["station_speed_pct"]["stations"]["marry"]["parameter"]
    order = {"lines": [{"model": "city", "qty": 300}, {"model": "ev", "qty": 100}], "days": 1}
    res = call_tool(base, "evaluate_plan", {"order": order, "params": {"rate_increase_pct": -5}, "label": "essai agent"})
    assert res["structuredContent"]["result"]["params"]["rate_increase_pct"] == -5
    code, out = http(base, "/api/v1/planning/studies")[:2]
    assert code == 200 and out["studies"][-1]["by"] == "agent" and out["studies"][-1]["results"][0]["label"] == "essai agent"
    code, _ = http(base, "/api/v1/planning/evaluate", {"order": order}, key=None)[:2]
    assert code == 401  # chiffrer un plan demande un rôle (agent ou humain)


def test_planning_conversation_between_human_and_agent(base, monkeypatch):
    monkeypatch.setenv("TWIN_PLANNING_ASSISTANT", "agent")
    code, out = http(base, "/api/v1/planning/threads", {"text": "300 citadines et 100 électriques en 1 jour"}, key=HUMAN)[:2]
    assert code == 200 and out["mode"] == "agent" and out["thread"]["status"] == "waiting"
    tid = out["thread"]["id"]
    assert http(base, "/api/v1/planning/threads", {"text": "faux message humain"}, key=AGENT)[0] == 403
    reqs = call_tool(base, "planning_requests")["structuredContent"]["requests"]
    assert reqs[0]["id"] == tid
    order = {"lines": [{"model": "city", "qty": 300}, {"model": "ev", "qty": 100}], "days": 1}
    call_tool(base, "optimize_plan", {"order": order, "thread_id": tid})
    call_tool(base, "planning_step", {"thread_id": tid, "text": "Le mariage est le goulot avec les électriques."})
    reply = call_tool(base, "planning_reply", {"thread_id": tid, "text": "Cadence -5 %.",
                                               "proposal": {"params": {"rate_increase_pct": -5}}})
    assert not reply["isError"] and reply["structuredContent"]["message"]["proposal"]["params"]["rate_increase_pct"] == -5
    code, out = http(base, f"/api/v1/planning/threads/{tid}", key=None)[:2]
    assert code == 200 and out["thread"]["status"] == "answered"
    assert [s["kind"] for s in out["thread"]["messages"][-1]["steps"]] == ["search", "note"]
