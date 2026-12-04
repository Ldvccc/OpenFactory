"""Machines, dynamiques des variables, automates simulés et Modbus."""
import threading

import pytest

from conftest import run_shift
from twin import Engine, TwinError
from twin import modbus
from twin.replay import available as replay_available
from twin.store import Store

TOKEN = "jeton-astreinte-demo"


def human(token):
    return token == TOKEN


@pytest.fixture(scope="module")
def shift_trace():
    """Un poste complet sans panne : valeurs vues minute par minute."""
    eng = Engine()
    seen = {}
    for _ in range(480):
        eng.tick(1)
        for k, v in eng.state["variables"].items():
            seen.setdefault(k, []).append(v)
    return eng, seen


def test_every_station_has_machines_with_tor_and_numeric_values():
    cfg = Engine().cfg
    for sid, machines in cfg["machines"].items():
        process = [m for m in machines if m["id"] != "plc"]
        assert len(process) >= 2, sid
        types = {cfg["variable_defs"][v]["type"] for m in process for v in m["variables"]}
        assert {"analog", "tor"} <= types, sid


def test_normal_shift_raises_no_false_alarm(shift_trace):
    eng, _ = shift_trace
    assert eng.state["alarms"] == []


def test_dynamic_variables_all_move(shift_trace):
    eng, seen = shift_trace
    defs = eng.cfg["variable_defs"]
    for vid, d in defs.items():
        model = (d.get("model") or {}).get("type")
        if model == "replay" and not replay_available(eng.cfg, d["dataset"]):
            continue  # signal réel : bouge seulement si l'extrait du jeu de données est installé
        if d["type"] == "analog" and model not in (None, "const") and vid not in ("marry.cycle_time",):
            assert len(set(seen[vid])) >= 2, vid  # réagit au moins à la production et aux arrêts (résolution capteur)
        if d["type"] == "tor" and d["signal"] and vid.split(".")[1] != "run_cmd":
            assert set(seen[vid]) == {True, False}, vid


def test_counters_stocks_batteries_behave(shift_trace):
    _, seen = shift_trace
    strokes = seen["stamp.stroke_count"]
    assert strokes == sorted(strokes) and strokes[-1] - strokes[0] == pytest.approx(460 * 12, abs=12)
    tips = seen["weld.tip_points"]
    assert max(tips) < 220 and 0 in tips  # rodage tous les 200 points, avant le seuil d'alerte
    assert min(seen["trim.seat_stock"]) > 15 and min(seen["marry.engine_stock"]) > 25
    assert min(seen["trim.agv_battery"]) > 30 and {"running", "charging"} <= set(seen["trim.agv_state"])


def test_break_cools_and_idles_machines(shift_trace):
    _, seen = shift_trace
    # Pause par défaut : minutes 230 à 249 (index = minute - 1 après le tick).
    before, during = seen["weld.tip_temp"][228], seen["weld.tip_temp"][248]
    assert during < before - 5
    assert not any(seen["weld.gun_closed"][230:249])
    assert seen["stamp.motor_current"][240] < 60 < seen["stamp.motor_current"][200]
    assert set(seen["weld.plc_state"][230:249]) == {"break"}
    assert set(seen["weld.andon"][230:249]) == {"blue"}


def test_wear_scenario_shows_heat_on_return_water():
    eng = Engine()
    eng.inject("wear")
    eng.tick(25)
    vals, st = eng.state["variables"], eng.state["statuses"]
    assert vals["weld.water_out_temp"] > 30 and st["weld.water_out_temp"] == "warning"  # TWI : sortie <= 30 °C
    assert vals["weld.water_in_temp"] == pytest.approx(20, abs=0.5)
    assert vals["weld.andon"] == "orange"


def test_process_interlock_stops_station():
    eng = Engine(authorizer=human)
    eng.tick(5)
    eng.force_sensor("weld.pump_on", False, TOKEN)
    weld = eng.state["stations"]["weld"]
    vals = eng.state["variables"]
    assert weld["interlock"]["kind"] == "process"
    assert vals["weld.plc_state"] == "interlock" and vals["weld.fault"] is True and vals["weld.run_cmd"] is False
    assert any(a["key"] == "weld:interlock" and "pompe" in a["title"] for a in eng.state["alarms"])
    eng.tick(3)
    assert weld["output_last"] == 0 and vals["weld.andon"] == "red"
    eng.force_sensor("weld.pump_on", True, TOKEN)
    eng.tick(1)
    assert weld["interlock"] is None and weld["output_last"] > 0
    assert eng.state["variables"]["weld.plc_state"] == "running"


