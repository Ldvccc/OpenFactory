"""Acquittement des alarmes (ISA-18.2) : réservé à l'humain, ne résout rien, une alarme non vue reste affichée."""
import pytest

from twin import Engine, TwinError
from twin import alarms
from twin.export import alarm_counts, build


TOKEN = "jeton-astreinte-demo"


def breakdown_engine():
    eng = Engine(authorizer=lambda tok: tok == TOKEN)
    eng.inject_fault("weld", token=TOKEN)
    eng.tick(2)
    return eng


def test_new_alarm_is_active_and_unacknowledged():
    eng = breakdown_engine()
    al = next(a for a in eng.state["alarms"] if a["status"] == "open")
    assert alarms.state_of(al) == "active_unack" and al["acknowledged"] is False
    counts = alarm_counts(eng.state["alarms"])
    assert counts["active"] >= 1 and counts["unacknowledged"] >= 1 and counts["critical_active"] >= 1


def test_acknowledge_keeps_alarm_active_and_logs():
    eng = breakdown_engine()
    al = next(a for a in eng.state["alarms"] if a["status"] == "open")
    alarms.acknowledge(eng, al["id"], "human", "seen, maintenance called")
    assert alarms.state_of(al) == "active_ack" and al["status"] == "open"  # acquitter ne résout pas
    assert al["acked_at_min"] == eng.minute and al["ack_note"] == "seen, maintenance called"
    assert eng.state["events"][-1]["type"] == "alarm_acknowledged"
    with pytest.raises(TwinError):
        alarms.acknowledge(eng, "al-999")


def test_returned_to_normal_stays_until_acknowledged():
    eng = breakdown_engine()
    al = next(a for a in eng.state["alarms"] if a["status"] == "open" and a["key"].endswith(":breakdown"))
    fault = next(f for f in eng.state["faults"] if f["status"] == "active")
    eng.repair_fault(fault["id"], TOKEN)
    eng.tick(5)
    assert al["status"] == "resolved" and alarms.state_of(al) == "rtn_unack"
    assert alarm_counts(eng.state["alarms"])["returned_unacknowledged"] >= 1
    assert any(a["state"] == "rtn_unack" for a in build(eng, history=False)["alarms"])
    alarms.acknowledge_all(eng)
    assert alarms.state_of(al) == "cleared"
