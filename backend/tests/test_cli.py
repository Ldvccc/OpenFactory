import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
TOKEN = "jeton-astreinte-demo"


@pytest.fixture
def cli(tmp_path):
    base_env = {k: v for k, v in os.environ.items() if not k.startswith("TWIN_")}
    base_env.update(TWIN_HOME=str(tmp_path / "home"), TWIN_EXPORT_FILE=str(tmp_path / "factory_state.json"))

    def run(*args, human=False, token=TOKEN):
        env = dict(base_env)
        if human:
            env["TWIN_HUMAN_TOKEN"] = token
        p = subprocess.run([sys.executable, "-m", "twin", *args], cwd=BACKEND, env=env,
                           capture_output=True, encoding="utf-8", timeout=120)
        return json.loads(p.stdout), p.returncode

    run.export = tmp_path / "factory_state.json"
    return run


def test_full_wear_flow(cli):
    out, code = cli("init-token", human=True)
    assert code == 0, out
    out, code = cli("inject", "wear")  # l'agent n'a pas le jeton
    assert code == 1 and "jeton" in out["error"]
    out, code = cli("inject", "wear", human=True)
    assert code == 0 and out["scenario"]["id"] == "wear"
    out, _ = cli("tick", "10")
    assert out["minute"] == 10
    assert any(a["title"] == "Refroidissement insuffisant" for a in out["open_alarms"])
    out, _ = cli("history", "weld.tip_temp", "--last", "3")
    assert [h["value"] for h in out["history"]][-1] == 71
    out, _ = cli("simulate")
    lost = {o["id"]: o["vehicles_lost"] for o in out["simulation"]["options"]}
    assert lost == pytest.approx({"A": 10, "B": 0, "C": 40}, abs=3)
    out, _ = cli("propose", "--option", "B", "--rationale", "0 véhicule perdu")
    act = out["action"]["id"]
    assert out["action"]["status"] == "pending"
    out, code = cli("approve", act)  # l'agent tente d'approuver : refusé
    assert code == 1
    out, code = cli("approve", act, human=True, token="faux-jeton-123")
    assert code == 1
    out, code = cli("approve", act, human=True)
    assert code == 0 and out["action"]["status"] == "approved"
    out, _ = cli("status")
    st = out["state"]
    assert st["stations"][1]["capacity_limit_vph"] == 45
    assert st["agent"]["step"] == "monitoring"
    assert {o["id"] for o in st["agent"]["options"]} == {"A", "B", "C"}


def test_export_contract(cli):
    cli("export")
    data = json.loads(cli.export.read_text(encoding="utf-8"))
    for key in ("schema_version", "clock", "scenario", "kpis", "stations", "buffers", "variables",
                "history", "alarms", "context", "agent", "pending_action", "chat"):
        assert key in data
    types = {v["type"] for v in data["variables"]}
    assert types == {"analog", "enum", "tor"}
    ids = {v["id"] for v in data["variables"]}
    assert {"marry.health_pct", "marry.load_pct", "weld.flow_ok", "paint.fire_alarm"} <= ids
    estop = next(v for v in data["variables"] if v["id"] == "weld.estop_ok")
    assert estop["safety"] is True and estop["editable"] is False
    assert data["kpis"]["shift_target_veh"] == 460


def test_bad_action_rejected(cli):
    out, code = cli("propose", "--actions", '{"type": "open_valve", "station": "weld"}')
    assert code == 1 and "non autorisée" in out["error"]


def test_run_advances_clock_and_respects_pause(cli):
    out, code = cli("run", "--speed", "60000", "--max-steps", "3")
    assert code == 0 and out["stopped_at_min"] == 3
    cli("clock", "pause")
    cli("run", "--speed", "60000", "--max-steps", "2")
    out, _ = cli("status")
    assert out["state"]["clock"]["sim_minute"] == 3
