# Moteur du jumeau numérique

Python 3.11, bibliothèque standard uniquement (pytest pour les tests). Toutes les valeurs sont
des hypothèses de démo.

```
cd backend
python -m pytest -q tests      # 66 tests
python -m twin --help
```

## Organisation

| Fichier | Rôle |
|---|---|
| `twin/config/line.json` | postes, tampons, cadence, pauses, coûts, escalade, contexte |
| `twin/config/variables.json` | variables analogiques, enum et TOR, seuils, sécurité |
| `twin/config/scenarios.json` | scénarios `wear` et `overload`, profils, options |
| `twin/config/actions.json` | liste fermée d'actions et leurs bornes |
| `twin/line.py` | modèle de flux (famine, blocage, surcadence, usure par charge) |
| `twin/scenarios.py` | dynamique des pannes et options standard |
| `twin/engine.py` | horloge, garde-fous, simulation sur copie, validation humaine |
| `twin/config/plc.json` | verrouillages des automates, réglages Modbus |
| `twin/variables.py` | modèles dynamiques des variables (bruit, charge, thermique, compteur, stock, batterie, cycle) |
| `twin/plc.py` | automate simulé par poste : verrouillages, état, andon, sorties |
| `twin/modbus.py` | serveur Modbus TCP en lecture seule (unités 1-6 = automates, 100 = ligne) |
| `twin/alarms.py` | alarmes et escalade |
| `twin/store.py`, `twin/export.py` | état persisté (`backend/.twin/`), export `shared/factory_state.json` |
| `twin/__main__.py` | CLI appelée par OpenClaw |

## Règles de simulation retenues

- Un tick = 1 minute. Les postes sont mis à jour de l'amont vers l'aval. Les quantités sont décimales.
- Un poste produit au plus `min(R, 120 % du nominal, limite imposée)`. Il est aussi limité
  par son tampon d'entrée et par la place dans son tampon de sortie.
- Pendant une pause, rien n'est produit, rien ne s'use et aucune perte n'est comptée.
  **Les arrêts (casse, réparation) continuent de courir pendant la pause.**
- Écart = véhicules sortis − 60 véh/h hors pauses. Coût = véhicules perdus × 3 000 € + coûts fixes.
- Bruit d'affichage déterministe (graine fixe) sur les variables de priorité 2 uniquement :
  il n'agit jamais sur le flux.

## Démo pas à pas

Terminal **humain** (seul à connaître le jeton) :

```
set TWIN_HUMAN_TOKEN=<jeton-secret>          # PowerShell : $env:TWIN_HUMAN_TOKEN="..."
python -m twin init-token                     # une seule fois : enregistre l'empreinte
python -m twin reset
python -m twin inject wear                    # ou : python -m twin inject overload --x 10
```

