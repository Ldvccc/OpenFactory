"""Alarmes : création, aggravation, résolution, escalade, acquittement (ISA-18.2).

États d'une alarme (champ `state`) :
  active_unack  active, pas encore vue par l'opérateur
  active_ack    active, acquittée
  rtn_unack     revenue à la normale sans avoir été acquittée : reste affichée jusqu'à l'acquittement
  cleared       revenue à la normale et acquittée
L'acquittement est réservé à l'humain : l'agent ne peut pas acquitter.
"""

from __future__ import annotations

from . import scenarios as scenarios_mod
from .errors import TwinError

RANK = {"info": 0, "warning": 1, "critical": 2}
EXCLUDED_KEYS = {"running", "fault", "plc_state", "andon", "run_cmd", "heartbeat"}  # couverts ailleurs


def wanted_alarms(engine) -> dict:
    cfg, s = engine.cfg, engine.state
    defs, statuses = cfg["variable_defs"], s["statuses"]
    wear = scenarios_mod.active(engine, "wear")
    overload_vars = {sig["variable"] for sig in cfg["scenarios"]["overload"].get("signature", [])}
    wanted: dict = {}
    for sid, st in s["stations"].items():
        bad = [vid for vid, d in defs.items()
               if d["station"] == sid and not d["safety"] and d["key"] not in EXCLUDED_KEYS
               and statuses.get(vid) in ("warning", "critical")]
        if bad:
            severity = max((statuses[v] for v in bad), key=RANK.get)
            if wear and wear["station"] == sid:
                title = cfg["scenarios"]["wear"]["alarm_title"]
            elif any(v.endswith(".health_pct") or v in overload_vars for v in bad):
                title = f"{cfg['scenarios']['overload']['alarm_title']} ({st['name']})"
            else:
                title = f"Process drift ({st['name']})"
            wanted[f"{sid}:process"] = {"station": sid, "severity": severity, "title": title, "variables": bad}
        if st["down_reason"] == "breakdown":
            wanted[f"{sid}:breakdown"] = {"station": sid, "severity": "critical", "title": f"Breakdown ({st['name']})",
                                          "variables": [f"{sid}.fault", f"{sid}.running"]}
        il = st.get("interlock")
        if il:
            title = (f"Safety fault ({st['name']})" if il["kind"] == "safety"
                     else f"PLC interlock ({st['name']}): {', '.join(il['labels'])}")
            wanted[f"{sid}:interlock"] = {"station": sid, "severity": "critical", "title": title,
                                          "variables": il["variables"]}
    sc = scenarios_mod.active(engine, "overload")
    if sc and sc.get("request_open"):
        x = sc["params"]["x"]
        wanted["line:request"] = {"station": None, "severity": "info",
                                  "title": f"{cfg['scenarios']['overload']['request_title']} +{x:g} %",
                                  "variables": [f"{sid}.load_pct" for sid in s["stations"]]}
    return wanted


