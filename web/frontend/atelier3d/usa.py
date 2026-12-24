"""Les États-Unis : une tour art déco, un immeuble de brique et son réservoir, un taxi jaune."""
from commun import *
from commun import _mats

COULEURS = dict(couleur='#A8324A', fonce='#5E1626', clair='#FBE0DC')

def vitres(nom, teinte, lumiere, etage, pas):
    """Des fenêtres peintes dans la matière : quelques-unes sont allumées."""
    if nom in _mats: return _mats[nom]
    m = matiere(nom, teinte, rugueux=0.2, vernis=0.3); N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; co = N.new('ShaderNodeTexCoord'); se = N.new('ShaderNodeSeparateXYZ'); L.new(co.outputs['Object'], se.inputs[0])
    def mo(op, a, b=None): q = N.new('ShaderNodeMath'); q.operation = op; [L.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b)) if v is not None]; return q.outputs[0]
    ez = mo('DIVIDE', se.outputs['Z'], etage); ex = mo('DIVIDE', mo('ADD', se.outputs['X'], se.outputs['Y']), pas); fz = mo('FRACT', ez); allege = mo('LESS_THAN', fz, 0.3)
    cb = N.new('ShaderNodeCombineXYZ'); L.new(mo('FLOOR', ez), cb.inputs[2]); L.new(mo('FLOOR', ex), cb.inputs[0]); wn = N.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '3D'; L.new(cb.outputs[0], wn.inputs['Vector']); al = mo('MULTIPLY', mo('GREATER_THAN', wn.outputs['Value'], 0.66), mo('SUBTRACT', 1.0, allege))
    mi = N.new('ShaderNodeMix'); mi.data_type = 'RGBA'; mi.inputs['A'].default_value = (*rgb(teinte), 1); mi.inputs['B'].default_value = (*rgb(lumiere), 1); L.new(allege, mi.inputs['Factor']); L.new(mi.outputs['Result'], p.inputs['Base Color']); p.inputs['Emission Color'].default_value = (*rgb('#FFD48A'), 1); L.new(mo('MULTIPLY', al, 0.85), p.inputs['Emission Strength']); return m
def etage(l, p, h, n, m, pierre, vitre):
    """Un étage de la tour : un cœur vitré, des nervures de pierre sur ses quatre faces, un couronnement."""
    G = [pave(l - 0.03, h, p - 0.03, vitre, r=0)]
    for k in range(n + 1): x = -l / 2 + 0.013 + k * (l - 0.026) / n; g = 0.03 if k in (0, n) else 0.016; G += [pave(g, h + (0.0 if k in (0, n) else 0.015), 0.026, pierre, x, s * (p / 2 - 0.013), 0, r=0) for s in (-1, 1)]
    for k in range(1, m): y = -p / 2 + 0.013 + k * (p - 0.026) / m; G += [pave(0.026, h + 0.015, 0.016, pierre, s * (l / 2 - 0.013), y, 0, r=0) for s in (-1, 1)]
    G.append(pave(l - 0.05, 0.03, p - 0.05, pierre, 0, 0, h, r=0.004, n=1)); return G
def tour():
    p, v, a, l = platre('#F2E6D2'), vitres('vitres', '#24414D', '#B9A88C', 0.058, 0.055), acier(), laiton(); G = [pave(0.62, 0.05, 0.52, platre('#D9C8AC'), r=0.006, n=1)]; z = 0.05
    for l0, p0, h, n, m in ((0.56, 0.46, 0.5, 8, 6), (0.46, 0.37, 0.36, 7, 5), (0.35, 0.28, 0.26, 5, 4), (0.24, 0.2, 0.15, 3, 3)):
        for o in etage(l0, p0, h, n, m, p, v): o.location.z += z; G.append(o)
        z += h + 0.012
    G += [pave(0.17, 0.05, 0.15, p, 0, 0, z, r=0.004, n=1), cylindre(0.062, 0.07, a, 0, 0, z + 0.05, 0.045, n=20), cylindre(0.036, 0.09, a, 0, 0, z + 0.12, 0.012, n=16), tige((0, 0, z + 0.2), (0, 0, z + 0.4), 0.006, a, 8), sphere(0.012, l, 0, 0, z + 0.4, 8, 6)]
    G += [pave(0.12, 0.13, 0.02, matiere('ombre', '#2A2A26', rugueux=0.9), 0, -0.236, 0.05, r=0), pave(0.19, 0.018, 0.07, l, 0, -0.25, 0.185, r=0.004, n=1)]; return fondre(G, 'tour')
