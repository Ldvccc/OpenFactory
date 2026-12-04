"""Assistant de planification : on décrit la production voulue, l'assistant simule et propose un réglage."""
import json

import pytest

from twin import Engine, TwinError
from twin import planning
from twin.assistant import parse_request
from twin.store import Store
from twin.web import TwinAPI


def ctx(body=None, role="human", params=None, query=None):
    return {"body": body or {}, "role": role, "params": params or {}, "query": query or {}, "token": None}


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.delenv("TWIN_PLANNING_ASSISTANT", raising=False)
    return TwinAPI(Store(tmp_path, export_path=None), assistant_async=False)


@pytest.mark.parametrize("text, lines, days, prefs", [
    ("300 citadines, 250 SUV et 200 électriques en 1 jour", {"city": 300, "suv": 250, "ev": 200}, 1, []),
    ("750 véhicules : 300 citadines, 250 SUV et 200 électriques pour demain", {"city": 300, "suv": 250, "ev": 200}, 1, []),
    ("1 000 véhicules dont 40 % de SUV et 20 % d'électriques en 2 jours au plus vite",
     {"city": 400, "suv": 400, "ev": 200}, 2, ["fastest"]),
    ("500 utilitaires sur 3 postes sans heures sup", {"van": 500}, 1.5, ["no_overtime"]),
    ("1.200 berlines électriques en une semaine, machines au nominal", {"ev": 1200}, 5, ["no_speed"]),
])
def test_requests_in_plain_french_are_understood(text, lines, days, prefs):
    out = parse_request(Engine().cfg, text)
    assert {ln["model"]: ln["qty"] for ln in out["order"]["lines"]} == lines
    assert out["order"]["days"] == days and out["prefs"] == prefs


def test_follow_ups_reuse_the_previous_order():
    cfg = Engine().cfg
    prev = parse_request(cfg, "300 citadines et 200 SUV en 1 jour")["order"]
    assert parse_request(cfg, "et en 2 jours ?", prev)["order"]["days"] == 2
    added = parse_request(cfg, "ajoute 100 utilitaires", prev)["order"]
    assert {ln["model"]: ln["qty"] for ln in added["lines"]} == {"city": 300, "suv": 200, "van": 100}
    scaled = parse_request(cfg, "plutôt 1000 véhicules", prev)["order"]
    assert {ln["model"]: ln["qty"] for ln in scaled["lines"]} == {"city": 600, "suv": 400}
    assert parse_request(cfg, "bonjour")["order"] is None


def test_demo_assistant_reasons_simulates_and_proposes(api):
    out = api.planning_post(ctx({"text": "300 citadines, 250 SUV et 200 électriques en 1 jour"}))
    assert out["mode"] == "builtin"
    t = out["thread"]
    assert t["status"] == "answered" and [m["role"] for m in t["messages"]] == ["user", "assistant"]
    reply = t["messages"][-1]
    kinds = [s["kind"] for s in reply["steps"]]
    assert kinds[:4] == ["understand", "analysis", "simulation", "search"] and kinds[-1] == "decision"
    assert "casse" in reply["steps"][2]["text"]  # le nominal casse le mariage avec ce mix
    prop = reply["proposal"]
    assert prop["feasible"] and prop["risk"] == "low" and prop["params"]["rate_increase_pct"] < 0
    # Chiffres du moteur : la proposition est exactement ce que donne evaluate pour ces paramètres.
    again = planning.evaluate(Engine(), t["order"], prop["params"], prop["label"])
    assert again["total_cost_eur"] == prop["total_cost_eur"] and again["completion_min"] == prop["completion_min"]
    assert "Je recommande" in reply["text"] and reply["alternatives"]
    studies = api.planning_studies(ctx())["studies"]
    assert studies[-1]["id"] == reply["study_id"] and studies[-1]["by"] == "assistant"


