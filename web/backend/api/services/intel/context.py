"""
Ce que le moteur sait d'UN actif, en ce moment.

C'est le point d'entrée que consomme l'écran d'analyse. Toute la complexité —
soixante-dix articles, soixante événements, des chaînes de transmission, des
décomptes de sources — vit derrière ; ce qui sort tient en quelques phrases.
C'est la règle fondamentale du cahier des charges : le moteur ne doit pas
montrer son intelligence, il doit s'en servir pour simplifier.

L'ORDRE DE SORTIE SUIT LA QUESTION QU'ON SE POSE :

    ce qui se passe -> pourquoi ça le concerne -> ce qui reste incertain
                    -> ce que le marché en fait

Et une contrainte tenue partout : quand rien ne relie l'actualité à cet actif,
on le DIT. Un écran qui trouve toujours quelque chose à dire sur chaque actif
ment sur la moitié d'entre eux.
"""

import asyncio
import logging
import time
from datetime import datetime, timezone

from . import (cluster, confidence, exposure, reaction, sens, sources, store,
               transmission)
from ..news_fetcher import _lien_sur, collect_all

logger = logging.getLogger(__name__)

# Le moteur ne relit pas les flux à chaque consultation : les flux changent
# toutes les quelques minutes, les consultations toutes les secondes.
#
# Un jour calme, la lecture ne donne aucun dossier. C'est un résultat comme un
# autre, et il se garde aussi longtemps : sans cela, chaque fiche ouverte ce
# jour-là redemandait leurs articles à tous les journaux.
DUREE = 600.0       # dix minutes
APRES_PANNE = 60.0  # aucun journal n'a répondu : on retente au bout d'une minute
VIEUX = 3600.0      # jusqu'à une heure, l'ancienne lecture est servie pendant que la neuve se fait
_CACHE: dict = {"dossiers": [], "lu": None, "jusqu_a": 0.0}
_lecture: asyncio.Task | None = None

# Ce que la dernière lecture a réellement vu. Sert à répondre honnêtement quand
# le moteur ne trouve rien : « rien à signaler » ne veut rien dire tant qu'on
# ignore si l'on a lu soixante-dix articles ou zéro.
_VEILLE: dict = {"articles": 0, "redactions": 0, "groupes": 0, "dossiers": 0,
                 "lu_a": None}


def veille() -> dict:
    """L'état de la dernière lecture de presse. Copie, pour ne pas être muté."""
    return dict(_VEILLE)


async def _dossiers() -> list[dict]:
    """Les dossiers du moment, montés une fois puis réutilisés."""
    maintenant = time.monotonic()
    if maintenant >= _CACHE["jusqu_a"]:
        tache = _lancer_lecture()
        if _CACHE["lu"] is None or maintenant - _CACHE["lu"] > VIEUX:
            # Le bouclier : un visiteur qui part ne coupe pas la lecture des autres.
            await asyncio.shield(tache)
    return _CACHE["dossiers"]


def _lancer_lecture() -> asyncio.Task:
    """Une seule lecture à la fois, partagée par tous ceux qui l'attendent."""
    global _lecture
    if _lecture is None or _lecture.done() or _lecture.get_loop() is not asyncio.get_running_loop():
        _lecture = asyncio.create_task(_relire())
    return _lecture


async def _relire() -> None:
    debut = time.monotonic()
    try:
        dossiers = await _monter()
    except Exception as exc:
        logger.warning("presse : lecture manquée (%s)", exc)
        dossiers = None
    if dossiers is None:
        # On garde l'ancien résultat, avec son heure à lui : l'écran la dit.
        _CACHE["jusqu_a"] = time.monotonic() + APRES_PANNE
        return
    _CACHE.update(dossiers=dossiers, lu=debut, jusqu_a=debut + DUREE)


