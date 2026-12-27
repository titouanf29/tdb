"""Les stratégies des utilisateurs : règles, vérification, backtest, signal du jour.

Une stratégie, c'est ce qu'un débutant sait dire avec des mots simples :
« j'achète quand le prix est au-dessus de sa moyenne 200 et que le RSI
repasse au-dessus de 30 ; je sors à mon stop ou à mon objectif, au plus
tard après 20 séances ; je risque 1 % par trade ». Ce module en fait des
règles exactes, les vérifie comme Nord le ferait (et dit ce qui n'a pas de
sens), les rejoue sur des années de cours, et dit si elles se déclenchent
aujourd'hui sur un actif.

Les règles de rejeu sont celles du moteur (_backtest.py) : entrée à la
clôture de la bougie du signal, sans rien connaître de la suite ; stop
supposé touché en premier quand une bougie touche les deux ; écart
d'ouverture exécuté au cours d'ouverture ; 10 points de base de frais par
côté ; une seule position à la fois par actif.

Une stratégie composée dans l'atelier de la façade porte `calcul: "atelier"` :
elle est alors calculée exactement comme dans le navigateur
(facade/espace/moteur.js), pour que ce que la page montre soit ce que le
serveur surveille. Ce qui change : le premier point de chaque indicateur, les
frais de chaque marché, le premier jour rejoué. Les autres stratégies gardent
le calcul d'avant, au chiffre près.

Fonctions pures : aucune requête réseau ni base ici, pour qu'on puisse les
vérifier sur des cours inventés.
"""

from __future__ import annotations

import math
import unicodedata
from typing import Any, Optional

import numpy as np
import pandas as pd

from ..services import actifs_facade as A
from ..services.actifs_facade import SYMBOLE
from ._indicators import atr_wilder, rsi_wilder
from ._backtest import _walk_barriers

FRAIS_BPS = 10.0
UNITES = {"1d": "séance", "1wk": "semaine"}
# Les deux rythmes rapides de l'atelier : gardés, jamais rejoués ni surveillés
# ici. Le serveur passe toutes les deux heures, et n'a pas ces bougies.
RAPIDES = {"15m": "bougie", "5m": "bougie"}
ACTIFS_MAX = 5
SCORE_PAS = {"1d": 5, "1wk": 2}
CONDITIONS_MAX = 5

# ── Le catalogue des conditions ────────────────────────────────────────────
#
# Chaque condition a des réglages bornés : une valeur hors bornes ne doit pas
# produire un backtest faux, elle doit produire une explication.

TYPES = {
    "tendance_ma":  "Prix par rapport à une moyenne",
    "croisement_ma": "Moyenne rapide par rapport à la lente",
    "rsi":          "RSI",
    "cassure":      "Cassure d'un plus haut ou d'un plus bas",
    "macd":         "MACD",
    "volume":       "Volume",
    "score_nimbo":  "Note du scanner",
}


# Les réglages de chaque condition. `moyenne` dit comment la moyenne est
# faite : « simple » (chaque jour compte autant, comme dans l'atelier) ou
# « exponentielle » (les derniers jours pèsent plus). Absente : exponentielle.
_CHAMPS = {
    "tendance_ma": {"periode", "position", "moyenne"},
    "croisement_ma": {"rapide", "lente", "sens", "moyenne"},
    "rsi": {"seuil", "mode"},
    "cassure": {"periode", "sens"},
    "macd": {"mode"},
    "volume": {"multiple"},
    "score_nimbo": {"min"},
}
_CHAMPS_REGLES = {"nom", "sens", "unite", "conditions", "lien", "stop_atr", "suit", "objectif_r", "sans_objectif",
                  "sortie", "duree_max", "risque_pct", "actifs", "calcul"}


def _f(v, mini, maxi, defaut):
    try:
        x = float(v)
    except (TypeError, ValueError, OverflowError):
        return defaut
    if not math.isfinite(x):
        return defaut
    return min(max(x, mini), maxi)


def _fr(x) -> str:
    return f"{x:g}".replace(".", ",")


def propre(v, longueur: int) -> str:
    """Un texte court sans caractère invisible : il part en base et dans une
    notification, où un octet nul ferait échouer l'écriture."""
    t = str(v).encode("utf-8", "ignore").decode("utf-8")
    t = "".join(c if unicodedata.category(c)[0] != "C" else " " for c in t)
    return " ".join(t.split())[:longueur].strip()


class _Lecture:
    """Lire un objet reçu en notant tout ce qui n'est pas gardé tel quel."""

    def __init__(self) -> None:
        self.ignores: list[dict] = []

    def note(self, champ, raison: str) -> None:
        if len(self.ignores) < 40:
            self.ignores.append({"champ": propre(champ, 60), "raison": raison})

    def nombre(self, d: dict, cle: str, mini, maxi, defaut, arrondi, ici: str = ""):
        v = d.get(cle)
        if v is None:
            return defaut
        x = None if isinstance(v, bool) else _f(v, mini, maxi, None)
        if x is None:
            self.note(ici + cle, f"valeur illisible, remplacée par {_fr(defaut)}")
            return defaut
        r = arrondi(x)
        if not mini <= float(v) <= maxi:
            self.note(ici + cle, f"hors des limites, ramené à {_fr(r)}")
        elif abs(r - float(v)) > 1e-9:
            self.note(ici + cle, f"arrondi à {_fr(r)}")
        return r

    def choix(self, d: dict, cle: str, valeurs, defaut, ici: str = ""):
        v = d.get(cle)
        if v is None:
            return defaut
        if any(v is x if isinstance(x, bool) else v == x for x in valeurs):
            return v
        dit = {True: "oui", False: "non"}.get(defaut, defaut) if isinstance(defaut, bool) else defaut
        self.note(ici + cle, f"valeur inconnue, remplacée par « {dit} »")
        return defaut

    def inconnus(self, d: dict, connus, ici: str = "") -> None:
        for k in d:
            if k not in connus:
                self.note(f"{ici}{k}", "réglage inconnu, non gardé")


def _condition(c, L: _Lecture, ici: str, fin) -> Optional[dict]:
    if not isinstance(c, dict) or not isinstance(c.get("type"), str) or c["type"] not in TYPES:
        L.note(ici, "condition inconnue, non gardée")
        return None
    t = c["type"]
    ici += "."
    L.inconnus(c, _CHAMPS[t] | {"type"}, ici)
    if t == "tendance_ma":
        r = {"type": t, "periode": L.nombre(c, "periode", 10, 250, 200, int, ici),
             "position": L.choix(c, "position", ("dessus", "dessous"), "dessus", ici)}
    elif t == "croisement_ma":
        r = {"type": t, "rapide": L.nombre(c, "rapide", 5, 100, 20, int, ici),
             "lente": L.nombre(c, "lente", 10, 250, 50, int, ici),
             "sens": L.choix(c, "sens", ("haussier", "baissier"), "haussier", ici)}
    elif t == "rsi":
        r = {"type": t, "seuil": L.nombre(c, "seuil", 1, 99, 30, round, ici),
             "mode": L.choix(c, "mode", ("sous", "dessus", "repasse_dessus", "repasse_dessous"), "sous", ici)}
    elif t == "cassure":
        r = {"type": t, "periode": L.nombre(c, "periode", 5, 120, 20, int, ici),
             "sens": L.choix(c, "sens", ("haut", "bas"), "haut", ici)}
    elif t == "macd":
        r = {"type": t, "mode": L.choix(c, "mode", ("croise_dessus", "croise_dessous", "dessus", "dessous"),
                                        "croise_dessus", ici)}
    elif t == "volume":
        r = {"type": t, "multiple": L.nombre(c, "multiple", 1.0, 5.0, 1.5, fin, ici)}
    else:
        r = {"type": t, "min": L.nombre(c, "min", 40, 90, 60, round, ici)}
    if "moyenne" in _CHAMPS[t] and c.get("moyenne") is not None:
        r["moyenne"] = L.choix(c, "moyenne", ("simple", "exponentielle"), "exponentielle", ici)
    return r


def _liste_de(s: dict, cle: str, L: _Lecture) -> list:
    v = s.get(cle)
    if v is None or isinstance(v, list):
        return v or []
    L.note(cle, "liste illisible, non gardée")
    return []