def test_follow_up_constraint_and_unclear_request(api):
    t = api.planning_post(ctx({"text": "600 citadines et 400 SUV en 1 jour"}))["thread"]
    first = t["messages"][-1]["proposal"]
    assert first["overtime_used_min"] > 0  # commande serrée : heures sup
    t = api.planning_post(ctx({"text": "sans heures sup", "thread_id": t["id"]}))["thread"]
    second = t["messages"][-1]
    assert second["proposal"]["params"]["overtime_min"] == 0 and len(t["messages"]) == 4
    assert "sans heures sup" in second["text"]
    unclear = api.planning_post(ctx({"text": "bonjour"}))["thread"]["messages"][-1]
    assert unclear["proposal"] is None and "quantité" in unclear["text"]


def test_conversations_live_outside_the_engine_state(api, tmp_path):
    api.planning_post(ctx({"text": "400 citadines en 1 jour"}))
    state = json.loads((tmp_path / "state.json").read_text(encoding="utf-8"))
    assert "threads" not in state["planning"]
    doc = json.loads((tmp_path / "planning_threads.json").read_text(encoding="utf-8"))
    assert doc["threads"][0]["id"] == "conv-001"
    with pytest.raises(TwinError):
        api.planning_post(ctx({"text": "   "}))
    with pytest.raises(TwinError):
        api.planning_thread(ctx(params={"thread_id": "conv-999"}))


def test_agent_mode_waits_for_the_agent_and_engine_prices_its_proposal(api, monkeypatch):
    monkeypatch.setenv("TWIN_PLANNING_ASSISTANT", "agent")
    t = api.planning_post(ctx({"text": "500 utilitaires en 1 jour"}))["thread"]
    assert t["status"] == "waiting" and t["handler"] == "agent"
    reqs = api.planning_requests(ctx(role="agent"))["requests"]
    assert [r["id"] for r in reqs] == [t["id"]] and reqs[0]["messages"][0]["text"] == "500 utilitaires en 1 jour"
    order = {"lines": [{"model": "van", "qty": 500}], "days": 1}
    api.planning_step(ctx({"thread_id": t["id"], "text": "Grande caisse : la peinture sera le goulot."}, role="agent"))
    api.planning_evaluate(ctx({"order": order, "params": {"rate_increase_pct": -10}, "label": "essai",
                               "thread_id": t["id"]}, role="agent"))
    t = api.planning_thread(ctx(params={"thread_id": t["id"]}))["thread"]
    assert t["status"] == "working" and t["order"]["total_qty"] == 500
    assert [s["kind"] for s in t["messages"][-1]["steps"]] == ["note", "simulation"]
    with pytest.raises(TwinError):  # l'agent y travaille : plus de repli sur la démonstration
        api.planning_fallback(ctx(params={"thread_id": t["id"]}))
    msg = api.planning_reply(ctx({"thread_id": t["id"], "text": "Je propose -10 %.",
                                  "proposal": {"params": {"rate_increase_pct": -10}},
                                  "alternatives": [{"params": {}, "label": "Nominal"}]}, role="agent"))["message"]
    expected = planning.evaluate(Engine(), order, {"rate_increase_pct": -10})
    assert msg["done"] and msg["author"] == "agent"
    assert msg["proposal"]["total_cost_eur"] == expected["total_cost_eur"]  # chiffré par le moteur
    assert msg["alternatives"][0]["label"] == "Nominal"
    assert api.planning_thread(ctx(params={"thread_id": t["id"]}))["thread"]["status"] == "answered"
    assert api.planning_requests(ctx(role="agent"))["requests"] == []


def test_demo_takes_over_when_the_agent_does_not_answer(api, monkeypatch):
    monkeypatch.setenv("TWIN_PLANNING_ASSISTANT", "agent")
    t = api.planning_post(ctx({"text": "400 citadines en 1 jour"}))["thread"]
    out = api.planning_fallback(ctx(params={"thread_id": t["id"]}))["thread"]
    assert out["status"] == "answered" and out["messages"][-1]["author"] == "builtin"
    assert out["messages"][-1]["proposal"]["feasible"]
