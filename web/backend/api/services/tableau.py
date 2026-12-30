"""Le tableau de tous les actifs : une ligne de chiffres par actif, prête d'avance.

La page « Tous les actifs » trie et filtre plus de neuf cents noms. Demander
leurs bougies à chaque visite coûterait neuf cents requêtes ; elles sont donc
lues ici, en tâche de fond, par paquets, et seules les lignes restent en
mémoire. La page est servie aussitôt, avec l'heure de la lecture.

LES MÊMES CHIFFRES QUE LA FAÇADE. `ligne` refait le calcul de `mesures(id)`
(web/frontend/src/facade/espace/poste.js) : `tests/test_tableau.py` compare les
deux sur les mêmes bougies, au dixième près. Changer l'un, c'est changer l'autre.

LE COÛT CHEZ YAHOO, mesuré le 24 décembre 2026 : une requête par actif, soit
793 requêtes et 22 Mo pour tout relire ; un paquet de quarante en une à deux
secondes. Un tour prend un paquet, puis attend : la première lecture dure neuf
minutes (dix, avec plus de 900 actifs), sans jamais bousculer la source ni le reste du site. Ensuite, un actif
n'est relu que s'il a pu changer (voir `a_relire`).
"""
from __future__ import annotations

import asyncio
import json
import logging
import math
import os
import sys
import tempfile
import time
import uuid
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from . import signes
from .depuis import UN_AN_ET_PLUS, rang

logger = logging.getLogger(__name__)

PAQUET = 40            # actifs lus à la fois
PAUSE = 25.0           # secondes entre deux paquets
FRAIS = 15 * 60        # quelqu'un regarde ce marché, et il est ouvert
TIEDE = 3 * 3600       # personne ne regarde, il est ouvert
JOURNEE = 20 * 3600    # fermé : au plus une fois par jour
REGARDE = 30 * 60      # combien de temps une visite compte
ECHEC = 3600           # un actif muet n'est pas redemandé avant
PERIME = 6 * 86400     # au-delà, une ligne n'est plus servie : ses chiffres sont ceux d'une autre semaine
VIE_REPERE = 1800      # les séries à quoi les actifs se comparent : une vingtaine pour tout le site
REGLE = 3              # à augmenter quand `ligne` compte autrement : les lignes gardées sur le disque sont alors relues

MONDES = ("crypto", "europe", "usa", "or", "devises", "asie")

# symbole -> ce que `ligne` a rendu, plus « lu » (secondes, horloge) et « vif » (marché ouvert à la lecture)
_LIGNES: dict[str, dict] = {}
# symbole -> sa ligne de la séance d'avant. À l'ouverture, un marché se relit en cinq minutes : tant que la plupart de ses
# actifs racontent encore la veille, ceux qui sont déjà passés au jour nouveau se classent sur leur veille, eux aussi.
_VEILLES: dict[str, dict] = {}
_ECHECS: dict[str, float] = {}
_VUS: dict[str, float] = {}
_ECRITS: dict[str, tuple[int, bytes]] = {}
_REPERES: dict[str, tuple[float, dict | None]] = {}
_version = 0


# ── Une ligne ────────────────────────────────────────────────────────────────

def _rsi(c: list[float], n: int = 14) -> float | None:
    if len(c) <= n:
        return None
    h = b = 0.0
    for i in range(1, len(c)):
        d = c[i] - c[i - 1]
        u, v = max(0.0, d), max(0.0, -d)
        h, b = (h + u / n, b + v / n) if i <= n else ((h * (n - 1) + u) / n, (b * (n - 1) + v) / n)
    return 100 - 100 / (1 + h / b) if b else 100.0


def _amplitude(h: list[float], b: list[float], c: list[float], n: int = 14) -> float | None:
    if len(c) <= n:
        return None
    s = 0.0
    for i in range(1, len(c)):
        d = max(h[i], c[i - 1]) - min(b[i], c[i - 1])
        s = s + d / n if i <= n else (s * (n - 1) + d) / n
    return s


