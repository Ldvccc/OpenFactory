"""Rejeu de mesures réelles (jeux de données publics) sur les capteurs d'une machine.

Un jeu de données compact (CSV, une ligne par cycle réel, cf. datasets.json) alimente les
variables d'une machine. En fonctionnement normal, on rejoue en boucle les cycles sains ; une
panne « données » rejoue une vraie séquence de dégradation enregistrée. La logique métier suit
les mesures : le débit hydraulique réel qui chute ralentit la machine (cadence du poste réduite),
et en fin de séquence le composant lâche (arrêt du poste, puis propagation sur la ligne).

Certaines variables de la machine suivent déjà un modèle du jumeau (ex. le débit du circuit de
refroidissement, piloté aussi par le scénario d'usure). Celles-ci (`fault_variables`) ne sont
pilotées par la mesure réelle que pendant une dégradation, en relatif : la variation réelle par
rapport au début de la séquence est appliquée à la valeur du jumeau (rapport ou écart), sans saut.

Déterministe : la position dans la séquence avance d'un cycle par minute de production.
"""

from __future__ import annotations

import csv
from functools import lru_cache
from pathlib import Path

from . import line as line_mod

DATA_DIR = Path(__file__).parent / "data"


@lru_cache(maxsize=8)
def _rows(filename: str) -> tuple[dict, ...]:
    path = DATA_DIR / filename
    if not path.exists():
        return ()
    with open(path, encoding="utf-8") as f:
        out = []
        for r in csv.DictReader(f):
            out.append({k: float(v) for k, v in r.items()})
        return tuple(out)


def datasets(cfg: dict) -> dict:
    return {k: v for k, v in cfg.get("datasets", {}).items() if not k.startswith("_")}


def sequence(cfg: dict, ds_id: str, seq_id: str) -> list[dict]:
    ds = datasets(cfg)[ds_id]
    spec = ds["sequences"][seq_id]
    rows = [r for r in _rows(ds["file"]) if all(r.get(k) == v for k, v in spec.get("where", {}).items())]
    if spec.get("order_by"):
        key = spec["order_by"]
        reverse = spec.get("descending", False)
        rows = sorted(rows, key=lambda r: (r[key] if not reverse else -r[key], r["cycle"]))
    limit = spec.get("max_cycles_per_level")
    if limit and spec.get("order_by"):
        levels: dict = {}
        for r in rows:
            levels.setdefault(r[spec["order_by"]], []).append(r)
        rows = [r for lvl in levels.values() for r in lvl[:limit]]
    return rows


def machine_dataset(cfg: dict, sid: str, mid: str) -> str | None:
    for ds_id, ds in datasets(cfg).items():
        if ds.get("station") == sid and ds.get("machine") == mid:
            return ds_id
    return None


def available(cfg: dict, ds_id: str) -> bool:
    return bool(_rows(datasets(cfg)[ds_id]["file"]))


def _state(engine, ds_id: str) -> dict:
    rp = engine.state.setdefault("replay", {})
    return rp.setdefault(ds_id, {"sequence": "healthy", "pos": 0, "fault_id": None, "ended": False})


def start(engine, ds_id: str, seq_id: str, fault_id: str) -> None:
    ds = datasets(engine.cfg)[ds_id]
    if seq_id not in ds["sequences"] or seq_id == "healthy":
        modes = ", ".join(k for k in ds["sequences"] if k != "healthy")
        from .errors import TwinError
        raise TwinError(f"Unknown degradation mode: {seq_id} (possible: {modes}).")
    st = _state(engine, ds_id)
    st.update(sequence=seq_id, pos=0, fault_id=fault_id, ended=False)


def stop(engine, ds_id: str) -> None:
    st = _state(engine, ds_id)
    st.update(sequence="healthy", fault_id=None, ended=False)
    ds = datasets(engine.cfg)[ds_id]
    station = engine.state["stations"][ds["station"]]
    if station.get("replay_capacity"):
        engine.set_capacity_limit(ds["station"], None)
        station["replay_capacity"] = False


def current_row(engine, ds_id: str) -> dict | None:
    st = _state(engine, ds_id)
    rows = sequence(engine.cfg, ds_id, st["sequence"])
    if not rows:
        return None
    if st["sequence"] == "healthy":
        return rows[st["pos"] % len(rows)]
    return rows[min(st["pos"], len(rows) - 1)]


@lru_cache(maxsize=256)
def _baseline_cached(file: str, where: tuple, n: int | None, col: str) -> float | None:
    rows = [r for r in _rows(file) if all(r.get(k) == v for k, v in where)]
    rows = rows[:n] if n else rows
    vals = [r[col] for r in rows if col in r]
    return sum(vals) / len(vals) if vals else None


