"""Pannes injectées sur un poste ou une machine, et propagation le long de la ligne.

Logique métier (ligne en série, tampons entre postes) :
- un poste à l'arrêt ne produit plus ;
- les postes EN AMONT continuent tant que les tampons jusqu'au poste arrêté ont de la place,
  puis se BLOQUENT (tampon aval plein) ;
- les postes EN AVAL écoulent le stock des tampons, puis tombent en FAMINE (plus rien à
  transformer) : la sortie usine s'arrête quand le dernier tampon est vide.
Une machine redondante (ex. 1 robot sur 4) ne coupe pas le poste : elle réduit sa cadence,
ce qui vide lentement l'aval et remplit lentement l'amont.

Le moteur calcule tout : causes (blocked_by / starved_by) et échéances (impacts).
"""

from __future__ import annotations

from . import line as line_mod
from . import replay as replay_mod
from .errors import TwinError

OPEN_ENDED_MIN = 10_000  # panne « jusqu'à réparation »


def process_machines(cfg: dict, sid: str) -> list[dict]:
    spec = cfg["variables"]["stations"].get(sid, {}).get("machines", [])
    return [m for m in spec if m["id"] != "plc"]


def _station(engine, sid: str) -> dict:
    if sid not in engine.state["stations"]:
        raise TwinError(f"Poste inconnu : {sid}.")
    return engine.state["stations"][sid]


# ---------------------------------------------------------------- injection / réparation
def inject(engine, station: str, machine: str | None = None, duration_min: float | None = None,
           mode: str | None = None, effect: str | None = None) -> dict:
    """`effect="stop"` force un arrêt franc, même sur une machine dont la panne type rejoue des mesures."""
    s = engine.state
    st = _station(engine, station)
    mdef = None
    if machine:
        mdef = next((m for m in process_machines(engine.cfg, station) if m["id"] == machine), None)
        if mdef is None:
            names = ", ".join(m["id"] for m in process_machines(engine.cfg, station))
            raise TwinError(f"Unknown machine for {st['name']}: {machine} (possible: {names}).")
    if duration_min is not None:
        if isinstance(duration_min, bool) or not isinstance(duration_min, (int, float)) or not 1 <= duration_min <= 480:
            raise TwinError("Fault duration: between 1 and 480 minutes, or empty for 'until repaired'.")
    if any(f["status"] == "active" and f["station"] == station for f in s["faults"]):
        raise TwinError(f"{st['name']} already has an active fault: repair it first.")

    spec = (mdef or {}).get("fault", {}) if mdef else {}
    kind = effect or spec.get("effect", "stop")
    if kind not in ("stop", "degraded", "data"):
        raise TwinError(f"Unknown fault effect: {kind} (possible: stop, degraded, data).")
    if kind == "data" and not spec.get("dataset"):
        raise TwinError("No real data for this machine.")
    effect = spec if kind == spec.get("effect", "stop") else {}
    s["seq"]["fault"] = s["seq"].get("fault", 0) + 1
    rec = {
        "id": f"pan-{s['seq']['fault']:03d}", "station": station, "station_name": st["name"],
        "machine": machine, "machine_label": mdef["label"] if mdef else "Whole station",
        "effect": kind, "capacity_pct": None, "detail": effect.get("label"),
        "started_at_min": engine.minute,
        "until_min": engine.minute + int(duration_min) if duration_min else None,
        "status": "active", "repaired_at_min": None,
    }
    where = f"{rec['machine_label']} ({st['name']})" if mdef else st["name"]
    if kind == "data":
        # Dégradation réelle rejouée : le poste continue (et ralentit si la mesure le dit), puis casse
        # en fin de séquence si la séquence le prévoit.
        ds_id = effect["dataset"]
        if not replay_mod.available(engine.cfg, ds_id):
            raise TwinError("Real data unavailable for this machine (extract not installed).")
        mode = mode or effect.get("default_mode")
        replay_mod.start(engine, ds_id, mode, rec["id"])
        ds = replay_mod.datasets(engine.cfg)[ds_id]
        seq = ds["sequences"][mode]
        rec.update(mode=mode, mode_label=seq["label"], dataset=ds_id, dataset_short=ds["short"],
                   cycles=len(replay_mod.sequence(engine.cfg, ds_id, mode)))
        then = []
        if ds.get("capacity"):
            then.append("the station slows down with the real flow")
        then.append("then breaks down at the end of the sequence" if replay_mod.breaks_down(engine.cfg, ds_id, mode)
                    else "the drift stays until repaired")
        text = (f"Fault injected: {where}: '{seq['label']}', real measurements replayed ({ds['short']}, "
                f"{rec['cycles']} cycles). The station keeps running; {', '.join(then)}.")
    elif kind == "degraded":
        pct = float(effect.get("capacity_pct", 50))
        rec["capacity_pct"] = pct
        engine.set_capacity_limit(station, st["capacity_vph"] * pct / 100.0, duration_min)
        text = (f"Fault injected: {where}{': ' + rec['detail'] if rec['detail'] else ''}. The station keeps running, "
                f"rate limited to {pct:g} % ({st['capacity_vph'] * pct / 100:g} veh/h).")
    else:
        # La panne remplace tout arrêt en cours : le poste est en casse jusqu'à l'échéance ou la réparation.
        st["down_reason"] = "breakdown"
        st["down_until"] = engine.minute + int(duration_min or OPEN_ENDED_MIN)
        st["restore_on_end"] = True
        until = f"for {duration_min:g} min" if duration_min else "until repaired"
        text = f"Fault injected: {where}. Station stopped {until}."
    st["fault_id"] = rec["id"]
    s["faults"].append(rec)
    engine.log("fault_injected", text, notify=True, fault_id=rec["id"], station=station, machine=machine)
    engine.refresh()
    return rec