def ligne(b: dict, classe: str, monde: str, close: bool, echeance: tuple = (False, None), autre: dict | None = None) -> dict | None:
    """Les chiffres d'un actif. `b` : ses bougies d'un jour, sur treize mois, comme les rend `bougies` (market.py).

    `close` : sa dernière bougie est complète, volume compris (_seances.en_cours). `echeance` : un
    contrat à terme vient-il d'en changer, et sa variation juste (_contrats.py). `autre` : ce à
    quoi il se compare, pour ses douze signes. Ce qu'on ne peut pas calculer vaut null, jamais zéro.
    """
    c, n = b["c"], len(b["c"]) - 1
    if n < 1:
        return None
    p = c[n]

    def il_y_a(k: int):
        return (p / c[n - k] - 1) * 100 if n >= k else None

    def ecart(k: int):
        return (p / (math.fsum(c[n - k + 1:]) / k) - 1) * 100 if n + 1 >= k else None

    def depuis(quoi: str):
        k = rang(b["t"], quoi)
        return (p / c[k] - 1) * 100 if k is not None else None

    crypto, an = monde == "crypto", rang(b["t"], "an")
    de = 0 if an is None else an + 1
    amp, vol, v = _amplitude(b["h"], b["l"], c), None, b.get("v")
    fini = n if close else n - 1
    if v and classe not in ("indice", "devise") and fini >= 20:
        avant = sum(v[fini - 20:fini]) / 20
        vol = v[fini] / avant if avant and v[fini] else None
    # Une séance absente entre les deux dernières bougies : l'écart n'est pas celui d'un jour. Une crypto
    # cote sans arrêt, et sa journée part de son ouverture, à minuit : la source oublie parfois la bougie
    # de la veille pendant quelques heures, l'ouverture du jour la remplace.
    trou = b["t"][n] - b["t"][n - 1] > (1.5 if crypto else 6) * 864e5
    jour = il_y_a(1) if not trou else (p / b["o"][n] - 1) * 100 if crypto and b["o"][n] else None
    contrat, juste = echeance
    out = {"prix": p, "jour": juste if contrat else jour, "p5": depuis("semaine"), "p21": depuis("mois"),
           "an": depuis("an"), "rsi": _rsi(c), "atr": amp / p * 100 if amp else None, "m50": ecart(50), "m200": ecart(200), "vol": vol,
           "haut": max(p, *b["h"][de:]), "bas": min(p, *b["l"][de:]), "seance": b["t"][n]}
    for k in ("jour", "p5", "p21", "an", "rsi", "atr", "m50", "m200", "vol"):
        if out[k] is not None:
            out[k] = round(out[k], 2) if math.isfinite(out[k]) else None
    if contrat:
        out["contrat"] = True
    if g := signes.lire(b, monde, classe, autre, n + 1 if close else n):
        out["signes"] = g["signes"]
    return out


def echanges(b: dict, classe: str, echelle: int = 1) -> float | None:
    """Ce qui change de mains un jour ordinaire : un montant dans la monnaie de l'actif, ou un nombre
    de contrats pour une matière première. None : la source ne le compte pas."""
    v, c = b.get("v"), b["c"]
    if classe in ("indice", "devise"):
        return None
    if not v:
        return 0.0
    v, c = v[-21:-1], c[-21:-1]
    # Le volume d'une crypto est déjà un montant en dollars.
    tel_quel = classe in ("crypto", "matiere")
    return float(np.median([x if tel_quel else x * p / echelle for x, p in zip(v, c)])) if v else 0.0


# ── Lire, un paquet à la fois ────────────────────────────────────────────────

def _maintenant() -> datetime:
    return datetime.now(timezone.utc)


def _vif(symbol: str, t: datetime) -> bool:
    """Le marché cote, ou vient de fermer : ses cours arrivent encore, avec leur retard."""
    from ..routes._seances import CLOTURE, retard_annonce, seance_ouverte
    return seance_ouverte(symbol, t) or seance_ouverte(symbol, t - timedelta(minutes=retard_annonce(symbol) + CLOTURE))


