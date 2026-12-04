# 03 · Checklist de configuration IA

v1.0 · 2026-12-04 · Sacha (rédigé avec Claude) · Responsables : Antoine (modèles), Sacha (OpenClaw)

Règle : on vérifie avant de modifier, et chaque modification a un retour arrière. Aucune clé dans ce document : seulement les noms des variables.

## 1. Claude Code — Antoine (et chacun sur son laptop)

- [ ] `claude --version` répond.
- [ ] Authentification Anthropic native OK (une question simple obtient une réponse).
- [ ] **Profil Z.AI séparé et réversible** : ne pas modifier `~/.claude/settings.json` pour tout le monde (le script officiel de Z.AI le modifie). Créer plutôt un petit script `zai-env.sh` qui exporte deux variables dans le terminal courant seulement :
  - `ANTHROPIC_BASE_URL=https://api.z.ai/api/anthropic` (endpoint Claude Code du Coding Plan)
  - `ANTHROPIC_AUTH_TOKEN=<clé Z.AI>` (lue depuis un `.env` local)
  - Retour arrière : fermer le terminal. Les autres terminaux restent sur Anthropic.
- [ ] Attention : une clé **Coding Plan** et une clé **API payée à l'usage** sont différentes et ne marchent pas sur les mêmes endpoints. Vérifier le type des crédits du Startup Program quand ils arrivent.

## 2. OpenClaw — Sacha

- [ ] `openclaw --version` : noter la version. Le plugin Feishu demande 2026.5.29 ou plus.
- [ ] `openclaw gateway status` : le gateway tourne.
- [ ] `openclaw models list` : noter le modèle principal actuel et son fournisseur. **Ne pas le remplacer avant les tests.**
- [ ] `openclaw config validate` passe.
- [ ] Un abonnement Claude pour Claude Code ne fournit pas forcément une clé API pour OpenClaw : vérifier quel fournisseur OpenClaw utilise vraiment.

## 3. Z.AI dans OpenClaw — Antoine avec Sacha

- [ ] `openclaw plugins install @openclaw/zai-provider`
- [ ] Variable `ZAI_API_KEY` dans l'environnement du gateway.
- [ ] Choisir l'endpoint en connaissance de cause, pas au hasard : détection automatique par la clé, ou `openclaw onboard --auth-choice zai-cn` pour la région Chine.
- [ ] `openclaw models list --all --provider zai` : les modèles GLM apparaissent (références du type `zai/glm-…`).
- [ ] Ajouter GLM comme modèle de **secours**, pas comme modèle principal, tant que le comparatif n'est pas fait.
- [ ] Retour arrière : garder une copie de `~/.openclaw/openclaw.json` avant toute modification (`cp openclaw.json openclaw.json.bak`).
- [ ] Risque connu : Z.AI peut limiter temporairement les outils d'agents comme OpenClaw en forte charge, typiquement vers 14:00–18:00 heure de Singapour, soit le créneau des juges samedi.

## 4. Exa — Sacha (déjà configuré : vérifier seulement)

- [ ] `EXA_API_KEY` présente dans l'environnement du gateway (sans afficher sa valeur).
- [ ] Un appel de test à `POST https://api.exa.ai/search` (en-tête `x-api-key`) renvoie des résultats.
- [ ] Skill `exa-search` copié dans le workspace de l'agent (fourni dans le starter).

## 5. Feishu — Sacha (jalon 3, samedi matin)

- [ ] Un compte Feishu disponible pour créer le bot (qui en a un ?).
- [ ] `openclaw channels login --channel feishu`, puis `openclaw gateway restart`.
- [ ] open_id de l'astreinte relevé dans `openclaw logs --follow`.
- [ ] `OPENCLAW_DELIVER_CHANNEL` et `OPENCLAW_DELIVER_TO` remplis dans `twin/.env`.

## 6. Comparatif de modèles — Antoine

Même incident (panne robot, après `/reset`), même prompt, 3 essais par modèle. Ne remplir qu'avec des résultats observés.

| Modèle | Délai jusqu'à la 1re ligne du journal | Appels API valides (sur 3) | Chiffres inventés (oui/non) | Décision correcte (sur 3) | Remarques |
| --- | --- | --- | --- | --- | --- |
| Modèle principal actuel d'OpenClaw | | | | | |
| GLM via Z.AI | | | | | |

## Dépendances et informations manquantes

| Manque | Qui | Bloque quoi | Plan B |
| --- | --- | --- | --- |
| Repo GitHub | Ludo ou Antoine | Travail en branches | Zip du starter dans le Drive en attendant |
| Compte GitHub de Sacha | Sacha | Ses PR seulement | Les autres poussent ; Sacha travaille en local puis rejoint |
| Crédits Z.AI (montant, type de clé, délai) | Antoine | Test de GLM | Rester sur le modèle actuel |
| Modèle principal fiable pour OpenClaw | Sacha + Antoine | Jalon 1 | GLM ou autre fournisseur testé |
| Compte Feishu pour le bot | Sacha | Jalon 3 | Validation par le bouton à l'écran |
| Matériel M5Stack / FoloToy | Ludo | Prix M5Stack | Pas de matériel, démo logicielle |
| Règles de soumission, critères | Sacha | Pitch et livrables | Préparer repo + vidéo + slides par défaut |
