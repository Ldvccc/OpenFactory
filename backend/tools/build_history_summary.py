"""Résume l'historique d'un an d'OpenFactory en un petit JSON lisible par l'agent de priorisation.

Usage : python build_history_summary.py <dossier_dataset> <sortie.json>

Règles du README respectées :
- n'utilise PAS scenario_events.csv (vérité terrain, ne doit pas être montrée à l'agent) ;
- n'utilise PAS health_pct (santé latente illustrative) ;
- ne garde que les points où le poste est en marche (plc_state == running) pour les alarmes de procédé ;
- les variables de sécurité sont comptées à part et jamais assimilées à une alarme de procédé.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

STEP_MIN = 15
MERGE_GAP_ROWS = 8      # deux dépassements séparés de moins de 2 h de marche = même épisode
MIN_EPISODE_ROWS = 2    # un épisode "significatif" dure au moins 30 min de marche
LOOKBACK_DAYS = 21      # on cherche les signes avant-coureurs dans les 21 jours avant une réparation
CHRONIC_EPISODES = 50   # plus de 50 épisodes/an = alarme chronique (logistique, qualité, bruit), pas une signature de panne
STATIONS = ["stamp", "weld", "paint", "trim", "marry", "qc"]


def level(values, v):
    """0 = normal, 1 = alerte, 2 = critique (règles de comparaison du README)."""
    d, w, c, nom = v["direction"], v["warn"], v["crit"], v["nominal"]
    x = values.astype(float)
    if d == "above":
        lv = np.where(x >= c, 2, np.where(x >= w, 1, 0))
    elif d == "below":
        lv = np.where(x <= c, 2, np.where(x <= w, 1, 0))
    elif d == "deviation_abs":
        dev = np.abs(x - nom)
        lv = np.where(dev >= c, 2, np.where(dev >= w, 1, 0))
    elif d == "deviation_pct":
        dev = 100 * np.abs(x - nom) / abs(nom)
        lv = np.where(dev >= c, 2, np.where(dev >= w, 1, 0))
    else:
        return None
    lv = lv.astype(float)
    lv[np.isnan(x)] = np.nan
    return lv


def episodes(ts, lv):
    """Épisodes sur la série des points en marche (ts, lv déjà filtrés)."""
    idx = np.where(lv >= 1)[0]
    if len(idx) == 0:
        return []
    groups, cur = [], [idx[0]]
    for i in idx[1:]:
        if i - cur[-1] <= MERGE_GAP_ROWS:
            cur.append(i)
        else:
            groups.append(cur)
            cur = [i]
    groups.append(cur)
    out = []
    for g in groups:
        a, b = g[0], g[-1]
        seg = lv[a:b + 1]
        crit_pos = np.where(seg >= 2)[0]
        out.append({
            "start": ts[a],
            "end": ts[b],
            "rows_in_alarm": len(g),
            "running_hours_span": (b - a + 1) * STEP_MIN / 60,
            "reached_crit": len(crit_pos) > 0,
            "first_crit": ts[a + crit_pos[0]] if len(crit_pos) else None,
            "running_hours_to_crit": (crit_pos[0] * STEP_MIN / 60) if len(crit_pos) else None,
        })
    return out


def runs(mask, ts):
    """Plages contiguës où mask est vrai -> liste (début, fin, nb de pas)."""
    out, start, n = [], None, 0
    for i, m in enumerate(mask):
        if m and start is None:
            start, n = i, 1
        elif m:
            n += 1
        elif start is not None:
            out.append((ts[start], ts[i - 1], n))
            start = None
    if start is not None:
        out.append((ts[start], ts[len(mask) - 1], n))
    return out


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(float(np.median(xs)), 1) if xs else None


def main(src, dst):
    src = Path(src)
    h = pd.read_csv(src / "history_1year.csv.gz", parse_dates=["timestamp_utc"])
    ts_all = h["timestamp_utc"].to_numpy()
    vdict = json.loads((src / "variable_dictionary.json").read_text(encoding="utf-8"))
    labels = {v["variable_id"]: v for v in vdict}

    ctx = pd.read_csv(src / "context_15min.csv.gz", parse_dates=["timestamp_utc"])
    sched = h[["timestamp_utc"]].merge(ctx, on="timestamp_utc", how="left")["scheduled"].fillna(False).astype(bool).to_numpy()
    rate = h[["timestamp_utc"]].merge(ctx, on="timestamp_utc", how="left")["simulated_line_rate_vph"].to_numpy()

    # --- Arrêts poste (réparation, maintenance) -------------------------------------
    station_repairs = {}
    for s in STATIONS:
        st = h[f"{s}.plc_state"].to_numpy()
        reps = runs(st == "repair", ts_all)
        station_repairs[s] = reps

    any_repair = np.zeros(len(h), dtype=bool)
    for s_ in STATIONS:
        any_repair |= (h[f"{s_}.plc_state"] == "repair").to_numpy()

    # Effet sur la ligne : pendant une réparation, combien d'autres postes tournent encore ?
    line_stop_rows = 0
    for s in STATIONS:
        rep = h[f"{s}.plc_state"] == "repair"
        others = [o for o in STATIONS if o != s]
        still_running = (h.loc[rep, [f"{o}.plc_state" for o in others]] == "running").any(axis=1)
        line_stop_rows += int((~still_running).sum())

    # --- Alarmes de procédé par variable ---------------------------------------------
    variables = {}
    all_eps = {}
    for v in vdict:
        vid = v["variable_id"]
        if v["type"] != "analog" or v.get("safety") or not v.get("direction"):
            continue
        if v.get("warn") is None or v.get("crit") is None or vid.endswith("health_pct"):
            continue
        s = v["station"]
        running = (h[f"{s}.plc_state"] == "running").to_numpy()
        lv = level(h[vid].to_numpy(), v)
        if lv is None:
            continue
        ts = ts_all[running]
        lvr = lv[running]
        eps = episodes(ts, lvr)
        sig = [e for e in eps if e["rows_in_alarm"] >= MIN_EPISODE_ROWS]
        blips = len(eps) - len(sig)
        all_eps[vid] = sig
        if not sig and blips == 0:
            continue
        variables[vid] = {
            "label": v["label"],
            "unit": v["unit"],
            "station": s,
            "machine": v["machine_id"],
            "nominal": v["nominal"],
            "direction": v["direction"],
            "warn": v["warn"],
            "crit": v["crit"],
            "episodes_significatifs": len(sig),
            "depassements_brefs_bruit": blips,
            "episodes_devenus_critiques": sum(e["reached_crit"] for e in sig),
            "chronique": len(sig) > CHRONIC_EPISODES,
            "mediane_heures_marche_alerte_vers_critique": med([e["running_hours_to_crit"] for e in sig]),
            "derniers_episodes": [
                {"debut": str(e["start"])[:16], "fin": str(e["end"])[:16],
                 "critique": bool(e["reached_crit"])} for e in sig[-3:]
            ],
        }

    # --- Signatures des réparations passées --------------------------------------------
    signatures = []
    for st_id in STATIONS:
        for (ra, rb, n) in station_repairs[st_id]:
            prec = []
            for vid, eps in all_eps.items():
                x = variables.get(vid)
                if x is None or x["chronique"] or x["station"] != st_id:
                    continue
                for e in eps:
                    before_d = (ra - e["start"]) / np.timedelta64(1, "D")
                    ended_d = (ra - e["end"]) / np.timedelta64(1, "D")
                    if 0 <= before_d <= LOOKBACK_DAYS and ended_d <= 3:  # 3 j : la réparation peut tomber après un week-end
                        prec.append({
                            "variable": vid,
                            "premiere_alerte_jours_avant": round(float(before_d), 1),
                            "critique_jours_avant": (round(float((ra - e["first_crit"]) / np.timedelta64(1, "D")), 1)
                                                     if e["reached_crit"] and e["first_crit"] <= ra else None),
                        })
                        break
            prec.sort(key=lambda p: -p["premiere_alerte_jours_avant"])
            signatures.append({
                "poste": st_id,
                "debut_reparation": str(ra)[:16],
                "duree_h": n * STEP_MIN / 60,
                "signes_avant_coureurs": prec,
            })

    # --- Sécurité (TOR safety) : comptées à part --------------------------------------
    safety = {}
    for v in vdict:
        if v["type"] == "tor" and v.get("safety"):
            col = h[v["variable_id"]]
            normal = v["normal"]
            bad = (col.astype(str) != str(normal)) & col.notna()
            r = runs(bad.to_numpy(), ts_all)
            if r:
                safety[v["variable_id"]] = {
                    "label": v["label"],
                    "evenements": len(r),
                    "duree_mediane_min": med([n * STEP_MIN for (_, _, n) in r]),
                }

    # --- Résumé par poste --------------------------------------------------------------
    stations = {}
    for s in STATIONS:
        reps = station_repairs[s]
        st = h[f"{s}.plc_state"]
        stations[s] = {
            "reparations": len(reps),
            "mttr_heures": med([n * STEP_MIN / 60 for (_, _, n) in reps]),
            "heures_reparation_total": round(sum(n for (_, _, n) in reps) * STEP_MIN / 60, 1),
            "heures_maintenance_planifiee": round(int((st == "maintenance").sum()) * STEP_MIN / 60, 1),
            "heures_famine": round(int((st == "starved").sum()) * STEP_MIN / 60, 1),
            "heures_saturation": round(int((st == "blocked").sum()) * STEP_MIN / 60, 1),
            "variables_les_plus_alarmantes": sorted(
                [k for k, x in variables.items() if x["station"] == s and x["episodes_significatifs"] > 0],
                key=lambda k: -variables[k]["episodes_significatifs"])[:5],
        }

    out = {
        "_comment": ("Résumé de l'historique simulé OpenFactory (1 an, pas 15 min). Agrégats seulement. "
                     "Pas de dates de pannes futures. Les alarmes de procédé ne sont comptées que poste en marche. "
                     "Historique SIMULÉ : ne pas annoncer de précision prédictive."),
        "periode": [str(ts_all[0])[:16], str(ts_all[-1])[:16]],
        "pas_minutes": STEP_MIN,
        "regles_episode": {
            "fusion_si_ecart_inferieur_a_h_de_marche": MERGE_GAP_ROWS * STEP_MIN / 60,
            "duree_min_episode_significatif_min": MIN_EPISODE_ROWS * STEP_MIN,
        },
        "ligne": {
            "reparations_non_planifiees": sum(len(r) for r in station_repairs.values()),
            "reparations_pendant_heures_de_production": sum(
                1 for reps in station_repairs.values() for (ra, rb, n) in reps
                if sched[np.searchsorted(ts_all, ra)]),
            "heures_de_production_perdues": round(int((any_repair & sched).sum()) * STEP_MIN / 60, 1),
            "cadence_moyenne_vph_en_marche": round(float(np.nanmean(rate[sched & ~any_repair & (rate > 0)])), 1),
            "heures_ligne_arretee_pendant_reparations": round(line_stop_rows * STEP_MIN / 60, 1),
            "remarque": "Dans l'historique, une réparation de poste arrête toute la ligne (pas de vrais tampons modélisés).",
        },
        "postes": stations,
        "pannes_passees": signatures,
        "variables": dict(sorted(variables.items(), key=lambda kv: -kv[1]["episodes_significatifs"])),
        "securite": safety,
    }
    Path(dst).write_text(json.dumps(out, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    print(f"OK -> {dst} ({len(variables)} variables, {len(safety)} variables sécurité)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
