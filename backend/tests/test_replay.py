"""Rejeu de mesures réelles (banc hydraulique ZeMA, CC BY 4.0) sur l'élévateur du mariage."""
import pytest

from twin import Engine, TwinError
from twin import replay
from twin.config import load_config

CFG = load_config()
DS = "zema_hydraulic"
pytestmark = pytest.mark.skipif(not replay.available(CFG, DS), reason="extrait ZeMA non installé")
TOKEN = "jeton-astreinte-demo"


def human(token):
    return token == TOKEN


def test_sequences_are_built_from_real_component_states():
    healthy = replay.sequence(CFG, DS, "healthy")
    leak = replay.sequence(CFG, DS, "pump_leakage")
    assert len(healthy) >= 10 and len(leak) >= 30
    assert {r["leakage"] for r in healthy} == {0}
    assert [r["leakage"] for r in leak] == sorted(r["leakage"] for r in leak)  # 0 -> 1 -> 2
    assert {r["leakage"] for r in leak} == {0, 1, 2}


def test_healthy_operation_replays_real_measurements():
    eng = Engine()
    seen = set()
    for _ in range(20):
        eng.tick(1)
        v = eng.state["variables"]
        seen.add((v["marry.lift_flow"], v["marry.lift_pump_power"], v["marry.lift_oil_temp"]))
        row = replay.current_row(eng, DS)
        assert v["marry.lift_flow"] == pytest.approx(row["FS1_mean"], abs=0.01)
        assert v["marry.lift_oil_temp"] == pytest.approx(row["TS1_mean"], abs=0.06)
    assert len(seen) > 5  # de vrais cycles différents, pas une constante
    assert eng.state["alarms"] == []  # le fonctionnement sain réel ne déclenche aucune alarme


def test_real_pump_leakage_slows_station_then_breaks_it():
    eng = Engine(authorizer=human)
    rec = eng.inject_fault("marry", machine="lift", token=TOKEN)
    assert rec["effect"] == "data" and rec["mode"] == "pump_leakage" and rec["cycles"] >= 30
    caps = []
    for _ in range(rec["cycles"] + 2):
        eng.tick(1)
        caps.append(eng.state["stations"]["marry"]["capacity_limit_vph"] or 60.0)
    assert min(caps) < 60.0  # le débit réel en baisse ralentit le poste
    marry = eng.state["stations"]["marry"]
    assert marry["down_reason"] == "breakdown"  # la pompe a lâché en fin de séquence
    assert any(i["effect"] == "starved" for i in eng.state["impacts"])  # l'aval va manquer de véhicules
    eng.repair_fault(rec["id"], TOKEN)
    assert rec["status"] == "repaired" and marry["down_until"] is None
    assert eng.state["replay"][DS]["sequence"] == "healthy"
    assert marry["capacity_limit_vph"] is None


def test_overload_signature_adds_to_real_pressure():
    eng = Engine()
    eng.state["stations"]["marry"]["damage"] = 0.5
    eng.refresh()
    real = replay.current_row(eng, DS)["PS1_mean"]
    assert eng.state["variables"]["marry.hydraulic"] == pytest.approx(real - 35 * 0.5, abs=0.06)


def test_unknown_mode_is_refused():
    eng = Engine(authorizer=human)
    with pytest.raises(TwinError):
        eng.inject_fault("marry", machine="lift", token=TOKEN, mode="volcan")


def test_export_carries_attribution():
    from twin import export
    data = export.build(Engine())
    ds = next(d for d in data["datasets"] if d["id"] == DS)
    assert ds["license"] == "CC BY 4.0" and "Helwig" in ds["citation"] and ds["available"]
    lift = next(v for v in data["variables"] if v["id"] == "marry.lift_flow")
    assert lift["dataset"] == DS


@pytest.mark.parametrize("mode,var", [("pump_leakage", "marry.lift_flow"), ("cooler", "marry.lift_oil_temp")])
def test_real_degradation_is_visible_before_breakdown(mode, var):
    """Seuils calibrés sur les mesures réelles : alerte puis critique bien avant la casse."""
    eng = Engine(authorizer=human)
    rec = eng.inject_fault("marry", machine="lift", token=TOKEN, mode=mode)
    first = {}
    for i in range(rec["cycles"] + 1):
        eng.tick(1)
        for al in eng.state["alarms"]:
            if al["status"] == "open" and var in al["variables"]:
                first.setdefault(al["severity"], i)
    assert first["warning"] < first["critical"] < rec["cycles"] - 5
    assert any(e["type"] == "early_warning" for e in eng.state["events"])
