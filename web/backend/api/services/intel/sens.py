"""
Ce qu'un titre AFFIRME : est-ce que ça monte, ou est-ce que ça retombe ?

Né d'un défaut vu à l'écran. Sous « Oil price falls after Trump says no
immediate plans for strikes on Iran », le panneau d'une pétrolière répondait
« plutôt favorable : un baril plus cher gonfle son chiffre d'affaires ». La
règle voyait le pétrole et le Moyen-Orient, en déduisait une menace, et
personne ne lisait le verbe.

Quatre décisions :

1. LE PRIX OBSERVÉ PASSE DEVANT L'ÉVÉNEMENT. Quand le titre dit où va le
   baril, c'est un fait. Ce qu'une frappe ou une trêve devrait lui faire n'est
   qu'une hypothèse.

2. ON N'AFFIRME QUE CE QUI EST SIMPLE. Une question, une supposition, un
   souhait, une négation, deux temps dans la même phrase : on ne tranche pas.
   Une première version devinait davantage, et des titres pièges l'ont prise en
   défaut une fois sur quatre. Un silence ne trompe personne.

3. SE TAIRE N'EST PAS IGNORER. « Le pétrole ne flambe pas malgré la guerre »
   dément : c'est _ILLISIBLE, et cela fait taire aussi l'événement et les titres
   voisins. « Le pétrole reste élevé » en parle sans dire où il va : c'est
   _VAGUE, qui fait taire l'événement mais cède devant un voisin plus clair. Un
   titre qui parle d'autre chose vaut 0, et ne gêne personne.

4. PROPOSITION PAR PROPOSITION. « Stocks fall as oil rises » parle de deux
   choses. On coupe le titre à ses articulations, et un verbe ne compte que
   pour le sujet de sa proposition.

Ici, la façon de lire. Les mots cherchés sont dans `lexique.py`, écrits à la
main comme le reste du moteur : quand une lecture est fausse, on voit quelle
ligne l'a produite.
"""

import re
import unicodedata
from collections.abc import Callable, Iterable
from dataclasses import dataclass, replace
from datetime import date

from . import lexique as mots

# ── Préparer un titre ───────────────────────────────────────────────────────


