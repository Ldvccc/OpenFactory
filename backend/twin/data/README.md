# Mesures réelles rejouées par le jumeau

## `zema_hydraulic_cycles.csv`

Extrait compact du jeu de données **« Condition monitoring of hydraulic systems »** (ZeMA,
université de la Sarre), publié sous licence
[Creative Commons Attribution 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

- Source : [UCI Machine Learning Repository, dataset 447](https://archive.ics.uci.edu/dataset/447/condition+monitoring+of+hydraulic+systems)
  et [miroir Zenodo 1323611](https://zenodo.org/records/1323611).
- Citation : N. Helwig, E. Pignanelli, A. Schütze, « Condition Monitoring of a Complex Hydraulic
  System Using Multivariate Statistics », *Proc. I2MTC-2015*, Pise, 2015.
  DOI [10.24432/C5CW21](https://doi.org/10.24432/C5CW21).
- **Modifications** (exigées par la licence) : chaque ligne résume un cycle de charge réel de
  60 s. Elle donne l'état réel des composants (`cooler`, `valve`, `leakage`, `accumulator`,
  `stable`, issus de `profile.txt`) et la moyenne de chaque capteur sur le cycle :
  - pressions `PS1-3` (bar) ;
  - puissance moteur `EPS1` (W) ;
  - débits `FS1-2` (L/min) ;
  - températures `TS1-2` (°C) ;
  - vibration `VS1` (mm/s) ;
  - efficacité et puissance de refroidissement `CE` (%) et `CP` (kW) ;
  - efficacité `SE` (%) ;
  - maximum de `PS1`.

  Les signaux bruts à haute fréquence ne sont pas redistribués.
- Script de reproduction : `backend/tools/build_zema_dataset.py` (à lancer sur l'archive
  d'origine).

Usage dans le jumeau : les capteurs de l'élévateur hydraulique du mariage rejouent ces cycles
(1 cycle réel = 1 minute simulée). Les pannes « données réelles » rejouent les vraies
séquences de dégradation enregistrées (fuite interne de la pompe, usure de la valve, perte de
pression de l'accumulateur, défaillance du refroidisseur). Il s'agit d'un banc d'essai
comparable, pas de l'élévateur d'une usine automobile précise.
