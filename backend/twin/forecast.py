"""Prévisions calculées par le moteur, pour que l'agent anticipe avec des chiffres fiables.

1. Tendance des capteurs : pente (moindres carrés) sur les dernières minutes, projetée jusqu'au
   prochain seuil (alerte puis critique). Garde-fous contre les fausses prévisions :
   - la variable doit déjà s'écarter du nominal vers le seuil (au-delà du bruit) ;
   - la pente ne doit pas s'effondrer (approche d'un palier, ex. remontée en température après
     une pause) ;
   - les variables qui se régulent d'elles-mêmes (stocks réassortis, batteries, compteurs remis
     à zéro) sont exclues.
2. Santé des postes en surcadence : minutes de production restantes avant la casse, au rythme
   d'usure actuel, converties en minute d'horloge (pauses comprises).
"""

from __future__ import annotations

from . import line as line_mod

DEFAULTS = {"window_min": 6, "horizon_min": 20, "health_horizon_min": 60, "deviation_pct": 3.0,
            "min_accel_ratio": 0.5, "cooldown_min": 5, "noise_sigma": 3.0, "station_cooldown_min": 10}
# Exclues : se régulent d'elles-mêmes (stock réassorti, batterie rechargée, constante) ou suivent
# simplement la cadence de production (modèle 'load' : courants, vitesses), pas une dégradation.
SELF_REGULATED = ("stock", "battery", "const", "load")
COMPUTED_KEYS = ("health_pct", "load_pct", "cycle_time", "scan_ms")


def settings(cfg: dict) -> dict:
    return {**DEFAULTS, **{k: v for k, v in cfg["line"].get("forecast", {}).items() if not k.startswith("_")}}


def _slope(values: list[float]) -> float:
    n = len(values)
    mx = (n - 1) / 2
    my = sum(values) / n
    den = sum((i - mx) ** 2 for i in range(n))
    return sum((i - mx) * (v - my) for i, v in enumerate(values)) / den if den else 0.0


def noise_amplitude(d: dict, value: float) -> float:
    """Amplitude du bruit d'affichage de la variable (même modèle que variables.py)."""
    m = d.get("model") or {}
    kind = m.get("type")
    scale = max(abs(d.get("nominal") or 0.0), abs(value))  # bruit multiplicatif : proportionnel à la valeur
    if kind == "noise":
        return m["abs"] if "abs" in m else scale * m.get("pct", 0) / 100.0
    if kind in ("load", "thermal"):
        return abs(value) * m.get("pct", 0) / 100.0
    if kind in ("heat", "counter"):
        return 0.0
    return scale * (d.get("noise_pct") or 0) / 100.0


def clock_after(engine, production_minutes: float) -> int:
    """Minute d'horloge atteinte après N minutes de production (les pauses ne comptent pas)."""
    t, remaining = engine.minute, production_minutes
    guard = 0
    while remaining > 0 and guard < 10_000:
        if not engine.on_break(t):
            remaining -= 1
        t += 1
        guard += 1
    return t


def compute(engine) -> list[dict]:
    cfg, s = engine.cfg, engine.state
    p = settings(cfg)
    out: list[dict] = []
    on_break = engine.on_break()
    for vid, d in cfg["variable_defs"].items():
        if d["type"] != "analog" or d.get("direction") not in ("above", "below") or d.get("forecast") is False:
            continue
        model = d.get("model") or {}
        if model.get("type") in SELF_REGULATED or (model.get("type") == "counter" and "reset_at" in model):
            continue
        if d["key"] in COMPUTED_KEYS or d.get("nominal") is None:
            continue
        st = s["stations"][d["station"]]
        if on_break or line_mod.station_down(s, st):
            continue
        hist = s["history"].get(vid, [])[-p["window_min"]:]
        if len(hist) < p["window_min"] or hist[-1]["min"] - hist[0]["min"] != len(hist) - 1:
            continue
        values = [h["value"] for h in hist]
        if any(not isinstance(v, (int, float)) or isinstance(v, bool) for v in values):
            continue
        sign = 1 if d["direction"] == "above" else -1
        value, nominal = values[-1], d["nominal"]
        if sign * (value - nominal) <= abs(nominal) * p["deviation_pct"] / 100.0:
            continue  # pas de dérive significative par rapport au nominal
        run = [h["value"] for h in s["history"].get(f"{d['station']}.run_cmd", [])[-p["window_min"]:]]
        if len(run) < p["window_min"] or not all(run):
            continue  # poste arrêté ou en pause dans la fenêtre : la reprise imiterait une dérive
        slope = _slope(values)
        if sign * slope <= 0:
            continue
        if abs(slope) * (len(values) - 1) < p["noise_sigma"] * noise_amplitude(d, value):
            continue  # variation dans le bruit propre de la variable : pas une tendance
        half = len(values) // 2
        s1 = sign * (values[half] - values[0]) / half
        s2 = sign * (values[-1] - values[half]) / (len(values) - 1 - half)
        if s1 > 0 and s2 < p["min_accel_ratio"] * s1:
            continue  # la pente s'effondre : approche d'un palier, pas d'une rupture
        for level in ("warn", "crit"):
            threshold = d.get(level)
            if threshold is None or sign * (value - threshold) >= 0:
                continue  # seuil déjà franchi : on regarde le suivant
            eta = (threshold - value) / slope
            which = "warning" if level == "warn" else "critical"
            if 0 < eta <= p["horizon_min"]:
                out.append({
                    "kind": "trend", "variable": vid, "station": d["station"], "label": d["label"],
                    "level": "warning" if level == "warn" else "critical", "value": round(value, 3),
                    "threshold": threshold, "unit": d.get("unit"), "slope_per_min": round(slope, 4),
                    "eta_min": round(eta, 1), "at_min": engine.minute + round(eta),
                    "text": f"{d['label']} ({vid}) would reach the {which} threshold {threshold:g} "
                            f"{d.get('unit') or ''} in ~{eta:.0f} min (value {value:g}, slope {slope:+.2f}/min).",
                })
            break
    dm = cfg["scenarios"]["overload"]["damage_model"]
    rate_vph = line_mod.target_rate_vph(cfg, s)
    for sid, st in s["stations"].items():
        load = rate_vph / st["capacity_vph"]
        if load <= 1 or line_mod.station_down(s, st):
            continue
        rate = ((load - 1) / dm["load_step"]) ** 2 / dm["divisor_min"]
        eta_prod = max(0.0, 1.0 - st["damage"]) / rate
        if eta_prod <= p["health_horizon_min"]:
            at = clock_after(engine, eta_prod)
            out.append({
                "kind": "breakdown", "variable": f"{sid}.health_pct", "station": sid, "label": st["name"],
                "level": "breakdown", "value": round(100 * (1 - min(1.0, st["damage"])), 1), "threshold": 0,
                "unit": "%", "slope_per_min": round(-100 * rate, 4), "eta_min": round(eta_prod, 1), "at_min": at,
                "load_pct": round(100 * load, 1),
                "text": f"{st['name']} would break down in ~{eta_prod:.0f} min of production (around minute {at}) at the "
                        f"current wear rate (load {100 * load:.0f} %, health {100 * (1 - st['damage']):.0f} %).",
            })
    out.sort(key=lambda f: f["eta_min"])
    return out
