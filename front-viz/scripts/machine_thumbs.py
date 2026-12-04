"""Génère les vignettes des équipements (public/machines/<poste>-<machine>.png) à partir du
synoptique 3D : page technique /machine-thumb capturée par Edge (ou Chrome) sans interface.

Outil de développement, à relancer quand un modèle 3D change. Prérequis : serveur Next lancé
(npm run dev), Pillow (pip install pillow), Edge ou Chrome installé.
  python scripts/machine_thumbs.py [--url http://localhost:3000] [--browser <chemin>]
"""
import argparse
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

MACHINES = {
    "stamp": ["coil", "press", "die", "plc"],
    "weld": ["robots", "gun", "cooling", "plc"],
    "paint": ["ecoat", "booth", "oven", "plc"],
    "trim": ["assembly", "seats", "agv", "plc"],
    "marry": ["carriers", "lift", "screwdrivers", "engines", "plc"],
    "qc": ["geometry", "rollers", "leak", "rework", "plc"],
}
CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
]
OUT = Path(__file__).resolve().parents[1] / "public" / "machines"
SIZE = (480, 360)  # zone fixe de la page /machine-thumb
THUMB = (240, 180)


def fit(img: Image.Image) -> Image.Image:
    """Recadre sur l'équipement (fond blanc retiré), marge de 8 %, centré au format de la vignette."""
    box = ImageChops.difference(img, Image.new("RGB", img.size, "white")).point(lambda v: 255 if v > 12 else 0).getbbox()
    if box:
        img = img.crop(box)
    w, h = img.size
    ratio = THUMB[0] / THUMB[1]
    cw, ch = (max(w, h * ratio), max(h, w / ratio))
    cw, ch = int(cw * 1.16), int(ch * 1.16)
    canvas = Image.new("RGB", (cw, ch), "white")
    canvas.paste(img, ((cw - w) // 2, (ch - h) // 2))
    return canvas.resize(THUMB, Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://localhost:3000")
    ap.add_argument("--browser", default=next((c for c in CANDIDATES if os.path.exists(c)), shutil.which("chrome")))
    a = ap.parse_args()
    if not a.browser:
        raise SystemExit("Navigateur introuvable : passez --browser <chemin vers Edge ou Chrome>.")
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        shot = Path(tmp) / "shot.png"
        for station, machines in MACHINES.items():
            for machine in machines:
                if machine == "plc" and station != "stamp":
                    continue  # même armoire d'automate sur tous les postes
                subprocess.run([a.browser, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1",
                                "--default-background-color=00000000", "--window-size=800,600",
                                "--virtual-time-budget=10000", f"--user-data-dir={tmp}/profile",
                                f"--screenshot={shot}", f"{a.url}/machine-thumb?station={station}&machine={machine}"],
                               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
                img = fit(Image.open(shot).convert("RGB").crop((0, 0, *SIZE)))
                name = "plc.png" if machine == "plc" else f"{station}-{machine}.png"
                img.save(OUT / name, optimize=True)
                print(OUT / name)


if __name__ == "__main__":
    main()
