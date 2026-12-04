"""Automate de poste simulé : verrouillages, état, sorties (marche, défaut, andon), battement de vie.

À chaque tick, l'automate lit l'image des entrées (valeurs des capteurs, y compris les
signaux forcés sur le terrain), applique ses verrouillages puis écrit ses sorties. Un
verrouillage coupe la marche du poste (line.station_down) jusqu'à ce que la cause disparaisse.
"""

from __future__ import annotations

from . import line as line_mod

PLC_KEYS = {"plc_state", "andon", "run_cmd", "heartbeat", "scan_ms"}


def interlocks(cfg: dict, sid: str) -> list[dict]:
    out = []
    for il in cfg.get("plc", {}).get("interlocks", []):
        if il["station"] in ("*", sid):
            out.append(dict(il, variable=il["variable"].replace("{s}", sid)))
    return out


def plc_state(engine, st: dict) -> str:
    il = st.get("interlock")
    if il:
        return "safety" if il["kind"] == "safety" else "interlock"
    if st["down_reason"] == "breakdown":
        return "breakdown"
    if st["down_reason"] in ("repair", "maintenance"):
        return st["down_reason"]
    if line_mod.station_down(engine.state, st):
        return "stopped"
    if engine.on_break():
        return "break"
    if st["flow_state"] in ("starved", "blocked"):
        return st["flow_state"]
    return "running"


def scan(engine, vals: dict) -> None:
    cfg, s = engine.cfg, engine.state
    defs = cfg["variable_defs"]
    scan_ms = cfg.get("plc", {}).get("scan_ms_nominal", 8)
    for sid, st in s["stations"].items():
        hits = [il for il in interlocks(cfg, sid) if vals.get(il["variable"]) == il["stop_when"]]
        new = None
        if hits:
            new = {"kind": "safety" if any(h["kind"] == "safety" for h in hits) else "process",
                   "variables": [h["variable"] for h in hits], "labels": [h["label"] for h in hits]}
        old = st.get("interlock")
        if old != new:
            st["interlock"] = new
            if new:
                what = "Défaut de sécurité" if new["kind"] == "safety" else "Verrouillage automate"
                engine.log("interlock", f"{what} sur {st['name']} : {', '.join(new['labels'])}. Poste arrêté par "
                           "l'automate, intervention humaine requise.", notify=True, station=sid,
                           variables=new["variables"], interlock_kind=new["kind"])
            else:
                engine.log("interlock_cleared", f"Verrouillage levé sur {st['name']} : l'automate autorise la marche.",
                           notify=True, station=sid)
        down = line_mod.station_down(s, st)
        state = plc_state(engine, st)
        _set(vals, defs, f"{sid}.running", not down)
        _set(vals, defs, f"{sid}.fault", st["down_reason"] == "breakdown" or bool(new and new["kind"] == "process"))
        _set(vals, defs, f"{sid}.run_cmd", not down and not engine.on_break())
        _set(vals, defs, f"{sid}.plc_state", state)
        _set(vals, defs, f"{sid}.heartbeat", (s["minute"] * 60_000 // scan_ms) % 65_536)


def andon(engine, vals: dict, statuses: dict) -> None:
    """Colonne lumineuse : rouge (casse, verrouillage, critique), orange, bleu (pause), vert."""
    defs = engine.cfg["variable_defs"]
    worst: dict = {}
    for vid, d in defs.items():
        if d["key"] in PLC_KEYS or d["key"] in ("running", "fault"):
            continue
        status = statuses.get(vid)
        if status in ("warning", "critical"):
            prev = worst.get(d["station"])
            worst[d["station"]] = "critical" if "critical" in (status, prev) else "warning"
    for sid in engine.state["stations"]:
        state = vals.get(f"{sid}.plc_state")
        if state in ("breakdown", "interlock", "safety") or worst.get(sid) == "critical":
            color = "red"
        elif worst.get(sid) == "warning" or state in ("repair", "maintenance", "stopped", "starved", "blocked"):
            color = "orange"
        elif state == "break":
            color = "blue"
        else:
            color = "green"
        _set(vals, defs, f"{sid}.andon", color)
        if f"{sid}.andon" in statuses:
            statuses[f"{sid}.andon"] = "normal"


def _set(vals: dict, defs: dict, vid: str, value) -> None:
    if vid in defs:
        vals[vid] = value
