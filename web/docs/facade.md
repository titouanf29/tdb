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
- Les leçons entières. `scripts/facade.mjs` range chaque leçon (texte, graphiques, cinq
  questions) dans un petit fichier lu à l'ouverture. `espace/figures.js` dessine ; il se
  charge avec la leçon longue seulement. `espace/figures-lecons.js` tient les dessins
  ajoutés, par numéro de leçon et titre de partie : si un titre change dans la leçon, la
  fabrication s'arrête et le dit.
- Ces dessins vivent : ils se tracent quand on arrive dessus, se rejouent, et se
  manipulent. `espace/figures-position.js` lit une position dans un dessin (l'entrée, le
  stop, l'objectif) et calcule sa fin ; il ne touche pas à la page. `espace/figures-vives.js`
  porte les gestes : le stop que l'on tire, l'heure d'une journée, « Oui » ou « Non ». Un
  dessin qui marque un achat et un stop se manipule sans rien écrire de plus ; une échelle
  demande un `curseur`. Avec les animations coupées, tout est là d'emblée.
- La leçon entière s'ouvre sur le geste de la leçon courte (`espace/mains.js`).
- Les couleurs des courbes du trader (`--c-un`, `--vol-monte`…) n'existent que dans ses
  quatre cadres sombres. Ailleurs, c'est la valeur écrite après la virgule qui sert : sans
  elle, la courbe est là mais personne ne la voit.
- Un texte qui contient un dessin se pose avec `poser(el, html)`, jamais avec `typo(html)` :
  `typo` mettrait des espaces fines dans les nombres du dessin.

## Se repérer

Le cadre est le même sur tous les écrans (`espace/index.js`, `espace-cadre.css`).

- Cinq onglets : Accueil, Marchés, Nord, Apprendre, S'entraîner. Au téléphone ils sont en
  bas et n'en partent jamais, sauf dans une leçon, une partie, une séance, la question du
  jour et l'inscription, qui prennent tout l'écran et se ferment par une croix. Cette croix
  fait comme la flèche (`data-retour`) : elle rend l'écran d'où l'on vient, sans laisser
  d'étape en trop derrière elle. Le rond à l'initiale ouvre « Mon espace ».
- Une rangée de deux à quatre mots s'appelle des rubriques, toujours dessinée pareil. Sous
  Marchés : « Actifs », « Scanner », « Actualités » (`RUBRIQUES`). Sur la page d'un actif :
  « Analyse », « Actualités », « Essayer », « À savoir » (`espace/ancres.js`). « S'entraîner »
  ne nomme que l'onglet.
- La page d'un actif, au téléphone, n'ouvre qu'une partie à la fois : celle que l'on a
  choisie se garde tant que l'on reste sur cet actif. Sur un écran large, tout est ouvert et
  la rubrique de ce qu'on lit s'allume. Un lien vers une carte passe par sa rubrique.
- La flèche, en haut à gauche, fait ce que fait la touche Retour : l'écran d'avant, à la
  même hauteur (`ctx.reculer()`). Une flèche posée dans la page porte la classe `retour-p`,
  qui la cache au téléphone : il n'y en a jamais deux.
- Ce qui se joue par-dessus un écran sans changer d'adresse (Nord raconte la courbe, il
  rejoue une stratégie, le graphique en grand, l'accueil que l'on range) s'annonce avec
  `ctx.passer(fin)` : un Retour l'arrête, le suivant quitte la page.
- Un écran qui a quelque chose à retrouver (une ligne ouverte, une liste dépliée) le rend
  dans `laisse()` ; `revenu(x)` le lui redonne quand on y revient.
- Un panneau (`ctx.tiroir`) qui défile garde son titre en haut, sur une bande pleine, avec sa
  croix. Une ligne qui s'ouvre ne fait pas sauter l'écran : `suivre` retient la page,
  `amener` la monte juste ce qu'il faut (`espace/commun.js`).
- Choisir un actif, pour l'acheter, le suivre ou poser une alerte, c'est toujours le même
  panneau : un champ, les actifs du marché, et `parNom` (`espace/recherche.js`) qui comprend une
  faute de frappe ou « le prix de l'or ».
- En descendant sur la page d'un actif, l'en-tête prend son nom, son prix et « Acheter »
  (`ctx.barrer()`). Un petit message (`ctx.dire()`) vient au-dessus des onglets, trois
  secondes, et part avec l'écran.
- Au téléphone, l'accueil se range dans un panneau (`espace/ranger.js`) ; à l'ordinateur, on
  déplace les blocs dans la page. « Mon espace » y mène : il n'y a qu'un endroit où le faire.
