"""Les images des bilans (administration, /admin/insights), aux couleurs du site : voir `planche.py`.

Quatre images par bilan, en base64 : les hausses et les baisses, la carte des marchés, l'humeur des cryptos et la plus
forte hausse. Rien n'est inventé : ce que la source n'a pas rendu ne se dessine pas, et l'image manque.
"""
import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Dict
from zoneinfo import ZoneInfo

import numpy as np
from matplotlib.patches import FancyBboxPatch, Wedge

from ..routes._fr import _MOIS, heure_fr, prix_fr
from .market_data import sans_vix
from .planche import BAISSE, ENCRE, FILET, GRIS, HAUSSE, PETROLE, PRECISION, Planche, jour_court, pourcent

logger = logging.getLogger(__name__)

PARIS = ZoneInfo("Europe/Paris")
CRAIE = "#FFFFFF"
DUREE = {"day": "en 24 heures", "week": "en une semaine", "month": "en un mois"}
BANDE = {"day": "24 heures", "week": "Une semaine", "month": "Un mois"}
FORT = {"day": 4.0, "week": 8.0, "month": 15.0}        # à partir de là, une case de la carte est à sa pleine couleur
# Un dessin à la fois : matplotlib partage ses polices entre les images.
_UN_A_LA_FOIS = ThreadPoolExecutor(max_workers=1, thread_name_prefix="bilan")


def _pied() -> str:
    d = datetime.now(PARIS)
    return f"Cours réels, lus le {'1er' if d.day == 1 else d.day} {_MOIS[d.month - 1]} {d.year} à {heure_fr(d)}.\nPour apprendre, pas un conseil."


def generate_performance_chart(snapshot: Dict[str, Any], period: str = "week") -> str:
    """Dans chaque région, les deux premiers et le dernier. En largeur."""
    lignes = []
    for region in snapshot.values():
        actifs = sans_vix(region.get("assets", []))
        lignes += [(a["name"], region["label"], a["change_pct"]) for a in actifs[:2] + (actifs[-1:] if len(actifs) > 2 else [])]
    if not lignes:
        return ""
    lignes.sort(key=lambda x: -x[2])
    p = Planche("landscape", f"Les marchés {DUREE.get(period, '')}".strip(), "Notre liste : dans chaque région, les deux premiers et le dernier", _pied())
    g, y0, d, y1 = p.dedans
    pas = (y1 - y0) / len(lignes)
    noms = max(p.large(nom, 32) for nom, _, _ in lignes)
    regions = max(p.large(r, 28) for _, r, _ in lignes)
    debut = g + noms + 24 + regions + 40
    # la place d'un nombre de chaque côté : le zéro se pose là où les plus longues barres tiennent
    chiffre = p.large("+100,0\u00a0%", 32) + 24
    bas, haut = min(0, min(v for *_, v in lignes)), max(0, max(v for *_, v in lignes))
    gauche, droite = debut + (chiffre if bas < 0 else 0), d - (chiffre if haut > 0 else 0)
    k = (droite - gauche) / ((haut - bas) or 1)
    zero = gauche - bas * k
    p.fond.plot([zero, zero], [y0, y1], color=FILET, lw=2, zorder=2)
    for i, (nom, region, v) in enumerate(lignes):
        y = y0 + pas * (i + .5)
        p.texte(g, y + 11, nom, 32, ENCRE)
        p.texte(g + noms + 24, y + 10, region, 28, PRECISION)
        long = max(abs(v) * k, 3)
        p.fond.barh(y, long, min(30, pas * .6), left=zero if v >= 0 else zero - long, color=_sens(v), zorder=3)
        p.texte(zero + (long + 14 if v >= 0 else -long - 14), y + 11, pourcent(v), 32, ENCRE, ancre="left" if v >= 0 else "right")
    return p.png()


def generate_price_chart(asset: Dict[str, Any], period: str = "week") -> str:
    """L'actif en tête : ses bougies sur la durée du bilan, en blanc, et ce qui venait avant. En portrait."""
    bougies = asset.get("ohlcv") or []
    if len(bougies) < 2:
        return ""
    v = float(asset["change_pct"])
    p = Planche("portrait", asset["name"], f"En tête de notre liste : {pourcent(v)} {DUREE.get(period, '')}".strip(), _pied())
    g, y0, d, y1 = p.dedans
    o, h, l, c = (np.array([b[k] for b in bougies], dtype=float) for k in ("open", "high", "low", "close"))
    dernier = prix_fr(c[-1], asset.get("ticker"))
    marge = p.large(dernier, 31) + 44
    n, large = len(c), d - g - marge
    ax = p.graphique(g, y0 + 44, large, y1 - y0 - 44 - 72)
    debut = min(asset.get("depuis", 0), n - 1)
    ax.axvspan(debut - .5, n - .5, color=CRAIE, lw=0, zorder=-1)
    p.texte(g + ((debut + n - 1) / 2 + .8) / (n + .6) * large, y0 + 24, BANDE.get(period, ""), 31, ENCRE, ancre="center")
    p.bougies(ax, o, h, l, c)
    air = (h.max() - l.min()) * .06 or abs(c[-1]) * .01
    p.echelle(ax, l.min() - air, h.max() + air, loin_de=(c[-1],))
    p.dernier(ax, c[-1], dernier)
    quand = [datetime.strptime(b["date"], "%Y-%m-%d %H:%M") for b in bougies]
    if period == "day":        # des bougies d'une heure : la première de chaque jour, sans que deux dates se touchent
        reperes = []
        for i in range(n):
            if (i == 0 or quand[i].date() != quand[i - 1].date()) and (not reperes or (i - reperes[-1]) * large / n > 130):
                reperes.append(i)
    else:
        reperes = sorted(set(np.linspace(n * .08, n - 1 - n * .08, min(4, n)).round().astype(int).tolist()))
    p.dates(ax, [(i, jour_court(quand[i])) for i in reperes if n < 8 or i > 0])
    return p.png()


