#!/usr/bin/env python3
"""Relais MCP stdio -> Streamable HTTP pour le jumeau (bibliothèque standard).

À utiliser seulement si un client MCP ne sait parler que stdio. OpenClaw sait se connecter
directement à http://<hôte>:8080/mcp (transport "streamable-http") : préférez cette voie.

Lit des messages JSON-RPC ligne par ligne sur stdin, les transmet à TWIN_URL/mcp avec la clé
agent (TWIN_AGENT_KEY) et écrit chaque réponse sur stdout. Les journaux vont sur stderr.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request


def forward(message: dict | list) -> dict | list | None:
    url = os.environ.get("TWIN_URL", "http://127.0.0.1:8080").rstrip("/") + "/mcp"
    req = urllib.request.Request(url, data=json.dumps(message).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json",
                                          "Accept": "application/json, text/event-stream"})
    key = os.environ.get("TWIN_AGENT_KEY")
    if key:
        req.add_header("Authorization", f"Bearer {key}")
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            body = r.read()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")
        error = f"HTTP {e.code} : {detail}"
    except urllib.error.URLError as e:
        error = f"Jumeau injoignable ({url}) : {e.reason}"
    if isinstance(message, dict) and "id" in message:
        return {"jsonrpc": "2.0", "id": message["id"], "error": {"code": -32603, "message": error}}
    print(error, file=sys.stderr, flush=True)
    return None


def main() -> int:
    for stream in (sys.stdin, sys.stdout, sys.stderr):  # MCP stdio : UTF-8 obligatoire (Windows : cp1252 par défaut)
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            message = json.loads(line)
        except ValueError:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": None,
                                         "error": {"code": -32700, "message": "JSON invalide."}}) + "\n")
            sys.stdout.flush()
            continue
        response = forward(message)
        if response is not None:
            sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
