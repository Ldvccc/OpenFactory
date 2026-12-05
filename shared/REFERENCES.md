# Réalisme des variables : valeurs retenues et sources

Le jumeau reste une simulation de démo, mais ses variables s'appuient autant que possible sur
des repères industriels publics (normes, fiches techniques, littérature technique). Chaque
valeur porte l'un de ces statuts :

- **Sourcée** : appuyée sur une source citée ci-dessous.
- **Plausible** : ordre de grandeur cohérent, mais aucune source fiable n'a été trouvée.
- **Mission** : imposée par la mission, donc conservée telle quelle, car les résultats
  attendus en dépendent (scénarios `wear` et `overload`).

Les valeurs vivent dans `backend/twin/config/variables.json`.

## Équipements de référence et mesures réelles

Chaque machine du jumeau est rattachée à un **équipement de référence du marché**, avec ses
caractéristiques constructeur publiques et leurs sources (`backend/twin/config/equipment.json`,
visibles dans la fiche poste et la page Backend). Exemples :
- presses Schuler MSP-2000 et AIDA ;
- robots ABB IRB 6700 et pinces servo ABB ;
- bols Dürr EcoBell ;
- AMR ABB Flexley Tug T702 ;
- visseuses Atlas Copco Tensor ;
- mesure optique ZEISS et Hexagon ;
- bancs Burke Porter et ROFA.

Les marques sont citées comme références de calibration, pas comme le parc d'une usine précise.

**Mesures réelles rejouées.** Les capteurs de l'élévateur hydraulique du mariage rejouent les
cycles réels du banc hydraulique ZeMA (université de la Sarre, UCI / Zenodo, **CC BY 4.0**) :
- pression, débit, puissance de pompe, température d'huile, efficacité du refroidisseur et
  vibration, à raison d'un cycle réel de 60 s par minute simulée ;
- une panne « données réelles » rejoue une vraie séquence de dégradation enregistrée (fuite
  interne de la pompe, usure de la valve, accumulateur, refroidisseur) ;
- le **débit réel qui chute ralentit l'élévateur**, donc le poste perd de la cadence ; en fin de
  séquence, la pompe lâche et le poste s'arrête, puis la propagation s'applique.

**Calibration sur les mesures réelles** (moyennes par niveau de dégradation, extrait ZeMA) :

| Capteur | Sain | Seuil alerte | Seuil critique | Ce que montrent les données |
|---|---|---|---|---|
| Débit pompe FS1 | 6,71 L/min | < 6,60 | < 6,48 | fuite interne : 6,71 → 6,53 → 6,43 |
| Rendement pompe SE | 59,4 % | < 58,0 | < 56,5 | fuite interne : 59,2 → 57,2 → 55,8 |
| Puissance moteur EPS1 | 2 534 W | > 2 560 | > 2 575 | la pompe force pour compenser la fuite : 2 542 → 2 577 |
| Huile TS1 | 36,3 °C | > 42 | > 50 | refroidisseur défaillant : 35,9 → 45,9 → 52,1 |
| Efficacité refroidisseur CE | 47,6 % | < 35 | < 22 | refroidisseur : 47,5 → 27,4 → 19,8 |
| Vibration VS1 | 0,55 mm/s | > 0,60 | > 0,64 | refroidisseur : 0,55 → 0,61 → 0,65 |

Résultat vérifié par les tests : 8 h de fonctionnement sain réel sans aucune alarme ni
pré-alerte ; fuite pompe et refroidisseur donnent une alerte vers 11 min, une alarme critique
vers 22–26 min et une pré-alerte du moteur de prévision environ 20 min avant la casse. L'usure
de la valve et la perte de pression de l'accumulateur ne laissent presque aucune trace sur les
moyennes de cycle (elles se voient sur la dynamique haute fréquence) : ce sont de vraies
**pannes silencieuses**, utiles pour montrer les limites d'une surveillance par seuils. Le
ralentissement du poste suit le débit réel (−4 % au pire de la fuite), sans amplification.
L'enchaînement des niveaux de dégradation (~35 à 50 min) est accéléré pour la démonstration.

