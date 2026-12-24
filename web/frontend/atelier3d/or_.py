"""L'or et les matières premières : des lingots poinçonnés, un baril, une gerbe de blé."""
from commun import *

COULEURS = dict(couleur='#935C08', fonce='#523004', clair='#FFEBC2')

def lingot(mat):
    L, l, h = 0.52, 0.25, 0.135; bm = bmesh.new(); V = [bm.verts.new(q) for q in [(-l / 2, -L / 2, 0), (l / 2, -L / 2, 0), (l / 2, L / 2, 0), (-l / 2, L / 2, 0)] + [(-l * 0.37, -L * 0.44, h), (l * 0.37, -L * 0.44, h), (l * 0.37, L * 0.44, h), (-l * 0.37, L * 0.44, h)]]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([V[i] for i in f])
    me = bpy.data.meshes.new('lingot'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('lingot', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); biseau(o, 0.014, 3); adoucir(o, 40)
    # le poinçon, sur le bout que l'on voit
    a = math.atan2(L * 0.06, h); t = texte('999,9', 0.066, 0.006, mat, biais=0); t.data.transform(Matrix.Translation((0, -L * 0.47 - 0.001, h * 0.5)) @ Matrix.Rotation(math.pi / 2 - a, 4, 'X')); d = texte('OR FIN', 0.056, 0.005, mat, biais=0); d.data.transform(Matrix.Translation((0, 0, h - 0.001)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')); return fondre([o, t, d], 'lingot')
def lingots():
    m = or_fin(); G = []
    for i, (x, z) in enumerate([(-0.275, 0), (0, 0), (0.275, 0), (-0.138, 1), (0.138, 1), (0, 2)]): o = lingot(m); G.append(placer(o, x, 0.006 * (i % 3 - 1), z * 0.137, rz=(i * 37 % 5 - 2) * 0.7))
    return fondre(G, 'lingots')
def baril():
    b, a, l = laque('#1F4B63', 0.32), acier(), laiton(); r = 0.27; P = [(0, 0), (r * 0.98, 0), (r * 1.035, 0.012), (r * 1.035, 0.03), (r, 0.045)]
    for z in (0.27, 0.54): P += [(r, z - 0.03), (r * 1.028, z - 0.012), (r * 1.028, z + 0.012), (r, z + 0.03)]
    P += [(r, 0.79), (r * 1.035, 0.805), (r * 1.035, 0.823), (r * 0.985, 0.835), (r * 0.955, 0.822), (r * 0.95, 0.8), (0, 0.8)]; G = [tourne(P, b, 56), tore(r * 1.012, 0.013, a, z=0.82, u=56, v=8), tore(r * 1.012, 0.013, a, z=0.016, u=56, v=8), cylindre(0.042, 0.022, l, -0.1, -0.12, 0.8, n=20), cylindre(0.024, 0.018, l, 0.12, 0.1, 0.8, n=16)]
    # une goutte en laiton, bombée sur la tôle
    pts = [(0.0, 0.115)] + [(0.0 + 0.075 * math.cos(t) * (1 if True else 1), -0.03 + 0.075 * math.sin(t)) for t in np.linspace(math.radians(35), math.radians(-215), 22)]; g = decoupe([pts], 0.012, l, biais=0.004); g.data.transform(Matrix.Translation((0, -r - 0.003, 0.405)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    for v in g.data.vertices: v.co.y += r - math.sqrt(max(0, r * r - v.co.x ** 2))
    G.append(g); return fondre(G, 'baril')
def ble():
    e, t = matiere('epi', '#E8BE62', rugueux=0.6, translucide=0.15), matiere('paille', '#CFA24E', rugueux=0.65); G = []
    for i in range(11):
        a = i * 2.399; q = math.sqrt((i + 0.5) / 11); x, y = math.cos(a) * q, math.sin(a) * q; h = 0.56 - 0.1 * q + 0.03 * math.sin(i * 5); A, B, C = Vector((x * 0.085, y * 0.085, 0)), Vector((x * 0.03, y * 0.03, 0.2)), Vector((x * 0.15, y * 0.15, h)); G += [tige(A, B, 0.007, t, 5), tige(B, C, 0.006, t, 5)]; d = (C - B).normalized(); u = d.orthogonal().normalized(); w = d.cross(u)
        for k in range(7):
            for s in (0, 1, 2): z = C + d * (k * 0.026 - 0.05) + (u * math.cos(s * TAU / 3 + k * 1.05) + w * math.sin(s * TAU / 3 + k * 1.05)) * 0.014 * (1.25 - k * 0.1); g = sphere(0.0165, e, 0, 0, 0, 6, 4); g.data.transform(Matrix.Translation(z) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((0.75, 0.75, 1.45, 1))); G.append(g)
    G += [tore(0.036, 0.011, laque('#A83612'), z=0.2, u=20, v=8), tore(0.036, 0.011, laque('#A83612'), z=0.217, u=20, v=8)]; return fondre(G, 'ble')
def monde(): return [('lingots', lingots(), (-0.8, 0.3), 28), ('baril', baril(), (0.88, 0.46), -24), ('ble', ble(), (1.16, -0.4), 0)]