Exécuteur temps réel (1 minute simulée par seconde ; il réveille l'agent sur alarme) :

```
python -m twin run --speed 60 --wake-cmd "openclaw system event --mode now --text {message}"
```

Variante par webhook (`hooks.enabled` dans la config OpenClaw) : remplacer `--wake-cmd` par
un script `curl` vers `POST /hooks/wake`. L'exécuteur ne transmet jamais `TWIN_HUMAN_TOKEN*`
à la commande de réveil. Il est conseillé de le lancer dans un terminal sans le jeton.

L'agent lit, simule et propose (voir `openclaw/SKILL.md`). L'astreinte valide depuis son
terminal :

```
python -m twin approve act-001
python -m twin reject act-001 --reason "Je préfère A"
```

## Machines, automates et Modbus

Chaque poste regroupe ses machines : dérouleur, presses et outils ; robots, pinces et circuit
d'eau ; cataphorèse, cabines et four ; etc. Chaque machine a des variables analogiques, enum
et TOR. Les variables bougent selon des modèles déclarés dans `variables.json` (charge,
inertie thermique, compteurs, consommation et réassort, batteries, signaux de cycle).
Ces modèles sont déterministes, sans effet sur le flux, et ne lèvent aucune fausse alarme
sur un poste normal (testé).

Un automate simulé par poste lit les capteurs, applique ses verrouillages (`plc.json`),
puis publie son état (`plc_state`), l'andon, `run_cmd`, `fault` et un battement de vie.
Pour tester un verrouillage :
`python -m twin sensor weld.pump_on false` (jeton humain), ou les boutons « Terrain » de la
page web.

Le serveur Modbus TCP est en lecture seule et écrit en bibliothèque standard :
`python -m twin modbus --port 5020`, ou `web --modbus-port 5020`.
- unités 1 à 6 : un automate par poste ;
- unité 100 : superviseur de ligne ;
- FC1 : sorties de l'automate ;
- FC2 : TOR ;
- FC3 : grandeurs du poste et codes enum ;
- FC4 : analogiques, en float32 big-endian.

`python -m twin modbus-map` ou `GET /api/modbus-map` donne la table d'adresses complète.
Les écritures sont refusées (exception 01) : toute commande passe par le moteur et la
validation humaine.

## Docker et interface web de test

Depuis la racine du dépôt :

```
docker compose up -d --build                                   # http://localhost:8080, Modbus sur localhost:5020
docker compose run --rm -e TWIN_HUMAN_TOKEN twin init-token     # une fois, avec TWIN_HUMAN_TOKEN défini dans ton shell
docker build --target test .                                    # lance les tests dans l'image
docker compose down                                             # arrêt (ajouter -v pour effacer l'état et le jeton)
```

Le conteneur lance `python -m twin web --live` : l'horloge avance de 60 minutes simulées par
minute réelle (`TWIN_SPEED`). La page permet d'avancer le temps, de mettre en pause,
d'injecter `wear` ou `overload`, de simuler, de proposer, puis de valider ou refuser avec le
jeton humain. L'état est stocké dans le volume `twin-data`, et `shared/` reçoit
`factory_state.json`.

Le jeton humain n'est jamais placé dans l'environnement du service : seule son empreinte
est stockée dans le volume. Pour la CLI dans le conteneur :
`docker compose exec twin python -m twin status`. L'astreinte valide avec
`docker compose exec -e TWIN_HUMAN_TOKEN twin python -m twin approve act-001`.
Pour réveiller un OpenClaw qui tourne sur l'hôte :
`TWIN_WAKE_URL=http://host.docker.internal:18789/hooks/wake` et `TWIN_WAKE_TOKEN=<jeton hooks>`.
Rappel : un agent qui a accès à Docker a tous les droits sur le conteneur. Ne lui donne pas
cet accès si le jeton doit rester hors de sa portée.

L'interface est aussi disponible sans Docker : `python -m twin web --live`.

## Installer le skill dans OpenClaw

Ajouter le dépôt aux dossiers de skills (`skills.load.extraDirs`), ou copier `openclaw/`
dans `<workspace>/skills/factory-twin/` en gardant `backend/` à côté
(le skill appelle `{baseDir}/../backend`). Ensuite : `/new` ou `openclaw gateway restart`.

**Ne jamais** déclarer `TWIN_HUMAN_TOKEN` dans `skills.entries.*.env` ni dans l'environnement
du gateway : OpenClaw injecte ces variables dans le processus de l'agent.

## Limite de sécurité connue

Le jeton protège la CLI : sans lui, l'agent ne peut ni approuver, ni rejeter, ni injecter,
ni réinitialiser. En revanche, un agent qui a un shell complet sur la même machine et le même
utilisateur OS pourrait effacer `backend/.twin/human_token.hash` ou modifier l'état
directement. En production, faites tourner le moteur sous un autre utilisateur OS, ou
l'agent dans un sandbox OpenClaw. Vous pouvez aussi restreindre `exec` (mode `allowlist`).
