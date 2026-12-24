"""L'atelier : matières, formes, lumière, cuisson et export des petits mondes du site.

Repère de Blender : X vers la droite, Y vers le fond, Z vers le haut. Le site, lui, a Y vers le haut et Z vers
le visiteur : la conversion se fait à l'export, nulle part ailleurs. Unités : celles du site (le socle a un rayon de 1,5).
Voir README.md pour lancer.
"""
import bpy, bmesh, gzip, json, math, os, re, struct, sys
import numpy as np
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
FACADE = os.path.join(ICI, '..', 'src', 'facade')
TAU = math.tau

# --------------------------------------------------------------------------------------------- la scène
def neuve():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.cycles.use_denoising = True; s.cycles.max_bounces = 8; s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 6
    s.view_settings.view_transform = 'Khronos PBR Neutral'; s.view_settings.look = 'None'; s.view_settings.exposure = 0
    s.render.film_transparent = True
    return s

def rgb(h, force=1.0):
    """#RRGGBB ou 0xRRGGBB vers la lumière linéaire de Blender."""
    n = int(h[1:], 16) if isinstance(h, str) else h
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(((n >> d) & 255) / 255) * force for d in (16, 8, 0))

# --------------------------------------------------------------------------------------------- les matières
_mats = {}
def matiere(nom, couleur, metal=0.0, rugueux=0.5, vernis=0.0, translucide=0.0, usure=0.0, grain=0.0, echelle=18.0, verre=0.0, emission=0.0, relief=None, brosse=0.0):
    """Une matière qui n'est jamais parfaite : la rugosité varie un peu, la couleur aussi.
    usure : les arêtes s'éclaircissent (métal, bois peint). grain : petit relief. brosse : métal brossé.
    relief : (force, échelle) d'un bruit plus large, pour la pierre ou le plâtre."""
    if nom in _mats: return _mats[nom]
    m = _mats[nom] = bpy.data.materials.new(nom); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; c = rgb(couleur) if not isinstance(couleur, tuple) else couleur
    p.inputs['Metallic'].default_value = metal; p.inputs['Coat Weight'].default_value = vernis; p.inputs['Coat Roughness'].default_value = 0.12
    if translucide: p.inputs['Subsurface Weight'].default_value = translucide; p.inputs['Subsurface Radius'].default_value = (0.12, 0.06, 0.03); p.inputs['Subsurface Scale'].default_value = 0.5
    if verre: p.inputs['Transmission Weight'].default_value = verre; p.inputs['IOR'].default_value = 1.5
    if emission: p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = emission
    co = N.new('ShaderNodeTexCoord'); br = N.new('ShaderNodeTexNoise'); br.inputs['Scale'].default_value = echelle; br.inputs['Detail'].default_value = 6
    ma = N.new('ShaderNodeMapping'); L.new(co.outputs['Object'], ma.inputs['Vector']); L.new(ma.outputs['Vector'], br.inputs['Vector'])
    if brosse: ma.inputs['Scale'].default_value = (1, 1, brosse)
    v = N.new('ShaderNodeMapRange'); v.inputs['To Min'].default_value = max(0.02, rugueux * 0.78); v.inputs['To Max'].default_value = min(1, rugueux * 1.25); L.new(br.outputs['Fac'], v.inputs['Value']); L.new(v.outputs['Result'], p.inputs['Roughness'])
    # la couleur : un rien plus claire ou plus sombre selon l'endroit
    mel = N.new('ShaderNodeMix'); mel.data_type = 'RGBA'; k = 0.9 if not metal else 0.94
    mel.inputs['A'].default_value = (*[x * k for x in c], 1); mel.inputs['B'].default_value = (*[min(1, x * 1.06) for x in c], 1); L.new(br.outputs['Fac'], mel.inputs['Factor']); sortie = mel.outputs['Result']
    if usure:
        ar = N.new('ShaderNodeBevel'); ar.samples = 6; ar.inputs['Radius'].default_value = 0.02; ge = N.new('ShaderNodeNewGeometry'); do = N.new('ShaderNodeVectorMath'); do.operation = 'DOT_PRODUCT'; L.new(ar.outputs['Normal'], do.inputs[0]); L.new(ge.outputs['Normal'], do.inputs[1])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0.995; r.inputs['From Max'].default_value = 0.86; L.new(do.outputs['Value'], r.inputs['Value'])
        me2 = N.new('ShaderNodeMix'); me2.data_type = 'RGBA'; me2.inputs['B'].default_value = (*[min(1, x * (1 + usure) + 0.06 * usure) for x in c], 1); L.new(sortie, me2.inputs['A']); L.new(r.outputs['Result'], me2.inputs['Factor']); sortie = me2.outputs['Result']
    L.new(sortie, p.inputs['Base Color'])
    if grain or relief:
        b2 = N.new('ShaderNodeTexNoise'); f, e = relief or (grain, 120.0); b2.inputs['Scale'].default_value = e; b2.inputs['Detail'].default_value = 5; L.new(co.outputs['Object'], b2.inputs['Vector']); bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = f; bu.inputs['Distance'].default_value = 0.01; L.new(b2.outputs['Fac'], bu.inputs['Height']); L.new(bu.outputs['Normal'], p.inputs['Normal'])
    return m

