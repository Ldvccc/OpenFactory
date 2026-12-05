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

## `skab_pump_windows.csv`

Extrait compact du **Skoltech Anomaly Benchmark (SKAB)** : banc d'essai d'une pompe centrifuge en
circuit d'eau fermé (Skolkovo Institute of Science and Technology).

- Source : [github.com/waico/SKAB](https://github.com/waico/SKAB).
- **Licence** : le dépôt SKAB, données comprises, est publié sous
  [GNU GPL v3](https://www.gnu.org/licenses/gpl-3.0.html). Ce fichier, dérivé de ces données, reste
  sous **GPL-3.0** ; il est distribué à côté du jumeau comme une œuvre séparée (agrégat), qui le lit
  comme une donnée. Pour s'en passer : supprimer le fichier, le jumeau garde son modèle de pompe.
- Citation : I. D. Katser, V. O. Kozitsin, « Skoltech Anomaly Benchmark (SKAB) », Kaggle, 2020.
  DOI [10.34740/KAGGLE/DSV/1693952](https://doi.org/10.34740/KAGGLE/DSV/1693952).
- **Modifications** : les mesures à 1 Hz sont moyennées par fenêtres de 10 s (`anomaly` = part des
  secondes étiquetées anormales). On garde l'heure de fonctionnement normal du fichier
  `anomaly-free` et, pour 7 expériences faites dans la même configuration de banc (débit ~125 L/min),
  2 min 30 avant l'anomalie puis l'anomalie jusqu'à sa fin :
  déséquilibre du rotor (progressif `109`, brutal `105`, linéaire `106`, en marche `107`),
  vidange jusqu'à la cavitation (`112`), entrée d'air diphasique (`113`), eau plus chaude (`114`).
  Colonnes : vibrations `accel1`/`accel2` (g RMS), courant `current` (A), pression `pressure`
  (bar), température du moteur `motor_temp` et de l'eau `water_temp` (°C), tension `voltage` (V),
  débit `flow` (L/min).
- Script de reproduction : `backend/tools/build_skab_dataset.py` (à lancer sur le dossier `data/`
  du dépôt SKAB).

Usage dans le jumeau : la pompe de refroidissement du ferrage rejoue ces fenêtres (1 fenêtre réelle
= 1 minute simulée) sur ses capteurs de vibration, de courant et de température moteur. Pendant une
dégradation, le débit d'eau et la température d'entrée du jumeau suivent la variation réelle
relative au début de la séquence. Le banc a été remis en état après chaque essai : la casse en fin
de séquence (perte du refroidissement) est une hypothèse du jumeau. Banc comparable, pas la pompe
d'une usine précise.

## `metropt_air_windows.csv`

Extrait compact du jeu de données **MetroPT-3** : unité de production d'air comprimé d'une rame de
métro (Porto), février à août 2020.

- Source : [UCI Machine Learning Repository, dataset 791](https://archive.ics.uci.edu/dataset/791/metropt+3+dataset).
- Licence : [Creative Commons Attribution 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- Citation : N. Davari, B. Veloso, R. Ribeiro, J. Gama, « MetroPT-3 Dataset », UCI Machine Learning
  Repository, 2021. DOI [10.24432/C5VW3R](https://doi.org/10.24432/C5VW3R). Article : Davari et al.,
  « Predictive maintenance based on anomaly detection using deep learning for air production unit
  in the railway industry », IEEE DSAA 2021.
- **Modifications** (exigées par la licence) : les mesures (une toutes les 10 s) sont moyennées par
  fenêtres de 10 min. Trois périodes sont gardées : une journée normale (1er juillet 2020) et deux
  fuites d'air documentées par l'exploitant, progressive (15 juillet 2020, 05:00-18:50) et brutale
  (5 juin 2020, 08:00-15:50). Colonnes : pressions `TP2`, `TP3`, `Reservoirs` (bar), température
  d'huile `Oil_temperature` (°C), courant moteur `Motor_current` (A), part du temps en charge
  `load_pct` (signal `DV_eletric`, %) et sous 7 bar `LPS_pct` (%).
- Script de reproduction : `backend/tools/build_metropt_dataset.py` (lit l'archive d'origine sans
  l'extraire).

Usage dans le jumeau : l'air comprimé des cabines de peinture rejoue ces fenêtres (1 fenêtre réelle
= 1 minute simulée) : pression, charge du compresseur, huile, courant. Quand la pression réelle
baisse, la cabine ralentit (pulvérisateurs hors spécification). La fuite progressive finit en casse
(hypothèse du jumeau) ; la fuite brutale laisse le compresseur à 100 % jusqu'à la maintenance.
Équipement comparable, pas le compresseur d'une usine automobile précise.