def _baseline(cfg: dict, ds_id: str, seq_id: str, col: str, all_rows: bool = False) -> float | None:
    """Moyenne d'une colonne au début de la séquence (ou sur toute la séquence)."""
    ds = datasets(cfg)[ds_id]
    spec = ds["sequences"][seq_id]
    if not spec.get("order_by"):
        n = None if all_rows else int(ds.get("baseline_cycles", 10))
        return _baseline_cached(ds["file"], tuple(sorted(spec.get("where", {}).items())), n, col)
    rows = sequence(cfg, ds_id, seq_id)
    rows = rows if all_rows else rows[:int(ds.get("baseline_cycles", 10))]
    vals = [r[col] for r in rows if col in r]
    return sum(vals) / len(vals) if vals else None


def apply(engine, vals: dict) -> set:
    """Injecte les mesures réelles du cycle courant dans les variables. Retourne les variables rejouées."""
    replayed: set = set()
    for ds_id, ds in datasets(engine.cfg).items():
        row = current_row(engine, ds_id)
        if row is None:
            continue
        seq_id = _state(engine, ds_id)["sequence"]
        for vid, col in ds["variables"].items():
            if vid in vals and col in row:
                value = row[col]
                if seq_id != "healthy" and ds.get("rebase_on_fault"):
                    # Expériences enregistrées un autre jour : on recale le début de la séquence sur le
                    # niveau du fonctionnement normal rejoué, pour ne garder que la variation réelle.
                    ref, base = _baseline(engine.cfg, ds_id, "healthy", col, all_rows=True), _baseline(engine.cfg, ds_id, seq_id, col)
                    if ref and base:
                        value = value * ref / base
                vals[vid] = value
                replayed.add(vid)
        if seq_id == "healthy":
            continue
        for vid, spec in ds.get("fault_variables", {}).items():
            col = spec["column"]
            base = _baseline(engine.cfg, ds_id, seq_id, col)
            if vid not in vals or vals[vid] is None or col not in row or not base:
                continue
            if spec.get("scale", "ratio") == "ratio":
                vals[vid] = vals[vid] * row[col] / base
            else:  # écart, ex. une température
                vals[vid] = vals[vid] + (row[col] - base)
            replayed.add(vid)
    return replayed


def breaks_down(cfg: dict, ds_id: str, seq_id: str) -> bool:
    """La séquence se termine-t-elle par une casse ? (réglage de la séquence, sinon du jeu de données)"""
    ds = datasets(cfg)[ds_id]
    return bool(ds["sequences"][seq_id].get("breakdown_at_end", ds.get("breakdown_at_end", False)))


def capacity_factor(engine, ds_id: str) -> float:
    ds = datasets(engine.cfg)[ds_id]
    cap = ds.get("capacity")
    row = current_row(engine, ds_id)
    if not cap or row is None:
        return 1.0
    ref_rows = sequence(engine.cfg, ds_id, "healthy")
    ref = sum(r[cap["column"]] for r in ref_rows) / len(ref_rows)
    return max(cap.get("min_factor", 0.3), min(1.0, row[cap["column"]] / ref)) if ref else 1.0


def step(engine) -> None:
    """Avance d'un cycle réel par minute de production ; applique la logique métier de la dégradation."""
    s = engine.state
    for ds_id, ds in datasets(engine.cfg).items():
        if not available(engine.cfg, ds_id):
            continue
        st = _state(engine, ds_id)
        station = s["stations"][ds["station"]]
        if line_mod.station_down(s, station) or engine.on_break():
            continue
        st["pos"] += 1
        if st["sequence"] == "healthy":
            continue
        rows = sequence(engine.cfg, ds_id, st["sequence"])
        # Débit réel en baisse : la machine ralentit, le poste perd de la cadence.
        factor = capacity_factor(engine, ds_id)
        if factor < 0.999:
            engine.set_capacity_limit(ds["station"], station["capacity_vph"] * factor)
            station["replay_capacity"] = True
        if st["pos"] >= len(rows) and not st["ended"] and breaks_down(engine.cfg, ds_id, st["sequence"]):
            st["ended"] = True
            station["down_reason"] = "breakdown"
            station["down_until"] = engine.minute + 10_000
            station["restore_on_end"] = True
            label = ds["sequences"][st["sequence"]]["label"]
            engine.log("breakdown", f"Breakdown: {station['name']} ({ds['machine_label']}) at the end of real degradation "
                       f"'{label}' ({ds['short']} data). Station stopped until repaired.",
                       notify=True, station=ds["station"], dataset=ds_id)


def info(cfg: dict) -> list[dict]:
    """Description des jeux de données pour l'export (attribution, licence, séquences)."""
    out = []
    for ds_id, ds in datasets(cfg).items():
        out.append({
            "id": ds_id, "label": ds["label"], "short": ds["short"], "license": ds["license"],
            "citation": ds["citation"], "url": ds["url"], "note": ds["note"],
            "station": ds["station"], "machine": ds["machine"], "variables": ds["variables"],
            "fault_variables": {k: v["column"] for k, v in ds.get("fault_variables", {}).items()},
            "available": available(cfg, ds_id),
            "sequences": {k: {"label": v["label"], "cycles": len(sequence(cfg, ds_id, k)),
                              "signature": v.get("signature"), "breakdown_at_end": breaks_down(cfg, ds_id, k)}
                          for k, v in ds["sequences"].items()},
        })
    return out
