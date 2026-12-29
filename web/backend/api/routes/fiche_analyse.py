"""
GET /api/market/fiche/{symbol} : le dossier d'analyse d'un actif, en faits.

Deux étages, du plus sûr au plus fragile. Les calculs sur les bougies et le
score (services/dossier_actif.py), toujours là. Et ce que d'autres savent
(comptes de l'entreprise, rendez-vous) : attendu deux secondes au plus, puis
`attend` dit ce qui manque encore, et la page repasse le chercher.

Le dossier est le même pour tout le monde : calculé une fois, gardé tant que
les bougies n'ont pas été relues. Rien de personnel n'y entre.

LE SCORE est celui des douze signes (services/signes.py), le même que dans les
listes. La note du moteur (_scoring.py) classe les idées du scanner : elle
cherche des prix très écartés de leur moyenne, et ne se montre que là-bas. Deux
notes sur cent pour un même actif, sur un même écran, n'en feraient lire aucune.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from slowapi import Limiter

from ..limite import cle_client
from ..services import dossier_actif
from ._evenements import _a_une_publication, _prochaine_publication_sync, pendant_le_plan
from ._qualite import controle
from ._seances import cadran_du_jour, horaire_de, jour_du_cours, retard_annonce
from .auth import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter()
limiter = Limiter(key_func=cle_client)

GARDE = 300.0          # secondes ; les bougies d'un jour sont relues à ce rythme-là
GARDE_PARTIEL = 4.0    # un dossier à qui il manque un morceau se redemande vite
PATIENCE = 2.0
_DOSSIERS: dict[str, tuple[float, bytes]] = {}
_EN_VOL: dict[str, asyncio.Task] = {}
_MAX = 400

# À quoi un actif se compare. Dans la même devise autant que possible : contre
# un indice d'ailleurs, on mesurerait surtout le taux de change.
_REPERE_PLACE = {"Paris": "^FCHI", "Francfort": "^GDAXI", "Londres": "^FTSE", "Amsterdam": "^AEX", "Bruxelles": "^BFX",
                 "Madrid": "^IBEX", "Milan": "FTSEMIB.MI", "Zurich": "^SSMI", "New York": "^GSPC", "Tokyo": "^N225",
                 "Hong Kong": "^HSI", "Séoul": "^KS11", "Mumbai": "^BSESN", "Shanghai": "000001.SS"}
_DOLLAR = "DX-Y.NYB"
# Ces fonds sont l'indice : les comparer à lui ne dirait rien.
_COPIES = {"SPY", "VOO", "IVV", "CAC.PA"}


def repere_de(fiche: dict) -> str | None:
    s, classe = fiche["symbol"], fiche["classe"]
    if classe == "devise" or s in _COPIES or s in ("^VIX", "^GSPC"):
        return None
    if classe == "crypto":
        return "^GSPC" if s == "BTC-USD" else "BTC-USD"
    if classe == "matiere":
        return "GC=F" if s in ("SI=F", "PL=F", "PA=F") else _DOLLAR
    r = _REPERE_PLACE.get(fiche["place"], "^STOXX50E" if fiche["monde"] == "europe" else None)
    if classe == "indice":
        r = "^GSPC" if fiche["place"] == "New York" else "^STOXX50E" if fiche["monde"] == "europe" else None
    if classe == "fonds" and fiche["monde"] == "europe":  # un fonds sur le monde entier, coté à Amsterdam, n'a rien à voir avec l'AEX
        r = "^STOXX50E"
    return None if r == s else r


def nom_de(symbol: str | None) -> str | None:
    from .market import SYMBOL_NAMES
    return None if symbol is None else "Indice dollar" if symbol == _DOLLAR else SYMBOL_NAMES.get(symbol, symbol)


# ── L'entreprise ─────────────────────────────────────────────────────────────

def _iso(ts) -> str | None:
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc).date().isoformat() if ts else None
    except (TypeError, ValueError, OverflowError, OSError):
        return None


def entreprise(info: dict) -> dict | None:
    """Ce qu'elle gagne et ce qu'elle vaut, sur douze mois. Aucun avis d'analyste, aucun objectif de cours."""
    from .analysis import _rendement_fraction
    n = dossier_actif._n
    pc = lambda k: None if info.get(k) is None or n(info[k]) is None else n(float(info[k]) * 100, 1)   # noqa: E731
    r = _rendement_fraction(info)
    ca, benefice, ratio = n(info.get("totalRevenue"), 0), n(info.get("netIncomeToCommon"), 0), n(info.get("trailingPE"), 1)
    out = {
        "vaut": n(info.get("marketCap"), 0), "devise": (info.get("currency") or "").replace("GBp", "GBP") or None,
        "ventes": ca, "benefice": benefice, "devise_comptes": info.get("financialCurrency"),
        "per": ratio if ratio and ratio > 0 else None, "marge": pc("profitMargins"),
        "croissance_ventes": pc("revenueGrowth"), "croissance_benefice": pc("earningsGrowth"), "roe": pc("returnOnEquity"),
        # Berkshire B : la source divise par les fonds d'une action A, et rend 0,0
        "dette_sur_fonds": n(info.get("debtToEquity"), 0), "prix_sur_fonds": n(info.get("priceToBook"), 1) or None,
        "dividende": n(r * 100, 2) if r else None, "beta": n(info.get("beta"), 2),
        "arretes_au": _iso(info.get("mostRecentQuarter")),
    }
    return out if out["vaut"] or out["ventes"] else None


