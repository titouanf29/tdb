"""
Une phrase en français, transformée en réglages de scan.

« J'ai 4 h devant moi, trouve-moi un trade en long ou short »
« Du short sur la crypto cette semaine »

On y lit les marchés voulus, l'horizon (voir _durees.py), le sens et
l'exigence.

CE MODULE NE DEVINE RIEN QU'IL N'AIT LU. Tout ce qu'il a compris est rendu
phrase par phrase, pour être affiché et corrigé. Un réglage appliqué sans que
l'utilisateur sache d'où il sort est pire qu'un réglage qu'il aurait posé
lui-même : il ne peut ni le vérifier ni le reprendre.
"""

import re
import unicodedata

from ._durees import STYLE_LABEL, UNITE_DE_TEMPS, horizon as horizon_dit

# ── Vocabulaire ──────────────────────────────────────────────────────────────

# Une étoile accepte la suite du mot : « actions européennes », « S&P500 ».
ZONE_MOTS: dict[str, tuple[str, ...]] = {
    "EUROPE": ("europe", "europeen*", "francaise*", "marche francais", "marches francais", "allemagne",
               "allemande*", "britannique*", "cac", "cac40", "dax*", "ftse*",
               "paris", "francfort", "londres", "milan", "madrid", "zurich",
               "amsterdam", "bruxelles", "lisbonne", "euro stoxx", "eurostoxx",
               # Au pluriel : « des banques italiennes », et non « je suis italien ».
               "italiennes", "espagnoles", "neerlandaises", "hollandaises", "belges",
               "actions suisses", "valeurs suisses", "bel20", "bel 20", "ibex*"),
    "USA": ("us", "usa", "etats-unis", "etats unis", "americain*", "ricaines", "ricains",
            "wall street", "wall-street", "nasdaq*", "sp500", "sp 500", "spx", "s&p*", "dow jones", "new york",
            "nyse"),
    "ASIE": ("asie", "asiatique*", "japon", "japonais*", "nikkei", "tokyo",
             "hong kong", "chine", "chinois*", "coree", "coreen*", "inde", "indien*"),
    "CRYPTO": ("crypto*", "cripto*", "bitcoin*", "btc*", "ether*", "etereum", "eth", "ethusd*",
               "altcoin*", "solana", "cardano", "xrp", "dogecoin*", "litecoin*", "monero"),
    "MATIERES": ("matiere premiere", "matieres premieres", "or", "gold", "xau*", "petrole", "petrol",
                 "lingot", "lingots", "cuivre", "ble", "gaz", "commodite", "commodites"),   # l'argent : metal_argent()
    "INDICES": ("indice", "indices", "msci*"),
}

# Les quatre horizons du site, appelés par leur nom.
STYLES: dict[str, tuple[str, ...]] = {
    "scalp": ("scalp*",), "day": ("day trading", "daytrading", "intraday"),
    "swing": ("swing",), "long": ("long terme", "long termes"),
}

# Ce que la personne veut FAIRE, puis ce que fait le COURS. Le second ne compte
# que si le premier n'est pas dit : « ça baisse, j'achète quoi » demande un
# achat, et se lisait comme une vente à découvert.
ACHETER = ("long", "longs", "achat", "achats", "acheter", "achete", "achetes", "achetez")
VENDRE = ("short", "shorts", "shorter", "shorte", "shortez", "vente", "ventes", "vendre", "decouvert",
          "parier contre", "parie contre", "miser contre", "jouer contre")
# « Je vends mon bitcoin ? » n'est pas une vente à découvert. Ces mots-là ne
# comptent qu'à côté d'un achat : « j'achète ou je vends ? », les deux sens.
VEND = ("vends", "vend", "vendez")
MONTE = ("hausse", "haussier", "haussiere", "monte", "montee", "remontee", "rebond", "bull", "bullish")
DESCEND = ("baisse", "baissier", "baissiere", "descend", "bear", "bearish")

