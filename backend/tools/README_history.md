# build_history_summary.py — résumé de l'historique maintenance

Produit le petit JSON lu par l'agent `of-maintenance`
(`agents/skills/priorisation-maintenance/references/maintenance_history.json`) à partir du dataset
brut d'un an de la ligne.

## Entrée

Le dataset vit dans l'archive **`OpenFactory_MachineHealth_1year.zip`** (hors dépôt, trop
volumineuse pour git). Elle contient :
- `history_1year.csv.gz` : séries 15 min sur un an (variables de procédé par poste) ;
- `context_15min.csv.gz` : contexte par pas de 15 min ;
- `variable_dictionary.json` : description des variables (direction, seuils, nominal).

Dézippe l'archive dans un dossier, puis :

```bash
python backend/tools/build_history_summary.py <dossier_dataset> maintenance_history.json
```

Dépendances : `numpy`, `pandas`.

## Règles respectées (voir l'en-tête du script)

- n'utilise **pas** `scenario_events.csv` (vérité terrain, jamais montrée à l'agent) ;
- n'utilise **pas** `health_pct` (santé latente illustrative) ;
- ne garde que les points où le poste est en marche (`plc_state == running`) pour les alarmes de
  procédé ;
- les variables de sécurité sont comptées à part, jamais assimilées à une alarme de procédé.

## Sortie

Agrégats seulement (pas de données brutes, pas de dates de pannes futures) : réparations de la
ligne, signes avant-coureurs par panne passée, alarmes chroniques, délais médians alerte→critique.
L'historique est **simulé** : il sert d'argument, jamais de prédiction chiffrée.

## Ne pas committer

Le zip et les CSV bruts restent hors dépôt (`.gitignore`). Seul le résumé JSON est versionné, dans
`agents/skills/priorisation-maintenance/references/`.
