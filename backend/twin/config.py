"""Chargement des fichiers de configuration (ligne, variables, scénarios, actions)."""

from __future__ import annotations

import json
from pathlib import Path

CONFIG_DIR = Path(__file__).parent / "config"
CONFIG_FILES = ("line", "variables", "scenarios", "actions", "plc", "equipment", "datasets", "planning", "archive")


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
    deadbands = {k: v for k, v in spec.get("deadband_pct", {}).items() if not k.startswith("_")}
    resolutions = {k: v for k, v in spec.get("resolution", {}).items() if not k.startswith("_")}
    for area, station in enumerate(cfg.get("line", {}).get("stations", []), start=1):
        sid = station["id"]
        machines = list(per_station.get(sid, {}).get("machines", []))
        if common:
            machines.append(common)
        cfg["machines"][sid] = []
        for mi, m in enumerate(machines, start=1):
            entry = {"id": m["id"], "label": m["label"], "variables": []}
            equipment = cfg.get("equipment", {}).get(sid, {}).get(m["id"])
            if equipment:
                entry["equipment"] = equipment  # équipement de référence (fiche constructeur, sources)
            if m.get("fault"):
                entry["fault"] = dict(m["fault"])
                ds = cfg.get("datasets", {}).get(m["fault"].get("dataset", ""))
                if ds:
                    entry["fault"]["modes"] = {k: v["label"] for k, v in ds["sequences"].items() if k != "healthy"}
            cfg["machines"][sid].append(entry)
            for vtype in ("analog", "enum", "tor"):
                for item in m.get(vtype, []):
                    d = _normalize(dict(item), sid, m, vtype)
                    d["index"] = len(defs)
                    # Repère d'instrument façon ISA-5.1 : lettres de fonction - zone, machine, rang.
                    d["tag"] = f"{d.get('isa') or _isa_letters(d)}-{area}{mi}{len(entry['variables']) + 1:02d}"
                    for ds_id, ds in cfg.get("datasets", {}).items():
                        if not ds_id.startswith("_") and d["id"] in ds.get("variables", {}):
                            d["dataset"] = ds_id  # signal réel rejoué
                    if vtype == "analog":
                        d.setdefault("deadband_pct", deadbands.get(d.get("unit"), deadbands.get("default", 0)))
                        d.setdefault("resolution", resolutions.get(d.get("unit")))
                    defs[d["id"]] = d
                    entry["variables"].append(d["id"])
    return defs


ISA_BY_UNIT = {"°C": "TT", "L/min": "FT", "m/s": "FT", "bar": "PT", "Pa": "PDT", "A": "IT", "kA": "IT", "V": "ET",
               "mm/s": "VT", "t": "WT", "kN": "WT", "mm": "ZT", "coups/min": "ST", "m/min": "ST", "km/h": "ST",
               "µS/cm": "AT", "pH": "AT", "s": "KI", "ms": "KI", "h": "KI", "min": "KI"}
ISA_BY_KEY = {"estop_ok": "HS", "guard_closed": "ZS", "running": "YS", "fault": "XA", "run_cmd": "YC",
              "plc_state": "YI", "andon": "XL"}


def _isa_letters(d: dict) -> str:
    """Lettres ISA-5.1 déduites du type de mesure (première lettre = grandeur, suivantes = fonction)."""
    if d["key"] in ISA_BY_KEY:
        return ISA_BY_KEY[d["key"]]
    if d["type"] == "tor":
        return "ZS" if d.get("signal") else "XS"
    if d["type"] == "enum":
        return "XI"
    if (d.get("model") or {}).get("type") == "counter":
        return "QQI"  # totalisateur
    return ISA_BY_UNIT.get(d.get("unit"), "XI")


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
