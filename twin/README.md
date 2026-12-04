# twin/ : le simulateur (Ludo)

Source de vérité de l'usine : état de la ligne, incidents, simulation des actions, décisions.
Python, FastAPI, port 8000.

## À poser ici

- Le code du simulateur (base possible : le starter `twin-hack.zip` du Drive, déjà testé).
- `requirements.txt` ou `pyproject.toml`, et un `.env.example` sans valeur secrète.
- Le contrat de l'API dans `docs/api-twin.md`.

## Ce que les autres attendent du simulateur

| Consommateur | Besoin |
| --- | --- |
| Web app | `GET /state`, `GET /events`, valider ou rejeter une décision |
| Agents | `GET /state`, `GET /actions`, `POST /simulate`, `POST /decisions`, `POST /agents/log` |
| Agents | Webhook vers OpenClaw à chaque incident, avec une clé `Idempotency-Key` **unique par démo** (voir `docs/api-agents.md`, section 4) |

## Lancer (une fois le code posé)

```bash
cd twin
uv venv && uv pip install -r requirements.txt
uv run uvicorn app.main:app --env-file .env --port 8000
```
