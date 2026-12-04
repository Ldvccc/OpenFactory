"""Contrat avec le front : schéma JSON de factory_state, exemple de référence, flux SSE."""
import http.client
import json
import threading
from pathlib import Path

import pytest

from conftest import run_shift
from twin import Engine, auth
from twin import export as export_mod
from twin.schema import load_schema, validate
from twin.store import Store
from twin.web import serve

TOKEN = "jeton-astreinte-demo"
EXAMPLE = Path(__file__).resolve().parents[2] / "shared" / "factory_state.example.json"
SCHEMA = load_schema()


def human(token):
    return token == TOKEN


def assert_valid(data):
    errors = validate(data, SCHEMA)
    assert errors == [], "\n".join(errors[:20])


def states():
    eng = Engine(authorizer=human)
    yield "initial", eng
    eng.inject("wear")
    eng.tick(10)
    rec = eng.propose({"id": "B"}, "test")
    yield "wear_pending", eng
    eng.approve(rec["id"], TOKEN)
    eng.tick(100)
    yield "wear_repair_during_break", eng
    eng2 = Engine(authorizer=human)
    eng2.inject("wear")
    eng2.tick(45)
    yield "wear_breakdown", eng2
    eng3 = Engine(authorizer=human, auto_pause=True)
    eng3.inject("overload", {"x": 20})
    eng3.state["paused"] = False
    eng3.tick(70)
    eng3.force_sensor("paint.fire_alarm", True, TOKEN)
    yield "overload_interlock_paused", eng3


@pytest.mark.parametrize("name,eng", list(states()), ids=lambda x: x if isinstance(x, str) else "")
def test_every_view_matches_schema(name, eng):
    assert_valid(export_mod.build(eng))
    assert_valid(export_mod.build_summary(eng))
    assert_valid(export_mod.build_summary(eng, all_variables=True))


def test_validator_detects_breaking_changes():
    data = export_mod.build(Engine())
    del data["clock"]["sim_minute"]
    data["stations"][0]["andon"] = "violet"
    data["variables"][0]["value"] = {"objet": 1}
    errors = validate(data, SCHEMA)
    assert len(errors) == 3


def test_example_is_valid_and_in_sync():
    example = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    assert example["schema_version"] == "2.2"
    assert_valid(example)
    assert example == json.loads(json.dumps(export_mod.example(), ensure_ascii=False)), \
        "Exemple obsolète : lancer `python -m twin export-example`"


def test_full_shift_export_stays_valid():
    eng = Engine()
    eng.inject("overload", {"x": 10})
    run_shift(eng)
    assert_valid(export_mod.build(eng))


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    auth.init_token(TOKEN)
    holder, ready = {}, threading.Event()
    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": lambda s: (holder.update(srv=s), ready.set())}, daemon=True).start()
    assert ready.wait(10)
    yield holder["srv"].server_port
    holder["srv"].stop_event.set()
    holder["srv"].shutdown()


def read_event(resp) -> tuple[str, dict]:
    kind, data = None, None
    while True:
        line = resp.fp.readline().decode("utf-8").rstrip("\n")
        if line.startswith("event: "):
            kind = line[7:]
        elif line.startswith("data: "):
            data = json.loads(line[6:])
        elif line == "" and kind:
            return kind, data


def test_sse_stream_pushes_state_and_engine_events(server):
    conn = http.client.HTTPConnection("127.0.0.1", server, timeout=30)
    conn.request("GET", "/api/v1/stream?view=all")
    resp = conn.getresponse()
    assert resp.status == 200 and resp.getheader("Content-Type").startswith("text/event-stream")
    kind, state = read_event(resp)
    assert kind == "state" and state["clock"]["sim_minute"] == 0
    assert_valid(state)
    cmd = http.client.HTTPConnection("127.0.0.1", server, timeout=30)
    cmd.request("POST", "/api/v1/scenarios/wear/inject", body="{}",
                headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    assert cmd.getresponse().status == 200
    kinds = []
    while "state" not in kinds[1:] or not any(k == "engine_event" for k in kinds):
        kind, data = read_event(resp)
        kinds.append(kind)
        if kind == "engine_event":
            assert data["type"] == "scenario_injected"
        if kind == "state":
            assert data["scenario"]["id"] == "wear"
            break
    assert "engine_event" in kinds
    conn.close()
