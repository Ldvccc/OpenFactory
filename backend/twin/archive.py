"""Historique simulé d'un an de production : la mémoire de l'usine pour les agents.

Chaque poste de l'année est rejoué minute par minute par le vrai moteur du jumeau : pannes tirées
au hasard selon la fiabilité de chaque machine (config/archive.json), usure du refroidissement du
ferrage avec la décision prise à l'époque (options A/B/C simulées, choix pas toujours optimal),
demandes de cadence, dégradations réelles rejouées sur l'élévateur (banc ZeMA). Le résultat est une
base SQLite (bibliothèque standard) : postes et indicateurs, incidents et causes, décisions et
options chiffrées, mesures minute par minute autour de chaque incident, statistiques des variables.

Déterministe : même graine, même historique. Les postes sont indépendants une fois l'année
planifiée, ils sont donc simulés en parallèle (un processus par cœur).
Tout est marqué « simulé » : ce sont des hypothèses de démonstration, à remplacer par des données réelles.
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import random
import sqlite3
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from .errors import TwinError

VERSION = 1
TOKEN = "archive-simulation"

SCHEMA = """
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE shifts (
  id INTEGER PRIMARY KEY, date TEXT, shift INTEGER, shift_label TEXT, start_ts TEXT, month TEXT,
  produced REAL, reference REAL, lost_veh REAL, lost_eur REAL, extra_costs_eur REAL, oee_pct REAL,
  target_increase_pct REAL, scenario TEXT, incidents INTEGER, alarms INTEGER);
CREATE TABLE incidents (
  id TEXT PRIMARY KEY, shift_id INTEGER, date TEXT, start_ts TEXT, end_ts TEXT, start_min INTEGER, end_min INTEGER,
  station TEXT, station_name TEXT, machine TEXT, machine_label TEXT, kind TEXT, kind_label TEXT, cause TEXT,
  severity TEXT, response_min REAL, repair_min REAL, downtime_min REAL, line_loss_veh REAL, parts_eur REAL,
  cost_eur REAL, early_warning_min INTEGER, decision TEXT, decision_label TEXT, best_option TEXT,
  decision_delay_min INTEGER, decision_quality TEXT, outcome TEXT);
CREATE TABLE options (
  incident_id TEXT, option_id TEXT, label TEXT, delta_veh REAL, total_cost_eur REAL, risk TEXT, chosen INTEGER, best INTEGER);
CREATE TABLE traces (incident_id TEXT, variable TEXT, t_rel INTEGER, value REAL);
CREATE TABLE events (shift_id INTEGER, min INTEGER, ts TEXT, type TEXT, station TEXT, text TEXT);
CREATE TABLE variable_stats (
  shift_id INTEGER, variable TEXT, mean REAL, min REAL, max REAL, warning_min INTEGER, critical_min INTEGER);