async def _monter() -> list[dict] | None:
    """Lire les journaux et monter les dossiers. None : aucun n'a répondu."""
    articles = await collect_all()
    if not articles:
        return None

    groupes = cluster.grouper(articles)
    out = []
    for groupe in groupes:
        centrales = cluster.entites_du_groupe(groupe, centrales_seulement=True)
        # Les TITRES du groupe, et eux seuls. Le sens se lit dans « Oil price
        # falls » ; le chercher aussi dans les résumés ferait lire « rate cut »
        # dans un live-blog qui parle d'autre chose, exactement comme les
        # entités et les démentis. Un par un : mis bout à bout, le verbe de
        # l'un se lirait avec le sujet de l'autre.
        titres = [a.get("title") or "" for a in groupe]
        t = transmission.analyser(centrales, titres)
        if t["indetermine"]:
            continue
        a = sources.analyser(groupe)
        c = confidence.evaluer(groupe, a)
        titre = cluster.titre_du_groupe(groupe)
        for chaine in t["chaines"]:
            chaine["titre"] = _titre_porteur(groupe, chaine["porteurs"], titre)
        origines = _origines(groupe, {titre, *(ch["titre"] for ch in t["chaines"])})

        # La persistance donne la nouveauté : sans elle, un fait de la semaine
        # dernière pèserait autant qu'un fait de ce matin.
        try:
            suivi = await store.enregistrer({
                "titre": titre,
                "entites": sorted(centrales),
                "niveau": c["niveau"],
                "confiance": c["confiance"],
                "voix": a["voix"],
                "articles": a["articles"],
                "source_primaire": a["source_primaire"],
                # Le sens se lit dans tous les titres du dossier, pas dans le
                # seul qu'on garde : la page de la semaine les relit d'ici.
                "details": {"agences": a["agences"], "titres": titres, "article": origines.get(titre)},
            })
        except Exception:
            suivi = {"nouveau": True, "nouveaute": 1.0, "absorption": 0.0,
                     "age_heures": 0.0, "changements": []}

        out.append({
            "titre": titre,
            "titres": titres,
            "origines": origines,
            "entites": sorted(centrales),
            "fait": c,
            "sources": a,
            "transmission": t,
            "suivi": suivi,
        })

    _VEILLE.update({
        "articles": len(articles),
        # Des rédactions, pas des flux : BBC Business et BBC World n'en font qu'une.
        "redactions": len({sources.editeur_de(a) for a in articles}),
        "groupes": len(groupes),
        "dossiers": len(out),
        "lu_a": datetime.now(timezone.utc).isoformat(),
    })
    return out


def _origines(groupe: list[dict], titres: set[str]) -> dict[str, dict]:
    """Le journal et l'adresse de chaque titre que l'écran va citer.

    Un titre appartient à qui l'a écrit : il se montre avec son journal et le
    chemin vers l'article. Une adresse douteuse disparaît, le nom reste.
    """
    out: dict[str, dict] = {}
    for a in groupe:
        t, flux = a.get("title") or "", a.get("source") or ""
        if t in titres and flux and t not in out:
            out[t] = {"journal": sources.JOURNAL.get(flux, flux), "lien": _lien_sur(a.get("link") or "") or None,
                      "langue": a.get("language") or ""}
    return out


def _titre_porteur(groupe: list[dict], porteurs: list[int], titre: str) -> str:
    """Le titre à citer sous une chaîne : l'un de ceux qui en disent le sens.

    Vu sur un vrai dossier : « How the U.S. Blockade Has Crushed Iran's Oil
    Exports » était cité au-dessus de « un baril moins cher comprime la marge ».
    Le sens venait de l'article voisin, « Oil price falls ». Les deux lignes
    étaient justes, et l'écran se contredisait. Le titre du dossier reste
    préféré quand il dit lui-même ce sens, ou quand personne ne le dit.
    """
    disent = [groupe[i] for i in porteurs]
    if not disent or any(a.get("title") == titre for a in disent):
        return titre
    return cluster.titre_du_groupe(disent)


