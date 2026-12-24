"""
Les durées d'une phrase : combien de temps on GARDE, combien de temps on A.

« J'ai 4 h devant moi, trouve-moi un trade en long ou short »
« J'aimerais une opportunité sur 4 semaines »

La première dit combien de temps on peut surveiller un trade ; la seconde,
combien de temps on veut le porter. Confondre les deux donnerait du scalping à
quelqu'un qui cherche une position de quatre semaines. Ce qui entoure la durée
les distingue :

    « j'ai 4 h devant moi », « je dispose de 2 heures »     -> temps DISPONIBLE
    « sur 4 semaines », « d'ici 3 mois », « garder 10 jours » -> temps de PORTAGE

Le portage l'emporte quand les deux sont dits : « j'ai 20 minutes pour trouver
une position à six mois » parle d'une position à six mois.

Toute durée n'est pas l'une des deux. « J'ai 62 ans », « je débute depuis
2 mois », « j'ai perdu 500 € en 3 jours », « à 15 h 30 » ne règlent rien.
Aucune liste n'en viendra à bout. Une durée que rien n'éclaire ne compte donc
que si la phrase demande quelque chose : un marché, un sens, un trade.

La phrase reçue est déjà normalisée : minuscules, sans accents.
"""
import re
from typing import NamedTuple


class Duree(NamedTuple):
    minutes: float
    dite: str         # comme on la redit à la personne
    portage: bool     # le temps que l'on garde ; sinon, le temps que l'on a
    dit: bool         # la phrase dit laquelle des deux ; sinon, c'est déduit


# ── Ramener les tournures à « 15 jours » ─────────────────────────────────────

_PETITS = {"un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7,
           "huit": 8, "neuf": 9, "dix": 10, "onze": 11, "douze": 12, "treize": 13, "quatorze": 14,
           "quinze": 15, "seize": 16, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19}
_DIZAINES = {"vingt": 20, "trente": 30, "quarante": 40, "cinquante": 50, "soixante": 60, "quatre-vingt": 80,
             "septante": 70, "huitante": 80, "octante": 80, "nonante": 90}   # en Belgique, en Suisse
_PETIT = "|".join(sorted(_PETITS, key=len, reverse=True)).replace("-", "[ -]")
_EN_LETTRES = re.compile(
    r"\b(?:(quatre[ -]vingt|vingt|trente|quarante|cinquante|soixante|septante|huitante|octante|nonante)s?"
    rf"(?:[ -](?:et[ -])?({_PETIT}))?|({_PETIT}))\b")
_ENVIRON = {"huitaine": 8, "dizaine": 10, "douzaine": 12, "quinzaine": 15, "vingtaine": 20,
            "trentaine": 30, "quarantaine": 40, "cinquantaine": 50, "soixantaine": 60}

_TOURNURES: tuple[tuple[re.Pattern, str], ...] = tuple((re.compile(motif), dit) for motif, dit in (
    (r"\b(?:une )?(?:petite |bonne )?(?:demi[- ]|1/2 ?)heure\b", "30 min"),
    (r"\b(?:(?:trois|3) quarts|3/4) d'heure\b", "45 min"),
    (r"\b(?:un )?(?:petit |bon )?(?:quart|1/4) d'heure\b", "15 min"),
    (r"\b(?:une )?demi[- ]journee\b", "4 h"),
    (r"\bquinzaine\b(?! d)", "15 jours"),
))
_A_PEU_PRES = re.compile(r"\b(?:une )?(" + "|".join(_ENVIRON) + r") d(?:e |')")
# « 2h30 », comme on le tape au téléphone.
_HEURES_ET_MINUTES = re.compile(r"\b(\d{1,2}) ?h ?([0-5]\d)\b")
# « De 14 h à 16 h » : l'heure qu'il est, et donc deux heures devant soi. En
# dessous de 7, « de 2 h à 3 h » donne plutôt une durée approximative.
_HEURE = r" ?h(?:eures?)? ?([0-5]\d)?"
_PLAGE = re.compile(rf"\b(?:de|entre) ([7-9]|1\d|2[0-3]){_HEURE} (?:a|et) (\d{{1,2}}){_HEURE}\b")
_OU = re.compile(r"\b\d+ ?(?:ou|a|-) ?(?=\d+ ?[a-z])")


def _nombre(m: re.Match) -> str:
    dizaine, reste, seul = (g.replace(" ", "-") if g else "" for g in m.groups())
    return str(_DIZAINES.get(dizaine, 0) + _PETITS.get(reste or seul, 0))


