"""Planification de production : un ordre (modèles x quantités, délai) joué par le moteur.

Le moteur simule l'ordre sur une usine neuve (début de poste, tampons initiaux), en mode flux
seul : cadences, tampons, pauses, usure, casses. Le mix de modèles change le contenu de travail
de chaque poste, donc sa capacité. Le réglage des machines (cadence ligne, vitesse par machine,
heures supplémentaires) est borné par la configuration.

Socle pour l'agent d'optimisation : `catalog` décrit l'espace de décision, `evaluate` chiffre
un réglage, `optimize` fournit une première recherche (heuristique bornée). L'agent passera
par les mêmes appels ; le moteur calcule tous les chiffres.
"""

from __future__ import annotations

import math

from .errors import TwinError

RISK_ORDER = {"low": 0, "medium": 1, "high": 2, "failure": 3}
RISK_LABELS = {"low": "faible", "medium": "modéré", "high": "élevé", "failure": "casse prévue"}


def _spec(cfg: dict) -> dict:
    spec = cfg.get("planning") or {}
    if not spec.get("models"):
        raise TwinError("Planification non configurée (config/planning.json).")
    return spec


def catalog(cfg: dict) -> dict:
    """Espace de décision : modèles, leviers et bornes, hypothèses de coût."""
    spec = _spec(cfg)
    names = {s["id"]: s["name"] for s in cfg["line"]["stations"]}
    nominal = {s["id"]: s["capacity_vph"] for s in cfg["line"]["stations"]}
    speed = spec["levers"]["station_speed_pct"]
    return {
        "models": [{k: m[k] for k in ("id", "label", "value_eur", "work_content", "note") if k in m}
                   for m in spec["models"]],
        "stations": [{"id": sid, "name": names[sid], "capacity_vph": nominal[sid],
                      **{k: v for k, v in speed["stations"][sid].items()}} for sid in names if sid in speed["stations"]],
        "levers": spec["levers"],
        "calendar": spec["calendar"],
        "costs": spec["costs"],
        "quality": spec["quality"],
        "base_rate_vph": cfg["line"]["base_rate_vph"],
        "overcapacity_factor": cfg["line"]["overcapacity_factor"],
        "note": "Hypothèses de démonstration. Le moteur calcule tous les chiffres ; l'agent choisit et explique.",
    }


# ------------------------------------------------------------------ validation
def normalize_order(cfg: dict, order: dict) -> dict:
    spec = _spec(cfg)
    models = {m["id"]: m for m in spec["models"]}
    lines = []
    for ln in (order or {}).get("lines") or []:
        mid = str(ln.get("model", ""))
        if mid not in models:
            raise TwinError(f"Modèle inconnu : {mid}. Modèles : {', '.join(models)}.")
        qty = int(ln.get("qty") or 0)
        if qty < 0:
            raise TwinError("Quantité négative.")
        if qty:
            lines.append({"model": mid, "label": models[mid]["label"], "qty": qty})
    if not lines:
        raise TwinError("L'ordre doit contenir au moins un modèle avec une quantité.")
    cal = spec["calendar"]
    days = float(order.get("days", 1))
    if not 0 < days <= cal["max_days"]:
        raise TwinError(f"Délai entre 0 et {cal['max_days']} jours.")
    spd = int(order.get("shifts_per_day") or cal["shifts_per_day"])
    if not 1 <= spd <= 3:
        raise TwinError("1 à 3 postes par jour.")
    shifts = max(1, round(days * spd))
    return {"lines": lines, "days": days, "shifts_per_day": spd, "shifts": shifts,
            "total_qty": sum(ln["qty"] for ln in lines), "available_min": shifts * cal["shift_min"]}


def normalize_params(cfg: dict, params: dict | None) -> dict:
    spec = _spec(cfg)
    lv = spec["levers"]
    params = params or {}

    def bounded(value, lo, hi, label):
        v = float(value)
        if not lo <= v <= hi:
            raise TwinError(f"{label} hors bornes : {v:g} (autorisé {lo:g} à {hi:g}).")
        return v

    rate = bounded(params.get("rate_increase_pct", lv["rate_increase_pct"]["default"]),
                   lv["rate_increase_pct"]["min"], lv["rate_increase_pct"]["max"], lv["rate_increase_pct"]["label"])
    ot = bounded(params.get("overtime_min", lv["overtime_min"]["default"]),
                 lv["overtime_min"]["min"], lv["overtime_min"]["max"], lv["overtime_min"]["label"])
    sp_spec = lv["station_speed_pct"]
    speeds = {}
    given = params.get("station_speed_pct") or {}
    unknown = set(given) - set(sp_spec["stations"])
    if unknown:
        raise TwinError(f"Poste inconnu : {', '.join(sorted(unknown))}.")
    for sid, b in sp_spec["stations"].items():
        speeds[sid] = bounded(given.get(sid, sp_spec["default"]), b["min"], b["max"],
                              f"{sp_spec['label']} ({sid})")
    return {"rate_increase_pct": rate, "overtime_min": int(ot), "station_speed_pct": speeds}


