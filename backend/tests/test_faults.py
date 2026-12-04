"""Pannes injectées et propagation : amont bloqué, aval en famine, causes et échéances."""
import json
import threading
import urllib.error
import urllib.request

import pytest

from twin import Engine, TwinError, auth
from twin.store import Store
from twin.web import serve

TOKEN = "jeton-astreinte-demo"
AGENT = "cle-agent-openclaw"


def human(token):
    return token == TOKEN


@pytest.fixture
def eng():
    return Engine(authorizer=human)


def flows(e):
    return {sid: st["flow_state"] for sid, st in e.state["stations"].items()}


def test_station_fault_blocks_upstream_and_starves_downstream(eng):
    eng.tick(5)
    rec = eng.inject_fault("weld", token=TOKEN)
    assert rec["effect"] == "stop" and rec["until_min"] is None  # jusqu'à réparation
    imp = {i["station"]: i for i in eng.state["impacts"]}
    # Échéances annoncées : stock aval 12, 15, 2, 1 véh ; place amont 40 véh (à 60 véh/h = 1 véh/min).
    assert imp["paint"]["effect"] == "starved" and imp["paint"]["at_min"] == 17
    assert imp["trim"]["at_min"] == 32 and imp["marry"]["at_min"] == 34 and imp["qc"]["at_min"] == 35
    assert imp["stamp"]["effect"] == "blocked" and imp["stamp"]["at_min"] == 45
    assert "because of Body in white" in imp["paint"]["text"]
    eng.tick(18 - eng.minute)  # la minute 17 (première sans stock) est écoulée
    assert flows(eng)["paint"] == "starved" and eng.state["stations"]["paint"]["starved_by"] == "weld"
    assert flows(eng)["trim"] == "running"  # écoule encore son stock
    eng.tick(36 - eng.minute)
    assert all(eng.state["stations"][s]["starved_by"] == "weld" for s in ("paint", "trim", "marry", "qc"))
    assert eng.state["kpis"]["output_last"] == 0  # la sortie usine est arrêtée
    eng.tick(46 - eng.minute)
    assert flows(eng)["stamp"] == "blocked" and eng.state["stations"]["stamp"]["blocked_by"] == "weld"


def test_predictions_match_simulation(eng):
    eng.inject_fault("paint", token=TOKEN)
    predicted = {i["station"]: i["at_min"] for i in eng.state["impacts"]}
    seen = {}
    for _ in range(80):
        eng.tick(1)
        for sid, st in eng.state["stations"].items():
            if st["flow_state"] in ("blocked", "starved") and sid not in seen:
                seen[sid] = eng.minute - 1  # le tick qui a constaté l'arrêt
    for sid, at in predicted.items():
        assert seen[sid] == pytest.approx(at, abs=1), sid


def test_repair_restarts_station_and_closes_fault(eng):
    rec = eng.inject_fault("marry", token=TOKEN)
    eng.tick(10)
    eng.repair_fault(rec["id"], TOKEN)
    assert rec["status"] == "repaired" and rec["repaired_at_min"] == 10
    eng.tick(1)
    assert eng.state["stations"]["marry"]["output_last"] > 0
    assert any(e["type"] == "fault_repaired" for e in eng.state["events"])


def test_timed_fault_ends_by_itself(eng):
    rec = eng.inject_fault("trim", duration_min=20, token=TOKEN)
    eng.tick(20)
    assert rec["status"] == "repaired" and eng.state["stations"]["trim"]["down_until"] is None


def test_redundant_machine_only_slows_the_station(eng):
    rec = eng.inject_fault("weld", machine="robots", duration_min=60, token=TOKEN)
    assert rec["effect"] == "degraded" and rec["capacity_pct"] == 75
    eng.tick(1)
    assert eng.state["stations"]["weld"]["output_last"] * 60 == pytest.approx(49.5)
    assert {i["effect"] for i in eng.state["impacts"]} == {"limited"}
    eng.tick(60)
    assert rec["status"] == "repaired"


def test_machine_fault_stops_station_and_names_machine(eng):
    rec = eng.inject_fault("paint", machine="oven", token=TOKEN)
    assert rec["effect"] == "stop" and rec["machine_label"] == "Basecoat and clearcoat oven"
    eng.tick(1)
    alarm = next(a for a in eng.state["alarms"] if a["key"] == "paint:breakdown")
    assert alarm["severity"] == "critical"


def test_agent_repair_replaces_open_ended_fault(eng):
    eng.inject_fault("weld", token=TOKEN)
    rec = eng.propose({"id": "R", "actions": [{"type": "schedule_repair", "station": "weld", "duration_min": 25}]})
    eng.approve(rec["id"], TOKEN)
    weld = eng.state["stations"]["weld"]
    assert weld["down_reason"] == "repair" and weld["down_until"] == eng.minute + 25
    eng.tick(25)
    assert eng.state["faults"][0]["status"] == "repaired"


def test_validation(eng):
    with pytest.raises(TwinError):
        eng.inject_fault("weld")  # sans jeton humain
    with pytest.raises(TwinError):
        eng.inject_fault("nope", token=TOKEN)
    with pytest.raises(TwinError):
        eng.inject_fault("weld", machine="laser", token=TOKEN)
    with pytest.raises(TwinError):
        eng.inject_fault("weld", duration_min=0, token=TOKEN)
    eng.inject_fault("weld", token=TOKEN)
    with pytest.raises(TwinError):
        eng.inject_fault("weld", token=TOKEN)  # déjà en panne


def test_fault_api_is_human_only(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    auth.init_token(TOKEN)
    auth.init_agent_key(AGENT, TOKEN)
    holder, ready = {}, threading.Event()
    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": lambda s: (holder.update(srv=s), ready.set())}, daemon=True).start()
    assert ready.wait(10)
    base = f"http://127.0.0.1:{holder['srv'].server_port}/api/v1"

    def post(path, body, key):
        req = urllib.request.Request(base + path, data=json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    assert post("/faults", {"station": "weld"}, AGENT)[0] == 403
    code, out = post("/faults", {"station": "weld", "machine": "gun"}, TOKEN)
    assert code == 200 and out["fault"]["machine_label"] == "Welding guns"
    with urllib.request.urlopen(base + "/state") as r:
        state = json.loads(r.read())["state"]
    assert state["faults"][0]["status"] == "active" and len(state["impacts"]) == 5
    code, out = post(f"/faults/{out['fault']['id']}/repair", {}, TOKEN)
    assert code == 200 and out["fault"]["status"] == "repaired"
    holder["srv"].shutdown()