# les matières communes à tous les mondes : ce sont elles qui font la famille
def laiton(): return matiere('laiton', '#E2B566', metal=1, rugueux=0.27, usure=0.3, echelle=9)
def laiton_mat(): return matiere('laiton mat', '#C08C3C', metal=1, rugueux=0.42, usure=0.5, echelle=9)
def or_fin(): return matiere('or', '#F6CB74', metal=1, rugueux=0.24, usure=0.25, echelle=7)
def argent(): return matiere('argent', '#D5DBDF', metal=1, rugueux=0.24, usure=0.2, echelle=7)
def cuivre(): return matiere('cuivre', '#E09A72', metal=1, rugueux=0.26, usure=0.25, echelle=7)
def acier(): return matiere('acier', '#B9C3C8', metal=1, rugueux=0.24, usure=0.25, echelle=9)
def platre(c='#F3EBDC'): return matiere('platre' + c, c, rugueux=0.78, translucide=0.08, relief=(0.12, 60.0))
def laque(c, r=0.28): return matiere('laque' + c, c, rugueux=r, vernis=0.55, usure=0.12)
def laque_de(c, nom, r=0.34): return matiere(nom, c, rugueux=r, vernis=0.5)

# --------------------------------------------------------------------------------------------- les formes
def _objet(nom, me, mat=None):
    o = bpy.data.objects.new(nom, me); bpy.context.scene.collection.objects.link(o)
    if mat is not None: o.data.materials.clear(); o.data.materials.append(mat)
    return o
def _bm(nom, bm, mat, lisse=None):
    me = bpy.data.meshes.new(nom); bm.normal_update(); bm.to_mesh(me); bm.free(); o = _objet(nom, me, mat)
    if lisse is not None: adoucir(o, lisse)
    return o
def adoucir(o, angle=35):
    """Lisse les faces, garde vives les arêtes de plus de « angle » degrés."""
    me = o.data; me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); return o
def biseau(o, r, n=2, angle=30):
    m = o.modifiers.new('biseau', 'BEVEL'); m.width = r; m.segments = n; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = True
    appliquer(o); return o
def appliquer(o):
    d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); o.modifiers.clear(); o.data = me; return o

