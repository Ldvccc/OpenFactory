# site/ : site vitrine OpenFactory

Trois pages, fidèles aux maquettes Figma de l'équipe (`docs/design/`) : un bleu saturé, des titres à
empattement, des angles droits, aucun scroll sur la page d'accueil. Textes en français.

| Route | Contenu |
| --- | --- |
| `/` | « Votre usine, connectée. Vos agents, aux commandes. » et l'aperçu du produit (scénario simulé, étiqueté) |
| `/contact` | Formulaire de demande de démo + « Be the first to join us » |
| `/signin` | Connexion e-mail, mot de passe ou SSO. Pas encore branchée : rien ne quitte le navigateur, accès sur invitation |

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

- Aucun témoignage, logo client ou chiffre inventé. L'aperçu produit est marqué « Scénario simulé ».
- Deux boutons dans l'en-tête, pas plus : « Sign in » et « Contact sales » (sur les autres pages : « Retour au site »).

## Fichiers

```
src/app/page.tsx                 accueil (une seule hauteur d'écran)
src/app/contact/                 page, formulaire client, Server Action
src/app/signin/                  page et formulaire
src/components/                  en-tête, logo, icônes, aperçu produit
src/app/globals.css              tokens de design (couleurs, polices, grille de points)
```
