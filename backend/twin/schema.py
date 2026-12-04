"""Validation JSON Schema minimale (bibliothèque standard), pour tester le contrat avec le front.

Sous-ensemble pris en charge : $ref local (#/$defs/...), type (simple ou liste), enum,
required, properties, additionalProperties (booléen ou schéma), items, anyOf,
minimum, maximum. Les autres mots-clés sont ignorés.
"""

from __future__ import annotations

import json
from pathlib import Path

from . import paths

SCHEMA_FILE = paths.REPO_DIR / "shared" / "schema" / "factory_state.schema.json"

TYPES = {
    "object": lambda v: isinstance(v, dict),
    "array": lambda v: isinstance(v, list),
    "string": lambda v: isinstance(v, str),
    "boolean": lambda v: isinstance(v, bool),
    "null": lambda v: v is None,
    "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
    "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
}


def load_schema(path: str | Path | None = None) -> dict:
    with open(path or SCHEMA_FILE, encoding="utf-8") as f:
        return json.load(f)


def validate(instance, schema: dict, root: dict | None = None, path: str = "$") -> list[str]:
    """Retourne la liste des erreurs (vide si l'instance est conforme)."""
    root = root or schema
    errors: list[str] = []
    if "$ref" in schema:
        target = root
        for part in schema["$ref"].lstrip("#/").split("/"):
            target = target[part]
        errors += validate(instance, target, root, path)
    if "anyOf" in schema:
        if not any(not validate(instance, sub, root, path) for sub in schema["anyOf"]):
            errors.append(f"{path} : ne correspond à aucune des variantes anyOf")
    if "type" in schema:
        types = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(TYPES[t](instance) for t in types):
            errors.append(f"{path} : type {type(instance).__name__} au lieu de {types}")
            return errors
    if "enum" in schema and instance not in schema["enum"]:
        errors.append(f"{path} : {instance!r} hors de {schema['enum']}")
    if TYPES["number"](instance):
        if "minimum" in schema and instance < schema["minimum"]:
            errors.append(f"{path} : {instance} < {schema['minimum']}")
        if "maximum" in schema and instance > schema["maximum"]:
            errors.append(f"{path} : {instance} > {schema['maximum']}")
    if isinstance(instance, dict):
        for key in schema.get("required", []):
            if key not in instance:
                errors.append(f"{path} : clé obligatoire manquante '{key}'")
        props = schema.get("properties", {})
        extra = schema.get("additionalProperties", True)
        for key, value in instance.items():
            if key in props:
                errors += validate(value, props[key], root, f"{path}.{key}")
            elif extra is False:
                errors.append(f"{path} : clé non prévue '{key}'")
            elif isinstance(extra, dict):
                errors += validate(value, extra, root, f"{path}.{key}")
    if isinstance(instance, list) and "items" in schema:
        for i, item in enumerate(instance):
            errors += validate(item, schema["items"], root, f"{path}[{i}]")
    return errors