CREATE TABLE maintenance (date TEXT, station TEXT, kind TEXT, duration_min REAL, cost_eur REAL, note TEXT);
CREATE INDEX i_inc_machine ON incidents(station, machine);
CREATE INDEX i_inc_date ON incidents(date);
CREATE INDEX i_trace ON traces(incident_id);
CREATE INDEX i_stats ON variable_stats(variable);
CREATE INDEX i_events ON events(shift_id);
"""

KIND_LABELS = {
    "stop": "Machine breakdown",
    "degraded": "Degraded machine (redundant)",
    "real_degradation": "Real degradation (measured data)",
    "cooling_wear": "Cooling circuit wear",
    "overload_request": "Rate increase request",
    "overspeed_breakdown": "Breakdown from overspeed",
}


# ------------------------------------------------------------------ planification de l'année
def settings(cfg: dict) -> dict:
    spec = cfg.get("archive")
    if not spec:
        raise TwinError("Archive not configured (config/archive.json).")
    return spec


def production_days(spec: dict) -> list[dt.date]:
    cal = spec["calendar"]
    start = dt.date.fromisoformat(cal["start"])
    closed = [(dt.date.fromisoformat(a), dt.date.fromisoformat(b)) for a, b, _ in cal["closed"]]
    out = []
    for i in range(cal["days"]):
        d = start + dt.timedelta(days=i)
        if d.weekday() in cal["working_days"] and not any(a <= d <= b for a, b in closed):
            out.append(d)
    return out


def _lognormal(rng: random.Random, median: float, sigma: float) -> float:
    return median * math.exp(rng.gauss(0, sigma))


def _poisson(rng: random.Random, lam: float) -> int:
    k, p, limit = 0, 1.0, math.exp(-lam)
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


def plan_year(cfg: dict, seed: int = 42) -> list[dict]:
    """Plan de chaque poste : pannes (Poisson par machine), scénarios, tirages des décisions."""
    spec = settings(cfg)
    shift_min = cfg["line"]["shift_duration_min"]
    prod_h = (shift_min - cfg["line"]["default_break"]["duration_min"]) / 60
    sc = spec["scenarios"]
    resp = spec["response"]
    plans = []
    for d in production_days(spec):
        for sh in spec["calendar"]["shifts"]:
            rng = random.Random(f"{seed}|{d.isoformat()}|{sh['id']}")
            events = []
            for key, m in spec["machines"].items():
                if key.startswith("_"):
                    continue
                station, machine = key.split(".")
                for _ in range(_poisson(rng, m["per_1000h"] / 1000 * prod_h)):
                    response = max(2.0, _lognormal(rng, resp["median_min"], resp["sigma"]))
                    repair = max(3.0, _lognormal(rng, m["repair_median_min"], m["sigma"]))
                    events.append({"at": rng.randint(10, shift_min - 40), "type": "fault", "station": station,
                                   "machine": machine, "response": round(response, 1), "repair": round(repair, 1),
                                   "cause": rng.choice(m["causes"]), "parts_eur": m["parts_eur"]})
            month = d.month
            p_over = sc["overload_per_shift"]["high_season"] if month in sc["overload_per_shift"]["high_season_months"] \
                else sc["overload_per_shift"]["default"]
            draw = rng.random()
            if draw < sc["wear_per_shift"]:
                events.append({"at": rng.randint(20, 260), "type": "wear"})
            elif draw < sc["wear_per_shift"] + p_over:
                events.append({"at": 0, "type": "overload", "x": rng.choice(sc["overload_x_pct"])})
            for key, deg in sc.get("real_degradations", {}).items():
                if key.startswith("_") or rng.random() >= deg["per_shift"]:
                    continue
                station, machine = key.split(".")
                modes = deg["modes"]
                mode = rng.choices(list(modes), weights=list(modes.values()))[0]
                m = spec["machines"][key]
                events.append({"at": rng.randint(20, 220), "type": "data", "station": station, "machine": machine, "mode": mode,
                               "response": round(max(2.0, _lognormal(rng, resp["median_min"], resp["sigma"])), 1),
                               "repair": round(max(10.0, _lognormal(rng, m["repair_median_min"], m["sigma"])), 1),
                               "parts_eur": m["parts_eur"]})
            decision = {"draw": rng.random(), "delay": rng.randint(*spec["decisions"]["decision_delay_min"])}
            start = dt.datetime.combine(d, dt.time.fromisoformat(sh["start"]))
            plans.append({"date": d.isoformat(), "shift": sh["id"], "shift_label": sh["label"],
                          "start_ts": start.isoformat(timespec="minutes"), "events": sorted(events, key=lambda e: e["at"]),
                          "decision": decision})
    for i, p in enumerate(plans, 1):
        p["id"] = i
    return plans


# ------------------------------------------------------------------ simulation d'un poste
def _data_ok(cfg: dict, station: str, machine: str) -> bool:
    from . import replay as replay_mod
    ds_id = replay_mod.machine_dataset(cfg, station, machine)
    return bool(ds_id) and replay_mod.available(cfg, ds_id)


def _ts(start_ts: str, minute: float) -> str:
    return (dt.datetime.fromisoformat(start_ts) + dt.timedelta(minutes=minute)).isoformat(timespec="minutes")


def _choose(options: list[dict], draw: float, spec: dict) -> tuple[dict, dict, str]:
    """Décision prise à l'époque : la meilleure option simulée le plus souvent, pas toujours."""
    ranked = sorted(options, key=lambda o: (o["total_cost_eur"], -o["delta_veh"]))
    best = ranked[0]
    d = spec["decisions"]
    if draw < d["best_option_share"] or len(ranked) == 1:
        chosen = best
    elif draw < d["best_option_share"] + d["second_option_share"]:
        chosen = ranked[1]
    else:
        chosen = ranked[-1]
    # Égalité de coût et de production : le choix vaut la meilleure option.
    same = chosen["total_cost_eur"] == best["total_cost_eur"] and chosen["delta_veh"] == best["delta_veh"]
    # Sur deux options, celle qui n'est pas la meilleure est la pire.
    quality = "best" if chosen is best or same else ("worst" if chosen is ranked[-1] else "second")
    return chosen, best, quality


