"""Prépare l'extrait compact du jeu de données SKAB (Skoltech Anomaly Benchmark).

Source : https://github.com/waico/SKAB (dépôt sous licence GPL-3.0, qui contient les données).
  I. D. Katser, V. O. Kozitsin, « Skoltech Anomaly Benchmark (SKAB) », Kaggle, 2020.
  DOI 10.34740/KAGGLE/DSV/1693952.

Banc d'essai : pompe centrifuge en circuit d'eau fermé (moteur, accéléromètres, débit, pression,
températures), enregistré à 1 Hz. Chaque fichier = une expérience avec une anomalie étiquetée.

Entrée : le dossier `data/` du dépôt SKAB (non versionné ici).
Sortie : backend/twin/data/skab_pump_windows.csv, une ligne par fenêtre de 10 s réelles :
  `exp` (numéro d'expérience), `cycle` (rang de la fenêtre), `anomaly` (part des secondes
  étiquetées anormales) et la moyenne de chaque capteur sur la fenêtre.

On garde les expériences faites dans la même configuration que l'enregistrement de référence
(débit ~125 L/min), pour que le passage du fonctionnement normal à la dégradation reste cohérent :
  0   anomaly-free/anomaly-free.csv  fonctionnement normal (les 60 premières minutes)
  105 other/5.csv   déséquilibre du rotor, apparition brutale
  106 other/6.csv   déséquilibre du rotor, linéaire
  107 other/7.csv   déséquilibre du rotor, en marche
  109 other/9.csv   déséquilibre du rotor, exponentiel
  112 other/12.csv  vidange du réservoir jusqu'à la cavitation
  113 other/13.csv  alimentation diphasique de la pompe (cavitation)
  114 other/14.csv  eau d'alimentation plus chaude
Pour une expérience d'anomalie, on garde 15 fenêtres (2 min 30) avant l'anomalie, puis
l'anomalie jusqu'à sa fin.

Usage : python -I backend/tools/build_skab_dataset.py <chemin/vers/SKAB/data>
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "twin" / "data" / "skab_pump_windows.csv"
WINDOW_S = 10
LEAD_WINDOWS = 15
HEALTHY_WINDOWS = 360  # 60 min réelles
EXPERIMENTS = {
    0: "anomaly-free/anomaly-free.csv",
    105: "other/5.csv",
    106: "other/6.csv",
    107: "other/7.csv",
    109: "other/9.csv",
    112: "other/12.csv",
    113: "other/13.csv",
    114: "other/14.csv",
}
SENSORS = {
    "accel1": "Accelerometer1RMS",
    "accel2": "Accelerometer2RMS",
    "current": "Current",
    "pressure": "Pressure",
    "motor_temp": "Temperature",
    "water_temp": "Thermocouple",
    "voltage": "Voltage",
    "flow": "Volume Flow RateRMS",
}


def _read(path: Path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def _windows(rows: list[dict]) -> list[dict]:
    out = []
    for k in range(0, len(rows) - WINDOW_S + 1, WINDOW_S):
        chunk = rows[k:k + WINDOW_S]
        w = {"anomaly": round(sum(float(r.get("anomaly") or 0) for r in chunk) / len(chunk), 2)}
        for col, src in SENSORS.items():
            w[col] = round(sum(float(r[src]) for r in chunk) / len(chunk), 5)
        out.append(w)
    return out


def main(data_dir: Path) -> None:
    lines = []
    for exp, rel in EXPERIMENTS.items():
        wins = _windows(_read(data_dir / rel))
        if exp == 0:
            keep = wins[:HEALTHY_WINDOWS]
        else:
            bad = [i for i, w in enumerate(wins) if w["anomaly"] >= 0.5]
            if not bad:
                raise SystemExit(f"{rel}: no labelled anomaly")
            keep = wins[max(0, bad[0] - LEAD_WINDOWS):bad[-1] + 1]
        for i, w in enumerate(keep):
            lines.append({"exp": exp, "cycle": i, **w})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=["exp", "cycle", "anomaly", *SENSORS])
        wr.writeheader()
        wr.writerows(lines)
    print(f"{OUT.name}: {len(lines)} windows of {WINDOW_S} s, {len(EXPERIMENTS)} experiments")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
