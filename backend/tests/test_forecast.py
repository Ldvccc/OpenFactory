"""Anticipation : prévisions du moteur, pré-alertes, points de veille, hystérésis des alarmes."""
import pytest

from conftest import run_shift
from twin import Engine


def events(eng, kind):
    return [e for e in eng.state["events"] if e["type"] == kind]


@pytest.fixture(scope="module")
def normal_shift():
    eng = Engine()
    run_shift(eng)
    return eng


def test_normal_shift_has_no_false_early_warning(normal_shift):
    assert events(normal_shift, "early_warning") == []
    assert normal_shift.state["alarms"] == []


def test_digest_every_hour_even_when_all_is_fine(normal_shift):
    digests = events(normal_shift, "digest")
    assert [d["min"] for d in digests] == [60, 120, 180, 240, 300, 360, 420, 480]
    assert all(d["notify"] for d in digests)
    assert "Tous les postes sont au vert" in digests[0]["text"]


def test_wear_early_warning_comes_before_the_alarm():
    eng = Engine()
    eng.inject("wear")
    eng.tick(5)
    warn = {e["variable"]: e for e in events(eng, "early_warning")}
    assert {"weld.water_flow", "weld.tip_temp"} <= set(warn)
    assert warn["weld.tip_temp"]["at_min"] in (10, 11)  # l'alarme réelle tombe à la minute 10
    assert eng.state["alarms"] == []  # aucune alarme encore : c'est bien une anticipation
    fc = {f["variable"]: f for f in eng.state["forecasts"]}
    assert fc["weld.tip_temp"]["level"] == "warning" and fc["weld.tip_temp"]["slope_per_min"] > 0
    eng.tick(5)
    assert [a["raised_at_min"] for a in eng.state["alarms"]] == [10]
    crit = [e for e in events(eng, "early_warning") if e["level"] == "critical"]
    assert {"weld.tip_temp", "weld.water_flow"} <= {e["variable"] for e in crit}


def test_overload_breakdown_is_predicted_an_hour_ahead():
    eng = Engine()
    eng.inject("overload", {"x": 10})
    run_shift(eng)
    pred = [e for e in events(eng, "early_warning") if e["level"] == "breakdown"]
    actual = events(eng, "breakdown")[0]
    assert pred and pred[0]["station"] == "marry"
    assert actual["min"] - pred[0]["min"] >= 55  # prévenu environ une heure avant
    assert pred[0]["at_min"] == pytest.approx(actual["min"], abs=3)


def test_no_breakdown_forecast_when_load_is_safe():
    eng = Engine()
    eng.inject("overload", {"x": 5})
    run_shift(eng)
    assert events(eng, "early_warning") == []


def test_alarm_hysteresis_prevents_flapping():
    eng = Engine()
    eng.inject("overload", {"x": 5})
    run_shift(eng)
    marry = [a for a in eng.state["alarms"] if a["key"] == "marry:process"]
    assert len(marry) == 1  # torque_dev oscille autour de 5 % : une seule alarme, pas une rafale


def test_digest_does_not_pause_the_clock():
    eng = Engine(auto_pause=True)
    eng.tick(61)
    assert eng.minute == 61 and not eng.state["paused"]
    assert events(eng, "digest")[0]["min"] == 60