def update(engine) -> None:
    s = engine.state
    roles = engine.cfg["line"]["escalation"]["roles"]
    delay = engine.cfg["line"]["escalation"]["delay_min"]
    wanted = wanted_alarms(engine)
    open_by_key = {a["key"]: a for a in s["alarms"] if a["status"] == "open"}
    for key, w in wanted.items():
        alarm = open_by_key.get(key)
        if alarm is None:
            s["seq"]["alarm"] += 1
            alarm = {
                "id": f"al-{s['seq']['alarm']:03d}", "key": key, "raised_at_min": engine.minute,
                "station": w["station"], "severity": w["severity"], "title": w["title"],
                "variables": w["variables"], "owner_role": roles[s["escalation_level"]],
                "handling": "human_approval" if w["severity"] != "info" else "agent_analysis",
                "status": "open", "escalate_after_min": delay, "escalated": False, "resolved_at_min": None,
                "acknowledged": False, "acked_by": None, "acked_at_min": None,
            }
            s["alarms"].append(alarm)
            engine.log("alarm_raised", f"{alarm['severity'].capitalize()} alarm: {alarm['title']} "
                       f"({', '.join(_describe(engine, v) for v in w['variables'])}).",
                       notify=True, alarm_id=alarm["id"], severity=alarm["severity"])
        else:
            alarm.pop("clear_since", None)
            if RANK[w["severity"]] > RANK[alarm["severity"]]:
                engine.log("alarm_worsened", f"Alarm {alarm['id']} escalated to {w['severity']}: {w['title']} "
                           f"({', '.join(_describe(engine, v) for v in w['variables'])}).",
                           notify=True, alarm_id=alarm["id"], severity=w["severity"])
            # Une alarme ouverte garde sa gravité maximale : le bruit autour d'un seuil ne la fait pas osciller.
            severity = max(w["severity"], alarm["severity"], key=RANK.get)
            alarm.update(severity=severity, title=w["title"], variables=sorted(set(alarm["variables"]) | set(w["variables"])),
                         owner_role=roles[s["escalation_level"]])
    delay = engine.cfg["line"].get("alarm_clear_delay_min", 3)
    for key, alarm in open_by_key.items():
        if key in wanted:
            continue
        if key.endswith(":process") and delay:
            # Hystérésis : une alarme de dérive n'est résolue qu'après `delay` minutes sans anomalie.
            since = alarm.setdefault("clear_since", engine.minute)
            if engine.minute - since < delay:
                continue
        alarm.pop("clear_since", None)
        alarm["status"] = "resolved"
        alarm["resolved_at_min"] = engine.minute
        engine.log("alarm_resolved", f"Alarm {alarm['id']} returned to normal: {alarm['title']}.", alarm_id=alarm["id"])
    # On ne garde que les 50 dernières alarmes résolues et acquittées (une alarme non vue reste affichée).
    resolved = [a for a in s["alarms"] if a["status"] == "resolved" and a.get("acknowledged", True)]
    if len(resolved) > 50:
        drop = {a["id"] for a in resolved[:-50]}
        s["alarms"] = [a for a in s["alarms"] if a["id"] not in drop]


def state_of(alarm: dict) -> str:
    acked = alarm.get("acknowledged", False)
    if alarm["status"] == "open":
        return "active_ack" if acked else "active_unack"
    return "cleared" if acked else "rtn_unack"


def acknowledge(engine, alarm_id: str, by: str = "human", note: str | None = None) -> dict:
    """Acquitte une alarme (active ou revenue à la normale). Ne la résout pas et n'exécute rien."""
    alarm = next((a for a in engine.state["alarms"] if a["id"] == alarm_id), None)
    if alarm is None:
        raise TwinError(f"Unknown alarm: {alarm_id}.")
    if alarm.get("acknowledged"):
        return alarm
    alarm.update(acknowledged=True, acked_by=by, acked_at_min=engine.minute)
    if note:
        alarm["ack_note"] = str(note)[:300]
    engine.log("alarm_acknowledged", f"Alarm {alarm['id']} acknowledged: {alarm['title']}"
               + (f" ({alarm['ack_note']})" if note else "") + ".", alarm_id=alarm["id"], by=by)
    return alarm


def acknowledge_all(engine, by: str = "human") -> list[dict]:
    return [acknowledge(engine, a["id"], by) for a in engine.state["alarms"] if not a.get("acknowledged")]


def _describe(engine, vid: str) -> str:
    """Variable lisible : libellé = valeur unité (oui / non pour les tout-ou-rien, libellé pour les états)."""
    d = engine.cfg["variable_defs"].get(vid, {})
    v = engine.state["variables"].get(vid)
    unit = d.get("unit") or ""
    if isinstance(v, bool):
        v = "yes" if v else "no"
    elif isinstance(v, float):
        v = f"{v:g}"
    elif d.get("values") and v in d["values"]:
        v = d["values"][v]
    return f"{d.get('label', vid)} = {v}{' ' + unit if unit and unit != '-' else ''}"


def escalate_overdue(engine) -> None:
    """Escalade sans exécuter : action en attente ou alarme non traitée depuis le délai configuré."""
    s = engine.state
    delay = engine.cfg["line"]["escalation"]["delay_min"]
    m = engine.minute
    for rec in s["actions"]:
        if rec["status"] == "pending" and not rec["escalated"] and m - rec["created_at_min"] >= delay:
            rec["escalated"] = True
            engine.escalate(f"action {rec['id']} ({rec['label']}) not approved for {delay} min. "
                            "No action was executed.")
    for al in s["alarms"]:
        if al["status"] != "open" or al["escalated"] or al["severity"] == "info":
            continue
        if m - al["raised_at_min"] < delay:
            continue
        handled = any(r["created_at_min"] >= al["raised_at_min"] for r in s["actions"])
        if not handled:
            al["escalated"] = True
            engine.escalate(f"alarm {al['id']} ({al['title']}) without a proposal for {delay} min.")