def a_relire(symbol: str, monde: str, t: datetime) -> bool:
    """Cet actif a-t-il pu changer depuis sa dernière lecture, et quelqu'un le regarde-t-il ?"""
    from ..routes._contrats import suivi
    s, x = t.timestamp(), _LIGNES.get(symbol)
    if s - _ECHECS.get(symbol, -1e12) < ECHEC:
        return False
    if x is None or (symbol.endswith("=F") and x.get("suivi") != suivi(symbol)):
        return True  # jamais lu, ou lu sur un contrat que l'on ne suit plus
    age = s - x["lu"]
    if _vif(symbol, t):
        return age > (FRAIS if s - _VUS.get(monde, -1e12) < REGARDE else TIEDE)
    return x["vif"] or age > JOURNEE  # la clôture, puis plus rien jusqu'à demain


def prochains(t: datetime | None = None) -> list[str]:
    """Le prochain paquet : d'abord ce que l'on n'a jamais lu, et les marchés que l'on regarde."""
    from ..routes._contrats import suivi
    from ..routes.market import catalogue_actifs
    t = t or _maintenant()
    s = t.timestamp()
    l = [a for a in catalogue_actifs() if a_relire(a["symbol"], a["monde"], t)]
    l.sort(key=lambda a: (a["symbol"] in _LIGNES and _LIGNES[a["symbol"]].get("suivi") == suivi(a["symbol"]), s - _VUS.get(a["monde"], -1e12) > REGARDE,
                          _LIGNES.get(a["symbol"], {}).get("lu", 0)))
    return [a["symbol"] for a in l[:PAQUET]]


async def _reperes(symbols: list[str]) -> dict[str, dict]:
    """Ce à quoi ces actifs se comparent (le CAC 40 pour Air Liquide), actif par actif."""
    from ..routes import _prices
    from ..routes.fiche_analyse import repere_de
    from ..routes.market import bougies, fiche_catalogue
    de = {s: r for s in symbols if (r := repere_de(fiche_catalogue(s)))}
    vieux = [r for r in dict.fromkeys(de.values()) if time.time() - _REPERES.get(r, (0.0, None))[0] > VIE_REPERE]
    if vieux:
        lus = {}
        with suppress(Exception):  # sans repère, un signe manque ; la ligne, elle, reste bonne
            lus = await _prices._download_ohlcv_batch(vieux, UN_AN_ET_PLUS, "1d") or {}
        for r in vieux:
            b = bougies(lus[r], r, "1d") if r in lus else None
            _REPERES[r] = (time.time(), {"t": b["t"], "c": b["c"]} if b else _REPERES.get(r, (0.0, None))[1])
    return {s: x for s, r in de.items() if (x := _REPERES[r][1])}


def _calculer(cadres: dict, t: datetime, cotes: dict, reperes: dict) -> dict[str, dict]:
    from ..routes._contrats import du_jour
    from ..routes._prices import _cloture_des_devises
    from ..routes._seances import en_cours
    from ..routes.market import bougies, fiche_catalogue
    out = {}
    for s, df in cadres.items():
        with suppress(Exception):  # une série tordue ne prive pas les autres
            a = fiche_catalogue(s)
            b = bougies(_cloture_des_devises(df, s, "1d"), s, "1d")
            jour = b and datetime.fromtimestamp(b["t"][-1] / 1000, timezone.utc).date()
            x = b and ligne(b, a["classe"], a["monde"], not en_cours(s, b["t"][-1], t),
                            du_jour(s, jour, cotes, df.attrs.get("raccord")) if a["classe"] == "matiere" else (False, None), reperes.get(s))
            if x:
                dit = df.attrs.get("echange")  # une matière première raccordée le dit elle-même (_contrats.raccorder)
                out[s] = {**x, "echange": echanges(b, a["classe"], a.get("echelle", 1)) if dit is None else dit,
                          "lu": t.timestamp(), "vif": _vif(s, t), **({"suivi": c} if (c := df.attrs.get("suivi")) else {})}
    return out


