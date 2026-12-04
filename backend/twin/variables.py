"""Valeurs des variables : modèles dynamiques d'affichage, scénarios, statuts.

Les modèles (bruit, charge, thermique, compteur, stock, batterie, impulsion...) rendent
l'usine vivante. Ils sont déterministes (graine fixe) et n'agissent jamais sur le flux :
les résultats des scénarios ne dépendent que de line.py et scenarios.py.
"""

from __future__ import annotations

import math
import operator
import random

from . import line as line_mod

OPS = {">": operator.gt, ">=": operator.ge, "<": operator.lt, "<=": operator.le, "==": operator.eq}
STATEFUL = ("thermal", "counter", "stock", "battery")


def interp(xs: list[float], ys: list[float], x: float) -> float:
    """Interpolation linéaire par morceaux, bornée aux extrémités."""
    if x <= xs[0]:
        return float(ys[0])
    for i in range(1, len(xs)):
        if x <= xs[i]:
            x0, x1, y0, y1 = xs[i - 1], xs[i], ys[i - 1], ys[i]
            return float(y0 + (y1 - y0) * (x - x0) / (x1 - x0))
    return float(ys[-1])


def compare(value, op: str, threshold) -> bool:
    if value is None:
        return False
    return OPS[op](value, threshold)


# ---------------------------------------------------------------- aléa déterministe
def rng(engine, d: dict, hold: int = 1, salt: int = 0) -> random.Random:
    block = engine.state["minute"] // max(1, int(hold))
    seed = ((engine.state["seed"] * 1_000_003 + block) * 1_000_003 + d["index"]) * 31 + salt
    return random.Random(seed)


def noise_term(engine, d: dict, base: float, pct: float | None = None, amp: float | None = None,
               hold: int = 1) -> float:
    if amp is None:
        amp = abs(base) * (pct or 0) / 100.0
    if not amp:
        return 0.0
    # Bruit de mesure gaussien (écart-type = amp/2), borné à ±amp.
    return amp * max(-1.0, min(1.0, rng(engine, d, hold).gauss(0.0, 0.5)))


def noise_factor(engine, vid: str) -> float:
    """Bruit multiplicatif pour une variable pilotée par un scénario (1.0 en simulation)."""
    d = engine.cfg["variable_defs"].get(vid)
    if engine.light or not d or not d.get("noise_pct"):
        return 1.0
    return 1.0 + d["noise_pct"] / 100.0 * rng(engine, d, salt=7).uniform(-1.0, 1.0)


def utilization(engine, sid: str) -> float:
    """Production du poste sur la dernière minute, rapportée à 60 véh/h."""
    st = engine.state["stations"][sid]
    return st["output_last"] * 60.0 / engine.cfg["line"]["base_rate_vph"]


def _initial(d: dict) -> float:
    m = d["model"]
    if m["type"] == "thermal":
        return float(m["full"])
    return float(d.get("nominal") or 0.0)


# ---------------------------------------------------------------- modèles à mémoire
def step_dynamics(engine) -> None:
    """Fait évoluer les modèles à mémoire d'une minute (hors simulation)."""
    dyn = engine.state.setdefault("dyn", {})
    for vid, d in engine.cfg["variable_defs"].items():
        m = d.get("model")
        if not m or m["type"] not in STATEFUL:
            continue
        st = engine.state["stations"][d["station"]]
        u = min(utilization(engine, d["station"]), 1.2)
        v = dyn.get(vid, _initial(d))
        kind = m["type"]
        if kind == "thermal":
            target = m["idle"] + (m["full"] - m["idle"]) * u
            v += (target - v) * (1.0 - math.exp(-1.0 / m["tau"]))
        elif kind == "counter":
            v += m["per_vehicle"] * st["output_last"]
            if "reset_at" in m:
                if (m["per_vehicle"] > 0 and v >= m["reset_at"]) or (m["per_vehicle"] < 0 and v <= m["reset_at"]):
                    v = m["reset_to"]
        elif kind == "stock":
            v -= m["per_min"] * u
            if v <= m["reorder_at"]:
                v += m["refill"]
        elif kind == "battery":
            charging = dyn.get(vid + "#charging", False)
            if charging:
                v = min(100.0, v + m["charge"])
                if v >= m["high"]:
                    charging = False
            else:
                v -= m["drain"] * (0.3 + 0.7 * u)
                if v <= m["low"]:
                    charging = True
            dyn[vid + "#charging"] = charging
        dyn[vid] = v


