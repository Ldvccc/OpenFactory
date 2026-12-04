"""Construction de shared/factory_state.json (contrat lu par l'agent et le front)."""

from __future__ import annotations

from . import line as line_mod
from .alarms import EXCLUDED_KEYS, state_of

SCHEMA_VERSION = "2.2"


def _r(x, nd=1):
    return None if x is None else round(x, nd)


def station_status(engine, sid: str) -> tuple[str, str | None]:
    s, defs = engine.state, engine.cfg["variable_defs"]
    st = s["stations"][sid]
    if st.get("interlock"):
        return "critical", "safety_fault" if st["interlock"]["kind"] == "safety" else "interlock"
    if st["down_reason"] == "breakdown":
        return "critical", "breakdown"
    if line_mod.station_down(s, st):
        return "stopped", st["down_reason"]
    order = {"normal": 0, "warning": 1, "critical": 2}
    worst, reason = "normal", None
    for vid, d in defs.items():
        if d["station"] != sid or d["key"] in EXCLUDED_KEYS:
            continue
        status = s["statuses"].get(vid)
        if order.get(status, 0) > order[worst]:
            worst, reason = status, vid
    if worst == "normal" and st["flow_state"] in ("starved", "blocked"):
        reason = st["flow_state"]
    return worst, reason


def alarm_counts(alarms: list) -> dict:
    """Compteurs pour l'opérateur : actives, non acquittées (actives ou revenues à la normale)."""
    states = [state_of(a) for a in alarms]
    return {"active": sum(st.startswith("active") for st in states),
            "unacknowledged": sum(st in ("active_unack", "rtn_unack") for st in states),
            "returned_unacknowledged": states.count("rtn_unack"),
            "critical_active": sum(1 for a, st in zip(alarms, states) if st.startswith("active") and a["severity"] == "critical")}


def build_summary(engine, all_variables: bool = False) -> dict:
    """Vue compacte pour l'agent : l'essentiel sans l'historique ni les variables normales."""
    full = build(engine, history=False)
    if not all_variables:
        full["variables"] = [v for v in full["variables"] if v["status"] not in ("normal",)]
    full["events"] = full["events"][-15:]
    full["alarms"] = [a for a in full["alarms"] if a["status"] == "open"]
    full["actions"] = full["actions"][-5:]
    full["chat"] = full["chat"][-10:]
    full["agent"]["trace"] = full["agent"]["trace"][-10:]
    return full


