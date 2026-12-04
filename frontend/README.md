# frontend/ : la web app (Matthieu)

Vue de l'usine (3D et synoptique), KPIs, décisions à valider, journal des agents.

Le code existe déjà sur la branche `front-end-v1` (dossier `front-viz/`). Pour le ranger ici proprement :

```bash
git switch main && git pull --rebase origin main
git switch -c feat/front-web-app
git checkout origin/front-end-v1 -- front-viz      # récupère uniquement le code source
git mv front-viz/* frontend/ && git mv front-viz/.gitignore frontend/
git status                                          # vérifie : ni .next/ ni node_modules/ ni .env.local
git commit -m "feat(front): web app jumeau (vue 3D, décisions, journal)"
git push -u origin feat/front-web-app && gh pr create --fill
```

## Lancer

```bash
cd frontend
cp .env.local.example .env.local   # NEXT_PUBLIC_TWIN_URL=http://127.0.0.1:8000
npm install
npm run dev -- --port 3001         # le site vitrine utilise déjà le port 3000
```

## Ce que la web app consomme

- API du simulateur : état, incidents, décisions, validation (`docs/api-twin.md`).
- API des agents : tâches des badges, mémoire, scores (`docs/api-agents.md`, port 8001).
- Design : `docs/design/` (maquettes Figma de l'équipe).