- Une chose n'a qu'un nom, partout : « La question du jour », « Vos actualités »,
  « Remonter le temps », « Une séance », « Ma stratégie », « Le score de Nord ».

## Vos actualités

Une seule liste, la plus récente d'abord, choisie selon les actifs de la personne : ce
qu'elle a, ce qu'elle suit, ce dont elle attend un prix (`espace/actualites.js`). L'accueil
en montre trois, la page d'un actif les siennes, « Tout » les montre toutes. On ne parle pas
de ce qui n'y est pas : ni tri montré, ni compteur, ni titre barré.

- Un titre touché : Nord dit ce qui se passe et ce que ça peut changer, avec le journal, le
  jour et le lien (`ouvrirLecture`, dans `espace/presse.js`). Qui trade déjà va droit à
  l'article (`espace/fil.js`).
- Quand on ne sait pas ce qu'une nouvelle change, la ligne se tait.
- Un journal en anglais le dit avant le lien : « en anglais », ou « EN » chez qui trade
  (`enAnglais`, dans `espace/actualites.js`). Un journal de plus dans cette langue s'y ajoute.
- Chez une personne connectée, tout vient de `/api/presse/matin` et `/api/presse/actifs`. En
  visite, ce sont de vrais faits, datés, avec leur source (`espace/nouvelles.js`) : ils ne
  s'inventent pas, et se remplacent quand ils vieillissent.
- « presse/lire/un titre » ouvre la lecture de n'importe quel titre : c'est par là que Nord
  répond à une nouvelle qu'on lui raconte.

## La question du jour

Un fait vrai, sa date, sa source ; qu'a fait le prix ensuite ? La même pour tout le monde,
une par jour (`espace/question.js`, `espace/rendezvous.js`, les faits dans
`espace/journal.js`). Une fois répondu, c'est fini pour aujourd'hui ; « Cinq faits » en
donne d'autres, qui ne comptent pas.

- On garde le jour et la réponse, rien d'autre (`questions`, dans les réglages, soixante au
  plus). Deux appareils réunissent leurs réponses.
- La semaine se montre, jamais les jours manqués ni « jours de suite ».
- Elle est sous le titre de « S'entraîner », et sur l'accueil. Le premier jour, l'accueil ne
  propose qu'une chose, la première leçon ; dès le lendemain, la question y prend sa place,
  même si la personne n'a encore rien fait (`premierJour`, dans `espace/rendezvous.js`).

## S'inscrire, visiter, lire une leçon

- L'inscription (`espace/entree.js`) : ce qui attire, où l'on en est, le compte, les conditions.
  Un écran, une chose à faire, un bouton. « Je ne sais pas encore » choisit l'Europe et reste
  sur place : on voit ce qui a été choisi, et on peut en changer.
- La visite (`espace/visite.js`) vient une seule fois, juste après. Cinq cartes, une par onglet,
  dans l'ordre de la barre. « Suivant » reste sous le même pouce, « Passer » arrête tout. Elle
  éclaire l'onglet et le haut de l'écran, jamais un bloc précis : les écrans peuvent changer
  sans elle.
- Une leçon courte prend tout l'écran et n'a qu'une sortie, la croix (`teteLecon`, dans
  `espace/quiz.js`) : elle ramène là d'où l'on vient (`dOuVient`). « Passer » reste discret tant
  que le geste demandé n'est pas fait ; ensuite le bouton dit « Continuer ».
- Apprendre montre une chose à faire, puis le parcours. Le reste est rangé par thème, replié.
- Le parcours de qui débute est `debut`, dans `mondes.js` : la courbe, puis les bougies, puis le
  reste. Les autres suivent `parcours`. On passe toujours par `leconsDe(c, m)` (`compte.js`), et
  `essais/parcours.mjs` vérifie que chaque marché a ses sept étapes.
- Une leçon courte s'annonce par une seule durée, trois minutes, partout.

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

## Rester souple au téléphone

Un graphique que l'on tire se redessine soixante fois par seconde. Chaque image doit
demander très peu au navigateur.

- `:has()` coûte cher quand sa cible n'a pas de nom. `.carte:has(input:checked) *` oblige
  le navigateur à relire toute la page à chaque trait redessiné. La cible porte donc une
  classe, un identifiant ou un attribut, jamais une simple balise ni `*`. Mieux encore :
  un frère (`input:checked~i`), ou une classe posée par le code. `essais/legers.mjs` refuse le reste.
- Dans `bougies.js`, ce qui se mesure se mesure une fois par vue, pas une fois par nom.
- `essais/souple.js` tire le graphique et compte les éléments relus par image : 150 au
  plus. Ce compte ne dépend pas de la vitesse de l'ordinateur.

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
  écrire deux fois : on emploie `@container` avec `min-width` et `max-width`, en pixels ou en `rem`.
  Un tableau, une ligne de texte prennent des `rem` : à 130 %, ils se resserrent plus tôt.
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

