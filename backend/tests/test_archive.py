"""Historique simulé : une semaine rejouée par le vrai moteur, interrogeable par l'API et les agents."""
import copy

import pytest

from twin import Engine, TwinError
from twin import archive


@pytest.fixture(scope="module")
def week(tmp_path_factory):
    cfg = copy.deepcopy(Engine().cfg)
    cfg["archive"]["calendar"]["start"] = "2026-01-12"  # une semaine ouvrée, sans jour férié
    cfg["archive"]["calendar"]["days"] = 7
    cfg["archive"]["scenarios"]["wear_per_shift"] = 0.3  # assez de scénarios pour tester les décisions
    path = tmp_path_factory.mktemp("arch") / "archive.db"
    meta = archive.build(path, cfg, seed=7, workers=2)
    return path, meta, cfg


def test_year_plan_is_deterministic_and_follows_the_calendar():
    cfg = Engine().cfg
    a, b = archive.plan_year(cfg, 42), archive.plan_year(cfg, 42)
    assert a == b and a != archive.plan_year(cfg, 43)
    days = {p["date"] for p in a}
    assert "2025-12-25" not in days and "2026-08-10" not in days and "2026-05-01" not in days  # fermetures
    assert all(p["start_ts"][11:16] in ("06:00", "14:00") for p in a)
    faults = sum(1 for p in a for e in p["events"] if e["type"] == "fault")
    assert 0.4 < faults / len(a) < 1.2  # fiabilité calibrée : moins d'une panne par poste


def test_week_is_built_and_summarised(week):
    path, meta, _ = week
    assert meta["shifts"] == 10 and meta["start"] == "2026-01-12"
    s = archive.summary(path)
    assert s["totals"]["shifts"] == 10 and s["totals"]["produced"] > 0
    assert s["monthly"][0]["month"] == "2026-01"
    assert "not measured" in s["meta"]["note"].lower()


def test_incidents_have_causes_traces_and_decisions(week):
    path, _, _ = week
    rows = archive.incidents(path, limit=200)
    assert rows and all(r["cause"] for r in rows if r["kind"] != "overload_request")
    wear = [r for r in rows if r["kind"] == "cooling_wear" and r["decision"]]
    assert wear, "le scénario d'usure doit avoir produit au moins une décision"
    detail = archive.incident(path, wear[0]["id"])
    assert {o["option_id"] for o in detail["options"]} == {"A", "B", "C"}
    assert sum(o["chosen"] for o in detail["options"]) == 1 and sum(o["best"] for o in detail["options"]) >= 1
    assert detail["trace"] and all(len(pts) > 30 for pts in detail["trace"].values())
    with pytest.raises(TwinError):
        archive.incident(path, "INC-00000000-1-01")


def test_machines_and_similar_incidents(week):
    path, _, _ = week
    m = archive.machines(path)
    assert m and all(r["mtbf_h"] and r["failures"] >= 1 for r in m)
    first = m[0]
    sim = archive.similar(path, first["station"], first["machine"])
    assert sim["stats"]["n"] == first["failures"] and sim["causes"]


def test_late_decision_falls_back_when_an_option_needs_a_break_that_is_over():
    """Usure tardive : l'option « à la prochaine pause » n'existe plus, l'équipe prend la suivante."""
    cfg = Engine().cfg
    plan = copy.deepcopy(archive.plan_year(cfg, 42)[0])
    plan["events"] = [{"at": 330, "type": "wear"}]
    plan["decision"] = {"draw": 0.5, "delay": 25}
    res = archive.run_shift(plan)
    wear = [r for r in res["incidents"] if r[11] == "cooling_wear"]
    assert wear and res["shift"]
    opts = {o[1]: o for o in res["options"]}
    assert "B" not in opts and sum(o[6] for o in opts.values()) == 1  # une décision a bien été prise


def test_simulate_sets_aside_an_option_that_needs_a_break_that_is_over():
    e = Engine(authorizer=lambda t: True)
    e.inject("wear")
    e.tick(max(b["start_min"] + b["duration_min"] for b in e.state["breaks"]) + 1)
    sim = e.simulate()
    assert [o["id"] for o in sim["options"]] == ["A", "C"]
    assert sim["unavailable"][0]["id"] == "B" and "break" in sim["unavailable"][0]["reason"]