# Les accents sont retirés avant comparaison : « sûr » devient « sur », la
# préposition la plus courante de ces phrases. On ne le lit donc que dans « les
# plus sûrs ». Et « meilleur » juge des signaux : pas un moment, ni un livre.
_STRICT = re.compile(
    r"\bmeilleure?s?\b(?! (?:moments?|moyens?|facons?|manieres?|heures?|jours?|livres?|sites?|applis?|courtiers?"
    r"|brokers?|strategies?|methodes?|indicateurs?|formations?|cours))"
    r"|\b(?:selecti(?:f|ve)|stricte?|solide)s?\b"
    r"|(?<!en )(?:\bplus|\+) (?:surs|sures?|fiables?|sur(?= de | possible|[,.;!?]|$))|\bmieux notee?s?\b"
    # « Que des trucs sûrs », « que du solide », « peu mais bon ».
    r"|\bque (?:du|de la|des)(?: [a-z]+)? (?:surs|sures?|sur(?=[,.;!?]|$)|fiables?|bons?|bonnes?)\b"
    r"|\bpeu,? mais (?:bons?|bonnes?|bien)\b|\bcreme de la creme\b")
# Large, ce sont BEAUCOUP DE PISTES. Les mots seuls trompaient : « je veux pas
# tout perdre », « merci beaucoup » abaissaient l'exigence.
_PISTES = r"(?:pistes?|idees?|opportunites?|choix|propositions?|configurations?|actifs?|signaux|spots?|trucs?)"
_LARGE = re.compile(
    r"\blarge(?:ment)?\b|\blongue liste\b"
    # Les trades, on en parle surtout au passé : « je perds tous les trades ».
    r"|\b(?:veux|voudrais|cherche|trouve|propose|donne|montre|envoie)(?:-moi| moi)? (?:un )?(?:maximum|max|beaucoup|plein) de trades\b"
    rf"|\b(?:maximum|max|beaucoup|plein|plus|tas) (?:de |d'){_PISTES}\b"
    rf"|\btou(?:te)?s les {_PISTES}\b"
    r"|\ben (?:veux |voudrais )?(?:beaucoup|plein)\b"
)
_PLUS_JAMAIS = re.compile(r"\bn(?:e |')[a-z]+ plus (?=de |d')")


# Au téléphone, l'apostrophe se perd : « jachete de lor », « a lachat ».
_ELISION = re.compile(
    r"\b(?:([ld])(?=(?:or|argent|achats?|actions?|europe|asie|euros?|ether[a-z]*|indices?|idees?|annees?|heures?"
    r"|attendre|acheter)\b)|(d)(?=une?\b)|(j)(?=(?:achete[a-z]*|aime[a-z]*|ai|en|y|habite|hesite)\b)"
    r"|(m)(?=en\b)|(c)(?=est\b))")
# « Jveux shorter », « jcherche pas a acheter ».
_JE = re.compile(r"\bj(?=(?:veux|voudrais|cherche|prends|suis|dors|comprends|connais|sais|peux|vais|fais|pense|crois|mets"
                 r"|mise|parie|shorte|trade|investis|garde|regarde|surveille|touche|debute|commence|prefere|vends)\b)")
# « Or je débute » : le mot de liaison, pas le métal. En tête de phrase ou après
# une ponctuation, et devant un sujet. « Or, argent et cuivre » n'est pas touché,
# ni « or ce matin », « or, comment ça évolue ? », où l'on parle de son cours.
_SON_COURS = (r"(?!(?:(?:il|ca|on|comment ca)(?: va)? (?:evolue|monte|baisse|descend|grimpe|chute|vaut|cote|achete|vend)"
              r"|ce (?:matin|soir|midi|mois|jour))\b(?!,? (?:je|j'|mon|ma|mes)))")
_OR_LIAISON = re.compile(
    r"(?:^or,? " + _SON_COURS + r"|(?P<avant>[,.;:!?(] ?)or,? )"
    r"(?=(?:je|il|elle|on|nous|vous|ils|elles|tu|moi|ce|ca|mon|ma|mes|comment|si)(?![a-z0-9'])|[jc]'[a-z])")
# Ce qui porte le nom d'un marché sans en parler : « une occasion en or », « les
# paris sportifs », « se faire du blé ».
_EXPRESSIONS = re.compile(
    r"\b(?:faire|gagner|perdre|mettre|mon) (?:du |de |mon )?ble\b|"
    r"\b(?:occasion|affaire|opportunite|idee|coup|filon|coeur)s? en or\b|\b(?:regle|medaille|age|disque)s? d'or\b"
    r"|\b(?:les|des|mes|ces|vos|aux|leurs|autres) paris\b|\bparis (?:sportifs?|en ligne)\b"
    r"|\bpouvoir d'achat(?: (?:baisse|diminue|monte|augmente))?\b|\b(?:de )?long en large\b"
    r"|\b(?:me|nous) scalper\b|\bon (?:n'|n )?a pas de petrole\b"
    r"|\ben short(?= et (?:en )?(?:tongs?|claquettes?|sandales?|baskets?|maillot|tee|t-shirt))"
    r"|\bdonne[rz]?(?:-| )moi un (?:petit )?indice\b(?! (?:a|qui|pour|sur|boursier|europeen|americain|mondial)\b)")


