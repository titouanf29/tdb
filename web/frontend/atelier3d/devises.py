"""Les devises : l'euro, le dollar, la livre sur leurs présentoirs, et une pile."""
from commun import *

COULEURS = dict(couleur='#24784F', fonce='#0F3E28', clair='#D5EEDF')

def presentoir(p, r, mat):
    k = r / 0.5; placer(p, 0, 0, 0.075 * k, rx=-7); return fondre([p, pave(0.62 * k, 0.05 * k, 0.3 * k, mat, r=0.02 * k, n=3), pave(0.34 * k, 0.075 * k, 0.075 * k, laiton(), 0, -0.085 * k, 0.045 * k, r=0.012 * k), pave(0.34 * k, 0.12 * k, 0.06 * k, laiton(), 0, 0.09 * k, 0.045 * k, r=0.012 * k)], 'piece')
def monde():
    v = laque('#17573A', 0.32)
    return [('euro', presentoir(piece('euro', 0.5, or_fin(), or_fin(), coeur=argent()), 0.5, v), (-0.92, 0.3), 24), ('dollar', presentoir(piece('dollar', 0.47, argent(), argent()), 0.47, v), (0.93, 0.32), -24), ('livre', presentoir(piece('livre', 0.25, cuivre(), cuivre()), 0.25, v), (0.98, -0.55), -26), ('pile', pile(4, 0.17, argent()), (-1.0, -0.56), 0)]
