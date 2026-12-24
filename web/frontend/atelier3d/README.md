# L'atelier 3D

Les petits mondes de la page de présentation sont modelés et éclairés ici, dans Blender, puis « cuits » : la lumière, les
reflets et les ombres sont peints une fois pour toutes dans une image. Le téléphone du visiteur n'a plus qu'à poser cette
image sur une forme légère. C'est plus beau, et bien plus rapide que de tout calculer en direct.

Rien de ce dossier n'est envoyé aux visiteurs : seuls le sont les fichiers fabriqués.

## Installer (une fois, hors du projet)

    python3.11 -m venv ~/atelier && ~/atelier/bin/pip install bpy==4.5.* pillow

## Fabriquer

    ~/atelier/bin/python atelier3d/voir.py europe /tmp/europe.png       # une photo, en quelques secondes
    ~/atelier/bin/python atelier3d/cuire.py europe 24 1024              # la vraie cuisson, environ deux minutes
    node atelier3d/photos.mjs                                           # les photos de la version légère, et le tableau SOMMETS

`cuire.py` écrit `src/facade/mondes/<monde>.js` (les formes), `src/facade/img/lueur-<monde>.webp` (les objets) et
`src/facade/img/cadran-<monde>.webp` (le socle). `photos.mjs` écrit `src/facade/img/monde-<monde>.webp` et affiche le
tableau `SOMMETS`, à recopier dans `src/facade/scene-plate.js`. Relancer ensuite `node scripts/facade.mjs`.

## Ce qu'il y a dedans

| Fichier | Rôle |
| --- | --- |
| `commun.py` | les matières (laiton, or, laque, plâtre), les formes, la lumière, le socle en boîtier de boussole |
| `crypto.py`, `europe.py`, `usa.py`, `or_.py`, `devises.py` | les cinq mondes ; `or_` parce que `or` est un mot de Python |
| `voir.py`, `cuire.py`, `photos.mjs` | la photo d'essai, la cuisson, les photos de la version légère |
| `polices/titre-800.ttf` | Red Hat Display en graisse 800, pour les lettres en relief (licence OFL, voir `src/facade/polices`) |

La lumière est la même que dans la page : `commun.py` lit les boîtes à lumière dans `src/facade/studio.js`.

## Ajouter ou changer un objet

Chaque monde donne une fonction `monde()` qui rend `[(nom, objet, (x, y), angle), …]`. Les deux premiers sont les grands
objets, à gauche et à droite de Nord : le milieu du socle reste libre pour lui. Rester sous 20 000 triangles par monde après
la cuisson, et ne représenter aucune marque : pas de logo, pas de nom, pas de bâtiment protégé.