async def lire(symbols: list[str]) -> int:
    """Lit un paquet et range ses lignes. Rend le nombre d'actifs trouvés.

    Les bougies ne vont pas dans le cache des fiches : neuf cents séries d'un
    coup en chasseraient celles que les visiteurs regardent.
    """
    global _version
    from ..routes import _contrats, _prices
    t = _maintenant()
    cadres = {s: df for s, df in ((s, _prices._en_cache(s, UN_AN_ET_PLUS, "1d")) for s in symbols) if df is not None}
    # Une série gardée depuis moins de dix minutes suffit ; plus vieille, elle raterait une clôture.
    cadres = {s: df for s, df in cadres.items() if time.time() - df.attrs.get("lu", 0) < 600}
    reste = [s for s in symbols if s not in cadres]
    if reste:
        cadres.update(await _prices._download_ohlcv_batch(reste, UN_AN_ET_PLUS, "1d") or {})
    reperes = await _reperes(list(cadres))
    neuves = await asyncio.get_running_loop().run_in_executor(None, _calculer, cadres, t, _contrats.cotes(), reperes)
    for s in symbols:
        if s in neuves:
            if (x := _LIGNES.get(s)) and x["seance"] < neuves[s]["seance"]:
                _VEILLES[s] = x
            _LIGNES[s] = neuves[s]
            _ECHECS.pop(s, None)
        else:
            _ECHECS[s] = t.timestamp()
    _version += 1
    return len(neuves)


# ── La copie sur le disque ───────────────────────────────────────────────────
# Une mise en ligne vide la mémoire : sans copie, chaque redémarrage relirait
# neuf cents actifs. Le dossier est celui du jeu (DONNEES_DIR).

def _fichier() -> Path:
    return Path(os.getenv("DONNEES_DIR") or Path(tempfile.gettempdir()) / "captentdb") / "tableau.json"


def _garder() -> None:
    f = _fichier()
    with suppress(OSError):
        f.parent.mkdir(parents=True, exist_ok=True)
        t = f.with_name(f"{f.name}.{uuid.uuid4().hex}")
        t.write_text(json.dumps({"regle": REGLE, "lignes": _LIGNES}, separators=(",", ":")), encoding="utf-8")
        t.replace(f)


def _reprendre() -> None:
    global _version
    with suppress(OSError, ValueError, TypeError, KeyError):
        d = json.loads(_fichier().read_text(encoding="utf-8"))
        d = d["lignes"] if d.get("regle") == REGLE else {}
        limite, maintenant = time.time() - PERIME, time.time() + 60
        for s, x in d.items():
            if limite < x["lu"] < maintenant and x["prix"] > 0 and "seance" in x:
                _LIGNES.setdefault(s, x)
        _version += 1


# ── La tâche de fond ─────────────────────────────────────────────────────────

async def tour() -> int:
    """Un paquet, ou rien. Ne lève jamais."""
    try:
        l = prochains()
        if not l:
            return 0
        n = await lire(l)
        if not n:
            logger.info("tableau : %d actifs demandés, aucun reçu", len(l))
        await asyncio.get_running_loop().run_in_executor(None, _garder)
        return n
    except Exception as e:
        logger.warning("tableau : à refaire plus tard (%s)", type(e).__name__)
        return 0


async def boucle() -> None:
    await asyncio.get_running_loop().run_in_executor(None, _reprendre)
    # Après la démo de l'accueil et le jeu, qui demandent eux aussi des cours au démarrage.
    await asyncio.sleep(40)
    vides = 0
    while True:
        l = prochains()
        n = await tour() if l else 0
        # Deux paquets vides de suite : la source se tait, on la laisse respirer.
        vides = vides + 1 if l and not n else 0
        await asyncio.sleep(600 if vides > 1 else PAUSE)


@asynccontextmanager
async def vie(_app):
    """La tâche vit avec le routeur du marché : le site la démarre et l'arrête avec lui. Jamais pendant les tests."""
    tache = None if "pytest" in sys.modules else asyncio.create_task(boucle())
    try:
        yield
    finally:
        if tache:
            tache.cancel()


# ── Servir ───────────────────────────────────────────────────────────────────