def pave(l, h, p, mat, x=0, y=0, z=0, r=0.012, n=2, nom='pave'):
    """Un pavé posé : l selon X, p selon Y (profondeur), h selon Z ; (x, y, z) est le centre de sa base."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(l, p, h), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    o = _bm(nom, bm, mat); 
    if r: biseau(o, min(r, l / 2.05, h / 2.05, p / 2.05), n)
    adoucir(o, 40); o.location = (x, y, z); return o
def tourne(profil, mat, n=64, nom='tourne', lisse=38, axe='Z'):
    """Un profil [(rayon, hauteur), …] de bas en haut, tourné autour de l'axe vertical."""
    bm = bmesh.new(); anneaux = []
    for r, h in profil: anneaux.append([bm.verts.new((0, 0, h))] if r < 1e-5 else [bm.verts.new((r * math.cos(i / n * TAU), r * math.sin(i / n * TAU), h)) for i in range(n)])
    for a, b in zip(anneaux, anneaux[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1 and len(b) == 1: break
            if len(a) == 1: bm.faces.new((a[0], b[j], b[i])) if False else bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return _bm(nom, bm, mat, lisse)
def cylindre(r, h, mat, x=0, y=0, z=0, r2=None, n=32, biais=0.008, nom='cylindre'):
    r2 = r if r2 is None else r2; b = min(biais, h / 3, r / 3, max(r2, 1e-4) / 3)
    o = tourne([(0, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (0, h)], mat, n, nom); o.location = (x, y, z); return o
def sphere(r, mat, x=0, y=0, z=0, u=32, v=16, nom='sphere'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r); o = _bm(nom, bm, mat, 180); o.location = (x, y, z); return o
def tige(a, b, r, mat, n=10, nom='tige'):
    """Un cylindre fin du point a au point b."""
    a, b = Vector(a), Vector(b); d = b - a; o = cylindre(r, d.length, mat, n=n, biais=r * 0.3, nom=nom); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.location = a; return o
def tore(R, r, mat, x=0, y=0, z=0, u=48, v=10, nom='tore'):
    bm = bmesh.new(); V = [[bm.verts.new(((R + r * math.cos(j / v * TAU)) * math.cos(i / u * TAU), (R + r * math.cos(j / v * TAU)) * math.sin(i / u * TAU), r * math.sin(j / v * TAU))) for j in range(v)] for i in range(u)]
    for i in range(u):
        for j in range(v): bm.faces.new((V[i][j], V[(i + 1) % u][j], V[(i + 1) % u][(j + 1) % v], V[i][(j + 1) % v]))
    o = _bm(nom, bm, mat, 180); o.location = (x, y, z); return o

def trace(d, k=1.0, n=6):
    """« M x y L x y Q x y x y » vers des points."""
    P = []
    for op, v in re.findall(r'([MLQ])([^MLQ]+)', d):
        q = [float(a) * k for a in v.split()]
        if op in 'ML': P.append((q[0], q[1]))
        else:
            x0, y0 = P[-1]
            for i in range(1, n + 1): t = i / n; P.append(((1 - t) ** 2 * x0 + 2 * (1 - t) * t * q[0] + t * t * q[2], (1 - t) ** 2 * y0 + 2 * (1 - t) * t * q[1] + t * t * q[3]))
    if math.dist(P[0], P[-1]) < 1e-6: P.pop()
    return P
def decoupe(contours, epais, mat, biais=0.006, n=2, nom='decoupe'):
    """Une silhouette (contours pleins et trous, [(x, y), …]) mise en épaisseur, à plat dans le plan XY, posée sur z = 0."""
    cu = bpy.data.curves.new(nom, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(1e-4, epais / 2 - biais); cu.bevel_depth = biais; cu.bevel_resolution = n
    for P in contours: s = cu.splines.new('POLY'); s.points.add(len(P) - 1); s.use_cyclic_u = True; [setattr(s.points[i], 'co', (*p, 0, 1)) for i, p in enumerate(P)]
    o = bpy.data.objects.new(nom, cu); bpy.context.scene.collection.objects.link(o); d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(mat); me.transform(Matrix.Translation((0, 0, epais / 2))); return adoucir(_objet(nom, me), 40)
SIGNES = None
def signe(nom, k, epais, mat, biais=0.006, n=5):
    global SIGNES
    if SIGNES is None: SIGNES = json.loads(re.search(r'SIGNES = (\{.*\})', open(os.path.join(FACADE, 'signes.js'), encoding='utf8').read(), re.S).group(1))
    return decoupe([trace(d, k, n) for _, d in SIGNES[nom]], epais, mat, biais, 2, 'signe ' + nom)
def texte(mot, taille, epais, mat, biais=0.002, police='titre-800.ttf', nom=None, sur='CENTER'):
    """Un mot en relief dans la police du site, centré, à plat dans le plan XY."""
    cu = bpy.data.curves.new(nom or mot, 'FONT'); cu.body = mot; cu.font = bpy.data.fonts.load(os.path.join(ICI, 'polices', police), check_existing=True); cu.size = taille; cu.align_x = sur; cu.align_y = 'CENTER'; cu.extrude = max(1e-4, epais / 2 - biais); cu.bevel_depth = biais; cu.resolution_u = 2
    o = bpy.data.objects.new(mot, cu); bpy.context.scene.collection.objects.link(o); d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); bpy.data.objects.remove(o); me.materials.clear(); me.materials.append(mat); me.transform(Matrix.Translation((0, 0, epais / 2))); return adoucir(_objet(nom or mot, me), 40)

def fondre(objets, nom):
    """Plusieurs formes en une seule pièce, placements compris."""
    bpy.context.view_layer.update(); bm = bmesh.new(); mats = []
    for o in objets:
        me = o.data.copy(); me.transform(o.matrix_world); 
        if o.matrix_world.determinant() < 0: me.flip_normals()
        rang = []
        for m in o.data.materials:
            if m not in mats: mats.append(m)
            rang.append(mats.index(m))
        dep = len(bm.faces); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        for f in bm.faces[dep:]: f.material_index = rang[f.material_index] if rang else 0
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for o in objets: bpy.data.objects.remove(o)
    return _objet(nom, me)
def placer(o, x=0, y=0, z=0, rx=0, ry=0, rz=0, k=1):
    """Angles en degrés, appliqués puis figés dans la forme. Le pivot de la pièce reste l'origine."""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Scale(k, 4)
    o.data.transform(M @ o.matrix_basis); o.matrix_basis = Matrix(); return o
def copie(o): n = o.copy(); n.data = o.data.copy(); bpy.context.scene.collection.objects.link(n); return n

# --------------------------------------------------------------------------------------------- la lumière : la même que dans studio.js
def studio(force=1.0, ombre=9.0):
    W, H = 1024, 512; txt = open(os.path.join(FACADE, 'studio.js'), encoding='utf8').read(); bo = eval('[' + re.sub(r'//.*', '', re.search(r'const BOITES = \[(.*?)\n\];', txt, re.S).group(1)) + ']')
    u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H); phi = (u - 0.5) * TAU; th = (v - 0.5) * math.pi; D = np.stack([np.cos(phi) * np.cos(th), np.sin(th), np.sin(phi) * np.cos(th)], -1)
    doux = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1)); ciel, sol = doux(-0.25, 0.9, D[..., 1]), doux(0.1, -0.8, D[..., 1])
    im = np.stack([0.055 + 0.3 * ciel + 0.05 * sol, 0.085 + 0.36 * ciel + 0.045 * sol, 0.095 + 0.4 * ciel + 0.04 * sol], -1)
    for c, l, h, bord, teinte, f in bo:
        n = np.array(c, float); n /= np.linalg.norm(n); x = np.cross([0, 1, 0], n); x /= np.linalg.norm(x); y = np.cross(n, x); q = D @ n; ok = q > 0.12; q2 = np.where(ok, q, 1); X, Y = np.abs(D @ x / q2), D @ y / q2
        a = np.where(ok & (X <= l) & (np.abs(Y) <= h), doux(l, l - bord * l, X) * doux(h, h - bord * h, np.abs(Y)) * (0.72 + 0.28 * Y / h) * f, 0); im += a[..., None] * np.array(teinte)
    # du repère du site (Y en haut, Z vers le visiteur) à celui de Blender : on décale l'azimut
    img = bpy.data.images.new('studio', W, H, float_buffer=True); px = np.ones((H, W, 4), np.float32); px[..., :3] = im; img.pixels.foreach_set(px.ravel()); img.update()
    w = bpy.data.worlds.new('studio'); bpy.context.scene.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; e = N.new('ShaderNodeTexEnvironment'); e.image = img; g = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.vector_type = 'POINT'
    mp.inputs['Scale'].default_value = (-1, 1, 1); L.new(g.outputs['Generated'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], e.inputs['Vector']); L.new(e.outputs['Color'], N['Background'].inputs['Color']); N['Background'].inputs['Strength'].default_value = 0.62 * force
    so = bpy.data.lights.new('cle', 'SUN'); so.energy = 2.6 * force; so.angle = math.radians(ombre); so.color = (1, 0.93, 0.84); o = bpy.data.objects.new('cle', so); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(CLE).to_track_quat('Z', 'Y'); bpy.context.scene.collection.objects.link(o)