def run_shift(plan: dict) -> dict:
    """Rejoue un poste avec le vrai moteur. Fonction de niveau module : exécutée dans un processus fils."""
    from . import export as export_mod
    from . import faults as faults_mod
    from . import replay as replay_mod
    from .engine import Engine

    e = Engine(authorizer=lambda t: True)
    cfg = e.cfg
    spec = settings(cfg)
    shift_min = cfg["line"]["shift_duration_min"]
    value = cfg["line"]["vehicle_value_eur"]
    defs = cfg["variable_defs"]
    analog = [vid for vid, d in defs.items() if d["type"] == "analog"]
    names = {sid: st["name"] for sid, st in e.state["stations"].items()}
    machine_labels = {f"{sid}.{m['id']}": m["label"] for sid in e.state["stations"]
                      for m in faults_mod.process_machines(cfg, sid)}

    snapshots: list[dict] = []
    gaps: list[float] = []
    stats = {vid: [0.0, math.inf, -math.inf, 0, 0] for vid in analog}  # somme, min, max, min warning, min critique
    incidents: list[dict] = []
    options_rows: list[tuple] = []
    by_fault: dict[str, dict] = {}
    repairs: dict[str, float] = {}  # fault_id -> minute de réparation (dégradation réelle)
    pending = list(plan["events"])
    wear_decision: dict | None = None
    scenario = None
    last_seq = e.state["seq"]["event"]

    def new_incident(kind: str, station: str, machine: str | None, start: int, **kw) -> dict:
        inc = {"id": f"INC-{plan['date'].replace('-', '')}-{plan['shift']}-{len(incidents) + 1:02d}", "kind": kind,
               "station": station, "machine": machine, "start_min": start, "end_min": None, "gap_start": gaps[-1] if gaps else 0.0,
               "severity": "critical", "response_min": None, "repair_min": None, "early_warning_min": None,
               "decision": None, "decision_label": None, "best_option": None, "decision_delay_min": None,
               "decision_quality": None, "cause": None, "parts_eur": 0, "outcome": None, **kw}
        incidents.append(inc)
        return inc

    def decide(kind: str, inc: dict, minute: int) -> None:
        try:
            opts = e.simulate()["options"]
        except TwinError:
            opts = []
        if not opts:
            inc.update(decision_quality="none", decision_delay_min=minute - inc["start_min"])
            return
        chosen, best, quality = _choose(opts, plan["decision"]["draw"], spec)
        # Une option peut devenir impossible en fin de poste (plus de pause à venir) : on retombe
        # sur la suivante par coût, comme l'équipe l'aurait fait.
        fallback = [chosen] + sorted((o for o in opts if o["id"] != chosen["id"]), key=lambda o: o["total_cost_eur"])
        for cand in fallback:
            try:
                rec = e.propose({"id": cand["id"]}, f"Decision taken by the shift team ({quality} simulated option).")
            except TwinError:
                continue
            if rec["status"] == "pending":
                e.approve(rec["id"], TOKEN)
            if cand is not chosen:
                chosen = cand
                quality = "best" if cand["id"] == best["id"] else ("worst" if len(opts) == 2 else "second")
            break
        else:
            inc.update(decision_quality="none", decision_delay_min=minute - inc["start_min"])
            return
        for o in opts:
            options_rows.append((inc["id"], o["id"], o["label"], o["delta_veh"], o["total_cost_eur"], o.get("risk"),
                                 int(o["id"] == chosen["id"]), int(o["id"] == best["id"])))
        inc.update(decision=chosen["id"], decision_label=chosen["label"], best_option=best["id"],
                   decision_delay_min=minute - inc["start_min"], decision_quality=quality)

    if any(ev["type"] == "overload" for ev in pending):
        ev = next(ev for ev in pending if ev["type"] == "overload")
        pending.remove(ev)
        e.inject("overload", {"x": ev["x"]})
        scenario = f"overload +{ev['x']} %"
        over_inc = new_incident("overload_request", "marry", None, 0, severity="info",
                                cause=f"Customer demand: +{ev['x']} % line rate requested")
        over_decide_at = plan["decision"]["delay"]
    else:
        over_inc, over_decide_at = None, None

    for minute in range(shift_min):
        for ev in [x for x in pending if x["at"] == minute]:
            pending.remove(ev)
            try:
                if ev["type"] == "fault":
                    dur = int(round(ev["response"] + ev["repair"]))
                    # Panne aléatoire : arrêt franc, même sur une machine qui sait rejouer des mesures réelles.
                    rec = e.inject_fault(ev["station"], ev["machine"], max(1, min(480, dur)), token=TOKEN, effect="stop")
                    inc = new_incident("degraded" if rec["effect"] == "degraded" else "stop", ev["station"], ev["machine"], minute,
                                       severity="warning" if rec["effect"] == "degraded" else "critical",
                                       response_min=ev["response"], repair_min=ev["repair"], cause=ev["cause"],
                                       parts_eur=ev["parts_eur"])
                    inc["end_min"] = min(shift_min - 1, minute + dur)
                    by_fault[rec["id"]] = inc
                elif ev["type"] == "data" and _data_ok(cfg, ev["station"], ev["machine"]):
                    rec = e.inject_fault(ev["station"], ev["machine"], None, token=TOKEN, mode=ev["mode"])
                    inc = new_incident("real_degradation", ev["station"], ev["machine"], minute, response_min=ev["response"],
                                       repair_min=ev["repair"], parts_eur=ev["parts_eur"],
                                       cause=f"{rec.get('mode_label')} (real degradation replayed, {rec.get('dataset_short')})")
                    by_fault[rec["id"]] = inc
                    if not replay_mod.breaks_down(cfg, rec["dataset"], rec["mode"]):
                        # Dérive sans casse : l'équipe la traite après l'alerte, à la fin de la séquence.
                        repairs[rec["id"]] = minute + rec["cycles"] + ev["response"] + ev["repair"]
                elif ev["type"] == "wear" and scenario is None:
                    e.inject("wear")
                    scenario = "cooling wear"
                    wear_decision = {"inc": new_incident("cooling_wear", "weld", "cooling", minute,
                                                         cause="Cooling circuit partially clogged (progressive wear)"),
                                     "alarm_min": None}
            except TwinError:
                pass  # poste déjà en panne : l'événement est ignoré, comme une alerte redondante
        if over_inc is not None and minute == over_decide_at:
            decide("overload_request", over_inc, minute)
            over_inc["end_min"] = minute
        if wear_decision and wear_decision["alarm_min"] is not None and wear_decision["inc"]["decision"] is None \
                and minute == wear_decision["alarm_min"] + plan["decision"]["delay"]:
            decide("cooling_wear", wear_decision["inc"], minute)
        for fid, at in list(repairs.items()):
            if minute >= at:
                try:
                    e.repair_fault(fid, TOKEN)
                except TwinError:
                    pass
                repairs.pop(fid)

        e.tick(1)

        # Événements de la minute : alarmes, casses, pré-alertes, redémarrages.
        for evt in [x for x in e.state["events"] if x["seq"] > last_seq]:
            st = evt.get("station")
            if evt["type"] == "alarm_raised" and wear_decision and wear_decision["alarm_min"] is None \
                    and "cooling" in evt["text"].lower():
                wear_decision["alarm_min"] = minute
                if wear_decision["inc"]["early_warning_min"] is None:
                    wear_decision["inc"]["early_warning_min"] = minute
            if evt["type"] == "early_warning":
                for inc in incidents:
                    if inc["station"] == st and inc["end_min"] is None and inc["early_warning_min"] is None:
                        inc["early_warning_min"] = minute
            if evt["type"] == "breakdown":
                owner = next((i for f, i in by_fault.items() if i["kind"] == "real_degradation" and i["end_min"] is None
                              and i["station"] == st), None)
                if owner:
                    fid = next(f for f, i in by_fault.items() if i is owner)
                    repairs[fid] = minute + owner["response_min"] + owner["repair_min"]
                    owner["breakdown_min"] = minute
                elif wear_decision and st == "weld" and "cooling" in evt["text"]:
                    wear_decision["inc"]["outcome"] = f"Breakdown at t = {minute} min: {evt['text']}"
                else:
                    new_incident("overspeed_breakdown", st, None, minute, cause=evt["text"],
                                 repair_min=cfg["line"].get("breakdown_downtime_min", 90))
            if evt["type"] == "fault_repaired" and evt.get("fault_id") in by_fault:
                by_fault[evt["fault_id"]]["end_min"] = minute
            if evt["type"] == "station_restarted":
                for inc in incidents:
                    if inc["station"] == st and inc["end_min"] is None and inc["kind"] in ("overspeed_breakdown", "cooling_wear"):
                        inc["end_min"] = minute
            if evt["type"] == "scenario_resolved" and wear_decision and wear_decision["inc"]["end_min"] is None:
                wear_decision["inc"]["end_min"] = minute
        last_seq = e.state["seq"]["event"]

        k = e.state["kpis"]
        gaps.append(k["reference"] - k["produced"])
        snap = e.state["variables"]
        statuses = e.state["statuses"]
        snapshots.append({vid: snap.get(vid) for vid in analog})
        for vid in analog:
            v = snap.get(vid)
            if isinstance(v, (int, float)):
                s = stats[vid]
                s[0] += v
                s[1] = min(s[1], v)
                s[2] = max(s[2], v)
            st_v = statuses.get(vid)
            if st_v == "warning":
                stats[vid][3] += 1
            elif st_v == "critical":
                stats[vid][4] += 1

    # ---------------------------------------------------------------- bilan du poste
    kpis = export_mod.build(e, history=False)["kpis"]
    tr = spec["traces"]
    station_vars: dict[str, list[str]] = {}
    for vid in analog:
        station_vars.setdefault(defs[vid]["station"], []).append(vid)
    trace_rows, inc_rows = [], []
    for inc in incidents:
        end = inc["end_min"] if inc["end_min"] is not None else shift_min - 1
        after = min(shift_min - 1, end + 30)
        loss = max(0.0, gaps[after] - inc["gap_start"]) if inc["kind"] != "overload_request" else max(0.0, gaps[-1])
        if inc["kind"] == "degraded":
            loss = max(0.0, gaps[after] - inc["gap_start"])
        cost = loss * value + inc["parts_eur"]
        downtime = (end - inc["start_min"]) if inc["kind"] not in ("overload_request",) else 0
        if inc["outcome"] is None:
            if inc["kind"] == "overload_request":
                inc["outcome"] = (f"Option {inc['decision']} kept; {kpis['vehicles_produced']:.0f} produced for "
                                  f"{kpis['reference_veh']:.0f} planned") if inc["decision"] else "No decision taken"
            elif inc["kind"] == "real_degradation":
                bd = inc.get("breakdown_min")
                inc["outcome"] = (f"Breakdown at t = {bd} min after {bd - inc['start_min']} min of degradation, "
                                  f"repaired at t = {end}" if bd is not None
                                  else f"Drift handled without breakdown, back to normal at t = {end}" if inc["end_min"] is not None
                                  else "Degradation still in progress at the end of the shift")
            else:
                inc["outcome"] = f"Back to normal at t = {end} min" if inc["end_min"] is not None else "Still open at the end of the shift"
        if inc["kind"] == "cooling_wear" and inc["decision"] is None:
            inc["decision_quality"] = "none"
        sid = inc["station"]
        machine = inc["machine"]
        vars_ = [v for v in station_vars.get(sid, []) if machine is None or defs[v]["machine"] in (machine, "plc")][:14]
        for t in range(max(0, inc["start_min"] - tr["before_min"]), min(shift_min, inc["start_min"] + tr["after_min"] + 1)):
            for vid in vars_:
                v = snapshots[t].get(vid)
                if isinstance(v, (int, float)):
                    trace_rows.append((inc["id"], vid, t - inc["start_min"], float(v)))
        inc_rows.append((
            inc["id"], plan["id"], plan["date"], _ts(plan["start_ts"], inc["start_min"]), _ts(plan["start_ts"], end),
            inc["start_min"], end, sid, names.get(sid, sid), machine,
            machine_labels.get(f"{sid}.{machine}", "Whole station" if machine is None else machine),
            inc["kind"], KIND_LABELS[inc["kind"]], inc["cause"], inc["severity"], inc["response_min"], inc["repair_min"],
            downtime, round(loss, 1), inc["parts_eur"], round(cost), inc["early_warning_min"], inc["decision"],
            inc["decision_label"], inc["best_option"], inc["decision_delay_min"], inc["decision_quality"], inc["outcome"]))

    events = [(plan["id"], ev["min"], _ts(plan["start_ts"], ev["min"]), ev["type"], ev.get("station"), ev["text"])
              for ev in e.state["events"] if ev["type"] not in ("digest", "clock")]
    var_rows = [(plan["id"], vid, round(s[0] / shift_min, 4), (None if s[1] == math.inf else s[1]),
                 (None if s[2] == -math.inf else s[2]), s[3], s[4]) for vid, s in stats.items()]
    alarms = sum(1 for ev in e.state["events"] if ev["type"] == "alarm_raised")
    shift_row = (plan["id"], plan["date"], plan["shift"], plan["shift_label"], plan["start_ts"], plan["date"][:7],
                 kpis["vehicles_produced"], kpis["reference_veh"], kpis["vehicles_lost"], kpis["lost_value_eur"],
                 kpis["extra_costs_eur"], kpis["oee_pct"], kpis["target_increase_pct"], scenario,
                 sum(1 for i in incidents if i["kind"] != "overload_request"), alarms)
    return {"shift": shift_row, "incidents": inc_rows, "options": options_rows, "traces": trace_rows,
            "events": events, "stats": var_rows}


