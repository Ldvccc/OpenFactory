"""Maîtrise du temps pour la démo : pause automatique, reprise, vitesse, répétition."""
import json
import threading
import time
import urllib.error
import urllib.request

import pytest

from twin import Engine, TwinError, auth
from twin.runner import run_loop
from twin.store import Store
from twin.web import serve

TOKEN = "jeton-astreinte-demo"
AGENT = "cle-agent-openclaw"


def human(token):
    return token == TOKEN


def test_service_pauses_on_alarm_and_resumes_on_decision():
    eng = Engine(authorizer=human, auto_pause=True)
    eng.inject("wear")
    eng.tick(60)  # s'arrête de lui-même à la pré-alerte, avant l'alarme
    assert eng.minute == 5 and eng.state["paused"]
    assert eng.state["pause"]["reason"] == "auto" and eng.state["pause"]["event"].startswith("Forecast")
    eng.set_paused(False, by="human")
    eng.tick(60)  # puis à l'alarme
    assert eng.minute == 10 and eng.state["paused"]
    assert "Insufficient cooling" in eng.state["pause"]["event"]
    rec = eng.propose({"id": "B"})
    assert eng.state["paused"]
    eng.approve(rec["id"], TOKEN)
    assert not eng.state["paused"] and eng.state["pause"] is None


def test_bare_engine_never_pauses_itself():
    eng = Engine()
    eng.inject("wear")
    eng.tick(60)
    assert eng.minute == 60 and not eng.state["paused"]


def test_auto_resume_after_real_delay_but_not_human_pause():
    eng = Engine(authorizer=human, auto_pause=True)
    eng.inject("wear")
    eng.tick(10)
    assert not eng.resume_if_expired(time.time() + 10)
    assert eng.resume_if_expired(time.time() + 1000)
    assert not eng.state["paused"]
    assert eng.state["events"][-1]["type"] == "clock_auto_resumed"
    eng.set_paused(True, by="human")
    assert not eng.resume_if_expired(time.time() + 10_000)
    eng.set_paused(True, by="agent")
    assert eng.resume_if_expired(time.time() + 1000)


def test_human_pause_is_not_overridden_by_auto_pause():
    eng = Engine(authorizer=human, auto_pause=True)
    eng.inject("wear")
    eng.set_paused(True, by="human")
    eng.tick(10)
    assert eng.state["pause"]["by"] == "human"


def test_speed_bounds():
    eng = Engine()
    eng.set_speed(30)
    assert eng.state["speed"] == 30
    for bad in (0, 1000, True, "vite"):
        with pytest.raises(TwinError):
            eng.set_speed(bad)


def test_runner_stops_clock_at_early_warning(tmp_path):
    store = Store(tmp_path, export_path=None)
    eng = Engine()
    eng.inject("wear")
    store.save(eng)
    run_loop(store, 600, 480, max_steps=30, auto_pause=True)
    eng = store.load()
    assert eng.minute == 5 and eng.state["paused"] and eng.state["pause"]["reason"] == "auto"
    assert eng.state["events"][-1]["type"] == "early_warning"


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    monkeypatch.setenv("TWIN_AUTO_PAUSE", "on")  # comme si un agent était branché
    auth.init_token(TOKEN)
    auth.init_agent_key(AGENT, TOKEN)
    holder, ready = {}, threading.Event()
    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": lambda s: (holder.update(srv=s), ready.set())}, daemon=True).start()
    assert ready.wait(10)
    yield f"http://127.0.0.1:{holder['srv'].server_port}/api/v1"
    holder["srv"].shutdown()


def post(base, path, body, key):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def test_api_speed_is_human_only_and_demo_is_reproducible(server):
    assert post(server, "/clock", {"speed": 10}, AGENT)[0] == 403
    code, out = post(server, "/clock", {"mode": "pause"}, AGENT)
    assert code == 200 and out["paused"]
    code, out = post(server, "/clock", {"speed": 20, "mode": "resume"}, TOKEN)
    assert code == 200 and out["speed"] == 20 and not out["paused"]
    assert post(server, "/demo", {"scenario": "wear"}, AGENT)[0] == 403
    code, out = post(server, "/demo", {"scenario": "overload", "x": 10, "speed": 30}, TOKEN)
    assert code == 200 and out["speed"] == 30 and out["scenario"]["params"]["x"] == 10
    assert out["paused"]  # la demande de cadence réveille l'agent : horloge figée
    with urllib.request.urlopen(server + "/state") as r:
        clock = json.loads(r.read())["state"]["clock"]
    assert clock["pause_reason"] == "auto" and clock["auto_resume_in_s"] > 0


def test_no_agent_means_no_auto_pause(tmp_path, monkeypatch):
    """Sans agent à réveiller (TWIN_WAKE_URL vide), l'usine ne se fige pas toute seule."""
    from twin.runner import Waker, auto_pause_enabled
    for var in ("TWIN_AUTO_PAUSE", "TWIN_WAKE_URL", "TWIN_WAKE_CMD"):
        monkeypatch.delenv(var, raising=False)
    assert auto_pause_enabled(Waker()) is False
    assert auto_pause_enabled(Waker(url="http://127.0.0.1:18789/hooks/wake")) is True
    monkeypatch.setenv("TWIN_AUTO_PAUSE", "on")
    assert auto_pause_enabled(Waker()) is True
    monkeypatch.setenv("TWIN_AUTO_PAUSE", "off")
    assert auto_pause_enabled(Waker(url="http://x/hooks/wake")) is False


def test_runner_without_agent_runs_through_alarms_and_clears_inherited_pause(tmp_path):
    store = Store(tmp_path, export_path=None)
    eng = Engine(auto_pause=True)
    eng.inject("wear")
    eng.tick(10)  # pause automatique héritée (pré-alerte)
    assert eng.state["paused"]
    store.save(eng)
    run_loop(store, 600, 480, max_steps=30, auto_pause=False)
    eng = store.load()
    assert not eng.state["paused"] and eng.minute > 30  # a traversé pré-alerte et alarme sans s'arrêter


def test_server_loop_starts_a_new_shift_and_keeps_the_chat(tmp_path, monkeypatch):
    """Server mode: at the end of the shift the twin rolls over instead of freezing on minute 480."""
    import threading
    monkeypatch.setenv("TWIN_AUTO_ROLLOVER_S", "0.01")
    store = Store(tmp_path, export_path=None)
    with store.locked():
        eng = store.load()
        eng.state["chat"].append({"from": "human", "text": "hello"})
        eng.tick(3)
        store.save(eng)
    stop = threading.Event()
    # until=3: the shift is already over, so the loop must roll over to minute 0 then run again.
    run_loop(store, 600, 3, max_steps=3, stop=stop, auto_pause=False)
    eng = store.load()
    assert eng.minute < 3
    assert eng.state["chat"] and eng.state["chat"][0]["text"] == "hello"
    assert any("new shift" in e.get("message", e.get("text", "")).lower() for e in eng.state["events"])


def test_auto_incident_fires_once_per_shift(tmp_path):
    import random
    from twin.runner import _auto_incident
    eng = Engine()
    rng = random.Random(1)
    _auto_incident(eng, rng)
    plan = eng.state["auto_incident"]
    eng.tick(plan["at"])
    _auto_incident(eng, rng)
    assert eng.state["auto_incident"]["done"]
    assert (eng.state["scenario"] or {}).get("active") or any(f["status"] == "active" for f in eng.state["faults"])
    eng.new_shift()
    _auto_incident(eng, rng)
    assert not eng.state["auto_incident"]["done"]
