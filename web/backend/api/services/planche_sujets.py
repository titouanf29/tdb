"""Un graphique par sujet de vidéo (administration, /admin/content-factory) : un vrai actif, ses vraies bougies, une idée.

Rien n'est inventé : sans prix, il n'y a pas d'image. Les calculs sont ceux du site (`_indicators.py`,
`dossier_actif.py`), faits sur toute la série, puis on n'en montre que la fin.
"""
from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from ..routes._fr import _MOIS, heure_fr, nombre_fr, prix_fr
from ..routes._indicators import atr_wilder, rsi_wilder
from .planche import BAISSE, BLEU, ENCRE, GRIS, HAUSSE, PRECISION, ROUILLE, Planche, _police, _pt, jour_court

PARIS = ZoneInfo("Europe/Paris")
CRAIE = "#FFFFFF"

# sujet : titre, symbole, période lue, bougie, dessin. La période donne de quoi calculer les moyennes longues.
SUJETS: dict[str, tuple[str, str, str, str, str]] = {
    "RSI":                     ("Le RSI", "BTC-USD", "1y", "1d", "rsi"),
    "MACD":                    ("Le MACD", "BTC-USD", "1y", "1d", "macd"),
    "EMA":                     ("Les moyennes mobiles", "GC=F", "1y", "1d", "moyennes"),
    "Bollinger Bands":         ("Les bandes de Bollinger", "ETH-USD", "1y", "1d", "bollinger"),
    "Volume":                  ("Le volume", "SPY", "1y", "1d", "volume"),
    "Stochastique":            ("Le stochastique", "BTC-USD", "1y", "1d", "stochastique"),
    "ATR":                     ("L’ATR", "BTC-USD", "1y", "1d", "atr"),
    # l'euro en bougies d'une heure : la source donne à ses bougies du jour une ouverture presque égale à la clôture
    "Ichimoku":                ("Le nuage Ichimoku", "EURUSD=X", "1mo", "1h", "ichimoku"),
    "Support & Résistance":    ("Supports et résistances", "EURUSD=X", "1mo", "1h", "niveaux"),
    "Chandelier Japonais":     ("Lire une bougie", "BTC-USD", "1y", "1d", "bougie"),
    "Tendance":                ("La tendance", "SPY", "2y", "1d", "tendance"),
    "Risk Management":         ("Combien risquer ?", "BTC-USD", "1y", "1d", "risque"),
    "Take Profit / Stop Loss": ("Le stop et l’objectif", "GC=F", "1y", "1d", "stop"),
    "Scalping":                ("Le scalping", "EURUSD=X", "5d", "5m", "moyennes"),
    "Swing Trading":           ("Le swing trading", "SPY", "1y", "1d", "moyennes"),
    "Day Trading":             ("Le day trading", "EURUSD=X", "5d", "15m", "rsi"),
}
_BOUGIE = {"1d": "une bougie par jour", "1h": "une bougie par heure",
           "15m": "une bougie toutes les 15 minutes", "5m": "une bougie toutes les 5 minutes"}


def sujet(nom: str) -> tuple[str, str, str, str, str]:
    """Un sujet tapé à la main garde son titre, et reçoit le premier graphique."""
    return SUJETS.get(nom) or (nom, *SUJETS["RSI"][1:])


def dessiner(nom: str, donnees: dict, actif: str, format: str = "portrait") -> Planche:
    """`donnees` : ce que rend `donnees_graphique` (market.py). `actif` : son nom sur le site."""
    titre, symbole, _, bougie, quoi = sujet(nom)
    b = pd.DataFrame(donnees["data"]).rename(columns={"timestamp": "t", "open": "o", "high": "h", "low": "l", "close": "c", "volume": "v"})
    fuseau = timezone.utc if bougie == "1d" else PARIS   # une bougie du jour porte sa date, les autres un instant
    b["quand"] = [datetime.fromtimestamp(t / 1000, tz=timezone.utc).astimezone(fuseau) for t in b.t]
    d = b.quand.iloc[-1]
    fin = f"{_jour(d)} {d.year}" + ("" if bougie == "1d" else f", {heure_fr(d)} à Paris")
    p = Planche(format, titre, f"{actif}, {_BOUGIE[bougie]}", f"Cours réels jusqu’au {fin}.\nPour apprendre, pas un conseil.")
    _DESSINS[quoi](p, b, symbole, bougie)
    return p


# ── La mise en place ─────────────────────────────────────────────────────────