**Pompe de refroidissement du ferrage : banc SKAB** (Skoltech, dépôt sous **GPL-3.0**). Une
pompe centrifuge en circuit fermé, 1 Hz, moyennée sur 10 s (1 fenêtre réelle = 1 minute simulée).
Vibration, courant et température moteur sont les valeurs du banc ; pendant une dégradation, le
débit et la température d'entrée d'eau du jumeau suivent la variation réelle relative.

| Séquence réelle | Ce que montrent les données | Dans le jumeau |
|---|---|---|
| Déséquilibre du rotor (progressif, brutal) | vibration 0,22 → 0,59-0,63 g, débit et courant stables | pré-alerte ~35 min avant la casse |
| Vidange jusqu'à la cavitation | débit 125 → 51 L/min (jusqu'à 16) | débit d'eau sous 3 L/min, eau de sortie > 35 °C, casse |
| Entrée d'air diphasique | débit qui chute par à-coups (jusqu'à 40 L/min) | alarmes de débit répétées, casse |
| Eau d'alimentation plus chaude | +4 °C | dérive sans casse |

**Air comprimé de la peinture : compresseur MetroPT-3** (métro de Porto, UCI, **CC BY 4.0**).
Mesures toutes les 10 s, moyennées sur 10 min ; les fuites sont des pannes documentées par
l'exploitant.

| Capteur | Sain (1er juillet 2020) | Seuils | Fuite progressive (15 juillet) | Fuite brutale (5 juin) |
|---|---|---|---|---|
| Pression TP3 | 9,0-9,1 bar | < 8,3 / < 7,5 | 9,2 puis 6,6 bar | 8,0 bar |
| Temps en charge | 10-30 % | > 60 / > 90 % | 40 → 100 % | 100 % |
| Huile | 63-68 °C | > 78 / > 85 °C | 72 → 88 °C | 76 °C |

Résultat vérifié par les tests : un poste sain complet (480 min) sur les trois jeux réels sans
aucune alarme ni pré-alerte ; fuite progressive : pré-alerte de l'huile environ 80 min avant la
casse, cabine ralentie jusqu'à 44 véh/h quand la pression réelle baisse.

Attribution et modifications : `backend/twin/data/README.md`.

## Conventions industrielles appliquées

