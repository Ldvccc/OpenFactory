import pytest

from conftest import run_shift
from twin import Engine, TwinError

TOKEN = "jeton-astreinte-demo"


def human(token):
    return token == TOKEN


@pytest.fixture
def wear10():
    eng = Engine(authorizer=human)
    eng.inject("wear")
    eng.tick(10)
    return eng


def events(eng, kind):
    return [e for e in eng.state["events"] if e["type"] == kind]


def test_proposal_waits_for_human_and_does_nothing_before(wear10):
    rec = wear10.propose({"id": "B"}, rationale="Pas de perte, réparation à la pause")
    assert rec["status"] == "pending" and rec["requires_approval"]
    assert rec["simulation"]["vehicles_lost"] == pytest.approx(0, abs=3)
    assert wear10.state["stations"]["weld"]["capacity_limit_vph"] is None
    assert wear10.state["agent"]["step"] == "awaiting_approval"
    with pytest.raises(TwinError):
        wear10.approve(rec["id"])
    with pytest.raises(TwinError):
        wear10.approve(rec["id"], "mauvais-jeton")
    wear10.approve(rec["id"], TOKEN)
    assert rec["status"] == "approved" and rec["decided_by"] == "human"
    assert wear10.state["stations"]["weld"]["capacity_limit_vph"] == 45
    assert wear10.state["kpis"]["extra_costs_eur"] == 4000
    run_shift(wear10)
    assert wear10.delta_veh() == pytest.approx(0, abs=3)


def test_approval_after_delay_recomputes_relative_times(wear10):
    rec = wear10.propose({"id": "A"})
    wear10.tick(3)
    wear10.approve(rec["id"], TOKEN)
    assert wear10.state["stations"]["weld"]["down_until"] == 13 + 40


def test_reject_executes_nothing(wear10):
    rec = wear10.propose({"id": "A"})
    wear10.reject(rec["id"], TOKEN, "Je préfère B")
    assert rec["status"] == "rejected" and rec["reason"] == "Je préfère B"
    assert wear10.state["stations"]["weld"]["down_until"] is None
    with pytest.raises(TwinError):
        wear10.approve(rec["id"], TOKEN)


def test_new_proposal_supersedes_pending(wear10):
    a = wear10.propose({"id": "A"})
    b = wear10.propose({"id": "B"})
    assert a["status"] == "superseded" and b["status"] == "pending"


def test_closed_action_list_and_bounds(wear10):
    with pytest.raises(TwinError):
        wear10.apply({"type": "set_variable", "variable": "weld.estop_ok", "value": True})
    with pytest.raises(TwinError):
        wear10.apply({"type": "set_capacity", "station": "weld", "capacity_vph": 20})  # < 50 % de 66
    with pytest.raises(TwinError):
        wear10.apply({"type": "set_target_increase", "pct": 30})
    with pytest.raises(TwinError):
        wear10.apply({"type": "stop_station", "station": "weld", "duration_min": 30, "force": True})
    with pytest.raises(TwinError):
        wear10.apply({"type": "stop_station", "station": "robot", "duration_min": 30})
    with pytest.raises(TwinError):
        wear10.propose({"id": "X", "actions": [{"type": "schedule_repair", "station": "weld", "duration_min": 500}]})
    assert wear10.state["actions"] == []


def test_sensitive_actions_require_approval(wear10):
    for action in ({"type": "stop_station", "station": "paint", "duration_min": 10},
                   {"type": "set_capacity", "station": "weld", "capacity_vph": 50},
                   {"type": "set_target_increase", "pct": 5},
                   {"type": "schedule_repair", "station": "weld", "duration_min": 20},
                   {"type": "schedule_maintenance", "station": "marry"}):
        rec = wear10.apply(action)
        assert rec["status"] == "pending", action
    assert wear10.state["target_increase_pct"] == 0
    assert wear10.state["stations"]["paint"]["down_until"] is None


def test_escalate_is_immediate(wear10):
    rec = wear10.apply({"type": "escalate", "reason": "Pas de réponse"})
    assert rec["status"] == "executed"
    assert wear10.state["escalation_level"] == 1
    assert events(wear10, "escalation")[-1]["role"] == "Responsable de production"


def test_unanswered_proposal_escalates_without_executing(wear10):
    rec = wear10.propose({"id": "B"})
    wear10.tick(9)
    assert not events(wear10, "escalation")
    wear10.tick(1)
    esc = events(wear10, "escalation")
    assert len(esc) == 1 and rec["id"] in esc[0]["text"]
    assert rec["status"] == "pending"
    assert wear10.state["stations"]["weld"]["capacity_limit_vph"] is None


