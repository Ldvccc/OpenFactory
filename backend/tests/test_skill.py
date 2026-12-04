import json
import re
from pathlib import Path

from twin.__main__ import build_parser

SKILL = Path(__file__).resolve().parents[2] / "openclaw" / "SKILL.md"
HUMAN_ONLY = {"approve", "reject", "inject", "reset", "sensor", "init-token"}


def frontmatter():
    text = SKILL.read_text(encoding="utf-8")
    assert text.startswith("---\n")
    head, body = text[4:].split("\n---\n", 1)
    fields = dict(line.split(": ", 1) for line in head.splitlines())
    return fields, body


def test_frontmatter_follows_openclaw_format():
    fields, _ = frontmatter()
    assert re.fullmatch(r"[a-z0-9-]+", fields["name"])
    assert len(fields["description"]) < 160
    meta = json.loads(fields["metadata"])  # metadata sur une seule ligne
    assert "openclaw" in meta


def test_skill_only_uses_existing_commands():
    _, body = frontmatter()
    sub = next(a for a in build_parser()._actions if a.dest == "command")
    used = set(re.findall(r"python -m twin ([a-z-]+)", body)) - {"<commande>"}
    assert used <= set(sub.choices)
    # L'agent n'exécute jamais de commande humaine : seules des mentions explicatives d'approve sont permises.
    agent_cmds = set(re.findall(r"^python -m twin ([a-z-]+)", body, re.M))
    assert not agent_cmds & HUMAN_ONLY
