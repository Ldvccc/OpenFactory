"""Exécuteur temps réel : fait avancer l'horloge et réveille l'agent sur les événements notables."""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

from .store import Store

UNSAFE_CMD_CHARS = re.compile(r'[&|<>^%"`]')


def wake_message(minute: int, events: list[dict]) -> str:
    lines = " ".join(e["text"] for e in events)
    if all(e["type"] == "digest" for e in events):
        return (f"[Jumeau numérique] {lines} Point de veille, l'usine continue de tourner : consulte get_forecast "
                "(et get_state si besoin) et anticipe avec le skill factory-twin ; ne réponds rien si tout est normal.")
    return (f"[Jumeau numérique] Minute {minute} : {lines} "
            "L'horloge de l'usine est en pause. Appelle l'outil get_state (et get_forecast) du serveur MCP twin "
            "et suis la procédure du skill factory-twin.")


def wake_command(command: str, message: str) -> None:
    """Réveille l'agent par une commande locale. Le jeton humain n'est jamais transmis."""
    args = shlex.split(command)
    exe = shutil.which(args[0]) or args[0]
    if os.name == "nt" and exe.lower().endswith((".cmd", ".bat")):
        message = UNSAFE_CMD_CHARS.sub(" ", message.replace("%", " pct"))
    if any("{message}" in a for a in args):
        args = [a.replace("{message}", message) for a in args]
    else:
        args.append(message)
    env = {k: v for k, v in os.environ.items() if not k.startswith("TWIN_HUMAN_TOKEN")}
    subprocess.Popen([exe] + args[1:], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def wake_webhook(url: str, token: str | None, message: str) -> None:
    """Réveille l'agent via le webhook OpenClaw POST /hooks/wake (en arrière-plan)."""
    def send():
        payload = {"text": message, "mode": "now"}
        if os.environ.get("TWIN_WAKE_AGENT"):  # agent OpenClaw à réveiller (sinon l'agent principal)
            payload["agentId"] = os.environ["TWIN_WAKE_AGENT"]
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json"})
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            urllib.request.urlopen(req, timeout=10).close()
        except Exception as e:  # le réveil ne doit jamais arrêter la simulation
            print(json.dumps({"type": "wake_error", "error": str(e)}, ensure_ascii=False), file=sys.stderr, flush=True)

    threading.Thread(target=send, daemon=True).start()


class Waker:
    def __init__(self, command: str | None = None, url: str | None = None, token: str | None = None):
        self.command = command or os.environ.get("TWIN_WAKE_CMD")
        self.url = url or os.environ.get("TWIN_WAKE_URL")
        self.token = token or os.environ.get("TWIN_WAKE_TOKEN")

    @property
    def enabled(self) -> bool:
        return bool(self.command or self.url)

    def __call__(self, minute: int, events: list[dict]) -> bool:
        notify = [e for e in events if e.get("notify")]
        if not notify or not self.enabled:
            return False
        self.send(wake_message(minute, notify))
        return True

    def send(self, message: str) -> None:
        """Réveille l'agent avec un message libre (ex. demande de planification)."""
        if self.command:
            wake_command(self.command, message)
        if self.url:
            wake_webhook(self.url, self.token, message)


def auto_pause_enabled(waker: "Waker | None") -> bool:
    """Pause automatique : utile seulement si un agent est réveillé pour analyser.

    TWIN_AUTO_PAUSE = auto (défaut : active si un réveil d'agent est configuré) | on | off.
    """
    mode = os.environ.get("TWIN_AUTO_PAUSE", "auto").strip().lower()
    if mode in ("on", "1", "true", "oui"):
        return True
    if mode in ("off", "0", "false", "non"):
        return False
    return bool(waker and waker.enabled)


def run_loop(store: Store, speed: float | None, until: int, waker: Waker | None = None,
             max_steps: int | None = None, stop: threading.Event | None = None, emit=None,
             auto_pause: bool | None = None) -> dict:
    """Une minute simulée toutes les 60/vitesse secondes, sauf horloge en pause.

    La vitesse vit dans l'état (réglable à chaud par l'humain) ; `speed` l'initialise.
    Pause automatique quand l'agent est réveillé, reprise à la décision ou après le délai
    configuré. Sans `stop` (mode CLI), la boucle s'arrête à `until`. Avec `stop` (mode
    serveur), elle attend : un reset relance la production.
    """
    if auto_pause is None:
        auto_pause = auto_pause_enabled(waker)
    with store.locked():
        eng = store.load(auto_pause=auto_pause)
        if speed is not None:
            eng.set_speed(speed)
        pause = eng.state.get("pause") or {}
        if not auto_pause and eng.state["paused"] and pause.get("reason") == "auto":
            # Pause automatique héritée d'une session où un agent était branché : on relance.
            eng.state["paused"], eng.state["pause"] = False, None
            eng.log("clock", "Horloge relancée : pas d'agent à réveiller, pause automatique désactivée.")
        store.save(eng)
    steps = wakes = 0
    minute = None
    last_tick = 0.0
    while not (stop and stop.is_set()):
        with store.locked():
            eng = store.load(auto_pause=auto_pause)
            first = eng.state["seq"]["event"]
            changed = eng.resume_if_expired()
            minute = eng.minute
            if minute >= until and stop is None:
                break
            interval = 60.0 / max(1.0, float(eng.state.get("speed") or 60))
            # Mode serveur : on se réveille au plus toutes les secondes (pause et vitesse prises en compte
            # vite), mais on n'avance d'une minute que lorsque l'intervalle de la vitesse est écoulé.
            due = stop is None or time.monotonic() - last_tick >= interval - 1e-3
            if minute < until and not eng.state["paused"] and due:
                eng.tick(1)
                last_tick = time.monotonic()
                minute = eng.minute
                changed = True
            if changed or store.export_stale or not store.state_path.exists():
                store.save(eng)
            events = [e for e in eng.state["events"] if e["seq"] > first]
        if emit:
            for e in events:
                emit(e)
        if waker and waker(minute, events):
            wakes += 1
        steps += 1
        if max_steps and steps >= max_steps:
            break
        if stop:
            stop.wait(min(max(interval - (time.monotonic() - last_tick), 0.02), 1.0))
        else:
            time.sleep(interval)
    return {"stopped_at_min": minute, "steps": steps, "agent_wakeups": wakes}
