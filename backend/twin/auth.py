"""Jeton humain : seul un humain disposant de TWIN_HUMAN_TOKEN peut valider une action.

Le moteur ne stocke qu'une empreinte salée (PBKDF2) du jeton. L'agent ne reçoit pas la
variable d'environnement : il ne peut donc ni approuver, ni rejeter, ni injecter de panne.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets

from . import paths
from .errors import TwinError

TOKEN_ENV = "TWIN_HUMAN_TOKEN"
ITERATIONS = 100_000
MIN_LENGTH = 8


def token_file():
    return paths.home() / "human_token.hash"


def _digest(token: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", token.encode("utf-8"), salt.encode("ascii"), ITERATIONS).hex()


def is_initialized() -> bool:
    return token_file().exists()


def verify_token(token: str | None) -> bool:
    f = token_file()
    if not token or not f.exists():
        return False
    salt, expected = f.read_text(encoding="ascii").strip().split("$", 1)
    return hmac.compare_digest(_digest(token, salt), expected)


def init_token(token: str | None, current: str | None = None) -> None:
    """Enregistre l'empreinte du jeton. Remplacer un jeton existant exige l'ancien."""
    if not token or len(token) < MIN_LENGTH:
        raise TwinError(f"Jeton humain trop court (au moins {MIN_LENGTH} caractères) ou absent de {TOKEN_ENV}.")
    f = token_file()
    if f.exists() and not verify_token(current):
        raise TwinError("Un jeton humain existe déjà. Pour le changer, fournissez l'ancien (TWIN_HUMAN_TOKEN_OLD).")
    f.parent.mkdir(parents=True, exist_ok=True)
    salt = secrets.token_hex(16)
    f.write_text(f"{salt}${_digest(token, salt)}", encoding="ascii")


def token_from_env() -> str | None:
    return os.environ.get(TOKEN_ENV)
