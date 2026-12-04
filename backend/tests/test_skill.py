import json
import re
from pathlib import Path

from twin.mcp import TOOLS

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
    return set(re.findall(r'sub\.add_parser\("([a-z-]+)"', TWINCTL.read_text(encoding="utf-8")))


def test_frontmatter_follows_openclaw_format():
    fields, _ = frontmatter()
    assert re.fullmatch(r"[a-z0-9-]+", fields["name"])
    assert len(fields["description"]) < 160
    assert "openclaw" in json.loads(fields["metadata"])  # metadata sur une seule ligne


def test_skill_references_real_mcp_tools():
    _, body = frontmatter()
    assert "python -m twin" not in body  # jamais la CLI locale : l'API est la seule source de vérité
    used = set(re.findall(r"twin__([a-z_]+)", body))
    assert used == {t["name"] for t in TOOLS}  # chaque outil documenté existe, et tous sont documentés


def test_fallback_client_matches_and_has_no_human_command():
    _, body = frontmatter()
    fallback = re.search(r"twinctl\.py <([a-z|]+)>", body).group(1).split("|")
    assert set(fallback) <= twinctl_commands()
    assert not twinctl_commands() & HUMAN_ONLY
    src = TWINCTL.read_text(encoding="utf-8")
    for route in ("/approve", "/reject", "/inject", "/reset", "/sensors", "/tick"):
        assert route not in src


def test_samples_generator(tmp_path):
    from twin.samples import generate
    files = generate(tmp_path)
    assert len(files) == 13
    for name in files:
        text = (tmp_path / name).read_text(encoding="utf-8")
        if name.endswith(".json"):
            json.loads(text)
        if name.endswith(".jsonl"):
            [json.loads(line) for line in text.splitlines()]
    propose = json.loads((tmp_path / "07_mcp_propose_action.json").read_text(encoding="utf-8"))
    assert propose["response"]["result"]["structuredContent"]["action"]["status"] == "pending"