CLE = (-4.5, -5.0, 8.0) # d'où vient la lumière : à gauche, devant, en haut

def camera(elevation=22, cible=(0, 0, 0.42), distance=16, champ=17):
    c = bpy.data.cameras.new('oeil'); c.lens_unit = 'FOV'; c.angle = math.radians(champ); o = bpy.data.objects.new('oeil', c); a = math.radians(elevation); o.location = Vector(cible) + Vector((0, -math.cos(a), math.sin(a))) * distance; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (o.location - Vector(cible)).to_track_quat('Z', 'Y'); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; return o
def photo(chemin, l=720, h=600, n=48, fond=None):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = l, h, 100; s.cycles.samples = n; s.render.filepath = chemin; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)

# --------------------------------------------------------------------------------------------- le socle : le boîtier d'une boussole
R_SOCLE = 1.5
def socle(couleur, clair, fonce):
    """Une couronne de laiton, un corps laqué à la couleur du monde, un cadran clair et ses graduations."""
    a, b = rgb(couleur), rgb(fonce); c = laque_de(tuple(a[i] * 0.62 + b[i] * 0.38 for i in range(3)), 'socle' + couleur); pied = matiere('pied' + fonce, fonce, rugueux=0.55); cad = matiere('cadran' + clair, clair, rugueux=0.52, vernis=0.18, echelle=5); trait = matiere('trait' + couleur, couleur, rugueux=0.5)
    P = [tourne([(0, -0.33), (1.36, -0.33), (1.385, -0.318), (1.4, -0.29), (1.4, -0.26)], pied, 96), tourne([(1.4, -0.262), (1.44, -0.262), (1.468, -0.25), (1.485, -0.22), (1.49, -0.17), (1.485, -0.12), (1.468, -0.09), (1.45, -0.078)], c, 128)]
    # la couronne : ses crans tiennent dans la matière, pas dans la forme (la cuisson les peint)
    P.append(tourne([(1.44, -0.08), (1.488, -0.08), (1.5, -0.068), (1.5, 0.012), (1.488, 0.03), (1.462, 0.038), (1.43, 0.034), (1.412, 0.02), (1.405, -0.004)], crans(), 128)); P.append(tourne([(1.41, -0.002), (1.4, -0.0015), (0, 0)][::-1], cad, 96))
    for i in range(72):
        g, a = i % 6 == 0, i / 72 * TAU; l, e = (0.13, 0.016) if g else (0.07, 0.008); o = pave(e, 0.0016, l, trait, 0, 0, 0, r=0); o.data.transform(Matrix.Translation((0, 1.375 - l / 2, 0.0004))); P.append(placer(o, rz=-math.degrees(a)))
    for i, k in enumerate('NESO'): o = texte(k, 0.2, 0.0016, trait, biais=0); o.data.transform(Matrix.Translation((0, 1.13, 0.0004))); P.append(placer(o, rz=-90 * i))
    return fondre(P, 'socle')
