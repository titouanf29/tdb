"""
Par quel MÉCANISME un événement atteint un marché.

C'est le §10 du cahier des charges, et c'est ce qui sépare ce moteur d'un
classificateur de sentiment. « Sentiment de l'article : négatif » n'explique
rien et ne se vérifie pas. « Fermeture d'un détroit -> allongement des routes
-> coût du fret -> marges des importateurs » se lit, se discute, et surtout se
CONTREDIT si l'un des maillons ne tient pas.

Cinq décisions assumées :

1. LA CARTE EST ÉCRITE À LA MAIN. Un modèle génératif produirait des chaînes
   plausibles à l'infini, y compris fausses, et personne ne pourrait dire
   laquelle corriger. Ici chaque lien est une ligne qu'on peut lire, dater et
   supprimer.

2. UNE CHAÎNE EST UNE HYPOTHÈSE, PAS UNE PRÉDICTION. Chaque maillon porte sa
   propre solidité : « hausse du pétrole -> coûts des compagnies aériennes »
   est mécanique ; « -> cours de l'action » dépend de la couverture, des
   contrats, du reste du marché. La chaîne s'affaiblit à mesure qu'elle
   s'éloigne du fait, et le calcul le reflète.

3. ON PRÉFÈRE NE RIEN DIRE. Un événement dont aucune règle ne parle ne reçoit
   pas de chaîne inventée : il ressort comme « transmission indéterminée »,
   ce que le §17 demande explicitement.

4. LE SENS SE LIT DANS LE TITRE, IL NE SE SUPPOSE PAS. Chaque règle est écrite
   pour un événement qui s'aggrave ; `sens.lire` dit si le titre annonce cela,
   l'inverse, ou rien. Un cessez-le-feu parcourt la même chaîne à l'envers.

5. UN COURS ÉCRIT DANS LE TITRE PASSE DEVANT LE MÉCANISME. « Gold falls as war
   in Iran escalates » : la chaîne voudrait que l'or monte, et le titre dit
   qu'il baisse. On ne conclut pas contre un fait.
"""

from collections.abc import Iterable
from dataclasses import dataclass

from . import sens as lecture


@dataclass(frozen=True)
class Maillon:
    """Un pas du raisonnement, et sa solidité.

    `force` n'est pas une probabilité : c'est la solidité du LIEN. 0,9 pour
    une relation comptable (le carburant est un coût pour un transporteur),
    0,4 pour une relation d'anticipation (ce coût se voit dans le cours).

    `retombe` dit le même pas quand l'événement va dans l'autre sens, `flou`
    quand le titre ne le dit pas. La force, elle, ne change pas : un lien est
    aussi solide à l'aller qu'au retour. Sans ces deux phrases, le texte de
    base vaut pour les trois cas.
    """
    texte: str
    force: float
    retombe: str = ""
    flou: str = ""

    def dire(self, sens: int) -> str:
        autre = {-1: self.retombe, 0: self.flou}.get(sens, "")
        return autre or self.texte


@dataclass(frozen=True)
class Regle:
    """Une chaîne de transmission déclenchée par une combinaison d'entités."""
    cle: str
    # Toutes ces entités doivent être présentes pour déclencher la règle.
    requiert: tuple[str, ...]
    # Au moins une de celles-ci, quand la liste n'est pas vide.
    parmi: tuple[str, ...] = ()
    chaine: tuple[Maillon, ...] = ()
    # Les PANIERS D'ACTIFS exposés, et dans quel sens pour EUX :
    # +1 le panier en profite, -1 il en souffre.
    expose: tuple[tuple[str, int], ...] = ()
    # Les VARIABLES MACRO déplacées, et dans quel sens pour ELLES.
    #
    # La distinction n'est pas cosmétique. La première version mettait
    # INFLATION parmi les expositions, avec des actifs rattachés et le sens
    # « favorable » — ce qui faisait dire à l'écran que l'inflation en hausse
    # était favorable au S&P 500. Une variable macro n'a pas de panier : elle
    # a des conséquences, qui sont d'autres règles. Les mélanger produit
    # exactement le genre d'erreur que la séparation en couches du cahier des
    # charges doit empêcher.
    macro: tuple[tuple[str, int], ...] = ()
    horizon: str = "court terme"
    note: str = ""
    # La même réserve quand l'événement retombe, et quand on n'en sait rien.
    note_retombe: str = ""
    note_floue: str = ""
    # Une règle qui EXIGE un sens se tait quand le titre n'en donne pas. « Un
    # livre retrace la Seconde Guerre mondiale » contient le mot guerre et
    # n'apprend rien sur l'or. `sauf` nomme les entités qui rendent l'événement
    # utile même sans direction.
    exige_un_sens: bool = False
    sauf: tuple[str, ...] = ()
    # Le maillon où le PRIX DU BARIL entre dans la chaîne. Quand le titre donne
    # ce prix, on part de là : ce qui précède n'est plus une hypothèse utile.
    baril: int | None = None


