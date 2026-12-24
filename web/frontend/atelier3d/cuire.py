"""python cuire.py <monde> [échantillons] [taille] : cuit la lumière d'un monde et l'exporte pour le site.

Sorties : src/facade/mondes/<monde>.js (les formes), src/facade/img/lueur-<monde>.webp et cadran-<monde>.webp (la lumière).
La lumière est calculée une seule fois, ici, par lancer de rayons ; le navigateur n'a plus qu'à poser une image sur des formes légères.
"""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *; import importlib
from mathutils.bvhtree import BVHTree
nom = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 96; T = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
court = nom.rstrip('_'); ou_js, ou_img = [os.path.join(sys.argv[4] if len(sys.argv) > 4 else FACADE, d) for d in ('mondes', 'img')]; [os.makedirs(d, exist_ok=True) for d in (ou_js, ou_img)]; ELEVATION = 23; t0 = time.time(); dire = lambda *a: print(f'[{nom} {time.time() - t0:5.1f}s]', *a, flush=True)
s = neuve(); m = importlib.import_module(nom); c = m.COULEURS; haut = socle(c['couleur'], c['clair'], c['fonce']); objets, ou = [], []
for n, o, (x, y), rz in m.monde(): placer(o, x, y, 0, rz=rz); objets.append((n, o)); ou.append((x, y))
studio(); camera(ELEVATION, (0, 0, 0.36), 17, 11.6); bpy.context.view_layer.update()

# 1. retirer ce que personne ne verra jamais : l'intérieur, le dessous, le dos (l'objet tourne un peu quand il sort du socle)
def alleger(o):
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.faces.ensure_lookup_table(); arbre = BVHTree.FromBMesh(bm); yeux = []
    for lacet in (-14, -6, 0, 8, 20, 36, 52, 66):
        for el in (8, 17, 26): a, e = math.radians(-lacet), math.radians(el); yeux.append(Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))))
    vus = set()
    for f in bm.faces:
        n = f.normal; ce = f.calc_center_median(); pts = [ce] + [ce.lerp(v.co, 0.86) for v in f.verts]
        for d in yeux:
            if n.dot(d) <= 0.02: continue
            if any(arbre.ray_cast(p + n * 0.0006 + d * 0.0006, d, 6)[0] is None for p in pts): vus.add(f.index); break
    morts = [f for f in bm.faces if f.index not in vus]; avant = len(bm.faces); bmesh.ops.delete(bm, geom=morts, context='FACES'); bm.to_mesh(me); n = len(bm.faces); bm.free(); return avant, n
for n, o in objets: dire(n, '%d triangles, %d gardés' % alleger(o))