# ---------------------------------------------------------------- calcul des valeurs
def _analog(engine, d: dict, dyn: dict):
    m = d["model"]
    kind = m["type"]
    nominal = d.get("nominal")
    u = utilization(engine, d["station"])
    if kind in ("const", "replay") or nominal is None and kind not in STATEFUL:
        return nominal
    if kind == "noise":
        v = nominal + noise_term(engine, d, nominal, m.get("pct"), m.get("abs"), m.get("hold", 1))
    elif kind == "load":
        base = m["idle"] + (m["full"] - m["idle"]) * u
        v = base + noise_term(engine, d, base, m.get("pct"))
    elif kind == "binomial":
        r = rng(engine, d, salt=3)
        v = float(sum(r.random() < m["p"] for _ in range(m["n"]))) if u > 0 else 0.0
    elif kind in STATEFUL:
        v = dyn.get(d["id"], _initial(d))
        if kind == "thermal":
            v += noise_term(engine, d, v, m.get("pct"))
    else:  # 'heat' : calculé après les scénarios
        v = nominal
    if "min" in m:
        v = max(m["min"], v)
    if "max" in m:
        v = min(m["max"], v)
    if "decimals" in m:
        v = round(v, m["decimals"])
    elif kind == "counter" and float(m["per_vehicle"]).is_integer():
        v = round(v)
    return v


def _pulse(engine, d: dict) -> bool:
    m = d.get("model") or {}
    if m.get("type") != "pulse":
        return False
    if utilization(engine, d["station"]) <= 0 and not m.get("always"):
        return False
    return rng(engine, d, salt=5).random() < m["p"]


def compute_values(engine) -> dict:
    from . import scenarios  # import local pour éviter les cycles

    cfg, s = engine.cfg, engine.state
    defs = cfg["variable_defs"]
    light = engine.light
    dyn = s.get("dyn", {})
    vals: dict = {}
    for vid, d in defs.items():
        if d["type"] == "tor":
            v = (_pulse(engine, d) if not light else False) if d["signal"] else d["normal"]
        elif d["type"] == "enum":
            v = d.get("nominal")
        else:
            v = d.get("nominal") if light else _analog(engine, d, dyn)
        vals[vid] = v

    if not light:  # état de l'AGV lié à sa batterie
        for vid, d in defs.items():
            m = d.get("model") or {}
            if m.get("type") == "battery" and m.get("state_var") and dyn.get(vid + "#charging"):
                if vals.get(m["state_var"]) == "running":
                    vals[m["state_var"]] = "charging"

    rate = line_mod.target_rate_vph(cfg, s)
    for sid, st in s["stations"].items():
        _set(vals, defs, f"{sid}.load_pct", 100.0 * rate / st["capacity_vph"])
        _set(vals, defs, f"{sid}.health_pct", 100.0 * (1.0 - min(1.0, st["damage"])))
        if f"{sid}.robot_speed" in defs:
            limit = st.get("capacity_limit_vph")
            speed = 100.0 if limit is None else 100.0 * min(1.0, limit / st["capacity_vph"])
            _set(vals, defs, f"{sid}.robot_speed", speed)
        if f"{sid}.cycle_time" in defs:
            cap = line_mod.station_cap_vph(cfg, s, st)
            _set(vals, defs, f"{sid}.cycle_time", 3600.0 / cap if cap > 0 else None)

    from . import replay
    replayed = replay.apply(engine, vals)  # mesures réelles rejouées (jeux de données publics)
    scenarios.apply_values(engine, vals, replayed)

    for vid, d in defs.items():  # modèles dépendant d'autres variables (après scénarios)
        m = d.get("model") or {}
        if m.get("type") == "heat" and not light:
            flow = max(0.5, vals.get(m["flow"]) or 0.5)
            heat = m["idle"] + (1.0 - m["idle"]) * min(utilization(engine, d["station"]), 1.2)
            vals[vid] = (vals.get(m["in"]) or 0.0) + m["k"] * heat / flow

    for rule in cfg["variables"].get("derived_tor", []):
        if rule["id"] in vals:
            vals[rule["id"]] = compare(vals.get(rule["source"]), rule["op"], rule["value"])

    for vid, v in s.get("sensor_overrides", {}).items():
        if vid in vals:
            vals[vid] = v

    defs_ = cfg["variable_defs"]
    for vid, v in vals.items():
        if isinstance(v, float):
            step = defs_[vid].get("resolution")
            vals[vid] = quantize(v, step) if step else round(v, 3)
    return vals


