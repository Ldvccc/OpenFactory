"""Création de l'état initial (dictionnaire sérialisable en JSON)."""

from __future__ import annotations


def new_state(cfg: dict) -> dict:
    line = cfg["line"]
    stations = {}
    for s in line["stations"]:
        stations[s["id"]] = {
            "id": s["id"],
            "name": s["name"],
            "capacity_vph": float(s["capacity_vph"]),
            "capacity_limit_vph": None,
            "capacity_limit_until": None,
            "down_until": None,
            "down_reason": None,
            "restore_on_end": False,
            "interlock": None,
            "damage": 0.0,
            "damage_peak": 0.0,
            "output_last": 0.0,
            "produced": 0.0,
            "flow_state": "running",
            "uptime_min": 0,
            "downtime_min": 0,
            "minutes_since_maintenance": s.get("last_maintenance_h", 0) * 60,
        }
    buffers = {
        b["id"]: {
            "id": b["id"],
            "from": b["from"],
            "to": b["to"],
            "level": float(b["initial_veh"]),
            "max": float(b["max_veh"]),
        }
        for b in line["buffers"]
    }
    return {
        "schema_version": "1.0",
        "seed": line["seed"],
        "minute": 0,
        "paused": False,
        "pause": None,
        "speed": 60,
        "target_increase_pct": 0.0,
        "breaks": [dict(line["default_break"])],
        "stations": stations,
        "buffers": buffers,
        "kpis": {"produced": 0.0, "reference": 0.0, "extra_costs_eur": 0.0, "output_last": 0.0},
        "scenario": None,
        "scheduled": [],
        "guardrails": [],
        "sensor_overrides": {},
        "faults": [],
        "replay": {},
        "impacts": [],
        "planning": {"studies": [], "seq": 0},
        "dyn": {},
        "variables": {},
        "statuses": {},
        "history": {},
        "alarms": [],
        "actions": [],
        "events": [],
        "chat": [],
        "agent": {"step": "idle", "diagnosis": None, "recommendation": None, "trace": []},
        "escalation_level": 0,
        "seq": {"alarm": 0, "action": 0, "event": 0, "fault": 0},
    }
