"""Planification de production : ordre (modèles x quantités, délai) chiffré par le moteur."""
import pytest

from twin import Engine, TwinError
from twin import planning

MIXED = {"lines": [{"model": "city", "qty": 300}, {"model": "suv", "qty": 250}, {"model": "ev", "qty": 200}], "days": 1}
CITY = {"lines": [{"model": "city", "qty": 400}], "days": 1}


def test_catalog_describes_the_decision_space():
    cat = planning.catalog(Engine().cfg)
    assert {m["id"] for m in cat["models"]} >= {"city", "suv", "ev", "van"}
    assert cat["levers"]["rate_increase_pct"]["min"] < 0 < cat["levers"]["rate_increase_pct"]["max"]
    marry = next(s for s in cat["stations"] if s["id"] == "marry")
    assert marry["parameter"] and marry["unit"] == "s" and marry["min"] < 100 < marry["max"]


def test_evaluate_never_touches_the_real_plant():
    eng = Engine()
    eng.tick(30)
    before = (eng.minute, eng.state["kpis"]["produced"], eng.state["target_increase_pct"])
    a = planning.evaluate(eng, MIXED)
    b = planning.evaluate(eng, MIXED)
    assert (eng.minute, eng.state["kpis"]["produced"], eng.state["target_increase_pct"]) == before
    assert a == b  # déterministe


def test_mix_changes_station_capacity_and_bottleneck():
    eng = Engine()
    city = planning.evaluate(eng, CITY)
    vans = planning.evaluate(eng, {"lines": [{"model": "van", "qty": 400}], "days": 1})
    cap = {s["id"]: s["effective_capacity_vph"] for s in vans["stations"]}
    assert cap["paint"] == pytest.approx(63 / 1.18, abs=0.1)  # grande caisse : plus de surface à peindre
    assert vans["bottleneck"] == "paint" and city["bottleneck"] == "marry"


def test_bounds_are_enforced():
    eng = Engine()
    with pytest.raises(TwinError):
        planning.evaluate(eng, MIXED, {"station_speed_pct": {"paint": 130}})  # four : vitesse bornée
    with pytest.raises(TwinError):
        planning.evaluate(eng, {"lines": [{"model": "tracteur", "qty": 5}], "days": 1})
    with pytest.raises(TwinError):
        planning.evaluate(eng, {"lines": [], "days": 1})
    with pytest.raises(TwinError):
        planning.evaluate(eng, MIXED, {"rate_increase_pct": 50})


def test_overspeed_costs_wear_and_quality():
    eng = Engine()
    nominal = planning.evaluate(eng, CITY, {"rate_increase_pct": -10})
    fast = planning.evaluate(eng, CITY, {"rate_increase_pct": -10, "station_speed_pct": {"marry": 110}})
    def marry(r):
        return next(s for s in r["stations"] if s["id"] == "marry")
    assert marry(fast)["damage_peak"] > marry(nominal)["damage_peak"]
    assert marry(fast)["parameter_value"] == pytest.approx(54.55, abs=0.01)  # cycle élévateur 60 s -> 54,5 s
    assert fast["first_pass_yield_pct"] < nominal["first_pass_yield_pct"]


def test_mix_overload_breaks_at_nominal_and_optimizer_avoids_it():
    eng = Engine()
    nominal = planning.evaluate(eng, MIXED)
    assert nominal["breakdowns"] and nominal["risk"] == "failure"  # 60 véh/h au mariage chargé de SUV et d'électriques
    out = planning.optimize(eng, MIXED)
    best = out["candidates"][0]
    assert best["id"] == out["best_id"] and best["feasible"] and best["risk"] == "low"
    assert best["params"]["rate_increase_pct"] < 0  # cadence calée sur le mix
    assert best["total_cost_eur"] < nominal["total_cost_eur"]
    assert any(c["id"] == "nominal" for c in out["candidates"])  # toujours comparé au nominal


def test_tight_order_needs_overtime():
    out = planning.optimize(Engine(), {"lines": [{"model": "city", "qty": 600}, {"model": "suv", "qty": 400}], "days": 1})
    best = out["candidates"][0]
    assert best["feasible"] and not best["on_time_without_overtime"] and best["overtime_used_min"] > 0


def test_studies_are_recorded_and_capped():
    eng = Engine()
    res = planning.evaluate(eng, CITY)
    for _ in range(12):
        planning.record(eng, "evaluate", res["order"], [res], "human")
    studies = eng.state["planning"]["studies"]
    assert len(studies) == 10 and studies[-1]["id"] == "pl-012"