# ------------------------------------------------------------------ construction de la base
def default_path(home: Path) -> Path:
    return Path(home) / "archive.db"


def _fill(db, plans: list, workers: int, progress) -> None:
    done = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(run_shift, plans, chunksize=2):
            db.execute("INSERT INTO shifts VALUES (" + ",".join("?" * 16) + ")", res["shift"])
            db.executemany("INSERT INTO incidents VALUES (" + ",".join("?" * 28) + ")", res["incidents"])
            db.executemany("INSERT INTO options VALUES (?,?,?,?,?,?,?,?)", res["options"])
            db.executemany("INSERT INTO traces VALUES (?,?,?,?)", res["traces"])
            db.executemany("INSERT INTO events VALUES (?,?,?,?,?,?)", res["events"])
            db.executemany("INSERT INTO variable_stats VALUES (?,?,?,?,?,?,?)", res["stats"])
            done += 1
            if progress and done % 20 == 0:
                progress(done, len(plans))


def build(path: Path, cfg: dict, seed: int = 42, workers: int | None = None, progress=None) -> dict:
    """Génère l'année (en parallèle) et écrit la base de façon atomique."""
    spec = settings(cfg)
    plans = plan_year(cfg, seed)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".building")
    if tmp.exists():
        tmp.unlink()
    db = sqlite3.connect(tmp)
    db.executescript(SCHEMA)
    started = time.time()
    workers = workers or max(1, (os.cpu_count() or 2) - 1)
    try:
        _fill(db, plans, workers, progress)
    except BaseException:
        db.close()
        tmp.unlink(missing_ok=True)  # pas de base à moitié écrite
        raise
    # Maintenance préventive : le samedi, un poste par semaine à tour de rôle (hors production).
    pm = spec["preventive_maintenance"]
    stations = [s["id"] for s in cfg["line"]["stations"]]
    start = dt.date.fromisoformat(spec["calendar"]["start"])
    week = 0
    for i in range(spec["calendar"]["days"]):
        d = start + dt.timedelta(days=i)
        if d.weekday() == 5:
            sid = stations[week % len(stations)]
            db.execute("INSERT INTO maintenance VALUES (?,?,?,?,?,?)",
                       (d.isoformat(), sid, "preventive", pm["duration_min"], pm["cost_eur"], "Planned preventive maintenance"))
            week += 1
    meta = {"version": VERSION, "seed": seed, "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "start": plans[0]["date"] if plans else None, "end": plans[-1]["date"] if plans else None,
            "shifts": len(plans), "build_s": round(time.time() - started, 1), "workers": workers,
            "note": "Simulated history (digital twin), demo assumptions in config/archive.json. Not measured data."}
    db.executemany("INSERT INTO meta VALUES (?,?)", [(k, json.dumps(v)) for k, v in meta.items()])
    db.commit()
    db.close()
    os.replace(tmp, path)
    return meta