def _plage(m: re.Match) -> str:
    h1, m1, h2, m2 = (int(g or 0) for g in m.groups())
    minutes = (h2 - h1) * 60 + m2 - m1
    return f"{minutes} min devant moi" if minutes > 0 else m.group(0)


def _en_chiffres(t: str) -> str:
    """« Une quinzaine de jours », « soixante-deux ans », « 2h30 » -> des chiffres."""
    for motif, dit in _TOURNURES:
        t = motif.sub(dit, t)
    t = _A_PEU_PRES.sub(lambda m: f"{_ENVIRON[m.group(1)]} ", t)
    t = _PLAGE.sub(_plage, _EN_LETTRES.sub(_nombre, t))
    t = _HEURES_ET_MINUTES.sub(lambda m: f"{int(m.group(1)) * 60 + int(m.group(2))} min", t)
    return _OU.sub("", t)


# ── Lire ─────────────────────────────────────────────────────────────────────

# Les unités, en minutes.
UNITES: dict[str, float] = {
    "secondes": 1 / 60, "sec": 1 / 60,
    "minute": 1, "minutes": 1, "min": 1, "mn": 1,
    "heure": 60, "heures": 60, "h": 60,
    "jour": 1440, "jours": 1440, "j": 1440, "journee": 1440, "journees": 1440,
    "semaine": 10080, "semaines": 10080, "sem": 10080,
    "mois": 43200, "trimestre": 129600, "trimestres": 129600, "semestre": 259200, "semestres": 259200,
    "an": 525600, "ans": 525600, "annee": 525600, "annees": 525600,
}
_VAGUES = {"quelques": 3, "plusieurs": 3}
_DUREE = re.compile(
    r"\b(\d+(?:[.,]\d+)?|quelques|plusieurs) ?(?:prochaine?s? )?("
    + "|".join(sorted(UNITES, key=len, reverse=True)) + r")\b(?!')( et demie?\b)?")

# Des durées que personne n'écrit avec un chiffre. « Aujourd'hui » seul n'en est
# pas une : « quelle action acheter aujourd'hui » dit quand on achète, pas
# combien de temps on garde. « Le meilleur moment de la journée » non plus.
_IMPLICITES: tuple[tuple[re.Pattern, float], ...] = tuple((re.compile(rf"\b(?:{motif})\b"), n) for motif, n in (
    (r"(?:cette|(?:sur|dans|pour|de|toute) la) semaine(?! (?:derniere|passee))", 10080),
    (r"ce mois", 43200),
    (r"cette annee", 525600),
    (r"(?<!moment de )(?<!heure de )la journee|pour aujourd'?hui", 1440),
))

# ── Ce que la durée mesure ───────────────────────────────────────────────────

_PRESQUE = r"(?:(?:environ|deja|plus de|presque|a peine|bientot|quelques) )?$"
# Elle parle de la PERSONNE : une ancienneté, un âge, ce qui lui est arrivé.
_ANCIENNETE = re.compile(
    r"\b(?:depuis|il y a|(?:ca|cela) (?:va )?fai(?:t|sait|re)|agee? de|(?:fille|fils|enfants?|ado) de"
    r"|mes|tes|ses|comme si j'avais|(?:dormi|attendu|perdu|passe|mis)"
    r"|(?:perdu|gagne|perdre|cramer)\b[^,.;:!?]{0,30} en) " + _PRESQUE)
_AGE = re.compile(r"(?:\bai|(?:^|[,.;!?(]) ?a|\b(?:debute[rz]?|commence[rz]?)(?: la bourse)? a) " + _PRESQUE)
_EXPERIENCE = re.compile(r" ?(?:d'experience|de (?:pratique|bourse|trading|travail|metier|carriere|boite)|derriere moi)")
# « Toutes les 5 minutes » : une habitude. « La moyenne mobile à 200 jours » : un
# réglage d'indicateur.
_FREQUENCE = re.compile(r"\b(?:tou(?:te)?s les|chaque)(?: [a-z]+)? $")
_INDICATEUR = re.compile(
    r"\b(?:moyennes?|mm|ema|sma|rsi|macd|atr|bollinger|volatilite|plus (?:haut|bas)s?)\b[^,.;:!?]{0,20} $")