Qui débute lit des mots plutôt que des nombres dans les listes : « Vers la hausse », et le
nombre sur la page de l'actif. Tant qu'il n'a rien acheté, un seul bouton, « Acheter » :
« Vendre » vient avec sa première position. La vente à découvert reste dans l'ordre.

La taille du texte se règle au même endroit : normale, grande, très grande. Dans
le style, on écrit des pixels ; `facade.mjs` les transforme pour qu'ils suivent
ce réglage et celui du téléphone. `font-size:14px/*part .4*/` ne prend que
quatre dixièmes de la hausse, là où la place est comptée. `espace-serre.css`
rassemble ce qui change en très grand texte sur un petit téléphone.

Qui a coupé les animations n'en voit aucune : dans `style.css`, les durées sont à zéro.
Zéro tout court, pas un centième de milliseconde : une transition, même invisible, fait
lire l'ancienne valeur au code qui mesure juste après.

## Le score de Nord

Douze signes, un nombre de 0 à 100 : 0, tous penchent vers la baisse ; 100, tous vers la
hausse. On montre un côté et une force : 32 se lit « 68, vers la baisse ». Il constate, il
ne dit jamais quoi faire.

- Les signes : `api/services/signes.py` sur le serveur, `espace/signes.js` pour la visite.
  `tests/test_signes.py` compare les deux : on ne change pas l'un sans l'autre.
- La règle et les mots : `espace/score-dit.js` et `score-mots.js`. La roue : `score.js`.
  La fiche, le ticket, les listes, l'accueil et Nord passent tous par là : le même actif a
  le même nombre partout. Sous huit signes connus, pas de score.
- Ses raisons se lisent sans rien toucher, dans les trois affichages. Avec les bases, « En
  chiffres » ajoute les moyennes 50 et 200 jours, le RSI et le volume (`cites`, `analyse.js`).
- Ce qu'il vaut est écrit à côté, et vient de `scripts/mesurer_signes.py`. Changer un
  signe, c'est refaire la mesure.
- La note du moteur (`_scoring.py`) est autre chose : elle cherche des prix très écartés
  de leur moyenne. Les deux peuvent se contredire, et la page le dit.

## « Expliquer »

Tout élément qui porte `data-expliquer="rsi"` ouvre un tiroir : d'où vient ce chiffre,
comment le lire, ce qu'il a valu. La touche E fait de même sur une fiche.

- Les phrases sont dans `espace/expliquer-dit.js`, sans écran : `essais/expliquer.mjs` les
  relit toutes. Le tiroir et ses dessins sont dans `expliquer.js`.
- Les nombres viennent de `scripts/mesurer_indicateurs.py`.

## Le graphique

- Deux doigts, la molette ou les boutons agrandissent ; un doigt déplace, un appui long
  lit une bougie. Au clavier : + et -, les flèches, F pour le plein écran, ? pour la liste.