def test_interlocks_apply_in_simulation_too():
    eng = Engine(authorizer=human)
    eng.force_sensor("paint.fan_on", False, TOKEN)
    res = eng.simulate([{"id": "rien", "actions": []}])
    assert res["options"][0]["delta_veh"] < -400  # la peinture reste verrouillée


# ---------------------------------------------------------------- Modbus
@pytest.fixture
def mb(tmp_path):
    store = Store(tmp_path, export_path=None)
    eng = Engine()
    eng.inject("wear")
    eng.tick(10)
    store.save(eng)
    server = modbus.make_server(store, "127.0.0.1", 0, eng.cfg)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_address[1], eng, store
    server.shutdown()
    server.server_close()


def test_modbus_reads_station_plc(mb):
    port, eng, _ = mb
    m = modbus.build_map(eng.cfg)
    weld = m[2]
    assert weld["station"] == "weld"
    regs = modbus.read("127.0.0.1", port, 2, 4, 0, 2 * len(weld["input_registers"]))
    floats = dict(zip((e["variable"] for e in weld["input_registers"]), modbus.registers_to_floats(regs)))
    assert floats["weld.water_flow"] == pytest.approx(4.8, abs=1e-4)
    assert floats["weld.tip_temp"] == pytest.approx(71, abs=1e-3)
    bits = modbus.read("127.0.0.1", port, 2, 2, 0, len(weld["discrete_inputs"]))
    tor = dict(zip((e["variable"] for e in weld["discrete_inputs"]), bits))
    assert tor["weld.flow_ok"] is False and tor["weld.estop_ok"] is True
    coils = dict(zip((e["name"] for e in weld["coils"]), modbus.read("127.0.0.1", port, 2, 1, 0, 7)))
    assert coils["run_cmd"] and coils["andon_orange"] and not coils["andon_red"]
    line = modbus.registers_to_floats(modbus.read("127.0.0.1", port, 100, 3, 0, 4))
    assert line[0] == 10 and line[1] == pytest.approx(60)


def test_modbus_is_read_only_and_validates(mb):
    port, _, _ = mb
    import socket
    import struct
    with socket.create_connection(("127.0.0.1", port), timeout=5) as s:
        pdu = struct.pack(">BHH", 6, 0, 1)  # écriture d'un registre
        s.sendall(struct.pack(">HHHB", 7, 0, len(pdu) + 1, 2) + pdu)
        resp = s.recv(64)
    assert resp[7] == 0x86 and resp[8] == 0x01
    with pytest.raises(ValueError, match="0x02"):
        modbus.read("127.0.0.1", port, 2, 4, 1000, 2)
    with pytest.raises(ValueError, match="0x0b"):
        modbus.read("127.0.0.1", port, 42, 4, 0, 2)


def test_modbus_follows_state_updates(mb):
    port, eng, store = mb
    eng.tick(30)
    store.save(eng)
    line = modbus.registers_to_floats(modbus.read("127.0.0.1", port, 100, 3, 0, 2))
    assert line[0] == 40


def test_state_from_older_version_is_upgraded():
    eng = Engine()
    old = eng.state
    for st in old["stations"].values():
        st.pop("interlock")
        st["safety_stop"] = False
    old.pop("dyn")
    old["variables"] = {"weld.tip_temp": 45}
    up = Engine(old)
    assert up.state["variables"]["weld.plc_state"] == "running"
    assert all("interlock" in st and "safety_stop" not in st for st in up.state["stations"].values())


def test_instrument_tags_resolution_and_deadband():
    cfg = Engine().cfg
    defs = cfg["variable_defs"]
    tags = [d["tag"] for d in defs.values()]
    assert len(tags) == len(set(tags))  # repères ISA-5.1 uniques
    assert defs["weld.water_flow"]["tag"].startswith("FT-2") and defs["stamp.estop_ok"]["tag"].startswith("HS-1")
    assert defs["weld.water_flow"]["deadband_pct"] == 5 and defs["weld.tip_temp"]["deadband_pct"] == 1


def test_deadband_keeps_alarm_until_value_leaves_the_band():
    from twin.variables import status_of
    d = Engine().cfg["variable_defs"]["weld.water_flow"]  # alerte < 5 L/min, bande morte 5 %
    assert status_of(d, 4.9) == "warning"
    assert status_of(d, 5.1, prev="warning") == "warning"   # dans la bande (5,0 à 5,25)
    assert status_of(d, 5.3, prev="warning") == "normal"    # sorti de la bande
    assert status_of(d, 5.1, prev="normal") == "normal"     # la bande ne joue qu'au retour