def crans():
    """Le laiton de la couronne, strié : 180 crans, seulement sur le flanc."""
    if 'crans' in _mats: return _mats['crans']
    m = matiere('crans', '#E2B566', metal=1, rugueux=0.3, usure=0.2, echelle=9); N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; ge = N.new('ShaderNodeNewGeometry'); se = N.new('ShaderNodeSeparateXYZ'); L.new(ge.outputs['Position'], se.inputs[0]); at = N.new('ShaderNodeMath'); at.operation = 'ARCTAN2'; L.new(se.outputs['Y'], at.inputs[0]); L.new(se.outputs['X'], at.inputs[1])
    mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 132; L.new(at.outputs[0], mu.inputs[0]); si = N.new('ShaderNodeMath'); si.operation = 'SINE'; L.new(mu.outputs[0], si.inputs[0]); sn = N.new('ShaderNodeSeparateXYZ'); L.new(ge.outputs['Normal'], sn.inputs[0]); ab = N.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; L.new(sn.outputs['Z'], ab.inputs[0]); fl = N.new('ShaderNodeMapRange'); fl.inputs['From Min'].default_value = 0.35; fl.inputs['From Max'].default_value = 0.05; L.new(ab.outputs[0], fl.inputs['Value'])
    bu = N.new('ShaderNodeBump'); bu.inputs['Distance'].default_value = 0.012; L.new(si.outputs[0], bu.inputs['Height']); L.new(fl.outputs['Result'], bu.inputs['Strength']); L.new(bu.outputs['Normal'], p.inputs['Normal']); return m

