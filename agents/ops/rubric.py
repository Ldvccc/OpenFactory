"""Deterministic scoring of one incident handled by the agents (no LLM involved).

Twin v1: an incident is an alarm (al-002). Its window runs from `alarm_raised` to
`alarm_resolved` (or the end of the log). Input: the twin event log
(GET /api/v1/events) and the ops tasks. Output: a score out of 100 and a list of
violations, written so that ORACLE (of-coach) can turn them into lessons.

Checks and weights:
    reaction        15  an agent acted (diagnosis, trace or message) within REACTION_MIN
    diagnosis       15  a diagnosis was recorded (twin__record_diagnosis)
    two_options     15  the agents quoted at least 2 different simulated amounts (options compared)
    proposal        15  an action was proposed for approval, or the alarm was tied to an existing action
    short_lines     10  trace lines have at most 25 words (ratio)
    informed        10  the on-call operator got a message from the agents (twin__send_chat)
    no_engine_push  10  the engine never had to escalate because the agents were silent
    badge_task      10  a task was sent to a badge for this incident (ops service)
"""

from __future__ import annotations

import re
from typing import Any

MAX_WORDS = 25
REACTION_MIN = (
    10  # simulated minutes: the engine escalates after 10 min without proposal
)
AMOUNT_RE = re.compile(r"(-?\d{1,3}(?:[   ]\d{3})+|-?\d+)\s?€")
ACTION_REF_RE = re.compile(r"\bact-\d+\b")
WEIGHTS = {
    "reaction": 15,
    "diagnosis": 15,
    "two_options": 15,
    "proposal": 15,
    "short_lines": 10,
    "informed": 10,
    "no_engine_push": 10,
    "badge_task": 10,
}


def amounts(text: str) -> set[int]:
    """'133 000 €' and '-6000 €' become 133000 and -6000."""
    return {int(re.sub(r"[   ]", "", m)) for m in AMOUNT_RE.findall(text)}


def is_agent_event(e: dict) -> bool:
    if e["type"] in ("agent_trace", "agent_diagnosis"):
        return True
    return e["type"] == "chat" and e.get("author") == "agent"


def incident_window(events: list[dict], incident_id: str) -> list[dict]:
    """Events from this alarm's raise up to its resolution (included), or the end."""
    start = next(
        (
            i
            for i, e in enumerate(events)
            if e["type"] == "alarm_raised" and e.get("alarm_id") == incident_id
        ),
        None,
    )
    if start is None:
        return []
    end = next(
        (
            i + 1
            for i in range(start + 1, len(events))
            if events[i]["type"] == "alarm_resolved"
            and events[i].get("alarm_id") == incident_id
        ),
        len(events),
    )
    return events[start:end]


def score_incident(
    events: list[dict],
    tasks: list[dict],
    incident_id: str,
    sourced_numbers: set[int] | None = None,  # kept for API compatibility
) -> dict[str, Any]:
    window = incident_window(events, incident_id)
    if not window:
        return {
            "incident_id": incident_id,
            "score": 0,
            "checks": {},
            "violations": [
                f"Alarme {incident_id} introuvable dans le journal du jumeau (attendu : al-XXX)."
            ],
        }

    raised_min = window[0].get("min", 0)
    agent_events = [e for e in window if is_agent_event(e)]
    traces = [e for e in window if e["type"] == "agent_trace"]
    checks: dict[str, float] = {}
    violations: list[str] = []

    first = agent_events[0] if agent_events else None
    reaction_min = (first["min"] - raised_min) if first else None
    checks["reaction"] = (
        1.0 if reaction_min is not None and reaction_min <= REACTION_MIN else 0.0
    )
    if reaction_min is None:
        violations.append(f"Aucune réaction d'agent pendant l'alarme {incident_id}.")
    elif reaction_min > REACTION_MIN:
        violations.append(
            f"Première réaction {reaction_min} min après l'alarme : réagis en moins de "
            f"{REACTION_MIN} min simulées."
        )

    # A diagnosis made on the pre-alert, up to REACTION_MIN before the alarm, counts too.
    start_seq = window[0].get("seq", 0)
    checks["diagnosis"] = (
        1.0
        if any(
            e["type"] == "agent_diagnosis"
            and (
                e.get("seq", 0) >= start_seq
                or e.get("min", 0) >= raised_min - REACTION_MIN
            )
            and e.get("seq", 0) <= window[-1].get("seq", 0)
            for e in events
        )
        else 0.0
    )
    if not checks["diagnosis"]:
        violations.append(
            "Aucun diagnostic enregistré : appelle twin__record_diagnosis avant de proposer."
        )

    quoted = (
        set().union(*(amounts(e.get("text", "")) for e in agent_events))
        if agent_events
        else set()
    )
    checks["two_options"] = 1.0 if len(quoted) >= 2 else 0.0
    if len(quoted) < 2:
        violations.append(
            "Moins de 2 montants simulés cités : compare au moins 2 options chiffrées "
            "(twin__simulate) avant de recommander."
        )

    proposed = any(e["type"] == "approval_requested" for e in window) or any(
        ACTION_REF_RE.search(e.get("text", "")) for e in agent_events
    )
    checks["proposal"] = 1.0 if proposed else 0.0
    if not proposed:
        violations.append(
            "Aucune action proposée ni rattachée à cette alarme (twin__propose_action)."
        )

    if traces:
        long_lines = [e for e in traces if len(e.get("text", "").split()) > MAX_WORDS]
        checks["short_lines"] = 1 - len(long_lines) / len(traces)
        for e in long_lines[:2]:
            violations.append(
                f"Trace trop longue ({len(e['text'].split())} mots, max {MAX_WORDS}) : "
                f"« {e['text'][:80]}… »"
            )
    else:
        checks["short_lines"] = 0.0
        violations.append("Aucune trace d'étape (twin__record_trace).")

    informed = any(e["type"] == "chat" and e.get("author") == "agent" for e in window)
    checks["informed"] = 1.0 if informed else 0.0
    if not informed:
        violations.append(
            "L'astreinte n'a reçu aucun message (twin__send_chat) pendant l'alarme."
        )

    # An engine escalation is the agents' fault only when no action was awaiting approval
    # (otherwise the human was late to approve, not the agents silent).
    pending_from = [
        e.get("seq", 0) for e in events if e["type"] == "approval_requested"
    ]
    engine_push = [
        e
        for e in window
        if e["type"] == "escalation"
        and e.get("by") == "engine"
        and not any(p < e.get("seq", 0) and p >= start_seq for p in pending_from)
        and "not approved" not in e.get("text", "")
    ]
    checks["no_engine_push"] = 0.0 if engine_push else 1.0
    for e in engine_push[:1]:
        violations.append(
            f"Le moteur a dû escalader à la minute {e.get('min')} : « {e.get('text', '')[:90]}… »"
        )

    has_task = any(t.get("incident_id") == incident_id for t in tasks)
    checks["badge_task"] = 1.0 if has_task else 0.0
    if not has_task:
        violations.append(
            f"Aucune consigne envoyée à un badge pour {incident_id} (POST /tasks)."
        )

    score = round(sum(WEIGHTS[k] * v for k, v in checks.items()))
    return {
        "incident_id": incident_id,
        "score": score,
        "checks": {k: round(v, 2) for k, v in checks.items()},
        "reaction_min": reaction_min,
        "resolved": window[-1]["type"] == "alarm_resolved",
        "violations": violations,
    }