def _sans_accents(t: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", t)
                   if unicodedata.category(c) != "Mn")


def _normalise(t: str) -> str:
    # L'apostrophe typographique et la droite doivent se valoir : « d'ici » et
    # « d’ici » sont le même mot pour qui écrit, et deux mots pour qui compare.
    t = re.sub(r"\s+", " ", _sans_accents((t or "").lower()).replace("’", "'")).strip()
    t = re.sub(r"\bu\.s\.(?:a\.)?", "us", t.replace("-terme", " terme"))
    t = _ELISION.sub(lambda m: "".join(filter(None, m.groups())) + "'", _JE.sub("je ", t))
    t = _OR_LIAISON.sub(lambda m: m["avant"] or "", _EXPRESSIONS.sub(" ", t))
    return re.sub(r"\s+", " ", t).strip()


# ── Mots ─────────────────────────────────────────────────────────────────────

def _debuts(t: str, mots):
    """Où ces mots commencent dans la phrase, déjà normalisée.

    Le mot ENTIER : « or » n'est pas dans « trésor », ni « us » dans « vous ».
    Une étoile accepte la suite : « analys* » lit analyse comme analyser.
    """
    for mot in mots:
        racine = mot.rstrip("*")
        avant = r"(?<![a-z0-9])" if racine[0].isalnum() else ""
        apres = "" if mot.endswith("*") or not racine[-1].isalnum() else r"(?![a-z0-9])"
        for m in re.finditer(avant + re.escape(racine) + apres, t):
            yield m.start()


def contient(t: str, mots) -> bool:
    """L'un de ces mots est-il dans la phrase ?"""
    return next(_debuts(t, mots), None) is not None


# Un marché ou un sens peut être nommé pour être ÉCARTÉ : « mais pas dans la
# crypto », « tout sauf l'or », « ni forex ni crypto », « surtout pas de vente ».
# Le lire comme un souhait donnait le contraire de la demande.
#
# Mais « pas » n'écarte pas toujours. « Je sais pas trader la crypto », « j'ai
# pas d'or, j'aimerais en acheter », « pourquoi ne pas investir dans l'or »
# parlent d'un marché voulu. Il n'écarte qu'en tête de proposition (« mais pas
# la crypto ») ou après une envie (« je ne veux pas », « pas envie »).
_ENVIE = r"(?:veux|veut|voulons|voudrais|souhaite|aime|aimerais|cherche|touche|fais|trade|prends|achete)"
_BEAUCOUP = r"(?: (?:surtout|vraiment|trop|du tout|tellement))?"
_REFUS = (
    # « Rien sauf l'or » veut l'or.
    r"(?:(?<!rien )\b(?:sauf|sans|hors|hormis|excepte|a part|en dehors|au lieu|a la place|(?:plutot|autre chose) que|ni|aucune?"
    r"|evite[rz]?(?:-moi)?|arrete[rz]?|marre|ras le bol|fini|plus entendre parler)"
    r"|(?:^|[,.;:!?(]|\b(?:mais|et|ou|non|surtout|vraiment|plutot|alors|donc|je prefere|pas d(?:e |')[a-z]+)) ?"
    r"(?:ne )?(?:pas|jamais)"
    rf"|\b{_ENVIE}{_BEAUCOUP} (?:pas|jamais|rien)|\bn(?:e |'){_ENVIE}{_BEAUCOUP} plus"
    rf"|\bpas{_BEAUCOUP} (?:envie|fan|interessee?s?|attiree?s?|tentee?s?)){_BEAUCOUP}"
    r"(?: (?:de |d')?(?:trader|acheter|investir|aller|toucher|faire|prendre|mettre|miser)(?: mon argent)?)?")
_DEVANT = (r"(?:(?:de|du|des|dans|sur|en|avec|a|au|aux|par|pour) |d')?(?:la |le |les |l')?"
           r"(?:(?:actions?|valeurs?|titres?|marches?|bourses?) )?")
_FAMILLE = "(?:" + "|".join(sorted(
    {re.escape(m).replace(r"\*", "[a-z0-9]*") for mots in ZONE_MOTS.values() for m in mots}
    | {"forex", "devises?", "actions?", "argent"},
    key=len, reverse=True)) + ")"
