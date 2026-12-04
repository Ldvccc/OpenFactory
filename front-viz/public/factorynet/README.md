# Référence FactoryNet (données réelles rejouées)

`aursad-screwdriving.json` contient **deux cycles réels** de vissage robotisé (robot UR3e) extraits du
dataset [FactoryNet](https://huggingface.co/datasets/Forgis/FactoryNet), sous-ensemble **AURSAD** :

| Épisode | Étiquette d'origine | Rôle dans l'écran |
| --- | --- | --- |
| `AURSAD_841` | `Normal` | cycle sain |
| `AURSAD_905` | `Damaged screw` | cycle anormal |

- Signaux conservés : `effort_torque_tool` (couple outil, N·m) et `effort_current_1` (courant moteur de
  l'articulation 1, A), sous-échantillonnés à ~240 points.
- Extraction : API `datasets-server.huggingface.co/rows`, sans télécharger le dataset (13,7 Go).
- Licence du sous-ensemble AURSAD : **CC BY 4.0**. Le sous-ensemble voraus-AD (CC BY-NC-SA) n'est
  volontairement pas utilisé.
- Citations : Petersen et al., *FactoryNet*, arXiv:2605.09081 (2026) ; Leporowski et al., *AURSAD:
  Universal Robot Screwdriving Anomaly Detection Dataset* (2021).

**Usage dans l'écran** : référence visuelle affichée dans la fiche des robots de soudage et des
visseuses, toujours étiquetée « FactoryNet · enregistrement réel rejoué ». Ce ne sont pas des mesures
de l'usine simulée et aucune décision de production n'en dépend (voir `docs/BACKEND_NEEDS.md`).
