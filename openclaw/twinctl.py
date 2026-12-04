#!/usr/bin/env python3
"""Client de l'agent pour l'API du jumeau numérique (bibliothèque standard uniquement).

Il parle à l'API HTTP avec la clé agent (TWIN_AGENT_KEY) et ne touche jamais aux fichiers
d'état. Il ne contient aucune commande humaine (valider, rejeter, injecter, réinitialiser).

  TWIN_URL       adresse de l'API (défaut http://127.0.0.1:8080)
  TWIN_AGENT_KEY clé agent
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request


def call(method: str, path: str, body: dict | None = None, query: dict | None = None) -> tuple[int, dict]:
    base = os.environ.get("TWIN_URL", "http://127.0.0.1:8080").rstrip("/")
    url = f"{base}/api/v1{path}"
    if query:
        url += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v not in (None, False)})
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    key = os.environ.get("TWIN_AGENT_KEY")
    if key:
        req.add_header("Authorization", f"Bearer {key}")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except ValueError:
            return e.code, {"ok": False, "error": f"HTTP {e.code}"}
    except urllib.error.URLError as e:
        return 0, {"ok": False, "error": f"API injoignable ({base}) : {e.reason}"}


def parse_json(value: str):
    if value.startswith("@"):
        with open(value[1:], encoding="utf-8") as f:
            value = f.read()
    return json.loads(value)


def main(argv=None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(prog="twinctl", description="Client agent du jumeau numérique.")
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("status"); c.add_argument("--full", action="store_true")
    c = sub.add_parser("variables"); c.add_argument("--station"); c.add_argument("--machine")
    c.add_argument("--abnormal", action="store_true")
    c = sub.add_parser("history"); c.add_argument("variable"); c.add_argument("--last", type=int, default=60)
    c = sub.add_parser("simulate"); c.add_argument("--option", action="append"); c.add_argument("--options")
    c.add_argument("--horizon", type=int)
    c = sub.add_parser("propose"); c.add_argument("--option"); c.add_argument("--actions"); c.add_argument("--id")
    c.add_argument("--label"); c.add_argument("--rationale")
    c = sub.add_parser("escalate"); c.add_argument("--reason")
    c = sub.add_parser("chat"); c.add_argument("--text", required=True)
    c.add_argument("--from-human", action="store_true", help="Recopie un message de l'astreinte")
    c = sub.add_parser("trace"); c.add_argument("--step", required=True); c.add_argument("--text", required=True)
    c = sub.add_parser("diagnosis"); c.add_argument("--root-cause", required=True)
    c.add_argument("--confidence", type=float, required=True); c.add_argument("--evidence", action="append")
    c = sub.add_parser("clock"); c.add_argument("mode", choices=["pause", "resume"])
    a = p.parse_args(argv)

    try:
        if a.cmd == "status":
            res = call("GET", "/state", query={"view": "full" if a.full else "summary"})
        elif a.cmd == "variables":
            res = call("GET", "/variables", query={"station": a.station, "machine": a.machine,
                                                   "abnormal": "1" if a.abnormal else None})
        elif a.cmd == "history":
            res = call("GET", f"/history/{urllib.parse.quote(a.variable)}", query={"last": a.last})
        elif a.cmd == "simulate":
            body = {}
            if a.options:
                body["options"] = parse_json(a.options)
            if a.option:
                body["option_ids"] = a.option
            if a.horizon is not None:
                body["horizon"] = a.horizon
            res = call("POST", "/simulate", body)
        elif a.cmd == "propose":
            if a.option:
                body = {"option": a.option}
            elif a.actions:
                acts = parse_json(a.actions)
                body = {"actions": acts if isinstance(acts, list) else [acts], "label": a.label, "id": a.id}
            else:
                print(json.dumps({"ok": False, "error": "Indiquez --option ou --actions."}, ensure_ascii=False))
                return 1
            body["rationale"] = a.rationale
            res = call("POST", "/actions", body)
        elif a.cmd == "escalate":
            res = call("POST", "/escalate", {"reason": a.reason} if a.reason else {})
        elif a.cmd == "chat":
            res = call("POST", "/chat", {"text": a.text, "author": "human" if a.from_human else "agent"})
        elif a.cmd == "trace":
            res = call("POST", "/agent/trace", {"step": a.step, "text": a.text})
        elif a.cmd == "diagnosis":
            res = call("POST", "/agent/diagnosis", {"root_cause": a.root_cause, "confidence": a.confidence,
                                                     "evidence": a.evidence or []})
        else:
            res = call("POST", "/clock", {"mode": a.mode})
    except (ValueError, OSError) as e:
        print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
        return 1
    status, payload = res
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0 if payload.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