# « Un truc qui monte, pas un truc qui descend ».
_QUI = r"(?:(?:un |une |des |de |d')?(?:trucs?|valeurs?|actions?|titres?|ce|ceux|celles) qui )?"
_ECARTE = re.compile(rf"{_REFUS} {_QUI}{_DEVANT}(?P<liste>(?:{_FAMILLE}(?P<lien>,| et| ou| ni) {_DEVANT})*)$")
# Après une virgule, le refus continue (« tout sauf la crypto, le forex et
# l'or », « pas de crypto, de forex ») ou le souhait commence (« pas de crypto,
# de l'or », « pas de forex, crypto seulement »).
_SOUHAIT = re.compile(r", (?:du |des |de la |de l')")
_REFUS_REPRIS = re.compile(r", d(?:e |')$")
_SUITE_DE_LISTE = re.compile(rf"{_FAMILLE}(?:, {_DEVANT}{_FAMILLE})* (?:et|ou|ni) {_DEVANT}{_FAMILLE}\b")
# « La crypto, non merci », « l'Asie non, je dors », « le forex ne m'intéresse pas ».
_ECARTE_APRES = re.compile(
    r"[^,.;:!?]{2,25}?,? (?:non merci|non(?=$|[,.;!]| (?:plus|je|j'|pas)\b)|bof|tres peu pour moi"
    r"|(?:c'est |ce n'est )?pas (?:pour moi|mon truc|question)"
    r"|(?:ca )?(?:ne )?(?:m'interesse|me tente|me plait)(?:nt)? (?:pas|plus)(?! mal)|(?:j'|je n')(?:aime|en veux) pas)\b")
# « Je ne trade pas la crypto mais j'aimerais apprendre » : finalement, si.
_FINALEMENT = re.compile(
    r"[^.;:!?]{2,40}?\b(?:j'aimerais|je voudrais|je veux|envie)(?: bien)? (?:d'|de |en |m'y |me )?"
    r"(?:apprendre|essayer|tester|commencer|acheter|faire|mettre|lancer|comprendre|decouvrir)\b(?! (?:de |du |des |d'|l'|la |le |les ))")
# « Le bitcoin, on m'en parle, mais je préfère l'or », « je préfère l'or au bitcoin ».
_MARCHE = "(?:" + "|".join(sorted(
    {re.escape(m).replace(r"\*", "[a-z0-9]*") for mots in ZONE_MOTS.values() for m in mots} | {"forex", "devises?"},
    key=len, reverse=True)) + ")"
_PREFERE_AUTRE = re.compile(
    rf"[^.;!?]{{2,80}}?\bje prefere(?:rais)? (?:[a-z]+ ){{0,3}}?{_DEVANT}{_MARCHE}\b(?! (?:a|au|aux) )")
_PREFERE_A = re.compile(rf"\bje prefere(?:rais)? {_DEVANT}{_MARCHE} (?:a|au|aux) (?:la |l')?$")
# « J'habite Paris », « je pars au Japon », « un vol Paris New York » : un lieu.
_LIEU = re.compile(
    r"\b(?:habite|(?:habite|vis|pars|voyage|travaille|bosse) (?:a|en|au|aux|pres de)"
    r"|(?:vol|train|avion|trajet|voyage|sejour|hotel)(?: (?:a|en|pour|de|vers|entre|et|paris|londres|milan|madrid|tokyo))*)"
    r" (?:la |le |les |l')?$")
# « Les chiffres de l'emploi US », « l'inflation américaine » : une nouvelle.
_NOUVELLE = re.compile(r"\bl?(?:emploi|inflation|elections?|croissance|chomage|chiffres?|annonces?|statistiques?)"
                       r"(?: (?:de|du|des|aux|en))? (?:la |le |les |l')?$")
_TOUT_SAUF = re.compile(r"\b(?:tout|tous|toutes|partout|n'importe (?:quoi|lequel)) (?:[a-z' ]{0,30} )?(?:sauf|hors|hormis|excepte)\b")


def _refuse(t: str, debut: int) -> bool:
    """« Pas de crypto », « la crypto, non merci »."""
    if _ECARTE_APRES.match(t, debut):
        return True
    m = _ECARTE.search(t, 0, debut)
    if not m or _SOUHAIT.search(m["liste"]) or _FINALEMENT.match(t, debut):
        return False
    return bool(m["lien"] != "," or _REFUS_REPRIS.search(m["liste"]) or _SUITE_DE_LISTE.match(t, debut))


