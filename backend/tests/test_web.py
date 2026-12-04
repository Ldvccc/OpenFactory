import json
import threading
import urllib.error
import urllib.request

import pytest

from twin import auth
from twin.store import Store
from twin.web import serve

TOKEN = "jeton-astreinte-demo"


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    monkeypatch.delenv("TWIN_HUMAN_TOKEN", raising=False)
    auth.init_token(TOKEN)
    holder = {}
    ready = threading.Event()

    def on_ready(srv):
        holder["srv"] = srv
        ready.set()

    t = threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                         kwargs={"ready": on_ready}, daemon=True)
    t.start()
    assert ready.wait(10)
    srv = holder["srv"]
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


def call(base, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def test_page_and_health(server):
    with urllib.request.urlopen(server + "/", timeout=10) as r:
        assert r.status == 200 and "Jumeau numérique" in r.read().decode("utf-8")
    assert call(server, "/api/health") == (200, {"ok": True})


def test_wear_flow_over_http(server):
    code, out = call(server, "/api/inject", {"scenario": "wear"})
    assert code == 400 and "jeton" in out["error"]
    assert call(server, "/api/inject", {"scenario": "wear", "token": TOKEN})[0] == 200
    code, out = call(server, "/api/tick", {"minutes": 10})
    assert out["minute"] == 10
    _, out = call(server, "/api/state")
    assert any(a["title"] == "Refroidissement insuffisant" for a in out["state"]["alarms"])
    _, out = call(server, "/api/simulate", {})
    assert {o["id"] for o in out["simulation"]["options"]} == {"A", "B", "C"}
    _, out = call(server, "/api/propose", {"option": "B"})
    act = out["action"]["id"]
    assert call(server, "/api/approve", {"action_id": act})[0] == 400
    assert call(server, "/api/approve", {"action_id": act, "token": "faux-jeton"})[0] == 400
    code, out = call(server, "/api/approve", {"action_id": act, "token": TOKEN})
    assert code == 200 and out["action"]["status"] == "approved"
    _, out = call(server, "/api/history?variable=weld.tip_temp")
    assert out["history"][-1]["value"] == 71


def test_errors(server):
    assert call(server, "/api/nope", {})[0] == 404
    assert call(server, "/api/tick", {"minutes": "x"})[0] == 400
    code, out = call(server, "/api/propose", {"actions": [{"type": "open_valve"}]})
    assert code == 400 and "non autorisée" in out["error"]


def test_all_variables_and_modbus_map(server):
    _, out = call(server, "/api/state?vars=all")
    variables = out["state"]["variables"]
    assert len(variables) > 140 and all("machine" in v for v in variables)
    assert {"plc_state", "andon", "machines"} <= set(out["state"]["stations"][0])
    _, out = call(server, "/api/modbus-map")
    assert out["units"]["2"]["station"] == "weld"