# ------------------------------------------------------------------ requêtes (API, MCP)
def _connect(path: Path) -> sqlite3.Connection:
    if not Path(path).exists():
        raise TwinError("No history yet: run `python -m twin archive-build` (about 5 minutes for one year).")
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    return db


def _rows(cur) -> list[dict]:
    return [dict(r) for r in cur.fetchall()]


def summary(path: Path) -> dict:
    db = _connect(path)
    meta = {r["key"]: json.loads(r["value"]) for r in db.execute("SELECT * FROM meta")}
    tot = dict(db.execute("SELECT COUNT(*) shifts, SUM(produced) produced, SUM(reference) reference, SUM(lost_veh) lost_veh, "
                          "SUM(lost_eur) lost_eur, AVG(oee_pct) oee_pct FROM shifts").fetchone())
    inc = dict(db.execute("SELECT COUNT(*) n, SUM(downtime_min) downtime_min, SUM(cost_eur) cost_eur FROM incidents "
                          "WHERE kind != 'overload_request'").fetchone())
    monthly = _rows(db.execute(
        "SELECT s.month, COUNT(*) shifts, ROUND(SUM(produced)) produced, ROUND(SUM(reference)) reference, ROUND(AVG(oee_pct), 1) oee_pct, "
        "ROUND(SUM(lost_eur)) lost_eur, (SELECT COUNT(*) FROM incidents i WHERE substr(i.date,1,7) = s.month AND i.kind != 'overload_request') incidents "
        "FROM shifts s GROUP BY s.month ORDER BY s.month"))
    by_kind = _rows(db.execute("SELECT kind, kind_label, COUNT(*) n, ROUND(SUM(downtime_min)) downtime_min, ROUND(SUM(cost_eur)) cost_eur "
                               "FROM incidents GROUP BY kind ORDER BY n DESC"))
    decisions = _rows(db.execute("SELECT decision_quality quality, COUNT(*) n, ROUND(AVG(cost_eur)) avg_cost_eur FROM incidents "
                                 "WHERE kind IN ('cooling_wear', 'overload_request') GROUP BY decision_quality"))
    db.close()
    return {"meta": meta, "totals": tot, "incidents": inc, "monthly": monthly, "by_kind": by_kind,
            "decisions": decisions, "top_machines": machines(path)[:5]}