def repair(engine, fault_id: str) -> dict:
    s = engine.state
    rec = next((f for f in s["faults"] if f["id"] == fault_id), None)
    if rec is None:
        raise TwinError(f"Unknown fault: {fault_id}.")
    if rec["status"] != "active":
        raise TwinError(f"Fault {fault_id} is no longer active ({rec['status']}).")
    st = s["stations"][rec["station"]]
    if rec["effect"] == "data":
        replay_mod.stop(engine, rec["dataset"])
        if st["down_until"] is not None and st["down_reason"] == "breakdown":
            st["down_until"] = engine.minute
            engine._end_timers()
        if rec["status"] == "active":
            _close(engine, rec, "Repaired")
    elif rec["effect"] == "degraded":
        engine.set_capacity_limit(rec["station"], None)
        _close(engine, rec, "Repaired")
    elif st["down_until"] is not None:
        st["down_until"] = engine.minute  # fin de l'arrêt maintenant : redémarrage et remise en état
        engine._end_timers()
    engine.refresh()
    return rec


def _close(engine, rec: dict, how: str) -> None:
    rec["status"] = "repaired"
    rec["repaired_at_min"] = engine.minute
    engine.state["stations"][rec["station"]].pop("fault_id", None)
    engine.log("fault_repaired", f"{how}: {rec['machine_label']} ({rec['station_name']}), fault {rec['id']} "
               f"({engine.minute - rec['started_at_min']} min of downtime).", notify=True, fault_id=rec["id"],
               station=rec["station"])


def on_restore(engine, sid: str) -> None:
    """Le poste redémarre (réparation, fin de panne) : la panne active correspondante est close."""
    for rec in engine.state["faults"]:
        if rec["status"] == "active" and rec["station"] == sid and rec["effect"] in ("stop", "data"):
            if rec["effect"] == "data":
                replay_mod.stop(engine, rec["dataset"])
            _close(engine, rec, "Station repaired")


