"""CLI du jumeau numérique : `python -m twin <commande>`. Sortie JSON sur stdout.

Commandes de l'agent : status, variables, history, tick, simulate, propose, escalate,
chat, trace, diagnosis, clock.
Commandes humaines (jeton TWIN_HUMAN_TOKEN requis) : approve, reject, inject, reset,
sensor, init-token. Exécuteur temps réel : run. Interface de test : web.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from . import auth
from . import export as export_mod
from .engine import Engine
from .errors import TwinError
from .runner import Waker, run_loop
from .store import Store


# ---------------------------------------------------------------- utilitaires
def parse_json_arg(value: str):
    """Accepte du JSON en ligne ou @chemin/vers/fichier.json."""
    if value.startswith("@"):
        value = Path(value[1:]).read_text(encoding="utf-8")
    try:
        return json.loads(value)
    except json.JSONDecodeError as e:
        raise TwinError(f"JSON invalide : {e}") from None


def parse_bool(value: str) -> bool:
    if value.lower() in ("true", "1", "yes", "oui"):
        return True
    if value.lower() in ("false", "0", "no", "non"):
        return False
    raise TwinError("Valeur attendue : true ou false.")


def human_token() -> str | None:
    return auth.token_from_env()


def brief(eng: Engine) -> dict:
    k = export_mod.build_summary(eng)
    return {"clock": k["clock"], "kpis": k["kpis"], "open_alarms": k["alarms"], "pending_action": k["pending_action"]}


# ---------------------------------------------------------------- commandes agent
def cmd_status(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        if not store.state_path.exists():
            store.save(eng)
    return {"state": export_mod.build(eng) if args.full else export_mod.build_summary(eng)}


def cmd_variables(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
    out = export_mod.build(eng, history=False)["variables"]
    if args.station:
        out = [v for v in out if v["station"] == args.station]
    if args.machine:
        out = [v for v in out if v["machine"] == args.machine]
    if args.abnormal:
        out = [v for v in out if v["status"] != "normal"]
    return {"minute": eng.minute, "variables": out}


def cmd_history(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
    if args.variable not in eng.cfg["variable_defs"]:
        raise TwinError(f"Variable inconnue : {args.variable}.")
    hist = eng.state["history"].get(args.variable, [])
    return {"variable": args.variable, "unit": eng.cfg["variable_defs"][args.variable].get("unit"),
            "history": hist[-args.last:]}


def cmd_tick(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        events = eng.tick(args.minutes)
        store.save(eng)
    return {"minute": eng.minute, "events": events, **brief(eng)}


def cmd_simulate(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
    options = None
    if args.options:
        options = parse_json_arg(args.options)
        if not isinstance(options, list):
            raise TwinError("--options attend une liste d'options [{id, label, actions}].")
    if args.option:
        options = (options or []) + [{"id": oid} for oid in args.option]
    return {"simulation": eng.simulate(options, args.horizon), "note": "Simulation sur copie : état réel inchangé."}


def cmd_propose(store: Store, args) -> dict:
    if args.option:
        option = {"id": args.option}
    elif args.actions:
        actions = parse_json_arg(args.actions)
        if isinstance(actions, dict):
            actions = [actions]
        option = {"id": args.id or "custom", "label": args.label or "Option personnalisée", "actions": actions}
    else:
        raise TwinError("Indiquez --option <A|B|C> ou --actions '<JSON>'.")
    with store.locked():
        snapshot = store.load()
    try:
        comparison = snapshot.simulate()["options"]
    except TwinError:
        comparison = None
    with store.locked():
        eng = store.load()
        rec = eng.propose(option, args.rationale)
        if comparison is not None:
            eng.state["agent"]["options"] = [
                {k: o[k] for k in ("id", "label", "actions", "delta_veh", "vehicles_lost", "extra_cost_eur",
                                   "total_cost_eur", "net_eur", "risk", "risk_label", "breakdowns")}
                for o in comparison]
        store.save(eng)
    msg = ("En attente de validation humaine : l'astreinte doit lancer "
           f"`python -m twin approve {rec['id']}` ou `reject {rec['id']}`.") if rec["status"] == "pending" \
        else "Action appliquée (aucune validation requise)."
    return {"action": export_mod._action_view(rec), "message": msg}


def cmd_escalate(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        rec = eng.apply({"type": "escalate", "reason": args.reason} if args.reason else {"type": "escalate"})
        store.save(eng)
    roles = eng.cfg["line"]["escalation"]["roles"]
    return {"action": export_mod._action_view(rec), "escalation_role": roles[eng.state["escalation_level"]]}


def cmd_chat(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        msg = eng.add_chat(args.author, args.text)
        store.save(eng)
    return {"message": msg}


def cmd_trace(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        item = eng.add_trace(args.step, args.text)
        store.save(eng)
    return {"trace": item}


def cmd_diagnosis(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        diag = eng.set_diagnosis(args.root_cause, args.confidence, args.evidence or [])
        store.save(eng)
    return {"diagnosis": diag}


def cmd_clock(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        if args.speed is not None:
            eng.set_speed(args.speed)
        if args.mode:
            eng.set_paused(args.mode == "pause", by="human")
        store.save(eng)
    return {"paused": eng.state["paused"], "minute": eng.minute}


# ---------------------------------------------------------------- commandes humaines
def cmd_approve(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        rec = eng.approve(args.action_id, human_token())
        store.save(eng)
    return {"action": export_mod._action_view(rec), **brief(eng)}


def cmd_reject(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        rec = eng.reject(args.action_id, human_token(), args.reason)
        store.save(eng)
    return {"action": export_mod._action_view(rec)}


def cmd_inject(store: Store, args) -> dict:
    params = parse_json_arg(args.params) if args.params else {}
    if args.x is not None:
        params["x"] = args.x
    with store.locked():
        eng = store.load()
        eng.require_human(human_token())
        sc = eng.inject(args.scenario, params)
        store.save(eng)
    return {"scenario": sc, **brief(eng)}


def cmd_reset(store: Store, args) -> dict:
    with store.locked():
        eng = Engine()
        eng.require_human(human_token())
        store.save(eng)
    return {"minute": eng.minute, "message": "Usine réinitialisée."}


def cmd_sensor(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        eng.force_sensor(args.variable, parse_bool(args.value), human_token())
        store.save(eng)
    return {"variable": args.variable, "value": eng.state["variables"].get(args.variable), **brief(eng)}


def cmd_init_token(store: Store, args) -> dict:
    auth.init_token(human_token(), os.environ.get("TWIN_HUMAN_TOKEN_OLD"))
    return {"message": f"Empreinte du jeton humain enregistrée dans {auth.token_file()}."}


def cmd_init_agent_key(store: Store, args) -> dict:
    auth.init_agent_key(os.environ.get(auth.AGENT_ENV), human_token())
    return {"message": f"Empreinte de la clé agent enregistrée dans {auth.secret_file('agent')}."}


def cmd_demo(store: Store, args) -> dict:
    with store.locked():
        eng = Engine(auto_pause=True)
        eng.require_human(human_token())
        if args.speed is not None:
            eng.set_speed(args.speed)
        sc = eng.inject(args.scenario, {"x": args.x} if args.x is not None else {}) if args.scenario else None
        eng.log("demo", f"Démo lancée : {args.scenario or 'sans panne'}, vitesse x{eng.state['speed']:g}.")
        store.save(eng)
    return {"minute": eng.minute, "speed": eng.state["speed"], "scenario": sc}


def cmd_samples(store: Store, args) -> dict:
    from .samples import generate
    return {"written": generate(args.out), "folder": args.out}


def cmd_archive_build(store: Store, args) -> dict:
    """Génère l'historique simulé d'un an (base SQLite lue par l'API et les agents)."""
    from . import archive as archive_mod
    from .config import load_config

    path = Path(args.out) if args.out else archive_mod.default_path(store.home)

    def progress(done, total):
        print(f"{done}/{total} shifts", file=sys.stderr, flush=True)
    meta = archive_mod.build(path, load_config(), seed=args.seed, workers=args.workers, progress=progress)
    return {"archive": str(path), **meta}


def cmd_export_example(store: Store, args) -> dict:
    data = export_mod.example()
    Path(args.out).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    return {"written": args.out}


def cmd_export(store: Store, args) -> dict:
    with store.locked():
        eng = store.load()
        store.save(eng, force_export=True)
    return {"export": str(store.export_path) if store.export_path else None}


# ---------------------------------------------------------------- exécuteur et serveur
def cmd_run(store: Store, args) -> dict:
    waker = Waker(args.wake_cmd, args.wake_url)
    return run_loop(store, args.speed, args.until, waker, args.max_steps,
                    emit=lambda e: print(json.dumps(e, ensure_ascii=False), flush=True))


def cmd_web(store: Store, args) -> dict:
    from .web import serve

    serve(store, args.host, args.port, live=args.live, speed=args.speed, until=args.until,
          waker=Waker(args.wake_cmd, args.wake_url), modbus_port=args.modbus_port or None)
    return {"message": "Serveur arrêté."}


def cmd_modbus(store: Store, args) -> dict:
    from .modbus import make_server

    server = make_server(store, args.host, args.port)
    print(json.dumps({"ok": True, "message": f"Modbus TCP (lecture seule) sur {args.host}:{args.port}"},
                     ensure_ascii=False), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return {"message": "Serveur Modbus arrêté."}


def cmd_modbus_map(store: Store, args) -> dict:
    from .config import load_config
    from .modbus import build_map

    return {"units": build_map(load_config())}


# ---------------------------------------------------------------- analyse des arguments
def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m twin", description="Jumeau numérique d'usine automobile.")
    sub = p.add_subparsers(dest="command", required=True)

    c = sub.add_parser("status", help="État résumé (ou complet avec --full).")
    c.add_argument("--full", action="store_true")
    c.set_defaults(func=cmd_status)

    c = sub.add_parser("variables", help="Variables (filtrables par poste, machine, anomalie).")
    c.add_argument("--station")
    c.add_argument("--machine")
    c.add_argument("--abnormal", action="store_true")
    c.set_defaults(func=cmd_variables)

    c = sub.add_parser("history", help="Historique d'une variable (60 dernières valeurs).")
    c.add_argument("variable")
    c.add_argument("--last", type=int, default=60)
    c.set_defaults(func=cmd_history)

    c = sub.add_parser("tick", help="Avance de N minutes simulées.")
    c.add_argument("minutes", type=int, nargs="?", default=1)
    c.set_defaults(func=cmd_tick)

    c = sub.add_parser("simulate", help="Compare des options sur une copie (options standard par défaut).")
    c.add_argument("--options", help="Liste JSON d'options [{id, label, actions}] ou @fichier.json")
    c.add_argument("--option", action="append", help="Id d'option standard (répétable)")
    c.add_argument("--horizon", type=int, help="Minute de fin (défaut : fin du poste)")
    c.set_defaults(func=cmd_simulate)

    c = sub.add_parser("propose", help="Propose une option ; validation humaine si nécessaire.")
    c.add_argument("--option", help="Id d'option standard (A, B, C)")
    c.add_argument("--actions", help="Action ou liste d'actions JSON, ou @fichier.json")
    c.add_argument("--id")
    c.add_argument("--label")
    c.add_argument("--rationale", help="Justification de l'agent")
    c.set_defaults(func=cmd_propose)

    c = sub.add_parser("escalate", help="Escalade au rôle suivant (sans exécuter d'action).")
    c.add_argument("--reason")
    c.set_defaults(func=cmd_escalate)

    c = sub.add_parser("chat", help="Ajoute un message au fil de dialogue.")
    c.add_argument("--author", choices=["agent", "human"], default="agent")
    c.add_argument("--text", required=True)
    c.set_defaults(func=cmd_chat)

    c = sub.add_parser("trace", help="Ajoute une étape au raisonnement de l'agent.")
    c.add_argument("--step", required=True)
    c.add_argument("--text", required=True)
    c.set_defaults(func=cmd_trace)

    c = sub.add_parser("diagnosis", help="Enregistre le diagnostic de l'agent.")
    c.add_argument("--root-cause", required=True)
    c.add_argument("--confidence", type=float, required=True)
    c.add_argument("--evidence", action="append")
    c.set_defaults(func=cmd_diagnosis)

    c = sub.add_parser("clock", help="Met l'horloge en pause ou la relance ; --speed règle la vitesse.")
    c.add_argument("mode", choices=["pause", "resume"], nargs="?")
    c.add_argument("--speed", type=float, help="Minutes simulées par minute réelle (1 à 600)")
    c.set_defaults(func=cmd_clock)

    c = sub.add_parser("approve", help="[humain] Valide une action en attente.")
    c.add_argument("action_id")
    c.set_defaults(func=cmd_approve)

    c = sub.add_parser("reject", help="[humain] Refuse une action en attente.")
    c.add_argument("action_id")
    c.add_argument("--reason")
    c.set_defaults(func=cmd_reject)

    c = sub.add_parser("inject", help="[humain] Injecte un scénario : wear | overload --x N.")
    c.add_argument("scenario")
    c.add_argument("--x", type=float)
    c.add_argument("--params", help="Paramètres JSON")
    c.set_defaults(func=cmd_inject)

    c = sub.add_parser("reset", help="[humain] Réinitialise l'usine.")
    c.set_defaults(func=cmd_reset)

    c = sub.add_parser("demo", help="[humain] Répétition : usine neuve, vitesse, panne injectée (wear | overload).")
    c.add_argument("scenario", nargs="?", choices=["wear", "overload"])
    c.add_argument("--x", type=float)
    c.add_argument("--speed", type=float)
    c.set_defaults(func=cmd_demo)

    c = sub.add_parser("sensor", help="[humain] Force un signal terrain TOR (ex. weld.estop_ok false).")
    c.add_argument("variable")
    c.add_argument("value")
    c.set_defaults(func=cmd_sensor)

    c = sub.add_parser("init-token", help="[humain] Enregistre l'empreinte de TWIN_HUMAN_TOKEN.")
    c.set_defaults(func=cmd_init_token)

    c = sub.add_parser("init-agent-key", help="[humain] Enregistre l'empreinte de TWIN_AGENT_KEY (jeton humain requis).")
    c.set_defaults(func=cmd_init_agent_key)

    c = sub.add_parser("export", help="Réécrit shared/factory_state.json.")
    c.set_defaults(func=cmd_export)

    c = sub.add_parser("samples", help="Écrit des échanges réels agent <-> jumeau dans shared/samples/.")
    c.add_argument("--out", default=str(Path(__file__).resolve().parents[2] / "shared" / "samples"))
    c.set_defaults(func=cmd_samples)

    c = sub.add_parser("archive-build", help="Génère l'historique simulé d'un an de production (archive.db).")
    c.add_argument("--seed", type=int, default=42)
    c.add_argument("--workers", type=int, default=None, help="Processus en parallèle (défaut : cœurs - 1)")
    c.add_argument("--out", default=None, help="Chemin de la base (défaut : <TWIN_HOME>/archive.db)")
    c.set_defaults(func=cmd_archive_build)

    c = sub.add_parser("export-example", help="Écrit l'état de référence du contrat (déterministe).")
    c.add_argument("--out", default=str(Path(__file__).resolve().parents[2] / "shared" / "factory_state.example.json"))
    c.set_defaults(func=cmd_export_example)

    c = sub.add_parser("run", help="Exécuteur temps réel : 1 minute simulée toutes les 60/speed secondes.")
    c.add_argument("--speed", type=float, help="Vitesse initiale (défaut : celle de l'état, 60)")
    c.add_argument("--until", type=int, default=480)
    c.add_argument("--max-steps", type=int)
    c.add_argument("--wake-cmd", help="Commande de réveil de l'agent ({message} remplacé). Défaut : TWIN_WAKE_CMD")
    c.add_argument("--wake-url", help="Webhook OpenClaw /hooks/wake (jeton : TWIN_WAKE_TOKEN). Défaut : TWIN_WAKE_URL")
    c.set_defaults(func=cmd_run)

    c = sub.add_parser("web", help="Interface web minimale de test (+ exécuteur temps réel avec --live).")
    c.add_argument("--host", default=os.environ.get("TWIN_WEB_HOST", "127.0.0.1"))
    c.add_argument("--port", type=int, default=int(os.environ.get("TWIN_WEB_PORT", "8000")))
    c.add_argument("--live", action="store_true", help="Fait avancer l'horloge en continu")
    c.add_argument("--speed", type=float,
                   default=float(os.environ["TWIN_SPEED"]) if os.environ.get("TWIN_SPEED") else None)
    c.add_argument("--until", type=int, default=480)
    c.add_argument("--wake-cmd")
    c.add_argument("--wake-url")
    c.add_argument("--modbus-port", type=int, default=int(os.environ.get("TWIN_MODBUS_PORT", "0")),
                   help="Démarre aussi le serveur Modbus TCP sur ce port (0 = désactivé)")
    c.set_defaults(func=cmd_web)

    c = sub.add_parser("modbus", help="Serveur Modbus TCP en lecture seule (automates simulés).")
    c.add_argument("--host", default="127.0.0.1")
    c.add_argument("--port", type=int, default=5020)
    c.set_defaults(func=cmd_modbus)

    c = sub.add_parser("modbus-map", help="Table d'adresses Modbus (unités, registres, variables).")
    c.set_defaults(func=cmd_modbus_map)
    return p


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    args = build_parser().parse_args(argv)
    try:
        result = args.func(Store(), args)
    except TwinError as e:
        print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False, indent=2))
        return 1
    except (OSError, ValueError) as e:
        print(json.dumps({"ok": False, "error": f"{type(e).__name__} : {e}"}, ensure_ascii=False, indent=2))
        return 1
    indent = None if args.command == "run" else 2  # run : JSON Lines (un objet par ligne)
    print(json.dumps({"ok": True, **result}, ensure_ascii=False, indent=indent))
    return 0


if __name__ == "__main__":
    sys.exit(main())