def _propre(titre: str) -> str:
    """Minuscules, sans accents. Apostrophes et traits d'union deviennent des
    espaces : « cessez-le-feu » s'écrit partout « cessez le feu »."""
    # « us » en minuscules est un pronom, « US » un pays.
    t = re.sub(r"\b[Uu]s\b", " ", titre or "")
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    # « U.S. » est un mot, pas deux fins de phrase ; « 3.8 » est un nombre.
    t = re.sub(r"\b(?:[a-z]\.){2,}", lambda m: m.group(0).replace(".", ""), t)
    t = re.sub(r"(?<=\d)[.,](?=\d)", "", t)
    # « imposes 25% tariffs » : le signe ne doit pas séparer le verbe de son
    # objet, le lexique compte des mots.
    t = t.replace("%", " pct ")
    t = re.sub(r"(?<=\w)[-‐‑](?=\w)|['’‘`\"«»“”$€£¥&+*#@]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


# Les articulations d'un titre. De part et d'autre, on parle d'autre chose, ou
# d'une cause : le verbe de l'une ne dit rien du sujet de l'autre.
_ARTICULATION = re.compile(
    r"[;|()\[\]!…•·]+|,(?=\s)|\.(?=\s|$)|:(?=\s)|\s[-–—]+\s|[–—]"
    r"|\b(?:as|after|while|despite|amid|before|but|because|although|until"
    r"|following|even though|alors que|tandis que|malgre|en depit de|apres"
    r"|avant|mais|car|sur fond de|en raison de|a cause de)\b"
)

# « Pétrole : forte baisse après la trêve ». La presse française met volontiers
# le sujet devant deux points. On ne recolle que si la suite commence par le
# mouvement lui-même : « Inflation : Wall Street chute » parle de Wall Street.
_CHAPEAU = re.compile(
    r"^((?:\w+ ){0,3}\w+) ?: (?=(?:(?:une|un|la|le|nette?|forte?|nouvelle|nouveau"
    r"|legere?|petite?|vive|vif) )*(?:baisse|hausse|recul|rebond|chute|envolee"
    r"|flambee|repli|ralentissement|acceleration)\b)"
)


@dataclass(frozen=True)
class Proposition:
    """Un sujet et son verbe. `suppose` : la phrase entière est une supposition,
    « new US sanctions, if signed » ne dit pas que des sanctions sont prises.
    `suite` : elle continue une phrase, et peut en reprendre le sujet."""
    texte: str
    suppose: bool = False
    suite: bool = False


@dataclass(frozen=True)
class Titre:
    """Un titre prêt à lire. `recit` : il raconte une histoire ancienne, ou deux
    temps à la suite ; son verbe ne dit pas où l'on en est aujourd'hui."""
    texte: str
    propositions: tuple[Proposition, ...]
    recit: bool


def _preparer(titre: str) -> Titre:
    t = _CHAPEAU.sub(r"\1 ", _propre(titre))
    props: list[Proposition] = []
    for phrase in re.split(r"(?<=[.!?])\s+|\s*:\s+", t):
        # Une question n'affirme rien : « Is the oil rally over? » ne dit pas
        # que le pétrole baisse.
        if "?" in phrase[-3:]:
            continue
        suppose = bool(mots.SUPPOSE.search(phrase))
        morceaux = [m.strip() for m in _ARTICULATION.split(phrase) if m and m.strip()]
        props += [Proposition(m, suppose, i > 0) for i, m in enumerate(morceaux)]
    return Titre(t, tuple(props), _raconte(titre or "", t))


_ANNEE = re.compile(r"(?<![\d$€£.,])(?:19|20)\d\d(?![\d%])(?!,\d)")


def _raconte(titre: str, propre: str) -> bool:
    """« Fed's 1994 rate hike shocked bond markets », « lève puis rétablit »."""
    if mots.DEUX_TEMPS.search(propre) or mots.AUTREFOIS.search(propre):
        return True
    return any(int(m.group()) < date.today().year - 1
               and not mots.COMPARE_A.search(titre[:m.start()])
               and not mots.UN_NIVEAU.match(titre[m.end():])
               for m in _ANNEE.finditer(titre))


# ── Accorder plusieurs lectures ─────────────────────────────────────────────

# Une lecture vaut +1, -1 ou 0, « rien dit ». Et trois façons de ne pas savoir :
# le titre dit une chose et son contraire, il la nie, ou il en parle sans dire
# où elle va.
_LES_DEUX = 2
_ILLISIBLE = 3
_VAGUE = 4


def _accord(*sens: int) -> int:
    """Le sens commun de plusieurs lectures. Ce qui n'est pas lisible l'emporte
    sur ce qui l'est, et une contradiction sur tout le reste."""
    dits = set(sens) - {0}
    if {1, -1} <= dits:
        return _LES_DEUX
    for doute in (_LES_DEUX, _ILLISIBLE, _VAGUE):
        if doute in dits:
            return doute
    return dits.pop() if dits else 0


def _entre_titres(lus: list[int]) -> int:
    """L'accord de plusieurs articles. « Oil prices are climbing again » est
    clair, et le voisin qui parle du baril sans dire où il va ne le dément pas."""
    return _accord(*(s for s in lus if s != _VAGUE)) or _accord(*lus)


def _net(sens: int) -> int:
    """Ce qu'on retient d'une lecture : seul un sens net tranche."""
    return sens if sens in (1, -1) else 0


# ── Un cours qui monte ou qui descend ───────────────────────────────────────


def _signe(m: re.Match) -> int:
    return 1 if m.group("haut") else -1


def _cours(props: Iterable[Proposition], sujet: re.Pattern,
           suite: re.Pattern = mots.SUITE, un_nom: bool = False) -> int:
    """Où va `sujet` : +1 il monte, -1 il descend, 0 on n'en parle pas.

    `un_nom` : le sujet est une entreprise ou un secteur, qui peut augmenter
    bien d'autres choses que son cours."""
    lus = []
    for p in props:
        texte = _sans_tournures(p.texte)
        lus += [_autour(texte, m, suite, p.suppose) for m in sujet.finditer(texte)
                if not (un_nom and _un_complement(texte, m, suite))]
    return _accord(*lus)


def _un_complement(p: str, sujet: re.Match, suite: re.Pattern) -> bool:
    """« Apple increases iPhone prices » : ce n'est pas son cours qui monte."""
    m = suite.match(p, sujet.end())
    return bool(m) and not (mots.UNE_ACTION.search(sujet.group())
                            or mots.SUIT_UN_COURS.match(p[m.end():]))


def _sans_tournures(p: str) -> str:
    for motif, par in mots.TOURNURES:
        p = motif.sub(par, p)
    return p


def _autour(p: str, sujet: re.Match, suite: re.Pattern, suppose: bool) -> int:
    """Le mouvement écrit juste après le sujet, ou juste avant."""
    avant = p[:sujet.start()]
    m = suite.match(p, sujet.end())
    if not m:
        m = mots.AVANT.search(avant)
        # « Lower inflation, US rate cuts may trigger… » : sans verbe à lui, le
        # sujet est pris dans la supposition de toute la phrase.
        if m and suppose:
            return _VAGUE
    if not m:
        return _sans_verbe(p, sujet)
    fin = max(m.end(), sujet.end())
    if _est_un_fait(avant, p[:fin], p[fin:]):
        return _signe(m)
    return _ILLISIBLE if mots.NIE.search(p[:fin]) else _VAGUE


def _sans_verbe(p: str, sujet: re.Match) -> int:
    """« Oil steady », « no relief for oil » : on parle du cours sans dire où il
    va. En fin de proposition, seul devant deux points, ou visé par une mesure
    (« sanctions on Russian oil »), il n'est que l'objet d'un autre verbe."""
    if mots.VISE_LE_PETROLE.search(p[:sujet.start()]):
        return 0
    seul = sujet.end() == len(p) and not (
        mots.NIE.search(p) or mots.SUPPOSE.search(p) or mots.DOUTE.search(p))
    return 0 if seul else _VAGUE


def _est_un_fait(avant: str, dit: str, apres: str) -> bool:
    """« Oil price rise feared », « oil could rise », « hopes of cheaper oil »
    ne disent pas où va le baril. « Iran fears send oil higher », si."""
    if (mots.SUPPOSE.search(dit) or mots.NIE.search(dit)
            or mots.CONDITION.search(apres) or mots.DOUTE.match(apres.lstrip())):
        return False
    doutes = list(mots.DOUTE.finditer(avant))
    return not doutes or bool(mots.CRAINTE_QUI_AGIT.match(avant, doutes[-1].start()))


# ── Un événement annoncé ────────────────────────────────────────────────────


@dataclass(frozen=True)
class Annonce:
    """Ce qui annonce un événement : des `verbes` conjugués, et des `tours` où
    le fait est déjà acquis (« ceasefire takes effect »)."""
    verbes: re.Pattern
    tours: re.Pattern

    def effacer(self, p: Proposition) -> Proposition:
        return replace(p, texte=self.tours.sub(" ", self.verbes.sub(" ", p.texte)))


def _affirme(p: Proposition, m: re.Match, verbe: bool) -> int:
    """1 si la proposition affirme ce qu'elle annonce, _ILLISIBLE si elle le
    nie, 0 si elle le souhaite, le craint ou le suppose."""
    avant, apres = p.texte[:m.start()], p.texte[m.end():]
    if mots.NIE.search(avant + m.group()):
        return _ILLISIBLE
    if (p.suppose or mots.DOUTE.search(avant + m.group())
            or mots.DOUTE.match(apres.lstrip()) or mots.DOUTE_APRES.search(apres)):
        return 0
    if verbe and (_reste_a_faire(avant) or not _a_un_sujet(p, m)):
        return 0
    return 1


def _a_un_sujet(p: Proposition, m: re.Match) -> bool:
    """« Step one: end the war », « asks for lower rates » : personne n'a rien
    fait. Après une virgule, le sujet peut être celui d'avant."""
    avant = p.texte[:m.start()]
    if not avant.strip():
        # Le sujet est parfois dans le motif lui-même : « Israel strikes Iran ».
        return p.suite or not mots.FORME_NUE.match(m.group())
    return not mots.PAS_UN_SUJET.search(avant)


def _reste_a_faire(avant: str) -> bool:
    """« Talks TO end the war », « considers LIFTING sanctions » : rien n'est
    fait. « US TO impose tariffs », « IS LIFTING tariffs » : si."""
    if avant.endswith("apeine "):
        return not mots.EN_COURS.search(avant)
    a_faire = mots.A_L_INFINITIF.search(avant)
    return bool(a_faire) and not mots.QUI_DECIDE.search(a_faire["qui"] or "")


def _annonce(p: Proposition, dit: Annonce) -> int:
    return _accord(*(_affirme(p, m, True) for m in dit.verbes.finditer(p.texte)),
                   *(_affirme(p, m, False) for m in dit.tours.finditer(p.texte)))


def _evenement(props: Iterable[Proposition], monte: Annonce, retombe: Annonce) -> int:
    """+1 si le titre annonce l'événement, -1 s'il annonce son contraire."""
    lus = []
    for p in props:
        p = replace(p, texte=mots.au_present(p.texte))
        moins = _annonce(p, retombe)
        # Ce qu'il a lu ne compte plus : « calls off strikes on Iran » contient
        # des frappes, et n'en annonce aucune.
        lus += [-1 if moins == 1 else moins, _annonce(retombe.effacer(p), monte)]
    return _accord(*lus)


def _remplacer(props: Iterable[Proposition], motif: re.Pattern, par: str) -> list[Proposition]:
    return [replace(p, texte=motif.sub(par, p.texte)) for p in props]


def _parle(props: Iterable[Proposition], motif: re.Pattern) -> bool:
    return any(motif.search(p.texte) for p in props)


# ── Lire un thème ───────────────────────────────────────────────────────────

_CONFLIT_MONTE = Annonce(mots.CONFLIT_MONTE_VERBES, mots.CONFLIT_MONTE)
_CONFLIT_RETOMBE = Annonce(mots.CONFLIT_RETOMBE_VERBES, mots.CONFLIT_RETOMBE)
_SANCTIONS_TOMBENT = Annonce(mots.SANCTIONS_TOMBENT_VERBES, mots.SANCTIONS_TOMBENT)
_SANCTIONS_LEVEES = Annonce(mots.SANCTIONS_LEVEES_VERBES, mots.SANCTIONS_LEVEES)
_DOUANE_MONTE = Annonce(mots.DOUANE_MONTE_VERBES, mots.DOUANE_MONTE)
_DOUANE_BAISSE = Annonce(mots.DOUANE_BAISSE_VERBES, mots.DOUANE_BAISSE)
_TAUX_MONTENT = Annonce(mots.TAUX_MONTENT_VERBES, mots.TAUX_MONTENT)
_TAUX_BAISSENT = Annonce(mots.TAUX_BAISSENT_VERBES, mots.TAUX_BAISSENT)
_OFFRE_BAISSE = Annonce(mots.OFFRE_BAISSE_VERBES, mots.OFFRE_BAISSE)
_OFFRE_MONTE = Annonce(mots.OFFRE_MONTE_VERBES, mots.OFFRE_MONTE)
_CIBLE_DEPASSEE = Annonce(mots.JAMAIS, mots.AU_DESSUS_DE_LA_CIBLE)
_CIBLE_ATTEINTE = Annonce(mots.JAMAIS, mots.SOUS_LA_CIBLE)
_REPRISE = Annonce(mots.REPRISE, mots.JAMAIS)
_RECESSION = Annonce(mots.RECESSION, mots.JAMAIS)
_CREATIONS = Annonce(mots.CREATIONS_VERBES, mots.CREATIONS)
_LICENCIEMENTS = Annonce(mots.LICENCIEMENTS_VERBES, mots.LICENCIEMENTS)


def _tension(t: Titre) -> int:
    if mots.PAS_UN_CONFLIT.search(t.texte) or not mots.CONFLIT_SUIVI.search(t.texte):
        return 0
    props = _remplacer(t.propositions, mots.TREVE_ROMPUE, "treverompue")
    if _parle(props, mots.CONFLIT_DENOUE) or _parle(props, mots.CONFLIT_NIE):
        return _ILLISIBLE
    lu = _evenement(props, _CONFLIT_MONTE, _CONFLIT_RETOMBE)
    # Une trêve dont on parle sans dire qu'elle est conclue : « Russian strikes
    # kill 14 as Christmas ceasefire approaches » ne penche d'aucun côté.
    if lu != -1 and _parle(props, mots.TREVE):
        return _ILLISIBLE
    return _ILLISIBLE if lu == 1 and _parle(props, mots.PARLE_DE_PAIX) else lu


def _sanctions(t: Titre) -> int:
    if mots.PAS_UN_PAYS_VISE.search(t.texte):
        return 0
    props = _remplacer(t.propositions, mots.FAVEUR_FINIE, "faveurfinie")
    if _parle(props, mots.SANCTIONS_EN_PANNE):
        return _ILLISIBLE
    return _evenement(props, _SANCTIONS_TOMBENT, _SANCTIONS_LEVEES)


def _douane(t: Titre) -> int:
    if mots.PAS_UNE_DOUANE.search(t.texte) or not mots.DOUANE_SUIVIE.search(t.texte):
        return 0
    props = _remplacer(t.propositions, mots.FAVEUR_FINIE, "faveurfinie")
    return _evenement(props, _DOUANE_MONTE, _DOUANE_BAISSE)


def _taux(t: Titre) -> int:
    """Une décision, d'une seule des quatre grandes banques centrales, nommée
    dans la même proposition. « BoJ raises rates as Fed cuts » en a deux."""
    nommees = [b for b in mots.BANQUES_CENTRALES.values() if b.search(t.texte)]
    if len(nommees) != 1:
        return 0
    props = _remplacer(t.propositions, mots.AUTRE_TAUX, "autre")
    if any(_parle(props, m) for m in (mots.TAUX_EN_SUSPENS, mots.TAUX_INCHANGES,
                                      mots.MOINS_QUE_PREVU)):
        return _ILLISIBLE
    return _evenement([p for p in props if nommees[0].search(p.texte)],
                      _TAUX_MONTENT, _TAUX_BAISSENT)


def _d_une_grande_economie(t: Titre) -> bool:
    """« Angola cuts main interest rate as inflation slows » n'explique pas le
    cours d'Apple."""
    return bool(mots.GRANDE_ECONOMIE.search(t.texte)
                and not mots.AILLEURS.search(t.texte))


def _inflation(t: Titre) -> int:
    # La banque centrale a parlé : sa décision passe devant le chiffre qui
    # l'a motivée. « Fed cuts rates despite sticky inflation » est une baisse.
    # Et si elle n'a rien changé, on ne tranche pas à sa place.
    decision = _taux(t)
    if decision:
        return decision
    if not _d_une_grande_economie(t):
        return 0
    cours = _cours(t.propositions, mots.INFLATION, mots.SUITE_MACRO)
    cible = _evenement(t.propositions, _CIBLE_DEPASSEE, _CIBLE_ATTEINTE)
    # « Inflation reaches 3.8%, above Fed target » : le chiffre seul ne dit rien,
    # sa place par rapport à l'objectif, si.
    lu = cible if cours in (_ILLISIBLE, _VAGUE) and cible in (1, -1) else _accord(cours, cible)
    # « Inflation rises less than expected », « inflation eases but rate hike
    # still likely » : le marché regarde la surprise et la suite, pas ce verbe.
    contraire = {1: mots.PARLE_DE_BAISSE, -1: mots.PARLE_DE_HAUSSE}.get(lu)
    if contraire and (contraire.search(t.texte) or mots.MOINS_QUE_PREVU.search(t.texte)):
        return _ILLISIBLE
    return lu


def _baril(t: Titre) -> int:
    props = _remplacer(t.propositions, mots.OFFRE, "offrepetrole")
    return _cours(_remplacer(props, mots.PAS_LE_PRIX, "autre"), mots.BARIL)


def _choc(t: Titre) -> int:
    offre = _evenement(_remplacer(t.propositions, mots.OFFRE, "offrepetrole"),
                       _OFFRE_BAISSE, _OFFRE_MONTE)
    return _accord(_tension(t), _sanctions(t), offre)


def _croissance(t: Titre) -> int:
    if not _d_une_grande_economie(t):
        return 0
    props = _remplacer(t.propositions, mots.CONTRACTION, "falls")
    props = _remplacer(props, mots.PREVISION_DE_CROISSANCE, "previsionpib")
    return _accord(_cours(props, mots.ACTIVITE, mots.SUITE_MACRO),
                   _evenement(props, _REPRISE, _RECESSION))


def _emploi(t: Titre) -> int:
    if not _d_une_grande_economie(t):
        return 0
    chomage = _cours(t.propositions, mots.CHOMAGE, mots.SUITE_MACRO)
    lu = _accord(-chomage if chomage in (1, -1) else chomage,
                 _cours(t.propositions, mots.EMBAUCHES, mots.SUITE_MACRO),
                 _evenement(t.propositions, _CREATIONS, _LICENCIEMENTS))
    # « Job losses hit 15,400 as unemployment dips » dit deux choses.
    return _ILLISIBLE if lu == 1 and mots.PARLE_DE_LICENCIEMENTS.search(t.texte) else lu


# ── La lecture, règle par règle ─────────────────────────────────────────────


@dataclass(frozen=True)
class Lecture:
    """Ce que les titres d'un dossier disent, pour une règle donnée.

    `evenement` est lu dans les mots de l'événement (une frappe, une trêve,
    des sanctions levées), `prix` dans le mouvement annoncé du baril. +1 va
    dans le sens où la règle est écrite, -1 dans l'autre, 0 : rien de net.
    `conflit` : les titres se contredisent. `porteurs` donne le rang des titres
    qui disent le sens retenu : c'est l'un d'eux qu'il faut montrer, sinon
    l'écran cite une phrase et en conclut le contraire.
    """
    evenement: int = 0
    prix: int = 0
    conflit: bool = False
    porteurs: tuple[int, ...] = ()

    @property
    def sens(self) -> int:
        return 0 if self.conflit else self.prix or self.evenement


_THEMES: dict[str, Callable[[Titre], int]] = {
    "detroit_energie": _choc,
    "choc_petrole": _choc,
    "taux_hausse": _taux,
    "inflation_surprise": _inflation,
    "douane": _douane,
    "sanctions": _sanctions,
    "conflit_general": _tension,
    "croissance": _croissance,
    "emploi": _emploi,
}
# Les règles qui passent par le prix du baril : quand le titre le donne, il
# décide.
_PAR_LE_BARIL = ("detroit_energie", "choc_petrole")


def _lu(theme: Callable[[Titre], int], t: Titre) -> int:
    sens = theme(t)
    return _VAGUE if sens and t.recit else sens


def lire(cle: str, titres: Iterable[str]) -> Lecture:
    """Le sens d'une règle, d'après les titres d'un dossier.

    Chaque titre est lu à part, puis on demande l'accord : deux rédactions qui
    annoncent l'inverse l'une de l'autre ne donnent pas une moyenne, elles
    donnent un effet contesté.
    """
    prets = [_preparer(t) for t in titres]
    theme = _THEMES.get(cle)
    evts = [_lu(theme, t) if theme else 0 for t in prets]
    prix = [_lu(_baril, t) if cle in _PAR_LE_BARIL else 0 for t in prets]
    cours, fait = _entre_titres(prix), _entre_titres(evts)
    # On parle du baril sans pouvoir dire où il va : ce qu'une frappe devrait
    # lui faire ne le remplace pas. « Oil holds steady despite Israeli strikes »
    # ne dit pas que le pétrole monte.
    lu = Lecture(evenement=0 if cours in (_LES_DEUX, _ILLISIBLE, _VAGUE) else _net(fait),
                 prix=_net(cours), conflit=_LES_DEUX in (cours, cours or fait))
    return replace(lu, porteurs=tuple(
        i for i, (e, p) in enumerate(zip(evts, prix))
        if lu.sens and (_net(p) or _net(e)) == lu.sens))


# ── Le cours de l'actif lui-même ────────────────────────────────────────────


# Le baril, et les paniers dont il fait le revenu : quand le titre donne son
# cours, il donne aussi le leur. L'inverse est faux : « Energy stocks fall as oil
# prices rise » ne fait pas baisser le baril, qui n'a pas de nom de panier.
_SUIT_LE_BARIL = ("BARIL", "PETROLE", "ENERGIE")


def cours_du_panier(cible: str, titres: Iterable[str]) -> int | None:
    """Où va le panier, quand un titre le dit : +1, -1, 0 s'il ne bouge pas ou
    si l'on se contredit, None quand aucun titre n'en parle.

    « Gold falls as war in Iran escalates » : le mécanisme voudrait que l'or
    monte. Il ne monte pas, et c'est écrit.
    """
    sujet = mots.COURS_DU_PANIER.get(cible, mots.JAMAIS)
    or_ = cible == "OR"
    prets = [_preparer(t) for t in titres]
    lus = [_lu(lambda t: _cours(t.propositions, sujet, un_nom=not or_), t) for t in prets]
    dit = _dit_ou_rien(_entre_titres(lus), un_prix=or_)
    if dit is None and cible in _SUIT_LE_BARIL:
        dit = _dit_ou_rien(_entre_titres([_lu(_baril, t) for t in prets]), un_prix=True)
    return dit


def cours_de_l_actif(symbole: str, titres: Iterable[str]) -> int | None:
    """La même question pour une entreprise, cherchée par son nom."""
    nom = mots.NOMS.get(symbole)
    if not nom:
        return None
    sujet = re.compile(rf"\b(?:{nom})(?: s)?(?: (?:shares?|stocks?|actions?))?\b")
    un_nom = not symbole.endswith("=F")
    lus = [_lu(lambda t: _cours(t.propositions, sujet, un_nom=un_nom), t)
           for t in map(_preparer, titres)]
    return _dit_ou_rien(_entre_titres(lus), un_prix=False)


# ── De quelle économie parle-t-on ───────────────────────────────────────────


def annonce_des_taux(titres: Iterable[str]) -> bool:
    """Un de ces titres donne-t-il la décision d'une banque centrale ?"""
    return any(_net(_taux(_preparer(t))) for t in titres)


def pays(titres: Iterable[str]) -> set[str]:
    """Les économies nommées par leur pays : « UK inflation falls to 3.2% »."""
    textes = [_propre(t) for t in titres]
    return {p for p, motif in mots.PAYS.items() if any(motif.search(t) for t in textes)}


def parle_d_ailleurs(titres: Iterable[str]) -> bool:
    """« Angola cuts main interest rate as inflation slows » : une économie que
    nos actifs ne regardent pas, et aucune de celles qu'ils regardent."""
    textes = [_propre(t) for t in titres]
    suivies = (mots.GRANDE_ECONOMIE, *mots.BANQUES_CENTRALES.values())
    return (any(mots.AILLEURS.search(t) for t in textes)
            and not any(m.search(t) for m in suivies for t in textes))


def _dit_ou_rien(lu: int, un_prix: bool) -> int | None:
    # « Banks brace for impact » ne parle pas du cours des banques ; « gold
    # steady » parle bien de celui de l'or.
    if lu == 0 or (lu in (_ILLISIBLE, _VAGUE) and not un_prix):
        return None
    return _net(lu)