def quantize(value: float, step: float) -> float:
    """Arrondit à la résolution du capteur (ex. 0,1 °C)."""
    decimals = max(0, -int(f"{step:e}".split("e")[1]))
    return round(round(value / step) * step, decimals)


def _set(vals: dict, defs: dict, vid: str, value) -> None:
    if vid in defs:
        vals[vid] = value


RANK = {"normal": 0, "unknown": 0, "warning": 1, "critical": 2}


def status_of(d: dict, v, prev: str | None = None) -> str:
    """Statut d'une variable. Bande morte (EEMUA 191 / ISA-18.2) : une variable en alarme n'en sort
    qu'après être repassée sous le seuil d'au moins deadband_pct % de ce seuil."""
    if d["type"] == "tor":
        if d.get("signal") or d.get("normal") is None:
            return "normal"
        if v is None:
            return "unknown"
        return "normal" if v == d["normal"] else d["severity"]
    if v is None:
        return "unknown"
    direction = d.get("direction")
    if not direction:
        return "normal"
    warn, crit = d.get("warn"), d.get("crit")
    if direction == "enum":
        if crit is not None and v == crit:
            return "critical"
        if warn is not None and v == warn:
            return "warning"
        return "normal"
    inclusive = d.get("inclusive", False)
    orig_warn, orig_crit = warn, crit
    if direction == "above":
        x, op = v, (operator.ge if inclusive else operator.gt)
    elif direction == "below":
        x, op = -v, (operator.ge if inclusive else operator.gt)
        warn = None if warn is None else -warn
        crit = None if crit is None else -crit
    elif direction == "deviation_pct":
        x, op = abs(v - d["nominal"]) / d["nominal"] * 100.0, operator.gt
    elif direction == "deviation_abs":
        x, op = abs(v - d["nominal"]), operator.gt
    else:
        return "normal"
    deadband = d.get("deadband_pct") or 0

    def hit(threshold, original, level) -> bool:
        if threshold is None:
            return False
        if op(x, threshold):
            return True
        # Bande morte : on reste dans le niveau tant qu'on n'est pas sorti de la bande.
        return bool(deadband and RANK.get(prev, 0) >= RANK[level]
                    and x > threshold - abs(original) * deadband / 100.0)

    if hit(crit, orig_crit, "critical"):
        return "critical"
    if hit(warn, orig_warn, "warning"):
        return "warning"
    return "normal"


def compute_statuses(cfg: dict, vals: dict, previous: dict | None = None) -> dict:
    defs = cfg["variable_defs"]
    previous = previous or {}
    return {vid: status_of(defs[vid], v, previous.get(vid)) for vid, v in vals.items()}