def build(engine, history: bool = True) -> dict:
    cfg, s = engine.cfg, engine.state
    line = cfg["line"]
    value = line["vehicle_value_eur"]
    k = s["kpis"]
    m = engine.minute
    brk = engine.next_break()
    on_break = engine.on_break()
    delta = k["produced"] - k["reference"]
    lost = max(0.0, -delta)
    shift_target = (line["shift_duration_min"] - sum(b["duration_min"] for b in s["breaks"])) * line["base_rate_vph"] / 60
    elapsed_prod = k["reference"] * 60 / line["base_rate_vph"]
    stations_out = []
    uptime_total = 0.0
    _, out_buf = line_mod.buffer_maps(cfg)
    for sid in line_mod.station_order(cfg):
        st = s["stations"][sid]
        status, reason = station_status(engine, sid)
        total = st["uptime_min"] + st["downtime_min"]
        availability = 100.0 * st["uptime_min"] / total if total else 100.0
        uptime_total += availability
        stations_out.append({
            "id": sid,
            "name": st["name"],
            "status": status,
            "reason": reason,
            "capacity_vph": st["capacity_vph"],
            "max_capacity_vph": _r(line["overcapacity_factor"] * st["capacity_vph"]),
            "capacity_limit_vph": st["capacity_limit_vph"],
            "capacity_limit_until_min": st["capacity_limit_until"],
            "throughput_vph": _r(st["output_last"] * 60),
            "flow_state": st["flow_state"],
            "load_pct": _r(100.0 * engine.target_rate_vph() / st["capacity_vph"]),
            "damage": _r(st["damage"], 3),
            "health_pct": _r(100.0 * (1 - min(1.0, st["damage"]))),
            "availability_pct": _r(availability),
            "last_maintenance_h": _r(st["minutes_since_maintenance"] / 60),
            "running": not line_mod.station_down(s, st),
            "fault": st["down_reason"] == "breakdown",
            "down_reason": st["down_reason"],
            "down_until_min": st["down_until"],
            "buffer_out_veh": _r(s["buffers"][out_buf[sid]]["level"]) if sid in out_buf else None,
            "plc_state": s["variables"].get(f"{sid}.plc_state"),
            "blocked_by": st.get("blocked_by"),
            "starved_by": st.get("starved_by"),
            "fault_id": st.get("fault_id"),
            "andon": s["variables"].get(f"{sid}.andon"),
            "interlock": st.get("interlock"),
            "machines": cfg["machines"][sid],
        })
    first_pass = s["variables"].get("qc.first_pass") or 100
    performance = k["produced"] / k["reference"] if k["reference"] else 1.0
    oee = (uptime_total / len(stations_out) / 100.0) * min(1.0, performance) * first_pass / 100.0 * 100.0

    variables_out = []
    for vid, d in cfg["variable_defs"].items():
        item = {
            "id": vid, "tag": d["tag"], "station": d["station"], "machine": d["machine"], "machine_label": d["machine_label"],
            "dataset": d.get("dataset"),
            "label": d["label"], "type": d["type"],
            "value": s["variables"].get(vid), "unit": d.get("unit", "-" if d["type"] != "analog" else None),
            "status": s["statuses"].get(vid), "editable": d["editable"], "safety": d["safety"], "prio": d["prio"],
        }
        if d["type"] == "tor":
            item.update(normal=d["normal"], severity=d["severity"], signal=d["signal"], unit="-")
        else:
            item.update(nominal=d.get("nominal"), direction=d.get("direction"), warn=d.get("warn"), crit=d.get("crit"))
            if d["type"] == "enum":
                item["values"] = d.get("values", {})
        variables_out.append(item)

    pending = next((a for a in reversed(s["actions"]) if a["status"] == "pending"), None)
    roles = line["escalation"]["roles"]
    sc = s.get("scenario")
    out = {
        "schema_version": SCHEMA_VERSION,
        "clock": {
            "sim_minute": m,
            "speed": s["speed"],
            "paused": s["paused"],
            "pause_reason": (s.get("pause") or {}).get("reason"),
            "paused_by": (s.get("pause") or {}).get("by"),
            "paused_at_min": (s.get("pause") or {}).get("at_min"),
            "pause_event": (s.get("pause") or {}).get("event"),
            "auto_resume_in_s": _auto_resume_in(engine),
            "auto_pause_enabled": bool(engine.auto_pause),
            "on_break": on_break,
            "next_break_at_min": brk["start_min"] if brk else None,
            "next_break_in_min": (0 if on_break else brk["start_min"] - m) if brk else None,
            "break_duration_min": brk["duration_min"] if brk else line["default_break"]["duration_min"],
            "shift_duration_min": line["shift_duration_min"],
        },
        "scenario": ({k2: sc.get(k2) for k2 in ("id", "label", "injected_at_min", "active", "params",
                                                 "resolved_at_min", "request_open")}
                     if sc else {"id": None, "active": False}),
        "kpis": {
            "throughput_vph": _r(k["output_last"] * 60),
            "target_rate_vph": _r(engine.target_rate_vph()),
            "target_increase_pct": s["target_increase_pct"],
            "oee_pct": _r(oee),
            "vehicles_produced": _r(k["produced"]),
            "reference_veh": _r(k["reference"]),
            "delta_veh": _r(delta),
            "vehicles_lost": _r(lost),
            "shift_target_veh": _r(shift_target),
            "elapsed_production_min": _r(elapsed_prod, 0),
            "vehicle_value_eur": value,
            "downtime_eur_per_min": 0 if on_break else round(max(0.0, line["base_rate_vph"] / 60 - k["output_last"]) * value),
            "lost_value_eur": round(lost * value),
            "extra_costs_eur": round(k["extra_costs_eur"]),
            "cumulated_cost_eur": round(lost * value + k["extra_costs_eur"]),
        },
        "stations": stations_out,
        "buffers": [{"id": b["id"], "from": b["from"], "to": b["to"], "level_veh": _r(b["level"]), "max_veh": b["max"]}
                    for b in s["buffers"].values()],
        "variables": variables_out,
        "alarms": [{**a, "state": state_of(a)} for a in s["alarms"]],
        "alarm_counts": alarm_counts(s["alarms"]),
        "context": {
            **line["context"],
            "escalation_role": roles[s["escalation_level"]],
            "escalation_level": s["escalation_level"],
            "escalation_delay_min": line["escalation"]["delay_min"],
            "scheduled_interventions": [{"at_min": x["at"], **x["action"], "action_id": x["source"]}
                                        for x in s["scheduled"]],
            "active_guardrails": s["guardrails"],
            "past_incidents": [{"min": e["min"], "station": e.get("station"), "text": e["text"]}
                               for e in s["events"] if e["type"] == "breakdown"],
        },
        "agent": s["agent"],
        "forecasts": s.get("forecasts", []),
        "faults": s.get("faults", [])[-20:],
        "datasets": _datasets(engine),
        "impacts": s.get("impacts", []),
        "pending_action": _action_view(pending) if pending else None,
        "actions": [_action_view(a) for a in s["actions"][-20:]],
        "chat": s["chat"],
        "events": s["events"][-30:],
    }
    if history:
        out["history"] = s["history"]
    return out


