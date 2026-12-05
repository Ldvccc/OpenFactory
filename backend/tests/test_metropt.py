"""Rejeu de mesures réelles (compresseur d'air MetroPT-3, CC BY 4.0) sur l'air comprimé de la peinture."""
import pytest

from twin import Engine
from twin import replay
from twin.config import load_config

CFG = load_config()
DS = "metropt_air"
pytestmark = pytest.mark.skipif(not replay.available(CFG, DS), reason="extrait MetroPT-3 non installé")
TOKEN = "jeton-astreinte-demo"


def human(token):
    return token == TOKEN


def leak(mode: str, minutes: int):
    eng = Engine(authorizer=human)
    eng.tick(20)
    rec = eng.inject_fault("paint", "booth", None, token=TOKEN, mode=mode)
    caps = []
    for _ in range(minutes):
        eng.tick(1)
        caps.append(eng.state["stations"]["paint"]["capacity_limit_vph"] or 60.0)
    return eng, rec, caps


def test_a_healthy_shift_raises_no_false_alert():
    eng = Engine()
    eng.tick(480)
    noisy = [e for e in eng.state["events"] if e["type"] in ("early_warning", "alarm_raised")]
    assert noisy == []  # les vrais signaux sains (pompe, compresseur, élévateur) restent dans leur bruit
    assert 8.3 < eng.state["variables"]["paint.air_pressure"] < 9.6


def test_progressive_leak_warns_then_slows_then_breaks():
    eng, rec, caps = leak("air_leak", 90)
    assert rec["cycles"] == 84 and rec["dataset_short"].startswith("MetroPT")
    ev = [(e["min"], e["type"]) for e in eng.state["events"] if e.get("station") == "paint"]
    warn = next(m for m, t in ev if t in ("early_warning", "alarm_raised") and m >= 20)
    breakdown = next(m for m, t in ev if t == "breakdown")
    assert breakdown - warn >= 45  # de quoi planifier l'intervention
    assert min(caps) < 50  # pression réelle sous la spec des pulvérisateurs : la cabine ralentit
    assert eng.state["stations"]["paint"]["down_reason"] == "breakdown"


def test_sudden_leak_runs_at_full_load_until_maintenance():
    eng, rec, caps = leak("air_leak_sudden", 60)
    v = eng.state["variables"]
    assert v["paint.air_comp_load"] == pytest.approx(100, abs=0.5) and v["paint.air_pressure"] < 8.3
    assert eng.state["stations"]["paint"]["down_reason"] is None  # pas de casse : maintenance à planifier
    assert any(a.get("station") == "paint" and a["severity"] == "critical" for a in eng.state["alarms"])
    eng.repair_fault(rec["id"], TOKEN)
    assert eng.state["stations"]["paint"]["capacity_limit_vph"] is None


def test_export_credits_the_dataset():
    info = {d["id"]: d for d in replay.info(CFG)}[DS]
    assert info["license"] == "CC BY 4.0" and "10.24432/C5VW3R" in info["citation"]
    assert set(info["sequences"]) == {"healthy", "air_leak", "air_leak_sudden"}
