"""L'Europe : un palais à colonnes, une tour d'horloge, deux arbres, quelques pièces."""
from commun import *

COULEURS = dict(couleur='#0F6A70', fonce='#0A3B40', clair='#CDE5E5')

def colonne(h, r, mat):
    """Base, fût un peu renflé, chapiteau."""
    f = tourne([(0, 0.0), (r * 1.35, 0), (r * 1.35, h * 0.03), (r * 1.1, h * 0.055), (r, h * 0.075), (r * 1.0, h * 0.35), (r * 0.86, h * 0.9), (r * 0.98, h * 0.925), (r * 1.25, h * 0.955)], mat, 14, 'fut', 50); a = pave(r * 2.9, h * 0.045, r * 2.9, mat, 0, 0, h * 0.955, r=0); return fondre([f, a], 'colonne')
def palais():
    p, p2, zinc, nuit, l = platre('#F4E9D3'), platre('#E3D3B4'), matiere('zinc', '#5E8F93', metal=0.3, rugueux=0.5), matiere('ombre', '#2A2A26', rugueux=0.9), laiton(); G = []
    L, P = 1.12, 0.74
    for i in range(3): G.append(pave(L + 0.12 - i * 0.05, 0.03, P + 0.12 - i * 0.05, p2, 0, 0, i * 0.03, r=0.004, n=1))
    G.append(pave(L - 0.26, 0.5, P - 0.26, p2, 0, 0, 0.09, r=0)); H = 0.5; e = 0.047; xs = [-L / 2 + e + i * (L - 2 * e) / 7 for i in range(8)]; ys = [-P / 2 + e + i * (P - 2 * e) / 4 for i in range(5)]
    for x, y in [(x, ys[0]) for x in xs] + [(xs[0], y) for y in ys[1:]] + [(xs[-1], y) for y in ys[1:]]: c = colonne(H, 0.03, p); c.location = (x, y, 0.09); G.append(c)
    for i in range(5): x = (i - 2) * 0.145 + 0; G.append(pave(0.062, 0.25, 0.012, nuit, x, -(P - 0.26) / 2 - 0.004, 0.11, r=0)); 
    z = 0.09 + H; G += [pave(L + 0.01, 0.05, P + 0.01, p, 0, 0, z, r=0.004, n=1), pave(L - 0.01, 0.035, P - 0.01, p2, 0, 0, z + 0.05, r=0), pave(L + 0.06, 0.026, P + 0.06, p, 0, 0, z + 0.085, r=0.006, n=1), pave(L - 0.12, 0.09, P - 0.12, p, 0, 0, z + 0.11, r=0.004, n=1), pave(L - 0.08, 0.018, P - 0.08, p, 0, 0, z + 0.2, r=0.003, n=1)]
    # le toit : quatre pans bas, en zinc
    bm = bmesh.new(); a, b, h = (L - 0.16) / 2, (P - 0.16) / 2, 0.13; V = [bm.verts.new(q) for q in ((-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-a + b, 0, h), (a - b, 0, h))]; [bm.faces.new([V[i] for i in f]) for f in ((0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4))]; t = _toit(bm, zinc); t.location = (0, 0, z + 0.218); G.append(t)
    G.append(tige((0, 0, z + 0.34), (0, 0, z + 0.62), 0.007, l, 8)); d = pave(0.17, 0.095, 0.006, laque('#1F4FA8', 0.5), 0.09, 0, z + 0.51, r=0); G.append(d); G.append(sphere(0.014, l, 0, 0, z + 0.63, 10, 6))
    return fondre(G, 'palais')
