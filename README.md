# OpenFactory

Jumeau numérique d'usine automobile pilotable par un agent OpenClaw (hackathon).

- `backend/` : moteur de simulation et CLI (`python -m twin`), voir [backend/README.md](backend/README.md)
- `shared/API.md` : API HTTP v1 (rôles, routes, flux SSE), à lire avant de brancher un front
- `shared/schema/factory_state.schema.json` : contrat de l'état (v2.0) et `shared/factory_state.example.json`
- `shared/factory_state.json` : export vivant de l'état (non versionné)
- `openclaw/SKILL.md` : procédure de l'agent
