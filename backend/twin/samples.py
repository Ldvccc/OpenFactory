"""Génère shared/samples/ : des échanges réels (pas inventés) entre l'agent et le jumeau.

Joue le scénario wear de bout en bout sur une usine temporaire, en passant par les vraies
couches (API, serveur MCP, persistance, journal), et enregistre chaque format tel qu'il sort.
"""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

from . import export as export_mod

AGENT_KEY = "exemple-cle-agent"
HUMAN_TOKEN = "exemple-jeton-humain"


def _dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def _trim_state(state: dict) -> dict:
    """Allège un état pour la lecture (les listes longues sont coupées, le format reste exact)."""
    s = json.loads(json.dumps(state))
    if len(s.get("variables", [])) > 6:
        s["variables"] = s["variables"][:6] + [f"... {len(state['variables']) - 6} variables de plus, même format"]
    s["stations"] = s["stations"][:2] + [f"... {len(state['stations']) - 2} postes de plus, même format"]
    for st in s["stations"]:
        if isinstance(st, dict):
            st["machines"] = st["machines"][:1] + ["... autres machines, même format"]
    s["events"] = s["events"][-3:]
    return s


def generate(out_dir: str | Path) -> list[str]:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    old_home = os.environ.get("TWIN_HOME")
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["TWIN_HOME"] = tmp
        try:
            written = _scenario(Path(tmp), out)
        finally:
            if old_home is None:
                os.environ.pop("TWIN_HOME", None)
            else:
                os.environ["TWIN_HOME"] = old_home
    return written