# ── Les rendez-vous ──────────────────────────────────────────────────────────

_DEVISES_SUIVIES = {"USD", "EUR", "GBP", "JPY", "CHF", "CNY"}


def _devises(fiche: dict) -> set[str]:
    s = fiche["symbol"]
    if fiche["classe"] == "devise":
        return {s[:3], s[3:6]} & _DEVISES_SUIVIES if len(s) == 8 else {"USD", s[:3]} & _DEVISES_SUIVIES
    return {fiche["devise"]} & _DEVISES_SUIVIES


async def rendez_vous(fiche: dict, info: dict | None) -> list[dict]:
    """Ce qui est daté et qui le concerne : ses résultats, son dividende, les grandes annonces de sa monnaie."""
    from ..services.macro import calendrier
    from ..services.macro.libelles import presenter
    s, ici, out = fiche["symbol"], datetime.now(timezone.utc), []

    def dans(d: datetime) -> int:
        return max(0, (d.date() - ici.date()).days)

    if fiche["classe"] == "action" and _a_une_publication(s):
        d = await asyncio.get_running_loop().run_in_executor(None, _prochaine_publication_sync, s, info)
        if d and dans(d) <= 120:
            out.append({"genre": "resultats", "titre": None, "quand": d.date().isoformat(), "jours": dans(d), "heure": None,
                        # Beaucoup de dates sont déduites des années d'avant : la page dit « vers le ».
                        "estime": (info or {}).get("isEarningsDateEstimate") is not False})
        ex = _iso((info or {}).get("exDividendDate"))
        if ex and ici.date().isoformat() <= ex:
            d = datetime.fromisoformat(ex).replace(tzinfo=timezone.utc)
            out.append({"genre": "dividende", "titre": None, "quand": ex, "jours": dans(d), "heure": None})
    vus = set()
    for m in (await pendant_le_plan(s, "3d", info=info, nom=fiche["nom"]))["macro"]:
        if m["dans_jours"] > 45:
            continue
        vus.add(m["banque"])
        out.append({"genre": "decision", "titre": m["titre"], "quand": m["quand"][:10], "jours": m["dans_jours"],
                    "heure": m["quand"][11:16] if m["quand"][11:16] != "00:00" else None})
    devises = _devises(fiche)
    if devises:
        for e in await calendrier.evenements(ici, ici + timedelta(days=8), devises=devises, importance_min="High"):
            v = presenter(e)
            if e.get("importance") == "Holiday" or (v["banque"] in vus and str(v["famille"]).endswith("_DECISION")):
                continue
            q = datetime.fromisoformat(v["quand"])
            out.append({"genre": "annonce", "titre": v["titre"], "quand": v["quand"][:10], "jours": dans(q),
                        "heure": None if v["heure"] == "journée" else v["heure"]})
    clair, garde = set(), []
    for x in sorted(out, key=lambda x: (x["quand"], x["heure"] or "")):
        if (x["titre"], x["genre"], x["quand"]) not in clair:      # deux chiffres du même rapport, une ligne
            clair.add((x["titre"], x["genre"], x["quand"]))
            garde.append(x)
    return garde[:8]


# ── Le tout ──────────────────────────────────────────────────────────────────

def en_cours(symbol: str, dernier: int, ici: datetime | None = None) -> bool:
    """La dernière bougie appartient à une séance qui n'est pas finie, retard des cours compris."""
    ici, jour = ici or datetime.now(timezone.utc), datetime.fromtimestamp(dernier / 1000, tz=timezone.utc)
    horaire, minutes = horaire_de(symbol), 24 * 60
    fuseau = ZoneInfo(cadran_du_jour(symbol)[0])
    if horaire is not None and not symbol.upper().endswith("=X"):
        minutes = horaire.seances[-1][1] + retard_annonce(symbol)
    return ici < datetime(jour.year, jour.month, jour.day, tzinfo=fuseau) + timedelta(minutes=minutes)


