"""Prépare l'extrait compact du jeu de données ZeMA « Condition monitoring of hydraulic systems ».

Source : UCI Machine Learning Repository, dataset 447, licence CC BY 4.0.
  N. Helwig, E. Pignanelli, A. Schütze, « Condition Monitoring of a Complex Hydraulic System
  Using Multivariate Statistics », I2MTC 2015. DOI 10.24432/C5CW21.

Entrée : l'archive brute (non versionnée, téléchargée depuis
  https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip).
Sortie : backend/twin/data/zema_hydraulic_cycles.csv, une ligne par cycle réel de 60 s :
  état des composants (profile.txt) + moyenne de chaque capteur sur le cycle (et max de PS1).

Usage : python -I backend/tools/build_zema_dataset.py <chemin/archive.zip>
"""

from __future__ import annotations

import csv
import io
import sys
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "twin" / "data" / "zema_hydraulic_cycles.csv"
SENSORS = ["PS1", "PS2", "PS3", "EPS1", "FS1", "FS2", "TS1", "TS2", "VS1", "CE", "CP", "SE"]
PROFILE = ["cooler", "valve", "leakage", "accumulator", "stable"]


def _find(z: zipfile.ZipFile, name: str) -> str:
    for n in z.namelist():
        if n.rsplit("/", 1)[-1] == name:
            return n
    raise FileNotFoundError(name)


def _stats(z: zipfile.ZipFile, sensor: str):
    with z.open(_find(z, f"{sensor}.txt")) as f:
        for line in io.TextIOWrapper(f, encoding="ascii"):
            vals = [float(x) for x in line.split()]
            if vals:
                yield sum(vals) / len(vals), max(vals)


def main(archive: str) -> None:
    z = zipfile.ZipFile(archive)
    with z.open(_find(z, "profile.txt")) as f:
        profile = [[float(x) for x in line.split()] for line in io.TextIOWrapper(f, encoding="ascii") if line.strip()]
    columns = {}
    for sensor in SENSORS:
        stats = list(_stats(z, sensor))
        columns[f"{sensor}_mean"] = [round(m, 4) for m, _ in stats]
        if sensor == "PS1":
            columns["PS1_max"] = [round(x, 3) for _, x in stats]
        print(f"{sensor}: {len(stats)} cycles", file=sys.stderr)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["cycle"] + PROFILE + list(columns))
        for i, p in enumerate(profile):
            w.writerow([i] + [int(x) if float(x).is_integer() else x for x in p] + [columns[c][i] for c in columns])
    print(f"écrit : {OUT} ({len(profile)} cycles)", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1])