def brique():
    if 'brique' in _mats: return _mats['brique']
    m = matiere('brique', '#B25A45', rugueux=0.8); N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; b = N.new('ShaderNodeTexBrick'); b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = 0.05; b.inputs['Row Height'].default_value = 0.02; b.inputs['Mortar Size'].default_value = 0.0022; b.inputs['Color1'].default_value = (*rgb('#B8604A'), 1); b.inputs['Color2'].default_value = (*rgb('#A34C3A'), 1); b.inputs['Mortar'].default_value = (*rgb('#D9B9A2'), 1)
    co = N.new('ShaderNodeTexCoord'); se = N.new('ShaderNodeSeparateXYZ'); L.new(co.outputs['Object'], se.inputs[0]); ad = N.new('ShaderNodeMath'); L.new(se.outputs['X'], ad.inputs[0]); L.new(se.outputs['Y'], ad.inputs[1]); cb = N.new('ShaderNodeCombineXYZ'); L.new(ad.outputs[0], cb.inputs[0]); L.new(se.outputs['Z'], cb.inputs[1]); L.new(cb.outputs[0], b.inputs['Vector']); L.new(b.outputs['Color'], p.inputs['Base Color']); return m
def immeuble():
    br, p, v, bois, fer = brique(), platre('#EAD9BE'), matiere('verre brun', '#23343A', rugueux=0.12, vernis=0.6), matiere('bois', '#8A5F3E', rugueux=0.75), matiere('fer', '#2E3436', metal=0.6, rugueux=0.5); L, P, H = 0.46, 0.4, 0.84; ch = matiere('allume', '#FFD48A', emission=0.9)
    G = [pave(L, H, P, br, r=0), pave(L + 0.03, 0.17, P + 0.03, p, r=0.005, n=1), pave(L + 0.05, 0.035, P + 0.05, p, 0, 0, H, r=0.006, n=1), pave(L + 0.02, 0.05, P + 0.02, br, 0, 0, H + 0.035, r=0), pave(L + 0.045, 0.014, P + 0.045, p, 0, 0, H + 0.085, r=0.003, n=1)]
    for j in range(5):
        for i in range(4): x, z = -0.168 + i * 0.112, 0.215 + j * 0.122; w = ch if (i * 3 + j * 5) % 7 == 1 else v; G += [pave(0.062, 0.082, 0.012, w, x, -P / 2, z, r=0), pave(0.076, 0.012, 0.024, p, x, -P / 2 - 0.002, z - 0.012, r=0), pave(0.076, 0.012, 0.016, p, x, -P / 2 - 0.002, z + 0.082, r=0), pave(0.006, 0.082, 0.016, p, x, -P / 2 - 0.001, z, r=0)]
        for i in range(3):
            for s in (-1, 1): y, z = -0.12 + i * 0.12, 0.215 + j * 0.122; w = ch if (i * 5 + j * 3) % 7 == 2 else v; G += [pave(0.012, 0.082, 0.062, w, s * L / 2, y, z, r=0), pave(0.022, 0.012, 0.076, p, s * L / 2, y, z - 0.012, r=0), pave(0.016, 0.012, 0.076, p, s * L / 2, y, z + 0.082, r=0)]
    G += [pave(0.09, 0.125, 0.02, fer, 0, -P / 2 - 0.012, 0, r=0), pave(0.17, 0.02, 0.1, laque('#A8324A'), 0, -P / 2 - 0.05, 0.135, r=0.004, n=1)] + [pave(0.1, 0.075, 0.012, v, x, -P / 2 - 0.014, 0.04, r=0) for x in (-0.145, 0.145)]
    z = H + 0.1; G += [tige((x, y + 0.03, z - 0.02), (x * 0.85, y * 0.85 + 0.03, z + 0.13), 0.008, fer, 6) for x in (-0.07, 0.07) for y in (-0.07, 0.07)]; G += [cylindre(0.105, 0.012, fer, 0, 0.03, z + 0.125, n=24, biais=0.002), cylindre(0.092, 0.17, bois, 0, 0.03, z + 0.137, n=24, biais=0.003), tore(0.094, 0.004, fer, 0, 0.03, z + 0.17, 24, 6), tore(0.094, 0.004, fer, 0, 0.03, z + 0.26, 24, 6), tourne([(0.108, 0), (0.0, 0.085)], fer, 24)]; G[-1].location = (0, 0.03, z + 0.305); G.append(pave(0.1, 0.07, 0.1, br, -0.15, 0.1, z - 0.02, r=0)); return fondre(G, 'immeuble')