def _scenario(home: Path, out: Path) -> list[str]:
    from . import auth
    from .mcp import McpServer
    from .runner import wake_message
    from .store import Store, run_folder
    from .web import TwinAPI

    auth.init_token(HUMAN_TOKEN)
    auth.init_agent_key(AGENT_KEY, HUMAN_TOKEN)
    store = Store(home, export_path=None)
    api = TwinAPI(store)
    mcp = McpServer(api)
    files: list[str] = []

    def save(name, data):
        _dump(out / name, data)
        files.append(name)

    def human(fn, body=None, params=None):
        return fn({"role": "human", "token": HUMAN_TOKEN, "body": body or {}, "query": {}, "params": params or {}})

    def rpc(method, params=None, msg_id=1):
        msg = {"jsonrpc": "2.0", "id": msg_id, "method": method, **({"params": params} if params is not None else {})}
        return msg, mcp.handle(msg, "agent", AGENT_KEY)

    # --- l'astreinte lance la démo ; l'usine tourne jusqu'à la pré-alerte (pause automatique)
    human(api.demo, {"scenario": "wear", "speed": 60})
    tick = human(api.tick, {"minutes": 30})
    early = wake_message(tick["minute"], [e for e in tick["events"] if e.get("notify")])
    _, fc = rpc("tools/call", {"name": "get_forecast", "arguments": {}}, 20)
    fc_req = {"jsonrpc": "2.0", "id": 20, "method": "tools/call", "params": {"name": "get_forecast", "arguments": {}}}
    fc["result"]["content"][0]["text"] = "<même JSON que structuredContent, sérialisé en texte>"
    # --- l'astreinte relance l'horloge ; l'usine tourne jusqu'à l'alarme
    human(api.clock, {"mode": "resume"})
    tick = human(api.tick, {"minutes": 30})
    alarm = wake_message(tick["minute"], [e for e in tick["events"] if e.get("notify")])
    # --- point de veille : usine sans panne, une heure plus tard
    from .engine import Engine
    quiet = Engine()
    quiet.tick(60)
    digest = wake_message(60, [e for e in quiet.state["events"] if e["type"] == "digest"])
    blocks = [("Pré-alerte (early_warning) : l'horloge se fige avant l'alarme", early),
              ("Alarme : l'horloge se fige", alarm),
              ("Point de veille (toutes les 60 min simulées) : l'usine continue de tourner", digest)]
    text = "# Textes reçus par l'agent au réveil (webhook OpenClaw POST /hooks/wake, corps ci-dessous)\n\n"
    for title, m in blocks:
        text += f"## {title}\n{m}\n\n"
    text += "# Corps du webhook envoyé par le jumeau (agentId si TWIN_WAKE_AGENT est défini) :\n"
    text += json.dumps({"text": early, "mode": "now", "agentId": "<id agent>"}, ensure_ascii=False, indent=2) + "\n"
    (out / "01_wake_messages.txt").write_text(text, encoding="utf-8", newline="\n")
    files.append("01_wake_messages.txt")
    save("14_mcp_get_forecast.json", {"note": "Appel fait à la pré-alerte (minute 5), avant toute alarme.",
                                      "request": fc_req, "response": fc})

    req, res = rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                  "clientInfo": {"name": "openclaw", "version": "2026.12.2"}})
    save("02_mcp_initialize.json", {"request": req, "response": res})
    req, res = rpc("tools/list", msg_id=2)
    save("03_mcp_tools_list.json", {"request": req, "response": res})

    req, res = rpc("tools/call", {"name": "get_state", "arguments": {}}, 3)
    res_short = json.loads(json.dumps(res))
    res_short["result"]["structuredContent"]["state"] = _trim_state(res["result"]["structuredContent"]["state"])
    res_short["result"]["content"][0]["text"] = "<même JSON que structuredContent, sérialisé en texte>"
    save("04_mcp_get_state.json", {"request": req, "response": res_short})

    req, res = rpc("tools/call", {"name": "get_history", "arguments": {"variable": "weld.water_flow", "last": 5}}, 4)
    save("05_mcp_get_history.json", {"request": req, "response": res})

    rpc("tools/call", {"name": "record_diagnosis", "arguments": {
        "root_cause": "Circuit de refroidissement partiellement bouché", "confidence": 0.85,
        "evidence": ["weld.water_flow 8,0 -> 4,8 L/min", "weld.water_in_temp stable à 20 °C"]}}, 5)
    req, res = rpc("tools/call", {"name": "simulate", "arguments": {}}, 6)
    res["result"]["content"][0]["text"] = "<même JSON que structuredContent, sérialisé en texte>"
    save("06_mcp_simulate.json", {"request": req, "response": res})

    req, res = rpc("tools/call", {"name": "propose_action", "arguments": {
        "option": "B", "rationale": "0 véhicule perdu pour 4 000 €, réparation pendant la pause"}}, 7)
    action_id = res["result"]["structuredContent"]["action"]["id"]
    res["result"]["content"][0]["text"] = "<même JSON que structuredContent, sérialisé en texte>"
    save("07_mcp_propose_action.json", {"request": req, "response": res})

    req, res = rpc("tools/call", {"name": "propose_action", "arguments": {
        "actions": [{"type": "set_capacity", "station": "weld", "capacity_vph": 10}], "rationale": "test"}}, 8)
    save("08_mcp_tool_error.json", {"note": "Erreur métier : renvoyée dans le résultat (isError), pas en exception.",
                                    "request": req, "response": res})

    approved = human(api.approve, params={"action_id": action_id})
    save("09_http_human_approve.json", {
        "note": "Décision humaine : seul le jeton humain l'autorise. Avec la clé agent, l'API répond 403.",
        "request": {"method": "POST", "url": f"/api/v1/actions/{action_id}/approve",
                    "headers": {"Authorization": "Bearer <jeton humain>"}, "body": {}},
        "response": {"ok": True, **approved},
        "agent_attempt": {"status": 403, "body": {"ok": False, "error":
                          "Réservé à l'humain (astreinte) : l'agent ne peut pas faire cette action."}}})

    human(api.tick, {"minutes": 120})
    eng = api.read()
    kinds = {}
    for e in eng.state["events"]:
        kinds.setdefault(e["type"], e)
    save("10_engine_events.json", {"note": "Un exemple par type d'événement rencontré dans ce scénario.",
                                   "events": list(kinds.values())})

    folder = run_folder(store, eng.state["export"]["run_id"])
    journal = (folder / "journal.jsonl").read_text(encoding="utf-8").splitlines()
    (out / "11_journal.jsonl").write_text("\n".join(journal[:25]) + "\n", encoding="utf-8", newline="\n")
    files.append("11_journal.jsonl")
    csv_lines = (folder / "timeseries.csv").read_text(encoding="utf-8").splitlines()
    (out / "12_timeseries.csv").write_text("\n".join(csv_lines[:16]) + "\n", encoding="utf-8", newline="\n")
    files.append("12_timeseries.csv")

    state = _trim_state(export_mod.build_summary(eng, all_variables=True))
    ev = eng.state["events"][-1]
    (out / "13_sse_frames.txt").write_text(
        "# GET /api/v1/stream?view=all  (Content-Type: text/event-stream)\n"
        "# Trames réelles ; le 'data' de state est coupé ici pour la lecture.\n\n"
        f"event: state\nid: {eng.state['seq']['event']}\ndata: {json.dumps(state, ensure_ascii=False)[:600]}…\n\n"
        f"event: engine_event\nid: {ev['seq']}\ndata: {json.dumps(ev, ensure_ascii=False)}\n\n"
        ": ping\n\n", encoding="utf-8", newline="\n")
    files.append("13_sse_frames.txt")
    return files