# ------------------------------------------------------------------ simulation
def mix_factors(cfg: dict, order: dict) -> dict:
    """Contenu de travail moyen par poste, pondéré par le mix (séquencement lissé, multi-modèles)."""
    models = {m["id"]: m for m in _spec(cfg)["models"]}
    total = order["total_qty"]
    out = {}
    for s in cfg["line"]["stations"]:
        out[s["id"]] = sum(ln["qty"] / total * models[ln["model"]]["work_content"].get(s["id"], 1.0)
                           for ln in order["lines"])
    return out


def physical_value(spec_station: dict, pct: float) -> float:
    """Valeur du paramètre machine pour une vitesse en % (temps de cycle : inversement proportionnel)."""
    nominal = spec_station["nominal"]
    return round(nominal * 100 / pct if spec_station.get("inverse") else nominal * pct / 100, 2)


def evaluate(engine, order: dict, params: dict | None = None, label: str | None = None) -> dict:
    """Joue l'ordre avec un réglage sur une usine neuve. Ne modifie jamais l'état réel."""
    from .engine import Engine  # import local : engine importe déjà ce module indirectement

    cfg = engine.cfg
    spec = _spec(cfg)
    order = normalize_order(cfg, order)
    p = normalize_params(cfg, params)
    cal, costs, models = spec["calendar"], spec["costs"], {m["id"]: m for m in spec["models"]}
    factors = mix_factors(cfg, order)

    sim = Engine(cfg=cfg, light=True)
    sim.flow_only = True
    s = sim.state
    s["target_increase_pct"] = p["rate_increase_pct"]
    s["breaks"] = [{"start_min": k * cal["shift_min"] + cal["break_offset_min"], "duration_min": cal["break_duration_min"]}
                   for k in range(order["shifts"] + 1)]
    effective = {}
    for st_cfg in cfg["line"]["stations"]:
        sid = st_cfg["id"]
        cap = st_cfg["capacity_vph"] * p["station_speed_pct"][sid] / 100 / factors[sid]
        s["stations"][sid]["capacity_vph"] = cap
        effective[sid] = cap

    horizon = order["available_min"] + p["overtime_min"]
    target = order["total_qty"]
    dm = engine.damage_model()
    sw = spec["speed_wear"]
    states = {sid: {"running": 0, "starved": 0, "blocked": 0, "down": 0, "break": 0} for sid in s["stations"]}
    breakdowns = []
    first_seq = s["seq"]["event"]
    done_at = None
    rate_per_min = sim.target_rate_vph() / 60
    while sim.minute < horizon:
        sim.tick(1)
        for sid, st in s["stations"].items():
            states[sid][st["flow_state"]] = states[sid].get(st["flow_state"], 0) + 1
            over = p["station_speed_pct"][sid] / 100 - 1
            if over > 0 and st["output_last"] > 0 and rate_per_min > 0:
                st["damage"] += (over / sw["load_step"]) ** 2 / sw["divisor_min"] * (st["output_last"] / rate_per_min)
        if s["kpis"]["produced"] >= target - 1e-6:
            done_at = sim.minute
            break
    for e in s["events"]:
        if e["seq"] > first_seq and e["type"] == "breakdown":
            breakdowns.append({"station": e.get("station"), "min": e["min"], "text": e["text"]})

    produced = min(target, s["kpis"]["produced"])
    shortfall = max(0.0, target - produced)
    used_ot = max(0, (done_at or sim.minute) - order["available_min"])
    speeds = p["station_speed_pct"]
    q = spec["quality"]
    fpy = max(0.0, q["base_first_pass_yield_pct"] - q["loss_pt_per_speed_pct"] * sum(max(0, v - 100) for v in speeds.values()))
    rework = produced * (1 - fpy / 100)
    value = sum(ln["qty"] / target * produced * models[ln["model"]]["value_eur"] for ln in order["lines"])
    cost_ot = used_ot * costs["overtime_eur_per_min"]
    cost_late = shortfall * costs["late_penalty_eur_per_veh"]
    cost_rework = rework * costs["rework_eur_per_veh"]
    cost_repair = len(breakdowns) * costs["repair_eur_per_breakdown"]
    peaks = {sid: round(st["damage_peak"], 3) for sid, st in s["stations"].items()}
    if breakdowns:
        risk = "failure"
    elif any(v >= dm["critical"] for v in peaks.values()):
        risk = "high"
    elif any(v >= dm["warning"] for v in peaks.values()):
        risk = "medium"
    else:
        risk = "low"
    line_cap = min(min(effective.values()), sim.target_rate_vph())
    bottleneck = min(effective, key=effective.get)
    if sim.target_rate_vph() < effective[bottleneck]:
        bottleneck_note = "la cadence ligne visée limite la production (toutes les machines ont de la marge)"
    else:
        bottleneck_note = f"{s['stations'][bottleneck]['name']} limite la ligne avec ce mix"
    names = {sid: st["name"] for sid, st in s["stations"].items()}
    sp_spec = spec["levers"]["station_speed_pct"]["stations"]
    end_min = done_at if done_at is not None else sim.minute
    return {
        "label": label,
        "order": order,
        "params": p,
        "feasible": done_at is not None,  # livré dans le délai, heures sup prévues comprises
        "on_time_without_overtime": done_at is not None and done_at <= order["available_min"],
        "completed": done_at is not None,
        "completion_min": done_at,
        "completion": _when(done_at, cal, order["shifts_per_day"]) if done_at is not None else None,
        "available_min": order["available_min"],
        "horizon_min": horizon,
        "produced_veh": round(produced, 1),
        "produced_by_model": {ln["model"]: round(produced * ln["qty"] / target, 1) for ln in order["lines"]},
        "shortfall_veh": round(shortfall, 1),
        "line_rate_vph": round(sim.target_rate_vph(), 1),
        "line_capacity_vph": round(line_cap, 1),
        "bottleneck": bottleneck,
        "bottleneck_note": bottleneck_note,
        "stations": [{
            "id": sid, "name": names[sid],
            "mix_factor": round(factors[sid], 3),
            "speed_pct": speeds[sid],
            "parameter": sp_spec[sid]["parameter"], "parameter_unit": sp_spec[sid]["unit"],
            "parameter_value": physical_value(sp_spec[sid], speeds[sid]),
            "effective_capacity_vph": round(effective[sid], 1),
            "utilization_pct": round(100 * states[sid]["running"] / max(1, end_min), 1),
            "starved_min": states[sid]["starved"], "blocked_min": states[sid]["blocked"], "down_min": states[sid]["down"],
            "damage_peak": peaks[sid],
        } for sid in names],
        "breakdowns": breakdowns,
        "first_pass_yield_pct": round(fpy, 2),
        "rework_veh": round(rework, 1),
        "value_eur": round(value),
        "costs_eur": {"overtime": round(cost_ot), "late_penalty": round(cost_late), "rework": round(cost_rework),
                      "repairs": round(cost_repair)},
        "overtime_used_min": used_ot,
        "total_cost_eur": round(cost_ot + cost_late + cost_rework + cost_repair),
        "risk": risk,
        "risk_label": RISK_LABELS[risk],
    }


