"""Deterministic scoring of one incident handled by the agents (no LLM involved).

Input: the twin event log (GET /events) and the ops tasks. Output: a score out of 100
and a list of violations written so that the coach agent can turn them into lessons.

Checks and weights:
    reaction            15  an agent wrote in the journal after the incident
    two_options         15  at least 2 different catalogue actions were simulated
    decision            15  a decision was published
    best_option         15  the chosen action has the lowest simulated cost_added
    short_lines         10  journal lines have at most 25 words (ratio)
    grounded_numbers    20  numbers >= 100 quoted by agents come from the twin or sourced market prices
    badge_task          10  a task was sent to a badge for this incident
"""

from __future__ import annotations

import re
from itertools import combinations
from typing import Any

MAX_WORDS = 25
NUMBER_RE = re.compile(r"(?<![\w.])\d{1,3}(?:[   ,]\d{3})+(?!\d)|\d+")
WEIGHTS = {
    "reaction": 15,
    "two_options": 15,
    "decision": 15,
    "best_option": 15,
    "short_lines": 10,
    "grounded_numbers": 20,
    "badge_task": 10,
}


def parse_numbers(text: str) -> list[int]:
    """'38 000', '38,000' and '38000' all become 38000."""
    return [int(re.sub(r"[   ,]", "", m)) for m in NUMBER_RE.findall(text)]


def incident_window(events: list[dict], incident_id: str) -> list[dict]:
    """Events from this incident's creation up to the next incident (or the end)."""
    start = next(
        (
            i
            for i, e in enumerate(events)
            if e["type"] == "incident" and e.get("incident") == incident_id
        ),
        None,
    )
    if start is None:
        return []
    end = next(
        (i for i in range(start + 1, len(events)) if events[i]["type"] == "incident"),
        len(events),
    )
    return events[start:end]


def score_incident(
    events: list[dict],
    tasks: list[dict],
    incident_id: str,
    sourced_numbers: set[int] | None = None,
) -> dict[str, Any]:
    """sourced_numbers: values stored with a source URL (GET /market/prices) may be quoted too."""
    window = incident_window(events, incident_id)
    if not window:
        return {
            "incident_id": incident_id,
            "score": 0,
            "checks": {},
            "violations": [f"Incident {incident_id} introuvable dans /events."],
        }

    logs = [e for e in window if e["type"] == "agent_log"]
    sims = [
        e
        for e in window
        if e["type"] == "simulation" and e.get("incident") == incident_id
    ]
    decisions = [e for e in window if e["type"] == "decision_proposed"]
    # Judge the decision on what the chief knew when deciding: later re-simulations
    # (e.g. of-critic on another horizon) must not rewrite the comparison.
    decided_at = decisions[0]["id"] if decisions else float("inf")
    option_sims = [s for s in sims if s.get("action") and s["id"] < decided_at]

    checks: dict[str, float] = {}
    violations: list[str] = []

    checks["reaction"] = 1.0 if logs else 0.0
    if not logs:
        violations.append(
            "Aucune ligne de journal après l'incident : l'agent n'a pas réagi."
        )

    distinct = {s["action"] for s in option_sims}
    checks["two_options"] = 1.0 if len(distinct) >= 2 else 0.0
    if len(distinct) < 2:
        violations.append(
            f"Seulement {len(distinct)} action(s) simulée(s) : il en faut 2 du catalogue."
        )

    checks["decision"] = 1.0 if decisions else 0.0
    if not decisions:
        violations.append("Aucune décision publiée avec POST /decisions.")

    best_cost = {s["action"]: s["cost_added"] for s in option_sims}
    if decisions and best_cost:
        chosen = decisions[-1].get("chosen")
        cheapest = min(best_cost, key=best_cost.get)
        ok = chosen == cheapest or best_cost.get(chosen) == best_cost[cheapest]
        checks["best_option"] = 1.0 if ok else 0.0
        if not ok:
            violations.append(
                f"Décision {chosen} alors que {cheapest} coûtait moins cher en simulation "
                f"({best_cost[cheapest]} contre {best_cost.get(chosen)})."
            )
    else:
        checks["best_option"] = 0.0

    if logs:
        long_lines = [e for e in logs if len(e.get("text", "").split()) > MAX_WORDS]
        checks["short_lines"] = 1 - len(long_lines) / len(logs)
        for e in long_lines[:2]:
            violations.append(
                f"Ligne trop longue ({len(e['text'].split())} mots, max {MAX_WORDS}) "
                f"de {e.get('agent')} : « {e['text'][:80]}… »"
            )
    else:
        checks["short_lines"] = 0.0

    # Numbers an agent may quote: simulated costs and cars, their differences, gains vs baseline.
    grounded: set[int] = set(sourced_numbers or ())
    for s in sims:
        grounded.update(int(s.get(k, 0)) for k in ("cost_added", "cars_ok_gained"))
    costs = sorted({int(s["cost_added"]) for s in sims})
    grounded.update(abs(a - b) for a, b in combinations(costs, 2))
    quoted_texts = [e.get("text", "") for e in logs] + [
        d.get("rationale", "") for d in decisions
    ]
    quoted = [n for t in quoted_texts for n in parse_numbers(t) if n >= 100]
    if quoted:
        ungrounded = [n for n in quoted if n not in grounded]
        checks["grounded_numbers"] = 1 - len(ungrounded) / len(quoted)
        if ungrounded:
            violations.append(
                f"Chiffres absents des réponses du jumeau : {sorted(set(ungrounded))[:5]}. "
                "Ne cite que cost_added, cars_ok_gained ou leurs écarts."
            )
    else:
        checks["grounded_numbers"] = 1.0 if decisions else 0.0

    has_task = any(t.get("incident_id") == incident_id for t in tasks)
    checks["badge_task"] = 1.0 if has_task else 0.0
    if not has_task:
        violations.append("Aucune consigne envoyée à un badge (POST /tasks).")

    score = round(sum(WEIGHTS[k] * v for k, v in checks.items()))
    first_log_t = logs[0]["t"] if logs else None
    return {
        "incident_id": incident_id,
        "score": score,
        "checks": {k: round(v, 2) for k, v in checks.items()},
        "reaction_ticks": (first_log_t - window[0]["t"])
        if first_log_t is not None
        else None,
        "violations": violations,
    }