# « 30 min après l'ouverture » : un moment. Pas « je revends 3 jours après ».
_REPERE = re.compile(r" ?(?:apres|avant) (?:(?:la|le|les|une?|chaque|mon|ma|mes) |[ld]')")
# « 3 mois que je trade ». Mais pas « 3 semaines que je peux surveiller le soir ».
_QUE_JE = re.compile(r" ?que j")
_EN_TETE = re.compile(r"(?:^|[,.;:!?(] ?|\bvoila )" + _PRESQUE)
_DEVANT_SOI = re.compile(r" ?(?:devant|pour|d'horizon)\b")
# « Un placement sur l'or, à 5 ans » : une durée, pas un âge.
_PLACEMENT = re.compile(r"\b(?:placements?|positions?|investissements?|epargne)\b")
# « Il arrive dans 2 jours », « validé sous 48 h », « j'achète dans 3 mois, quand
# j'ai ma prime » : un rendez-vous. Sauf si c'est celui où l'on reprend sa mise.
_DANS = re.compile(r"\b(?:dans|sous) $")
_ECHEANCE = re.compile(r"\b(?:revend\w*|vend\w*|sorti\w*|besoin|retraite|projet|maison|appartement|recuper\w*|objectif"
                       r"|transm\w*|jusque la)\b")
# Elle est refusée : « pas envie d'attendre 6 mois ».
_REFUSEE = re.compile(r"(?<!pourquoi )\b(?:(?:pas|sans)(?: [^,.;:!?]{0,20}\battendre)?|pas question [^,.;:!?]{0,40}) $")
# « À 15 h 30 », « il est 3 h du mat » : l'heure qu'il est.
_HORLOGE = re.compile(r"\b(?:a|vers|avant|apres|des|il est) $")
_DU_MATIN = re.compile(r" ?(?:du mat(?:in)?|du soir)\b")
_HEURES = ("h", "heure", "heures", "min")

_LIBRE_AVANT = re.compile(
    r"\b(?:ai|g|avons|dispose|reste|libre|devant(?: moi| nous)?|avant|seulement|que|vacances|conges?|(?<!sans )arret|repos)"
    r"(?: (?:de|que|encore|juste|seulement|environ|a peine|pendant|pour|plus que))* $")
_LIBRE_APRES = re.compile(
    r" ?(?:devant (?:moi|nous)|(?:de )?libres?|de (?:pause|conges?|vacances|temps|pont)|a tuer|par (?:jour|soir|semaine))\b")
# Le temps qu'on garde, dit en toutes lettres : « pendant 3 mois », « garder la
# position 3 semaines », « une heure maxi ».
_GARDE_AVANT = re.compile(
    r"\b(?:(?:sur|pendant|pdt|pour|durant|d'ici)(?: (?:environ|au (?:moins|plus)|(?:moins|plus) de|les|la|le|une?|ces?))*"
    r"|(?:dur|gard|conserv|laiss|oubli|ferm|clotur|coup|revend)[a-z]*\b[^,.;:!?]{0,25}"
    r"|(?:ten(?:ir|ue?s?)|sor(?:s|t|tie?s?|tir)|horizon|objectif|positions?|trades?|placements?)\b[^,.;:!?]{0,25}) $")
_GARDE_APRES = re.compile(r" ?(?:max|maxi|maximum|en position|par (?:trade|position)|d'horizon|(?:et )?pas plus)\b")


def _un_age(avant: str, combien: str, apres: str) -> bool:
    """« J'ai 62 ans », « à 45 ans je débute ». Pas « à 5 ans, un placement »."""
    return bool(_AGE.search(avant)) and not (
        (combien.isdigit() and int(combien) < 14) or _DEVANT_SOI.match(apres) or _PLACEMENT.search(avant))


def _libre(avant: str, apres: str) -> bool:
    """Le temps qu'on a, plutôt que celui qu'on garde. Sans indice, c'est le
    second : une durée seule, dans une recherche, parle surtout de la position."""
    return bool(_LIBRE_APRES.match(apres) or _LIBRE_AVANT.search(avant))


def _garde(avant: str, apres: str = "") -> bool:
    """La phrase dit-elle que c'est le temps qu'on garde ?"""
    return bool(_GARDE_APRES.match(apres) or _GARDE_AVANT.search(avant))


def _autre_chose(avant: str, combien: str, unite: str, apres: str) -> bool:
    """Cette durée parle-t-elle d'autre chose que de la position ou du temps libre ?"""
    if _EXPERIENCE.match(apres) or any(m.search(avant) for m in (_ANCIENNETE, _REFUSEE, _FREQUENCE, _INDICATEUR)):
        return True
    if _REPERE.match(apres) and not _libre(avant, apres):
        return True
    if _QUE_JE.match(apres) and _EN_TETE.search(avant):
        return True
    if _DANS.search(avant) and not _ECHEANCE.search(avant + apres):
        return True
    if unite in _HEURES:
        return bool(_HORLOGE.search(avant) or _DU_MATIN.match(apres))
    return unite.startswith("an") and _un_age(avant, combien, apres)