| Pratique | Mise en œuvre | Source |
|---|---|---|
| Repères d'instrument | chaque variable a un repère façon ISA-5.1 : lettres de fonction, puis zone, machine et rang (ex. `FT-2301` pour le débit d'eau du ferrage, `TT-2201` pour la température de pince, `HS-1407` pour l'arrêt d'urgence) | convention ISA-5.1 (non vérifiée en ligne) |
| Bande morte d'alarme | retour à la normale seulement après être repassé sous le seuil de : débit 5 %, température 1 %, pression 2 %, autres 2 % ; ajustée au bruit réel si besoin (écart de couple : 8 %) | EEMUA 191, repris dans la pratique ISA-18.2 ([exida](https://www.exida.com/Blog/why-should-i-use-an-alarm-deadband), [ISA](https://blog.isa.org/solve-common-problems-industrial-automation-alarm-systems)) |
| Temporisation de retour | une alarme de dérive n'est résolue qu'après 3 minutes sans anomalie | pratique anti-« chattering » ([Hexagon](https://aliresources.hexagon.com/mining/shut-up-fixing-chattering-and-fleeting-alarms)) |
| Bruit de mesure | gaussien (écart-type = amplitude/2), borné | pratique de modélisation |
| Résolution des capteurs | valeurs arrondies au pas d'affichage : 0,1 °C ; 0,1 L/min ; 0,1 bar ; 0,01 kA ; 1 t ; 0,01 pH… | pratique d'instrumentation |

## Emboutissage

| Variable | Valeur retenue | Statut | Source |
|---|---|---|---|
| Cadence de frappe | 12 coups/min (alerte < 10) | Sourcée | lignes tandem automatisées : 12–15 coups/min, servo : 18–20 ([The Fabricator](https://www.thefabricator.com/thefabricator/article/bending/press-to-press-automated-systems-dissected-for-metal-stampers)) |
| Force de frappe | 1 600 t sur une presse de tête de 2 000 t (alerte 1 800, critique 2 000) | Sourcée | presse de tête ~23 000 kN ([AIDA](https://www.aida-global.com/servo-presses/servo-tandem-lines/)) |
| Vibration du palier | 2,0 mm/s RMS (alerte 4,5, critique 7,1) | Sourcée | zones ISO 10816-3 ; les sources ne s'accordent pas sur la classe exacte ([Vibromera](https://vibromera.eu/bs/glossary/iso-10816-3/), [Fabrico](https://www.fabrico.io/tr/blog/iso-10816-3-vibration-severity/), [Beckhoff](https://infosys.beckhoff.com/content/1033/tf3600_tc3_condition_monitoring/2708344331.html)) |
| Température d'huile | 48 °C (alerte 60, critique 70) | Sourcée | service 43–66 °C ([Mobil](https://www.mobil.com/lubricants/-/media/project/wep/mobil/mobil-row-us-1/new-pdf/hydraulic-system-care-and-maintenance.pdf)), oxydation doublée au-delà de 70 °C ([blog technique](https://industrialmonitordirect.com/blogs/knowledgebase/hydraulic-oil-overheating-root-cause-and-pump-changeover-effect)), seuils liés à la viscosité ([Machinery Lubrication](https://www.machinerylubrication.com/Articles/Print/772?id=772)) |
| Diamètre de bobine | 1 900 mm à 780 mm, puis changement (critique 650, proche du mandrin de 610 mm) | Plausible | ordres de grandeur courants des dérouleurs |
| Coussin de presse, équilibrage, usure d'outil, stock de bobines | inchangés | Plausible | |

## Ferrage (soudage par points)

| Variable | Valeur retenue | Statut | Source |
|---|---|---|---|
| Débit d'eau | 8 L/min (alerte < 5, critique < 3) | Mission, cohérente | TWI : 4 L/min pour la tôle nue fine, 6 L/min et plus pour la tôle revêtue ([TWI](https://www.twi-global.com/technical-knowledge/faqs/faq-how-can-i-minimise-electrode-wear-in-resistance-spot-welding)) |
| Eau en entrée | 20 °C (alerte 25, critique 30) | Sourcée | TWI : entrée ≤ 20 °C |
| Eau en sortie | 25 °C en marche (alerte 30, critique 35) | Sourcée | TWI : sortie ≤ 30 °C. Elle reste sous 30 °C à la minute 10, donc l'alarme imposée de la minute 10 est conservée |
| Courant de soudage | 10 kA (écart 5 % / 10 %) | Mission, cohérente | 5–16 kA selon l'empilage ([brevet US](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12409508)) |
| Effort aux électrodes | 3,7 kN | Sourcée | règle P = 2,45 × t kN, soit 2 × 1,5 mm donne environ 3,7 kN ([Nippon Steel](https://www.nipponsteel.com/en/tech/report/nsc/pdf/n9508.pdf)) |
| Points depuis le rodage | rodage tous les 200 points, 25 points par pince et par véhicule (alerte 220) | Sourcée (exemple) | « every 200 welds » donné en exemple, à valider par une étude de durée de vie ([brevet](https://patents.justia.com/patent/20080237303)) |
| Température de pince, points non conformes | profil 45 → 96 °C, 0,5 → 3,5 % | Mission | dossier de démo |
| Pression de pompe | 4,5 bar avec pulsation de 3 % | Plausible | |

## Peinture

| Variable | Valeur retenue | Statut | Source |
|---|---|---|---|
| Bain de cataphorèse | 30 °C ± 2,5 (critique ± 4) | Sourcée | 28–36 °C ([fiche BASF CathoGuard](https://promo.basf.com/campaign/tasa/fichas-tecnicas/Ficha%20T%c3%a9cnica%20-%20CathoGuard%c2%ae%20580%20e%20800%20RE%20.pdf)), de préférence ≤ 30 °C ([brevet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4575524)) |
| Conductivité du bain | 1 400 µS/cm (écart 15 % / 25 %) | Sourcée | 800–3 000, de préférence 900–1 800 µS/cm ([brevet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4575524)) |
| pH du bain (ajouté) | 6,2 ± 0,3 | Sourcée | 6–6,5 préféré ([brevet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4575524)) |
| Tension du redresseur | 280 V | Sourcée | 120–400 V (BASF), 225–300 V préféré (brevet) |
| Four de cataphorèse (ajouté) | 175 °C ± 5 | Sourcée | environ 340 °F (171 °C) pendant 20 min ([brevet four à convection](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8535054), [Products Finishing](https://pfonline.com/articles/epoxy-ecoat-cure-times)) |
| Four de laque et vernis | 140 °C ± 5 | Sourcée | environ 285 °F (141 °C) pendant 20 min (même brevet) |
| Flux d'air descendant | 0,45 m/s (alerte < 0,35) | Sourcée | 100 ft/min, soit 0,5 m/s ([brevet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6129285), [BodyShop Business](https://www.bodyshopbusiness.com/behind-the-booth-inside-your-spray-booth/)) |
| Humidité cabine | 65 % (alerte 72, critique 78) | Plausible | l'humidité pilote le séchage des hydrobases ([Products Finishing](https://pfonline.com/articles/troubleshooting-the-drying-process)), mais aucune consigne chiffrée trouvée |
| Température cabine, défauts, filtres | inchangés | Plausible | |

## Habillage et mariage

| Variable | Valeur retenue | Statut | Source |
|---|---|---|---|
| Sièges en flux synchrone | stock bord de ligne 25–50 min avec réassort | Plausible | le flux synchrone (JIS) réduit le stock bord de ligne ([Umbrex](https://umbrex.com/resources/umbrex-explainers/automotive-mobility-explainers/jis-sequencing/)), sans durée chiffrée trouvée |
| AGV : charge d'opportunité | charge sous 40 %, arrêt à 92 % | Plausible | déclenchement au planning ou à la tension dans les sources ([MH&L](https://www.mhlnews.com/archive/article/22040355/opportunity-charging-enables-24-7-agvs), [brevet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9325192)) |
| Écart de couple | 1 % (alerte 5, critique 10), résolution 0,01 | Mission, cohérente | précision des visseuses DC : ± 2 à 20 % selon l'outil ([Fastener World](https://www.fastener-world.com/data/pdf_download/FW_195_E_244.pdf)) ; contrôle couple + angle ([Atlas Copco](https://www.atlascopco.com/en-us/itba/expert-hub/articles/torque-and-angle)) |
| Pression hydraulique de l'élévateur | 160 bar | Mission | signature imposée (160 − 35 × usure) |

## Contrôle qualité

| Variable | Valeur retenue | Statut | Source |
|---|---|---|---|
| Écart jeu et affleurement | 0,25 mm (alerte 0,5, hors tolérance ± 0,5 ; critique 0,8) | Sourcée | tolérances OEM typiques ± 0,5 mm, ± 0,6/0,8 mm selon la zone ([fiche ZEISS](https://asset-downloads.zeiss.com/catalogs/download/iqs/7053386c-f0ff-428a-9516-d88ee7960f2c/ZEISS_AIMax_twin_UV_Product_Information_EN.pdf.pdf)), contrôle 100 % en ligne ([Hexagon](https://hexagon.com/products/calipri-cb20)) |
| Conformité au premier passage, échecs d'étanchéité et au banc à rouleaux | inchangés | Plausible | aucune référence publique fiable : la définition varie d'un constructeur à l'autre ([Umbrex](https://umbrex.com/resources/umbrex-explainers/automotive-mobility-explainers/ftq-in-automotive/)) |

## Ce que la mission impose (non modifié)

- **Capacités** (75 / 66 / 63 / 62 / 60 / 66 véh/h), **tampons** et **cadence de 60 véh/h** :
  ils fixent les résultats attendus A/B/C et le x = 7. Ce sont des ordres de grandeur
  cohérents avec une ligne d'assemblage (60 véh/h, soit un temps de cycle de 60 s).
- **Profil du scénario `wear`** (débit, température de pince, courant, points non
  conformes) et **signature de surcadence** du mariage.

## Limites

- Les sources sont des fiches techniques, des brevets, des articles spécialisés et des pages
  de fournisseurs ; les normes elles-mêmes (ISO 10816-3, ISA-18.2, ISA-5.1) n'ont pas été
  consultées dans leur texte intégral.
- Les réglages réels dépendent de chaque constructeur et de chaque équipement : ces valeurs
  sont des repères de démo, pas des consignes d'usine.
