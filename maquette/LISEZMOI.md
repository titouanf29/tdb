# La maquette de CaptenTDB

La page de présentation et l'espace, avec Nord, tels qu'ils ont été validés.
C'est une version de développement : elle n'est reliée ni au vrai site, ni à sa
mise en ligne. Les comptes et l'argent y sont fictifs, rien n'est envoyé à un
serveur.

## La fabriquer

```bash
cd maquette
npm install
python3 prix.py            # télécharge les vrais prix du jeu dans src/prix/
python3 construire.py      # écrit dist/index.html, app.js, commun.js, espace.js, trois.js, prix-*.js
python3 -m http.server --directory dist 8000
```

Puis ouvrir `http://localhost:8000/test.html`.

## Où sont les choses

- `src/page.html`, `src/style.css`, `src/app.js` : la page de présentation.
- `src/nord.js`, `src/ame.js`, `src/vie.js`, `src/pantin.js` : Nord, ses gestes et son humeur.
- `src/scene.js`, `src/decors.js` : la 3D, chargée seulement si l'appareil suit.
- `src/espace/` : le site une fois entré (accueil, marchés, leçons, stratégie, journal, compte).
- `src/espace*.css` : l'habillage de l'espace.
- `src/polices/` : Red Hat Text et Red Hat Display, avec leur licence libre (`OFL.txt`).
- `essais/` : les scripts Playwright qui parcourent les écrans.

## L'affichage simple

Un débutant voit l'affichage simple, les autres l'affichage complet. Chacun
change quand il veut, dans « Mon espace », « Votre confort ». Le choix se lit
avec `epure(c)` et le reste se replie avec `repli(…)`, dans `src/espace/simple.js`.

La taille du texte se règle au même endroit : normale, grande, très grande. Dans
le style, on écrit des pixels ; `construire.py` les transforme pour qu'ils suivent
ce réglage et celui du téléphone. `font-size:14px/*part .4*/` ne prend que
quatre dixièmes de la hausse, là où la place est comptée. `src/espace-serre.css`
rassemble ce qui change en très grand texte sur un petit téléphone.

## Le jeu « Remonter le temps »

On choisit un marché et une année, puis on achète, on vend ou on laisse jouer sa
stratégie, sur les prix qui ont vraiment existé.

- `src/espace/temps.js` : le jeu. `src/espace/jouer.js` : l'onglet « S'entraîner ».
- `src/espace/passe.js` : les marchés du jeu et la lecture des prix.
- Une partie en cours se garde dans le compte (`c.temps.cours`) dès le premier
  ordre, ou après une douzaine de jours. On la retrouve en rechargeant, avec
  Retour, ou par « Reprendre ma partie ». Celle que joue la stratégie se garde
  aussi, sans jamais remplacer une partie à soi.
- `src/espace/faits.js` : les nouvelles datées. `evenements.md` donne la source de chacune.
- `prix.py` : les cours quotidiens de l'or, du Bitcoin, du CAC 40 et d'Apple
  (Yahoo Finance), et de l'euro (Banque centrale européenne).

Ces prix servent à la maquette seulement et ne sont pas enregistrés dans le
dépôt.

Partout ailleurs dans la maquette, les prix sont des exemples inventés. Les
calculs, eux, sont vrais.

## L'essayer

```bash
npm install --no-save playwright axe-core && npx playwright install chromium
node essais/essais-temps.js                      # le jeu, au clavier et au doigt
node essais/partie.js an bilan                   # une partie jusqu'au bilan
node essais/partie-gardee.js reprise             # une partie quittée, puis reprise
node essais/details.js blocs journal             # déplacer un bloc, relire son journal
L=390 H=844 node essais/essais-espace.js argent  # un parcours, sur téléphone
node essais/questions.js                         # les réponses de Nord, sans navigateur
node essais/demander.js "c'est quoi un stop"     # une seule question, et sa réponse
node essais/titres.mjs "La Fed baisse ses taux"   # ce que Nord comprend d'un titre
node essais/mesure-titres.mjs titres.txt         # combien de vrais titres il garde, un par ligne
node essais/retouches.js retour note bilan       # la touche Retour, le journal, le bilan
node essais/acces.js 390 844 simple              # l'accessibilité de chaque écran
node essais/textes.js 390 844 130 simple         # les textes coupés, en très grand texte
node essais/serres.js 390 844 130 complet        # les textes tassés dans une colonne étroite
node essais/photos.js 360 740 130 simple         # chaque écran photographié en entier, dans vues/
```

La première ligne de chaque script dit comment le lancer.
