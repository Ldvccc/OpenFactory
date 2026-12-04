# hardware/ : badges et voyant andon (Ludo)

Le lien entre les agents et le terrain.

| Appareil | Rôle | Parle à |
| --- | --- | --- |
| Badge opérateur | Affiche ou lit à voix haute la consigne, bouton « terminé » | Service ops des agents (`agents/ops/`, port 8001) |
| Voyant andon (M5Stack) | Couleur de la ligne : vert, orange (décision en attente), rouge (arrêt) | Simulateur (`twin/`) |

## Contrat des badges

Déjà défini dans [`docs/api-agents.md`](../docs/api-agents.md), section 1 :

1. Lire ses consignes : `GET /tasks?status=sent`, filtrer sur son id de badge.
2. Accuser réception : `POST /tasks/{id}/ack`.
3. Bouton « terminé » : `POST /tasks/{id}/done` avec `{"by": "<badge>", "note": "..."}`.

Les badges connus sont listés dans `agents/ops/badges.json` (maintenance, logistique, qualité, production).

## À poser ici

Le firmware ou le script de chaque appareil, avec un `README` : matériel, branchement, comment le flasher.