def _toit(bm, mat):
    me = bpy.data.meshes.new('toit'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('toit', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); return o
def horloge():
    p, p2, ard, l, blanc, nuit = platre('#F4E9D3'), platre('#E3D3B4'), matiere('ardoise', '#2F5C63', rugueux=0.5, vernis=0.1), laiton(), matiere('email', '#FDFBF5', rugueux=0.25, vernis=0.6), matiere('ombre', '#2A2A26', rugueux=0.9)
    G = [pave(0.42, 0.06, 0.42, p2, r=0.006, n=1), pave(0.36, 0.05, 0.36, p, 0, 0, 0.06, r=0.006, n=1), pave(0.27, 0.86, 0.27, p, 0, 0, 0.11, r=0.004, n=1)]
    for x in (-1, 1):
        for y in (-1, 1): G.append(pave(0.055, 0.84, 0.055, p2, x * 0.122, y * 0.122, 0.11, r=0.004, n=1))
    for k in range(3): G.append(pave(0.05, 0.13, 0.012, nuit, 0, -0.137, 0.2 + k * 0.24, r=0)); G.append(pave(0.082, 0.014, 0.022, p2, 0, -0.139, 0.188 + k * 0.24, r=0)); q = pave(0.012, 0.13, 0.05, nuit, 0.137, 0, 0.2 + k * 0.24, r=0); G.append(q); q = pave(0.012, 0.13, 0.05, nuit, -0.137, 0, 0.2 + k * 0.24, r=0); G.append(q)
    z = 0.95; G += [pave(0.35, 0.03, 0.35, p2, 0, 0, z, r=0.006, n=1), pave(0.31, 0.33, 0.31, p, 0, 0, z + 0.03, r=0.005, n=1), pave(0.38, 0.026, 0.38, p2, 0, 0, z + 0.36, r=0.006, n=1)]
    for a in (0, 90, -90):
        c = [cylindre(0.122, 0.012, blanc, n=40, biais=0.002), tore(0.123, 0.013, l, z=0.008, u=40, v=8), cylindre(0.012, 0.022, l, n=12, biais=0.002)]
        for i in range(12): m = pave(0.007 if i % 3 else 0.013, 0.003, 0.02 if i % 3 else 0.028, nuit, r=0); m.data.transform(Matrix.Translation((0, 0.098, 0.012))); c.append(placer(m, rz=-30 * i))
        for lon, larg, ang in ((0.062, 0.014, -60), (0.088, 0.01, 60)): m = pave(larg, 0.004, lon, nuit, r=0); m.data.transform(Matrix.Translation((0, lon / 2 - 0.01, 0.015))); c.append(placer(m, rz=ang))
        f = fondre(c, 'cadran'); f.data.transform(Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Translation((0, -0.155, z + 0.195)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); G.append(f)
    # le toit : une pyramide d'ardoise un peu creusée, une boule de laiton
    bm = bmesh.new(); an = [[bm.verts.new((s * r, t * r, h)) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for r, h in ((0.2, 0), (0.135, 0.09), (0.07, 0.24), (0.012, 0.44))]; [bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i])) for a, b in zip(an, an[1:]) for i in range(4)]; bm.faces.new(an[-1]); t = _toit(bm, ard); t.location = (0, 0, z + 0.386); G.append(t)
    G += [sphere(0.024, l, 0, 0, z + 0.84, 14, 8), tige((0, 0, z + 0.84), (0, 0, z + 0.96), 0.006, l, 8)]; return fondre(G, 'horloge')
def arbre(h, r, graine=0):
    f, b = matiere('feuillage', '#5F8F63', rugueux=0.85, translucide=0.1, relief=(0.5, 34.0)), matiere('bois', '#7A5A3C', rugueux=0.8); G = [tige((0, 0, 0), (0, 0, h), 0.014, b, 8)]
    for i in range(5): a = i * 2.4 + graine; k = 0.72 + 0.28 * math.sin(i * 3.1 + graine); G.append(sphere(r * k, f, math.cos(a) * r * 0.42 * (i > 0), math.sin(a) * r * 0.42 * (i > 0), h + (0.35 * r if i == 0 else math.sin(i * 1.9) * r * 0.3), 14, 9))
    return fondre(G, 'arbre')
def monde():
    a = arbre(0.17, 0.115); b = arbre(0.13, 0.09, 1.3); b.location = (0.2, -0.1, 0); arbres = fondre([a, b], 'arbres')
    return [('palais', palais(), (-0.76, 0.44), 24), ('horloge', horloge(), (0.96, 0.42), -22), ('arbres', arbres, (-1.06, -0.5), 0), ('pile', pile(3, 0.16, or_fin()), (1.08, -0.5), 0)]
