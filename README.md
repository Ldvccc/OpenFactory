# OpenFactory

Jumeau numérique d'usine automobile pilotable par un agent OpenClaw (hackathon).

- `backend/` : moteur de simulation et CLI (`python -m twin`), voir [backend/README.md](backend/README.md)
- `front-viz/` : écran superviseur Next.js (vue 3D, décisions A/B/C, journal des agents), branché sur le jumeau

## Lancer l'ensemble : un seul lien, http://localhost:3000

```bash
docker compose up -d --build                        # jumeau (API interne 8080, Modbus 5020)
cd front-viz && npm ci && npm run dev               # écran : http://localhost:3000
# ou tout en Docker : docker compose --profile front up -d --build
```

Deux pages sur le même lien :
- **`/` Synoptique** : vue 3D / 2D, KPI, décision A/B/C, journal des agents ;
- **`/backend` Backend** : horloge, vitesse, démos, capteurs terrain, simulation, validation,
  toutes les variables par machine avec leurs courbes.

Le serveur Next.js relaie l'API (`/api/v1`) vers le jumeau : le navigateur ne parle qu'au port 3000.
Jetons (une fois) : voir `backend/README.md` (`init-token`, `init-agent-key`).
Pour une démo : page Backend, jeton humain, « Démo wear ».

## Documentation

- `shared/AGENT_INTEGRATION.md` : brancher un agent OpenClaw (serveur MCP, réveil, formats, exemples réels dans `shared/samples/`)
- `shared/REFERENCES.md` : réalisme des variables (valeurs, sources industrielles, statut de chaque valeur)
- `shared/API.md` : API HTTP v1 (rôles, routes, flux SSE, journal JSONL, export CSV), à lire avant de brancher un front
- `shared/schema/factory_state.schema.json` : contrat de l'état (v2.1) et `shared/factory_state.example.json`
- `shared/factory_state.json` : export vivant de l'état (non versionné)
- `openclaw/SKILL.md` : procédure de l'agent
