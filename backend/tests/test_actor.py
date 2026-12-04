"""Actions signées : la web app relaie le nom de la personne connectée (X-Twin-Actor), seulement avec le jeton humain."""
import json
import threading
import urllib.request

import pytest

from twin import auth
from twin.store import Store
from twin.web import serve

HUMAN = "jeton-astreinte-demo"
AGENT = "cle-agent-openclaw"


@pytest.fixture
def base(tmp_path, monkeypatch):
    monkeypatch.setenv("TWIN_HOME", str(tmp_path))
    auth.init_token(HUMAN)
    auth.init_agent_key(AGENT, HUMAN)
    holder, ready = {}, threading.Event()
    threading.Thread(target=serve, args=(Store(tmp_path, export_path=None), "127.0.0.1", 0),
                     kwargs={"ready": lambda s: (holder.update(srv=s), ready.set())}, daemon=True).start()
    assert ready.wait(10)
    yield f"http://127.0.0.1:{holder['srv'].server_port}/api/v1"
    holder["srv"].stop_event.set()
    holder["srv"].shutdown()


def post(base, path, body, key, actor=None):
    h = {"Content-Type": "application/json", "Authorization": f"Bearer {key}"}
    if actor:
        h["X-Twin-Actor"] = actor
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers=h)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def get(base, path):
    with urllib.request.urlopen(base + path, timeout=30) as r:
        return json.loads(r.read())


def test_human_actions_are_signed_and_audited(base):
    post(base, "/faults", {"station": "weld"}, HUMAN, actor="Ludovic <ludovic.hack@bid.com>")
    post(base, "/tick", {"minutes": 2}, HUMAN)
    al = get(base, "/alarms")["alarms"][0]
    out = post(base, f"/alarms/{al['id']}/ack", {}, HUMAN, actor="Sacha")
    assert out["alarm"]["acked_by"] == "Sacha"
    audit = get(base, "/audit")["events"]
    assert {e["actor"] for e in audit} == {"Ludovic ludovic.hack@bid.com", "Sacha"}
    assert "alarm_raised" not in {e["type"] for e in audit}  # l'usine lève l'alarme, pas Ludovic
    assert [e["type"] for e in get(base, "/audit?actor=sacha")["events"]] == ["alarm_acknowledged"]


def test_agent_cannot_sign_as_a_person(base):
    post(base, "/chat", {"text": "hello"}, AGENT, actor="Ludovic")
    assert get(base, "/audit")["events"] == []