- Fibonacci : `espace/fibo.js` calcule et commente, `fibo-trace.js` dessine et suit le
  doigt. Deux façons de choisir le mouvement : la plage affichée (elle se repose quand on
  glisse ou qu'on zoome) et le dernier mouvement. Les bouts sont toujours de vrais
  retournements, jamais le bord de l'écran ; un bout tiré à la main reste où on l'a mis.
- `scripts/mesurer_fibonacci.py` lit ce même fichier et dit ce que valent ces niveaux.
  Changer la façon de les poser, c'est refaire la mesure. Sa carte dit deux phrases, le reste
  s'ouvre avec « Tous les niveaux ». En grand, le volume et les panneaux du dessous lui
  laissent la place.
- En main (un téléphone, une tablette debout), les outils sont au-dessus du graphique, sous
  les durées ; sur un ordinateur, dessous. C'est `enMain`, dans `espace/pro.js`, et la même
  mesure dans `espace-fibo.css` : les deux changent ensemble. Fibonacci y pose sa rangée
  d'outils (`.fb-haut`) et met sa lecture sous le graphique (`.fb-corps`) : la page ne bouge pas.
- Une courbe qui pose une question (« Où était le plus haut ? ») se dessine avec `franc` : elle
  commence au premier jour de sa fenêtre, sans le bout de la veille, qui fausserait la réponse.
- La légende lit la bougie que l'on touche, sinon la dernière que l'on voit à droite. Au
  téléphone elle tient en deux lignes : `serrer` prend la forme la plus basse. Ce que la
  bougie a fait s'écrit sous la croix ; la variation du jour, seulement en haut de la page.
- L'entrée, le stop et l'objectif restent en vue : une ligne qui porte `garde` ouvre
  l'échelle jusqu'à elle, ou s'écrit au bord, avec son prix et une flèche, quand elle est
  trop loin.
- « Chiffres » ne redit pas le tableau « Indicateurs » : `AU_TABLEAU`, dans `espace/pro.js`.

## Miser sur la baisse

La vente à découvert se fait depuis la fiche, `actif/<id>/ordre/baisse`. Sur le serveur :
`POST /api/espace/decouvert`, `POST /api/espace/racheter`, et `PATCH /api/espace/sorties`
avec `sens: "SHORT"`. Une position garde son sens (`sensDe(p)`, dans `compte.js`) : on peut
en avoir une de chaque côté sur le même actif. Les risques se disent dans
`espace/decouvert.js`, une seule fois, avant l'ordre.

## Le scanner

On dit une durée, deux heures, un marché, un sens ; il passe tout en revue et montre ce
qui sort de l'ordinaire. Adresse : `occasions/<jour|semaine|mois>/<marché>[/hausse|baisse][/8-12]`,
les heures seulement quand ce ne sont pas 8 h et 19 h.

- `scan.js` : la phrase à compléter. La même demande sert sur l'accueil, chez Nord et sur
  l'écran du scanner, et garde ses mots de l'un à l'autre. Dans Marchés, sa porte est la
  rubrique « Scanner », entre « Actifs » et « Actualités ».
- `plage.js` : les heures. Quelles Bourses sont ouvertes, et de combien un prix bouge
  d'ordinaire entre deux heures (les parts viennent de `scripts/mesurer_heures.py`).
  `frise.js` dessine la journée, et ses deux bords se tirent. Les poignées sont sur l'axe des heures :
  elles ne couvrent aucun nom. Un nom plus long que sa barre s'écrit devant elle.
- `occasions-tri.js` range (un seuil par durée, `MINI`, pour que la liste reste courte ; en visite, où
  il n'y a qu'une trentaine d'actifs d'exemple, le premier seuil suffit),
  `occasions-dit.js` parle, `occasions.js` est l'écran, `occasions-carte.js` montre un actif : une
  ligne courte (logo, nom, sens, mouvement, « 2 raisons sur 3 ») qui s'ouvre d'une touche sur
  « Ouvrir la fiche », trois raisons d'une ligne (le prix, l'actualité, le score), puis au moins une
  chose à savoir avant.
- On n'appelle « occasion » que ce qui a au moins deux raisons sur trois (`OCCASION`,
  `occasions-dit.js`). Le reste vient sous « À regarder aussi ». Quand rien n'a deux raisons, le
  titre dit « Rien de net aujourd'hui », et l'écran propose un autre sens, une autre durée ou
  tous les marchés. L'ordre du tri ne change pas.
- Une seule ligne est ouverte à la fois, la première au départ. Au retour d'une fiche, la même
  ligne est ouverte, à la même hauteur. Chez qui trade déjà, au téléphone ou au-delà de cinq
  lignes, le tableau arrive fermé : on compare d'abord.
- Qui trade déjà a un tableau : la colonne « Raisons » (« 2 sur 3 ») y remplace le score, dont la
  roue reste dans le détail, avec une phrase quand il va dans l'autre sens.
- « Vous avez lu une nouvelle ? » est un lien sous le bouton ; il ouvre un panneau (`ctx.tiroir`).
- `scripts/mesurer_occasions.py` et `mesurer_heures.py` rejouent la règle telle qu'elle est
  écrite. Leur résultat est affiché tel quel, même quand il n'est pas flatteur. Changer le
  tri, c'est refaire les mesures.
- `a-l-heure.js` : une position prise pour une journée se referme au plus tard à la fin des
  heures choisies, ou quand sa Bourse ferme. L'ordre porte les heures dans son adresse,
  `actif/btc/ordre/hausse/8-19` ; un interrupteur les enlève. Le serveur garde l'instant sur
  chaque achat (`positions.fin`) et referme au dernier prix lu, stop et objectif d'abord ;
  dans la visite, c'est la page (`compte.js`, `refermerALHeure`). Le stop proposé part de ce
  que le prix bouge d'ordinaire d'ici là, pas d'une position de plusieurs semaines.
- Une position refermée sans la personne (heure, stop, objectif) se dit une fois, à son retour :
  `annoncerVentes` (`espace/index.js`) retient dans le navigateur la dernière déjà dite. Un prix
  dans un avis du serveur passe par `prix_fr` (`routes/_fr.py`) : la monnaie et les décimales de
  l'écran, la livre et non les pence.
