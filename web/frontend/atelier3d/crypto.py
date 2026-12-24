"""La crypto : une pièce sur son présentoir, un cristal serti, une chaîne de blocs laqués, trois pièces empilées."""
from commun import *

COULEURS = dict(couleur='#2D46C9', fonce='#16246F', clair='#DDE4FF')

def cristal(r, h1, h2, mat, n=8):
    """Une pierre taillée : une couronne, une ceinture fine, un pavillon."""
    bm = bmesh.new(); an = lambda R, z, d=0: [bm.verts.new((R * math.cos((i + d) / n * TAU), R * math.sin((i + d) / n * TAU), z)) for i in range(n)]
    A0, B, C, D = bm.verts.new((0, 0, -h2)), an(r, -0.02), an(r, 0.02), an(r * 0.56, h1 * 0.62, 0.5); T = bm.verts.new((0, 0, h1))
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((A0, B[j], B[i])); bm.faces.new((B[i], B[j], C[j], C[i])); bm.faces.new((C[i], C[j], D[i])); bm.faces.new((D[i], C[j], D[j])); bm.faces.new((D[i], D[j], T))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return _bm_plat(bm, mat)
def _bm_plat(bm, mat):
    me = bpy.data.meshes.new('cristal'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('cristal', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); biseau(o, 0.006, 2, 5); return adoucir(o, 12)

def bloc(c, mat, trait):
    """Un bloc : un cube laqué, un panneau rentré sur chaque face, trois lignes d'écriture."""
    P = [pave(c, c, c, mat, r=c * 0.09, n=3)]
    for a in range(4):
        G = [pave(c * 0.62, c * 0.62, 0.01, matiere('fond' + mat.name, trait, rugueux=0.45), 0, -c / 2 - 0.0012, c * 0.19, r=0.004)]
        for k, l in enumerate((0.44, 0.44, 0.26)): G.append(pave(c * l, c * 0.05, 0.008, laiton(), -c * (0.22 - l / 2), -c / 2 - 0.006, c * (0.62 - k * 0.13), r=0.002))
        f = fondre(G, 'face'); f.data.transform(Matrix.Rotation(a * TAU / 4, 4, 'Z')); P.append(f)
    return fondre(P, 'bloc')

def monde():
    bleu, nuit, ivoire = laque('#3A55DC'), laque('#1B2B86', 0.32), laque('#F4F0E6', 0.35)
    # la pièce, tenue par un petit présentoir
    p = piece('b', 0.5, or_fin(), or_fin(), crochets=True); placer(p, 0, 0.0, 0.075, rx=-7)
    s1 = pave(0.62, 0.05, 0.3, nuit, 0, 0.0, 0, r=0.02, n=3); s2 = pave(0.34, 0.075, 0.075, laiton(), 0, -0.085, 0.045, r=0.012); s3 = pave(0.34, 0.12, 0.06, laiton(), 0, 0.09, 0.045, r=0.012)
    grande = fondre([p, s1, s2, s3], 'piece')
    # le cristal, dans une griffe de laiton
    verre = matiere('cristal', '#8FA6FF', rugueux=0.04, verre=0.75, echelle=3); c = cristal(0.31, 0.44, 0.5, verre); c.data.transform(Matrix.Translation((0, 0, 0.72)) @ Matrix.Rotation(0.2, 4, 'Z'))
    G = [c, cylindre(0.24, 0.055, nuit, n=64, biais=0.018), cylindre(0.17, 0.02, laiton(), z=0.055, n=48), cylindre(0.028, 0.13, laiton(), z=0.07, n=20), tore(0.165, 0.013, laiton(), z=0.47)]
    for i in range(4):
        a = i / 4 * TAU + 0.55; x, y = math.cos(a), math.sin(a); G += [tige((x * 0.025, y * 0.025, 0.17), (x * 0.165, y * 0.165, 0.47), 0.011, laiton()), tige((x * 0.165, y * 0.165, 0.47), (x * 0.302, y * 0.302, 0.7), 0.011, laiton()), sphere(0.02, laiton(), x * 0.302, y * 0.302, 0.705, 14, 8)]
    pierre = fondre(G, 'cristal')
    # la chaîne : elle suit le bord du cadran
    C, R, k = [], 1.1, 0.25
    pos = [(R * math.sin(a), -R * math.cos(a), a) for a in (0.46, 0.84, 1.22)]
    for i, (x, y, a) in enumerate(pos):
        b = bloc(k, (bleu, ivoire, nuit)[i], ('#22379F', '#D9D2C2', '#0F1A57')[i]); C.append(placer(b, x, y, 0, rz=math.degrees(a)))
    for (x0, y0, _), (x1, y1, _) in zip(pos, pos[1:]):
        for z in (0.085, 0.165): C.append(tige((x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3, z), (x0 + (x1 - x0) * 0.7, y0 + (y1 - y0) * 0.7, z), 0.014, laiton()))
    chaine = fondre(C, 'chaine'); mx, my = pos[1][0], pos[1][1]; chaine.data.transform(Matrix.Translation((-mx, -my, 0)))
    return [('piece', grande, (-0.92, 0.3), 24), ('cristal', pierre, (0.92, 0.42), 0), ('chaine', chaine, (mx, my), 0), ('pile', pile(3, 0.17, or_fin()), (-1.0, -0.56), 0)]
