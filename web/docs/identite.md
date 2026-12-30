# L’identité de CaptenTDB

À lire avant de toucher à un écran. Les valeurs vivent dans `frontend/src/styles/` : `capten.css` (jetons, boutons, champs, cartes), `cadre.css` (en-tête, bandeau, feuille, pied, leçons, pages légales), `nord.css` (Nord en relief, et l’aiguille du logo selon le fond). La façade (`/`, `/espace`, `/visite`, `/login`, `/register`) a les mêmes dans `frontend/src/facade/style.css` et `espace.css`. Une valeur qui change ici change là-bas.

## En deux lignes

Une page est peinte de la couleur choisie par la personne. Son titre est posé dessus, puis une grande feuille d’ivoire arrondie porte le contenu. Nord, le petit personnage ambré au foulard, se tient sur le bord de la feuille.

## Les couleurs

| Rôle | Valeur |
| --- | --- |
| Pétrole, pied de page et aplats sombres | `#06282C` |
| Ivoire, la feuille et le texte sur la couleur | `#F5F2EA` |
| Craie, une carte | `#FFFFFF` |
| Corail, ce qui se touche | `#FF6B45` (survol `#FF8A66`), toujours avec de l’encre dessus |
| Braise, le corail quand il écrit | `#A83612` |
| Encre, les titres et le texte | `#062226` ; texte long `#2B4246` ; précision `#455A5D` |
| Hausse et baisse | texte `#0B6B47` et `#B4233A` ; bougies `#1C8A5E` et `#D1435A` |
| Creux dans une carte, choix discret | `#F3EFE4`, `#E9DFCB` |
| Courbes d’un graphique de leçon | bleu `#3B52C1`, rouille `#A83612`, gris `#728588` (le gris est un trait, jamais un mot) |

- Un seul thème, clair.
- Le vert et le rouge disent le sens d’un prix, ou si une réponse est juste. Rien d’autre, et jamais seuls : un signe ou un mot les accompagne.
- Le fond du bandeau suit la couleur du compte (`data-teinte` sur `<html>`) : douze au choix, azur, crypto, nuit, prune, framboise, usa, cacao, or, olive, devises, europe, ardoise. La même liste dans `espace/compte.js`, `lib/teinte.ts`, `cadre.css` et, au serveur, `routes/espace.py` (un essai le vérifie). Un visiteur voit le pétrole. On ne pose jamais une de ces couleurs en dur : `--m0`, `--m1`, `--m2`.
- Contraste 4,5:1 au moins pour tout texte.

## Les lettres

- **Red Hat Display** pour les titres et les grands nombres : 900 (`h1`, `h2`), 800 (`h3`), resserrés de 0,02 à 0,03 em.
- **Red Hat Text** pour le reste : 500, 600 pour ce qui se touche, 700 pour ce qui compte.
- Jamais sous 15 px, sauf les mots posés dans un graphique : 13 px au moins. Texte courant 17 px, leçons 18 px. Tailles en `rem` : la personne peut choisir 115 ou 130 %.
- Pas d’italique, pas de capitales espacées. Les chiffres alignés sont en `tabular-nums`.

## Les formes

- Feuille : 36 px en haut. Carte : 26 px. Encart : 18 ou 22 px. Bouton, pastille, onglet : ronds.
- Pas d’ombre sous une carte ni de contour autour : elle se détache par sa couleur. L’ombre est pour ce qui flotte (volet, barre du bas).
- Une liste est faite de lignes séparées d’un filet, pas de boîtes.
- Un choix dans une liste s’ouvre dans notre propre panneau, jamais dans celui du système.
- Cible de 44 px au moins ; un bouton en fait 50.

## Se repérer

- Au téléphone d’abord : on sait où l’on est, comment revenir, et ce qu’on peut faire, sans défiler.
- Un seul bouton corail par écran : ce que l’on vient y faire. Le reste est plus calme.
- Une chose n’a qu’un nom, partout sur le site. Un bouton dit ce qu’il fait, avec un verbe.
- La flèche ramène à l’écran d’avant. La croix ferme ce qui prend tout l’écran.
- Une rangée de deux à quatre mots pour changer de rubrique, toujours le même dessin.
- Une page longue se coupe en parties qu’on ouvre, pas en texte qu’on fait défiler.

## Le logo

Le C de Capten est l’anneau d’une boussole ; l’aiguille de Nord en sort et donne le cap. Un seul dessin, `src/marque/logo.js` : la façade, les pages, les icônes (`node scripts/logo.mjs`) et le dos du téléphone le prennent là. Le même script écrit les copies de ceux qui ne peuvent pas lire ce fichier : la petite marque des notifications, l’en-tête des e-mails et le logo du serveur. Les images que l’administration fabrique pour TikTok sortent de `web/backend/api/services/planche.py`, avec ce logo, ces polices et de vrais prix.

- Le nom entier dès qu’il a 100 px de large. Le C seul en dessous, dans l’onglet du navigateur, une icône, une photo de profil : 16 px au moins.
- Jamais le C à côté du nom : la lettre serait écrite deux fois.
- Les lettres ont la couleur du texte. L’aiguille : corail `#FF6B45` et ambre `#FFB62E` sur un fond sombre, `#DE421F` et `#F59E1E` sur un fond clair. D’une seule couleur pour une gravure ou un filigrane.
- On ne l’étire pas, on ne l’incline pas, on ne lui ajoute ni ombre ni dégradé. Nord est le personnage du site, pas son logo.

## Nord

Il parle à la première personne, vouvoie, dit quand il ne sait pas, ne dit jamais quoi acheter ou vendre. Ses humeurs : content, salue, pointe, cap, réfléchit, fête, surpris, prudent, triste, dort. Une par écran, choisie pour ce qui se passe. Il est toujours en relief : en 3D dans l’espace et sur la présentation, en image ailleurs (`components/design-system/Nord.tsx`). Les images viennent du même personnage, par `node scripts/nord-images.mjs` : à relancer s’il change, jamais à redessiner à la main. Son foulard prend la couleur de la personne (`--foulard`). Une petite image sert jusqu’à 66 px. Dans le code, les identifiants gardent son ancien nom (`nimbo`) ; personne ne doit le lire à l’écran. À « je trade déjà », il se fait discret. Au téléphone, il ne se pose que là où il a sa place, jamais sur un texte.

## La voix

Français simple, phrases courtes, vouvoiement. Pas d’émoji, pas de tiret cadratin, pas de mot anglais évitable. Apostrophe courbe, espace insécable avant « : ; ? ! % € » (`soigner()` dans `lib/cours/liens.ts`). « 10 000 € », « 1,25 % », « 6 h 10 ». Rien d’inventé : un chiffre absent s’écrit « n.d. ». Pas de slogan, pas de sous-titre qui répète le titre.

## Ce qu’on ne fait pas

Trois cartes identiques en rangée, un filet de couleur à gauche d’un encart, une icône décorative par ligne, un texte gris clair, un dégradé pour faire joli, un compte à rebours, ou une série de jours que l’on a peur de perdre. La question du jour montre la semaine, jamais les jours manqués.

## Avant de livrer un écran

1. Regardé à 390 et à 1280 px, avec un vrai compte de chaque niveau (découverte, bases, « je trade déjà ») et en visiteur si la page est publique.
2. Aucune erreur de console, aucun débordement, axe sans faute, texte à 130 % sans rien couper.
3. Au clavier : tout s’atteint, l’anneau se voit. Avec « réduire les animations » : tout est là, immobile.