- Les nouvelles d'un actif viennent de `/api/presse/actifs` (`services/depeches.py`), par
  douze au plus. Un actif absent de la réponse n'a pas pu être lu ; une liste vide veut dire
  que personne n'en parle : l'écran ne dit pas la même chose dans les deux cas.
- Écrire « hsbc ce matin » ou « la crypto de 22 h à 2 h » marche aussi : `comprendre`
  (`occasions-dit.js`) lit la durée, les heures, le marché, le sens, puis rend ce qui reste
  (`reste`), que l'écran cherche dans les noms. Une journée s'arrête à minuit : après, on le dit.
- Il constate. Jamais « achetez », jamais une promesse, et toujours l'argent fictif.
- Le serveur marque `mince` un actif trop peu échangé : il ne sort pas dans la liste.
- `/scanner` est une autre page, « Scanner à critères » : ses propres filtres, et la note du
  moteur.

## Les listes à choisir

Jamais de `<select>` nu : la liste du système ne ressemble à rien d'ici. `liste(...)`, dans
`espace/choisir.js`, pose un vrai bouton par-dessus le mot, et garde un `<select>` caché qui
porte la valeur et envoie `change`. Sous 820 px, un panneau monte du bas ; au-delà, la liste
s'ouvre sous le bouton. Flèches, Entrée, Échap, première lettre : tout marche au clavier.

Dans les pages React, la même liste est `<Liste nom valeur choix onChange>`, de
`@/components/design-system`. `colonnes={6}` range des nombres comme un petit calendrier.

## Mon espace

Huit sections, à l'adresse `moi/<section>/<ligne>` (`espace/moi.js`). Ce que chacun peut se
choisir est dans `espace/gouts.js` (`PERMIS`), et le serveur garde la même liste
(`_gouts`, dans `api/routes/espace.py`) : un choix ajouté d'un côté s'ajoute de l'autre.

## L'accueil de qui trade déjà

- `espace/poste.js` : les blocs. `instant.js` : les cases « En ce moment », chacune
  mène quelque part. `variations.js` : « Plus fortes variations ».
- En haut, trois chiffres : disponible, gain latent, au stop (`chiffresPoste`). Ce qui est placé
  et ce qui est réalisé se lisent au pied des positions (`comptesPositions`). « Positions » passe
  en tête dès que l'on tient quelque chose (`avecActifs`, dans `compte.js`).
- `GET /api/market/bouge?sur=jour|p5|p21|an` classe le marché sur la séance, une semaine,
  un mois ou un an.
- `table.js` : une colonne peut avoir une largeur (`large`), un groupe (`g`), et sur
  téléphone un chiffre qui passe au-dessus d'elle (`sur`). `apres` met les pastilles sous le
  tableau : sur l'accueil, les lignes d'abord.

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

## Quand les marchés sont ouverts

Les défauts de ces moments-là ne se voient pas le week-end. Avant de toucher à un prix, à
une variation ou à une heure, relire cette liste.

- Un prix arrive avec le jour de sa séance (`a.jour`) et ce que cette séance a déjà fait
  (`a.bougie` : ouverture, plus haut, plus bas, volume). `moteur.js` pose cette bougie sur
  l'année déjà reçue : le plus haut du jour a l'âge du prix, pas celui des bougies.
- Une séance vient d'ouvrir et nos bougies s'arrêtent à la veille : `cours.js` les redemande
  au bout de deux minutes, puis de quatre, de huit. Pendant la première heure, « 1 j » garde
  la dernière heure de la veille.
- Une journée n'est complète qu'après l'enchère de clôture et le retard de sa place.
  `jourComplet` (`lib/seances.ts`) et `en_cours` (`_seances.py`) suivent la même règle. Avant
  cela, le volume et le score lisent la séance d'avant.
- Un classement compare une seule séance. Une ligne restée en arrière, ou en avance, porte
  son jour (`jourAPart`, dans `donnees/tableau.js`). Un nombre à l'écran porte la sienne
  (`data-le`) : `peindre` n'y pose jamais le prix d'une autre séance.
- La variation du jour est celle du prix (`a.v`), partout, même dans une phrase de Nord.
- Le dossier du serveur a quelques minutes. `au-prix.js` ramène au prix du moment ce qui se
  mesure depuis le prix : les écarts, les niveaux, les pivots. Le score, lui, ne bouge pas.
- L'heure d'un actif est celle de sa place, pas de son marché : Lisbonne n'ouvre pas comme
  Oslo. `plagesDe` et `exceptionDe` prennent des places ; `villes.js` reconnaît une ville
  dans une question. Le retard annoncé est celui de `retardAnnonce`, la même table que le serveur.
