"""Ce que coûte un ordre dans le simulateur.

Sans courtier choisi, acheter et revendre aussitôt ne coûtait rien : une série
d'essais rapides paraissait gagner de l'argent qu'elle aurait perdu en vrai.

DEUX FAÇONS DE PAYER, comme chez les courtiers :

  · un montant fixe par ordre : celui du courtier choisi dans les réglages, ou
    celui que la personne a tapé ;
  · à défaut, un COÛT MOYEN, en part de ce que l'ordre met sur le marché
    (montant × levier). Il tient lieu de commission et d'écart entre le prix
    d'achat et le prix de vente. Le même à l'ouverture et à la clôture, connu
    avant de valider.

LES DEUX TAUX sont des ordres de grandeur, lus en décembre 2026 sur les grilles
publiques d'IG, de Swissquote et d'eToro. Une action : 0,05 à 0,15 % par ordre.
Une devise, un indice, l'or ou le pétrole : 0,005 à 0,07 % pour l'aller-retour,
auxquels s'ajoute un peu de glissement. Le premier taux est celui que le site
retire de toutes ses mesures (_backtest.py, _strategie.py, nimbo_suivi.py), et
il l'y applique à tous les actifs : sans levier, c'est seulement plus prudent.
Avec un levier ×10, il ferait payer une devise vingt fois trop cher.

SIMPLIFICATIONS ASSUMÉES : pas de frais de nuit sur un CFD gardé plusieurs
jours ; le prix d'un turbo contient déjà son écart (_turbo.py), on ne le compte
pas deux fois.

L'écran fait le même calcul avant l'ordre (lib/frais.ts) et un essai compare les
deux. Le serveur tranche, et une position garde les frais de son ouverture :
changer de courtier ne touche pas un trade déjà en cours.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

TAUX_MOYEN = 0.001          # actions, fonds, crypto : 0,1 % par ordre
TAUX_MOYEN_SERRE = 0.0002   # devises, indices, matières premières : 0,02 %
FRAIS_MAXI = 50.0

# Les choix de courtier qui ne disent pas ce que coûte un ordre.
SANS_TARIF = ("none", "cfd")


@dataclass(frozen=True)
class Frais:
    """Ce que prend un ordre : un montant fixe, ou une part de l'exposition."""

    fixe: float = 0.0
    taux: float = 0.0

    def par_ordre(self, exposition: float) -> float:
        """En euros, au centime. Un ordre qui se paie coûte au moins un centime.

        Le demi-centime monte, comme `Math.round` à l'écran : `round` l'arrondit
        au chiffre pair, et 125 € d'action s'annonçaient à 0,13 € pour 0,12 €."""
        if self.taux <= 0:
            return round(self.fixe, 2)
        return max(0.01, math.floor(exposition * self.taux * 100 + 0.5) / 100)


def taux_moyen(symbol: str) -> float:
    s = (symbol or "").upper()
    serre = s.startswith("^") or s.endswith(("=X", "=F"))
    return TAUX_MOYEN_SERRE if serre else TAUX_MOYEN


def frais_de(courtier: str | None, tarif, symbol: str, turbo: bool = False) -> Frais:
    """Les frais d'un ordre, d'après les réglages du compte."""
    try:
        fixe = min(FRAIS_MAXI, max(0.0, float(str(tarif or 0).replace(",", "."))))
    except ValueError:
        fixe = 0.0
    if fixe > 0 or turbo or (courtier or "none") not in SANS_TARIF:
        return Frais(fixe=fixe)
    return Frais(taux=taux_moyen(symbol))
