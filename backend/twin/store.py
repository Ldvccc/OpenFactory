"""Persistance de l'état : fichier JSON, verrou inter-processus, écriture atomique, export."""

from __future__ import annotations

import csv
import io
import json
import os
import sys
import time
from contextlib import contextmanager
from pathlib import Path

from . import export as export_mod
from . import paths
from .engine import Engine
from .errors import TwinError

LOCK_TIMEOUT_S = 15
LOCK_STALE_S = 30
EXPORT_MIN_S = float(os.environ.get("TWIN_EXPORT_MIN_S", "2"))


class Store:
    def __init__(self, home_dir: str | Path | None = None, export_path: str | Path | None = "default"):
        self.home = Path(home_dir) if home_dir else paths.home()
        if export_path == "default":
            self.export_path = paths.export_file()
        else:
            self.export_path = Path(export_path) if export_path else None
        self.state_path = self.home / "state.json"
        self.lock_path = self.home / "state.lock"
        self._export_at = -EXPORT_MIN_S  # le premier save écrit toujours l'export
        self._export_pending = False

    @contextmanager
    def locked(self):
        self.home.mkdir(parents=True, exist_ok=True)
        deadline = time.monotonic() + LOCK_TIMEOUT_S
        while True:
            try:
                fd = os.open(self.lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, str(os.getpid()).encode())
                break
            except FileExistsError:
                try:
                    if time.time() - self.lock_path.stat().st_mtime > LOCK_STALE_S:
                        self.lock_path.unlink()
                        continue
                except FileNotFoundError:
                    continue
                if time.monotonic() > deadline:
                    raise TwinError("State locked by another process, try again.")
                time.sleep(0.05)
        try:
            yield
        finally:
            os.close(fd)
            try:
                self.lock_path.unlink()
            except FileNotFoundError:
                pass

    def load(self, cfg: dict | None = None, auto_pause: bool = False) -> Engine:
        if self.state_path.exists():
            with open(self.state_path, encoding="utf-8") as f:
                return Engine(json.load(f), cfg, auto_pause=auto_pause)
        return Engine(cfg=cfg, auto_pause=auto_pause)

    def load_unlocked(self, auto_pause: bool = False) -> Engine | None:
        """Lecture sans verrou : state.json est remplacé atomiquement, on lit donc toujours un état complet.
        None si le fichier n'existe pas encore ou est momentanément illisible (l'appelant prend alors le verrou)."""
        try:
            with open(self.state_path, encoding="utf-8") as f:
                return Engine(json.load(f), None, auto_pause=auto_pause)
        except (OSError, ValueError):
            return None

    @property
    def export_stale(self) -> bool:
        """Un export a été reporté et l'intervalle minimal est écoulé : le prochain save doit l'écrire."""
        return self._export_pending and time.monotonic() - self._export_at >= EXPORT_MIN_S

    def save(self, engine: Engine, force_export: bool = False) -> None:
        try:
            self._record_run(engine)  # met à jour le curseur d'export avant d'écrire l'état
        except OSError as e:
            print(json.dumps({"type": "journal_error", "error": str(e)}, ensure_ascii=False), file=sys.stderr)
        atomic_write(self.state_path, json.dumps(engine.state, ensure_ascii=False))
        if not self.export_path:
            return
        # L'export complet (tout l'historique, indenté) coûte cher et se fait sous le verrou : au plus une
        # écriture toutes les EXPORT_MIN_S secondes. Un export reporté est rattrapé par l'horloge (export_stale).
        if not force_export and time.monotonic() - self._export_at < EXPORT_MIN_S:
            self._export_pending = True
            return
        try:
            atomic_write(self.export_path,
                         json.dumps(export_mod.build(engine), ensure_ascii=False, indent=2) + "\n")
        except (OSError, TwinError) as e:  # l'export est un sous-produit : il ne bloque jamais la simulation
            print(json.dumps({"type": "export_error", "error": str(e)}, ensure_ascii=False), file=sys.stderr)
        self._export_at, self._export_pending = time.monotonic(), False


def atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    for _ in range(40):  # Windows : le fichier peut être ouvert en lecture par un autre processus
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            time.sleep(0.05)
    os.remove(tmp)
    raise TwinError(f"Cannot write {path} (file busy).")


# ---------------------------------------------------------------- journal de répétition
def _csv_value(v):
    if isinstance(v, bool):
        return 1 if v else 0
    if v is None:
        return ""
    return v


def _record_run(self, engine: Engine) -> None:
    """Journal persistant de la répétition en cours (une répétition = depuis le dernier reset).

    runs/<run_id>/journal.jsonl   : un événement moteur par ligne (JSON Lines), complet
    runs/<run_id>/timeseries.csv  : une ligne par minute simulée, une colonne par variable
    """
    s = engine.state
    exp = s.get("export")
    if not exp:
        stamp = time.strftime("%Y%m%d-%H%M%S")
        run_id, n = stamp, 1
        while (self.home / "runs" / run_id).exists():
            n += 1
            run_id = f"{stamp}-{n}"
        exp = s["export"] = {"run_id": run_id, "seq": 0, "minute": -1}
    folder = self.home / "runs" / exp["run_id"]
    folder.mkdir(parents=True, exist_ok=True)
    new_events = [e for e in s["events"] if e["seq"] > exp["seq"]]
    if new_events:
        with open(folder / "journal.jsonl", "a", encoding="utf-8", newline="\n") as f:
            for e in new_events:
                f.write(json.dumps(e, ensure_ascii=False) + "\n")
        exp["seq"] = new_events[-1]["seq"]
    if s["minute"] > exp["minute"]:
        ids = list(engine.cfg["variable_defs"])
        path = folder / "timeseries.csv"
        rows: dict = {}
        for vid in ids:
            for point in reversed(s["history"].get(vid, [])):
                if point["min"] <= exp["minute"]:
                    break
                rows.setdefault(point["min"], {})[vid] = point["value"]
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        if not path.exists():
            writer.writerow(["minute"] + ids)
        for minute in sorted(rows):
            writer.writerow([minute] + [_csv_value(rows[minute].get(vid)) for vid in ids])
        with open(path, "a", encoding="utf-8", newline="") as f:
            f.write(buf.getvalue())
        exp["minute"] = s["minute"]


def run_folder(store: "Store", run_id: str | None = None):
    runs = store.home / "runs"
    if run_id:
        return runs / run_id
    if not runs.exists():
        return None
    candidates = sorted((p for p in runs.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime)
    return candidates[-1] if candidates else None


Store._record_run = _record_run
