# /// script
# requires-python = ">=3.11"
# dependencies = ["httpx>=0.27"]
# ///
"""End-to-end test bench: replay failure scenarios against the twin + the installed agents.

For each scenario: reset twin and ops, inject the incident, wait for the agents' decision,
optionally approve it (as a test operator) and press the badge button, then score the run.

    uv run agents/eval/run_scenarios.py                    # all scenarios, 1 round
    uv run agents/eval/run_scenarios.py --rounds 3 --approve
    uv run agents/eval/run_scenarios.py --only robot_failure --min-score 80

Exit code 1 if any run scores below --min-score: usable before tagging a demo.
Requires: twin on TWIN_URL, agents/ops/server.py on OPS_URL, agents installed in OpenClaw.
"""

from __future__ import annotations

import argparse
import os
import sys
import time

import httpx

TWIN = os.getenv("TWIN_URL", "http://127.0.0.1:8000").rstrip("/")
OPS = os.getenv("OPS_URL", "http://127.0.0.1:8001").rstrip("/")

SCENARIOS = {
    "robot_failure": {"type": "robot_failure"},
    "stock_out": {"type": "stock_out", "part": "pare_brise"},
    "quality_drift": {"type": "quality_drift"},
}


def wait_for(predicate, timeout: float, every: float = 2.0):
    """Poll until predicate() returns a truthy value or the timeout expires."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(every)
    return None


def run_one(client: httpx.Client, name: str, approve: bool, timeout: float) -> dict:
    client.post(f"{TWIN}/reset")
    client.post(f"{OPS}/reset")  # keeps memory and scores: that is the learning
    mem_before = max(
        [0] + [m["id"] for m in client.get(f"{OPS}/memory", params={"limit": 1}).json()]
    )
    scores_before = len(
        client.get(f"{OPS}/eval/history", params={"limit": 1000}).json()
    )
    started = time.monotonic()
    inc = client.post(f"{TWIN}/incidents", json=SCENARIOS[name]).json()
    inc_id = inc["id"]

    def decision():
        return next(
            (
                d
                for d in client.get(f"{TWIN}/state").json()["decisions"]
                if d["incident"] == inc_id
            ),
            None,
        )

    dec = wait_for(decision, timeout)
    decided_s = round(time.monotonic() - started) if dec else None

    if dec and dec["status"] == "pending_approval" and approve:
        client.post(f"{TWIN}/decisions/{dec['id']}/approve", json={"by": "test-bench"})

    def execution_task():
        """The task that executes the fix (not the 'Validation requise' one)."""
        tasks = [
            t for t in client.get(f"{OPS}/tasks").json() if t["incident_id"] == inc_id
        ]
        execution = [
            t for t in tasks if not t["instruction"].lower().startswith("validation")
        ]
        return execution[-1] if execution else None

    executable = dec and (dec["status"] != "pending_approval" or approve)
    t = wait_for(execution_task, 120) if executable else None
    learned = False
    if t:
        client.post(
            f"{OPS}/tasks/{t['id']}/done", json={"by": "test-bench", "note": "test"}
        )

        def new_memory(agent: str, kind: str):
            return any(
                m["id"] > mem_before and m["agent"] == agent and m["kind"] == kind
                for m in client.get(f"{OPS}/memory", params={"limit": 50}).json()
            )

        # Do not reset the twin while the chief and the coach are still working on it.
        wait_for(lambda: new_memory("of-chief", "incident_summary"), timeout)
        learned = bool(
            wait_for(
                lambda: (
                    new_memory("of-coach", "lesson")
                    or len(
                        client.get(f"{OPS}/eval/history", params={"limit": 1000}).json()
                    )
                    > scores_before
                ),
                timeout,
            )
        )

    score = client.get(f"{OPS}/eval", params={"incident_id": inc_id}).json()
    return {
        "scenario": name,
        "decided_s": decided_s,
        "status": dec["status"] if dec else "none",
        "coach_review": learned,
        **score,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--rounds", type=int, default=1)
    parser.add_argument("--only", choices=sorted(SCENARIOS))
    parser.add_argument(
        "--approve",
        action="store_true",
        help="approve high-risk decisions as a test operator",
    )
    parser.add_argument(
        "--timeout", type=float, default=180, help="seconds to wait for a decision"
    )
    parser.add_argument("--min-score", type=int, default=0)
    args = parser.parse_args()

    names = [args.only] if args.only else list(SCENARIOS)
    results = []
    with httpx.Client(timeout=15) as client:
        for r in range(1, args.rounds + 1):
            for name in names:
                res = run_one(client, name, args.approve, args.timeout)
                results.append(res)
                print(
                    f"round {r}  {name:<14} score {res['score']:>3}/100  decision {res['status']:<17} "
                    f"in {res['decided_s'] if res['decided_s'] is not None else '-'}s  "
                    f"coach {'ok' if res['coach_review'] else '-'}"
                )
                for v in res.get("violations", []):
                    print(f"           - {v}")
        client.post(f"{TWIN}/reset")

    worst = min(r["score"] for r in results)
    print(
        f"\n{len(results)} runs, mean {sum(r['score'] for r in results) / len(results):.0f}/100, worst {worst}/100"
    )
    return 1 if worst < args.min_score else 0


if __name__ == "__main__":
    sys.exit(main())
