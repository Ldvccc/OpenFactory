"""Les deux scénarios de panne : usure (`wear`) et surcadence (`overload`)."""

from __future__ import annotations

import copy
import math

from . import line as line_mod
from .variables import interp, noise_factor


def scenario_specs(cfg: dict) -> dict:
    return {k: v for k, v in cfg["scenarios"].items() if not k.startswith("_")}


# ---------------------------------------------------------------- injection
def inject(engine, scenario_id: str, params: dict | None = None) -> dict:
    from .engine import TwinError

    specs = scenario_specs(engine.cfg)
    if scenario_id not in specs:
        raise TwinError(f"Unknown scenario: {scenario_id!r}. Available scenarios: {', '.join(specs)}.")
    current = engine.state.get("scenario")
    if current and current.get("active"):
        raise TwinError(f"Scenario {current['id']!r} is already active. Reset before injecting another one.")
    spec = specs[scenario_id]
    params = _check_params(scenario_id, spec.get("params", {}), params or {})
    s = engine.state
    # Pause du scénario scripté (démo injectée en début de poste). Injecté plus tard, après cette
    # heure, le scénario garde la pause réelle de l'usine au lieu d'une pause déjà passée.
    if spec["break"]["start_min"] > engine.minute:
        s["breaks"] = [dict(spec["break"])]
    sc = {
        "id": scenario_id,
        "label": spec["label"],
        "injected_at_min": engine.minute,
        "active": True,
        "params": params,
        "resolved_at_min": None,
    }
    if scenario_id == "wear":
        sc.update({"station": spec["station"], "wear_min": 0.0, "failed": False})
        engine.log("scenario_injected", f"Injected: {spec['label']}.", notify=False, scenario=scenario_id)
    elif scenario_id == "overload":
        sc["request_open"] = True
        s["target_increase_pct"] = params["x"]
        engine.log("scenario_injected", f"{spec['request_title']} : +{params['x']:g} % "
                   f"(target rate {line_mod.target_rate_vph(engine.cfg, s):g} veh/h).",
                   notify=True, scenario=scenario_id, params=params)
    s["scenario"] = sc
    engine.refresh()
    return sc


def _check_params(scenario_id: str, spec: dict, params: dict) -> dict:
    from .engine import TwinError

    unknown = set(params) - set(spec)
    if unknown:
        raise TwinError(f"Unknown parameter(s) for {scenario_id}: {', '.join(sorted(unknown))}.")
    out = {}
    for name, p in spec.items():
        v = params.get(name, p.get("default"))
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            raise TwinError(f"{scenario_id}.{name} : nombre attendu.")
        if not p["min"] <= v <= p["max"]:
            raise TwinError(f"{scenario_id}.{name} = {v:g} hors bornes [{p['min']}, {p['max']}].")
        out[name] = float(v)
    return out


# ---------------------------------------------------------------- dynamique
def active(engine, scenario_id: str) -> dict | None:
    sc = engine.state.get("scenario")
    return sc if sc and sc["id"] == scenario_id and sc["active"] else None


def wear_rate(engine) -> float:
    spec = engine.cfg["scenarios"]["wear"]
    st = engine.state["stations"][spec["station"]]
    limit = st.get("capacity_limit_vph")
    if limit is None:
        return 1.0
    pts = spec["degraded_wear_rate"]["points"]
    return interp([p[0] for p in pts], [p[1] for p in pts], limit)


def after_production(engine) -> None:
    sc = active(engine, "wear")
    if sc and not sc["failed"]:
        st = engine.state["stations"][sc["station"]]
        if not line_mod.station_down(engine.state, st):
            sc["wear_min"] += wear_rate(engine)


def check_failures(engine) -> None:
    s = engine.state
    sc = active(engine, "wear")
    if sc and not sc["failed"]:
        spec = engine.cfg["scenarios"]["wear"]
        if sc["wear_min"] >= spec["failure_at_wear_min"] - 1e-9:
            sc["failed"] = True
            st = s["stations"][sc["station"]]
            engine.stop_station(st["id"], spec["downtime_min"], reason="breakdown", restore=True)
            engine.log("breakdown", f"Breakdown: {st['name']} (cooling circuit). Stopped for "
                       f"{spec['downtime_min']} min.", notify=True, station=st["id"])
    downtime = engine.cfg["line"]["breakdown_downtime_min"]
    for st in s["stations"].values():
        st["damage_peak"] = max(st.get("damage_peak", 0.0), st["damage"])
        if st["damage"] >= 1.0 - 1e-9 and st["down_until"] is None:
            st["damage"] = 1.0
            engine.stop_station(st["id"], downtime, reason="breakdown", restore=True)
            engine.log("breakdown", f"Breakdown: {st['name']} (overspeed wear). Stopped for {downtime} min.",
                       notify=True, station=st["id"])


