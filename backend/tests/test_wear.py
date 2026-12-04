import copy

import pytest

from conftest import run_shift
from twin import Engine
from twin.config import load_config

TOL = 3  # tolérance demandée : ±3 véhicules


@pytest.fixture
def wear():
    eng = Engine()
    eng.inject("wear")
    return eng


def option(eng, oid):
    return next(o for o in eng.standard_options() if o["id"] == oid)


def v(eng, vid):
    return eng.state["variables"][vid]


def test_signature_follows_profile(wear):
    assert v(wear, "weld.water_flow") == 8.0 and v(wear, "weld.tip_temp") == 45
    wear.tick(5)
    assert v(wear, "weld.water_flow") == pytest.approx(6.2)
    assert v(wear, "weld.tip_temp") == pytest.approx(56)
    assert v(wear, "weld.flow_ok") is True
    wear.tick(5)
    assert v(wear, "weld.water_flow") == pytest.approx(4.8)
    assert v(wear, "weld.tip_temp") == pytest.approx(71)
    assert v(wear, "weld.current") == pytest.approx(10.3)
    assert v(wear, "weld.bad_spots") == pytest.approx(1.6)
    assert v(wear, "weld.water_in_temp") == pytest.approx(20, abs=0.5)
    assert v(wear, "weld.flow_ok") is False
    st = wear.state["statuses"]
    assert st["weld.water_flow"] == "warning" and st["weld.tip_temp"] == "warning"
    assert st["weld.flow_ok"] == "warning"


def test_alarm_threshold_first_crossed_at_minute_10(wear):
    wear.tick(9)
    assert wear.state["statuses"]["weld.tip_temp"] == "normal"
    assert wear.state["statuses"]["weld.water_flow"] == "normal"
    wear.tick(1)
    assert wear.state["statuses"]["weld.tip_temp"] == "warning"


def test_option_c_breaks_at_40_and_loses_40(wear):
    wear.tick(40)
    weld = wear.state["stations"]["weld"]
    assert weld["down_reason"] == "breakdown" and weld["down_until"] == 130
    assert v(wear, "weld.current") == 0.0 and v(wear, "weld.bad_spots") is None
    assert v(wear, "weld.fault") is True and v(wear, "weld.running") is False
    run_shift(wear)
    assert wear.delta_veh() == pytest.approx(-40, abs=TOL)
    assert v(wear, "weld.tip_temp") == pytest.approx(45, abs=3)  # réparé
    assert wear.state["scenario"]["active"] is False


def test_option_a_loses_10(wear):
    wear.tick(10)
    wear.apply_option(option(wear, "A"), source="test")
    run_shift(wear)
    assert wear.delta_veh() == pytest.approx(-10, abs=TOL)
    assert wear.state["scenario"]["resolved_at_min"] == 50
    assert wear.state["kpis"]["extra_costs_eur"] == 0


def test_option_b_loses_nothing_and_stays_between_alert_and_critical(wear):
    wear.tick(10)
    wear.apply_option(option(wear, "B"), source="test")
    for _ in range(90):
        wear.tick(1)
        temp, flow = v(wear, "weld.tip_temp"), v(wear, "weld.water_flow")
        assert 70 < temp <= 85 and 3 <= flow < 5
    assert wear.minute == 100
    run_shift(wear)
    assert wear.delta_veh() == pytest.approx(0, abs=TOL)
    assert wear.state["kpis"]["extra_costs_eur"] == 4000
    assert wear.state["scenario"]["resolved_at_min"] == 115
    assert not any(e["type"] == "guardrail_triggered" for e in wear.state["events"])


def test_simulate_compares_options_without_touching_state(wear):
    wear.tick(10)
    before = copy.deepcopy(wear.state)
    res = wear.simulate()
    assert wear.state == before
    by_id = {o["id"]: o for o in res["options"]}
    assert by_id["A"]["vehicles_lost"] == pytest.approx(10, abs=TOL)
    assert by_id["B"]["vehicles_lost"] == pytest.approx(0, abs=TOL)
    assert by_id["C"]["vehicles_lost"] == pytest.approx(40, abs=TOL)
    assert by_id["A"]["total_cost_eur"] == pytest.approx(30000, abs=TOL * 3000)
    assert by_id["B"]["total_cost_eur"] == pytest.approx(4000, abs=TOL * 3000)
    assert by_id["B"]["extra_cost_eur"] == 4000
    assert by_id["C"]["breakdowns"] == [{"station": "weld", "min": 40}]
    assert [by_id[k]["risk"] for k in "ABC"] == ["low", "medium", "failure"]
    # B : la réparation est bien planifiée pendant la pause.
    assert by_id["B"]["actions"][1] == {"type": "schedule_repair", "station": "weld", "at_min": 100, "duration_min": 15.0}


def test_guardrail_falls_back_to_option_a():
    cfg = load_config()
    cfg["scenarios"]["wear"]["degraded_wear_rate"]["points"] = [[45, 0.5], [60, 1.0]]
    eng = Engine(cfg=cfg)
    eng.inject("wear")
    eng.tick(10)
    eng.apply_option(option(eng, "B"), source="test")
    run_shift(eng)
    trig = [e for e in eng.state["events"] if e["type"] == "guardrail_triggered"]
    assert len(trig) == 1 and trig[0]["variable"] == "weld.tip_temp"
    # Repli : réparation de 40 min immédiate, la réparation à la pause est annulée.
    assert eng.state["scenario"]["resolved_at_min"] == trig[0]["min"] + 40
    assert not any(e["type"] == "breakdown" for e in eng.state["events"])


def test_degraded_rate_depends_on_imposed_capacity(wear):
    # Dialogue du dossier : à 50 véh/h la marge thermique est plus faible.
    wear.tick(10)
    res = wear.simulate([
        option(wear, "B"),
        {"id": "B50", "label": "B à 50 véh/h", "actions": [
            {"type": "set_capacity", "station": "weld", "capacity_vph": 50, "duration_min": "until_next_break"},
            {"type": "schedule_repair", "station": "weld", "at_min": "next_break", "duration_min": 15}]},
    ])
    b45, b50 = res["options"]
    assert b50["vehicles_lost"] >= b45["vehicles_lost"]
    assert b50["damage_peak"] == b45["damage_peak"]
    assert b50["breakdowns"]  # sans garde-fou, 50 véh/h mène à la casse avant la pause


def test_wear_frozen_during_break():
    eng = Engine()
    eng.inject("wear")
    eng.state["breaks"] = [{"start_min": 5, "duration_min": 20}]
    eng.tick(25)
    assert v(eng, "weld.water_flow") == pytest.approx(6.2)