# Une décision de taux ou un chiffre de croissance vaut pour l'économie qui le
# publie. La BCE fait la marge d'une banque de Paris, pas celle de JPMorgan. Les
# États-Unis et la Chine, eux, déplacent tous les marchés, sauf ce qui se joue
# chez soi : la marge d'une banque, le crédit d'un immeuble.
_MACRO = ("taux_hausse", "inflation_surprise", "croissance", "emploi")
_PARTOUT = {"FED", "USA", "CHINE"}
_CHEZ_SOI = {"BANQUES", "IMMOBILIER"}
_ZONE_EURO = (".PA", ".DE", ".AS", ".MI", ".MC")
_PLACES: dict[str, tuple[str, ...]] = {
    "BCE": _ZONE_EURO, "UE": _ZONE_EURO, "BOE": (".L",), "ROYAUME-UNI": (".L",),
    "BOJ": (), "JAPON": (), "CHINE": (".HK",), "FED": (), "USA": (),
}


def _economies(entites: list[str], titres: list[str], regle: str) -> set[str]:
    """Les économies dont ces titres donnent un chiffre, ou une décision.

    Une décision appartient à sa banque : « Bank of Japan raises rates, US stocks
    slide » se passe à Tokyo. Un chiffre appartient à son pays : « US inflation
    rises as ECB watches » est américain."""
    banques = set(entites) & {"FED", "BCE", "BOE", "BOJ"}
    lieux = set(entites) & {"USA", "UE", "CHINE", "JAPON"} or sens.pays(titres)
    if regle == "taux_hausse" or sens.annonce_des_taux(titres):
        return banques or lieux
    return lieux or banques


def _vit_de(symbole: str, economie: str) -> bool:
    """Un symbole sans suffixe est coté aux États-Unis."""
    if economie in ("FED", "USA"):
        return "." not in symbole
    return symbole.endswith(_PLACES[economie])


def _a_portee(entites: list[str], titres: list[str], cible: str, regle: str, symbole: str) -> bool:
    """Ce que dit cette règle vaut-il pour cet actif ?"""
    if regle not in _MACRO:
        return True
    economies = _economies(entites, titres, regle)
    if not economies:
        return not sens.parle_d_ailleurs(titres)
    if economies & _PARTOUT and cible not in _CHEZ_SOI:
        return True
    return any(_vit_de(symbole, e) for e in economies)


def concerne(entites: list[str], titres: list[str], exposes: dict,
             symbole: str) -> dict | None:
    """Ces titres touchent-ils cet actif, et par quelle exposition ?

    Un même actif peut être atteint par plusieurs cibles — un pétrolier est
    exposé au PÉTROLE et à l'ÉNERGIE. On garde la plus solide : prendre la
    première rencontrée ferait dépendre l'affichage de l'ordre d'un
    dictionnaire.
    """
    candidats = [
        {"cible": cible, **d}
        for cible, d in exposes.items()
        if symbole in exposure.actifs_pour(cible)
        and _a_portee(entites, titres, cible, d["via"][0], symbole)
    ]
    if not candidats:
        return None
    # UN SENS CONNU PASSE DEVANT UNE CHAÎNE PLUS COURTE. Depuis que les règles
    # refusent de deviner la direction, une exposition peut ressortir à
    # zéro — le canal est identifié, l'issue non. Trier sur la seule
    # solidité faisait alors gagner l'exposition muette : une banque
    # s'affichait « sans sens tranché » alors qu'un autre dossier du même
    # groupe disait, lui, que les taux montaient.
    lien = max(candidats, key=lambda c: (c.get("sens", 0) != 0, c.get("poids", 0.0)))
    return _confronter(lien, sens.cours_de_l_actif(symbole, titres))


def _confronter(lien: dict, cours: int | None) -> dict:
    """« Nvidia rallies despite new China tariffs » : le titre donne le cours de
    l'action elle-même. Le mécanisme ne conclut pas contre lui."""
    if cours is None or cours == lien["sens"]:
        return lien
    return {**lien, "sens": 0, "cours": cours,
            "conteste": lien["conteste"] or cours * lien["sens"] == -1}


