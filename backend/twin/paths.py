"""Emplacements des fichiers d'état (surchargeables par variables d'environnement)."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = BACKEND_DIR.parent


def home() -> Path:
    """Dossier de l'état persisté (TWIN_HOME, par défaut backend/.twin)."""
    return Path(os.environ.get("TWIN_HOME") or BACKEND_DIR / ".twin")


def export_file() -> Path | None:
    """Fichier factory_state.json exporté (TWIN_EXPORT_FILE ; chaîne vide = pas d'export)."""
    value = os.environ.get("TWIN_EXPORT_FILE")
    if value is None:
        return REPO_DIR / "shared" / "factory_state.json"
    return Path(value) if value else None