def _when(minute: int, cal: dict, shifts_per_day: int) -> dict:
    """Minute de production -> jour, poste du jour, heure dans le poste."""
    shift = min(minute, max(0, minute - 1)) // cal["shift_min"] if minute else 0
    in_shift = minute - shift * cal["shift_min"]
    return {"day": shift // shifts_per_day + 1, "shift": shift % shifts_per_day + 1, "shift_index": shift + 1,
            "minute_in_shift": in_shift, "text": f"jour {shift // shifts_per_day + 1}, poste {shift % shifts_per_day + 1}, "
                                                  f"{in_shift // 60} h {in_shift % 60:02d} après la prise de poste"}


def rank_key(r: dict) -> tuple:
    """Respecter le délai, puis risque, puis coût total, puis fin la plus tôt."""
    return (not r["feasible"], r["shortfall_veh"], RISK_ORDER[r["risk"]] >= 2, r["total_cost_eur"],
            RISK_ORDER[r["risk"]], r["completion_min"] or 10 ** 9)


# ------------------------------------------------------------------ optimiseur de base
def optimize(engine, order: dict) -> dict:
    """Recherche de base : balayage borné cadence x heures sup, avec accélération ciblée des goulots.

    Socle remplaçable par l'agent d'optimisation : il appellera `evaluate` sur ses propres réglages.
    """
    cfg = engine.cfg
    spec = _spec(cfg)
    o = normalize_order(cfg, order)
    opt = spec["optimizer"]
    sp = spec["levers"]["station_speed_pct"]
    factors = mix_factors(cfg, o)
    nominal = {s["id"]: s["capacity_vph"] for s in cfg["line"]["stations"]}
    cal = spec["calendar"]
    prod_min = o["available_min"] - o["shifts"] * cal["break_duration_min"]
    required_vph = o["total_qty"] / max(1, prod_min) * 60
    base = cfg["line"]["base_rate_vph"]
    rl = spec["levers"]["rate_increase_pct"]

    def clamp_rate(pct: float) -> int:
        return int(min(rl["max"], max(rl["min"], pct)))

    def speeds_for(rate_vph: float) -> dict:
        """Vitesse minimale de chaque machine pour tenir la cadence avec ce mix (bornée)."""
        out = {}
        for sid, b in sp["stations"].items():
            need = 100 * rate_vph * factors[sid] / nominal[sid]
            out[sid] = float(min(b["max"], max(100, math.ceil(need))))
        return out

    def pct(r: int) -> str:
        return f"{r:+d} %"

    # Cadence juste suffisante pour le délai, et cadence calée sur le goulot du mix (aucune surcadence).
    need = clamp_rate(math.ceil((required_vph / base - 1) * 100))
    fit = clamp_rate(math.floor((min(nominal[sid] / factors[sid] for sid in nominal) / base - 1) * 100))
    candidates = [("nominal", "Réglage nominal", {}),
                  ("fit", f"Cadence calée sur le goulot du mix ({pct(fit)})", {"rate_increase_pct": fit}),
                  ("need", f"Cadence juste suffisante pour le délai ({pct(need)})", {"rate_increase_pct": need}),
                  ("need_speed", f"Cadence {pct(need)} et goulots accélérés",
                   {"rate_increase_pct": need, "station_speed_pct": speeds_for(base * (1 + need / 100))})]
    for r in opt["rate_grid_pct"]:
        for ot in opt["overtime_grid_min"]:
            sup = f", {ot} min sup" if ot else ""
            boosted = speeds_for(base * (1 + r / 100))
            if any(v > 100 for v in boosted.values()):
                candidates.append((f"g{r}_{ot}", f"Cadence {pct(r)}, goulots accélérés{sup}",
                                   {"rate_increase_pct": r, "overtime_min": ot, "station_speed_pct": boosted}))
            candidates.append((f"n{r}_{ot}", f"Cadence {pct(r)}, machines au nominal{sup}",
                               {"rate_increase_pct": r, "overtime_min": ot}))
    results, seen, outcomes = [], set(), set()
    for cid, label, params in candidates:
        p = normalize_params(cfg, params)
        key = (p["rate_increase_pct"], p["overtime_min"], tuple(sorted(p["station_speed_pct"].items())))
        if key in seen:
            continue
        seen.add(key)
        res = evaluate(engine, order, p, label)
        # Heures sup prévues mais inutilisées : même résultat qu'un candidat déjà vu.
        outcome = (key[0], key[2], res["overtime_used_min"], res["completion_min"], res["total_cost_eur"])
        if outcome in outcomes:
            continue
        outcomes.add(outcome)
        res["id"] = cid
        results.append(res)
    results.sort(key=rank_key)
    top = results[: opt["max_candidates"]]
    nominal_res = next((r for r in results if r["id"] == "nominal"), None)
    if nominal_res and nominal_res not in top:
        top.append(nominal_res)  # toujours comparer au réglage nominal
    return {
        "method": "heuristic_baseline",
        "method_label": "Optimiseur de base : balayage borné (cadence x heures sup) et accélération des goulots du mix",
        "evaluated": len(results),
        "required_rate_vph": round(required_vph, 1),
        "order": o,
        "best_id": top[0]["id"] if top else None,
        "candidates": top,
        "note": "Socle : l'agent d'optimisation pourra proposer ses propres réglages via evaluate ; le moteur les chiffre.",
    }


# ------------------------------------------------------------------ études enregistrées
def summary(res: dict) -> dict:
    return {k: res.get(k) for k in ("id", "label", "feasible", "completion_min", "produced_veh", "shortfall_veh",
                                     "total_cost_eur", "risk", "risk_label", "params", "bottleneck")}


def record(engine, kind: str, order: dict, results: list[dict], by: str, best_id: str | None = None) -> dict:
    """Garde les dernières études (résumé) dans l'état, lisibles par l'agent et l'écran."""
    s = engine.state
    plan = s.setdefault("planning", {"studies": [], "seq": 0})
    plan["seq"] += 1
    study = {"id": f"pl-{plan['seq']:03d}", "kind": kind, "at_min": engine.minute, "by": by,
             "order": order, "best_id": best_id, "results": [summary(r) for r in results]}
    plan["studies"].append(study)
    keep = _spec(engine.cfg)["optimizer"]["studies_kept"]
    del plan["studies"][:-keep]
    return study


__all__ = ["catalog", "evaluate", "optimize", "record", "normalize_order", "normalize_params", "mix_factors"]