def test_wear_alarm_lifecycle():
    eng = Engine(authorizer=human)
    eng.inject("wear")
    eng.tick(9)
    assert not [a for a in eng.state["alarms"] if a["station"] == "weld"]
    eng.tick(1)
    al = next(a for a in eng.state["alarms"] if a["key"] == "weld:process")
    assert al["raised_at_min"] == 10 and al["severity"] == "warning"
    assert al["title"] == "Refroidissement insuffisant"
    assert {"weld.water_flow", "weld.tip_temp", "weld.flow_ok"} <= set(al["variables"])
    assert al["owner_role"] == "Astreinte maintenance" and al["handling"] == "human_approval"
    eng.tick(10)  # aucune proposition : escalade à la minute 20
    assert al["escalated"] and events(eng, "escalation")
    eng.tick(10)
    assert al["severity"] == "critical"
    eng.tick(10)  # casse à 40
    assert any(a["key"] == "weld:breakdown" and a["status"] == "open" for a in eng.state["alarms"])
    run_shift(eng)
    assert all(a["status"] == "resolved" for a in eng.state["alarms"] if a["station"] == "weld")


def test_overload_request_alarm_closes_on_decision():
    eng = Engine(authorizer=human)
    eng.inject("overload", {"x": 10})
    req = next(a for a in eng.state["alarms"] if a["key"] == "line:request")
    assert req["severity"] == "info" and req["status"] == "open"
    rec = eng.propose({"id": "C"})
    assert rec["status"] == "pending"
    eng.approve(rec["id"], TOKEN)
    assert req["status"] == "resolved"
    assert eng.state["scheduled"][0]["action"]["station"] == "marry"


def test_safety_fault_stops_station_and_is_human_only():
    eng = Engine(authorizer=human)
    with pytest.raises(TwinError):
        eng.force_sensor("weld.estop_ok", False)  # pas de jeton : refusé
    eng.force_sensor("weld.estop_ok", False, TOKEN)
    weld = eng.state["stations"]["weld"]
    assert weld["interlock"]["kind"] == "safety" and eng.state["variables"]["weld.running"] is False
    assert eng.state["variables"]["weld.plc_state"] == "safety"
    assert eng.state["variables"]["weld.andon"] == "red"
    assert any(a["key"] == "weld:interlock" and a["severity"] == "critical" for a in eng.state["alarms"])
    eng.tick(5)
    assert weld["output_last"] == 0
    eng.force_sensor("weld.estop_ok", True, TOKEN)
    eng.tick(1)
    assert weld["output_last"] > 0
    with pytest.raises(TwinError):
        eng.force_sensor("weld.tip_temp", 30, TOKEN)


def test_safety_variables_are_read_only_flags():
    eng = Engine()
    safety = {vid for vid, d in eng.cfg["variable_defs"].items() if d["safety"]}
    assert safety == {f"{s}.{k}" for s in eng.state["stations"] for k in ("estop_ok", "guard_closed")} | {"paint.fire_alarm"}
    assert not any(eng.cfg["variable_defs"][v]["editable"] for v in safety)


def test_history_keeps_last_60_values():
    eng = Engine()
    eng.inject("wear")
    eng.tick(80)
    h = eng.state["history"]["weld.water_flow"]
    assert len(h) == 60 and h[-1]["min"] == 80 and h[0]["min"] == 21


def test_variable_counts_match_dossier():
    defs = Engine().cfg["variable_defs"]
    dossier_tor = {f"{s}.{k}" for s in ("stamp", "weld", "paint", "trim", "marry", "qc")
                   for k in ("estop_ok", "guard_closed", "running", "fault")} | {
        "stamp.lube_ok", "stamp.part_present", "weld.flow_ok", "weld.pump_on", "weld.clamps_closed", "paint.fan_on",
        "paint.fire_alarm", "trim.agv_obstacle", "marry.body_in_position", "marry.torque_ok", "qc.leak_test_ok"}
    assert len(dossier_tor) == 24 + 11
    assert dossier_tor <= {vid for vid, d in defs.items() if d["type"] == "tor" and not d["signal"]}
    assert {d["type"] for d in defs.values()} == {"analog", "enum", "tor"}
    for sid in ("stamp", "weld", "paint", "trim", "marry", "qc"):
        assert f"{sid}.load_pct" in defs and f"{sid}.health_pct" in defs