def _du_monde(mondes) -> list[dict]:
    from ..routes.market import catalogue_actifs
    return [a for a in catalogue_actifs() if a["monde"] in mondes]


def _seance(l) -> float:
    """La dernière séance d'un marché : celle que la moitié de ses actifs a déjà. Ceux qui sont restés avant sont fermés, ou figés."""
    dates = sorted((x["seance"] for x in l), reverse=True)
    return dates[len(dates) // 2] if dates else 0


def _maj(l: list[dict]) -> str | None:
    """L'heure de la plus ancienne lecture : tout ce qui est rendu est au moins aussi frais."""
    return (datetime.fromtimestamp(min(x["lu"] for x in l), timezone.utc).isoformat(timespec="seconds") if l else None)


CHAMPS = ("prix", "jour", "p5", "p21", "an", "rsi", "atr", "m50", "m200", "vol", "haut", "bas", "seance", "contrat", "signes")


def _publier(a: dict, x: dict) -> dict:
    """Une ligne, telle que le site la reçoit. `mince` : il s'échange à peine, ou ne s'achète pas ; la recherche d'occasions le laisse de côté."""
    mince = a["symbol"] in HORS_CLASSEMENT or trop_mince(a, x)
    return {"symbol": a["symbol"], **{k: x[k] for k in CHAMPS if k in x}, **({"mince": True} if mince else {})}


def _bonnes(actifs: list[dict]) -> dict[str, dict]:
    limite = time.time() - PERIME
    return {a["symbol"]: _LIGNES[a["symbol"]] for a in actifs
            if a["symbol"] in _LIGNES and _LIGNES[a["symbol"]]["lu"] > limite}


def quelques(symbols: list[str]) -> dict[str, dict]:
    """Les lignes de ces actifs, telles qu'elles sont en mémoire, sans attente ni appel. Leurs marchés comptent comme regardés."""
    from ..routes.market import fiche_catalogue
    actifs, maintenant = [fiche_catalogue(s) for s in symbols], time.time()
    for a in actifs:
        _VUS[a["monde"]] = maintenant
    return _bonnes(actifs)


async def preparer(symbols: list[str]) -> None:
    """Au démarrage : ces actifs passent avant les autres, s'ils n'ont pas été repris du disque."""
    if manque := [s for s in symbols if s not in _LIGNES]:
        await lire(manque)


async def des_signes(symbols: list[str]) -> dict:
    """Les douze signes de quelques actifs, pour une liste. Ceux que le tableau n'a pas encore sont lus tout de suite."""
    from ..routes.market import catalogue_actifs
    connus = {a["symbol"] for a in catalogue_actifs()}
    l = [s for s in symbols if s in connus]
    la, maintenant = quelques(l), time.time()
    if manque := [s for s in l if s not in la and maintenant - _ECHECS.get(s, -1e12) > ECHEC]:
        await lire(manque)
        la = quelques(l)
    return {"signes": {s: x.get("signes") for s, x in la.items()}, "maj": _maj(list(la.values()))}


def tableau(monde: str) -> bytes:
    """Les lignes d'un marché (« tous » : de tous), en JSON déjà écrit."""
    maintenant = time.time()
    mondes = MONDES if monde == "tous" else (monde,)
    for m in mondes:
        _VUS[m] = maintenant
    garde = _ECRITS.get(monde)
    if garde and garde[0] == _version:
        return garde[1]
    actifs = _du_monde(mondes)
    l = _bonnes(actifs)
    # L'heure dite est celle des chiffres de la dernière séance : un actif resté à la veille porte son jour, sur sa ligne.
    frais = []
    for m in mondes:
        siennes = [l[a["symbol"]] for a in actifs if a["monde"] == m and a["symbol"] in l]
        frais += [x for x in siennes if x["seance"] >= _seance(siennes)]
    corps = {"lignes": [_publier(a, l[a["symbol"]]) for a in actifs if a["symbol"] in l], "maj": _maj(frais),
             "partiel": any(a["symbol"] not in _LIGNES and a["symbol"] not in _ECHECS for a in actifs)}
    octets = json.dumps(corps, separators=(",", ":")).encode()
    _ECRITS[monde] = (_version, octets)
    return octets


# Moins d'un million d'euros échangés un jour ordinaire : quelques ordres
# suffisent à déplacer le prix, et sa variation ne dit rien du marché. Pour un
# contrat à terme, la source compte des contrats : l'aluminium et le platine
# passent des semaines à zéro, l'argent change d'échéance, et leur dernière
# bougie ne se compare pas à celle d'avant.
MINI_ECHANGE, MINI_CONTRATS = 1_000_000, 1000
# La peur mesurée sur le S&P 500 : elle ne s'achète pas, et sa baisse est une bonne nouvelle.
HORS_CLASSEMENT = frozenset({"^VIX"})


def _en_euros(v: float | None, devise: str) -> float | None:
    from ..routes.market import _TAUX
    if v is None or devise == "EUR":
        return v
    # Sans taux lu, un ordre de grandeur suffit pour ce seuil ; il ne s'affiche nulle part.
    taux = _TAUX["taux"].get(devise) or {"USD": 1.1, "GBP": .85, "CHF": .95, "JPY": 170, "HKD": 8.5,
                                         "KRW": 1500, "CNY": 7.8, "INR": 98}.get(devise)
    return v / taux if taux else 0.0


def trop_mince(a: dict, x: dict) -> bool:
    """S'échange-t-il trop peu pour que sa variation dise quelque chose ? Un indice ou une devise n'ont pas de volume : jamais."""
    if a["classe"] == "matiere":
        return (x.get("echange") or 0) < MINI_CONTRATS
    e = _en_euros(x.get("echange"), a["devise"])
    return e is not None and e < MINI_ECHANGE


def compte_au_classement(a: dict, x: dict, seance: float) -> bool:
    """Une variation que l'on peut mettre en avant : celle de cette séance, sur un actif vraiment échangé."""
    if x["jour"] is None or x.get("contrat") or x["seance"] != seance or a["symbol"] in HORS_CLASSEMENT:
        return False
    # Un titre divisé dont la source n'a pas encore corrigé l'historique « perd » la moitié de son prix.
    if a["classe"] != "crypto" and abs(x["jour"]) > 45:
        return False
    return not trop_mince(a, x)


# Sur quoi se classent les variations : la séance, une semaine, un mois, un an.
DUREES_BOUGE = ("jour", "p5", "p21", "an")


def bouge(mondes: list[str], n: int, sur: str = "jour") -> dict:
    """Les plus fortes hausses et baisses de ces marchés, à leur dernière séance ou depuis plus longtemps."""
    maintenant = time.time()
    hausses, baisses, lus = [], [], []
    for m in mondes:
        _VUS[m] = maintenant
        actifs = _du_monde((m,))
        l = _bonnes(actifs)
        if not l:
            continue
        # Une seule séance par marché : les hausses de lundi ne se comparent pas à celles de mardi matin.
        seance = _seance(l.values())
        la = {s: _VEILLES.get(s, x) if x["seance"] > seance else x for s, x in l.items()}
        bons = [(a, la[a["symbol"]]) for a in actifs
                if a["symbol"] in la and compte_au_classement(a, la[a["symbol"]], seance)]
        # Une division que la source n'a pas encore corrigée se voit aussi sur la semaine.
        if sur == "p5":
            bons = [(a, x) for a, x in bons if a["classe"] == "crypto" or abs(x["p5"] or 0) <= 60]
        lus += [x for _, x in bons]
        hausses += [(x[sur], a, x) for a, x in bons if (x.get(sur) or 0) > 0]
        baisses += [(x[sur], a, x) for a, x in bons if (x.get(sur) or 0) < 0]
    ecrire = lambda l: [{**_publier(a, x), "monde": a["monde"]} for _, a, x in l[:n]]  # noqa: E731
    return {"hausses": ecrire(sorted(hausses, key=lambda t: -t[0])),
            "baisses": ecrire(sorted(baisses, key=lambda t: t[0])), "maj": _maj(lus)}