- « Aujourd'hui » se compte à Paris (`quantieme`), même pour qui vit à La Réunion.
- La taxe d'un achat revendu le jour même est rendue. `taxeDuJour` (`compte.js`) dit quand :
  la fiche, le bon d'ordre et Nord comptent pareil.
- Un classement, une cloche, une horloge restés ouverts se relisent tout seuls. Ce que
  `monter` rend est appelé quand on quitte l'écran : y arrêter chaque minuterie.

## Ce que Nord répond

- `repondreA`, dans `espace/parler.js`, demande dans l'ordre : le résultat du compte
  (`resultat.js`), ce que la personne demande pour elle (`personnel.js`), la cause du
  jour (`pourquoi.js`), les mots (`mots.js`), les ordres (`ordres.js`), le site et les
  lignes de la personne (`guide.js`), les réponses écrites (`nord.js`). Le premier qui
  comprend répond.
- Avant tout cela, et après la prudence : ce que l'on cherche dans le site. « Je suis perdu »,
  « où est le scanner ? », « comment je reviens ? », « j'y comprends rien » : `orienter`, dans
  `guide.js`, dit l'endroit exact et donne trois boutons au plus. Un endroit de plus, ou un
  titre de plus sur l'accueil (« Ça bouge », « Le mot du jour »), c'est une ligne dans
  `ENDROITS`, et son nom dans `LIEUX` (`essais/mots.mjs`). Ces règles prennent la phrase
  entière ou se taisent : « j'ai tout perdu » et « je comprends rien au RSI » ne sont pas pour
  elles. Redemandé dans la même conversation, Nord dit autre chose. Sur la page de
  présentation, `REPERES` (`nord.js`) fait pareil pour qui n'est pas encore entré ; la
  présentation lit aussi les fautes et les raccourcis (`oral.js`, chargé à la première
  question). `REPERES` ne sert jamais dans l'espace : on n'y dit pas « entrez » à quelqu'un qui
  est déjà là.
- Chaque endroit n'a qu'un nom, celui de l'écran : Actualités, Scanner, Remonter le temps, La
  question du jour, Une séance, Ma stratégie, Alerte, Mon espace. Les phrases qui servent aux
  deux côtés sont dans `DIT` (`nord.js`). Un écran change de nom ou de place : relire `DIT`,
  `ENDROITS`, `recherche.js`, `mots.js`, le texte envoyé à l'IA (`CONSIGNE` et `faits`) et
  `guide_site.py`. On ne parle jamais d'actualités triées ou écartées.
- « Ça veut dire quoi, 67 vers la hausse ? » : la réponse redit le nombre (`direNote`, dans
  `nord.js`). Le site n'affiche pas de score sous 50 : à « pourquoi 32 ? », Nord le dit, et
  propose le RSI, l'autre nombre sur 100 de la page d'un actif.
- « J'ai lu une nouvelle » : sans titre, Nord demande de le coller (`sansTitre`, dans
  `parler.js`), et lit la phrase d'après comme un titre, sauf si l'on demande autre chose
  (`estUnTitre`). Avec un titre, il dit ce qu'il touche, dans quel sens et pourquoi
  (`nouvelleLue`, qui interroge `lecteur.js`). Quand il ne sait pas, il le dit.
- « Je veux arrêter », « j'arrive pas à décrocher » : la phrase est reconnue par `ARRETER`
  (`nord.js`), sur la présentation comme dans l'espace, et les deux réponses donnent le
  numéro de Joueurs Info Service. Le garder si l'on change ces textes.
- Les réponses de `personnel.js` parlent du compte et ne partent pas au serveur
  (`part: false`). Elles calculent, elles ne choisissent jamais à la place de la
  personne. Leur dessin est dans `personnel-vue.js` ; sans lui, le texte se suffit.
- Un actif et deux mots suffisent. `court.js` comprend « actu Tesla », « score Apple »,
  « résultats Apple », « l'or est cher ? » : il faut un seul actif, et tout ce qui reste doit
  être un mot attendu, sinon il se tait et la suite cherche. `court-dit.js` répond : des dates
  et des chiffres, jamais un verdict. « RSI Apple », « record du bitcoin », « support de
  l'or » : `chiffre-dit.js` dit le chiffre dans le ton de chacun, avec le petit dessin et
  « Expliquer ce chiffre » (les mêmes que ceux du tiroir). « Et Nvidia ? » refait la demande
  d'avant. `essais/courtes.mjs` recalcule chaque nombre de son côté. `absents.js` : les noms
  souvent demandés que le site n'a pas, et le lien pour les demander ; en ajouter un à la
  liste des actifs suffit, il passe avant. `presse-sur.js` est la liste de ce qui se dit d'un actif,
  la même que celle du scanner : une phrase du site, la source, l'heure, le lien.
