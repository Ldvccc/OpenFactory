"""Prépare l'extrait compact du jeu de données MetroPT-3 (unité de production d'air comprimé).

Source : UCI Machine Learning Repository, dataset 791, licence CC BY 4.0.
  N. Davari, B. Veloso, R. Ribeiro, J. Gama, « MetroPT-3 Dataset », UCI, 2021.
  DOI 10.24432/C5VW3R. Article : Davari et al., « Predictive maintenance based on anomaly detection
  using deep learning for air production unit in the railway industry », IEEE DSAA 2021.

Compresseur d'air d'une rame de métro (Porto), capteurs analogiques et numériques, février à
août 2020. Les pannes (fuites d'air) sont documentées par l'exploitant sur la page du jeu.

Entrée : l'archive brute (non versionnée), lue sans extraction :
  https://archive.ics.uci.edu/static/public/791/metropt+3+dataset.zip
Sortie : backend/twin/data/metropt_air_windows.csv, une ligne par fenêtre de 10 min réelles :
  `seq` (0 normal, 1 fuite progressive, 2 fuite brutale), `cycle`, `date` (AAAAMMJJ), `hhmm`,
  et la moyenne de chaque capteur sur la fenêtre :
  - pressions `TP2` (compresseur), `TP3` (panneau pneumatique), `Reservoirs` (bar) ;
  - température d'huile `Oil_temperature` (°C), courant moteur `Motor_current` (A) ;
  - `load_pct` : part du temps en charge (signal `DV_eletric`, en %) ;
  - `LPS_pct` : part du temps sous 7 bar (pressostat basse pression, en %).

Fenêtres gardées :
  0  2020-07-01 00:00 → 23:50  fonctionnement normal (charge ~12 %)
  1  2020-07-15 05:00 → 18:50  fuite d'air, panne documentée n°4 (15/07 14:30-19:00)
  2  2020-06-05 08:00 → 15:50  fuite d'air, panne documentée n°3 (05/06 10:00 → 07/06 14:30)

Usage : python -I backend/tools/build_metropt_dataset.py <chemin/metropt+3+dataset.zip>
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import sys
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "twin" / "data" / "metropt_air_windows.csv"
WINDOW_MIN = 10
SEQUENCES = {
    0: ("2020-07-01T00:00", "2020-07-01T23:50"),
    1: ("2020-07-15T05:00", "2020-07-15T18:50"),
    2: ("2020-06-05T08:00", "2020-06-05T15:50"),
}
MEANS = ["TP2", "TP3", "Reservoirs", "Oil_temperature", "Motor_current"]


def _window(ts: dt.datetime) -> dt.datetime:
    return ts.replace(minute=ts.minute - ts.minute % WINDOW_MIN, second=0, microsecond=0)


def main(zip_path: Path) -> None:
    bounds = {k: (dt.datetime.fromisoformat(a), dt.datetime.fromisoformat(b)) for k, (a, b) in SEQUENCES.items()}
    acc: dict[tuple[int, dt.datetime], list[float]] = {}
    with zipfile.ZipFile(zip_path) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        with z.open(name) as f:
            for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")):
                w = _window(dt.datetime.fromisoformat(r["timestamp"]))
                for seq, (a, b) in bounds.items():
                    if a <= w <= b:
                        s = acc.setdefault((seq, w), [0.0] * (len(MEANS) + 3))
                        for i, c in enumerate(MEANS):
                            s[i] += float(r[c])
                        s[len(MEANS)] += float(r["DV_eletric"])
                        s[len(MEANS) + 1] += float(r["LPS"])
                        s[len(MEANS) + 2] += 1
    rows = []
    for seq in SEQUENCES:
        wins = sorted(w for (s, w) in acc if s == seq)
        for i, w in enumerate(wins):
            s = acc[(seq, w)]
            n = s[-1]
            row = {"seq": seq, "cycle": i, "date": int(w.strftime("%Y%m%d")), "hhmm": int(w.strftime("%H%M"))}
            row.update({c: round(s[k] / n, 3) for k, c in enumerate(MEANS)})
            row["load_pct"] = round(100 * s[len(MEANS)] / n, 1)
            row["LPS_pct"] = round(100 * s[len(MEANS) + 1] / n, 1)
            rows.append(row)
        expected = int((bounds[seq][1] - bounds[seq][0]).total_seconds() // (60 * WINDOW_MIN)) + 1
        if len(wins) != expected:
            print(f"warning: sequence {seq}: {len(wins)} windows of {expected} (gaps in the recording)", file=sys.stderr)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=list(rows[0]))
        wr.writeheader()
        wr.writerows(rows)
    print(f"{OUT.name}: {len(rows)} windows of {WINDOW_MIN} min, {len(SEQUENCES)} sequences")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
