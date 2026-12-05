"""Rejeu de mesures réelles (banc de pompe SKAB, GPL-3.0) sur la pompe de refroidissement du ferrage."""
import copy

import pytest

from twin import Engine
from twin import archive, replay
from twin.config import load_config

CFG = load_config()
DS = "skab_pump"
pytestmark = pytest.mark.skipif(not replay.available(CFG, DS), reason="extrait SKAB non installé")
TOKEN = "jeton-astreinte-demo"


def human(token):
    return token == TOKEN


def run(mode: str, minutes: int = 70) -> Engine:
    eng = Engine(authorizer=human)
    eng.tick(20)
    eng.inject_fault("weld", "cooling", None, token=TOKEN, mode=mode)
    eng.tick(minutes)
    return eng


def test_healthy_pump_replays_real_signals_without_alarm():
    eng = Engine()
    seen = set()
    for _ in range(20):
        eng.tick(1)
        v = eng.state["variables"]
        row = replay.current_row(eng, DS)
        assert v["weld.pump_vibration"] == pytest.approx(row["accel1"], abs=0.002)
        seen.add(v["weld.pump_current"])
    assert len(seen) > 5
    assert not [a for a in eng.state["alarms"] if a.get("station") == "weld"]


def test_rotor_imbalance_warns_before_the_breakdown():
    eng = run("imbalance")
    ev = [(e["min"], e["type"]) for e in eng.state["events"] if e.get("station") == "weld"
          and e["type"] in ("early_warning", "alarm_raised", "breakdown")]
    first_warning = next(m for m, t in ev if t == "early_warning")
    breakdown = next(m for m, t in ev if t == "breakdown")
    assert breakdown - first_warning >= 20  # assez tôt pour planifier l'intervention
    assert eng.state["stations"]["weld"]["down_reason"] == "breakdown"


def test_cavitation_drops_the_real_flow_and_heats_the_circuit():
    eng = Engine(authorizer=human)
    eng.tick(20)
    eng.inject_fault("weld", "cooling", None, token=TOKEN, mode="cavitation")
    flows, out = [], []
    for _ in range(44):
        eng.tick(1)
        flows.append(eng.state["variables"]["weld.water_flow"])
        out.append(eng.state["variables"]["weld.water_out_temp"])
    assert flows[0] > 7 and min(flows) < 3  # le débit réel s'effondre (x 0,15 au pire)
    assert max(out) > 35  # moins de débit : l'eau de sortie chauffe (modèle du jumeau)


def test_drift_without_breakdown_and_repair():
    eng = run("hot_water")
    assert eng.state["stations"]["weld"]["down_reason"] is None
    rec = next(f for f in eng.state["faults"] if f["status"] == "active")
    eng.repair_fault(rec["id"], TOKEN)
    assert eng.state["replay"][DS]["sequence"] == "healthy"


def test_forced_stop_does_not_replay_data():
    eng = Engine(authorizer=human)
    rec = eng.inject_fault("weld", "cooling", 20, token=TOKEN, effect="stop")
    assert rec["effect"] == "stop" and eng.state["replay"].get(DS, {}).get("sequence", "healthy") == "healthy"
    assert eng.state["stations"]["weld"]["down_reason"] == "breakdown"


def test_archive_shift_records_a_real_pump_degradation():
    plan = copy.deepcopy(archive.plan_year(CFG, 42)[0])
    plan["events"] = [{"at": 30, "type": "data", "station": "weld", "machine": "cooling", "mode": "imbalance",
                       "response": 6.0, "repair": 40.0, "parts_eur": 800}]
    res = archive.run_shift(plan)
    inc = next(r for r in res["incidents"] if r[11] == "real_degradation")
    assert "SKAB" in inc[13] and inc[7] == "weld" and inc[9] == "cooling"


def test_export_credits_the_dataset():
    info = {d["id"]: d for d in replay.info(CFG)}[DS]
    assert info["license"] == "GPL-3.0" and "Katser" in info["citation"]
    assert info["fault_variables"] == {"weld.water_flow": "flow", "weld.water_in_temp": "water_temp"}
    assert info["sequences"]["hot_water"]["breakdown_at_end"] is False
