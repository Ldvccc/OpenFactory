import copy

import pytest

from conftest import run_shift
from twin import Engine, TwinError

TOL = 3


def overload(x):
    eng = Engine()
    eng.inject("overload", {"x": x})
    return eng


def breakdowns(eng):
    return [(e["station"], e["min"]) for e in eng.state["events"] if e["type"] == "breakdown"]


def test_load_and_health_variables():
    eng = overload(10)
    vals = eng.state["variables"]
    assert eng.target_rate_vph() == pytest.approx(66)
    assert vals["marry.load_pct"] == pytest.approx(110)
    assert vals["stamp.load_pct"] == pytest.approx(88)
    assert vals["marry.health_pct"] == 100
    assert vals["marry.torque_dev"] == pytest.approx(1, abs=0.1)
    assert vals["marry.hydraulic"] == pytest.approx(161, abs=1.5)  # PS1 réel du banc ZeMA (~161 bar) ou nominal 160
    eng.tick(120)  # damage marry = 0.5
    vals = eng.state["variables"]
    assert eng.state["stations"]["marry"]["damage"] == pytest.approx(0.5)
    assert vals["marry.health_pct"] == pytest.approx(50)
    assert vals["marry.torque_dev"] == pytest.approx(6.5, abs=0.3)
    assert vals["marry.hydraulic"] == pytest.approx(161 - 35 * 0.5, abs=1.5)
    assert eng.state["statuses"]["marry.health_pct"] == "warning"


def test_health_thresholds_at_04_and_08():
    eng = overload(10)
    eng.tick(95)  # 95/240 = 0.396
    assert eng.state["statuses"]["marry.health_pct"] == "normal"
    eng.tick(1)  # 0.4
    assert eng.state["statuses"]["marry.health_pct"] == "warning"
    eng.tick(95)  # 0.796
    assert eng.state["statuses"]["marry.health_pct"] == "warning"
    eng.tick(1)  # 0.8
    assert eng.state["statuses"]["marry.health_pct"] == "critical"


def test_x5_no_breakdown():
    eng = run_shift(overload(5))
    assert breakdowns(eng) == []
    assert eng.delta_veh() == pytest.approx(23, abs=TOL)


def test_x10_option_a_marry_breaks_near_260():
    eng = overload(10)
    eng.tick(260)
    marry = eng.state["stations"]["marry"]
    assert marry["down_reason"] == "breakdown"
    assert eng.state["variables"]["marry.running"] is False
    assert eng.state["variables"]["marry.fault"] is True
    assert eng.state["variables"]["marry.health_pct"] == 0
    run_shift(eng)
    assert breakdowns(eng) == [("marry", pytest.approx(260, abs=2))]
    assert eng.state["kpis"]["reference"] == pytest.approx(460)
    assert eng.delta_veh() == pytest.approx(-53, abs=TOL)
    assert eng.state["stations"]["marry"]["damage"] < 1  # remis à 0 après la casse


def test_x10_options_from_minute_0():
    eng = overload(10)
    before = copy.deepcopy(eng.state)
    res = eng.simulate()
    assert eng.state == before
    by_id = {o["id"]: o for o in res["options"]}
    a, b, c = by_id["A"], by_id["B"], by_id["C"]
    assert a["breakdowns"][0]["station"] == "marry"
    assert a["breakdowns"][0]["min"] == pytest.approx(260, abs=2)
    assert a["delta_veh"] == pytest.approx(-53, abs=TOL)
    assert b["actions"] == [{"type": "set_target_increase", "pct": 7.0}]
    assert b["breakdowns"] == []
    assert b["delta_veh"] == pytest.approx(32, abs=TOL)
    assert c["breakdowns"] == []
    assert [x["station"] for x in c["actions"]] == ["marry"]
    assert c["actions"][0]["at_min"] == 230
    assert c["delta_veh"] == pytest.approx(46, abs=TOL)
    assert c["extra_cost_eur"] == 5000
    assert c["net_eur"] == pytest.approx(46 * 3000 - 5000, abs=TOL * 3000)
    assert [a["risk"], b["risk"], c["risk"]] == ["failure", "medium", "medium"]


def test_x8_is_first_value_with_breakdown():
    eng = run_shift(overload(8))
    assert [s for s, _ in breakdowns(eng)] == ["marry"]


def test_x20_marry_breaks_near_60():
    eng = overload(20)
    run_shift(eng)
    first = breakdowns(eng)[0]
    assert first[0] == "marry" and first[1] == pytest.approx(60, abs=2)


def test_no_wear_during_break():
    eng = overload(10)
    eng.tick(230)
    d = eng.state["stations"]["marry"]["damage"]
    eng.tick(20)
    assert eng.state["stations"]["marry"]["damage"] == pytest.approx(d)


def test_preventive_maintenance_during_break_costs_and_resets():
    eng = overload(10)
    eng.apply_option({"actions": [{"type": "schedule_maintenance", "station": "marry"}]}, source="test")
    eng.tick(231)
    assert eng.state["stations"]["marry"]["down_reason"] == "maintenance"
    assert eng.state["kpis"]["extra_costs_eur"] == 5000
    eng.tick(15)
    assert eng.state["stations"]["marry"]["damage"] == 0
    run_shift(eng)
    assert breakdowns(eng) == []


def test_overload_param_bounds():
    with pytest.raises(TwinError):
        Engine().inject("overload", {"x": 25})
    with pytest.raises(TwinError):
        Engine().inject("overload", {"y": 5})


def test_maintenance_on_broken_station_does_not_break_it_again():
    eng = overload(20)
    eng.tick(61)  # marry cassé à 60, arrêt jusqu'à 150
    eng.apply_option({"actions": [{"type": "schedule_maintenance", "station": "marry", "at_min": 61}]}, source="t")
    assert eng.state["stations"]["marry"]["down_reason"] == "breakdown"
    eng.tick(5)
    assert eng.state["stations"]["marry"]["down_until"] == 150
    assert [s for s, m in breakdowns(eng)] == ["marry"]


def test_x20_breaks_other_stations_too():
    eng = run_shift(overload(20))
    assert {"marry", "trim", "paint"} <= {s for s, _ in breakdowns(eng)}
    assert all(not (230 <= m < 250) for _, m in breakdowns(eng))  # jamais pendant la pause