def normaliser(brut: dict) -> dict:
    """La stratégie nettoyée : types connus, réglages bornés, valeurs par défaut.

    Rien n'est jeté en silence : ce qui n'a pas été gardé tel quel est dans
    `ignores`, avec le champ et la raison en français. Sans cela, un réglage
    que le serveur ne connaît pas donnait une réponse 200, une autre règle,
    et une surveillance qui prévient à côté."""
    L = _Lecture()
    if brut and not isinstance(brut, dict):
        L.note("regles", "règles illisibles, non gardées")
    s = dict(brut) if isinstance(brut, dict) else {}
    # `_test` est lu à part ; `ignores` revient d'une lecture d'avant.
    L.inconnus(s, _CHAMPS_REGLES | {"_test", "ignores"})
    calcul = L.choix(s, "calcul", ("moteur", "atelier"), "moteur")
    # Les bornes de l'atelier sont un peu plus larges, et ses nombres exacts.
    atelier = calcul == "atelier"
    plancher, plafond = (0.25, 20.0) if atelier else (0.3, 10.0)

    def fin(x: float) -> float:
        return round(x, 4 if atelier else 2)

    recues = _liste_de(s, "conditions", L)
    conds = [r for i, c in enumerate(recues[:CONDITIONS_MAX + 3])
             if (r := _condition(c, L, f"conditions[{i}]", fin)) is not None]
    if len(recues) > CONDITIONS_MAX + 3:
        L.note("conditions", f"trop de conditions : les {CONDITIONS_MAX + 3} premières sont gardées")
    actifs = []
    for i, brute in enumerate(_liste_de(s, "actifs", L)):
        a = str(brute or "").strip().upper()
        if a in actifs:
            continue
        if not SYMBOLE.fullmatch(a):
            L.note(f"actifs[{i}]", "symbole invalide, non gardé")
        elif len(actifs) == ACTIFS_MAX:
            L.note(f"actifs[{i}]", f"{ACTIFS_MAX} actifs au maximum, non gardé")
        else:
            actifs.append(a)
    sortie = None
    if s.get("sortie") is not None:
        if isinstance(s["sortie"], dict) and s["sortie"].get("type") == "score_nimbo":
            L.note("sortie", "la note du scanner ne sert qu'à entrer, non gardée")
        else:
            sortie = _condition(s["sortie"], L, "sortie", fin)
    nom = propre(s.get("nom") or "", 1000)
    if len(nom) > 60:
        L.note("nom", "nom coupé à 60 caractères")
    return {
        "nom": nom[:60].strip() or "Ma stratégie",
        "sens": L.choix(s, "sens", ("achat", "vente"), "achat"),
        "unite": L.choix(s, "unite", (*UNITES, *RAPIDES), "1d"),
        "conditions": conds,
        "lien": L.choix(s, "lien", ("toutes", "une"), "toutes"),
        "stop_atr": L.nombre(s, "stop_atr", plancher, 8.0, 2.0, fin),
        "suit": L.choix(s, "suit", (True, False), False),
        "objectif_r": L.nombre(s, "objectif_r", plancher, plafond, 2.0, fin),
        "sans_objectif": L.choix(s, "sans_objectif", (True, False), False),
        "sortie": sortie,
        "duree_max": L.nombre(s, "duree_max", 2, 260, 20, int),
        "risque_pct": L.nombre(s, "risque_pct", 0.1, 20.0, 1.0, fin),
        "actifs": actifs,
        "calcul": calcul,
        "ignores": L.ignores,
    }


def surveillable(s: dict) -> tuple[bool, Optional[str]]:
    """Le serveur peut-il prévenir quand elle se déclenche ? Sinon, pourquoi."""
    if s["unite"] in RAPIDES:
        minutes = 15 if s["unite"] == "15m" else 5
        return False, (f"À ce rythme, tout se joue en bougies de {minutes} minutes : le site ne regarde les cours que "
                       "toutes les deux heures, il préviendrait trop tard. Elle se rejoue, elle ne se surveille pas.")
    return True, None


def decrire_condition(c: dict) -> str:
    """La condition en français, telle que Nord la relit à la personne."""
    t = c["type"]
    if t == "tendance_ma":
        return f"le prix est {'au-dessus' if c['position'] == 'dessus' else 'en dessous'} de sa moyenne {c['periode']}"
    if t == "croisement_ma":
        return (f"la moyenne {c['rapide']} est {'au-dessus' if c['sens'] == 'haussier' else 'en dessous'} "
                f"de la moyenne {c['lente']}")
    if t == "rsi":
        return {"sous": f"le RSI est sous {c['seuil']}", "dessus": f"le RSI est au-dessus de {c['seuil']}",
                "repasse_dessus": f"le RSI repasse au-dessus de {c['seuil']}",
                "repasse_dessous": f"le RSI repasse sous {c['seuil']}"}[c["mode"]]
    if t == "cassure":
        return (f"le prix clôture au-dessus du plus haut des {c['periode']} dernières bougies" if c["sens"] == "haut"
                else f"le prix clôture sous le plus bas des {c['periode']} dernières bougies")
    if t == "macd":
        return {"croise_dessus": "le MACD croise sa ligne de signal vers le haut",
                "croise_dessous": "le MACD croise sa ligne de signal vers le bas",
                "dessus": "le MACD est au-dessus de sa ligne de signal",
                "dessous": "le MACD est sous sa ligne de signal"}[c["mode"]]
    if t == "volume":
        return f"le volume dépasse {str(c['multiple']).replace('.', ',')} fois sa moyenne"
    if t == "score_nimbo":
        return f"la note du scanner atteint au moins {c['min']}"
    return t


# ── La vérification ────────────────────────────────────────────────────────

def _avis(niveau: str, cle: str, texte: str) -> dict:
    return {"niveau": niveau, "cle": cle, "texte": texte}