def voulu(t: str, debut: int) -> bool:
    """Ce qui commence là est-il souhaité, ou nommé pour être écarté ?"""
    return not (_refuse(t, debut) or _PREFERE_A.search(t, 0, debut) or _PREFERE_AUTRE.match(t, debut)
                or _LIEU.search(t, 0, debut) or _NOUVELLE.search(t, 0, debut))


def nomme(t: str, mots) -> bool:
    """L'un de ces marchés est-il nommé, et voulu ?"""
    return any(voulu(t, debut) for debut in _debuts(t, mots))


# « Argent », c'est d'abord la monnaie : « sans risquer mon argent », « gagner
# de l'argent ». Lu comme le métal, le mot envoyait vers l'or et le pétrole
# quelqu'un qui demandait à s'entraîner. Le métal demande donc une tournure
# qui ne laisse pas de doute : son cours, son once, ou un autre métal à côté.
_AUTRE_METAL = r"(?:or|platine|palladium|cuivre)"
_LIEN = r"(?:,| et| ou|/) ?(?:sur |de )?(?:l')?"
_METAL_ARGENT = re.compile(
    r"\b(?:argent[ -]metal|metal argent|silver|xag|onces? d'argent)\b"
    r"|\b(?:cours|prix|cote) (?:de l'|d'une once d')argent\b"
    r"|\b(?:sur|dans|trader|analyser|scanner) l'argent\b"
    r"(?! (?:que|qu'|dont|virtuel|fictif|reel|de mon|de ma|de mes"
    r"|et (?:la |le |les |l')(?:bourse|finances?|economie|marches?|trading|investissement)))"
    rf"|\b{_AUTRE_METAL}{_LIEN}argent\b|(?<!mon )\bargent{_LIEN}{_AUTRE_METAL}\b"
)


def metal_argent(t: str) -> bool:
    """La phrase, déjà normalisée, veut-elle voir l'argent coté en Bourse ?"""
    return any(voulu(t, m.start()) for m in _METAL_ARGENT.finditer(t))


def _zones(t: str) -> list[str]:
    """Les zones voulues. « Tout sauf la crypto » les veut toutes, moins une."""
    voulues = [z for z, mots in ZONE_MOTS.items() if nomme(t, mots) or (z == "MATIERES" and metal_argent(t))]
    if voulues or not _TOUT_SAUF.search(t):
        return voulues
    ecartees = {z for z, mots in ZONE_MOTS.items() if contient(t, mots) or (z == "MATIERES" and _METAL_ARGENT.search(t))}
    return [z for z in ZONE_MOTS if z not in ecartees] if ecartees else []


# ── Horizon et sens ──────────────────────────────────────────────────────────

def _style_nomme(t: str) -> tuple[str, str] | None:
    """« Du scalping sur le CAC » : l'horizon appelé par son nom, s'il est seul."""
    nommes = [s for s, mots in STYLES.items() if nomme(t, mots)]
    return (nommes[0], f"Horizon : {STYLE_LABEL[nommes[0]]}") if len(nommes) == 1 else None


SENS_LABEL = {"both": "Les deux sens : achat comme vente à découvert",
              "long": "Sens : à l'achat", "short": "Sens : à la vente à découvert"}

# « Long terme » désigne un horizon, et « c'est long à comprendre » une peine :
# sans cette exception, « une position long terme sur l'or » se lisait comme un
# achat explicitement demandé. « J'ai acheté » raconte un ordre passé, « le
# pétrole monte » constate, « j'ai peur de la baisse » s'inquiète, « c'est quoi
# un short » interroge, et vendre ses propres actions n'est pas parier sur leur
# baisse : aucun ne demande un sens.
_PAS_UN_SENS = re.compile(
    r"\blongs? (?:termes?|trajets?|voyages?|moments?|week-?ends?|du|de|a [a-z]+(?:er|ir|re))\b|\b(?:long|short)[ -]term\b"
    r"|\b(?:c'est|trop|tres|assez|plus|moins|aussi|un peu) longs?\b"
    r"|\b(?:ai|as|avez|avais) (?:deja |jamais |pas |rien |tout |encore )*(?:achete|shorte)\b(?:[^.!]{0,60}\bvendre\b)?"
    r"|\bachetes? (?:pas|jamais|plus|rien)\b|\brien (?:a )?(?:acheter|vendre|shorter)\b"
    r"|\b(?:chaque fois|quand|des) (?:que )?j'achete\b"
    r"|\bvendre (?:mes|mon|ma|nos|notre|tout)\b"
    r"|\b(?:c'est quoi|veut dire|definition d[eu]|comprendre|explique[rz]?(?:-moi| moi)?)"
    r" (?:que |qu')?(?:le |la |les |l'|un |une )?(?:shorts?|longs?|ventes?|achats?)\b"
    rf"|\b(?:ca|cela|il|elle|tout|(?:le |la |les |l')(?:{_FAMILLE}|bourse|marche|cours|prix|dollar|euro)(?: 40| 100| 500)?)"
    r" (?:baisse|monte|remonte|descend)\b"
    r"|\b(?:baisse|monte|remonte|descend)(?=,? (?:que faire|quoi faire|je fais quoi|on fait quoi|pourquoi|c'est normal))"
    r"|\b(?:baisse|hausse) (?:du|des|de la|de l'|de mon) ?(?:loyers?|impots?|salaires?|factures?|essence|electricite)\b"
    r"|\b(?:peur|crains?|inquiete?|protege[rz]?|proteger)\b[^,.;:!?]{0,25}\b(?:baisse|hausse|monte|descend)\b"
    r"|\b(?:baisse|hausse)\b[^,.;:!?]{0,25}\b(?:peur|inquiete|stresse)\b")


