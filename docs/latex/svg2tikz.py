"""Convertit des chemins SVG (logos) en chemins TikZ natifs, normalisés dans un carré unité (y vers le haut).

Usage : python -I svg2tikz.py <sortie.tex> <Nom>=<fichier.svg> ...
Chaque logo devient une macro \\OFp<Nom> contenant un chemin TikZ ( (x,y) -- ... .. controls ... -- cycle ),
centré dans [0,1]x[0,1]. Gère M L H V C S Q T A Z (absolus et relatifs) ; les arcs deviennent des Béziers.
"""

import math
import re
import sys

TOK = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?")
ARGS = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7, "Z": 0}


def tokens(d):
    """Découpe un chemin minifié ; les drapeaux d'arc peuvent être collés (« 00.5 » = 0, 0, .5)."""
    out, i = [], 0
    cmd = None
    argi = 0
    while i < len(d):
        c = d[i]
        if c in " ,\t\n\r":
            i += 1
            continue
        if c.isalpha():
            out.append(c)
            cmd, argi = c.upper(), 0
            i += 1
            continue
        if cmd == "A" and argi % 7 in (3, 4) and c in "01":  # drapeau d'arc : un seul caractère
            out.append(float(c))
            argi += 1
            i += 1
            continue
        m = TOK.match(d, i)
        if not m:
            raise ValueError(f"unexpected {d[i:i + 20]!r}")
        out.append(float(m.group()))
        argi += 1
        i = m.end()
    return out


def arc_to_beziers(x1, y1, rx, ry, phi, fa, fs, x2, y2):
    """Arc SVG (spécification F.6.5) -> liste de Béziers cubiques [(c1, c2, p)]."""
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [((x1, y1), (x2, y2), (x2, y2))]
    rx, ry = abs(rx), abs(ry)
    phi = math.radians(phi)
    cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    x1p, y1p = cp * dx + sp * dy, -sp * dx + cp * dy
    lam = (x1p / rx) ** 2 + (y1p / ry) ** 2
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    coef = math.sqrt(max(0.0, num / den)) if den else 0.0
    if fa == fs:
        coef = -coef
    cxp, cyp = coef * rx * y1p / ry, -coef * ry * x1p / rx
    cx = cp * cxp - sp * cyp + (x1 + x2) / 2
    cy = sp * cxp + cp * cyp + (y1 + y2) / 2

    def ang(ux, uy, vx, vy):
        a = math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        return a

    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not fs and dt > 0:
        dt -= 2 * math.pi
    elif fs and dt < 0:
        dt += 2 * math.pi
    n = max(1, int(math.ceil(abs(dt) / (math.pi / 2) - 1e-9)))
    step = dt / n
    k = 4 / 3 * math.tan(step / 4)
    out = []

    def pt(t):
        return (cx + rx * math.cos(t) * cp - ry * math.sin(t) * sp, cy + rx * math.cos(t) * sp + ry * math.sin(t) * cp)

    def der(t):
        return (-rx * math.sin(t) * cp - ry * math.cos(t) * sp, -rx * math.sin(t) * sp + ry * math.cos(t) * cp)

    for j in range(n):
        a, b = t1 + j * step, t1 + (j + 1) * step
        pa, pb, da, db = pt(a), pt(b), der(a), der(b)
        out.append(((pa[0] + k * da[0], pa[1] + k * da[1]), (pb[0] - k * db[0], pb[1] - k * db[1]), pb))
    return out


