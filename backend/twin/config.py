"""Chargement des fichiers de configuration (ligne, variables, scénarios, actions)."""

from __future__ import annotations

import json
from pathlib import Path

CONFIG_DIR = Path(__file__).parent / "config"
CONFIG_FILES = ("line", "variables", "scenarios", "actions", "plc")


def load_config(config_dir: str | Path | None = None) -> dict:
    directory = Path(config_dir) if config_dir else CONFIG_DIR
    cfg: dict = {}
    for name in CONFIG_FILES:
        path = directory / f"{name}.json"
        if path.exists():
            with open(path, encoding="utf-8") as f:
                cfg[name] = json.load(f)
        else:
            cfg[name] = {}
    cfg["variable_defs"] = build_variable_defs(cfg)
    cfg["safety_vars"] = {}
    for vid, d in cfg["variable_defs"].items():
        if d["type"] == "tor" and d["safety"]:
            cfg["safety_vars"].setdefault(d["station"], []).append(vid)
    return cfg


def build_variable_defs(cfg: dict) -> dict:
    """Aplatis variables.json en {variable_id: définition}, dans l'ordre ligne > machine > type.

    Remplit aussi cfg["machines"] = {station: [{id, label, variables: [...]}]}.
    """
    spec = cfg.get("variables") or {}
    common = spec.get("common_machine")
    per_station = spec.get("stations", {})
    defs: dict = {}
    cfg["machines"] = {}
    for station in cfg.get("line", {}).get("stations", []):
        sid = station["id"]
        machines = list(per_station.get(sid, {}).get("machines", []))
        if common:
            machines.append(common)
        cfg["machines"][sid] = []
        for m in machines:
            entry = {"id": m["id"], "label": m["label"], "variables": []}
            cfg["machines"][sid].append(entry)
            for vtype in ("analog", "enum", "tor"):
                for item in m.get(vtype, []):
                    d = _normalize(dict(item), sid, m, vtype)
                    d["index"] = len(defs)
                    defs[d["id"]] = d
                    entry["variables"].append(d["id"])
    return defs


def _normalize(d: dict, sid: str, machine: dict, vtype: str) -> dict:
    key = d.pop("key")
    d.update(id=f"{sid}.{key}", key=key, station=sid, machine=machine["id"], machine_label=machine["label"],
             type=vtype)
    d.setdefault("editable", False)
    d.setdefault("prio", 1)
    d.setdefault("safety", False)
    if vtype == "tor":
        d.setdefault("signal", False)
        d.setdefault("normal", None if d["signal"] else True)
        d.setdefault("severity", None if d["signal"] else "warning")
    else:
        d.setdefault("direction", None)
        d.setdefault("warn", None)
        d.setdefault("crit", None)
    if vtype == "analog":
        d.setdefault("noise_pct", 1.0 if d["prio"] >= 2 else 0.5)
        d.setdefault("model", {"type": "noise", "pct": d["noise_pct"]})
    return d
