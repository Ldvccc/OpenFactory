import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = ROOT / "openclaw" / "SKILL.md"
TWINCTL = ROOT / "openclaw" / "twinctl.py"
HUMAN_ONLY = {"approve", "reject", "inject", "reset", "sensor", "tick", "init-token", "init-agent-key"}


def frontmatter():
    text = SKILL.read_text(encoding="utf-8")
    assert text.startswith("---\n")
    head, body = text[4:].split("\n---\n", 1)
    fields = dict(line.split(": ", 1) for line in head.splitlines())
    return fields, body


def twinctl_commands() -> set[str]:
    src = TWINCTL.read_text(encoding="utf-8")
    return set(re.findall(r'sub\.add_parser\("([a-z-]+)"', src))


def test_frontmatter_follows_openclaw_format():
    fields, _ = frontmatter()
    assert re.fullmatch(r"[a-z0-9-]+", fields["name"])
    assert len(fields["description"]) < 160
    meta = json.loads(fields["metadata"])  # metadata sur une seule ligne
    assert "openclaw" in meta


def test_skill_uses_only_the_agent_client():
    _, body = frontmatter()
    assert "python -m twin" not in body  # jamais la CLI locale : l'API est la seule source de vérité
    used = set(re.findall(r"twinctl\.py ([a-z-]+)", body)) - {"<commande>"}
    assert used and used <= twinctl_commands()


def test_agent_client_has_no_human_command():
    assert not twinctl_commands() & HUMAN_ONLY
    spec = importlib.util.spec_from_file_location("twinctl", TWINCTL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    src = TWINCTL.read_text(encoding="utf-8")
    for route in ("/approve", "/reject", "/inject", "/reset", "/sensors", "/tick"):
        assert route not in src