def generate_fear_greed_gauge(value: int, mot: str, period: str = "week") -> str:
    """L'indice de peur et d'avidité, de 0 à 100 : un arc qui se remplit. Carré."""
    v = max(0, min(100, int(value)))
    p = Planche("square", "L’humeur des cryptos", "Indice de peur et d’avidité, de 0 à 100", _pied().replace("Cours réels, lus", "Source : alternative.me, lu"))
    g, y0, d, y1 = p.dedans
    x, y, r, large = (g + d) / 2, y0 + 450, 420, 88
    # vers le haut sur une page où les hauteurs descendent : les angles vont de 180 (à gauche) à 360 (à droite)
    p.fond.add_patch(Wedge((x, y), r, 180, 360, width=large, fc=FILET, ec="none", zorder=2))
    if v:
        p.fond.add_patch(Wedge((x, y), r, 180, 180 + 1.8 * v, width=large, fc=PETROLE, ec="none", zorder=3))
    p.texte(x, y - 100, str(v), 210, ENCRE, True, ancre="center")
    p.texte(x, y - 24, mot, 52, ENCRE, ancre="center")
    p.texte(x - r + large / 2, y + 48, "Peur", 34, PRECISION, ancre="center")
    p.texte(x + r - large / 2, y + 48, "Avidité", 34, PRECISION, ancre="center")
    p.texte(x, y1 - 34, "Il dit l’humeur du moment, pas la suite.", 40, ENCRE, ancre="center")
    return p.png()


def generate_sector_heatmap(snapshot: Dict[str, Any], period: str = "week") -> str:
    """Une colonne par région, une case par actif, d'autant plus colorée que le prix a bougé. En largeur."""
    regions = [(r["label"], sans_vix(r["assets"])) for r in snapshot.values() if r.get("assets")]
    if not regions:
        return ""
    p = Planche("landscape", "La carte des marchés", f"Ce que chaque prix a fait {DUREE.get(period, '')} : en vert il monte, en rouge il baisse", _pied())
    g, y0, d, y1 = p.dedans
    colonne, rang = (d - g + 20) / len(regions), (y1 - y0 - 56) / 8
    for i, (nom, actifs) in enumerate(regions):
        x = g + i * colonne
        p.texte(x + 4, y0 + 24, nom, 34, ENCRE, True)
        for j, a in enumerate(_huit(actifs)):
            y, v = y0 + 56 + j * rang, float(a["change_pct"])
            p.fond.add_patch(FancyBboxPatch((x, y), colonne - 20, rang - 12, boxstyle="round,pad=0,rounding_size=16", ec="none", zorder=2,
                                            fc=_teinte(_sens(v), min(1, abs(v) / FORT.get(period, 8)))))
            t = y + (rang - 12) / 2 + 10
            chiffre = p.texte(x + colonne - 20 - 18, t, pourcent(v), 30, ENCRE, ancre="right")
            place = colonne - 20 - 36 - 16 - chiffre.get_window_extent(p.fig.canvas.get_renderer()).width
            p.texte(x + 18, t, a["name"], 30, ENCRE, largeur=place)
    return p.png()


def _sens(v: float) -> str:
    """La couleur d'une variation, telle qu'elle s'écrit : « 0,0 % » n'en a pas."""
    v = round(v, 1)
    return HAUSSE if v > 0 else BAISSE if v < 0 else GRIS


def _huit(actifs: list) -> list:
    """Les actifs arrivent du plus fort au plus faible : au-delà de huit, on garde les deux bouts."""
    return actifs if len(actifs) <= 8 else actifs[:4] + actifs[-4:]


def _teinte(couleur: str, force: float) -> tuple:
    """De la craie à la couleur : l'encre se lit toujours dessus."""
    part = .10 + .45 * force
    return tuple(1 - part + part * int(couleur[i:i + 2], 16) / 255 for i in (1, 3, 5))


def _sans_casse(dessin, *a) -> str:
    try:
        return dessin(*a)
    except Exception as e:
        logger.error("%s : %s", dessin.__name__, e)
        return ""


async def generate_all_charts(snapshot: Dict, fear_greed: Dict, period: str) -> Dict[str, str]:
    """Les quatre images, en base64. Une image vide : la source n'a pas répondu."""
    tetes = [r["top"] for r in snapshot.values() if r.get("top")]
    premier = max(tetes, key=lambda a: a["change_pct"]) if tetes else {}
    faire = [(generate_performance_chart, snapshot, period), (generate_sector_heatmap, snapshot, period),
             (generate_fear_greed_gauge, fear_greed["value"], fear_greed["label"], period) if fear_greed.get("lu", True) else None,
             (generate_price_chart, premier, period)]
    boucle = asyncio.get_running_loop()
    images = [await boucle.run_in_executor(_UN_A_LA_FOIS, _sans_casse, *f) if f else "" for f in faire]
    return dict(zip(("performance", "heatmap", "fear_greed", "top_asset"), images))