def _effet(lien: dict, clair: dict) -> str:
    """Ce que l'événement fait à l'actif, ou pourquoi on ne le dit pas."""
    if not lien["conteste"]:
        return clair["effet"]
    if not lien["cours"]:
        return "ce qu'on lit dans la presse tire dans les deux sens"
    va = "une hausse" if lien["cours"] > 0 else "une baisse"
    return (f"la presse annonce {va}, à l'inverse de ce que ce mécanisme "
            "laisse attendre")


def _chaine_du_lien(dossier: dict, lien: dict) -> dict:
    """La chaîne qui relie VRAIMENT le dossier à cet actif.

    Afficher `chaines[0]` — la plus solide du dossier — était faux dès qu'un
    événement déclenchait deux règles : le transport aérien, exposé par la
    règle du détroit, se voyait expliquer par la chaîne du choc pétrolier.
    Le raisonnement affiché doit être celui qui produit le lien, sinon
    l'utilisateur ne peut pas le contredire — et c'est tout l'intérêt de
    montrer un mécanisme plutôt qu'une étiquette.

    `via` range d'abord les règles qui portent le sens retenu : on affiche
    celle-là, pas une chaîne plus solide qui dirait l'inverse ou rien.
    """
    chaines = {c["cle"]: c for c in dossier["transmission"]["chaines"]}
    for cle in lien.get("via") or []:
        if cle in chaines:
            return chaines[cle]
    return dossier["transmission"]["chaines"][0]


def _verdict(sens: int, conteste: bool) -> str:
    """« Contesté » décrit une exposition tirée par deux avis contraires. Un sens
    nul parce que la DIRECTION est inconnue — une décision de taux dont le titre
    ne dit pas si elle monte ou baisse — est autre chose, et se dit autrement."""
    if sens:
        return "lui est plutôt favorable" if sens > 0 else "lui est plutôt défavorable"
    return "a un effet contesté" if conteste else "ne penche d'aucun côté"