M = Maillon

REGLES: tuple[Regle, ...] = (
    # ── Énergie et logistique ───────────────────────────────────────────────
    Regle(
        cle="detroit_energie",
        requiert=("MOYEN_ORIENT",),
        parmi=("CONFLIT", "SANCTIONS", "PETROLE"),
        chaine=(
            M("une voie maritime majeure du pétrole est menacée", 0.85,
              "la menace sur une voie maritime majeure du pétrole recule",
              "une région clé pour le pétrole est dans l'actualité"),
            M("les navires allongent leur route ou renoncent", 0.75,
              "les navires reprennent la route la plus courte",
              "la route des navires dépend de la suite"),
            M("le coût du fret et la prime de risque montent", 0.70,
              "le coût du fret et la prime de risque baissent",
              "le coût du fret et la prime de risque en dépendent aussi"),
            M("le baril intègre une prime géopolitique", 0.65,
              "le baril perd sa prime géopolitique",
              "le baril gagne ou perd une prime géopolitique"),
            M("le carburant renchérit pour les transporteurs", 0.80,
              "le carburant coûte moins cher aux transporteurs",
              "le carburant des transporteurs suit le baril"),
            M("l'inflation importée remonte", 0.45,
              "l'inflation importée ralentit",
              "l'inflation importée suit, avec retard"),
        ),
        expose=(("BARIL", +1), ("PETROLE", +1), ("ENERGIE", +1), ("TRANSPORT", -1)),
        macro=(("INFLATION", +1),),
        horizon="court terme",
        note="La prime se dégonfle vite si la voie reste ouverte : ces mouvements "
             "se défont aussi brutalement qu'ils se forment.",
        note_retombe="Une détente peut être démentie dès le lendemain, et la prime "
                     "revient alors aussi vite qu'elle est partie.",
        exige_un_sens=True,
        sauf=("PETROLE",),
        baril=3,
    ),
    Regle(
        cle="choc_petrole",
        requiert=("PETROLE",),
        parmi=("CONFLIT", "SANCTIONS", "RUSSIE", "MOYEN_ORIENT"),
        chaine=(
            M("l'offre de brut est perturbée ou menacée", 0.80,
              "la menace sur l'offre de brut recule",
              "l'actualité touche l'offre de brut"),
            M("le prix du baril monte", 0.70,
              "le prix du baril baisse",
              "le prix du baril peut bouger, dans un sens ou dans l'autre"),
            M("les producteurs voient leurs marges s'élargir", 0.75,
              "les producteurs voient leurs marges se réduire",
              "les marges des producteurs suivent le baril"),
            M("les consommateurs d'énergie voient les leurs se réduire", 0.75,
              "les consommateurs d'énergie voient les leurs s'élargir",
              "celles des gros consommateurs d'énergie vont à l'inverse"),
            M("l'inflation énergétique se transmet aux prix", 0.50,
              "l'énergie moins chère freine un peu la hausse des prix",
              "une partie se retrouve dans les prix de tous les jours"),
        ),
        # Le baril lui-même est dans la chaîne : il est donc exposé. Il
        # manquait, et la page du pétrole répondait « rien ne se rattache à cet
        # actif » sous un titre qui en donnait le prix.
        expose=(("BARIL", +1), ("PETROLE", +1), ("ENERGIE", +1), ("TRANSPORT", -1)),
        macro=(("INFLATION", +1),),
        baril=1,
    ),

    # ── Politique monétaire ─────────────────────────────────────────────────
    Regle(
        cle="taux_hausse",
        requiert=("TAUX",),
        parmi=("FED", "BCE", "BOE", "BOJ", "INFLATION"),
        chaine=(
            M("le coût du financement change pour tout le monde", 0.90,
              flou="le coût du financement dépend de cette décision"),
            M("les obligations se réévaluent en premier", 0.85),
            M("la valeur actuelle des bénéfices futurs est révisée", 0.70),
            M("les valeurs de croissance, dont les bénéfices sont lointains, "
              "réagissent le plus", 0.60),
            M("les banques voient leur marge d'intérêt évoluer", 0.65),
            M("l'immobilier suit le coût du crédit", 0.70),
            M("la devise réagit à l'écart de taux", 0.55),
        ),
        expose=(("BANQUES", +1), ("TECH", -1), ("IMMOBILIER", -1)),
        horizon="moyen terme",
        note="Une décision attendue de longue date est souvent déjà dans les "
             "cours : c'est la surprise qui fait bouger.",
        note_floue="Rien dans la presse ne donne un sens net : on voit par où "
                   "passerait l'effet, pas dans quel sens.",
    ),
    Regle(
        cle="inflation_surprise",
        requiert=("INFLATION",),
        # Voir la note de la règle « emploi » : un thème macro seul ne suffit
        # pas à établir qu'un fait de marché vient d'avoir lieu.
        parmi=("USA", "UE", "CHINE", "JAPON", "FED", "BCE", "BOE", "BOJ",
               "TAUX", "CROISSANCE"),
        chaine=(
            M("l'écart aux anticipations déplace les attentes de taux", 0.80),
            M("la courbe obligataire se déforme", 0.75),
            M("les valorisations d'actions sont révisées", 0.60),
            M("le pouvoir d'achat et les marges des distributeurs sont touchés", 0.55),
        ),
        expose=(("BANQUES", +1), ("TECH", -1), ("IMMOBILIER", -1)),
        horizon="court terme",
    ),

    # ── Commerce et barrières ───────────────────────────────────────────────
    Regle(
        cle="douane",
        requiert=("DOUANE",),
        chaine=(
            M("le coût d'importation augmente pour les acheteurs visés", 0.85,
              "le coût d'importation baisse pour les acheteurs concernés"),
            M("les chaînes d'approvisionnement se réorganisent", 0.60,
              "les chaînes d'approvisionnement retrouvent leurs circuits"),
            M("les marges des importateurs se réduisent", 0.70,
              "les marges des importateurs s'élargissent"),
            M("une partie est répercutée sur les prix de vente", 0.55),
            M("des mesures de rétorsion deviennent possibles", 0.40,
              "le risque de rétorsion recule"),
        ),
        expose=(("TRANSPORT", -1), ("TECH", -1)),
        macro=(("INFLATION", +1),),
        horizon="moyen terme",
        note="L'effet dépend entièrement du périmètre exact des produits visés, "
             "que l'annonce précise rarement le premier jour.",
        exige_un_sens=True,
    ),
    Regle(
        cle="sanctions",
        requiert=("SANCTIONS",),
        # « Kenya toughens anti-doping sanctions », « des sanctions durcies
        # contre les chauffards » : le mot ne suffit pas. On demande un pays ou
        # un marché que des sanctions économiques peuvent viser.
        parmi=("RUSSIE", "CHINE", "MOYEN_ORIENT", "USA", "UE", "UKRAINE",
               "JAPON", "PETROLE", "GAZ", "BANQUES"),
        chaine=(
            M("des flux commerciaux ou financiers sont coupés", 0.85,
              "des flux commerciaux ou financiers peuvent reprendre"),
            M("les acteurs exposés au pays visé perdent des débouchés", 0.70,
              "les acteurs exposés à ce pays retrouvent des débouchés"),
            M("les matières premières concernées se tendent", 0.60,
              "les matières premières concernées se détendent"),
            M("des circuits de contournement se mettent en place", 0.45,
              "les circuits de contournement perdent leur intérêt"),
        ),
        expose=(("ENERGIE", +1), ("BANQUES", -1), ("TRANSPORT", -1)),
        horizon="moyen terme",
        exige_un_sens=True,
    ),

    # ── Conflits ────────────────────────────────────────────────────────────
    Regle(
        cle="conflit_general",
        requiert=("CONFLIT",),
        chaine=(
            M("l'incertitude monte et la prime de risque avec elle", 0.70,
              "l'incertitude recule et la prime de risque avec elle"),
            M("les capitaux se déplacent vers les actifs refuges", 0.60,
              "les capitaux quittent en partie les actifs refuges"),
            M("l'énergie et les matières premières se tendent", 0.55,
              "l'énergie et les matières premières se détendent"),
            M("la volatilité augmente sur les actions", 0.55,
              "la volatilité diminue sur les actions"),
        ),
        expose=(("OR", +1), ("ENERGIE", +1), ("TRANSPORT", -1)),
        horizon="court terme",
        note="La réaction est souvent forte le premier jour puis se corrige : "
             "un conflit ne devient un régime de marché que s'il dure.",
        note_retombe="Une trêve se juge à sa durée : le marché attend souvent de "
                     "voir si elle tient.",
        exige_un_sens=True,
    ),

    # ── Croissance et emploi ────────────────────────────────────────────────
    Regle(
        cle="croissance",
        requiert=("CROISSANCE",),
        parmi=("USA", "UE", "CHINE", "JAPON", "RUSSIE", "FED", "BCE", "BOE",
               "BOJ", "PBOC", "TAUX", "INFLATION", "EMPLOI"),
        chaine=(
            M("les attentes de bénéfices sont revues à la hausse", 0.70,
              "les attentes de bénéfices sont revues à la baisse",
              "les attentes de bénéfices sont révisées"),
            M("les secteurs cycliques réagissent en premier", 0.65),
            M("la banque centrale ajuste sa lecture", 0.50),
        ),
        expose=(("BANQUES", +1), ("TRANSPORT", +1)),
        horizon="moyen terme",
    ),
    Regle(
        cle="emploi",
        requiert=("EMPLOI",),
        # UN THÈME MACRO SEUL NE FAIT PAS UN FAIT DE MARCHÉ. « La conférence
        # sur le travail, l'emploi et les retraites marque le retour du
        # clivage » — de la politique intérieure française — déclenchait cette
        # chaîne et faisait dire à l'écran que les banques en profitaient.
        # Le mot « emploi » dit le sujet ; il ne dit pas qu'une statistique
        # vient de sortir. On demande donc un ancrage : une économie, une
        # banque centrale, ou un autre thème macro qui situe la publication.
        parmi=("USA", "UE", "CHINE", "JAPON", "FED", "BCE", "BOE", "BOJ",
               "TAUX", "INFLATION", "CROISSANCE"),
        chaine=(
            M("le marché du travail informe sur les pressions salariales", 0.75),
            M("les anticipations d'inflation s'ajustent", 0.60),
            M("les attentes de taux suivent", 0.60),
        ),
        expose=(("BANQUES", +1), ("TECH", -1)),
        horizon="court terme",
    ),
)


