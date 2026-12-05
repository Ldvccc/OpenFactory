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
TWINCTL = Path(__file__).resolve().parents[2] / "openclaw" / "twinctl.py"


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    monkeypatch.delenv("TWIN_HUMAN_TOKEN", raising=False)
    monkeypatch.setenv("TWIN_CORS_ORIGINS", "http://localhost:5173")
    monkeypatch.setenv("TWIN_AUTO_PAUSE", "on")  # comme si un agent était branché
    auth.init_token(HUMAN)
    auth.init_agent_key(AGENT, HUMAN)
    holder, ready = {}, threading.Event()

    def on_ready(srv):
        holder["srv"] = srv
        ready.set()

    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": on_ready}, daemon=True).start()
    assert ready.wait(10)
    yield f"http://127.0.0.1:{holder['srv'].server_port}"
    holder["srv"].shutdown()


def call(base, path, body=None, key=None, method=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    h = {"Content-Type": "application/json", **(headers or {})}
    if key:
        h["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(base + "/api/v1" + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read()), r.headers
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read()), e.headers


def test_page_and_health(server):
    with urllib.request.urlopen(server + "/", timeout=10) as r:
        assert r.status == 200 and "Jumeau numérique" in r.read().decode("utf-8")
    code, body = call(server, "/health")[:2]
    assert code == 200 and body["ok"] and body["status"] == "up" and body["api"] == "v1" and body["version"]


def test_roles_are_enforced(server):
    assert call(server, "/state")[0] == 200  # lecture libre
    assert call(server, "/simulate", {})[0] == 401  # sans clé
    assert call(server, "/simulate", {}, key="mauvaise-cle")[0] == 401
    for path, body in (("/scenarios/wear/inject", {}), ("/reset", {}), ("/tick", {"minutes": 1}),
                       ("/sensors/weld.pump_on", {"value": False}), ("/actions/act-001/approve", {})):
        code, out, _ = call(server, path, body, key=AGENT)
        assert code == 403 and "Human only" in out["error"], path


def test_wear_flow_agent_proposes_human_approves(server):
    assert call(server, "/scenarios/wear/inject", {}, key=HUMAN)[0] == 200
    code, out, _ = call(server, "/tick", {"minutes": 10}, key=HUMAN)
    assert out["minute"] == 5  # pré-alerte : l'horloge se fige avant l'alarme
    call(server, "/clock", {"mode": "resume"}, key=HUMAN)
    code, out, _ = call(server, "/tick", {"minutes": 5}, key=HUMAN)
    assert out["minute"] == 10
    _, out, _ = call(server, "/state")
    assert any(a["title"] == "Insufficient cooling" for a in out["state"]["alarms"])
    _, out, _ = call(server, "/simulate", {}, key=AGENT)
    assert {o["id"] for o in out["simulation"]["options"]} == {"A", "B", "C"}
    _, out, _ = call(server, "/actions", {"option": "B", "rationale": "0 véhicule perdu"}, key=AGENT)
    act = out["action"]["id"]
    assert out["action"]["status"] == "pending"
    assert call(server, f"/actions/{act}/approve", {}, key=AGENT)[0] == 403
    code, out, _ = call(server, f"/actions/{act}/approve", {}, key=HUMAN)
    assert code == 200 and out["action"]["status"] == "approved"
    _, out, _ = call(server, "/history/weld.tip_temp")
    assert out["history"][-1]["value"] == 71
    _, out, _ = call(server, "/actions")
    assert out["actions"][-1]["decided_by"] == "human"


def test_chat_roles(server):
    _, out, _ = call(server, "/chat", {"text": "Bonjour"}, key=AGENT)
    assert out["message"]["author"] == "agent"
    _, out, _ = call(server, "/chat", {"text": "Je valide B", "author": "human"}, key=AGENT)
    assert out["message"]["author"] == "human" and out["message"]["relayed_by"] == "agent"
    _, out, _ = call(server, "/chat", {"text": "Reçu"}, key=HUMAN)
    assert out["message"]["author"] == "human" and "relayed_by" not in out["message"]


def test_errors_and_cors(server):
    assert call(server, "/nope")[0] == 404
    assert call(server, "/state", {}, key=AGENT)[0] == 405
    assert call(server, "/tick", {"minutes": "x"}, key=HUMAN)[0] == 400
    code, out, _ = call(server, "/actions", {"actions": [{"type": "open_valve"}]}, key=AGENT)
    assert code == 400 and "not allowed" in out["error"]
    _, _, headers = call(server, "/state", headers={"Origin": "http://localhost:5173"})
    assert headers["Access-Control-Allow-Origin"] == "http://localhost:5173"
    _, _, headers = call(server, "/state", headers={"Origin": "http://evil.example"})
    assert headers.get("Access-Control-Allow-Origin") is None


def test_all_variables_and_modbus_map(server):
    _, out, _ = call(server, "/state?view=all")
    variables = out["state"]["variables"]
    assert len(variables) > 140 and all("machine" in v for v in variables)
    assert {"plc_state", "andon", "machines"} <= set(out["state"]["stations"][0])
    _, out, _ = call(server, "/variables?station=weld&machine=cooling")
    assert {v["id"] for v in out["variables"]} >= {"weld.water_flow", "weld.water_out_temp"}
    _, out, _ = call(server, "/modbus-map")
    assert out["units"]["2"]["station"] == "weld"


def test_agent_client_twinctl(server):
    env = {k: v for k, v in os.environ.items() if not k.startswith("TWIN_")}
    env.update(TWIN_URL=server, TWIN_AGENT_KEY=AGENT)

    def ctl(*args):
        p = subprocess.run([sys.executable, str(TWINCTL), *args], env=env, capture_output=True,
                           encoding="utf-8", timeout=120)
        return json.loads(p.stdout), p.returncode

    out, code = ctl("status")
    assert code == 0 and out["state"]["clock"]["sim_minute"] == 0
    out, code = ctl("propose", "--actions", '{"type": "stop_station", "station": "paint", "duration_min": 10}')
    assert code == 0 and out["action"]["status"] == "pending"
    out, code = ctl("diagnosis", "--root-cause", "Test", "--confidence", "0.5", "--evidence", "a")
    assert code == 0
    out, code = ctl("variables", "--station", "weld", "--abnormal")
    assert code == 0 and out["variables"] == []
    env["TWIN_AGENT_KEY"] = "mauvaise-cle"
    out, code = ctl("simulate")
    assert code == 1 and "nvalid" in out["error"]