# --------------------------------------------------------------------------------------------- des objets partagés
def piece(nom_signe, r, corps, relief, crochets=False, epais=0.2, coeur=None):
    """Une pièce de monnaie debout, face au visiteur : cannelures, listel, grènetis, signe en relief sur les deux faces. Posée sur z = 0."""
    e = r * epais; P = [tourne([(0, -e * 0.36), (r * 0.83, -e * 0.36), (r * 0.86, -e * 0.4), (r * 0.875, -e * 0.5), (r * 0.955, -e * 0.5), (r * 0.985, -e * 0.44), (r, -e * 0.34), (r, e * 0.34), (r * 0.985, e * 0.44), (r * 0.955, e * 0.5), (r * 0.875, e * 0.5), (r * 0.86, e * 0.4), (r * 0.83, e * 0.36), (0, e * 0.36)], corps, 96)]
    if coeur: d = cylindre(r * 0.62, r * 0.03, coeur, z=e * 0.36 - r * 0.012, n=64, biais=r * 0.01); P.append(d)
    for s in (1,):
        q = signe(nom_signe, r * (0.86 if coeur else 1.0), r * 0.075, relief, biais=r * 0.014); q.location = (0, 0, e * 0.36 - r * 0.012 + (r * 0.012 if coeur else 0)); G = [q]
        if crochets:
            for x in (-0.12, 0.16):
                for y in (-1, 1): t = pave(r * 0.13, r * 0.063, r * 0.17, relief, x * r, y * r * 0.56, e * 0.36 - r * 0.004, r=r * 0.014); G.append(t)
        for i in range(48): a = i / 48 * TAU; b = sphere(r * 0.017, relief, math.cos(a) * r * 0.79, math.sin(a) * r * 0.79, e * 0.36 + r * 0.002, 7, 4); G.append(b)
        f = fondre(G, 'face'); 
        if s < 0: f.data.transform(Matrix.Rotation(math.pi, 4, 'Y'))
        P.append(f)
    o = fondre(P, 'piece ' + nom_signe); o.data.transform(Matrix.Translation((0, 0, r)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); return o
def pile(n, r, mat, graine=1):
    """Des pièces empilées, jamais tout à fait alignées."""
    P = []; h = r * 0.34
    for i in range(n): o = tourne([(0, 0), (r * 0.95, 0), (r * 0.99, h * 0.12), (r, h * 0.24), (r, h * 0.76), (r * 0.99, h * 0.88), (r * 0.95, h), (r * 0.86, h), (r * 0.83, h * 0.9), (0, h * 0.9)], mat, 48); a = i * 2.1 + graine; o.location = (math.sin(a) * r * 0.08, math.cos(a * 1.7) * r * 0.08, i * h * 1.02); P.append(o)
    return fondre(P, 'pile')