def _declenchees(entites: set[str]) -> list[Regle]:
    out = []
    for r in REGLES:
        if not all(e in entites for e in r.requiert):
            continue
        if r.parmi and not any(e in entites for e in r.parmi):
            continue
        out.append(r)
    return out


def _solidite(chaine: tuple[Maillon, ...]) -> float:
    """La solidité d'une chaîne complète.

    Les forces se MULTIPLIENT, et c'est le point : une chaîne longue est
    mécaniquement plus fragile qu'une chaîne courte, même quand chaque maillon
    semble solide. Six maillons à 0,7 donnent 0,12 — et c'est exactement ce
    qu'il faut afficher plutôt que de laisser croire qu'un raisonnement en six
    étapes vaut un fait observé.
    """
    p = 1.0
    for m in chaine:
        p *= m.force
    return p


def _se_tait(r: Regle, lu: lecture.Lecture, entites: set[str]) -> bool:
    """Cette règle n'a rien à dire d'un titre qui ne donne pas de sens. Deux
    titres qui se contredisent, eux, se disent : l'effet est contesté."""
    return (r.exige_un_sens and not lu.sens and not lu.conflit
            and not any(e in entites for e in r.sauf))


def _etapes(r: Regle, lu: lecture.Lecture) -> list[str]:
    """Le raisonnement, écrit dans le sens que le titre annonce.

    Quand le titre donne le prix du baril sans donner sa cause (« Oil falls
    despite strikes on Iran »), la chaîne part de ce prix. Dérouler les étapes
    d'avant ferait raconter une détente que personne n'a annoncée.
    """
    if r.baril is not None and lu.prix and lu.prix != lu.evenement:
        verbe = "monte" if lu.prix > 0 else "baisse"
        return [f"le titre dit que le baril {verbe}",
                *(m.dire(lu.prix) for m in r.chaine[r.baril + 1:])]
    return [m.dire(lu.sens) for m in r.chaine]