# « Acheter l'euro, euh non pardon, le vendre » : dictée, la phrase se reprend.
_SE_REPREND = re.compile(r"\b(?:euh,? non|non,? pardon|je voulais dire)\b")


def _sens(t: str) -> str | None:
    """À l'achat, à la vente, les deux, ou None si la phrase n'en dit rien."""
    return _sens_lu(_SE_REPREND.split(t)[-1]) or _sens_lu(t)


def _sens_lu(t: str) -> str | None:
    if re.search(r"\b(?:les |2 )?(?:deux|2) sens\b", t):
        return "both"
    # « À découvert » lève le doute sur « je vends » : c'est bien un pari à la baisse.
    vendre = VENDRE + VEND if " a decouvert" in t else VENDRE
    t = _PAS_UN_SENS.sub(" ", t.replace(" a decouvert", ""))
    for achat, vente in ((ACHETER, vendre), (MONTE, DESCEND)):
        a_long, a_short = nomme(t, achat), nomme(t, vente)
        if a_long and (a_short or nomme(t, VEND)):
            return "both"
        if a_long:
            return "long"
        if a_short:
            return "short"
    # « Pas de vente à découvert » : nommée, mais refusée. Il ne reste que l'achat.
    refusee = vendre if vendre != VENDRE else ("short", "shorts", "vente", "ventes")
    return "long" if contient(t, refusee) and not contient(t, ACHETER) else None


# Ce que l'on cherche à trader, sans dire quel marché : « une position », « un truc ».
_DEMANDE = re.compile(
    r"\b(?:trades?|positions?|placements?|placer|invest[a-z]*|opportunites?|configurations?|setups?|signal|signaux|pistes?|idees?"
    r"|actions?|valeurs?|titres?|societes?|entreprises?|boites?|trucs?|quelque chose|swing|scalp[a-z]*"
    r"|forex|devises?|yens?|sterling|(?:court|moyen|long) terme)\b|^(?:\S+ ?){1,4}$")


def parse(texte: str) -> dict:
    """La phrase -> des réglages, et la liste de ce qui a été compris."""
    t = _normalise(texte)
    compris: list[str] = []

    zones = _zones(t)
    if zones:
        from ._universe import ZONES
        compris.append("Zones : " + ", ".join(ZONES[z]["label"] for z in zones))

    sens = _sens(t)
    # Une durée dite passe avant le nom d'un style : « du swing sur 3 mois ».
    demande = bool(zones or sens or _DEMANDE.search(t))
    horizon, dit = horizon_dit(t, demande) or _style_nomme(t) or (None, None)
    if dit:
        compris.append(dit)

    if sens:
        compris.append(SENS_LABEL[sens])

    min_score = None
    if _STRICT.search(t):
        min_score = 70
        compris.append("Exigence stricte : seulement les configurations les plus nettes")
    elif _LARGE.search(_PLUS_JAMAIS.sub(" ", t)):
        min_score = 50
        compris.append("Exigence large : un maximum de pistes")

    return {
        "zones": zones,
        "horizon": horizon,
        "timeframe": UNITE_DE_TEMPS[horizon] if horizon else None,
        "direction": sens or "both",
        "min_score": min_score,
        "understood": compris,
        "recognised": bool(compris),
    }
