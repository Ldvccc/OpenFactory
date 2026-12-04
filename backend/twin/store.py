"""Persistance de l'état : fichier JSON, verrou inter-processus, écriture atomique, export."""

from __future__ import annotations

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


class Store:
    def __init__(self, home_dir: str | Path | None = None, export_path: str | Path | None = "default"):
        self.home = Path(home_dir) if home_dir else paths.home()
        if export_path == "default":
            self.export_path = paths.export_file()
        else:
            self.export_path = Path(export_path) if export_path else None
        self.state_path = self.home / "state.json"
        self.lock_path = self.home / "state.lock"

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
                    raise TwinError("État verrouillé par un autre processus, réessayez.")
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

    def save(self, engine: Engine) -> None:
        atomic_write(self.state_path, json.dumps(engine.state, ensure_ascii=False))
        if self.export_path:
            try:
                atomic_write(self.export_path,
                             json.dumps(export_mod.build(engine), ensure_ascii=False, indent=2) + "\n")
            except (OSError, TwinError) as e:  # l'export est un sous-produit : il ne bloque jamais la simulation
                print(json.dumps({"type": "export_error", "error": str(e)}, ensure_ascii=False), file=sys.stderr)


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
    raise TwinError(f"Impossible d'écrire {path} (fichier occupé).")