def example() -> dict:
    """État de référence pour le front : wear à la minute 10, diagnostic posé, option B en attente."""
    from .engine import Engine

    eng = Engine()
    eng.inject("wear")
    eng.tick(10)
    eng.add_trace("observe", "Flow 4.8 L/min, gun 71 °C, inlet water 20 °C")
    eng.set_diagnosis("Cooling circuit partially clogged", 0.85,
                      ["weld.water_flow dropping: 8.0 -> 4.8 L/min",
                       "weld.water_in_temp stable at 20 °C: the chiller is not the cause"])
    eng.add_trace("simulate", "3 options compared by the engine")
    keys = ("id", "label", "actions", "delta_veh", "vehicles_lost", "extra_cost_eur", "total_cost_eur", "net_eur",
            "risk", "risk_label", "breakdowns")
    eng.state["agent"]["options"] = [{k: o[k] for k in keys} for o in eng.simulate()["options"]]
    eng.propose({"id": "B"}, "0 vehicles lost for €4,000, repair during the break")
    eng.add_chat("agent", "Body-in-white alert: flow 4.8 L/min, gun 71 °C. Probable cause: clogged circuit. "
                          "I recommend B (0 vehicles lost, €4,000). Breakdown expected in 30 min without action.")
    return build(eng)


def _datasets(engine) -> list:
    from . import replay
    out = replay.info(engine.cfg)
    for ds in out:
        st = engine.state.get("replay", {}).get(ds["id"], {})
        ds["current_sequence"] = st.get("sequence", "healthy")
        ds["position"] = st.get("pos", 0)
    return out


def _auto_resume_in(engine) -> int | None:
    import time
    p = engine.state.get("pause")
    if not engine.state["paused"] or not p or p.get("by") == "human":
        return None
    limit = engine.cfg["line"].get("auto_pause", {}).get("max_real_s", 120)
    return max(0, round(limit - (time.time() - p.get("since", time.time()))))


def _action_view(rec: dict) -> dict:
    sim = rec.get("simulation") or {}
    keys = ("delta_veh", "vehicles_lost", "extra_cost_eur", "total_cost_eur", "net_eur", "risk", "risk_label",
            "breakdowns", "guardrail_triggers")
    return {
        "id": rec["id"], "option_id": rec["option_id"], "label": rec["label"], "actions": rec["actions"],
        "requires_approval": rec["requires_approval"], "status": rec["status"],
        "created_at_min": rec["created_at_min"], "decided_at_min": rec["decided_at_min"],
        "decided_by": rec["decided_by"], "rationale": rec["rationale"], "reason": rec["reason"],
        "guardrails": [dict(g, fallback_option=rec.get("fallback_option")) for g in rec["guardrails"]],
        "escalated": rec["escalated"],
        "simulation": {k2: sim.get(k2) for k2 in keys},
    }
