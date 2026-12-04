# mobile-app/ — Badge technicien (webapp mobile)

Mini-serveur **mono-fichier** (`mobile-app.mjs`), **Node 18+**, **zéro dépendance npm**.
Le technicien ouvre une page sur son téléphone (même réseau que l'hôte), voit la consigne émise par
`of-chief` / `of-maintenance`, et répond avec trois gros boutons (**FAIT / EN COURS / PAS FAIT**).

Elle ne parle qu'à l'**API du service ops** (`agents/ops/server.py`, port 8001) : **plus de
`badge_state.json`, plus d'appel à la commande `openclaw`**. Elle peut donc tourner sur n'importe
quel hôte du LAN tant que le service ops est joignable.

## Lancer

```bash
# Prérequis : le service ops tourne (depuis la racine du dépôt)
uv run --env-file agents/ops/.env agents/ops/server.py       # http://127.0.0.1:8001

cd mobile-app
OPS_URL=http://127.0.0.1:8001 BADGE_ID=B-MAINT-1 node mobile-app.mjs
```

Au démarrage, le terminal affiche l'**URL** à ouvrir sur le téléphone (`http://<IP-de-l-hôte>:3000`)
et le **PIN à 6 chiffres**. Le téléphone doit être sur **le même Wi-Fi**. Le PIN est mémorisé par le
navigateur (localStorage) ; il change à chaque démarrage sauf si vous fixez `PIN`.

## Variables d'environnement

| Variable       | Défaut                     | Rôle |
|----------------|----------------------------|------|
| `OPS_URL`      | `http://127.0.0.1:8001`    | Base de l'API ops (badges, tâches) |
| `BADGE_ID`     | `B-MAINT-1`                | Badge de ce technicien (voir `GET /badges`) |
| `PORT`         | `3000`                     | Port d'écoute |
| `HOST`         | `0.0.0.0`                  | Interface d'écoute |
| `JOURNAL_FILE` | `./journal.jsonl`          | Journal local append-only (export CSV) |
| `PIN`          | *(généré aléatoirement)*   | Code d'accès 6 chiffres (optionnel, pour le figer) |

## Ce qu'elle fait

- `GET /api/state` → lit `GET {OPS_URL}/tasks`, filtre sur `BADGE_ID`, trie les tâches actives
  (`sent`/`ack`/`en_cours`) par priorité puis ancienneté : la 1re est la consigne, les suivantes la
  file d'attente. Les champs riches (criticité, cause probable, échéance…) viennent du champ
  `details` de la tâche.
- **EN COURS** → `POST /tasks/{id}/progress` · **FAIT** → `POST /tasks/{id}/done` ·
  **PAS FAIT** → `POST /tasks/{id}/refuse` (réveille `of-chief` pour escalade). Chaque action est
  aussi tracée dans `journal.jsonl` (export CSV).

## Docker

La webapp doit tourner **sur un hôte du LAN** (le téléphone s'y connecte). Si le reste de la stack
est en Docker, pointe simplement `OPS_URL` vers l'hôte du service ops. Elle n'a **aucune** dépendance
locale (ni fichier d'état, ni binaire `openclaw`).

## Hors v1

- Le **chat** technicien↔CEO (texte/voix) n'est pas branché en v1 : la boucle est consigne → statut.
- Le **réordonnancement** de la file par le technicien (« prendre une panne avant la n°1 ») est
  désactivé : l'ordre vient de la priorité calculée par `of-maintenance`. Le service ops n'expose pas
  (encore) de route de réordonnancement.