def verifier(s: dict) -> list[dict]:
    """Ce que Nord relève dans la stratégie, avant tout test.

    « erreur » empêche le test (la stratégie ne peut pas fonctionner),
    « attention » le permet mais dit le risque, « conseil » éclaire.
    Chaque phrase dit le problème et sa conséquence, sans jargon."""
    avis: list[dict] = []
    conds = s["conditions"]
    unite = UNITES.get(s["unite"]) or RAPIDES[s["unite"]]
    # Quand une seule condition suffit, rien ne s'exclut et rien ne se raréfie.
    ensemble = s["lien"] == "toutes"

    if not conds:
        avis.append(_avis("erreur", "aucune_condition",
                          "Il n'y a aucune condition d'entrée : la stratégie achèterait n'importe quand. "
                          "Choisissez au moins une raison d'entrer."))
    if len(conds) > CONDITIONS_MAX:
        avis.append(_avis("erreur", "trop_conditions",
                          f"Plus de {CONDITIONS_MAX} conditions à réunir en même temps : elles ne se "
                          "rencontreront presque jamais. Gardez les plus importantes."))
    elif len(conds) >= 4 and ensemble:
        avis.append(_avis("attention", "beaucoup_conditions",
                          "Quatre conditions ou plus à réunir le même jour, c'est rare : attendez-vous à peu "
                          "de trades, donc à un test difficile à interpréter."))
    if not s["actifs"]:
        avis.append(_avis("erreur", "aucun_actif", "Choisissez au moins un actif sur lequel tester la stratégie."))

    par_type: dict[str, list[dict]] = {}
    for c in conds:
        par_type.setdefault(c["type"], []).append(c)

    # Des conditions qui s'excluent : elles ne peuvent pas être vraies ensemble.
    tma = par_type.get("tendance_ma", []) if ensemble else []
    for i, c1 in enumerate(tma):
        for c2 in tma[i + 1:]:
            if c1["periode"] == c2["periode"] and c1["position"] != c2["position"]:
                avis.append(_avis("erreur", "ma_contradictoire",
                                  f"Le prix ne peut pas être à la fois au-dessus et en dessous de sa moyenne "
                                  f"{c1['periode']} : ces deux conditions ne seront jamais réunies."))
    rsis = par_type.get("rsi", [])
    hauts = [c["seuil"] for c in rsis if c["mode"] in ("dessus", "repasse_dessus")]
    bas = [c["seuil"] for c in rsis if c["mode"] in ("sous", "repasse_dessous")]
    if ensemble and hauts and bas and max(hauts) >= min(bas):
        avis.append(_avis("erreur", "rsi_contradictoire",
                          f"Le RSI ne peut pas être à la fois au-dessus de {max(hauts)} et sous {min(bas)} : "
                          "ces conditions s'excluent."))
    cass = par_type.get("cassure", [])
    if ensemble and any(c["sens"] == "haut" for c in cass) and any(c["sens"] == "bas" for c in cass):
        avis.append(_avis("erreur", "cassure_contradictoire",
                          "Une cassure par le haut et une cassure par le bas le même jour, c'est impossible."))
    macds = par_type.get("macd", [])
    if (ensemble and any(c["mode"] in ("croise_dessus", "dessus") for c in macds)
            and any(c["mode"] in ("croise_dessous", "dessous") for c in macds)):
        avis.append(_avis("erreur", "macd_contradictoire",
                          "Le MACD ne peut pas être au-dessus et en dessous de sa ligne de signal en même temps."))
    sortie = s["sortie"]
    croisements = par_type.get("croisement_ma", [])
    if sortie and sortie["type"] == "croisement_ma":
        croisements = croisements + [sortie]
    for c in croisements:
        if c["rapide"] >= c["lente"]:
            avis.append(_avis("erreur", "croisement_inverse",
                              f"La moyenne « rapide » ({c['rapide']}) doit être plus courte que la « lente » "
                              f"({c['lente']}), sinon le croisement ne veut rien dire."))

    # Des conditions qui se contredisent sans s'exclure : presque jamais ensemble.
    survendu = any(c["mode"] == "sous" and c["seuil"] <= 40 for c in rsis)
    if ensemble and survendu and any(c["sens"] == "haut" for c in cass):
        avis.append(_avis("attention", "rebond_et_cassure",
                          "Un RSI bas veut dire que le prix vient de baisser ; une cassure du plus haut veut dire "
                          "qu'il est au sommet. Les deux arrivent presque jamais le même jour : choisissez votre "
                          "idée, rebond ou cassure."))
    for c in rsis:
        if c["mode"] == "sous" and c["seuil"] < 15 or c["mode"] == "dessus" and c["seuil"] > 85:
            avis.append(_avis("attention", "rsi_extreme",
                              f"Un RSI {'sous' if c['mode'] == 'sous' else 'au-dessus de'} {c['seuil']} est "
                              "exceptionnel : quelques fois par an au mieux. Les repères habituels sont 30 et 70."))

    # Le plan de sortie.
    R = s["objectif_r"]
    seuil_gain = 1 / (1 + R) * 100
    if s["sans_objectif"]:
        if not sortie and not s["suit"]:
            avis.append(_avis("attention", "sans_sortie_gagnante",
                              "Sans objectif, il faut une autre façon de sortir avec un gain : un stop qui suit le "
                              "prix, ou une condition de sortie."))
    elif R < 1:
        avis.append(_avis("attention", "objectif_court",
                          f"Votre objectif ({str(R).replace('.', ',')} fois le risque) est plus proche que votre "
                          f"stop : pour gagner de l'argent, il faudra avoir raison plus de {seuil_gain:.0f} fois "
                          "sur 100, frais en plus. Peu de stratégies y arrivent."))
    elif R > 5:
        avis.append(_avis("attention", "objectif_lointain",
                          f"Un objectif à {str(R).replace('.', ',')} fois le risque sera rarement atteint : la "
                          "plupart des trades finiront au stop ou à la durée maximale."))
    if s["stop_atr"] < 1:
        avis.append(_avis("attention", "stop_serre",
                          f"Votre stop est à moins d'une « volatilité » (ATR) du prix : les variations normales "
                          f"d'une {unite} suffisent à le toucher, même si votre idée était juste."))
    elif s["stop_atr"] > 5:
        avis.append(_avis("attention", "stop_large",
                          "Un stop aussi large oblige à prendre de toutes petites positions pour respecter votre "
                          "risque, et laisse les pertes durer longtemps."))
    distance = s["stop_atr"] * R  # en ATR, jusqu'à l'objectif
    besoin = distance ** 2         # ordre de grandeur, en bougies, pour parcourir cette distance
    if not s["sans_objectif"] and s["duree_max"] < besoin * 0.5:
        avis.append(_avis("attention", "duree_courte",
                          f"Votre objectif est à environ {str(round(distance, 1)).replace('.', ',')} volatilités du prix ; en "
                          f"{s['duree_max']} {unite}s, le prix a rarement le temps d'y aller. Beaucoup de trades "
                          "sortiront à la durée maximale, ni gagnés ni perdus."))

    # Une condition de volume là où il n'y en a pas : jamais vraie.
    if s["calcul"] == "atelier" and par_type.get("volume"):
        muets = [a for a in s["actifs"] if not A.a_volume(a)]
        if muets:
            avis.append(_avis("attention", "sans_volume",
                              "Un indice ou une paire de devises n'a pas de volume publié : votre condition de volume "
                              f"n'y sera jamais vraie ({', '.join(muets)})."))

    # Le risque.
    rp = s["risque_pct"]
    if rp > 5:
        avis.append(_avis("attention", "risque_ruineux",
                          f"Risquer {str(rp).replace('.', ',')} % du capital par trade : dix pertes d'affilée, ce "
                          f"qui arrive, retirent environ {100 * (1 - (1 - rp / 100) ** 10):.0f} % du compte. "
                          "La plupart des traders restent entre 0,5 et 2 %."))
    elif rp > 2:
        avis.append(_avis("attention", "risque_eleve",
                          f"{str(rp).replace('.', ',')} % par trade, c'est agressif : une série de pertes normale "
                          "fera mal. Entre 0,5 et 2 % laisse le temps d'apprendre."))

    if s["sens"] == "vente":
        avis.append(_avis("attention", "vente",
                          "Vendre à découvert : sur 40 actifs et 5 ans, les ventes du moteur de Nord ont perdu "
                          "en moyenne. Les marchés montent plus souvent qu'ils ne baissent sur la durée. "
                          "Le test vous dira si votre idée fait mieux."))
    # Le sens des conditions comparé au sens du trade.
    if s["sens"] == "achat" and any(c["sens"] == "bas" for c in cass):
        avis.append(_avis("attention", "achat_sur_cassure_basse",
                          "Acheter quand le prix casse son plus bas, c'est acheter pendant une chute. C'est "
                          "possible (un pari de rebond), mais le stop sera souvent touché."))
    if s["sens"] == "vente" and any(c["sens"] == "haut" for c in cass):
        avis.append(_avis("attention", "vente_sur_cassure_haute",
                          "Vendre quand le prix casse son plus haut, c'est parier contre un marché qui monte."))
    return avis


def bloquante(avis: list[dict]) -> bool:
    return any(a["niveau"] == "erreur" for a in avis)


# ── Les signaux ────────────────────────────────────────────────────────────

def _ema(x: pd.Series, n: int) -> pd.Series:
    return x.ewm(span=n, adjust=False).mean()


# Les calculs de l'atelier, écrits comme dans facade/espace/moteur.js : mêmes
# opérations dans le même ordre, donc les mêmes nombres jusqu'à l'arrondi. Une
# bougie sans valeur vaut NaN, et toute comparaison avec elle est fausse.

def _moy_atelier(p, n: int) -> np.ndarray:
    """La moyenne simple des n dernières bougies, celle du jour comprise."""
    p = np.asarray(p, dtype=float)
    r = np.full(len(p), np.nan)
    somme = 0.0
    for i, x in enumerate(p.tolist()):
        somme += x
        if i >= n:
            somme -= float(p[i - n])
        if i >= n - 1:
            r[i] = somme / n
    return r


def _expo_atelier(p, n: int) -> np.ndarray:
    """La moyenne exponentielle, qui part de la moyenne des n premières valeurs."""
    r = np.full(len(p), np.nan)
    k, e, somme, vus = 2 / (n + 1), 0.0, 0.0, 0
    for i, x in enumerate(np.asarray(p, dtype=float).tolist()):
        if x != x:
            continue
        vus += 1
        if vus < n:
            somme += x
        elif vus == n:
            e = r[i] = (somme + x) / n
        else:
            e = r[i] = x * k + e * (1 - k)
    return r