def apply_values(engine, vals: dict, replayed: frozenset | set = frozenset()) -> None:
    cfg, s = engine.cfg, engine.state
    for sig in cfg["scenarios"]["overload"].get("signature", []):
        sid = sig["variable"].split(".")[0]
        if sig["variable"] in vals and sid in s["stations"]:
            damage = min(1.0, s["stations"][sid]["damage"])
            if sig["variable"] in replayed:
                # Mesure réelle rejouée : la surcadence s'ajoute comme un écart au signal réel.
                vals[sig["variable"]] = vals[sig["variable"]] + sig["per_damage"] * damage
            else:
                exact = sig["base"] + sig["per_damage"] * damage
                vals[sig["variable"]] = exact * noise_factor(engine, sig["variable"])
    sc = active(engine, "wear")
    if sc:
        spec = cfg["scenarios"]["wear"]
        prof = spec["profile"]
        w = min(sc["wear_min"], spec["failure_at_wear_min"])
        for var, ys in prof.items():
            if var in ("minutes", "_comment"):
                continue
            vals[var] = interp(prof["minutes"], ys, w)
        if sc["failed"]:
            vals.update(spec["on_failure_values"])


def on_restore(engine, sid: str) -> None:
    sc = active(engine, "wear")
    if sc and sc["station"] == sid:
        sc["active"] = False
        sc["resolved_at_min"] = engine.minute
        engine.state["guardrails"] = [g for g in engine.state["guardrails"] if g["station"] != sid]
        engine.log("scenario_resolved", "Body-in-white cooling circuit repaired: variables back to nominal.",
                   notify=True, scenario="wear")


# ---------------------------------------------------------------- options
def standard_options(engine) -> list[dict]:
    from .engine import TwinError

    sc = engine.state.get("scenario")
    if not sc or not sc.get("active"):
        raise TwinError("No active scenario: provide your own options (list of actions).")
    if sc["id"] == "wear":
        out = []
        for oid, o in engine.cfg["scenarios"]["wear"]["options"].items():
            opt = copy.deepcopy(o)
            opt["id"] = oid
            out.append(opt)
        return out
    return _overload_options(engine)


def _overload_options(engine) -> list[dict]:
    spec = engine.cfg["scenarios"]["overload"]
    labels = spec["options"]
    x = engine.state["target_increase_pct"]
    order = line_mod.station_order(engine.cfg)
    opt_a = {"id": "A", "label": labels["A"]["label"].format(x=f"{x:g}"), "actions": []}

    x_safe = 0
    for xi in range(int(math.floor(x)), -1, -1):
        trial = {"id": "B", "actions": [{"type": "set_target_increase", "pct": xi}]}
        if not engine.simulate_option(trial)["breakdowns"]:
            x_safe = xi
            break
    opt_b = {"id": "B", "label": labels["B"]["label"].format(x_safe=x_safe),
             "actions": [{"type": "set_target_increase", "pct": x_safe}]}
    options = [opt_a, opt_b]

    if engine.next_break() is not None:
        duration = labels["C"].get("maintenance_duration_min", 15)
        stations: list[str] = []
        for _ in order:
            acts = [{"type": "schedule_maintenance", "station": sid, "at_min": "next_break", "duration_min": duration}
                    for sid in stations]
            res = engine.simulate_option({"id": "C", "actions": acts})
            new = {b["station"] for b in res["breakdowns"]} - set(stations)
            if not new:
                break
            stations += [sid for sid in order if sid in new]
        names = ", ".join(engine.state["stations"][sid]["name"] for sid in stations) or "no station"
        options.append({
            "id": "C",
            "label": labels["C"]["label"].format(x=f"{x:g}", stations=names),
            "actions": [{"type": "schedule_maintenance", "station": sid, "at_min": "next_break",
                         "duration_min": duration} for sid in stations],
        })
    return options