- Un calcul demandé se fait : « perdu 30 %, combien pour remonter ? », « 1 000 € d'Apple il y
  a cinq ans ». `calcul.js` lit la phrase, et rien d'autre : il manque un nombre, un nom, ou
  il reste trop de mots inconnus, et la phrase suit son chemin habituel. `calcul-dit.js`
  compte et répond, dans le ton de chacun. `essais/calculs.mjs` refait chaque nombre.
  La taille d'une position part du prix d'entrée s'il est dit, du prix du moment sinon ; son
  stop est un prix, un pourcentage ou des pips. « C'est trop ? » se répond par ce que cela
  ferait au compte, « c'est beaucoup ? » par le nombre de fois où ce prix en a fait autant.
- `tournures.js` ramène une façon de dire à la phrase que Nord connaît, corrige une seule
  faute dans un nom très connu, et tient les faits du site qui se disent en deux phrases.
  Quand le site change (un ordre, un frais, une limite), c'est là qu'il faut relire.
- `argent-dit.js` : les questions simples sur l'argent. « Si je vends maintenant, je récupère
  combien ? », « je perds combien si mon stop saute ? ». Elles comptent sur les lignes de la
  personne, avec les frais et la taxe. Ici un stop part à son prix ; en vrai, au premier prix
  disponible, et Nord le dit.
- `ligne-dit.js` : les questions sur ses lignes, une par une. « Si je vends la moitié d'Apple », « à
  quel prix j'ai acheté ? », « quelle ligne n'a pas de stop ? », « mon objectif est loin ? », « laquelle
  je vends ? » (il ne choisit pas : il montre ce qui se voit). Lu avant `argent-dit.js`.
- « Et vendredi ? » après une question d'horaires refait la question pour ce jour (`unAutreJour`).
- `demandes.js` et `demandes-prix.js` : ce qui porte sur plusieurs actifs, un marché ou une
  date. La prochaine réunion de la Fed, le RSI le plus bas des trois, les plus fortes hausses
  d'un marché, un point pivot, un trou à l'ouverture, deux prix qui bougent ensemble, la
  place d'un stop, le recul du compte. Chacun dit ce qu'il lui faut lire (`lire`, `an`,
  `scores`, `route`), `parler.js` va le chercher, puis `dire()` répond.
  `essais/tournures.mjs` les tient, devant un serveur imité. Le même essai pose, aux trois
  niveaux, plus de cent phrases de gens perdus, tapées comme ils les tapent.
- Pour remonter plus loin qu'un an, demander `lireDix` d'abord : `suite` rend ce qui est déjà
  là, et une fiche ouverte n'a lu qu'une année.
- « Ma position Apple », « combien j'ai sur l'or ? » : le geste `ligne` (`ordres.js`, puis
  `agir.js`). Ce que l'on y a, et ce qui peut la refermer sans que l'on touche à rien. Un achat
  et une vente à découvert sur le même actif font deux lignes, dites l'une après l'autre.
- Une nouvelle qui ne nomme pas l'actif dit pourquoi elle est là (`parce`, dans
  `presse-sur.js`) : « Le dollar est l'une de ses deux monnaies ». Pas chez qui trade déjà.
- Une monnaie qui est la seconde de sa paire se lit à l'envers : le yen dans dollar/yen, le
  dollar dans euro/dollar (`aLEnvers`, dans `ordres.js`). Nord le dit, et « achète du yen »
  prépare une vente à découvert de dollar/yen, jamais un achat. Une nouvelle paire dont la
  seconde monnaie peut se demander seule s'ajoute à `SECONDES`.
- Au milieu d'une phrase, un petit mot français n'est pas un sigle : « le bitcoin » n'est pas
  LE, le bœuf (`OUTILS`, dans `ordres.js`). Seul, ou en capitales, il le redevient.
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
- Après une nouvelle règle : `essais/questions.js`, `essais/libres.mjs`, `essais/urgences.js`,
  `essais/accord.mjs`, `essais/courtes.mjs`, `essais/calculs.mjs`, `essais/tournures.mjs`. Et dans
  un navigateur, `essais/repondre.js` : vingt questions, et chaque bouton de chaque réponse.

## L'essayer