def _rsi_atelier(c, n: int = 14) -> np.ndarray:
    c = np.asarray(c, dtype=float).tolist()
    r = np.full(len(c), np.nan)
    h = b = 0.0
    for i in range(1, len(c)):
        d = c[i] - c[i - 1]
        u, v = max(0.0, d), max(0.0, -d)
        if i <= n:
            h += u / n
            b += v / n
        else:
            h = (h * (n - 1) + u) / n
            b = (b * (n - 1) + v) / n
        if i >= n:
            r[i] = 100 - 100 / (1 + h / b) if b else 100.0
    return r


def _atr_atelier(h, l, c, n: int = 14) -> np.ndarray:
    h, l, c = (np.asarray(x, dtype=float).tolist() for x in (h, l, c))
    r = np.full(len(c), np.nan)
    s = 0.0
    for i in range(1, len(c)):
        d = max(h[i], c[i - 1]) - min(l[i], c[i - 1])
        s = s + d / n if i <= n else (s * (n - 1) + d) / n
        if i >= n:
            r[i] = s
    return r


def _moyenne(c: pd.Series, n: int, cd: dict) -> pd.Series:
    """La moyenne que cette condition demande (voir _CHAMPS)."""
    return pd.Series(_moy_atelier(c, n), index=c.index) if cd.get("moyenne") == "simple" else _ema(c, n)


def _rsi(c: pd.Series, atelier: bool) -> pd.Series:
    return pd.Series(_rsi_atelier(c), index=c.index) if atelier else rsi_wilder(c)


def _macd(c: pd.Series, atelier: bool) -> tuple[pd.Series, pd.Series]:
    """Le MACD et sa ligne de signal."""
    if not atelier:
        m = _ema(c, 12) - _ema(c, 26)
        return m, _ema(m, 9)
    m = _expo_atelier(c, 12) - _expo_atelier(c, 26)
    return pd.Series(m, index=c.index), pd.Series(_expo_atelier(m, 9), index=c.index)


def _volume_moyen(v: pd.Series, atelier: bool) -> pd.Series:
    """Sur vingt bougies : celle du jour comprise dans l'atelier, sinon les vingt d'avant."""
    return pd.Series(_moy_atelier(v.fillna(0), 20), index=v.index) if atelier else v.shift(1).rolling(20).mean()


def _atr(hist: pd.DataFrame, atelier: bool) -> np.ndarray:
    h, l, c = (hist[k].astype(float) for k in ("High", "Low", "Close"))
    return _atr_atelier(h, l, c) if atelier else atr_wilder(h, l, c).to_numpy(float)


def semaines(hist: pd.DataFrame) -> pd.DataFrame:
    """Les bougies d'une semaine, faites avec celles du jour, comme `semaines`
    dans facade/espace/moteur.js. Celles de la source ne sont pas les mêmes :
    sur les devises, presque toutes les clôtures diffèrent. Des semaines déjà
    faites ressortent telles quelles."""
    lundi = pd.DatetimeIndex(hist.index)
    lundi = (lundi.tz_localize(None) if lundi.tz is not None else lundi).normalize()
    lundi = lundi - pd.to_timedelta(lundi.weekday, unit="D")
    g = hist.groupby(lundi)
    s = g.agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
    s.index = pd.DatetimeIndex(hist.index.to_series().groupby(lundi).first().values)
    return s


def preparer(hist: pd.DataFrame, s: dict, symbol: str = "") -> pd.DataFrame:
    """Les bougies que la stratégie peut lire.

    Pour l'atelier, ce sont exactement celles que le navigateur reçoit
    (`bougies_nettes`, _prices.py) : les prix bruts de la source donnaient
    parfois un autre jour de signal. Et il ne compte pas le volume d'un indice
    ou d'une devise, même quand la source en donne un."""
    if s["calcul"] != "atelier":
        return hist.dropna(subset=["High", "Low", "Close"])
    if not {"Open", "High", "Low", "Close"} <= set(hist.columns):
        return hist.iloc[:0]
    from ._prices import bougies_nettes
    bon, o, h, l, c, v = bougies_nettes(hist, symbol)
    if symbol and not A.a_volume(symbol):
        v = np.zeros(len(c))
    propre_ = pd.DataFrame({"Open": o, "High": h, "Low": l, "Close": c, "Volume": v}, index=hist.index[bon])
    return semaines(propre_) if s["unite"] == "1wk" and len(propre_) else propre_


def masques(hist: pd.DataFrame, conds: list[dict], atelier: bool = False) -> dict[str, pd.Series]:
    """Pour chaque condition (hors score du moteur), un vrai/faux par bougie,
    calculé avec les seules données connues à la clôture de cette bougie."""
    h, l, c = hist["High"].astype(float), hist["Low"].astype(float), hist["Close"].astype(float)
    v = hist["Volume"].astype(float) if "Volume" in hist else pd.Series(np.nan, index=hist.index)
    out: dict[str, pd.Series] = {}
    rsi = None
    macd = sig = None
    for i, cd in enumerate(conds):
        t = cd["type"]; cle = f"{i}:{t}"
        # Une moyenne exponentielle a une valeur dès la première bougie : on
        # attend qu'elle en ait vu assez. Une moyenne simple attend d'elle-même.
        simple = cd.get("moyenne") == "simple"
        if t == "tendance_ma":
            ma = _moyenne(c, cd["periode"], cd)
            m = c > ma if cd["position"] == "dessus" else c < ma
            if not simple:
                m &= np.arange(len(c)) >= cd["periode"]
        elif t == "croisement_ma":
            r, lt = _moyenne(c, cd["rapide"], cd), _moyenne(c, cd["lente"], cd)
            m = r > lt if cd["sens"] == "haussier" else r < lt
            if not simple:
                m &= np.arange(len(c)) >= cd["lente"]
        elif t == "rsi":
            rsi = rsi if rsi is not None else _rsi(c, atelier)
            s = cd["seuil"]
            if cd["mode"] == "sous":
                m = rsi < s
            elif cd["mode"] == "dessus":
                m = rsi > s
            elif cd["mode"] == "repasse_dessus":
                m = (rsi > s) & (rsi.shift(1) <= s)
            else:
                m = (rsi < s) & (rsi.shift(1) >= s)
        elif t == "cassure":
            n = cd["periode"]
            if cd["sens"] == "haut":
                m = c > h.shift(1).rolling(n).max()
            else:
                m = c < l.shift(1).rolling(n).min()
        elif t == "macd":
            if macd is None:
                macd, sig = _macd(c, atelier)
            if cd["mode"] == "croise_dessus":
                m = (macd > sig) & (macd.shift(1) <= sig.shift(1))
            elif cd["mode"] == "croise_dessous":
                m = (macd < sig) & (macd.shift(1) >= sig.shift(1))
            elif cd["mode"] == "dessus":
                m = macd > sig
            else:
                m = macd < sig
            if not atelier:
                m &= np.arange(len(c)) >= 35
        elif t == "volume":
            m = v > cd["multiple"] * _volume_moyen(v, atelier)
        else:
            continue
        out[cle] = pd.Series(np.asarray(m, dtype=bool), index=hist.index).fillna(False)
    return out


def _score_nimbo_a(hist: pd.DataFrame, t: int) -> Optional[float]:
    """Le score du moteur à la clôture de la bougie t-1, sur l'historique d'alors."""
    from ._scoring import compute_score
    w = hist.iloc[max(0, t - 800):t]
    try:
        S = compute_score(w["High"], w["Low"], w["Close"], w["Volume"], current_price=float(w["Close"].iloc[-1]))
        return float(S["final_score"])
    except Exception:
        return None


# ── Le backtest ────────────────────────────────────────────────────────────

