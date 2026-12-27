# La façade : la présentation et l'espace

La page de présentation et l'espace (accueil, marchés, Nord, leçons, stratégies,
entraînement, compte) forment une seule page, sans React : quand on entre, le
téléphone devient l'écran, sans rechargement. Les autres pages du site
(`/cours`, `/actifs`, `/lecon/N`, l'administration, les pages légales) restent
des pages React.

## Les adresses

| Adresse | Ce qu'on y trouve |
|---|---|
| `/` | la présentation |
| `/login`, `/register` | se connecter, créer son compte ; `?suite=regles` dit où aller ensuite |
| `/espace/…` | chez soi : le compte et les prix sont réels |
| `/visite/…` | la visite : le compte de Camille et des prix d'exemple, un ruban le dit en haut |

Ces adresses sont servies par des `route.ts` (`src/facade/serveur.ts`) : du HTML
complet, avec son titre et sa description, que Google lit sans JavaScript. La
liste des adresses et leur traduction sont dans `src/facade/adresses.js`.

## La fabriquer

```bash
cd web/frontend
npm install
npm run dev                          # fabrique la façade, puis lance le site
node scripts/facade.mjs --veille     # la refait à chaque changement
npm run build                        # la fabrique aussi, avant « next build »
```

`scripts/facade.mjs` écrit `public/facade/` et `src/facade/_page.js`. Rien de ce
qu'il fabrique ne s'enregistre dans le dépôt.

La page seule, sans serveur, sert à montrer le site et aux essais :

```bash
python3 scripts/prix.py              # les vrais prix du jeu, dans src/facade/prix/ (jamais enregistrés)
node scripts/facade.mjs --seule seule
python3 -m http.server --directory seule 8000   # puis http://localhost:8000/test.html
```

## Où sont les choses (`src/facade`)

- `page.html`, `style.css`, `app.js` : la présentation, et le passage vers l'espace.
- `nord.js`, `ame.js`, `vie.js`, `pantin.js`, `perso.js` : Nord, ses gestes, son humeur.
- `scene.js`, `decors.js` : la 3D, chargée seulement si l'appareil suit ;
  `scene-plate.js` prend sa place ailleurs.
- `espace/` : les écrans une fois entré. `espace*.css` : leur habillage.
- `donnees/` : ce qui vient du serveur (le compte, les cours, les bougies).
- `polices/` : Red Hat Text et Red Hat Display, avec leur licence libre (`OFL.txt`).

## Ce qui vient tout de suite, ce qui vient à la demande

En entrant, on ne charge que l'accueil et les marchés. Les autres écrans viennent
quand on les demande, ou un peu avant : dès que l'on s'approche d'un bouton qui y
mène, puis tous, au repos, si la connexion le permet.

- La liste est dans `espace/index.js` : `ECRANS` est toujours là, `TARD` vient à la
  demande. Un écran lourd va dans `TARD`, avec son `import('./…')` écrit en toutes
  lettres : c'est ainsi que `facade.mjs` en fait un fichier à part.
- Un écran de `TARD` ne doit pas être importé ailleurs en haut d'un fichier, sinon il
  revient dans le premier chargement. Ce que l'accueil lui emprunte va dans un petit
  module à lui.
- Pendant l'attente, l'écran d'avant reste là. Après une seconde, Nord prévient. Si la
  connexion coupe, il le dit et propose de réessayer.
- `serveur.ts` annonce au navigateur les fichiers de l'adresse demandée
  (`FICHIERS.ecrans`) : ouvrir `/espace/actif/or` ne fait pas d'aller-retour de plus.
- Dans les essais, `nordEssai.tout()` charge tout d'avance. `essais/tard.js` vérifie
  l'attente, la coupure et la touche Retour.

## Les navigateurs un peu anciens, et les pannes

`tete.js` passe avant tout le reste, sur la façade comme sur les pages React.

- Avant iOS 16.4, Safari ne connaît pas le « regard en arrière » des expressions
  régulières (`(?<=…)`, `(?<!…)`). Une seule, écrite en dur, et le fichier entier ne se
  lit plus. `facade.mjs` les écrit donc `RegExp("…")`, et `tete.js` apprend à ces
  téléphones celles qui sont en tête d'expression. Ailleurs dans l'expression, le regard
  est retiré : la recherche devient un peu plus large, sans casser. Une bibliothèque qui en
  écrit une en dur passe par `transpilePackages` (`next.config.js`).
- Les feuilles de style aussi ont besoin d'aide avant 2023 : une case ne connaît pas sa
  largeur (`@container`, `cqi`), deux couleurs ne se mélangent pas (`color-mix`). `app.js`
  charge alors `anciens.js`, qui traduit les mêmes feuilles et mesure chaque case. Rien à
  écrire deux fois : on emploie `@container` avec `min-width` et `max-width` en pixels.
- Une page qui casse le signale à `POST /api/evenements/panne` : l'adresse sans ses grands
  nombres, l'erreur, le genre de navigateur. Jamais le compte. L'équipe les lit dans
  l'administration, « Erreurs du site ». Une erreur attrapée par le code se transmet avec
  `remonter(e)` (`imprevu.js`) ou `signalerPanne(e)` (`lib/panne.ts`).
- `enPhrase(e)` donne la phrase du serveur ou la nôtre, jamais celle du navigateur.
- `essais/anciens.mjs` vérifie les textes : mêmes réponses qu'un navigateur récent, Nord
  comprend toujours le langage parlé, aucun fichier fabriqué ne garde de regard en arrière.
  `essais/anciens-cases.js` compare les mises en page, case par case, sur dix-sept écrans.

## L'affichage simple

Un débutant voit l'affichage simple, les autres l'affichage complet. Chacun
change quand il veut, dans « Mon espace », « Votre confort ». Le choix se lit
avec `epure(c)` et le reste se replie avec `repli(…)`, dans `espace/simple.js`.

La taille du texte se règle au même endroit : normale, grande, très grande. Dans
le style, on écrit des pixels ; `facade.mjs` les transforme pour qu'ils suivent
ce réglage et celui du téléphone. `font-size:14px/*part .4*/` ne prend que
quatre dixièmes de la hausse, là où la place est comptée. `espace-serre.css`
rassemble ce qui change en très grand texte sur un petit téléphone.

## Un calque posé sur la 3D n'est jamais tout à fait opaque

La barre du haut et le ruban de la visite passent sur l'image de Nord. À 100 %
d'opacité, le navigateur saute la part cachée et se trompe de côté : le bas de
l'image disparaît. On s'arrête à 99,4 %.

## Le jeu « Remonter le temps »

On choisit un marché et une année, puis on achète, on vend ou on laisse jouer sa
stratégie, sur les prix qui ont vraiment existé.

- `espace/temps.js` : le jeu. `espace/jouer.js` : l'onglet « S'entraîner ».
- `espace/passe.js` : les marchés du jeu et la lecture des prix. Sur le site, ils
  viennent du serveur (`/api/temps/or`), pour les comptes ouverts.
- Une partie en cours se garde dans le compte (`c.temps.cours`) dès le premier
  ordre, ou après une douzaine de jours. On la retrouve en rechargeant, avec
  Retour, ou par « Reprendre ma partie ». Celle que joue la stratégie se garde
  aussi, sans jamais remplacer une partie à soi.
- `espace/faits.js` : les nouvelles datées. `evenements.md` donne la source de chacune.

## Ce que Nord répond

- `repondreA`, dans `espace/parler.js`, demande dans l'ordre : le résultat du compte
  (`resultat.js`), ce que la personne demande pour elle (`personnel.js`), la cause du
  jour (`pourquoi.js`), les mots (`mots.js`), les ordres (`ordres.js`), le site et les
  lignes de la personne (`guide.js`), les réponses écrites (`nord.js`). Le premier qui
  comprend répond.
- Les réponses de `personnel.js` parlent du compte et ne partent pas au serveur
  (`part: false`). Elles calculent, elles ne choisissent jamais à la place de la
  personne. Leur dessin est dans `personnel-vue.js` ; sans lui, le texte se suffit.
- `comparer.js` et `alerte-carte.js` se chargent à la demande : une comparaison, une
  alerte posée ou à poser.
- L'aide a sa place, à côté du fil ou dans un tiroir (`aide-nord.js`) : jamais dans la
  conversation.
- Une règle qui reconnaît un mot n'a pas forcément compris la question. Nord compte
  donc les mots qu'elle n'explique pas (`jauge`, dans `nord.js`). Aucun ou presque :
  il répond. Quelques-uns : il répond et ajoute « Ce n'était pas votre question ? ».
  Trop : il dit qu'il n'a pas la réponse.
- Avec une clé d'IA sur le serveur, une question où il doute part à l'IA. Si elle ne
  répond pas, la réponse avec réserve reste.
- Une mise en garde (dette, arnaque, code de carte, détresse) passe toujours, sans
  réserve. La page et le serveur (`api/routes/nord.py`) disent la même phrase.
- Une plainte n'est pas un ordre : « mon stop a sauté » n'ouvre aucun réglage.
- Après une nouvelle règle : `essais/questions.js`, `essais/libres.mjs`, `essais/urgences.js`.

## L'essayer

Les essais ouvrent la page seule (`seule/test.html`) dans un navigateur. Les
photos vont dans `essais/vues/`, jamais enregistrées.

```bash
npm install --no-save playwright axe-core && npx playwright install chromium
node essais/essais-temps.js                      # le jeu, au clavier et au doigt
node essais/tard.js 390                          # les écrans qui viennent à la demande, sur une ligne lente
node essais/partie.js an bilan                   # une partie jusqu'au bilan
node essais/partie-gardee.js reprise             # une partie quittée, puis reprise
node essais/details.js blocs journal             # déplacer un bloc, relire son journal
L=390 H=844 node essais/essais-espace.js argent  # un parcours, sur téléphone
node essais/questions.js                         # les réponses de Nord, sans navigateur
node essais/libres.mjs                           # des questions écrites sans connaître ses réponses : il sait, il doute, ou il le dit
node essais/anciens.mjs                          # les iPhone restés avant iOS 16.4, sans navigateur
node essais/abime.mjs                            # un compte aux lignes abîmées, dont les totaux restent des nombres
node essais/risque.mjs                           # « risquer 1 % » : la même somme sur la fiche, dans l'analyse et dans l'ordre avancé
node essais/premier.mjs                          # « 1er janvier » : chaque date en toutes lettres du site
node essais/anciens-cases.js 390 844 brut        # la même mise en page, chez un ancien et chez un récent
node essais/demander.js "c'est quoi un stop"     # une seule question, et sa réponse
node essais/titres.mjs "La Fed baisse ses taux"  # ce que Nord comprend d'un titre
node essais/mesure-titres.mjs titres.txt         # combien de vrais titres il garde, un par ligne
node essais/retouches.js retour note bilan       # la touche Retour, le journal, le bilan
node essais/acces.js 390 844 simple              # l'accessibilité de chaque écran
node essais/textes.js 390 844 130 simple         # les textes coupés, en très grand texte
node essais/serres.js 390 844 130 complet        # les textes tassés dans une colonne étroite
node essais/photos.js 360 740 130 simple         # chaque écran photographié en entier
```