def _mesure(m: re.Match) -> tuple[float, str]:
    """(minutes, la durée redite) d'une durée trouvée, dans l'unité de la personne."""
    combien, unite, et_demie = m.groups()
    if combien in _VAGUES:
        return _VAGUES[combien] * UNITES[unite], f"{combien} {unite.replace('annee', 'année').replace('journee', 'journée')}"
    n = float(combien.replace(",", ".")) + (0.5 if et_demie else 0)
    minutes = n * UNITES[unite]
    nom = _NOMS.get(UNITES[unite])
    return minutes, "~" + (_accorde(int(n), nom) if nom and n == int(n) else dire(minutes))


def lire(t: str) -> list[Duree]:
    """Toutes les durées qui règlent quelque chose, dans la phrase."""
    t = _en_chiffres(t)
    trouvees = [Duree(n, "~" + dire(n), True, _garde(t[: m.start()] + " "))
                for motif, n in _IMPLICITES if (m := motif.search(t))]
    for m in _DUREE.finditer(t):
        avant, apres = t[: m.start()], t[m.end():]
        if not _autre_chose(avant, m.group(1), m.group(2), apres):
            libre = _libre(avant, apres)
            # « Dans 10 ans » n'arrive ici que si c'est l'échéance de la position.
            dit = libre or _garde(avant, apres) or bool(_DANS.search(avant))
            trouvees.append(Duree(*_mesure(m), not libre, dit))
    return trouvees


# ── De la durée à l'horizon ──────────────────────────────────────────────────

STYLE_LABEL = {"scalp": "scalping", "day": "day trading", "swing": "swing", "long": "long terme"}
# « 1w », l'écriture du moteur et du scanner. « 1wk » est celle de Yahoo : la
# rendre ici faisait refuser le scan de toute position sur 3 mois.
UNITE_DE_TEMPS = {"scalp": "5m", "day": "1h", "swing": "1d", "long": "1w"}

_NOMS = {525600: "an", 259200: "semestre", 129600: "trimestre", 43200: "mois", 10080: "semaine", 1440: "jour"}
_UNITES_DITES = ((525600, "an"), (43200, "mois"), (10080, "semaine"), (1440, "jour"))


def _accorde(n: int, nom: str) -> str:
    """« 1 semaines » trahit un texte fabriqué."""
    return f"{n} {nom}{'s' if n > 1 and nom != 'mois' else ''}"


def dire(minutes: float) -> str:
    """Dans la plus grande unité qui tombe juste. Arrondie, « j'ai 10 jours »
    s'entendait répondre « 1 semaine », et « 90 minutes », « 2 h »."""
    if minutes < 1:
        return f"{round(minutes * 60)} s"
    if minutes < 1440:
        heures, reste = divmod(round(minutes), 60)
        if not heures:
            return f"{reste} min"
        return f"{heures} h {reste:02d}" if reste else f"{heures} h"
    taille, nom = next(((t, n) for t, n in _UNITES_DITES if minutes % t == 0),
                       (43200, "mois") if minutes >= 90 * 1440 else (1440, "jour"))
    return _accorde(round(minutes / taille), nom)


def _style(minutes: float, bornes: tuple[float, float, float]) -> str:
    return next((s for s, borne in zip(("scalp", "day", "swing"), bornes) if minutes <= borne), "long")


def horizon(t: str, demande: bool = True) -> tuple[str, str] | None:
    """(le style, ce qui a été compris) d'après les durées de la phrase.

    `demande` : la phrase cherche-t-elle quelque chose à trader ? Sinon, seules
    comptent les durées dont elle dit ce qu'elles mesurent.

    Les deux échelles diffèrent : quelqu'un qui a quatre heures devant lui ne
    cherche pas une position de quatre heures, il cherche un trade qu'il pourra
    suivre et clore dans cette fenêtre. Une demi-heure disponible mène au
    scalping, une journée au day trading ; au-delà, on ne surveille plus, on
    porte.
    """
    durees = [d for d in lire(t) if d.dit or demande]
    portages = [d for d in durees if d.portage]
    if portages:
        d = max(portages)
        style = _style(d.minutes, (60, 1440, 45 * 1440))
        return style, f"Position tenue {d.dite} → {STYLE_LABEL[style]}"
    if durees:
        d = min(durees)
        style = _style(d.minutes, (45, 12 * 60, 5 * 1440))
        return style, f"{d.dite.lstrip('~')} devant vous → {STYLE_LABEL[style]}"
    return None