def _marcher(op, hi, lo, cl, i: int, d: float, s: dict, sortir) -> tuple[int, float, str, float]:
    """Un essai entré à la clôture de la bougie i, suivi jusqu'à sa sortie :
    le stop (qui peut suivre le prix), l'objectif, une condition, la durée.
    Rend la bougie de sortie, le prix, la raison, et le dernier stop. L'ordre
    des questions est celui de `essai` dans facade/espace/moteur.js."""
    v = 1 if s["sens"] == "achat" else -1
    px = cl[i]
    but = px + v * d * s["objectif_r"] if not s["sans_objectif"] else v * math.inf
    stop = px - v * d
    for k in range(i + 1, len(cl)):
        pire, mieux = (lo[k], hi[k]) if v > 0 else (hi[k], lo[k])
        # L'ouverture d'abord : c'est le premier prix de la bougie. Si elle a déjà
        # dépassé l'objectif, on est sorti là, quoi que fasse le prix ensuite.
        if v * (op[k] - stop) <= 0:
            return k, op[k], "stop", stop
        if v * (op[k] - but) >= 0:
            return k, op[k], "objectif", stop
        if v * (pire - stop) <= 0:
            return k, stop, "suivi" if s["suit"] and v * (stop - px) > 0 else "stop", stop
        if v * (mieux - but) >= 0:
            return k, but, "objectif", stop
        if sortir is not None and sortir[k]:
            return k, cl[k], "signal", stop
        if k - i >= s["duree_max"]:
            return k, cl[k], "durée", stop
        if s["suit"]:
            stop = max(stop, cl[k] - d) if v > 0 else min(stop, cl[k] + d)
    return len(cl) - 1, cl[-1], "en cours", stop


