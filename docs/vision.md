# 01 · Vision : Open Factory

v1.0 · 2026-12-04 · Sacha (rédigé avec Claude)

## En une phrase

Open Factory branche une équipe d'agents OpenClaw sur le jumeau numérique d'une usine : ils simulent avant d'agir, choisissent la solution la moins coûteuse, l'expliquent, et ne demandent l'humain que pour les décisions à risque.

## Le problème

Un jumeau numérique voit chaque panne, puis il attend qu'un humain réagisse. Pendant ce temps, la ligne est arrêtée ou ralentie, et chaque minute d'hésitation coûte.

## La solution

« Ne pas seulement détecter un problème : le comprendre, simuler les solutions, et le résoudre. »

1. Une alarme du jumeau réveille un agent OpenClaw.
2. L'agent lit l'état de l'usine, choisit 2 actions dans un catalogue fermé et les simule sur une copie du jumeau, au même horizon de 60 minutes.
3. Il compare coût et production, recommande une option et justifie son choix avec les chiffres simulés.
4. Risque faible : il applique seul. Risque élevé : l'astreinte valide depuis son téléphone (Feishu) ou depuis l'écran.

## Le cas de démo

Une ligne d'assemblage automobile à 5 postes : magasin pièces → ferrage → peinture → montage → contrôle qualité. Toutes les valeurs (coûts, cadences) sont des paramètres de simulation fictifs.

| Scénario | Ce qui se passe | Ce que ça montre |
| --- | --- | --- |
| Panne du robot de soudure | Arrêt du ferrage ; l'agent compare « réparer » et « mode dégradé » ; validation humaine | Décision chiffrée et humain dans la boucle |
| Rupture de pare-brise | Le montage se bloque ; l'agent réapprovisionne seul et cherche des fournisseurs avec Exa | Autonomie sur les décisions à faible risque |

## Nos 3 niveaux d'ambition

1. **Indispensable** : l'alarme réveille un agent unique (chef d'atelier), qui lit, simule et agit.
2. **Effet jury** : l'astreinte reçoit le diagnostic sur Feishu et valide d'un « OK ».
3. **Si on a le temps** : des sous-agents maintenance, qualité et production, chacun dans sa session.

Bonus prix : recherche Exa, voyant andon physique (M5Stack, ou FoloToy à évaluer).

## Prix visés

1. Demo Award (meilleure démo, scène ClawCon).
2. Exa Special Grand Prize (usage utile d'Exa).
3. M5Stack Award, si le matériel est obtenu vendredi.

## Ce qu'on ne fait pas

- Pas de 3D temps réel : synoptique 2D en SVG.
- Pas de vraies données d'usine : simulation paramétrable, et on le dit.
- Pas d'action libre des agents : uniquement le catalogue du jumeau.
- Pas de chiffre réel d'industrie dans le pitch sans source.

## Échéances

- **Sam. 5 déc. 14:00** : la démo tourne (passage des juges jusqu'à 16:00).
- **Sam. 5 déc. 16:00** : deadline de soumission (objectif : 15:30).
- **Sam. 16:00 → 17:00** : Open Mic, 6 minutes par équipe.