def _note(r: Regle, sens: int) -> str:
    return {-1: r.note_retombe, 0: r.note_floue}.get(sens, "") or r.note


def _ajouter(tableau: dict[str, dict], cle: str, signe: int,
             lu: lecture.Lecture, solidite: float, via: str) -> None:
    cur = tableau.setdefault(cle, {"lus": {}, "solidites": {}, "conflit": False})
    cur["lus"][via] = signe * lu.sens
    cur["solidites"][via] = solidite
    cur["conflit"] = cur["conflit"] or lu.conflit


def _resumer(cur: dict, cours: int | None = None) -> dict:
    """Ce que plusieurs règles disent ensemble d'une même cible.

    Une cible tirée dans les deux sens n'est pas « neutre » : elle est
    CONTESTÉE, et le dire vaut mieux que d'additionner à zéro. Mais il faut
    deux avis contraires : deux règles qui ne savent pas ne se contredisent
    pas, elles ne savent pas.

    `cours` est celui de la cible quand un titre le donne. Il départage les
    règles, et les fait taire quand aucune ne conclut comme lui.
    """
    lus = cur["lus"]
    dits = {*lus.values(), cours or 0}
    total = sum(lus.values())
    sens = (total > 0) - (total < 0)
    if cours is not None:
        sens = cours if cours in lus.values() else 0
    # Les règles qui portent ce sens d'abord : ce sont elles qu'on affichera.
    via = sorted(lus, key=lambda c: (lus[c] == sens, cur["solidites"][c]),
                 reverse=True)
    appuis = [cur["solidites"][c] for c in via if lus[c] == sens]
    return {
        "sens": sens,
        "poids": round(max(appuis or cur["solidites"].values()), 3),
        "via": via,
        "conteste": sens == 0 and (cur["conflit"] or {1, -1} <= dits),
        "cours": cours,
    }