def machines(path: Path) -> list[dict]:
    """Fiabilité par machine sur l'année : pannes, MTBF, MTTR, coûts, causes principales."""
    db = _connect(path)
    shifts = db.execute("SELECT COUNT(*) FROM shifts").fetchone()[0]
    prod_h = shifts * 7.67
    rows = _rows(db.execute(
        "SELECT station, station_name, machine, machine_label, COUNT(*) failures, ROUND(SUM(downtime_min)) downtime_min, "
        "ROUND(AVG(downtime_min), 1) mttr_min, ROUND(SUM(line_loss_veh), 1) line_loss_veh, ROUND(SUM(cost_eur)) cost_eur, "
        "MAX(date) last_failure FROM incidents WHERE machine IS NOT NULL AND kind != 'overload_request' "
        "GROUP BY station, machine ORDER BY cost_eur DESC"))
    for r in rows:
        r["mtbf_h"] = round(prod_h / r["failures"], 1) if r["failures"] else None
        r["top_causes"] = _rows(db.execute(
            "SELECT cause, COUNT(*) n FROM incidents WHERE station = ? AND machine = ? GROUP BY cause ORDER BY n DESC LIMIT 3",
            (r["station"], r["machine"])))
    db.close()
    return rows


def incidents(path: Path, station: str | None = None, machine: str | None = None, kind: str | None = None,
              since: str | None = None, until: str | None = None, q: str | None = None, limit: int = 50) -> list[dict]:
    db = _connect(path)
    where, args = [], []
    for col, val in (("station", station), ("machine", machine), ("kind", kind)):
        if val:
            where.append(f"{col} = ?")
            args.append(val)
    if since:
        where.append("date >= ?")
        args.append(since)
    if until:
        where.append("date <= ?")
        args.append(until)
    if q:
        where.append("(cause LIKE ? OR outcome LIKE ? OR machine_label LIKE ?)")
        args += [f"%{q}%"] * 3
    sql = "SELECT * FROM incidents" + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY start_ts DESC LIMIT ?"
    out = _rows(db.execute(sql, args + [max(1, min(500, int(limit)))]))
    db.close()
    return out