def _calculs(df, repere_df, repere, fiche: dict, vif: dict | None) -> dict:
    from .market import bougies
    b = bougies(df, fiche["symbol"], "1d")
    if not b or len(b["c"]) < 30:
        return {}
    prix = (vif or {}).get("price")
    # La bougie du jour, telle que la page la date et la remplit (market.get_prices).
    jour = jour_du_cours(fiche["symbol"], vif, datetime.now(timezone.utc))
    b, point = dossier_actif.avec_prix(b, prix, int(datetime(jour.year, jour.month, jour.day, tzinfo=timezone.utc).timestamp() * 1000),
                                       None if (vif or {}).get("contrat") else (vif or {}).get("seance"))
    out = dossier_actif.calculer(b, fiche, bougies(repere_df, repere, "1d") if repere_df is not None else None,
                                 point or en_cours(fiche["symbol"], b["t"][-1]))
    if out["force"]:
        out["force"]["repere"] = {"symbol": repere, "nom": nom_de(repere)}
    q = controle(df, fiche["symbol"])
    out["qualite"] = {"source": df.attrs.get("source") or "yahoo", "retard": retard_annonce(fiche["symbol"]),
                      "niveau": q["niveau"] if q else None, "douteuses": q["incoherentes"] + q["nulles"] + q["pics"] if q else None,
                      "trous": out.pop("trous")}
    return out


async def _borne(tache, defaut):
    """(valeur, arrivé ?). Ce qui traîne continue sans nous et remplit son cache."""
    try:
        return await asyncio.wait_for(asyncio.shield(tache), PATIENCE), True
    except asyncio.TimeoutError:
        tache.add_done_callback(lambda t: t.cancelled() or t.exception())
        return defaut, False
    except Exception as e:
        logger.info("dossier : un complément a échoué : %s", type(e).__name__)
        return defaut, True


async def composer(fiche: dict) -> dict:
    from ._prices import fetch_prices, series_ohlcv
    from .analysis import _fetch_ticker_info_sync
    s, boucle = fiche["symbol"], asyncio.get_running_loop()
    repere = repere_de(fiche)

    async def savoir():
        info = {}
        if fiche["classe"] == "action":
            _, info = await boucle.run_in_executor(None, _fetch_ticker_info_sync, s)
        return info or {}

    async def agenda(infos):
        return await rendez_vous(fiche, await infos)

    infos = asyncio.ensure_future(savoir())
    dates = asyncio.ensure_future(agenda(asyncio.shield(infos)))
    vif = asyncio.ensure_future(fetch_prices([s]))
    frames = await series_ohlcv(list(dict.fromkeys(x for x in (s, repere) if x)), "10y", "1d")
    df = frames.get(s)
    if df is None or df.empty:
        for t in (infos, dates, vif):
            t.cancel()
        return {}
    direct, _ = await _borne(vif, {})
    faits = await boucle.run_in_executor(None, _calculs, df, frames.get(repere) if repere else None, repere, fiche, direct.get(s))
    if not faits:
        return {}
    (info, la), (rdv, su) = await asyncio.gather(_borne(infos, {}), _borne(dates, []))
    attend = [k for k, ok in (("entreprise", la), ("rendez_vous", su)) if not ok]
    return {"symbol": s, "nom": fiche["nom"], "classe": fiche["classe"], "monde": fiche["monde"],
            "echelle": fiche.get("echelle", 1), **faits,
            "entreprise": entreprise(info) if fiche["classe"] == "action" else None, "rendez_vous": rdv,
            "attend": attend, "calcule_a": datetime.now(timezone.utc).isoformat(timespec="seconds")}


async def _dossier(fiche: dict) -> bytes:
    d = await composer(fiche)
    if not d:
        return b""
    corps = json.dumps(d, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    while len(_DOSSIERS) >= _MAX:
        _DOSSIERS.pop(next(iter(_DOSSIERS)))
    _DOSSIERS[fiche["symbol"]] = (time.monotonic() + (GARDE_PARTIEL if d["attend"] else GARDE), corps)
    return corps


@router.get("/fiche/{symbol}")
@limiter.limit("40/minute")
async def get_fiche(request: Request, symbol: str, current_user: dict = Depends(get_current_user)):
    """Le dossier d'analyse d'un actif du catalogue. 404 : inconnu, ou trop peu de cours pour en dire quelque chose."""
    from .market import _index_recherche, catalogue_actifs
    s = symbol.strip().upper()
    _index_recherche()
    fiche = next((a for a in catalogue_actifs() if a["symbol"] == s), None)
    if fiche is None:
        raise HTTPException(status_code=404, detail="Cet actif n’est pas sur le site.")
    garde = _DOSSIERS.get(s)
    corps = garde[1] if garde and garde[0] > time.monotonic() else None
    if corps is None:
        # Deux personnes sur la même page au même moment : un seul calcul.
        t = _EN_VOL.get(s)
        if t is None:
            t = _EN_VOL[s] = asyncio.ensure_future(_dossier(fiche))
            t.add_done_callback(lambda _t, k=s: _EN_VOL.pop(k, None))
        corps = await asyncio.shield(t)
    if not corps:
        raise HTTPException(status_code=404, detail="Trop peu de cours pour analyser cet actif.")
    return Response(corps, media_type="application/json")
