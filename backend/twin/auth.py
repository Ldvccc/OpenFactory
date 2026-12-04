"""Secrets et rôles.

- Jeton humain (TWIN_HUMAN_TOKEN) : valider, rejeter, injecter, réinitialiser, forcer un capteur,
  piloter l'horloge. Seule l'astreinte le connaît.
- Clé agent (TWIN_AGENT_KEY) : lire, simuler, proposer, escalader, dialoguer, mettre l'horloge
  en pause. C'est la seule chose que reçoit l'agent OpenClaw.

Le moteur ne stocke que des empreintes salées (PBKDF2) dans TWIN_HOME.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import threading

from . import paths
from .errors import TwinError

TOKEN_ENV = "TWIN_HUMAN_TOKEN"
AGENT_ENV = "TWIN_AGENT_KEY"
ITERATIONS = 100_000
MIN_LENGTH = 8
FILES = {"human": "human_token.hash", "agent": "agent_key.hash"}

_cache: dict = {}
_cache_lock = threading.Lock()


def secret_file(kind: str = "human"):
    return paths.home() / FILES[kind]


def token_file():
    return secret_file("human")


def _digest(token: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", token.encode("utf-8"), salt.encode("ascii"), ITERATIONS).hex()


def is_initialized(kind: str = "human") -> bool:
    return secret_file(kind).exists()


def verify(kind: str, token: str | None) -> bool:
    f = secret_file(kind)
    if not token or not f.exists():
        return False
    stamp = (str(f), f.stat().st_mtime_ns, hashlib.sha256(token.encode("utf-8")).hexdigest())
    with _cache_lock:
        if stamp in _cache:
            return _cache[stamp]
    salt, expected = f.read_text(encoding="ascii").strip().split("$", 1)
    ok = hmac.compare_digest(_digest(token, salt), expected)
    with _cache_lock:
        if len(_cache) > 256:
            _cache.clear()
        _cache[stamp] = ok
    return ok


def verify_token(token: str | None) -> bool:
    return verify("human", token)


def role_for(token: str | None) -> str | None:
    """'human', 'agent' ou None. Le jeton humain donne aussi les droits de l'agent."""
    if verify("human", token):
        return "human"
    if verify("agent", token):
        return "agent"
    return None


def _write(kind: str, token: str) -> None:
    f = secret_file(kind)
    f.parent.mkdir(parents=True, exist_ok=True)
    salt = secrets.token_hex(16)
    f.write_text(f"{salt}${_digest(token, salt)}", encoding="ascii")


def init_token(token: str | None, current: str | None = None) -> None:
    """Enregistre l'empreinte du jeton humain. Remplacer un jeton existant exige l'ancien."""
    if not token or len(token) < MIN_LENGTH:
        raise TwinError(f"Jeton humain trop court (au moins {MIN_LENGTH} caractères) ou absent de {TOKEN_ENV}.")
    if is_initialized("human") and not verify("human", current):
        raise TwinError("Un jeton humain existe déjà. Pour le changer, fournissez l'ancien (TWIN_HUMAN_TOKEN_OLD).")
    _write("human", token)


def init_agent_key(key: str | None, human_token: str | None) -> None:
    """Enregistre l'empreinte de la clé agent. Réservé à l'humain."""
    if not verify("human", human_token):
        raise TwinError("Seul l'humain (TWIN_HUMAN_TOKEN valide) peut créer ou changer la clé agent.")
    if not key or len(key) < MIN_LENGTH:
        raise TwinError(f"Clé agent trop courte (au moins {MIN_LENGTH} caractères) ou absente de {AGENT_ENV}.")
    if hmac.compare_digest(key, human_token):
        raise TwinError("La clé agent doit être différente du jeton humain.")
    _write("agent", key)


def token_from_env() -> str | None:
    return os.environ.get(TOKEN_ENV)
