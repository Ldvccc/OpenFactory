# site/ : site vitrine OpenFactory

Trois pages, une seule action commerciale. Style inspiré d'Exa : un bleu saturé, des titres à empattement,
des angles droits, aucun scroll sur la page d'accueil.

| Route | Contenu |
| --- | --- |
| `/` | Une phrase, un bouton « Contact sales », un aperçu produit (données de démo étiquetées) |
| `/contact` | Formulaire de demande de démo + « Be the first to join us » |
| `/signin` | Connexion (pas encore branchée : accès sur invitation pendant le pilote) |

## Lancer en local

```bash
cd site
npm install
npm run dev        # http://localhost:3000
```

Build de vérification : `npm run build` (typage + lint inclus via `npm run lint`).

## Choix techniques

- **Next.js 16 + Tailwind 4**, même stack que `frontend/` pour pouvoir partager des composants.
- **Polices embarquées** (`geist`, `@fontsource-variable/newsreader`) : aucun appel à Google Fonts,
  donc le build marche aussi sans VPN en Chine.
- **Formulaire de contact** : Server Action `src/app/contact/actions.ts`, validation côté serveur, anti-robot
  (champ piège), stockage local dans `site/.data/leads.jsonl` (ignoré par git).
  TODO : brancher sur l'API de l'équipe ou un CRM quand le contrat d'API sera écrit.
- **Connexion** : interface seulement. TODO : authentification (voir la future doc sécurité).

## Règles de contenu

- Aucun témoignage, logo client ou chiffre inventé. Les chiffres de l'aperçu viennent du dossier de démo
  du jumeau et sont marqués « Demo data ».
- Deux boutons dans l'en-tête, pas plus : « Sign in » et « Contact sales ».

## Fichiers

```
src/app/page.tsx                 accueil (une seule hauteur d'écran)
src/app/contact/                 page, formulaire client, Server Action
src/app/signin/                  page et formulaire
src/components/                  en-tête, logo, icônes, aperçu produit
src/app/globals.css              tokens de design (couleurs, polices, grille de points)
```