def analyser(entites: set[str], titres: str | Iterable[str] = ()) -> dict:
    """Les chaînes de transmission qu'un événement déclenche.

    `titres` sont ceux du dossier, et eux seuls : le sens de l'événement s'y
    lit (voir `sens.py`). Un titre qui n'en donne pas laisse l'exposition à 0,
    et les règles qui exigent un sens se taisent.

    Rend `indetermine` quand aucune règle ne s'applique, ce qui est une
    réponse, pas un échec.
    """
    titres = [titres] if isinstance(titres, str) else list(titres)
    lues = [(r, lecture.lire(r.cle, titres)) for r in _declenchees(entites)]
    lues = [(r, lu) for r, lu in lues if not _se_tait(r, lu, entites)]
    if not lues:
        return {
            "indetermine": True,
            "chaines": [],
            "exposes": {},
            "raison": "Aucun mécanisme connu ne relie cet événement aux marchés "
                      "que nous suivons.",
        }

    chaines = []
    exposes: dict[str, dict] = {}
    macro: dict[str, dict] = {}
    for r, lu in lues:
        sol = _solidite(r.chaine)
        chaines.append({
            "cle": r.cle,
            "etapes": _etapes(r, lu),
            "solidite": round(sol, 3),
            "horizon": r.horizon,
            "note": _note(r, lu.sens),
            "direction_lue": lu.sens,
            "porteurs": list(lu.porteurs),
        })
        for cible, signe in r.expose:
            _ajouter(exposes, cible, signe, lu, sol, r.cle)
        for variable, signe in r.macro:
            _ajouter(macro, variable, signe, lu, sol, r.cle)

    chaines.sort(key=lambda c: c["solidite"], reverse=True)
    return {"indetermine": False, "chaines": chaines,
            "exposes": {c: _resumer(d, lecture.cours_du_panier(c, titres))
                        for c, d in exposes.items()},
            "macro": {v: _resumer(d) for v, d in macro.items()}, "raison": ""}


# ── Dire la solidité en mots ────────────────────────────────────────────────
#
# Le produit des forces est honnête et illisible : une chaîne parfaitement
# raisonnable en cinq étapes donne 0,08, ce qu'un lecteur interprète comme
# « quasi nul » alors que cela veut dire « hypothèse plausible mais indirecte ».
# Le chiffre reste disponible ; l'écran affiche le mot.

def qualifier(solidite: float) -> str:
    if solidite >= 0.40:
        return "mécanisme direct"
    if solidite >= 0.20:
        return "mécanisme plausible"
    if solidite >= 0.08:
        return "enchaînement indirect"
    return "lien très indirect"
