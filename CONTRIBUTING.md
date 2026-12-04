# Contribuer à OpenFactory

Ce guide tient en 5 minutes. Il évite les deux problèmes classiques d'un hackathon :
écraser le travail d'un autre, et pousser des fichiers qui n'ont rien à faire dans git.

## 1. Un dossier = un responsable

| Dossier | Responsable | Branches |
| --- | --- | --- |
| `site/` | Sacha | `feat/site-...` |
| `frontend/` | Matthieu | `feat/front-...` |
| `twin/` | Ludo | `feat/twin-...` |
| `agents/` | Sacha (Marché, CEO), Antoine (Machine) | `feat/agents-...` |
| `hardware/` | Ludo | `feat/hw-...` |
| `data/`, `docs/` | Équipe | `docs/...`, `feat/data-...` |

Tu peux proposer un changement dans le dossier d'un autre, mais c'est lui qui relit et valide la PR.

## 2. Le cycle d'un changement

```bash
git switch main && git pull --rebase origin main      # partir de la dernière version
git switch -c feat/front-panneau-decision              # une branche par sujet
# ... coder, tester ...
git add frontend/                                      # ajouter SON dossier, pas "git add ."
git commit -m "feat(front): panneau de décision A/B/C"
git pull --rebase origin main                          # se remettre à jour avant de pousser
git push -u origin feat/front-panneau-decision
gh pr create --fill                                    # ou le bouton "Compare & pull request" sur GitHub
```

- **Pas de push direct sur `main`.** Toujours une PR, relue par une autre personne.
- **Merge en squash** : un sujet = un commit sur `main`.
- Branche finie et mergée : on la supprime.

## 3. Noms de branches et de commits

- Branches : `feat/<axe>-<sujet>`, `fix/<axe>-<sujet>`, `docs/<sujet>`, `chore/<sujet>`.
- Axes : `site`, `front`, `twin`, `agents`, `hw`, `data`.
- Commits : `feat(front): ...`, `fix(twin): ...`, `docs: ...`, à l'impératif, en anglais ou en français, mais court.

## 4. Ce qui ne va jamais dans git

Le `.gitignore` à la racine bloque déjà l'essentiel, mais vérifie avec `git status` avant chaque commit :

| Interdit | Pourquoi |
| --- | --- |
| `node_modules/`, `.next/`, `*.tsbuildinfo` | Générés par `npm install` et `npm run build`, des milliers de fichiers lourds |
| `.env`, `.env.local` | Peuvent contenir des clés. On commite un `.env.example` avec des valeurs vides |
| `*.sqlite3`, `.data/` | Données locales de test |
| Captures d'écran de sites tiers | Droits d'auteur : les inspirations restent dans le Drive |

Un fichier déjà poussé par erreur : `git rm -r --cached <chemin>`, puis commit. Une **clé** poussée par erreur :
on la révoque tout de suite chez le fournisseur, la supprimer de git ne suffit pas.

## 5. Contrats entre les parties

Les routes qu'une partie appelle chez une autre sont écrites dans `docs/` :

- `docs/api-agents.md` : ce que les agents appellent et exposent.
- Le contrat du simulateur (à écrire par Ludo) : `docs/api-twin.md`.

On ne change une route que par une PR relue par celui qui la fournit **et** celui qui l'appelle.
On n'invente aucune route, action ou valeur : le simulateur est la référence.

## 6. Tags de démo

| Tag | Signification |
| --- | --- |
| `demo-v1` | Boucle de décision complète (panne validée, rupture résolue seule) |
| `demo-v2` | Validation par message (Feishu) et recherche marché |
| `demo-final` | Gel du code, samedi 12:30 : plus que des corrections |

## 7. Outils conseillés

- VS Code : ouvre la racine du dépôt, accepte les extensions recommandées (`.vscode/extensions.json`).
- Python : `uv` (`uv run ...`), formatage `ruff`.
- Web : Node 20+, `npm`, formatage Prettier + ESLint.