async def pour_symbole(
    symbole: str,
    *,
    variation_pct: float | None = None,
    volume_ratio: float | None = None,
    volatilite_jour: float | None = None,
) -> dict:
    """Le contexte de presse d'un actif, prêt à afficher.

    Les données de marché sont fournies par l'appelant, qui les a déjà : les
    redemander ici doublerait les appels au fournisseur de cours pour rien.
    """
    symbole = (symbole or "").upper()
    dossiers = await _dossiers()

    concernes = []
    for d in dossiers:
        lien = concerne(d["entites"], d["titres"], d["transmission"]["exposes"],
                        symbole)
        if not lien:
            continue

        # Ce qui mérite d'être montré : un fait crédible, récent, relié par un
        # mécanisme qui tient. Les trois se multiplient — un seul faible suffit
        # à rendre le dossier anecdotique pour cet actif.
        # Un événement dont on ne sait pas dire le sens pour cet actif reste
        # affichable — il dit qu'un canal est actif — mais il ne doit pas
        # occuper la première ligne devant un événement qui, lui, tranche.
        poids = (d["fait"]["confiance"]
                 * max(0.15, d["suivi"]["nouveaute"])
                 * (lien["poids"] ** 0.5)
                 * (1.0 if lien["sens"] else 0.55))

        chaine = _chaine_du_lien(d, lien)
        # Le dernier pas, celui que la chaîne de transmission ne fait pas :
        # du secteur exposé à CET actif, et ce que ça lui fait.
        clair = exposure.expliquer(lien["cible"], lien["sens"],
                                   chaine["cle"], symbole)
        item = {
            **clair,
            "effet": _effet(lien, clair),
            "titre": chaine.get("titre") or d["titre"],
            "article": d.get("origines", {}).get(chaine.get("titre") or d["titre"]),
            "niveau": d["fait"]["niveau"],
            "confiance": d["fait"]["confiance"],
            "raisons": d["fait"]["raisons"],
            "voix": d["sources"]["voix"],
            "articles": d["sources"]["articles"],
            "nouveaute": d["suivi"]["nouveaute"],
            "absorption": d["suivi"]["absorption"],
            "age_heures": d["suivi"]["age_heures"],
            "changements": d["suivi"]["changements"],
            "cible": lien["cible"],
            "sens": lien["sens"],
            "conteste": lien["conteste"],
            "mecanisme": chaine["etapes"],
            "solidite": lien["poids"],
            "qualite_mecanisme": transmission.qualifier(lien["poids"]),
            "horizon": chaine["horizon"],
            "reserve": chaine["note"],
            "poids": round(poids, 4),
        }

        # La confrontation au prix, quand l'appelant nous l'a donné.
        if variation_pct is not None:
            item["marche"] = reaction.comparer(
                sens_attendu=lien["sens"],
                solidite=lien["poids"],
                variation_pct=variation_pct,
                volume_ratio=volume_ratio,
                volatilite_jour=volatilite_jour,
                nouveaute=d["suivi"]["nouveaute"],
            )
        concernes.append(item)

    concernes.sort(key=lambda x: x["poids"], reverse=True)

    if not concernes:
        return {
            "symbole": symbole,
            "couvert": False,
            "resume": "Rien dans l'actualité suivie ne se rattache à cet actif "
                      "par un mécanisme connu.",
            "evenements": [],
            "surveille": _surveille(symbole),
            "veille": veille(),
        }

    tete = concernes[0]
    verdict = _verdict(tete["sens"], tete["conteste"])
    # Le résumé dit POURQUOI l'actif est concerné — son métier — et laisse à
    # chaque événement le soin de dire ce qu'il lui fait. Faire porter l'effet
    # au résumé le répétait mot pour mot dans la ligne juste en dessous :
    # « plutôt favorable : l'énergie se vend plus cher », deux fois de suite.
    # « Par un enchaînement indirect », en revanche, décrivait la qualité de
    # notre raisonnement et ne disait rien de l'actif.
    n = len(concernes)
    motif = f", parce {_que(tete['pourquoi'])}" if tete["pourquoi"] else ""
    resume = (f"{n} événement{'s' if n > 1 else ''} de l'actualité "
              f"touche{'nt' if n > 1 else ''} cet actif{motif}. "
              f"{'Le plus pesant' if n > 1 else 'Il'} {verdict}.")

    return {
        "symbole": symbole,
        "couvert": True,
        "resume": resume,
        "evenements": concernes[:4],
        "surveille": _surveille(symbole),
        "veille": veille(),
    }


def _que(phrase: str) -> str:
    """« qu'il tire son revenu… » mais « que c'est une banque »."""
    return f"qu'{phrase}" if phrase[:1].lower() in "aeiouyâàéèêëîïôöûù" else f"que {phrase}"


def _surveille(symbole: str) -> list[str]:
    """Ce que le moteur surveille pour cet actif, qu'il ait trouvé ou non.

    Le §23 demande que l'utilisateur sache ce qui est SOUS surveillance, pas
    seulement ce qui est trouvé. Un silence dont on ignore la portée ne
    rassure pas : « rien à signaler » ne vaut que si l'on sait sur quoi.
    """
    cibles = [c for c in exposure.EXPOSITION if symbole in exposure.actifs_pour(c)]
    if not cibles:
        return []
    noms = {
        "BARIL": "les chocs pétroliers", "PETROLE": "les chocs pétroliers", "ENERGIE": "le secteur énergétique",
        "OR": "les mouvements de valeur refuge", "TRANSPORT": "la logistique et le fret",
        "BANQUES": "la politique monétaire et le crédit", "TECH": "les barrières commerciales et les taux",
        "IMMOBILIER": "le coût du crédit",
    }
    return [noms.get(c, c.lower()) for c in cibles]
