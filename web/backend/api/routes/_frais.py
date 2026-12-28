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

LA TAXE FRANÇAISE s'ajoute à l'achat au comptant d'une grande action dont le
siège est en France : 0,4 %, sur ce que l'on garde le soir. Revendu le jour même,
un achat ne la paie pas : le simulateur la rend. Un ordre à découvert, avec un
levier ou par un turbo n'achète pas l'action : pas de taxe.

SIMPLIFICATIONS ASSUMÉES : pas de frais de nuit sur un CFD gardé plusieurs
jours ; le prix d'un turbo contient déjà son écart (_turbo.py), on ne le compte
pas deux fois.

Une seule table pour tout le site : le simulateur, l'atelier des stratégies et
le jeu (services/actifs_facade.py). L'écran fait le même calcul avant l'ordre
(facade/couts.js, lib/frais.ts) et un essai compare les deux. Le serveur tranche,
et une position garde les frais de son ouverture : changer de courtier ne touche
pas un trade déjà en cours.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

from ..temps import aujourdhui_paris, jour_paris

TAUX_MOYEN = 0.001          # actions, fonds, crypto : 0,1 % par ordre
TAUX_MOYEN_SERRE = 0.0002   # devises, indices, matières premières : 0,02 %
FRAIS_MAXI = 50.0

TAXE = 0.004                # taxe sur les transactions financières, à l'achat
# Les actions du site dont l'achat est taxé, d'après la liste officielle : sociétés
# françaises de plus d'un milliard d'euros au 1er décembre 2026 (BOI-ANNX-000467,
# version du 16 décembre 2026). La liste change chaque année : à relire en décembre.
# Airbus, Eurofins, STMicroelectronics, Euronext, Pluxee et SES, cotées à Paris, ont
# leur siège ailleurs.
TAXEES = frozenset(f"{s}.PA" for s in (
    "AI ALO CS BNP EN CAP CA SGO ACA BN DSY EDEN ENGI EL RMS KER LR OR MC ML ORA RI PUB RNO SAF SAN SU GLE HO TTE "
    "URW VIE DG VIV SW AF AM BIM BVI DEC FDJU GTT NK NEX RUI SK TFI TKO COFA "
    "SOI ARG ABVX AC ADP AKE ALTA ATE AMUN AYV BB BOL CARM CLARI COV DBG FGR ELIS EMEIS RF ETL EXA EXENS FRVIA GFC "
    "GET ICAD IDL ITP IPN IPS LI FII MMT MAU MEDCL NANO OPM OVH PLNW RCO RXL DIM SCR SOP SPIE TEP TRI FR VK VCT "
    "VIRP VU MF").split())
# Deux indices dont le symbole ressemble à celui d'une action.
INDICES_NUS = frozenset({"FTSEMIB.MI", "000001.SS"})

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
    serre = s.startswith("^") or s.endswith(("=X", "=F")) or s in INDICES_NUS
    return TAUX_MOYEN_SERRE if serre else TAUX_MOYEN


def taxe_sur(symbol: str, mise: float, direction: str = "LONG", levier: float = 1, instrument: str = "cfd") -> float:
    """La taxe d'un achat, en euros, au centime."""
    comptant = direction == "LONG" and (levier or 1) <= 1 and (instrument or "cfd") == "cfd"
    if not comptant or (symbol or "").upper() not in TAXEES:
        return 0.0
    return math.floor(mise * TAXE * 100 + 0.5) / 100


def taxe_rendue(pos: dict) -> float:
    """Ce que rend une vente faite maintenant : toute la taxe si l'achat est du jour, rien ensuite."""
    return float(pos.get("taxe") or 0) if jour_paris(pos.get("created_at")) == aujourdhui_paris() else 0.0


def frais_de(courtier: str | None, tarif, symbol: str, turbo: bool = False) -> Frais:
    """Les frais d'un ordre, d'après les réglages du compte."""
    try:
        fixe = min(FRAIS_MAXI, max(0.0, float(str(tarif or 0).replace(",", "."))))
    except ValueError:
        fixe = 0.0
    if fixe > 0 or turbo or (courtier or "none") not in SANS_TARIF:
        return Frais(fixe=fixe)
    return Frais(taux=taux_moyen(symbol))
