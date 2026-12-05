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
| `twin/config/archive.json`, `twin/archive.py` | historique d'un an simulé (fiabilité par machine, calendrier, politique de décision) et ses requêtes |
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

## Maîtrise du temps (démo)

**Seulement si un agent est branché** (réveil configuré par `TWIN_WAKE_URL` ou `TWIN_WAKE_CMD`),
l'horloge du service (`web --live`, `run`, API) **se fige automatiquement** quand l'agent est réveillé : alarme, aggravation, casse, verrouillage, garde-fou, demande de
cadence, action en attente. Elle repart à la décision de l'astreinte, ou après
`auto_pause.max_real_s` secondes réelles sans suite (120 s par défaut, `line.json`) ; le délai
d'escalade reprend alors. Une pause posée par l'humain n'est jamais levée automatiquement.
L'humain règle la vitesse à chaud (`POST /api/v1/clock {"speed": 30}`, de 1 à 600).
`TWIN_AUTO_PAUSE` : `auto` (défaut : active seulement si un agent est réveillé), `on` (toujours,
pour tester sans agent) ou `off`. Sans agent, l'usine ne s'arrête donc jamais toute seule.

**Démo vivante** (mode serveur `web --live` uniquement, le CLI et les tests ne changent pas) :
- `TWIN_AUTO_ROLLOVER_S` (défaut `30`) : à la fin du poste (minute 480), le jumeau attend ce nombre de
  secondes réelles puis démarre un nouveau poste (usine neuve, le fil de discussion est conservé).
  `0` = attendre un reset humain, comme avant. Une pause posée par l'humain bloque l'enchaînement.
- `TWIN_AUTO_INCIDENTS` (défaut `0` dans le code, `1` dans `compose.yaml`) : un incident par poste, à une
  minute tirée au hasard : usure du ferrage (`wear`), demande de cadence (`overload`) ou panne d'un poste
  (60 min). Alarmes, réveil des agents et chaîne de maintenance tournent ainsi sans intervention.

À ×60, un poste dure 8 minutes réelles : sans ces deux réglages, l'écran se figeait sur la fin de poste.

Répétition reproductible (usine neuve, vitesse, panne, horloge en marche) :
`POST /api/v1/demo {"scenario": "wear", "speed": 30}`, ou les boutons « Démo » de la console,
ou `python -m twin demo wear --speed 30` en local.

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

### Historique d'un an (mémoire des agents)

Au premier démarrage du conteneur Docker (`TWIN_ARCHIVE_AUTO=1`, posé dans l'image), le jumeau génère en arrière-plan `archive.db` dans son dossier de données :
une année de production rejouée minute par minute (environ 460 postes, pannes, usures, demandes de
cadence, dégradations ZeMA, décisions de l'époque). À la main :
`python -m twin archive-build [--seed 42] [--workers N] [--out chemin]`. Variables :
`TWIN_ARCHIVE` (chemin), `TWIN_ARCHIVE_AUTO=1` (génération automatique au démarrage si absent, activée dans l'image Docker), `TWIN_ARCHIVE_SEED`.
Données simulées, hypothèses dans `twin/config/archive.json`, à remplacer par les données BID.

## Installer le skill dans OpenClaw

L'agent ne touche jamais aux fichiers d'état. Il parle à l'API du conteneur (seule source de
vérité) avec `openclaw/twinctl.py`, à l'aide d'une **clé agent** limitée : lecture,
simulation, proposition, escalade, dialogue, pause de l'horloge.

1. Créer la clé agent (l'humain, une fois) :
   `docker compose run --rm -e TWIN_HUMAN_TOKEN -e TWIN_AGENT_KEY twin init-agent-key`
2. Copier `openclaw/` dans `<workspace>/skills/factory-twin/`, ou l'ajouter à
   `skills.load.extraDirs`.
3. Déclarer l'adresse et la clé dans la configuration OpenClaw :
   ```json5
   { skills: { entries: { "factory-twin": { env: {
       TWIN_URL: "http://127.0.0.1:8080", TWIN_AGENT_KEY: "<clé agent>" } } } } }
   ```
4. `/new` ou `openclaw gateway restart`.

**Ne jamais** donner `TWIN_HUMAN_TOKEN` à OpenClaw : l'API refuse (403) toute validation,
injection, réinitialisation, forçage de capteur ou avance du temps faite avec la clé agent.

## Sécurité : ce qui reste à la charge du déploiement

Une clé agent ne permet pas de contourner la validation humaine par l'API. Mais un agent qui
a accès à Docker, ou au volume `twin-data`, a tous les droits. Ne lui donne ni l'un ni
l'autre ; seule l'URL de l'API suffit. La CLI locale `python -m twin` sert à l'humain et au
développement, sur son propre état (`backend/.twin`).
