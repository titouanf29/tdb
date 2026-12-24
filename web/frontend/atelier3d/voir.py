"""python voir.py <monde> <image.png> [échantillons] [élévation] [largeur] : une photo du monde, pour juger."""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *; import importlib
nom, sortie = sys.argv[1], sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 40; el = float(sys.argv[4]) if len(sys.argv) > 4 else 20; l = int(sys.argv[5]) if len(sys.argv) > 5 else 900
t = time.time(); neuve(); m = importlib.import_module(nom); c = m.COULEURS; socle(c['couleur'], c['clair'], c['fonce'])
for nom_o, o, (x, y), rz in m.monde(): placer(o, x, y, 0, rz=rz)
tri = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'); studio(); camera(el, (0, 0, 0.36), 17, 11.6); print('monté', round(time.time() - t, 1), 's', tri, 'triangles'); photo(sortie, l, int(l * 0.72), n); print('photo', round(time.time() - t, 1), 's')