def _jour(d) -> str:
    """« 1er décembre », « 28 décembre »"""
    return f"{'1er' if d.day == 1 else d.day} {_MOIS[d.month - 1]}"


def _reperes(quand: list, bougie: str, combien: int) -> list[tuple[int, str]]:
    """Où écrire une date : des jours bien répartis, ou des heures rondes."""
    n = len(quand)
    if bougie == "1d":
        return [(i, jour_court(quand[i])) for i in np.linspace(n * .06, n - 1 - n * .06, combien).round().astype(int)]
    if bougie == "1h":
        jours = []
        for i in range(1, n):     # autour d'un jour férié, deux jours se suivent de trop près : le premier suffit
            if quand[i].date() != quand[i - 1].date() and n * .05 < i < n * .97 and (not jours or i - jours[-1] > n * .19):
                jours.append(i)
        return [(i, jour_court(quand[i])) for i in jours]
    rondes = [i for i in range(n) if quand[i].minute == 0 and n * .03 < i < n * .97]
    pas = max(1, -(-len(rondes) // combien))
    return [(i, heure_fr(quand[i])) for i in rondes[::pas]]


def _prix(p: Planche, b: pd.DataFrame, symbole: str, bougie: str, haut: float, bas: float, n: int, courbes=(), vide: int = 0,
          dates: bool = True, compris=(), mots=None):
    """Les `n` dernières bougies entre ces deux hauteurs, et leurs courbes : (couleur, valeurs, épaisseur).

    `compris` : des prix que l'échelle doit contenir. `mots` : ce qu'on écrit dans la marge, {prix: mot}, à la place
    du dernier prix. Rend l'axe et la largeur de la marge."""
    v, (g, _, d, _) = b.tail(n), p.dedans
    dernier = float(v.c.iloc[-1])
    ecrits = mots or {dernier: prix_fr(dernier, symbole)}
    marge = max([p.large(x, 31) for e in ecrits.values() for x in e.split("\n")] + [p.large(prix_fr(dernier, symbole).split("\u00a0")[0], 31)]) + 40
    ax = p.graphique(g, haut, d - g - marge, bas - haut)
    p.bougies(ax, v.o, v.h, v.l, v.c, vide)
    tout = [v.l.min(), v.h.max(), *compris]
    for couleur, y, epais in courbes:
        y = np.asarray(y, dtype=float)[-n - vide:] if vide else np.asarray(y, dtype=float)[-n:]
        p.courbe(ax, y, couleur, epais)
        tout += [np.nanmin(y), np.nanmax(y)]
    bas_, haut_ = min(tout), max(tout)
    air = (haut_ - bas_) * .05
    p.echelle(ax, bas_ - air, haut_ + air, loin_de=ecrits, ecart=78 if mots else 54)     # la monnaie n'est écrite que sur le dernier prix
    if mots:
        for prix, mot in mots.items():
            p._a_droite(ax, prix, mot, ENCRE)
    else:
        p.dernier(ax, dernier, ecrits[dernier])
    if dates:
        p.dates(ax, _reperes(list(v.quand), bougie, 5 if p.format == "landscape" else 4))
    return ax, marge


def _panneau(p: Planche, marge: float, haut: float, bas: float, n: int, vide: int = 0):
    """Le second graphique, sous le premier, dans le même axe du temps."""
    g, _, d, _ = p.dedans
    ax = p.graphique(g, haut, d - g - marge, bas - haut)
    ax.set_xlim(-.8, n - .2 + vide)
    return ax


def _deux(p: Planche, legende=()) -> tuple[float, float, float, float]:
    """Le partage de la feuille en deux graphiques : haut et bas du premier, haut et bas du second."""
    g, y0, d, y1 = p.dedans
    y = p.legende(g, y0 + 24, list(legende), d) + 24 if legende else y0
    fin = y1 - 72
    a = y + (fin - y) * (.64 if p.format == "portrait" else .6)
    return y, a - 34, a + 34, fin


def _un(p: Planche, legende=(), reste: float = 0) -> tuple[float, float]:
    g, y0, d, y1 = p.dedans
    y = p.legende(g, y0 + 24, list(legende), d) + 24 if legende else y0
    return y, y1 - 72 - reste


def _combien(p: Planche, portrait: int = 46, large: int = 80) -> int:
    return large if p.format == "landscape" else portrait


def _borne(p: Planche, b, symbole, bougie, courbes, de: int, a: int, legende, n: int) -> None:
    """Un indicateur de 0 à 100 sous le prix, avec sa zone du milieu en clair."""
    y, y1, y2, fin = _deux(p)
    ax, marge = _prix(p, b, symbole, bougie, y, y1, n, dates=False)
    g, _, d, _ = p.dedans
    p.legende(g, y2 + 14, legende, d)
    ax2 = _panneau(p, marge, y2 + 36, fin, n)
    ax2.axhspan(de, a, color=CRAIE, zorder=0)
    p.echelle(ax2, 0, 100, lambda v: nombre_fr(v, 0), valeurs=[de, a])
    for couleur, valeurs, epais in courbes:
        p.courbe(ax2, np.asarray(valeurs, dtype=float)[-n:], couleur, epais)
    p.dates(ax2, _reperes(list(b.quand.tail(n)), bougie, 5 if p.format == "landscape" else 4))


# ── Un dessin par idée ───────────────────────────────────────────────────────

def _rsi(p, b, symbole, bougie):
    r = rsi_wilder(b.c, 14)
    _borne(p, b, symbole, bougie, [(BLEU, r, 5)], 30, 70, [(BLEU, f"RSI sur 14 bougies : {nombre_fr(r.iloc[-1], 0)}")], _combien(p))


def _stochastique(p, b, symbole, bougie):
    bas, haut = b.l.rolling(14).min(), b.h.rolling(14).max()
    k = (100 * (b.c - bas) / (haut - bas).replace(0, np.nan)).rolling(3).mean()
    _borne(p, b, symbole, bougie, [(ROUILLE, k.rolling(3).mean(), 4), (BLEU, k, 5)], 20, 80,
           [(BLEU, f"%K : {nombre_fr(k.iloc[-1], 0)}"), (ROUILLE, "%D, sa moyenne")], _combien(p))


def _macd(p, b, symbole, bougie):
    def ema(s, n):
        return s.ewm(span=n, adjust=False).mean()
    n = _combien(p)
    ligne = ema(b.c, 12) - ema(b.c, 26)
    signal = ema(ligne, 9)
    y, y1, y2, fin = _deux(p)
    _, marge = _prix(p, b, symbole, bougie, y, y1, n, dates=False)
    g, _, d, _ = p.dedans
    p.legende(g, y2 + 14, [(BLEU, "MACD"), (ROUILLE, "Signal"), (GRIS, "L’écart entre les deux")], d)
    ax = _panneau(p, marge, y2 + 36, fin, n)
    vus = [x.to_numpy()[-n:] for x in (ligne, signal, ligne - signal)]
    borne = max(np.abs(x).max() for x in vus) * 1.12
    p.echelle(ax, -borne, borne, valeurs=None)
    p.noter(ax.bar(np.arange(n), vus[2], .68, color=GRIS, alpha=.55, zorder=3))
    p.courbe(ax, vus[1], ROUILLE, 4)
    p.courbe(ax, vus[0], BLEU, 5)
    p.dates(ax, _reperes(list(b.quand.tail(n)), bougie, 5 if p.format == "landscape" else 4))


def _moyennes(p, b, symbole, bougie):
    """Trois moyennes qui donnent plus de poids aux derniers prix ; deux suffisent quand les bougies sont courtes."""
    durees = [(BLEU, 9), (ROUILLE, 21), (GRIS, 50)] if bougie == "1d" else [(BLEU, 9), (ROUILLE, 21)]
    y, fin = _un(p, [(c, f"EMA {k}") for c, k in durees])
    _prix(p, b, symbole, bougie, y, fin, _combien(p, 60, 100), [(c, b.c.ewm(span=k, adjust=False).mean(), 5) for c, k in durees[::-1]])


def _tendance(p, b, symbole, bougie):
    n, m50, m200 = _combien(p, 110, 180), b.c.rolling(50).mean(), b.c.rolling(200).mean()
    y, fin = _un(p, [(BLEU, "Moyenne 50 jours"), (ROUILLE, "Moyenne 200 jours")], 52)
    _prix(p, b, symbole, bougie, y, fin, n, [(ROUILLE, m200, 5), (BLEU, m50, 5)])
    prix, a, z = b.c.iloc[-1], m50.iloc[-1], m200.iloc[-1]
    dit = ("Le prix est au-dessus de ses deux moyennes." if prix > max(a, z) else
           "Le prix est en dessous de ses deux moyennes." if prix < min(a, z) else "Le prix est entre ses deux moyennes.")
    _dire(p, dit)


def _dire(p: Planche, mots: str) -> None:
    """Une phrase sous le graphique, vérifiée par le calcul."""
    g, _, d, y1 = p.dedans
    p.texte(g, y1 - 6, mots, 36, ENCRE, largeur=d - g)


def _bollinger(p, b, symbole, bougie):
    n, milieu, ecart = _combien(p, 60, 100), b.c.rolling(20).mean(), b.c.rolling(20).std(ddof=0)
    haut, bas = milieu + 2 * ecart, milieu - 2 * ecart
    y, fin = _un(p, [(BLEU, "Bandes haute et basse"), (GRIS, "Moyenne 20 jours")])
    ax, _ = _prix(p, b, symbole, bougie, y, fin, n, [(GRIS, milieu, 4), (BLEU, haut, 5), (BLEU, bas, 5)])
    p.noter(ax.fill_between(np.arange(n), haut.to_numpy()[-n:], bas.to_numpy()[-n:], color=BLEU, alpha=.09, lw=0, zorder=1))


def _volume(p, b, symbole, bougie):
    n, moyenne = _combien(p), b.v.rolling(20).mean()
    y, y1, y2, fin = _deux(p)
    _, marge = _prix(p, b, symbole, bougie, y, y1, n, dates=False)
    g, _, d, _ = p.dedans
    p.legende(g, y2 + 14, [(GRIS, "Parts échangées, en millions"), (BLEU, "Moyenne 20 jours")], d)
    ax = _panneau(p, marge, y2 + 36, fin, n)
    v = b.v.to_numpy(dtype=float)[-n:] / 1e6
    p.echelle(ax, 0, v.max() * 1.08)
    p.noter(ax.bar(np.arange(n), v, .68, color=GRIS, alpha=.7, zorder=3))
    p.courbe(ax, moyenne.to_numpy()[-n:] / 1e6, BLEU, 5)
    p.dates(ax, _reperes(list(b.quand.tail(n)), bougie, 5 if p.format == "landscape" else 4))


def _atr(p, b, symbole, bougie):
    n, a = _combien(p), atr_wilder(b.h, b.l, b.c, 14)
    y, y1, y2, fin = _deux(p)
    _, marge = _prix(p, b, symbole, bougie, y, y1, n, dates=False)
    g, _, d, _ = p.dedans
    v = float(a.iloc[-1])
    v = round(v, 2 - int(np.floor(np.log10(v))))             # trois chiffres disent assez ce qu'est un jour ordinaire
    p.legende(g, y2 + 14, [(BLEU, f"ATR : un jour ordinaire, il bouge de {prix_fr(v, symbole, rond=True)}")], d)
    ax = _panneau(p, marge, y2 + 36, fin, n)
    v = a.to_numpy()[-n:]
    p.echelle(ax, 0, v.max() * 1.1)
    p.courbe(ax, v, BLEU, 5)
    p.dates(ax, _reperes(list(b.quand.tail(n)), bougie, 5 if p.format == "landscape" else 4))


def _ichimoku(p, b, symbole, bougie):
    """Les vraies lignes : le milieu entre le plus haut et le plus bas, sur 9, 26 et 52 bougies. Le nuage est
    dessiné 26 bougies en avant : il dépasse la dernière."""
    def milieu(k):
        return ((b.h.rolling(k).max() + b.l.rolling(k).min()) / 2).to_numpy()
    n, vide = _combien(p, 48, 84), 26
    tenkan, kijun, lent = milieu(9), milieu(26), milieu(52)
    a, z = ((tenkan + kijun) / 2)[-n - vide:], lent[-n - vide:]
    y, fin = _un(p, [(BLEU, "Tenkan (9)"), (ROUILLE, "Kijun (26)"), (GRIS, "Le nuage")])
    vus = [float(np.nanmin([a, z])), float(np.nanmax([a, z]))]
    ax, _ = _prix(p, b, symbole, bougie, y, fin, n, vide=0, compris=vus)
    ax.set_xlim(-.8, n - .2 + vide)
    x = np.arange(n + vide)
    p.noter(ax.fill_between(x, a, z, color=GRIS, alpha=.3, lw=0, zorder=1))
    p.courbe(ax, a, GRIS, 2, x=x)
    p.courbe(ax, z, GRIS, 2, x=x)
    p.courbe(ax, kijun[-n:], ROUILLE, 5)
    p.courbe(ax, tenkan[-n:], BLEU, 5)


def _nom_du_niveau(x: dict) -> str:
    """Une résistance : le prix y a déjà cessé de monter. Un support : il y a déjà cessé de baisser. Au-dessus du prix,
    un niveau fait seulement de creux est un support que le prix a cassé ; en dessous, c'est l'inverse."""
    if x["cote"] == "dessus":
        return "Résistance" if x["hauts"] else "Ancien\nsupport"
    return "Support" if x["hauts"] < x["touches"] else "Ancienne\nrésistance"


def _niveaux(p, b, symbole, bougie):
    """Les prix où la courbe s'est retournée au moins deux fois, comptés comme sur la fiche d'un actif, mais sur les
    seules bougies montrées : le texte de la vidéo demande de les compter à l'écran."""
    from .dossier_actif import niveaux, ordinaires
    n = _combien(p, 90, 120)
    o = float(ordinaires(b)[-1])
    trouves = niveaux(b, {"an": n - 1}, o if np.isfinite(o) else None, len(b) - 1)      # la dernière bougie n'est pas finie
    v = b.tail(n)
    etendue = v.h.max() - v.l.min()
    proches = [x for x in trouves if v.l.min() - etendue * .25 <= x["prix"] <= v.h.max() + etendue * .25]
    choisis: list[dict] = []
    y, fin = _un(p, [(BLEU, "Le prix s’y est retourné plusieurs fois")] if proches else (), 0 if proches else 52)
    place = etendue * 1.1 * 130 / (fin - y)              # deux lignes de mots au-dessus d'un niveau, une en dessous
    for x in sorted(proches, key=lambda x: -x["touches"]):
        if len(choisis) < 3 and all(abs(x["prix"] - y_["prix"]) > place for y_ in choisis):
            choisis.append(x)
    ax, marge = _prix(p, b, symbole, bougie, y + (26 if choisis else 0), fin, n, compris=[x["prix"] for x in choisis])
    if choisis:                                              # une place à gauche pour les mots : aucun sur une bougie
        g, _, d, _ = p.dedans
        part = 178 / (d - g - marge)
        ax.set_xlim(-.8 - n * part / (1 - part), n - .2)
    for x in choisis:
        p.noter(ax.axhline(x["prix"], color=BLEU, lw=_pt(5), zorder=2))
        for mots, couleur, ecart, pose in ((_nom_du_niveau(x), ENCRE, 9, "bottom"),
                                           (f"{x['touches']} fois", PRECISION, -11, "top")):
            t = ax.annotate(mots, xy=(0, x["prix"]), xycoords=("axes fraction", "data"), xytext=(0, _pt(ecart)),
                            textcoords="offset points", ha="left", va=pose, fontproperties=_police(False), color=couleur, zorder=8)
            t.set_fontsize(_pt(31))
    if not choisis:
        _dire(p, "Pas de niveau net ces derniers jours : ça arrive.")


def _bougie(p, b, symbole, bougie):
    """La dernière bougie finie, en grand, avec ses quatre prix."""
    n = _combien(p, 24, 32)
    g, y0, d, y1 = p.dedans
    partage = y0 + (y1 - y0) * (.5 if p.format == "portrait" else .47)
    ax, _ = _prix(p, b, symbole, bougie, y0, partage - 56, n)
    ax.axvspan(n - 2.5, n - 1.5, color=CRAIE, zorder=0)
    x = b.iloc[-2]
    monte = x.c >= x.o
    haut, bas = partage + 88, y1 - 10
    p.texte(g, partage + 58, f"La bougie du {_jour(x.quand)}, en grand", 36, ENCRE, True)

    def ici(v):
        return haut + 30 + (x.h - v) / max(x.h - x.l, 1e-12) * (bas - haut - 60)
    c, large = HAUSSE if monte else BAISSE, 92
    centre = g + 90
    p.fond.plot([centre, centre], [ici(x.h), ici(x.l)], color=c, lw=_pt(9), solid_capstyle="round", zorder=6)
    corps = (min(ici(x.o), ici(x.c)), max(abs(ici(x.o) - ici(x.c)), 6))
    p.fond.bar(centre, corps[1], large, corps[0], color=c, zorder=7)
    mots = sorted(((ici(v), nom, v) for nom, v in (("Plus haut", x.h), ("Ouverture", x.o), ("Clôture", x.c), ("Plus bas", x.l))), key=lambda m: m[0])
    ecart = min(62, (bas - haut) / 4)
    ys = [m[0] for m in mots]
    for i in range(1, 4):                                    # aucun mot sur un autre
        ys[i] = max(ys[i], ys[i - 1] + ecart)
    trop = max(0, ys[-1] - (bas - 14))
    ys = [y - trop for y in ys]
    for i in range(2, -1, -1):
        ys[i] = min(ys[i], ys[i + 1] - ecart)
    for (vrai, nom, v), y in zip(mots, ys):
        p.fond.plot([centre + (large / 2 + 14 if nom in ("Ouverture", "Clôture") else 18), g + 210, g + 250], [vrai, y, y], color=GRIS, lw=_pt(3), zorder=5)
        p.texte(g + 266, y + 13, nom, 38, ENCRE)
        p.texte(g + 480, y + 13, prix_fr(v, symbole), 38, ENCRE, True)


def _exemple(b: pd.DataFrame, recul: int) -> dict:
    """Une position d'exemple, toujours prise avec la même règle, jamais choisie après coup : à la clôture d'il y a
    `recul` bougies, un stop à deux jours ordinaires (ATR), un objectif à quatre. Et ce qui est arrivé ensuite."""
    e = len(b) - 1 - recul
    entree, a = float(b.c.iloc[e]), float(atr_wilder(b.h, b.l, b.c, 14).iloc[e])
    stop, objectif, fin = entree - 2 * a, entree + 4 * a, None
    for i in range(e + 1, len(b)):
        if b.l.iloc[i] <= stop:          # les deux le même jour : on ne sait pas dans quel ordre, on compte le pire
            fin = ("stop", i)
            break
        if b.h.iloc[i] >= objectif:
            fin = ("objectif", i)
            break
    return {"e": e, "entree": entree, "stop": stop, "objectif": objectif, "fin": fin}


def _position(p, b, symbole, bougie, phrase) -> None:
    n = _combien(p, 46, 34)                                  # en largeur, moins de passé : les trois prix ne se touchent pas
    x = _exemple(b, 22)
    dit = phrase(x)
    if p.format == "landscape":
        dit = [f"{dit[0]} {dit[1]}", dit[2]]
    y, fin = _un(p, (), 52 * len(dit) + 8)
    ax, _ = _prix(p, b, symbole, bougie, y, fin, n, compris=(x["stop"], x["objectif"]),
                  mots={x[k]: f"{nom}\n{prix_fr(x[k], symbole)}" for k, nom in (("objectif", "Objectif"), ("entree", "Entrée"), ("stop", "Stop"))})
    debut, bout = n - 1 - (len(b) - 1 - x["e"]), n - .2
    p.noter(ax.fill_between([debut, bout], x["entree"], x["objectif"], color=HAUSSE, alpha=.13, lw=0, zorder=1),
            ax.fill_between([debut, bout], x["stop"], x["entree"], color=BAISSE, alpha=.13, lw=0, zorder=1))
    for v, trait in ((x["objectif"], "-"), (x["entree"], (0, (2, 3))), (x["stop"], "-")):
        p.noter(ax.plot([debut, bout], [v, v], color=ENCRE, lw=_pt(3), ls=trait, zorder=3))
    g, _, d, y1 = p.dedans
    for i, mots in enumerate(reversed(dit)):
        p.texte(g, y1 - 6 - 52 * i, mots, 36, ENCRE, largeur=d - g)


def _suite(b, x) -> str:
    if not x["fin"]:
        return "Depuis, ni le stop ni l’objectif n’ont été touchés."
    quoi, i = x["fin"]
    return f"{'Le stop' if quoi == 'stop' else 'L’objectif'} a été touché le {_jour(b.quand.iloc[i])}."


def _stop(p, b, symbole, bougie):
    _position(p, b, symbole, bougie, lambda x: [
        f"Un exemple du passé, commencé le {_jour(b.quand.iloc[x['e']])}.", "Risquer 1 pour viser 2.", _suite(b, x)])


def _risque(p, b, symbole, bougie):
    _position(p, b, symbole, bougie, lambda x: [
        f"Un exemple du passé, commencé le {_jour(b.quand.iloc[x['e']])}.",
        "Risquer 1 % de 10\u202f000 € : 100 € perdus si le stop est touché.", _suite(b, x)])


_DESSINS = {"rsi": _rsi, "macd": _macd, "moyennes": _moyennes, "bollinger": _bollinger, "volume": _volume,
            "stochastique": _stochastique, "atr": _atr, "ichimoku": _ichimoku, "niveaux": _niveaux, "bougie": _bougie,
            "tendance": _tendance, "risque": _risque, "stop": _stop}