def parse(d):
    """Chemin SVG -> sous-chemins de segments absolus : ('M', p) ('L', p) ('C', c1, c2, p) ('Z',)."""
    t = tokens(d)
    segs, i = [], 0
    cur = start = (0.0, 0.0)
    last_ctrl, last_cmd = None, None
    cmd = None
    while i < len(t):
        if isinstance(t[i], str):
            cmd = t[i]
            i += 1
            if cmd in "Zz":
                segs.append(("Z",))
                cur = start
                last_cmd = "Z"
                continue
        if cmd is None:
            raise ValueError("path must start with a command")
        up, rel = cmd.upper(), cmd.islower()
        a = t[i:i + ARGS[up]]
        i += ARGS[up]
        ox, oy = cur if rel else (0.0, 0.0)
        if up == "M":
            cur = start = (ox + a[0], oy + a[1])
            segs.append(("M", cur))
            cmd = "l" if rel else "L"  # coordonnées suivantes = lignes
            last_ctrl = None
        elif up == "L":
            cur = (ox + a[0], oy + a[1])
            segs.append(("L", cur))
        elif up == "H":
            cur = ((cur[0] if rel else 0.0) + a[0], cur[1])
            segs.append(("L", cur))
        elif up == "V":
            cur = (cur[0], (cur[1] if rel else 0.0) + a[0])
            segs.append(("L", cur))
        elif up == "C":
            c1, c2, p = (ox + a[0], oy + a[1]), (ox + a[2], oy + a[3]), (ox + a[4], oy + a[5])
            segs.append(("C", c1, c2, p))
            last_ctrl, cur = c2, p
        elif up == "S":
            c1 = (2 * cur[0] - last_ctrl[0], 2 * cur[1] - last_ctrl[1]) if last_cmd in ("C", "S") else cur
            c2, p = (ox + a[0], oy + a[1]), (ox + a[2], oy + a[3])
            segs.append(("C", c1, c2, p))
            last_ctrl, cur = c2, p
        elif up in ("Q", "T"):
            if up == "Q":
                q, p = (ox + a[0], oy + a[1]), (ox + a[2], oy + a[3])
            else:
                q = (2 * cur[0] - last_ctrl[0], 2 * cur[1] - last_ctrl[1]) if last_cmd in ("Q", "T") else cur
                p = (ox + a[0], oy + a[1])
            c1 = (cur[0] + 2 / 3 * (q[0] - cur[0]), cur[1] + 2 / 3 * (q[1] - cur[1]))
            c2 = (p[0] + 2 / 3 * (q[0] - p[0]), p[1] + 2 / 3 * (q[1] - p[1]))
            segs.append(("C", c1, c2, p))
            last_ctrl, cur = q, p
        elif up == "A":
            p = (ox + a[5], oy + a[6])
            for c1, c2, q in arc_to_beziers(cur[0], cur[1], a[0], a[1], a[2], int(a[3]), int(a[4]), p[0], p[1]):
                segs.append(("C", c1, c2, q))
            cur = p
        last_cmd = up
        if up not in ("C", "S", "Q", "T"):
            last_ctrl = None
    return segs


def to_tikz(segs, vb):
    minx, miny, w, h = vb
    m = max(w, h)
    offx, offy = (m - w) / 2, (m - h) / 2

    def f(p):
        x = (p[0] - minx + offx) / m
        y = (m - (p[1] - miny + offy)) / m
        return f"({x:.4f},{y:.4f})".replace("-0.0000", "0.0000")

    parts = []
    for s in segs:
        if s[0] == "M":
            parts.append(f(s[1]))
        elif s[0] == "L":
            parts.append("-- " + f(s[1]))
        elif s[0] == "C":
            parts.append(f".. controls {f(s[1])} and {f(s[2])} .. {f(s[3])}")
        else:
            parts.append("-- cycle")
    return " ".join(parts)


def read_svg(path):
    txt = open(path, encoding="utf-8").read()
    vb = [float(x) for x in re.search(r'viewBox="([^"]+)"', txt).group(1).replace(",", " ").split()]
    ds = re.findall(r'<path[^>]*\sd="([^"]+)"', txt)
    return vb, ds


def main():
    out, items = sys.argv[1], sys.argv[2:]
    lines = ["% Logos convertis depuis leurs SVG officiels (Simple Icons, CC0 ; marques de leurs propriétaires)."]
    for it in items:
        name, path = it.split("=", 1)
        vb, ds = read_svg(path)
        segs = [s for d in ds for s in parse(d)]
        lines.append(f"\\def\\OFp{name}{{{to_tikz(segs, vb)}}}")
    open(out, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    print(out, len(items), "logos")


if __name__ == "__main__":
    main()