def rejouer(hist: pd.DataFrame, s: dict, symbol: str = "") -> dict:
    """Rejoue la stratégie sur un actif. Une position à la fois."""
    hist = preparer(hist, s, symbol)
    n = len(hist)
    if n < 80:
        return {"symbol": symbol, "trades": [], "erreur": "Historique trop court pour tester."}
    atelier = s["calcul"] == "atelier"
    hi, lo, cl = (hist[k].to_numpy(float) for k in ("High", "Low", "Close"))
    op = hist["Open"].to_numpy(float) if "Open" in hist else None
    atr = _atr(hist, atelier)
    M = masques(hist, s["conditions"], atelier)
    une = s["lien"] == "une"
    tous = np.zeros(n, dtype=bool) if une else np.ones(n, dtype=bool)
    for m in M.values():
        tous = tous | m.to_numpy() if une else tous & m.to_numpy()
    score_min = next((c["min"] for c in s["conditions"] if c["type"] == "score_nimbo"), None)
    # Le score coûte une dizaine de millisecondes ; le recalculer à chaque
    # jour candidat demandait près de mille calculs par actif (une minute et
    # demie pour cinq actifs). Il est recalculé une fois par semaine de cours
    # et réutilisé jusqu'au suivant : toujours sur des clôtures passées, donc
    # sans regarder le futur, au prix de quelques jours de retard au plus.
    pas_score = SCORE_PAS.get(s["unite"], 1)
    scores: dict[int, Optional[float]] = {}

    def score_au(t: int) -> Optional[float]:
        b = ((t - 1) // pas_score) * pas_score + 1  # la dernière date de calcul, au plus t
        if b not in scores:
            scores[b] = _score_nimbo_a(hist, b)
        return scores[b]

    achat = s["sens"] == "achat"
    sortir = None
    if s["sortie"]:
        sortir = next(iter(masques(hist, [s["sortie"]], atelier).values())).to_numpy()
    # Les sorties d'avant gardent leur calcul d'avant ; les nouvelles, et
    # l'atelier, passent par `_marcher`.
    neuf = atelier or s["suit"] or s["sans_objectif"] or sortir is not None
    if atelier:
        # Cinq ans (dix en semaines) quand l'historique est plus long : ce qui
        # précède sert à chauffer les moyennes. Sinon, dès la deuxième bougie.
        bougies = 520 if s["unite"] == "1wk" else 5 * (365 if A.monde(symbol) == "crypto" else 252)
        debut = max(1, n - bougies)
        cout, a_l_achat = A.frais(symbol), A.taxe(symbol) if achat else 0.0
    else:
        debut = 60
    ouvertures = op if op is not None else np.full(n, np.nan)
    trades = []
    refus = []  # tout était réuni, sauf la note du scanner
    t = debut + 1 if atelier else debut
    while t < (n if atelier else n - 1):
        # La bougie t-1 vient de clôturer : on regarde si tout y est réuni.
        ok = bool(tous[t - 1])
        if not np.isfinite(atr[t - 1]) or atr[t - 1] <= 0:
            t += 1
            continue
        if score_min is not None and ok != une:
            # Il manque la réponse du score : exigé avec les autres, ou seul espoir.
            sc = score_au(t)
            ok = sc is not None and sc >= score_min
            if not ok and not une:
                refus.append({"i": t - 1, "score": round(sc) if sc is not None else None})
        if not ok:
            t += 1
            continue
        entree = cl[t - 1]
        risque = s["stop_atr"] * atr[t - 1]
        stop = entree - risque if achat else entree + risque
        cible = entree + s["objectif_r"] * risque if achat else entree - s["objectif_r"] * risque
        if neuf:
            i1, sortie, issue, dernier = _marcher(ouvertures, hi, lo, cl, t - 1, risque, s, sortir)
            duree = i1 - (t - 1)
        else:
            issue, sortie, duree = _walk_barriers(hi, lo, cl, t, s["duree_max"], entree, stop, cible, achat, op)
            issue, dernier = {"target": "objectif", "stop": "stop", "timeout": "durée"}[issue], stop
        brut = (sortie - entree) if achat else (entree - sortie)
        if atelier:
            r = (brut - entree * (cout + a_l_achat) - sortie * cout) / risque
        else:
            r = brut / risque - 2 * (FRAIS_BPS / 10_000) * entree / risque
        trades.append({
            "symbol": symbol,
            "entree_le": str(hist.index[t - 1])[:10],
            "sortie_le": str(hist.index[min(t - 1 + duree, n - 1)])[:10],
            "entree": round(float(entree), 6), "sortie": round(float(sortie), 6),
            "issue": issue,
            "r": round(float(r), 3), "bougies": int(duree),
            "stop": round(float(stop), 6),
            "objectif": None if s["sans_objectif"] else round(float(cible), 6),
            "i_e": int(t - 1), "i_s": int(min(t - 1 + duree, n - 1)),
        })
        if s["suit"]:
            trades[-1]["stop_final"] = round(float(dernier), 6)
        # La position suivante ne commence qu'une fois celle-ci fermée ; dans
        # l'atelier, pas le jour même de la sortie.
        t = t + duree + (1 if atelier else 0)
    # Combien de fois chaque condition était vraie : ce qui rend la stratégie rare.
    frequences = {k: round(float(m.iloc[debut:].mean()) * 100, 1) for k, m in M.items()}
    return {
        "symbol": symbol, "trades": trades, "frequences": frequences, "refus": refus, "masques": M, "i_debut": debut,
        "debut": str(hist.index[debut])[:10], "fin": str(hist.index[-1])[:10],
        "achat_conserve_pct": round(float((cl[-1] / cl[debut] - 1) * 100), 1),
    }


def _liste(x) -> list:
    """Une série en liste JSON : six chiffres significatifs, None pour les trous."""
    out = []
    for v in np.asarray(x, dtype=float):
        out.append(float(f"{v:.6g}") if np.isfinite(v) else None)
    return out


def film(hist: pd.DataFrame, s: dict, symbol: str = "") -> dict:
    """Tout ce qu'il faut pour rejouer la stratégie bougie par bougie : les
    cours, les indicateurs que ses conditions regardent, chaque condition
    vraie ou fausse à chaque clôture, et les trades avec leur stop et leur
    objectif. Les valeurs d'une bougie ne dépendent que du passé : le rejeu
    peut s'arrêter n'importe où sans dévoiler la suite."""
    hist = preparer(hist, s, symbol)
    atelier = s["calcul"] == "atelier"
    r = rejouer(hist, s, symbol)
    if r.get("erreur"):
        return {"symbol": symbol, "erreur": r["erreur"]}
    h, l, c = hist["High"].astype(float), hist["Low"].astype(float), hist["Close"].astype(float)
    o = hist["Open"].astype(float) if "Open" in hist else c
    v = hist["Volume"].astype(float) if "Volume" in hist else pd.Series(np.nan, index=hist.index)

    superpositions: dict[str, dict] = {}
    panneaux: dict[str, dict] = {}
    conditions = []
    for i, cd in enumerate(s["conditions"]):
        t = cd["type"]
        cle_valeur = None
        sorte = "sma" if cd.get("moyenne") == "simple" else "ema"
        if t == "tendance_ma":
            k = f"{sorte}{cd['periode']}"
            superpositions.setdefault(k, {"cle": k, "label": f"Moyenne {cd['periode']}",
                                          "valeurs": _liste(_moyenne(c, cd["periode"], cd))})
            cle_valeur = k
        elif t == "croisement_ma":
            for p in (cd["rapide"], cd["lente"]):
                k = f"{sorte}{p}"
                superpositions.setdefault(k, {"cle": k, "label": f"Moyenne {p}", "valeurs": _liste(_moyenne(c, p, cd))})
            cle_valeur = f"{sorte}{cd['rapide']}"
        elif t == "cassure":
            n = cd["periode"]
            k = f"{'haut' if cd['sens'] == 'haut' else 'bas'}{n}"
            serie = h.shift(1).rolling(n).max() if cd["sens"] == "haut" else l.shift(1).rolling(n).min()
            label = f"Plus haut des {n} dernières" if cd["sens"] == "haut" else f"Plus bas des {n} dernières"
            superpositions.setdefault(k, {"cle": k, "label": label, "valeurs": _liste(serie)})
            cle_valeur = k
        elif t == "rsi":
            p = panneaux.setdefault("rsi", {"type": "rsi", "label": "RSI (14)", "seuils": [],
                                            "series": [{"cle": "rsi", "label": "RSI", "valeurs": _liste(_rsi(c, atelier))}]})
            if cd["seuil"] not in p["seuils"]:
                p["seuils"].append(cd["seuil"])
            cle_valeur = "rsi"
        elif t == "macd":
            m, signal = _macd(c, atelier)
            panneaux.setdefault("macd", {"type": "macd", "label": "MACD (12, 26, 9)", "seuils": [0], "series": [
                {"cle": "macd", "label": "MACD", "valeurs": _liste(m)},
                {"cle": "signal", "label": "Signal", "valeurs": _liste(signal)}]})
            cle_valeur = "macd"
        elif t == "volume":
            p = panneaux.setdefault("volume", {"type": "volume", "label": "Volume", "seuils": [], "series": [
                {"cle": "volume", "label": "Volume", "valeurs": _liste(v)}]})
            k = f"vol{cd['multiple']}"
            if not any(x["cle"] == k for x in p["series"]):
                p["series"].append({"cle": k, "label": f"{str(cd['multiple']).replace('.', ',')} fois la moyenne",
                                    "valeurs": _liste(cd["multiple"] * _volume_moyen(v, atelier))})
            cle_valeur = "volume"
        m = r["masques"].get(f"{i}:{t}")
        conditions.append({
            "texte": decrire_condition(cd), "type": t, "valeur": cle_valeur,
            # La note du scanner coûte cher : elle n'est calculée que les jours où
            # le reste est réuni (voir `refus`).
            "masque": "".join("1" if x else "0" for x in m.to_numpy()) if m is not None else None,
        })

    return {
        "symbol": symbol, "unite": UNITES.get(s["unite"]) or RAPIDES[s["unite"]], "debut": r["i_debut"],
        "sens": s["sens"], "risque_pct": s["risque_pct"], "stop_atr": s["stop_atr"],
        "objectif_r": s["objectif_r"], "duree_max": s["duree_max"],
        "lien": s["lien"], "suit": s["suit"], "sans_objectif": s["sans_objectif"],
        "sortie": decrire_condition(s["sortie"]) if s["sortie"] else None,
        "dates": [str(d)[:10] for d in hist.index],
        "o": _liste(o), "h": _liste(h), "l": _liste(l), "c": _liste(c),
        "superpositions": list(superpositions.values()), "panneaux": list(panneaux.values()),
        "conditions": conditions, "trades": r["trades"], "refus": r["refus"],
        "achat_conserve_pct": r["achat_conserve_pct"],
    }


def _drawdown_r(rs: list[float]) -> float:
    pic, cumul, pire = 0.0, 0.0, 0.0
    for r in rs:
        cumul += r
        pic = max(pic, cumul)
        pire = min(pire, cumul - pic)
    return round(pire, 2)


def synthese(resultats: list[dict], s: dict) -> dict:
    """Les chiffres de tous les actifs réunis, et la lecture qu'en fait Nord."""
    trades = sorted([t for r in resultats for t in r.get("trades", [])], key=lambda t: t["sortie_le"])
    tous = trades
    # Un essai encore ouvert au dernier jour n'a pas de résultat.
    trades = [t for t in trades if t["issue"] != "en cours"]
    rs = [t["r"] for t in trades]
    n = len(rs)
    stats: dict[str, Any] = {"trades": n}
    lecture: list[dict] = []
    if n:
        gagnants = [r for r in rs if r > 0]
        perdants = [r for r in rs if r <= 0]
        total = sum(rs)
        rp = s["risque_pct"] / 100
        capital, courbe = 1.0, []
        for t in trades:
            capital *= 1 + rp * t["r"]
            courbe.append({"date": t["sortie_le"], "capital": round(capital * 100, 2), "r": t["r"], "symbol": t["symbol"]})
        dd_pct, pic = 0.0, 1.0
        c = 1.0
        for t in trades:
            c *= 1 + rp * t["r"]
            pic = max(pic, c)
            dd_pct = min(dd_pct, c / pic - 1)
        issues = {k: sum(1 for t in trades if t["issue"] == k) for k in ("objectif", "stop", "durée")}
        # Les sorties que seules les nouvelles stratégies connaissent.
        issues.update({k: v for k in ("suivi", "signal") if (v := sum(1 for t in trades if t["issue"] == k))})
        moitie = n // 2
        stats.update({
            "taux_gagnants": round(len(gagnants) / n * 100, 1),
            "r_moyen": round(total / n, 3),
            "r_total": round(total, 2),
            "gain_moyen_r": round(sum(gagnants) / len(gagnants), 2) if gagnants else 0,
            "perte_moyenne_r": round(sum(perdants) / len(perdants), 2) if perdants else 0,
            "facteur_profit": round(sum(gagnants) / -sum(perdants), 2) if perdants and sum(perdants) < 0 else None,
            "pire_serie_r": _drawdown_r(rs),
            "capital_final_pct": round((capital - 1) * 100, 1),
            "baisse_max_pct": round(dd_pct * 100, 1),
            "issues": issues,
            "duree_moyenne": round(sum(t["bougies"] for t in trades) / n, 1),
            "r_moyen_1re_moitie": round(sum(rs[:moitie]) / moitie, 3) if moitie else None,
            "r_moyen_2e_moitie": round(sum(rs[moitie:]) / (n - moitie), 3) if n - moitie else None,
            "courbe": courbe,
        })
        conserve = [r["achat_conserve_pct"] for r in resultats if r.get("trades") is not None and "achat_conserve_pct" in r]
        if conserve:
            stats["achat_conserve_pct"] = round(float(sum(conserve) / len(conserve)), 1)

        # La lecture de Nord : ce que les chiffres veulent dire, simplement.
        rm = total / n
        if n < 20:
            lecture.append(_avis("attention", "peu_de_trades",
                                 f"Seulement {n} trades : c'est trop peu pour savoir si la stratégie marche ou si "
                                 "elle a eu de la chance. Ajoutez des actifs ou assouplissez une condition."))
        if rm > 0.15:
            lecture.append(_avis("bien", "positif",
                                 f"En moyenne, chaque trade a rapporté {str(round(rm, 2)).replace('.', ',')} fois ce "
                                 "qu'il risquait, frais compris. C'est un bon signe, à confirmer en simulation."))
        elif rm > 0:
            lecture.append(_avis("conseil", "faible",
                                 f"Chaque trade a rapporté en moyenne {str(round(rm, 2)).replace('.', ',')} fois le "
                                 "risque : à peine positif. Une petite différence de marché ou de frais suffirait à "
                                 "l'effacer."))
        else:
            lecture.append(_avis("attention", "negatif",
                                 f"En moyenne, chaque trade a perdu {str(round(-rm, 2)).replace('.', ',')} fois ce "
                                 "qu'il risquait. Sur ces actifs et cette période, la stratégie aurait coûté de "
                                 "l'argent."))
        if gagnants and total > 2 and max(rs) > 0.5 * total:
            lecture.append(_avis("attention", "un_seul_trade",
                                 "Plus de la moitié du gain vient d'un seul trade : sans lui, le résultat serait bien "
                                 "plus faible. Ne comptez pas qu'il se reproduise."))
        if stats["r_moyen_1re_moitie"] is not None and stats["r_moyen_2e_moitie"] is not None:
            a, b = stats["r_moyen_1re_moitie"], stats["r_moyen_2e_moitie"]
            if (a > 0.1 and b < -0.05) or (a < -0.05 and b > 0.1):
                lecture.append(_avis("attention", "instable",
                                     "La stratégie a gagné sur une moitié de la période et perdu sur l'autre : son "
                                     "résultat dépend du moment. Méfiance."))
        if issues["durée"] > 0.5 * n:
            lecture.append(_avis("conseil", "trop_de_durees",
                                 "Plus de la moitié des trades sont sortis à la durée maximale : l'objectif est sans "
                                 "doute trop loin, ou la durée trop courte."))
        if stats["baisse_max_pct"] < -20:
            lecture.append(_avis("attention", "baisse_forte",
                                 f"Au pire moment, le compte aurait reculé de {abs(stats['baisse_max_pct']):.0f} % "
                                 "depuis son plus haut. Réduire le risque par trade réduirait d'autant ce creux."))
        if "achat_conserve_pct" in stats and s["sens"] == "achat":
            if stats["achat_conserve_pct"] > stats["capital_final_pct"] + 10:
                lecture.append(_avis("conseil", "moins_que_conserver",
                                     f"Acheter ces actifs au début et les garder aurait fait "
                                     f"{stats['achat_conserve_pct']:+.0f} % contre {stats['capital_final_pct']:+.0f} % "
                                     "pour la stratégie. Elle risque moins, mais rapporte moins."))
    else:
        # Aucun trade : dire quelle condition est la plus rare.
        freq: dict[str, list[float]] = {}
        for r in resultats:
            for k, v in (r.get("frequences") or {}).items():
                freq.setdefault(k, []).append(v)
        if freq:
            k, vals = min(freq.items(), key=lambda kv: sum(kv[1]) / len(kv[1]))
            i = int(k.split(":")[0])
            cd = s["conditions"][i] if i < len(s["conditions"]) else None
            lecture.append(_avis("attention", "aucun_trade",
                                 "Aucun trade en cinq ans : les conditions n'ont jamais été réunies le même jour."
                                 + (f" La plus rare : « {decrire_condition(cd)} » (vraie "
                                    f"{str(round(sum(vals) / len(vals), 1)).replace('.', ',')} % du temps)." if cd else "")))
        else:
            lecture.append(_avis("attention", "aucun_trade", "Aucun trade sur la période testée."))
    return {"stats": stats, "lecture": lecture, "trades": tous[-60:]}


# ── Le signal du jour ──────────────────────────────────────────────────────

def signal_du_jour(hist: pd.DataFrame, s: dict, prix: Optional[float] = None) -> dict:
    """La stratégie se déclenche-t-elle sur la dernière bougie close, et avec quel plan ?"""
    hist = hist.dropna(subset=["High", "Low", "Close"])
    ok, raison = surveillable(s)
    if not ok:
        return {"possible": False, "raison": raison}
    if len(hist) < 60:
        return {"possible": False, "raison": "Historique trop court."}
    atelier = s["calcul"] == "atelier"
    M = masques(hist, s["conditions"], atelier)
    etat = []
    for i, cd in enumerate(s["conditions"]):
        if cd["type"] == "score_nimbo":
            sc = _score_nimbo_a(hist, len(hist))
            ok = sc is not None and sc >= cd["min"]
            etat.append({"texte": decrire_condition(cd), "ok": bool(ok),
                         "valeur": round(sc) if sc is not None else None})
        else:
            m = M.get(f"{i}:{cd['type']}")
            etat.append({"texte": decrire_condition(cd), "ok": bool(m.iloc[-1]) if m is not None else False})
    vraies = sum(1 for e in etat if e["ok"])
    une = s["lien"] == "une"
    reunies = vraies > 0 if une else bool(etat) and vraies == len(etat)
    atr = float(_atr(hist, atelier)[-1])
    c = float(prix or hist["Close"].iloc[-1])
    achat = s["sens"] == "achat"
    risque = s["stop_atr"] * atr
    libre = s["sans_objectif"]
    plan = {
        "direction": "LONG" if achat else "SHORT",
        "entree": c,
        "stop": c - risque if achat else c + risque,
        "objectif": None if libre else c + s["objectif_r"] * risque if achat else c - s["objectif_r"] * risque,
        "rr": None if libre else s["objectif_r"],
    } if atr > 0 else None
    return {"possible": True, "reunies": reunies, "conditions": etat, "plan": plan, "lien": s["lien"],
            "manquantes": (0 if reunies else 1) if une else len(etat) - vraies}


# ── La façade et le serveur : la même stratégie, dite de deux façons ───────
#
# L'atelier de la façade garde ses stratégies dans son propre objet (voir
# facade/espace/strategie.js). Le serveur le garde tel quel sous le nom
# d'`origine`, et en tire ses `regles`. Les anciennes stratégies n'ont que des
# règles : leur origine est fabriquée à la lecture.

BOUGIES = {"j": "1d", "s": "1wk", "q": "15m", "m": "5m"}
SANS_OBJECTIF = 20   # dans l'atelier, un objectif à 20 fois le risque veut dire « aucun »
ORIGINE_MAX = 6 * 1024

# k : (type du serveur, champ du sens, {sens: sens du serveur},
#      {nombre: (nombre du serveur, plus petit, plus grand, entier)})
_PIECES = {
    "tendance": ("tendance_ma", "position", {"sur": "dessus", "sous": "dessous"}, {"n": ("periode", 10, 250, True)}),
    "croisement": ("croisement_ma", "sens", {"sur": "haussier", "sous": "baissier"},
                   {"a": ("rapide", 5, 100, True), "b": ("lente", 10, 250, True)}),
    "rsi": ("rsi", "mode", {"sous": "sous", "sur": "dessus", "remonte": "repasse_dessus",
                            "retombe": "repasse_dessous"}, {"v": ("seuil", 1, 99, True)}),
    "cassure": ("cassure", "sens", {"haut": "haut", "bas": "bas"}, {"n": ("periode", 5, 120, True)}),
    "macd": ("macd", "mode", {"monte": "croise_dessus", "baisse": "croise_dessous", "sur": "dessus",
                              "sous": "dessous"}, {}),
    "volume": ("volume", None, {}, {"x": ("multiple", 1, 5, False)}),
}
_PIECE_DE = {p[0]: k for k, p in _PIECES.items()}


class OrigineInvalide(ValueError):
    """L'objet reçu ne dit pas une stratégie : la phrase est montrée telle quelle."""


def _net(x) -> int | float:
    """2.0 redevient 2 : l'objet rendu est celui que la façade a envoyé."""
    x = float(x)
    return int(x) if x == int(x) else round(x, 4)


def _nombre_exact(d: dict, cle: str, mini, maxi, entier: bool, quoi: str, defaut=None,
                  L: Optional[_Lecture] = None, ici: str = ""):
    v = d.get(cle, defaut)
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not mini <= v <= maxi or (entier and v != int(v)):
        raise OrigineInvalide(f"{quoi} doit être un nombre{' entier' if entier else ''} entre {_fr(mini)} et {_fr(maxi)}.")
    r = _net(v)
    if L is not None and r != v:
        L.note(ici + cle, f"arrondi à {str(r).replace('.', ',')}")
    return r


def _choix_exact(d: dict, cle: str, valeurs, defaut, quoi: str):
    v = d.get(cle, defaut)
    if not isinstance(v, str) or v not in valeurs:
        raise OrigineInvalide(f"{quoi} n'est pas reconnu.")
    return v


def _piece(x, L: _Lecture, ici: str, quoi: str) -> dict:
    if not isinstance(x, dict) or not isinstance(x.get("k"), str) or x["k"] not in _PIECES:
        raise OrigineInvalide(f"{quoi} n'est pas reconnue.")
    _, champ, sens, nombres = _PIECES[x["k"]]
    L.inconnus(x, {"k", *nombres, *(["sens"] if champ else [])}, ici + ".")
    r = {"k": x["k"]}
    if champ:
        r["sens"] = _choix_exact(x, "sens", sens, None, f"Le sens de {quoi[0].lower() + quoi[1:]}")
    for cle, (_, mini, maxi, entier) in nombres.items():
        r[cle] = _nombre_exact(x, cle, mini, maxi, entier, f"Un réglage de {quoi[0].lower() + quoi[1:]}",
                               None, L, ici + ".")
    if x["k"] == "croisement" and r["a"] >= r["b"]:
        raise OrigineInvalide("La moyenne courte doit être plus courte que la longue.")
    return r


def lire_origine(brut) -> tuple[dict, list[dict]]:
    """L'objet de l'atelier vérifié champ par champ, et ce qui n'a pas été gardé.

    Ce qui décide d'un achat ou d'une vente doit être exact : une valeur
    fausse est refusée (OrigineInvalide), jamais remplacée. Un nom, un compte
    de versions ou un champ que l'on ne connaît pas n'empêche rien : il est
    corrigé ou laissé, et noté."""
    if not isinstance(brut, dict):
        raise OrigineInvalide("Cette stratégie est illisible.")
    L = _Lecture()
    L.inconnus(brut, {"nom", "sens", "lien", "bougie", "stop", "suit", "but", "duree", "sortie", "risque", "versions",
                      "monde", "actifs", "conditions", "veille"})
    pieces = brut.get("conditions")
    if not isinstance(pieces, list) or not pieces:
        raise OrigineInvalide("Il manque ce qui vous fait acheter : une condition suffit pour commencer.")
    if len(pieces) > CONDITIONS_MAX:
        raise OrigineInvalide(f"{CONDITIONS_MAX} conditions au maximum.")
    noms = brut.get("actifs")
    if not isinstance(noms, list) or not noms:
        raise OrigineInvalide("Choisissez au moins un actif.")
    if len(noms) > ACTIFS_MAX:
        raise OrigineInvalide(f"{ACTIFS_MAX} actifs au maximum par stratégie.")
    actifs = []
    for i, a in enumerate(noms):
        symbole = A.symbole(a)
        if symbole is None:
            raise OrigineInvalide(f"L'actif « {propre(a, 24)} » n'est pas reconnu.")
        a = A.identifiant(symbole)
        if a in actifs:
            L.note(f"actifs[{i}]", "actif en double, gardé une seule fois")
        else:
            actifs.append(a)
    suit = brut.get("suit", False)
    if not isinstance(suit, bool):
        raise OrigineInvalide("Le stop qui suit le prix se règle par oui ou par non.")
    but = brut.get("but", 2)
    if isinstance(but, (int, float)) and not isinstance(but, bool) and SANS_OBJECTIF < but < math.inf:
        but = SANS_OBJECTIF
    sortie = brut.get("sortie")
    nom = brut.get("nom")
    if nom is not None and not isinstance(nom, str):
        L.note("nom", "nom illisible, remplacé")
        nom = None
    nom = propre(nom or "", 1000)
    if len(nom) > 60:
        L.note("nom", "nom coupé à 60 caractères")
    versions = brut.get("versions", 1)
    if isinstance(versions, bool) or not isinstance(versions, int) or not 1 <= versions <= 100_000:
        L.note("versions", "valeur illisible, remplacée par 1")
        versions = 1
    monde = brut.get("monde")
    if not isinstance(monde, str) or monde not in A.MONDES:
        if monde is not None:
            L.note("monde", "marché inconnu, remplacé par celui du premier actif")
        monde = A.monde(A.symbole(actifs[0]))
    veille = brut.get("veille", False)
    if not isinstance(veille, bool):
        L.note("veille", "valeur inconnue, remplacée par « non »")
        veille = False
    return {
        "sens": _choix_exact(brut, "sens", ("achat", "vente"), "achat", "Le sens de la stratégie"),
        "lien": _choix_exact(brut, "lien", ("toutes", "une"), "toutes", "Le lien entre les conditions"),
        "bougie": _choix_exact(brut, "bougie", BOUGIES, "j", "Le rythme"),
        "stop": _nombre_exact(brut, "stop", 0.25, 8, False, "Le stop", 2, L),
        "suit": suit,
        "but": _nombre_exact({"but": but}, "but", 0.25, SANS_OBJECTIF, False, "L'objectif", None, L),
        "duree": _nombre_exact(brut, "duree", 2, 260, True, "Le temps laissé", 40),
        "sortie": _piece(sortie, L, "sortie", "La condition de sortie") if sortie is not None else None,
        "risque": _nombre_exact(brut, "risque", 0.1, 20, False, "Le risque", 1, L),
        "versions": versions,
        "monde": monde,
        "actifs": actifs,
        "nom": nom[:60].strip() or "Ma stratégie",
        "conditions": [_piece(x, L, f"conditions[{i}]", f"La condition {i + 1}") for i, x in enumerate(pieces)],
        "veille": veille,
    }, L.ignores


def _vers_condition(x: dict) -> dict:
    type_, champ, sens, nombres = _PIECES[x["k"]]
    r = {"type": type_, **({champ: sens[x["sens"]]} if champ else {}),
         **{n[0]: x[cle] for cle, n in nombres.items()}}
    # L'atelier compte chaque jour autant que les autres.
    if "moyenne" in _CHAMPS[type_]:
        r["moyenne"] = "simple"
    return r


def _vers_piece(c: dict) -> dict:
    k = _PIECE_DE[c["type"]]
    _, champ, sens, nombres = _PIECES[k]
    return {"k": k, **({"sens": next(a for a, b in sens.items() if b == c[champ])} if champ else {}),
            **{cle: _net(c[n[0]]) for cle, n in nombres.items()}}


def vers_regles(origine: dict) -> dict:
    """Les règles du serveur, tirées d'une origine déjà lue par `lire_origine`."""
    return normaliser({
        "nom": origine["nom"], "sens": origine["sens"], "unite": BOUGIES[origine["bougie"]],
        "conditions": [_vers_condition(x) for x in origine["conditions"]], "lien": origine["lien"],
        "stop_atr": origine["stop"], "suit": origine["suit"], "objectif_r": origine["but"],
        "sans_objectif": origine["but"] >= SANS_OBJECTIF,
        "sortie": _vers_condition(origine["sortie"]) if origine["sortie"] else None,
        "duree_max": origine["duree"], "risque_pct": origine["risque"],
        "actifs": [A.symbole(a) for a in origine["actifs"]], "calcul": "atelier",
    })


def vers_origine(regles: dict) -> tuple[Optional[dict], list[str]]:
    """L'objet de l'atelier fabriqué depuis des règles, et ce qui y changera.

    None quand une condition n'existe pas dans l'atelier (la note du scanner) :
    la stratégie se lit alors, elle ne s'y modifie pas."""
    toutes = regles["conditions"] + ([regles["sortie"]] if regles["sortie"] else [])
    if any(c["type"] not in _PIECE_DE for c in toutes):
        return None, ["Elle s'appuie sur la note du scanner, que l'atelier ne connaît pas."]
    ecarts = []
    if any("moyenne" in _CHAMPS[c["type"]] and c.get("moyenne") != "simple" for c in toutes):
        ecarts.append("Ses moyennes donnaient plus de poids aux derniers jours ; l'atelier compte chaque jour autant.")
    if regles["calcul"] != "atelier":
        ecarts.append("Les frais et les premiers jours de l'historique y sont comptés un peu autrement.")
    actifs = regles["actifs"]
    return {
        "sens": regles["sens"], "lien": regles["lien"],
        "bougie": next(b for b, u in BOUGIES.items() if u == regles["unite"]),
        "stop": _net(regles["stop_atr"]), "suit": regles["suit"],
        "but": SANS_OBJECTIF if regles["sans_objectif"] else _net(regles["objectif_r"]),
        "duree": regles["duree_max"], "sortie": _vers_piece(regles["sortie"]) if regles["sortie"] else None,
        "risque": _net(regles["risque_pct"]), "versions": 1,
        "monde": A.monde(actifs[0]) if actifs else "europe",
        "actifs": [A.identifiant(a) for a in actifs], "nom": regles["nom"],
        "conditions": [_vers_piece(c) for c in regles["conditions"]], "veille": False,
    }, ecarts