def taxi():
    j, n, v, a, b = laque('#F6B81A', 0.22), matiere('gomme', '#16191B', rugueux=0.7), matiere('pare-brise', '#142A31', rugueux=0.06, vernis=0.8), acier(), matiere('blanc', '#FBF8F0', rugueux=0.4); W = 0.25
    bas = decoupe([trace('M -0.3 0.055 L -0.305 0.1 Q -0.303 0.142 -0.26 0.15 L -0.16 0.158 L 0.13 0.158 L 0.255 0.145 Q 0.3 0.138 0.305 0.1 L 0.302 0.055 L 0.245 0.05 Q 0.235 0.118 0.178 0.118 Q 0.12 0.118 0.112 0.05 L -0.112 0.05 Q -0.12 0.118 -0.178 0.118 Q -0.235 0.118 -0.245 0.05 Z'.replace(' Z', ''), 1, 6)], W, j, biais=0.02, n=3)
    haut = decoupe([trace('M -0.19 0.15 L -0.145 0.232 Q -0.135 0.25 -0.11 0.25 L 0.045 0.25 Q 0.068 0.25 0.08 0.234 L 0.142 0.15', 1, 5)], W - 0.036, v, biais=0.014, n=3); toit = decoupe([trace('M -0.142 0.236 Q -0.132 0.258 -0.108 0.258 L 0.044 0.258 Q 0.068 0.258 0.078 0.236', 1, 5)], W - 0.03, j, biais=0.01, n=3)
    G = []
    for o, w in ((bas, W), (haut, W - 0.036), (toit, W - 0.03)): o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, -w / 2))); G.append(o)
    for x in (-0.028, 0.142 - 0.002, -0.186): pass
    G += [pave(0.016, 0.09, W - 0.018, j, -0.03, 0, 0.155, r=0.002, n=1)]
    for x in (-0.178, 0.178):
        for s in (-1, 1): r = cylindre(0.057, 0.045, n, n=24, biais=0.01); h = cylindre(0.033, 0.05, a, n=18, biais=0.006); w = fondre([r, h], 'roue'); w.data.transform(Matrix.Translation((x, s * (W / 2 + 0.004), 0.057)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, -0.045 + 0.008))) ; G.append(w)
    for i in range(12): G += [pave(0.018, 0.012, 0.003, n if (i + k) % 2 else b, -0.1 + i * 0.018, s * (W / 2 + 0.0005), 0.108 + k * 0.012, r=0) for k in (0, 1) for s in (-1, 1)]
    G += [pave(0.09, 0.034, 0.05, b, -0.032, 0, 0.258, r=0.008), pave(0.012, 0.022, W - 0.02, a, 0.306, 0, 0.062, r=0.005, n=1), pave(0.012, 0.022, W - 0.02, a, -0.306, 0, 0.062, r=0.005, n=1)]
    for s in (-1, 1): q = cylindre(0.017, 0.012, matiere('phare', '#FFF4D8', emission=0.7), n=14, biais=0.003); q.data.transform(Matrix.Translation((0.298, s * 0.088, 0.11)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')); G.append(q); G.append(pave(0.012, 0.024, 0.036, matiere('feu', '#C22A2A', rugueux=0.3), -0.3, s * 0.088, 0.1, r=0.003, n=1))
    return fondre(G, 'taxi')
def monde(): return [('tour', tour(), (-0.86, 0.46), 20), ('immeuble', immeuble(), (0.9, 0.42), -20), ('taxi', taxi(), (0.78, -0.7), -33)]
