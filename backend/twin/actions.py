"""Liste fermée d'actions : validation des paramètres, résolution des modèles, exécution."""

from __future__ import annotations

import math

TEMPLATES = ("now", "next_break", "until_next_break")


def action_specs(cfg: dict) -> dict:
    return {k: v for k, v in cfg["actions"].items() if not k.startswith("_")}


def requires_approval(cfg: dict, action: dict) -> bool:
    return bool(action_specs(cfg)[action["type"]].get("requires_approval", True))


def resolve_template(engine, value):
    """Remplace 'now', 'next_break', 'until_next_break' par des minutes absolues ou des durées."""
    from .engine import TwinError

    if not isinstance(value, str) or value not in TEMPLATES:
        return value
    if value == "now":
        return engine.minute
    brk = engine.next_break()
    if brk is None:
        raise TwinError("No upcoming break in this shift.")
    start = max(brk["start_min"], engine.minute)
    if value == "next_break":
        return start
    return max(1, start - engine.minute)


def normalize(engine, action) -> dict:
    """Valide une action (type autorisé, paramètres connus et bornés) et la rend concrète."""
    from .engine import TwinError

    specs = action_specs(engine.cfg)
    if not isinstance(action, dict):
        raise TwinError("An action must be a JSON object.")
    kind = action.get("type")
    if kind not in specs:
        raise TwinError(f"Action not allowed: {kind!r}. Allowed actions: {', '.join(specs)}.")
    spec = specs[kind]
    unknown = set(action) - {"type"} - set(spec["params"])
    if unknown:
        raise TwinError(f"Unknown parameter(s) for {kind}: {', '.join(sorted(unknown))}.")
    out: dict = {"type": kind}
    for name, p in spec["params"].items():
        raw = action.get(name)
        if raw is None:
            if not p.get("optional"):
                raise TwinError(f"Missing parameter for {kind}: {name}.")
            if "default" not in p:
                continue
            raw = p["default"]
        value = resolve_template(engine, raw)
        out[name] = _check_param(engine, kind, name, p, value, out)
    return out


def _check_param(engine, kind, name, p, value, partial):
    from .engine import TwinError

    ptype = p["type"]
    if ptype == "station":
        if value not in engine.state["stations"]:
            raise TwinError(f"{kind}.{name} : poste inconnu {value!r}.")
        return value
    if ptype == "text":
        if not isinstance(value, str) or len(value) > p.get("max_len", 300):
            raise TwinError(f"{kind}.{name}: invalid or too long text.")
        return value
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise TwinError(f"{kind}.{name}: number expected, got {value!r}.")
    value = float(value)
    if ptype == "minute":
        value = int(round(value))
        lo, hi = engine.minute, engine.minute + p.get("max_ahead", 480)
        if not lo <= value <= hi:
            raise TwinError(f"{kind}.{name} = {value} hors bornes [{lo}, {hi}].")
        return value
    lo, hi = p.get("min"), p.get("max")
    if "min_pct_nominal" in p or "max_pct_nominal" in p:
        nominal = engine.state["stations"][partial["station"]]["capacity_vph"]
        lo = nominal * p.get("min_pct_nominal", 0) / 100.0
        hi = nominal * p.get("max_pct_nominal", 100) / 100.0
    if (lo is not None and value < lo - 1e-9) or (hi is not None and value > hi + 1e-9):
        raise TwinError(f"{kind}.{name} = {value:g} hors bornes [{lo:g}, {hi:g}].")
    return value


def execute(engine, action: dict, source: str | None = None) -> None:
    """Exécute une action déjà normalisée (validation humaine supposée acquise)."""
    kind = action["type"]
    names = {sid: st["name"] for sid, st in engine.state["stations"].items()}
    if kind == "stop_station":
        engine.stop_station(action["station"], action["duration_min"], reason="stop")
        engine.log("action_executed", f"{names[action['station']]} stopped for {action['duration_min']:g} min.",
                   action=action, source=source)
    elif kind == "set_capacity":
        engine.set_capacity_limit(action["station"], action["capacity_vph"], action.get("duration_min"))
        dur = action.get("duration_min")
        txt = f" for {dur:g} min" if dur else ""
        engine.log("action_executed", f"{names[action['station']]} limited to {action['capacity_vph']:g} veh/h{txt}.",
                   action=action, source=source)
    elif kind == "set_target_increase":
        engine.state["target_increase_pct"] = action["pct"]
        engine.log("action_executed", f"Target rate: +{action['pct']:g} %.", action=action, source=source)
    elif kind in ("schedule_repair", "schedule_maintenance"):
        if action["at_min"] <= engine.minute:
            start_intervention(engine, action, source)
        else:
            engine.state["scheduled"].append({"at": action["at_min"], "action": action, "source": source})
            what = "Repair" if kind == "schedule_repair" else "Preventive maintenance"
            engine.log("action_scheduled", f"{what} of {names[action['station']]} scheduled at minute "
                       f"{action['at_min']} ({action['duration_min']:g} min).", action=action, source=source)
    elif kind == "escalate":
        engine.escalate(action.get("reason") or "Escalation requested by the agent.", by="agent")


def start_intervention(engine, action: dict, source: str | None) -> None:
    kind = action["type"]
    st = engine.state["stations"][action["station"]]
    if kind == "schedule_repair":
        if st["down_reason"] == "breakdown":
            # Une équipe de réparation intervient sur un poste en panne : la durée de réparation remplace
            # l'immobilisation restante (panne « jusqu'à réparation » ou casse).
            st["down_until"] = engine.minute + int(round(action["duration_min"]))
            st["down_reason"] = "repair"
            st["restore_on_end"] = True
        else:
            engine.stop_station(st["id"], action["duration_min"], reason="repair", restore=True)
        engine.log("intervention_started", f"Repair of {st['name']}: {action['duration_min']:g} min.",
                   notify=True, station=st["id"], source=source)
    else:
        cost = action_specs(engine.cfg)["schedule_maintenance"].get("cost_eur", 0)
        engine.state["kpis"]["extra_costs_eur"] += cost
        engine.stop_station(st["id"], action["duration_min"], reason="maintenance", restore=True)
        engine.log("intervention_started", f"Preventive maintenance of {st['name']}: {action['duration_min']:g} min "
                   f"({cost} €).", notify=True, station=st["id"], source=source)
