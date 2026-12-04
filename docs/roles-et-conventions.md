# 02 · Rôles et conventions

v1.0 · 2026-12-04 · Sacha (rédigé avec Claude)

## Rôles : un domaine = un responsable

Chaque responsable valide les changements de son domaine. Les autres aident, mais ne merge pas dans le dossier d'un autre sans lui.

| Personne | Rôle | Possède (repo) | Livrable fin de vendredi | Aussi |
| --- | --- | --- | --- | --- |
| Sacha | Lead OpenClaw / architecture des agents | `agents/`, `site/` | Un incident résolu de bout en bout par l'agent chef d'atelier | Webhooks, Feishu, Exa, sécurité des actions, pitch |
| Ludo | Lead backend / jumeau numérique | `twin/`, `hardware/` | Jumeau stable, 3 incidents, `/reset` fiable, tests verts | Pont matériel M5Stack / ESP32 au jalon 3 |
| Matthieu | Lead frontend / UI / UX | `frontend/` | Synoptique, KPIs, journal, panneau de décision | Mode présentation plein écran |
| Antoine | Lead outillage IA / modèles | `docs/ai-stack/` | Claude Code et Z.AI configurés, comparatif de modèles rempli | Prompts des agents avec Sacha (Sacha valide), recherche de solutions simples |

## Les outils IA : ne pas confondre les rôles

| Outil | Rôle dans le projet |
| --- | --- |
| Claude (Claude Code) | Copilote de développement : code, debug, documentation |
| OpenClaw | Runtime des agents du produit final (ce que voit le jury) |
| Z.AI / GLM | Fournisseur de modèles, à tester pour OpenClaw et Claude Code |
| Exa | Recherche web pour les agents (déjà configuré) |
| Feishu | Canal de l'astreinte pour les validations |

Règles :

1. Un seul changement de fournisseur de modèle à la fois, testé avant d'être adopté.
2. On ne remplace jamais une intégration qui marche parce qu'un autre modèle « semble meilleur ».
3. Modèle de la démo : celui qui a passé les tests. Un modèle de secours est prêt.
4. Aucune clé API dans le Drive, GitHub ou le frontend. Uniquement dans des fichiers `.env` locaux.

## Conventions

**Documents Drive**

- Nom : `NN_Nom-du-document` (ex. `03_Checklist_Config_IA`).
- En-tête : version · date · auteur.
- Un document à un seul endroit. Un document trouvé ailleurs est déplacé ici.
- Une section par responsable dans les documents partagés, pour éviter les conflits.

**Code (GitHub)**

- `main` lance toujours la démo. Pas de push direct ; une PR relue par une autre personne.
- Branches : `feat/<axe>-<sujet>`, `fix/<axe>-<sujet>`. Axes : `site`, `front`, `twin`, `agents`, `hw`, `data`, `ai`. Détails : `CONTRIBUTING.md`.
- Commits : `feat(twin): ...`, `fix(front): ...`, `docs: ...`.
- `git pull --rebase origin main` avant chaque PR, merge en squash.
- Le contrat d'API (`docs/api.md`) ne change que par une PR relue par Ludo et par celui qui consomme la route.
- On n'invente aucune route, action ou valeur : le jumeau est la référence.

**Tags**

- `demo-v1` : boucle de décision complète (panne validée + rupture auto).
- `demo-v2` : validation par Feishu.
- `demo-final` : gel du code, samedi 12:30.

## Journal des décisions

| Date | Décision | Qui | Pourquoi |
| --- | --- | --- | --- |
| 2026-12-04 | Nom du projet : Open Factory | Équipe | — |
| 2026-12-04 | On part du starter `twin-hack`, on ne reconstruit pas le jumeau | Équipe | Il est testé ; le temps va aux agents et à la démo |
| 2026-12-04 | Niveau 1 = un seul agent chef d'atelier ; sous-agents au niveau 3 | Sacha | Moins risqué, démo montrable à chaque étape |
| 2026-12-04 | Feishu plutôt que Telegram pour l'astreinte | Sacha | Telegram bloqué en Chine sans VPN |
| 2026-12-04 | Modèle de la démo : celui qui passe les tests ; GLM testé comme alternative | Équipe | Z.AI limite parfois les agents aux heures de pointe, qui tombent pendant le passage des juges |
| 2026-12-04 | Drive = documents, GitHub = code | Équipe | Une seule source de vérité par type |
| 2026-12-04 | Structure du dépôt : `site/`, `frontend/`, `twin/`, `agents/`, `hardware/`, `data/`, `docs/` | Sacha | Suit le schéma d'architecture ; un dossier = un responsable |