def incident(path: Path, incident_id: str) -> dict:
    db = _connect(path)
    row = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if row is None:
        db.close()
        raise TwinError(f"Unknown incident: {incident_id}.")
    out = dict(row)
    out["options"] = _rows(db.execute("SELECT option_id, label, delta_veh, total_cost_eur, risk, chosen, best FROM options "
                                      "WHERE incident_id = ? ORDER BY option_id", (incident_id,)))
    trace: dict[str, list] = {}
    for r in db.execute("SELECT variable, t_rel, value FROM traces WHERE incident_id = ? ORDER BY variable, t_rel", (incident_id,)):
        trace.setdefault(r["variable"], []).append([r["t_rel"], r["value"]])
    out["trace"] = trace
    out["events"] = _rows(db.execute("SELECT min, ts, type, text FROM events WHERE shift_id = ? AND min BETWEEN ? AND ? ORDER BY min",
                                     (out["shift_id"], out["start_min"] - 10, (out["end_min"] or out["start_min"]) + 30)))
    db.close()
    return out


def similar(path: Path, station: str, machine: str | None = None, kind: str | None = None) -> dict:
    """Incidents passés comparables et leur issue : ce que l'équipe a fait, ce que ça a coûté."""
    db = _connect(path)
    where, args = ["station = ?"], [station]
    if machine:
        where.append("machine = ?")
        args.append(machine)
    if kind:
        where.append("kind = ?")
        args.append(kind)
    w = " AND ".join(where)
    stats = dict(db.execute(f"SELECT COUNT(*) n, ROUND(AVG(downtime_min), 1) avg_downtime_min, ROUND(AVG(line_loss_veh), 1) "
                            f"avg_loss_veh, ROUND(AVG(cost_eur)) avg_cost_eur, MIN(date) first, MAX(date) last FROM incidents WHERE {w}",
                            args).fetchone())
    by_decision = _rows(db.execute(f"SELECT decision, decision_label, decision_quality, COUNT(*) n, ROUND(AVG(line_loss_veh), 1) "
                                   f"avg_loss_veh, ROUND(AVG(cost_eur)) avg_cost_eur FROM incidents WHERE {w} AND decision IS NOT NULL "
                                   f"GROUP BY decision ORDER BY avg_cost_eur", args))
    causes = _rows(db.execute(f"SELECT cause, COUNT(*) n, ROUND(AVG(downtime_min), 1) avg_downtime_min FROM incidents WHERE {w} "
                              f"GROUP BY cause ORDER BY n DESC LIMIT 5", args))
    recent = _rows(db.execute(f"SELECT id, start_ts, kind_label, cause, downtime_min, line_loss_veh, cost_eur, decision, "
                              f"best_option, outcome FROM incidents WHERE {w} ORDER BY start_ts DESC LIMIT 5", args))
    early = dict(db.execute(f"SELECT COUNT(*) with_warning, ROUND(AVG(early_warning_min - start_min), 1) avg_detect_min "
                            f"FROM incidents WHERE {w} AND early_warning_min IS NOT NULL", args).fetchone())
    db.close()
    return {"filter": {"station": station, "machine": machine, "kind": kind}, "stats": stats, "by_decision": by_decision,
            "causes": causes, "recent": recent, "early_warnings": early}


def maintenance(path: Path, station: str | None = None) -> list[dict]:
    db = _connect(path)
    sql = "SELECT * FROM maintenance" + (" WHERE station = ?" if station else "") + " ORDER BY date DESC LIMIT 60"
    out = _rows(db.execute(sql, [station] if station else []))
    db.close()
    return out


__all__ = ["plan_year", "run_shift", "build", "summary", "machines", "incidents", "incident", "similar", "maintenance"]
