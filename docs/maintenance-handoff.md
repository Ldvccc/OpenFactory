# Passation — Assistant maintenance (panne → consigne → FAIT → réparation)

Chaîne **automatique** de maintenance branchée sur le jumeau (Ludo), le service ops (agents) et la
webapp technicien. Branche : `feat/maintenance-v5` (basée sur `webapp-v5`).

## Ce qui marche

Panne machine dans le jumeau → le jumeau **réveille `of-chief`** (webhook) → of-chief **délègue le
classement à `of-maintenance`** (lecture seule, score urgence/impact/historique) → of-chief, **seul
écrivain**, crée la/les **consigne(s) dans ops** avec le `fault_id` → la consigne s'affiche sur le
**téléphone** → le technicien fait **EN COURS puis FAIT** → la webapp appelle
`POST /api/v1/faults/{fault_id}/repair` (jeton humain) → **le poste redémarre dans le jumeau** et
repasse au vert sur `/supervision`. L'event `fault_repaired` et la cause confirmée remontent au
journal.

- Plusieurs pannes : of-maintenance rend une file **triée** ; of-chief **dé-doublonne** sur
  `incident_id` / `details.fault_id` (pas de doublon même si of-chief est réveillé plusieurs fois).
- Validation = action **humaine** : le jeton humain du jumeau vit côté serveur (webapp), jamais sur
  le téléphone.

## Lancer de zéro

Prérequis : Docker, `uv`, `node` 18+, OpenClaw (gateway locale), une **clé Anthropic avec crédit**.

1. **Jumeau + front (Docker)** :
   ```bash
   docker compose --profile front up -d --build      # twin → localhost:8080, front → localhost:3000
   ```
2. **Jeton humain du jumeau** (empreinte enregistrée, valeur jamais affichée) :
   ```bash
   docker exec -e TWIN_HUMAN_TOKEN=<jeton> openfactory-twin-1 python -m twin init-token
   ```
3. **Clé agent du jumeau** (pour le MCP) : mettre `TWIN_AGENT_KEY=<clé>` dans `~/.openclaw/.env`, puis
   ```bash
   docker exec -e TWIN_HUMAN_TOKEN=<jeton> -e TWIN_AGENT_KEY=<clé> openfactory-twin-1 python -m twin init-agent-key
   openclaw config patch --file agents/openclaw/twin-mcp.patch.json5   # serveur MCP « twin »
   ```
4. **Réveil du jumeau → of-chief** : dans un `.env` **à la racine** (lu par compose, gitignoré) :
   `TWIN_WAKE_URL=http://host.docker.internal:18789/hooks/wake`, `TWIN_WAKE_TOKEN=<OF_HOOK_TOKEN>`,
   `TWIN_WAKE_AGENT=of-chief`, puis `docker compose --profile front up -d` (recrée le conteneur twin).
5. **Agents OpenClaw** : mettre `EXA_API_KEY=...` dans `~/.openclaw/.env`, puis
   ```bash
   TWIN_URL=http://127.0.0.1:8080 OPS_URL=http://127.0.0.1:8001 agents/scripts/install.sh --apply
   ```
   (crée les 6 agents `of-*`, le webhook, génère `OF_HOOK_TOKEN`, redémarre la gateway).
   Les `of-*` tournent sur `anthropic/claude-sonnet-5-5` → la clé Anthropic doit avoir du crédit.
6. **Service ops** :
   ```bash
   uv run --env-file agents/ops/.env agents/ops/server.py       # localhost:8001
   ```
7. **Webapp technicien** : `cp mobile-app/.env.example mobile-app/.env`, y mettre `TWIN_URL` et
   `TWIN_HUMAN_TOKEN` (le même jeton qu'à l'étape 2), puis `node mobile-app/mobile-app.mjs`
   (affiche l'URL LAN + le PIN).

## Test de démo (pas à pas)

1. Injecter une panne (jeton humain) :
   ```bash
   curl -X POST http://127.0.0.1:8080/api/v1/faults -H "Authorization: Bearer <jeton>" \
        -H 'Content-Type: application/json' -d '{"station":"weld"}'
   ```
2. Attendre **~20–30 s** : la consigne (avec `fault_id`) apparaît dans ops (`GET :8001/tasks`) et sur
   le téléphone.
3. Sur le téléphone : **EN COURS** puis **FAIT**.
4. Vérifier : `weld` repasse `normal`/vert sur `localhost:3000/supervision`, event `fault_repaired`
   dans le jumeau, consigne `done` dans ops.

**Temps de réaction mesuré** : ~**21 s** entre l'injection de la panne et l'arrivée de la consigne
dans ops (panne unique, of-chief → of-maintenance → `POST /tasks`).

## Limites connues

- **`agents/eval/run_scenarios.py` est obsolète** : il vise l'ancien jumeau « starter » (port 8000,
  routes `/incidents`, types `robot_failure/stock_out/quality_drift`) qui n'existe plus dans le backend
  v1. Ne pas s'en servir tel quel pour valider cette chaîne.
- **Langue** : la webapp technicien est en **français**, alors que l'interface v5 (`front-viz`) est en
  **anglais**. À harmoniser si besoin.
- **`score` dans les details** : occasionnellement non recopié par of-chief sous charge (plusieurs
  pannes). Renforcé dans `of-chief/SOUL.md` (reporter `details` en entier), mais le comportement reste
  probabiliste (LLM).
- **Modèle Anthropic** : après un échec de facturation, le profil `anthropic:manual` passe
  « temporarily unavailable » ; un `openclaw gateway restart` lève le blocage une fois le crédit rétabli.
- **CI** : `front-viz` n'est pas couvert par la CI (seuls `site/` et `agents/` le sont) ; le build
  Docker du front sert de validation.
