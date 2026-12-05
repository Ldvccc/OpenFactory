"""Assemble les deux documents LaTeX autonomes (docs/latex/*.tex) à partir des sources (src/) et des logos.

Les logos sont des SVG officiels convertis en chemins TikZ (voir svg2tikz.py), injectés à la place de
la ligne %%LOGOS%% : les .tex obtenus se compilent seuls (Overleaf, pdfLaTeX), sans fichier image.

Usage : python -I docs/latex/build.py <dossier des SVG Simple Icons> <exa-symbol.svg>
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import svg2tikz  # noqa: E402

# Nom TikZ -> (fichier Simple Icons, couleur officielle de la marque)
LOGOS = {
    "Docker": ("docker", "2496ED"), "Python": ("python", "3776AB"), "Next": ("nextdotjs", "000000"),
    "React": ("react", "61DAFB"), "TypeScript": ("typescript", "3178C6"), "Node": ("nodedotjs", "5FA04E"),
    "SQLite": ("sqlite", "003B57"), "Three": ("threedotjs", "000000"), "Tailwind": ("tailwindcss", "06B6D4"),
    "Anthropic": ("anthropic", "191919"), "Claude": ("claude", "D97757"), "GitHub": ("github", "181717"),
    "Pytest": ("pytest", "0A9EDC"), "MCP": ("modelcontextprotocol", "000000"), "FastAPI": ("fastapi", "009688"),
    "JSON": ("json", "000000"), "Linux": ("linux", "FCC624"), "Mstack": ("m5stack", "0077C8"),
    "UV": ("uv", "DE5FE9"), "Ruff": ("ruff", "D7FF64"), "ESLint": ("eslint", "4B32C3"),
}
DOCS = {
    "openfactory-resume.tex": ["Python", "Docker", "Next", "Three", "Claude", "MCP", "Exa"],
    "openfactory-stack.tex": list(LOGOS) + ["Exa"],
}


def block(names, si_dir: Path, exa: Path) -> str:
    lines = ["% Logos : chemins officiels (Simple Icons, CC0 ; Exa : exa.ai/brand), normalisés dans un carré unité."]
    for n in names:
        path, color = (exa, "1818EB") if n == "Exa" else (si_dir / f"{LOGOS[n][0]}.svg", LOGOS[n][1])
        vb, ds = svg2tikz.read_svg(path)
        segs = [s for d in ds for s in svg2tikz.parse(d)]
        lines.append(f"\\definecolor{{b{n}}}{{HTML}}{{{color}}}")
        lines.append(f"\\def\\OFp{n}{{{svg2tikz.to_tikz(segs, vb)}}}")
    return "\n".join(lines)


def main(si_dir: str, exa: str) -> None:
    for name, logos in DOCS.items():
        src = (HERE / "src" / name).read_text(encoding="utf-8")
        assert "%%LOGOS%%" in src, name
        out = src.replace("%%LOGOS%%", block(logos, Path(si_dir), Path(exa)))
        (HERE / name).write_text(out, encoding="utf-8", newline="\n")
        print(f"{name}: {len(out) // 1024} Ko, {len(logos)} logos")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