# 2. un seul dépliage pour tous les objets : ce qui regarde le visiteur prend de la place, le reste presque pas
def deplier(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; bm.faces.ensure_lookup_table(); vu = [False] * len(bm.faces); oeil = Vector((0, -math.cos(math.radians(ELEVATION)), math.sin(math.radians(ELEVATION))))
    for f0 in bm.faces: # une île = des faces voisines qui partagent leurs coordonnées
        if vu[f0.index]: continue
        ile, tas = [], [f0]; vu[f0.index] = True
        while tas:
            f = tas.pop(); ile.append(f)
            for l in f.loops:
                for l2 in l.edge.link_loops:
                    g = l2.face
                    if vu[g.index]: continue
                    a = {tuple(round(q, 5) for q in x[uv].uv) for x in (l, l.link_loop_next)}; b = {tuple(round(q, 5) for q in x[uv].uv) for x in (l2, l2.link_loop_next)}
                    if a == b: vu[g.index] = True; tas.append(g)
        aire = sum(f.calc_area() for f in ile) or 1; face = sum(max(0, f.normal.dot(oeil)) * f.calc_area() for f in ile) / aire; k = 0.22 + 0.78 * min(1, max(0, face) * 1.7); L = [l for f in ile for l in f.loops]; cx, cy = (sum(l[uv].uv[i] for l in L) / len(L) for i in (0, 1))
        for l in L: u = l[uv].uv; l[uv].uv = (cx + (u[0] - cx) * k, cy + (u[1] - cy) * k)
    bm.to_mesh(o.data); bm.free(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='ADD', margin=1.6 / T, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
for i, (n, o) in enumerate(objets):
    a = o.data.attributes.new('objet', 'INT', 'FACE'); a.data.foreach_set('value', [i] * len(o.data.polygons))
un = fondre([o for _, o in objets], 'objets'); deplier(un); dire('déplié', len(un.data.polygons), 'triangles')

# 3. le socle léger : un dessus vu de haut, un flanc déroulé
def socle_leger(n=96):
    dessus = [(1.5, -0.03), (1.5, 0.012), (1.488, 0.03), (1.462, 0.038), (1.43, 0.034), (1.412, 0.02), (1.4, 0.0), (0, 0)]; flanc = [(1.38, -0.32), (1.4, -0.29), (1.4, -0.262), (1.468, -0.25), (1.49, -0.17), (1.468, -0.09), (1.445, -0.079), (1.488, -0.08), (1.5, -0.068), (1.5, -0.03)]
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('uv'); P = 0.6 # la part de l'image réservée au dessus
    def nappe(profil, coord):
        A = [[bm.verts.new((r * math.cos(i / n * TAU), r * math.sin(i / n * TAU), z)) for i in range(n)] if r else [bm.verts.new((0, 0, z))] for r, z in profil]
        for k, (a, b) in enumerate(zip(A, A[1:])):
            for i in range(n):
                j = (i + 1) % n; q = [(a[i], k, 0), (a[j], k, 1), (b[j], k + 1, 1), (b[i], k + 1, 0)] if len(b) > 1 else [(a[i], k, 0), (a[j], k, 1), (b[0], k + 1, 0)]; f = bm.faces.new([v for v, _, _ in q]); g = (i / n - 0.25) % 1 - 0.5 # 0 : face au visiteur
                for l, (v, kk, di) in zip(f.loops, q): l[uv].uv = coord(v.co, kk, g + di / n)
    nappe(dessus, lambda p, k, g: (0.5 + p.x / 3.03, 1 - P / 2 + p.y / 3.03 * P))
    lon = [0]; [lon.append(lon[-1] + math.dist(a, b)) for a, b in zip(flanc, flanc[1:])]
    def cote(p, k, g): # tout le tour, mais l'avant prend les neuf dixièmes de la largeur
        e = max(-0.25, min(0.25, g)); return (0.5 + e * 1.84 + (g - e) * 0.16, 0.004 + lon[k] / lon[-1] * (1 - P - 0.012))
    nappe(flanc, cote); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update(); me = bpy.data.meshes.new('socle_leger'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('socle_leger', me); bpy.context.scene.collection.objects.link(o); return adoucir(o, 40)
bas = socle_leger(); vide = bpy.data.materials.new('vide'); vide.use_nodes = True; bas.data.materials.append(vide)

# 4. la cuisson
def image(nom, l, h): i = bpy.data.images.new(nom, l, h, float_buffer=True); i.colorspace_settings.name = 'Linear Rec.709'; return i
def cuire(o, img, depuis=None):
    for mt in {x for x in o.data.materials if x}: nt = mt.node_tree; q = nt.nodes.get('cuisson') or nt.nodes.new('ShaderNodeTexImage'); q.name = 'cuisson'; q.image = img; nt.nodes.active = q; [setattr(z, 'select', z == q) for z in nt.nodes]
    bpy.ops.object.select_all(action='DESELECT'); b = s.render.bake; b.view_from = 'ACTIVE_CAMERA'; b.margin = 6; b.margin_type = 'EXTEND'; b.use_selected_to_active = bool(depuis); b.cage_extrusion = 0.012; b.max_ray_distance = 0.05
    if depuis: depuis.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active = o; s.cycles.samples = N; bpy.ops.object.bake(type='COMBINED')
    w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); return px.reshape(h, w, 4)
def debruiter(px, nom):
    """Le débruiteur de Blender, appliqué à l'image cuite."""
    h, w = px.shape[:2]; e = image(nom + '-e', w, h); e.pixels.foreach_set(px.ravel()); e.update(); sc = bpy.data.scenes.new('debruit'); sc.use_nodes = True; nt = sc.node_tree; nt.nodes.clear(); a, d, v = nt.nodes.new('CompositorNodeImage'), nt.nodes.new('CompositorNodeDenoise'), nt.nodes.new('CompositorNodeComposite'); a.image = e; nt.links.new(a.outputs['Image'], d.inputs['Image']); nt.links.new(d.outputs['Image'], v.inputs['Image'])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; f = os.path.join(bpy.app.tempdir, nom + '.exr'); sc.render.filepath = f; sc.render.engine = 'BLENDER_WORKBENCH'; bpy.ops.render.render(write_still=True, scene=sc.name); r = bpy.data.images.load(f); o = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(o); return o.reshape(h, w, 4)
def neutre(x):
    """Khronos PBR Neutral, la même courbe que dans les photos de l'atelier."""
    x = np.maximum(x, 0); m = x.min(-1, keepdims=True); of = np.where(m < 0.08, m - 6.25 * m * m, 0.04); x = x - of; p = x.max(-1, keepdims=True); s0, de = 0.8 - 0.04, 0.15; d = 1 - s0; np_ = 1 - d * d / (p + d - s0); y = x * np_ / np.maximum(p, 1e-6); g = 1 - 1 / (de * (p - np_) + 1); y = y * (1 - g) + np_ * g; return np.where(p < s0, x, y)
def ecrire(px, chemin, q):
    from PIL import Image
    x = np.clip(neutre(px[..., :3]), 0, 1); x = np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055); Image.fromarray((np.flipud(x) * 255 + 0.5).astype(np.uint8)).save(chemin, 'WEBP', quality=q, method=6); dire(os.path.basename(chemin), px.shape[1], 'x', px.shape[0], os.path.getsize(chemin) // 1024, 'Ko')
bas.hide_render = True; io = image('objets', T, T); px = debruiter(cuire(un, io), 'objets'); ecrire(px, os.path.join(ou_img, f'lueur-{court}.webp'), 78); dire('objets cuits')
bas.hide_render = False; ib = image('socle', T, T * 3 // 4); px = debruiter(cuire(bas, ib, haut), 'socle'); ecrire(px, os.path.join(ou_img, f'cadran-{court}.webp'), 84); dire('socle cuit')

# 5. l'export : des entiers, rangés pour bien se compresser. Le site les relit dans src/facade/decors.js
def extraire(o, choix=None):
    me = o.data; me.calc_loop_triangles(); uv = me.uv_layers.active.data; ob = me.attributes.get('objet'); V, F, rang = [], [], {}
    for t in me.loop_triangles:
        if choix is not None and ob.data[t.polygon_index].value != choix: continue
        for li in t.loops:
            iv = me.loops[li].vertex_index; q = uv[li].uv; k = (iv, round(q.x, 4), round(q.y, 4))
            if k not in rang: p = me.vertices[iv].co; rang[k] = len(V); V.append((p.x, p.z, -p.y, q.x, q.y)) # Z en haut chez Blender, Y en haut sur le site
            F.append(rang[k])
    return np.array(V, np.float64).reshape(-1, 5), np.array(F, np.int64)
def pli(x):
    """La différence avec le voisin, sans signe, octet faible puis octet fort."""
    d = np.diff(x, prepend=0); z = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint16); return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
parts, corps = [], []
def ajouter(nom_p, V, F, ou):
    V = V.copy(); V[:, 0] -= ou[0]; V[:, 2] -= ou[1]; mn, mx = V[:, :3].min(0), V[:, :3].max(0); e = float((mx - mn).max()); P = np.round((V[:, :3] - mn) / e * 8191).astype(int); U = np.round(np.clip(V[:, 3:5], 0, 1) * 8191).astype(int); assert len(V) < 65536
    corps.extend([pli(P[:, k]) for k in range(3)] + [pli(U[:, k]) for k in range(2)] + [pli(F)]); parts.append(dict(nom=nom_p, s=len(V), i=len(F), min=[round(float(v), 5) for v in mn], e=round(e, 6), ou=[round(float(v), 4) for v in ou], haut=round(float(mx[1]), 3)))
V, F = extraire(bas); ajouter('socle', V, F, (0, 0))
for i, (n, _) in enumerate(objets): V, F = extraire(un, i); ajouter(n, V, F, (ou[i][0], -ou[i][1]))
import base64; z = gzip.compress(b''.join(corps), 9, mtime=0); f = os.path.join(ou_js, court + '.js')
open(f, 'w', encoding='utf8').write(f"// fait par atelier3d/cuire.py : les formes du monde « {court} »\nexport const PARTS = {json.dumps(parts, separators=(',', ':'), ensure_ascii=False)};\nexport const FORMES = '{base64.b64encode(z).decode()}';\n")
dire(os.path.basename(f), len(b''.join(corps)) // 1024, 'Ko, compressé', len(z) // 1024, 'Ko,', sum(p['i'] for p in parts) // 3, 'triangles', [(p['nom'], p['i'] // 3, p['haut']) for p in parts])