Les essais ouvrent la page seule (`seule/test.html`) dans un navigateur. Les
photos vont dans `essais/vues/`, jamais enregistrées. La visite n'a ni comptes d'entreprise, ni noms
longs, ni vraies nouvelles : `scanner-vrai.js` et `coupes.js` ouvrent donc l'espace d'un compte
connecté, devant un serveur imité (`vrai.js`), sans rien demander à l'extérieur. On lui dit ce qui
tarde (`delai`), ce qui casse (`casse`), ce que l'on suit (`suivis`), et `sansCompte` ouvre le site à
quelqu'un qui passe.

```bash
npm install --no-save playwright axe-core && npx playwright install chromium
node essais/essais.js barre court                # la présentation au téléphone : un seul bouton orange, toujours là, et sept écrans
node essais/essais-vives.js                      # la présentation : le levier et la carte des actualités
node essais/reperage.js 1 390 700                # on n'est jamais perdu : les onglets, la flèche, le titre, le retour à la même hauteur
node essais/refus.js 390                         # le vrai site refuse un compte : rien de ce que l'on a écrit ne se perd
node essais/reprises.js 390                      # le vrai site en panne, en retard, après minuit : on réessaie, on retrouve sa place
node essais/parcours.mjs                         # le parcours de chacun : sept leçons par marché, les bougies avant les prix
node essais/essais-temps.js                      # le jeu, au clavier et au doigt
node essais/tard.js 390                          # les écrans qui viennent à la demande, sur une ligne lente
node essais/partie.js an bilan                   # une partie jusqu'au bilan
node essais/partie-gardee.js reprise             # une partie quittée, puis reprise
node essais/details.js blocs journal             # déplacer un bloc, relire son journal
node essais/essais-presse.js liste question      # vos actualités, la question du jour
L=390 H=844 node essais/essais-espace.js argent  # un parcours, sur téléphone
node essais/questions.js                         # les réponses de Nord, sans navigateur
node essais/libres.mjs                           # des questions écrites sans connaître ses réponses : il sait, il doute, ou il le dit
node essais/anciens.mjs                          # les iPhone restés avant iOS 16.4, sans navigateur
node essais/expliquer.mjs                        # chaque phrase d'« Expliquer », sur tous les actifs d'exemple
node essais/courtes.mjs                          # « RSI Apple », « solde », « cacao » : le bon chiffre, son dessin, et les faux amis
node essais/fibo.mjs                             # Fibonacci : le mouvement, les niveaux, les phrases
node essais/decouvert.mjs                        # la vente à découvert : l'argent, les stops, les phrases
node essais/occasions.mjs                        # le scanner : le tri et les phrases
node essais/plage.mjs                            # le scanner : les heures, les Bourses ouvertes, le mouvement ordinaire
node essais/scanner.js 1 390                     # le scanner, par de vrais gestes, et ses portes
node essais/scanner-vrai.js 1 390                # le scanner d'un compte connecté : serveur lent, en panne, nouvelle en retard
node essais/coupes.js 2 360                      # rien n'est coupé ni recouvert : noms longs, comptes d'une entreprise, positions
TAILLE=130 node essais/coupes.js 1 390           # la même chose, en grand texte
node essais/etiquettes.js 390                    # les noms posés sur le graphique du trader : aucun n'en couvre un autre
node essais/tenues.js 390                        # avec les bases, ce que l'on tient se pose sur les bougies
node essais/au-prix.mjs                          # le dossier ramené au prix du moment : chaque écart recalculé
node essais/argent-dit.mjs                       # vendre maintenant, le stop, les ventes en deux fois : chaque somme recomptée
node essais/ligne-dit.mjs                        # ses lignes une par une, le taux de réussite : chaque somme recomptée
node essais/jour-meme.mjs                        # la bougie du jour, la première heure, la taxe rendue
node essais/bon-ordre.js                         # le bon d'ordre et la fiche disent la même perte au stop
node essais/heures.mjs                           # les horaires de chaque marché, jours de fête compris
node essais/legers.mjs                           # les règles de style trop lourdes, sans navigateur
node essais/souple.js 390                        # le graphique reste souple sous le doigt
node essais/heure.js 1 390                       # une position qui se referme à l'heure choisie, du scanner au journal
node essais/listes.js 390                        # les listes à choisir : au doigt, à la souris, au clavier
node essais/reglages.js 390 1                    # « Mon espace » : chaque réglage se garde et se voit
node essais/graphe.js doigts clavier             # le graphique, au doigt et au clavier
node essais/poste.js 390                         # l'accueil de qui trade déjà
node essais/figures-lecons.js 390 1-37 130       # les dessins des leçons, en grand texte
node essais/dessins-vivants.js 390               # ces mêmes dessins, quand on les touche
node essais/positions.mjs                        # le stop et l'objectif que l'on déplace : la fin est toujours juste
node essais/invisibles.js 2 1-37                 # un tracé sans couleur, que personne ne verrait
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
