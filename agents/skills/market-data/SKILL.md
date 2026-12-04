---
name: market-data
description: Chercher sur le web avec Exa le prix et la tendance des matières premières (acier, aluminium, verre, caoutchouc...) et des fournisseurs alternatifs, puis les enregistrer dans la base de l'usine.
metadata: {
  "openclaw": {
    "requires": { "bins": ["curl"] },
    "emoji": "📈"
  }
}
---

# Skill market-data

Exa est un moteur de recherche web pour agents. La clé est lue par curl dans un fichier privé
(`-K {{EXA_CURLRC}}`) : ne l'affiche jamais, ne la recopie jamais.

Mêmes règles d'écriture que les autres skills : une seule commande `curl`, pas de `|`, `>`,
`&&` ni `$VARIABLE`, et jamais d'apostrophe droite dans les textes (utilise ’).

## Budget

- 2 recherches Exa maximum par mission, 5 résultats maximum chacune.
- Avant de chercher, lis `GET {{OPS_URL}}/market/prices` : si la matière a déjà une observation
  de moins d'une heure, réutilise-la sans chercher.

## Rechercher

Remplace la requête et la date (aujourd'hui moins 30 jours, format `AAAA-MM-JJ`) :

```bash
curl -s -K {{EXA_CURLRC}} -X POST https://api.exa.ai/search -H 'Content-Type: application/json' -d '{"query":"automotive glass windshield price trend","numResults":5,"type":"auto","startPublishedDate":"2026-11-04","contents":{"highlights":{"numSentences":3,"query":"price per tonne trend"}}}'
```

Requêtes utiles (en anglais, Exa répond mieux) :

| Pièce ou poste du jumeau | Matière | Requête |
| --- | --- | --- |
| ferrage, carrosserie | acier | `hot-rolled steel coil price per tonne` |
| carrosserie, jantes | aluminium | `aluminium LME price per tonne` |
| `pare_brise` | verre | `automotive glass windshield price trend` |
| `roues` | caoutchouc | `natural rubber price per kg` |
| `sieges` | mousse polyuréthane | `polyurethane foam MDI price trend` |
| fournisseur alternatif | — | `automotive <pièce> supplier China` |

## Lire les résultats

Chaque résultat a `url`, `publishedDate`, `title`, `highlights`. Un prix n'est retenu que s'il est
**écrit en toutes lettres** dans un highlight, avec son unité. Sinon `value` vaut `null` et tu
indiques seulement la tendance (`up`, `down`, `stable`, `unknown`).

## Enregistrer (une observation par matière)

Dans l'exemple, `value` est `null` : remplace-le par le nombre lu dans un highlight, s'il existe.

```bash
curl -s -X POST {{OPS_URL}}/market/prices -H 'Content-Type: application/json' -d '{"material":"acier","value":null,"unit":"tonne","currency":"EUR","trend":"stable","source_url":"https://eurometal.net/...","published":"2026-12-03","note":"Prix HRC Europe du Nord stables cette semaine."}'
```

## Écrire dans le journal de l'écran

```bash
curl -s -X POST {{TWIN_URL}}/agents/log -H 'Content-Type: application/json' -d '{"agent":"marché","step":"thinking","text":"Acier HRC : prix stables en Europe du Nord (eurometal.net, 3 déc.)."}'
```

Moins de 25 mots, toujours le nom du site source et la date. N'affirme rien qui ne figure pas
dans les résultats. Ces données donnent du contexte : elles ne remplacent jamais les coûts simulés.
