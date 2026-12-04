import pytest

from conftest import run_shift
from twin import Engine


def buffer_levels(eng):
    return {b: round(v["level"], 6) for b, v in eng.state["buffers"].items()}


def test_steady_state_matches_reference(engine):
    initial = buffer_levels(engine)
    run_shift(engine)
    k = engine.state["kpis"]
    assert k["reference"] == pytest.approx(460)
    assert k["produced"] == pytest.approx(460)
    assert engine.delta_veh() == pytest.approx(0)
    assert buffer_levels(engine) == initial
    for st in engine.state["stations"].values():
        assert st["produced"] == pytest.approx(460)


def test_break_stops_everything_without_loss(engine):
    engine.state["breaks"] = [{"start_min": 10, "duration_min": 20}]
    engine.tick(10)
    produced = engine.state["kpis"]["produced"]
    engine.tick(20)
    assert engine.state["kpis"]["produced"] == pytest.approx(produced)
    assert engine.state["kpis"]["reference"] == pytest.approx(10)
    assert all(st["flow_state"] == "break" for st in engine.state["stations"].values())
    engine.tick(1)
    assert engine.state["kpis"]["produced"] == pytest.approx(11)


def test_downtime_timer_runs_during_break(engine):
    engine.state["breaks"] = [{"start_min": 10, "duration_min": 20}]
    engine.stop_station("weld", 25)
    engine.tick(24)
    assert engine.state["stations"]["weld"]["down_until"] == 25
    engine.tick(1)
    assert engine.state["stations"]["weld"]["down_until"] is None


def test_starvation_downstream_buffers_cover_30_vehicles(engine):
    # Ferrage arrêté 40 min : 30 véhicules en aval couvrent 30 min, 10 perdus.
    engine.stop_station("weld", 40)
    engine.tick(30)
    assert engine.state["kpis"]["produced"] == pytest.approx(30)
    engine.tick(10)
    assert engine.state["kpis"]["produced"] == pytest.approx(30)
    assert engine.state["stations"]["qc"]["flow_state"] == "starved"
    run_shift(engine)
    assert engine.delta_veh() == pytest.approx(-10)


def test_blocking_upstream_when_output_buffer_full(engine):
    engine.stop_station("qc", 200)
    engine.tick(5)
    marry = engine.state["stations"]["marry"]
    assert engine.state["buffers"]["marry_qc"]["level"] == pytest.approx(5)
    assert marry["flow_state"] == "blocked"
    assert marry["output_last"] == pytest.approx(0)
    # L'emboutissage finit par être bloqué lui aussi (93 places libres en aval).
    engine.tick(95)
    assert engine.state["buffers"]["stamp_weld"]["level"] == pytest.approx(120)
    assert engine.state["stations"]["stamp"]["flow_state"] == "blocked"


def test_no_catch_up_above_target(engine):
    engine.stop_station("weld", 20)
    engine.tick(20)
    engine.tick(1)
    weld = engine.state["stations"]["weld"]
    assert weld["output_last"] == pytest.approx(1.0)  # 60 véh/h, pas 66
    assert engine.state["buffers"]["stamp_weld"]["level"] > 80


def test_overcapacity_capped_at_120_percent(engine):
    engine.state["target_increase_pct"] = 20  # R = 72 véh/h
    engine.tick(1)
    assert engine.state["stations"]["marry"]["output_last"] * 60 == pytest.approx(72)
    assert engine.state["stations"]["stamp"]["output_last"] * 60 == pytest.approx(72)
    st = engine.state["stations"]["marry"]
    st["capacity_vph"] = 50  # 120 % de 50 = 60 < 72
    engine.tick(1)
    assert st["output_last"] * 60 == pytest.approx(60)


def test_capacity_limit_and_expiry(engine):
    engine.set_capacity_limit("weld", 45, duration_min=10)
    engine.tick(1)
    assert engine.state["stations"]["weld"]["output_last"] * 60 == pytest.approx(45)
    engine.tick(9)
    engine.tick(1)
    assert engine.state["stations"]["weld"]["output_last"] * 60 == pytest.approx(60)
    assert engine.state["stations"]["weld"]["capacity_limit_vph"] is None


def test_deterministic():
    a, b = Engine(), Engine()
    for eng in (a, b):
        eng.stop_station("paint", 33)
        run_shift(eng)
    assert a.state == b.state