def update(engine) -> None:
    """Pannes de type « cadence réduite » arrivées à échéance."""
    for rec in engine.state["faults"]:
        if rec["status"] == "active" and rec["effect"] == "degraded":
            if engine.state["stations"][rec["station"]].get("capacity_limit_vph") is None:
                _close(engine, rec, "Fault ended")


# ---------------------------------------------------------------- propagation
def attribute(engine) -> None:
    """Nomme la cause des blocages et des famines : le poste arrêté (ou ralenti) responsable."""
    cfg, s = engine.cfg, engine.state
    order = line_mod.station_order(cfg)
    stations = s["stations"]
    rate = line_mod.target_rate_vph(cfg, s)

    def root(i: int, step: int) -> str | None:
        j = i + step
        while 0 <= j < len(order):
            sj = stations[order[j]]
            if line_mod.station_down(s, sj) or line_mod.station_cap_vph(cfg, s, sj) < rate - 1e-9:
                return order[j]
            if sj["flow_state"] not in ("blocked", "starved"):
                return None
            j += step
        return None

    for i, sid in enumerate(order):
        st = stations[sid]
        st["blocked_by"] = root(i, +1) if st["flow_state"] == "blocked" else None
        st["starved_by"] = root(i, -1) if st["flow_state"] == "starved" else None


def impacts(engine) -> list[dict]:
    """Chaîne d'impact de chaque poste arrêté ou ralenti : qui se bloque / tombe en famine, et quand."""
    cfg, s = engine.cfg, engine.state
    order = line_mod.station_order(cfg)
    stations = s["stations"]
    buf_after = {b["from"]: b for b in s["buffers"].values()}
    rate = line_mod.target_rate_vph(cfg, s)
    out: list[dict] = []
    for k, cause in enumerate(order):
        sk = stations[cause]
        down = line_mod.station_down(s, sk)
        cap = 0.0 if down else line_mod.station_cap_vph(cfg, s, sk)
        if cap >= rate - 1e-9:
            continue
        deficit = (rate - cap) / 60.0  # véh/min qui s'accumulent en amont et manquent en aval
        cause_name = sk["name"]
        # Amont : les tampons jusqu'au poste fautif se remplissent, puis les postes se bloquent.
        free = 0.0
        for i in range(k - 1, -1, -1):
            b = buf_after[order[i]]
            free += b["max"] - b["level"]
            si = stations[order[i]]
            eta = free / deficit
            out.append(_impact(engine, order[i], si["name"], "blocked" if down else "limited", cause, cause_name,
                               eta, b["level"], b["max"], si["flow_state"] == "blocked"))
        # Aval : les postes écoulent le stock des tampons, puis tombent en famine.
        stock = 0.0
        for j in range(k + 1, len(order)):
            b = buf_after[order[j - 1]]
            stock += b["level"]
            sj = stations[order[j]]
            eta = stock / deficit
            out.append(_impact(engine, order[j], sj["name"], "starved" if down else "limited", cause, cause_name,
                               eta, b["level"], b["max"], sj["flow_state"] == "starved"))
    return out


def _impact(engine, sid, name, effect, cause, cause_name, eta, level, cap, already) -> dict:
    eta = 0.0 if already else eta
    at = engine.minute + round(eta)
    if effect == "blocked":
        verb = "blocked" if already else f"blocked in ~{eta:.0f} min (around minute {at})"
        why = f"output buffer {level:.0f}/{cap:.0f} veh"
    elif effect == "starved":
        verb = "starved" if already else f"starved in ~{eta:.0f} min (around minute {at})"
        why = f"upstream stock {level:.0f} veh"
    else:
        verb = "limited to the slowed station's rate" + ("" if already else f" in ~{eta:.0f} min (minute {at})")
        why = f"buffer {level:.0f}/{cap:.0f} veh"
    return {"station": sid, "effect": effect, "cause_station": cause, "eta_min": round(eta, 1), "at_min": at,
            "already": already, "buffer_veh": round(level, 1), "buffer_max": cap,
            "text": f"{name} {verb} because of {cause_name} ({why})."}
