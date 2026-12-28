"""
Les mots de la presse, thème par thème, en français et en anglais.

`sens.py` dit comment un titre se lit. Ici, il n'y a que ce qu'on y cherche :
qui agit, ce qui annonce un événement, ce qui le met en doute. Quand une lecture
est fausse, c'est presque toujours ici qu'une ligne est à corriger.

Le texte lu est déjà préparé (`sens._propre`) : minuscules, sans accents, sans
apostrophes ni traits d'union, « % » écrit « pct ».

TROIS RÈGLES POUR AJOUTER UNE LIGNE :

1. UN VERBE, PAS UNE AMBIANCE. « guerre », « trêve », « droits de douane »
   disent le sujet, pas ce qui lui arrive. Sur 180 000 vrais titres de presse,
   quarante parlaient de la fin d'une guerre, et deux l'annonçaient.
2. DANS LE DOUTE, UNE LIGNE DE MOINS. Un mot qui manque fait taire le moteur ;
   un mot de trop lui fait dire le contraire de ce qui se passe.
3. RELIRE CE QU'ELLE CHANGE SUR DE VRAIS TITRES, pas seulement sur l'exemple
   qui l'a fait écrire.
"""

import re


def motif(*formes: str) -> re.Pattern:
    return re.compile(r"\b(?:" + "|".join(formes) + r")\b")


JAMAIS = re.compile(r"(?!)")


# ── Qui agit ────────────────────────────────────────────────────────────────

AMERIQUE = (r"(?:us(?! dollars?\b)|usa|united states|america|washington|white house|trump"
            r"|treasury|etats unis|maison blanche)")
CHINE = r"(?:china|beijing|xi jinping|chine|pekin)"
EUROPE = (r"(?:eu|europe|european union|european commission|brussels|ue"
          r"|union europeenne|commission europeenne|bruxelles)")
# Ceux dont une attaque, ou une trêve, déplace l'or et le pétrole. Les
# États-Unis n'y sont pas : « US strike » est aussi bien une grève.
CAMPS = (r"(?:russia|moscow|kremlin|putin|ukraine|kyiv|kiev|zelenskyy?|israel"
         r"|netanyahu|iran|tehran|saudi arabia|riyadh|houthis?|hezbollah|hamas"
         r"|lebanon|russie|moscou|poutine|teheran|arabie saoudite|riyad|liban)")
_AUTRES = (r"(?:uk|britain|london|royaume uni|londres|g7|nato|otan|canada|japan"
           r"|japon|india|inde|mexico|mexique|opec|opep|iraq|irak|kuwait|koweit"
           r"|allies|allies occidentaux)")
_BANQUES = {
    "fed": r"(?:fed|federal reserve|fomc|reserve federale)",
    "bce": r"(?:ecb|european central bank|bce|banque centrale europeenne)",
    "boe": r"(?:boe|bank of england|banque d angleterre)",
    "boj": r"(?:boj|bank of japan|banque du japon)",
}
BANQUES_CENTRALES = {nom: motif(formes) for nom, formes in _BANQUES.items()}
BANQUE = "(?:" + "|".join(_BANQUES.values()) + ")"
# Les banques centrales n'y sont pas : « US to impose tariffs » est une
# décision, « ECB to raise rates in June » une prévision.
ACTEUR = f"(?:{AMERIQUE}|{CHINE}|{EUROPE}|{CAMPS}|{_AUTRES})"

# ── Ce qui empêche d'affirmer ───────────────────────────────────────────────

# Une supposition vaut pour toute la phrase : « new US sanctions, if signed ».
# « May » est aussi un mois.
SUPPOSE = motif(
    r"could|might|would|if|whether|unless|should|possibl[ey]|potential(?:ly)?"
    r"|allegedly|reportedly|hypothetical",
    r"(?<!in )(?<!since )(?<!last )(?<!next )(?<!by )(?<!of )(?<!early )"
    r"(?<!late )may",
    r"pourrai(?:t|ent)|devrai(?:t|ent)|serai(?:t|ent)|aurai(?:t|ent)|si"
    r"|faudrait",
)
NIE = motif(
    r"no|not|never|nor|neither|cannot|without|t|unlikely|fail(?:s|ed)? to"
    r"|den(?:y|ies|ied|ying|ial)|refut(?:es|ed)|dismiss(?:es|ed)?"
    r"|rul(?:es?|ed|ing) out|reject(?:s|ed|ing)?|refus(?:es?|ed|al|ing)"
    r"|fake|false|hoax|untrue|yet to",
    r"ne|n|pas|aucune?|jamais|sans|ni|non|refus(?:e|ent)?|rejet(?:te|tent)?"
    r"|dement(?:i|is|ent)?|exclu(?:t|ent)|nie(?:nt)?|conteste(?:nt)?"
    r"|renonce(?:nt)?|ecarte(?:nt)?",
)
_SOUHAITS = (
    r"call(?:s|ed|ing)? (?:for|on|to)|urg(?:e|es|ed|ing)|demand(?:s|ed|ing)?"
    r"|want(?:s|ed)?|wish(?:es)?|hop(?:e|es|ed|ing|eful)|seek(?:s|ing)?|sought"
    r"|ask(?:s|ed|ing)?|plead(?:s|ed)?|beg(?:s|ged|ging)?|tells?|told"
    r"|push(?:es|ed|ing)? (?:for|to|on)|press(?:es|ed|ing)?|pressur(?:e|es|ed|ing)"
    r"|bid|efforts?|diplomacy|help(?:s|ed)? (?:to )?end|time (?:for|to)"
    r"|appel(?:le|lent|s)? (?:a|au|aux)|exige(?:nt)?|reclame(?:nt)?"
    r"|demande(?:nt)?|plaide(?:nt)?|prone(?:nt)?|souhaite(?:nt)?|veut|veulent"
    r"|voudrai(?:t|ent)|espere(?:nt)?|espoirs?|exhorte(?:nt)?|presse(?:nt)?"
    r"|faut|doit|doivent"
)
_PROJETS = (
    r"plan(?:s|ned|ning)?|consider(?:s|ed|ing)?|weigh(?:s|ed|ing)?"
    r"|mull(?:s|ed|ing)?|ey(?:es|eing)|explor(?:es|ing)|propos(?:e|es|ed|al|als|ing)"
    r"|offers?|offered|threat(?:s|en|ens|ened|ening)?|vow(?:s|ed)?|pledg(?:es?|ed)"
    r"|promis(?:es?|ed|ing)|warn(?:s|ed|ing|ings)?|ready|willing|open to"
    r"|prepar(?:e|es|ed|ing)|pois(?:ed)|set to|brac(?:e|es|ed|ing)|about to"
    r"|aim(?:s|ed|ing)?|ultimatum|deadline|draft|talks?|negotiat\w+"
    r"|discuss(?:es|ed|ing|ions?)?|debat(?:e|es|ed|ing)|roadmap|agenda"
    r"|house (?:votes?|passes|approves|backs)|senat(?:e|ors?)|congress"
    r"|lawmakers|resolution|bills?|amendment"
    r"|envisage(?:nt)?|menace(?:nt|s)?|prome(?:t|ttent)|prevoi(?:t|ent)"
    r"|compte(?:nt)?|prepare(?:nt)?|s apprete(?:nt)?|prete?s?|propos(?:e|ent|ition|itions)"
    r"|projets?|discute(?:nt)?|discussions?|debat(?:s|tent)?|negocie(?:nt)?"
    r"|negociations?|pourparlers|va|vont|senat|congres|deputes|parlement"
    r"|previent|previennent|avertit"
)
_ATTENTES = (
    r"expect(?:s|ed|ing|ations?)?|see(?:s|n|ing)?|likel(?:y|ihood)|loom(?:s|ing)?"
    r"|bet(?:s|ting)?|odds|chances?|prospects?|forecast(?:s|ing)?|predict\w*"
    r"|anticipat\w+|tipped|near(?:s|ing|er)?|clos(?:e|er) to|brink|speculation"
    r"|possibility|room for|case for|need(?:s|ed)?|necessary|soon|awaits?"
    r"|will|ll|must|can|let s|question(?:s|ed)?|undecided|chatter"
    r"|signal(?:s|ed|ling)?|hint(?:s|ed)?|suggest(?:s|ed)?|points? to"
    r"|probable(?:s|ment)?|attend(?:u|ue|us|ues|ent)?|attentes?|parie(?:nt)?"
    r"|perspectives?|possibilite|bientot|anticipe(?:nt)?|anticipations?"
)
_CRAINTES = (
    r"fear(?:s|ed|ing)?|worr(?:y|ies|ied)|concerns?|risk(?:s|ed|ing)?|dangers?"
    r"|avert(?:s|ed|ing)?|avoid(?:s|ed|ing)?|prevent(?:s|ed|ing)?|escap(?:es|ed)"
    r"|foil(?:s|ed)?|thwart(?:s|ed)?|intercept(?:s|ed)?|repel(?:s|led)?"
    r"|craintes?|crai(?:nt|gnent)|peurs?|redoute(?:nt)?|risques?|risque(?:nt)?"
    r"|evite(?:nt)?|echappe(?:nt)?|empeche(?:nt)?|dejoue(?:nt)?"
    r"|intercepte(?:nt)?"
)
_DEBATS = (
    r"claim(?:s|ed|ing)?|accus(?:e|es|ed|ing)|split|divided|dissent(?:s|ed)?"
    r"|favou?r(?:s|ed)?|oppos(?:e|es|ed|ition)|resist(?:s|ed)?|argu(?:es|ed)"
    r"|against (?:cutting|raising|easing|lifting|hiking|lowering)"
    r"|so called|rumou?rs?"
    r"|affirme(?:nt)?|accuse(?:nt)?|revendique(?:nt)?|rumeurs?|s oppose(?:nt)?"
)
DOUTE = motif(_SOUHAITS, _PROJETS, _ATTENTES, _CRAINTES, _DEBATS)
# Le doute écrit plus loin dans la phrase : « US strike on Iran looms ».
DOUTE_APRES = motif(
    r"looms?|looming|feared|(?<!than )expected|(?:un)?likely|(?:im)?possible"
    r"|planned|imminent|averted|avoided|off the table|on the table|in doubt"
    r"|at risk|uncertain|proposed|considered|demanded|stall(?:s|ed)?|in question"
    r"|under review|to (?:be|come)|needed|if|unless|whether|reasonable"
    r"|warranted|justified|(?:back )?in play|in focus",
    r"attendue?s?|redoutee?s?|probables?|possibles?|evitee?s?|ecartee?s?"
    r"|envisagee?s?|en doute|incertaine?s?|repoussee?s?|au point mort",
)
# Ce qui suit un cours et le remet en cause : « oil rises if Hormuz closes ».
CONDITION = motif(r"if|unless|whether|si|s ils?|tant que")

# « US TO impose tariffs », « Fed VOTES TO raise rates » : la décision est
# prise. « Talks to end the war » : non.
DECIDE = (r"(?:agree[sd]?|vot(?:es?|ed)|decid(?:es?|ed)|mov(?:es?|ed)"
          r"|opt(?:s|ed)?|decision)")
A_L_INFINITIF = re.compile(
    r"\b(?:(?P<qui>(?:\w+ ){0,2}\w+) to|help(?:s|ed)?|makes?|lets?)(?: \w+ly)? $")
QUI_DECIDE = re.compile(rf"\b(?:{ACTEUR}|{DECIDE})$")

# UN VERBE A UN SUJET. « Trump emailed Fed officials FOR lower rates », « Step
# one: END the war », « la baisse des taux » : le même mot, sans que personne
# n'ait rien fait. `FORME_NUE` : ce qui, sans sujet, est un ordre.
PAS_UN_SUJET = re.compile(
    r"\b(?:for|of|on|in|with|by|from|over|at|the|a|an|about|against|into|than|or"
    r"|even|via|no|more|new|another|any|some|not|la|une|cette|sa|de|des|d|l|les"
    r"|leur|leurs|ses|nouvelle|nouvelles|prochaine|premiere|forte|aucune) $")
FORME_NUE = motif(
    r"end|lift|raise|lower|cut|hike|impose|scrap|remove|reduce|ease|drop|strike"
    r"|attack|launch|close|stop|suspend|sign|reopen|slash|roll|waive|sanctions")

# Participes, infinitifs et futurs n'affirment pas seuls : « considers lifting
# tariffs », « refuse de lever les sanctions ». On les ramène au présent,
# derrière un repère, pour ne pas écrire chaque liste deux fois.
_NON_CONJUGUES = {
    "lift": "lifting", "ease": "easing", "remove": "removing", "raise": "raising",
    "hike": "hiking", "cut": "cutting", "lower": "lowering", "impose": "imposing",
    "scrap": "scrapping", "suspend": "suspending", "end": "ending",
    "attacks": "attacking", "strikes": "striking", "launch": "launching",
    "close": "closing", "reopen": "reopening", "block": "blocking",
    "halt": "halting", "slash": "slashing", "reduce": "reducing",
    "reinstate": "reinstating", "sign": "signing", "waive": "waiving",
    "leve": "lever levera leveront", "releve": "relever relevera releveront",
    "baisse": "baisser baissera baisseront",
    "abaisse": "abaisser abaissera abaisseront",
    "augmente": "augmenter augmentera augmenteront",
    "impose": "imposing imposer imposera imposeront",
    "frappe": "frapper frappera frapperont",
    "attaque": "attaquer attaquera attaqueront",
    "ferme": "fermer fermera fermeront", "rouvre": "rouvrir rouvrira rouvriront",
    "suspend": "suspending suspendre suspendra suspendront",
    "supprime": "supprimer supprimera supprimeront",
    "reduit": "reduire reduira reduiront", "retablit": "retablir retablira",
    "annule": "annuler annulera annuleront", "signe": "signer signera signeront",
}
_AU_PRESENT = {forme: present for present, formes in _NON_CONJUGUES.items()
               for forme in formes.split()}
_FORMES = motif(*_AU_PRESENT)
# Ce qui en fait tout de même un fait : « is lifting », « décide de relever ».
EN_COURS = re.compile(
    r"\b(?:(?:is|are|s|begins?|starts?)(?: \w+ly| now| also)?"
    r"|(?:decide(?:nt)?|accepte(?:nt)?|vient|viennent) de) apeine $")


def au_present(texte: str) -> str:
    return _FORMES.sub(lambda m: f"apeine {_AU_PRESENT[m.group()]}", texte)


# Deux temps dans le même titre : « lève puis rétablit », « briefly reopens ».
DEUX_TEMPS = motif(r"then|puis|ensuite|briefly|brievement|avant de",
                   r"before \w+ing")
# Une histoire ancienne n'est pas une nouvelle.
AUTREFOIS = motif(
    r"(?:years?|decades?) (?:ago|later)", r"histor(?:y|ical|ically)",
    r"il y a (?:\w+ ){1,3}(?:ans|decennies)", r"looking back", r"retour sur",
    r"anniversar(?:y|ies)|anniversaire|commemor\w+",
)
# « Falls to 2021 lows » : l'année est un repère, pas une date.
UN_NIVEAU = re.compile(r"[ -](?:lows?|highs?|levels?|peaks?|averages?|record)\b",
                       re.IGNORECASE)
COMPARE_A = re.compile(
    r"\b(?:since|depuis|than|versus|vs|compared|par rapport|from|avant|before)"
    r"(?: \w+){0,3} $", re.IGNORECASE)

# ── Un cours qui monte ou qui descend ───────────────────────────────────────

HAUT = (
    r"ris(?:e|es|ing|en)|rose|climb(?:s|ed|ing)?|jump(?:s|ed|ing)?"
    r"|surg(?:e|es|ed|ing)|soar(?:s|ed|ing)?|gain(?:s|ed|ing)?"
    r"|rall(?:y|ies|ied|ying)|spik(?:e|es|ed|ing)|advanc(?:es?|ed|ing)"
    r"|higher|upwards?|increas(?:e|es|ed|ing)|top(?:s|ped|ping)|above"
    r"|high(?:s|est)?|records?|rebound(?:s|ed|ing)?|accelerat(?:e|es|ed|ing)"
    r"|skyrocket(?:s|ed|ing)?|leap(?:s|t)?|hotter|stronger|grow(?:s|ing)?|grew"
    r"|expand(?:s|ed|ing)?|exceed(?:s|ed|ing)?|beats?|recover(?:s|ed|ing)?"
    r"|bounc(?:e|es|ed|ing)|firm(?:s|ed)"
    r"|up(?= \d| by| sharply| slightly| on|$)"
    r"|(?:edg(?:e|es|ed)|tick(?:s|ed)?|mov(?:e|es|ed)|inch(?:es|ed)|goes|went"
    r"|creep(?:s)?|crept|push(?:es|ed)|pick(?:s|ed|ing)?|revised) up"
    r"|monte(?:nt)?|grimpe(?:nt)?|bondi(?:t|ssent)|envole(?:nt)?|envolee"
    r"|flambe(?:nt|e)?|progresse(?:nt)?|augmente(?:nt)?|hausse|rebondi(?:t|ssent)"
    r"|rebond|remonte(?:nt)?|accelere(?:nt)?|depasse(?:nt)?|au dessus|plus hauts?"
    r"|gagne(?:nt)?|explose(?:nt)?|plus chere?s?|se redresse(?:nt)?"
    r"|se repren(?:d|nent)"
)
BAS = (
    r"fall(?:s|ing|en)?|fell|drop(?:s|ped|ping)?|slip(?:s|ped|ping)?"
    r"|slid(?:e|es|ing)?|sinks?|sank|sinking|tumbl(?:e|es|ed|ing)"
    r"|plung(?:e|es|ed|ing)|plummet(?:s|ed|ing)?|declin(?:e|es|ed|ing)"
    r"|dip(?:s|ped|ping)?|retreat(?:s|ed|ing)?|eas(?:e|es|ed|ing)|lower"
    r"|downwards?|below|lows?|slump(?:s|ed|ing)?|crash(?:es|ed|ing)?"
    r"|collaps(?:e|es|ed|ing)|weaken(?:s|ed|ing)?|weaker|cool(?:s|ed|ing|er)?"
    r"|slow(?:s|ed|ing|er|down)?|shrink(?:s|ing)?|shrank|softer|miss(?:es|ed)?"
    r"|cheaper|decelerat(?:e|es|ed|ing)|moderat(?:e|es|ed|ing)|lowest"
    r"|shed(?:s|ding)?|pull(?:s|ed)? back|give(?:s)? up|gave up"
    r"|down(?= \d| by| sharply| slightly| on|$)"
    r"|(?:edg(?:e|es|ed)|tick(?:s|ed)?|mov(?:e|es|ed)|inch(?:es|ed)|goes|went"
    r"|com(?:e|es)|came|push(?:es|ed)|revised) down"
    r"|baisse(?:nt)?|recule(?:nt)?|recul|chute(?:nt)?|plonge(?:nt)?"
    r"|tombe(?:nt)?|retombe(?:nt)?|replie(?:nt)?|repli|reflue(?:nt)?"
    r"|cede(?:nt)?|degringole(?:nt)?|effondre(?:nt)?|ralenti(?:t|ssent)"
    r"|ralentissement|decroche(?:nt)?|diminue(?:nt)?|en dessous|plus bas"
    r"|perd(?:ent)?|se detend(?:ent)?|moins chere?s?|se tasse(?:nt)?"
    r"|se modere(?:nt)?|(?:re)?passe(?:nt)? sous|marque(?:nt)? le pas"
)
MOUVEMENT = re.compile(rf"\b(?:(?P<haut>{HAUT})|(?P<bas>{BAS}))\b")

# CE QUI PEUT SÉPARER UN COURS DE SON VERBE SANS CHANGER DE SUJET. Une liste
# fermée : mesuré sur 180 000 titres, le verbe suit directement son sujet deux
# fois sur trois, et presque tous les contresens venaient des autres mots
# (« oil demand slows », « le pétrole ne flambe pas »).
_LIENS = (
    r"is|are|was|were|has|have|had|been|being|a|an|the|its|their|at|also|again"
    r"|still|now|further|just|both|back|even|much|sharply|slightly|modestly"
    r"|moderately|steadily|quickly|suddenly|unexpectedly|significantly|early"
    r"|late|new|fresh|another|big|biggest|worst|best|\d+|pct|points?|bps"
    r"|edg(?:es?|ed|ing)|mov(?:es?|ed|ing)|turn(?:s|ed|ing)?|settl(?:es?|ed)"
    r"|clos(?:es?|ed|ing)|end(?:s|ed)?|finish(?:es|ed)?|open(?:s|ed)?"
    r"|trad(?:es?|ed|ing)|sw(?:ings?|ung)|break(?:s|ing)?|broke|push(?:es|ed)"
    r"|goes|going|went|gets?|post(?:s|ed)?|notch(?:es|ed)?|tak(?:es?|ing)|took"
    r"|mak(?:es?|ing)|suffer(?:s|ed)?|mark(?:s|ed)?|see|sees|saw"
    r"|extend(?:s|ed)?|resum(?:es?|ed)|continu(?:es?|ed|ing)(?: to)?"
    r"|keeps?|kept|(?:head(?:s|ed|ing)?|set|on (?:track|course)|bound) for"
    r"|first|second|third|fourth|fifth|straight|consecutive|session"
    r"|day|week|month|year|multi(?: \w+)?|daily|weekly|monthly|yearly|annual"
    r"|and|gas|gasoline|diesel|wti|brent|crude|oil|gold|silver|bond|yields"
    r"|price|prices|futures|in (?:asia|london|new york|early trad(?:e|ing))"
    r"|est|sont|a|ont|ete|en|s|se|sa|son|leur|la|le|un|une|au|et|du|des|de|gaz"
    r"|nette?|forte?|legere?|nettement|fortement|legerement|encore|toujours"
    r"|nouveau|nouvelle|de nouveau|a nouveau|soudain|brutalement"
    r"|repart(?:ent)? a|fini(?:t|ssent)|termine(?:nt)?|cloture(?:nt)?"
    r"|ouvre(?:nt)?|poursui(?:t|vent)|accentue(?:nt)?|connai(?:t|ssent)"
    r"|enregistre(?:nt)?|affiche(?:nt)?|marque(?:nt)?|signe(?:nt)?|offre(?:nt)?"
    r"|oriente(?:s|e|es)?|vers"
)
# Pour l'inflation, l'activité et l'emploi, on dit aussi où, et quel chiffre.
# « L'inflation reste élevée » est une nouvelle : elle ne baisse pas.
_LIENS_MACRO = (
    r"remain(?:s|ed|ing)?|stay(?:s|ed|ing)?|r[au]ns?|running|prints?|data"
    r"|report|reading|rate|claims|comes? in|came in|stubbornly|uncomfortably"
    r"|persistently|virtually|consumer|core|headline|growth"
    r"|in (?:the )?(?:\w+ )?(?:january|february|march|april|may|june|july|august"
    r"|september|october|november|december|quarter|q[1-4])"
    r"|(?:in|across) (?:the )?(?:us|uk|euro ?zone|euro area|germany|france|japan"
    r"|china|canada|europe)"
    r"|(?:en|aux|au|dans la|dans le) (?:zone euro|allemagne|france|etats unis"
    r"|royaume uni|chine|japon|europe|europe)"
    r"|(?:en|au) (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre"
    r"|octobre|novembre|decembre|premier|deuxieme|troisieme|quatrieme|trimestre)"
    r"|trimestre|reste(?:nt)?|repart|americaine?|allemande?|francaise?|europeenne?"
)
SUITE = re.compile(rf"(?: (?:{_LIENS}))*? {MOUVEMENT.pattern[2:]}")
SUITE_MACRO = re.compile(
    rf"(?: (?:{_LIENS_MACRO}|{_LIENS}))*? {MOUVEMENT.pattern[2:]}")

# Le mouvement placé AVANT le sujet : « falling oil prices », « a drop in oil
# prices », « la baisse du pétrole », « attacks boost oil ». La liaison est
# obligatoire pour un nom, sinon « gains on oil slump » se lirait à l'envers.
_NOM_HAUT = (r"rise|jump|surge|increase|spike|rally|rebound|hausse|flambee"
             r"|envolee|rebond|remontee|acceleration|poussee|augmentation|bond")
_NOM_BAS = (r"fall|drop|decline|slump|plunge|slide|dip|collapse|crash|slowdown"
            r"|baisse|chute|recul|repli|effondrement|ralentissement|reflux"
            r"|detente|diminution|degringolade")
_ADJ_HAUT = (r"higher|rising|soaring|surging|climbing|spiking|hot|hotter|sticky"
             r"|stubborn|persistent|elevated|accelerating|stronger")
_ADJ_BAS = (r"lower|falling|sliding|tumbling|plunging|declining|cheaper|easing"
            r"|cool|cooling|cooler|slowing|softer|weaker|declining")
_POUSSE = (r"(?:boost|lift)(?:s|ed|ing)?|(?:push|send|driv|pull)(?:s|es|ing|ed)? up"
           r"|(?:fait|font|faisant) (?:flamber|bondir|grimper|monter|remonter"
           r"|augmenter|exploser|s envoler)")
_TIRE = (r"(?:drag|push|driv|send|knock|pull)(?:s|es|ing|ged|ed)? down"
         r"|drags?|weigh(?:s|ed)? on|hammer(?:s|ed)?|sinks?"
         r"|(?:fait|font|faisant) (?:chuter|baisser|plonger|reculer|tomber"
         r"|retomber|refluer|degringoler)")
_ENTRE = (r"(?: (?:in|of|the|global|world|us|crude|prices?|costs?|du|des|de|d|la"
          r"|le|les|l|prix|cours|brent|baril)){1,5}")
AVANT = re.compile(
    rf"\b(?:(?P<haut>(?:{_ADJ_HAUT})(?: (?:us|global|world|core|headline|food"
    rf"|wholesale))?|(?:{_NOM_HAUT}){_ENTRE}|(?:{_POUSSE})(?: (?:the|global|us|le"
    rf"|les|la|l|prix|cours|du|de))*)"
    rf"|(?P<bas>(?:{_ADJ_BAS})(?: (?:us|global|world|core|headline|food"
    rf"|wholesale))?|(?:{_NOM_BAS}){_ENTRE}|(?:{_TIRE})(?: (?:the|global|us|le"
    rf"|les|la|l|prix|cours|du|de))*)) $"
)
# « Iran fears SEND oil higher » : la crainte est la cause, le cours est un
# fait.
CRAINTE_QUI_AGIT = re.compile(
    r"\b(?:fears?|worr(?:y|ies)|concerns?|risks?|threats?|hopes?|talks|bets"
    r"|prospects?|expectations|speculation|warnings?|craintes?|peurs?|risques?"
    r"|menaces?|espoirs?|perspectives?|attentes?|discussions?|negociations?"
    r"|pourparlers) (?:(?!to\b|will\b|could\b|may\b|might\b|would\b|expected\b"
    r"|likely\b|seen\b|va\b|vont\b|pourrai|devrai)\w+ ){0,5}"
    r"(?:sen(?:ds?|t|ding)|push(?:es|ed|ing)?|driv(?:es?|ing)|drove"
    r"|lift(?:s|ed|ing)?|boost(?:s|ed|ing)?|drag(?:s|ged|ging)?|weigh(?:s|ed)? on"
    r"|pull(?:s|ed|ing)?|knock(?:s|ed)?|keep(?:s|ing)?|kept|fait|font|faisant) "
    r"(?:\w+ ){0,3}$"
)

# Des tournures où le mot de mouvement dit le contraire de ce qu'on y lirait,
# ou ne dit rien. « stable » n'est pas dans les liens : la lecture s'arrête.
_SERIE = (r"(?:loss(?:es)?|losing streak|slides?|declines?|drops?|falls?|slumps?"
          r"|rout|sell ?off|pertes|baisse|chute|repli)")
_ELAN = (r"(?:rally|gains?|winning streak|advance|surge|climb|rebound|hausse"
         r"|rebond|envolee|flambee)")
_ARRET = (r"(?:ends?|ended|ending|snaps?|snapped|halts?|halted|breaks?|broke"
          r"|met(?:tent)? fin a)")
_VERS = (r"(?:(?:heads?|heading|headed|set|poised|bound|on (?:track|course)) for"
         r"|logs?|logged|posts?|posted|notch(?:es|ed)?|books?|booked"
         r"|marks?|marked|suffers?|suffered)")
_VERS_FR = r"(?:s achemine(?:nt)? vers|se dirige(?:nt)? vers|signe(?:nt)?|enchaine(?:nt)?|aligne(?:nt)?)"
TOURNURES = tuple((re.compile(rf"\b(?:{a})\b"), b) for a, b in (
    (r"(?:holds?|held|holding|props?|propped|shor(?:e|es|ed)) up", "stable"),
    (r"(?:holds?|held|holding|stead(?:y|ies)|hovers?|hovering)(?: \w+)?"
     r" (?:above|below|near|at)", "stable"),
    (rf"(?:holds?|held|holding|keeps?) (?:\w+ ){{0,1}}{_ELAN}", "rises"),
    (r"(?:hits?|hitting|reach(?:es|ed)|touch(?:es|ed)|rockets? to|shoots? to)"
     r" (?:\w+ ){0,4}(?:highs?|highest|peaks?|records?)", "rises"),
    (r"(?:hits?|hitting|reach(?:es|ed)|touch(?:es|ed)) (?:\w+ ){0,4}"
     r"(?:lows?|lowest)", "falls"),
    (r"(?:moves?|comes?|bounces?|climbs?|rises?) off (?:\w+ ){0,2}lows?", "rises"),
    (r"(?:moves?|comes?|slips?|falls?) off (?:\w+ ){0,2}highs?", "falls"),
    (rf"(?:extend(?:s|ed)?|deepen(?:s|ed)?|creuse(?:nt)?) (?:\w+ ){{0,2}}{_SERIE}",
     "falls"),
    (r"(?:record|all time|\w+ (?:year|month|week|day)) lows?", "low"),
    (rf"{_ELAN} (?:\w+ ){{0,4}}(?:fad(?:e|es|ed)|stall(?:s|ed)?|halt(?:s|ed)?"
     rf"|ends?|ended|paus(?:es|ed)|fizzl(?:es|ed)|cools?|peters? out|runs? out"
     rf"|s essouffle|s arrete|marque une pause)", "stable"),
    # Mais « oil drops 3% TO END a 5-day rally » est une baisse.
    (rf"{_SERIE} (?:\w+ ){{0,3}}(?<!to )(?:stall(?:s|ed)?|halt(?:s|ed)?|ends?"
     rf"|ended|paus(?:es|ed)|eas(?:es|ed)|slows?|bottoms? out)", "stable"),
    # « Oil heads for third weekly loss », « signe une deuxième semaine de hausse ».
    (rf"{_VERS} (?:\w+ ){{0,3}}(?:loss|losses)", "falls"),
    (rf"{_VERS} (?:\w+ ){{0,3}}gains?", "rises"),
    (rf"{_VERS_FR} (?:\w+ ){{0,3}}(?:semaine|seance|mois) (?:\w+ )?(?:de|en) baisse",
     "baisse"),
    (rf"{_VERS_FR} (?:\w+ ){{0,3}}(?:semaine|seance|mois) (?:\w+ )?(?:de|en) hausse",
     "monte"),
    (rf"(?:{_ARRET}|reverses?|gives? up|gave up|wipes? out|erases?|erased"
     rf"|efface(?:nt)?|surrenders?) (?:\w+ ){{0,3}}{_ELAN}", "falls"),
    (rf"(?:{_ARRET}|reverses?|erases?|erased|recoups?|recovers?|efface(?:nt)?)"
     rf" (?:\w+ ){{0,3}}{_SERIE}", "rises"),
    (rf"(?:pares?|pared|trims?|trimmed|reduit|limite(?:nt)?|freine(?:nt)?)"
     rf" (?:\w+ ){{0,2}}(?:{_ELAN}|{_SERIE})", "stable"),
    (r"(?:stops?|stopped|ceases?|ceased|cesse(?:nt)?(?: de| d)?"
     r"|arrete(?:nt)?(?: de| d)?) (?:rising|falling|climbing|sliding|baisser"
     r"|monter|chuter|grimper|reculer|progresser)", "stable"),
    (r"(?:grows?|grew|rises?|rose|expands?|climbs?) (?:\w+ ){0,2}"
     r"(?:slowest|weakest|lowest)", "falls"),
))
# Le chiffre surprend dans l'autre sens que son mouvement : « inflation rises
# less than expected ». Le marché regarde la surprise ; on ne tranche pas.
MOINS_QUE_PREVU = motif(
    r"less than (?:\w+ )?(?:expected|forecasts?|feared|anticipated|estimated)",
    r"moins (?:\w+ ){0,2}que (?:prevu|attendu|redoute|craint)\w*",
    r"(?:slower|smaller) than (?:\w+ )?(?:expected|forecast|feared)",
)

# ── Les conflits ────────────────────────────────────────────────────────────

_FRAPPES = (r"(?:air ?strikes?|strikes?|attacks?|raids?|barrages?|offensives?"
            r"|assaults?|shelling|bombings?|bombardments?|frappes?|attaques?"
            r"|bombardements?|assauts?)")
_ENGINS = r"(?:missiles?|drones?|rockets|bombs?|roquettes?|bombes?)"
_ARMEES = (r"(?:russian|ukrainian|israeli|iranian|houthis?|hezbollah|hamas|saudi"
           r"|us|american|yemeni|russes?|ukrainien(?:ne)?s?|israelien(?:ne)?s?"
           r"|iranien(?:ne)?s?|americaine?s?|saoudien(?:ne)?s?)")
_ROUTES = (r"(?:straits?|hormuz|red sea|suez|detroit|ormuz|mer rouge|canal"
           r"|shipping lanes?)")
_NAVIRES = (r"(?:ships?|(?:oil )?tankers?|vessels?|bulk carriers?"
            r"|refiner(?:y|ies)|pipelines?|(?:oil )?terminals?|oil (?:fields?"
            r"|facilit(?:y|ies)|sites?|depots?)|navires?|petroliers?|cargos?"
            r"|raffineries?|oleoducs?)")
_TREVE = (r"(?:cease ?fires?|truces?|peace (?:deals?|accords?|agreements?)"
          r"|treves?|cessez le feu|accords? de paix)")
TREVE = motif(_TREVE)
# Des combats, et quelqu'un qui parle de paix dans le même titre : le marché
# peut lire l'un comme l'autre.
PARLE_DE_PAIX = motif(
    _TREVE, r"peace|dialogue|de escalat\w+|detente|talks|diplomacy|negotiat\w+"
    r"|mediat\w+|deals?|withdraw\w*|pull ?out",
    r"paix|negociations?|pourparlers|desescalade|apaisement|mediation|retrait")
TREVE_ROMPUE = motif(
    rf"{_TREVE} (?:\w+ ){{0,3}}(?:collaps(?:es|ed|ing)|breaks? down|broken"
    rf"|violated|breached|crumbl(?:es|ed|ing)|fail(?:s|ed)?|expires?|expired"
    rf"|unravels?|shattered|falls? apart|in tatters|is (?:over|dead)|ended"
    rf"|ends?(?! (?:\w+ ){{0,4}}(?:war|fighting|hostilities|blockade))"
    rf"|rompue?s?|violee?s?|prend fin|vole(?:nt)? en eclats|expire(?:nt)?)",
    rf"(?:break(?:s|ing)?|broke|violat(?:es|ed|ing|ions?)|breach(?:es|ed|ing)?"
    rf"|shatter(?:s|ed)?|abandon(?:s|ed)?|end(?:s|ed)|rompt|viole(?:nt)?|rompu"
    rf"|rupture|violation|fin) (?:\w+ ){{0,3}}{_TREVE}",
)
# « Iran attack fails » est un nom, « Iran attacks » et « Houthis attack » des
# verbes. De même « la frappe » et « Israël frappe ».
_EN_NOMBRE = (r"(?:houthis|rebels|militants|forces|troops|jets|warplanes|drones"
              r"|(?:and|et) (?:israel|iran|russia|ukraine))")
_PAS_UN_ACCORD = (r"(?! (?:\w+ ){0,3}(?:deals?|agreements?|pacts?|accords?|gold"
                  r"|tone|balance|optimis\w+))")
_ARTICLE = (r"(?<!\bl )(?<!\bla )(?<!\bune )(?<!\bcette )(?<!\bles )(?<!\bdes )"
            r"(?<!\bde )(?<!\bd )(?<!\bsa )(?<!\bses )(?<!\bnouvelle )"
            r"(?<!\bpremiere )")
_QUI_ATTAQUE = (rf"(?:{CAMPS}|{AMERIQUE}|nato|otan|army|military|navy|air force"
                r"|guards?|group|jet|drone|missile|warplane)"
                r"(?: \w+ly| also| again| now)?")
CONFLIT_MONTE_VERBES = motif(
    r"attacked|bombed|shelled|pounded|invaded|retaliated"
    rf"|struck{_PAS_UN_ACCORD}",
    rf"{_QUI_ATTAQUE} (?:attacks|bombs|shells|pounds|invades|retaliates"
    rf"|strikes{_PAS_UN_ACCORD})",
    rf"{_EN_NOMBRE} (?:attack|strike{_PAS_UN_ACCORD}|bomb|seize)",
    rf"(?:launch(?:es|ed)?|carr(?:y|ies|ied) out|begins?|began|resum(?:es?|ed)"
    rf"|steps? up|stepped up|intensif(?:y|ies|ied)|unleash(?:es|ed)?|conducts?"
    rf"|conducted) (?:\w+ ){{0,5}}{_FRAPPES}",
    rf"(?:launch(?:es|ed)?|fires?|fired|rains?|rained) (?:\w+ ){{0,4}}{_ENGINS}"
    rf"(?: \w+){{0,3}} (?:at|on|against|into|towards?)",
    r"(?:fires?|fired|opens? fire) (?:on|at)",
    rf"(?:clos(?:es?|ed)|shuts?|blocks?|blocked|mines|mined|blockad(?:es|ed))"
    rf" (?:\w+ ){{0,3}}{_ROUTES}",
    rf"(?:hits?|seiz(?:es?|ed)|targets?|targeted|captur(?:es|ed)) (?:\w+ ){{0,3}}"
    rf"{_NAVIRES}",
    rf"{_ARTICLE}(?:attaque(?:nt)?|bombarde(?:nt)?|pilonne(?:nt)?|envahi(?:t|ssent)"
    r"|frappe(?:nt)?|riposte(?:nt)?)",
    rf"(?:lance(?:nt)?|mene(?:nt)?|intensifie(?:nt)?|multiplie(?:nt)?"
    rf"|repren(?:d|nent)|poursui(?:t|vent)) (?:\w+ ){{0,5}}{_FRAPPES}",
    rf"(?:ferme(?:nt)?|bloque(?:nt)?|mine(?:nt)?) (?:\w+ ){{0,3}}{_ROUTES}",
    rf"(?:saisi(?:t|ssent)|arraisonne(?:nt)?) (?:\w+ ){{0,3}}{_NAVIRES}",
)
CONFLIT_MONTE = motif(
    "treverompue",
    rf"{_ARMEES} (?:\w+ ){{0,2}}{_FRAPPES}",
    rf"{_FRAPPES} (?:\w+ ){{0,3}}{_ARMEES}",
    rf"{_ARMEES} {_ENGINS} (?:\w+ ){{0,2}}(?:hits?|kills?|strikes?|struck"
    rf"|slams?|destroys?|damages?)",
    rf"(?:deadly|massive) (?:\w+ ){{0,3}}{_FRAPPES}",
    rf"(?:kill(?:s|ed)?|wounded|injured|dead|dies?|deaths?) (?:\w+ ){{0,3}}"
    rf"(?:in|by) (?:\w+ ){{0,4}}{_FRAPPES}",
    rf"{_FRAPPES} (?:\w+ ){{0,5}}(?:kills?|killed|destroys?|destroyed)",
    rf"attacks? (?:on|against) (?:\w+ ){{0,3}}(?:{_NAVIRES}|shipping)",
    rf"{_NAVIRES} (?:\w+ ){{0,1}}(?:attacks|strikes)",
    rf"{_NAVIRES} (?:\w+ ){{0,3}}(?:attacked|struck|seized|hit|ablaze"
    rf"|on fire|catch(?:es)? fire)",
    rf"{_ROUTES} (?:is |are |remains? |stays? )?(?:closed|shut|blocked)",
    r"(?:war|conflict|fighting|tensions?|attacks?|strikes?|hostilities|violence)"
    r" (?:\w+ ){0,2}(?:escalat(?:es|ed|ing)|intensif(?:y|ies|ied)|widens?"
    r"|widened|spreads?|flares?|soars?|mounts?|erupts?|erupted|ris(?:es?|ing)"
    r"|resumes?|resumed)",
    r"(?:rising|mounting|growing|soaring|heightened|escalating) (?:\w+ ){0,2}"
    r"(?:tensions?|conflict|war|attacks|violence)",
    r"(?:major|fresh|new|latest|rapid|sharp|further|military|dangerous)"
    r" escalation", r"reignit(?:es|ed) (?:\w+ ){0,2}war",
    rf"(?:tuee?s?|morts?|blessee?s?) (?:\w+ ){{0,3}}(?:par|dans|lors d)"
    rf" (?:\w+ ){{0,4}}{_FRAPPES}",
    rf"{_FRAPPES} (?:\w+ ){{0,5}}(?:ont fait|fait|font|tuent|tue)",
    rf"{_FRAPPES} (?:\w+ ){{0,2}}(?:contre|sur|de|d) (?:\w+ ){{0,3}}{_NAVIRES}",
    rf"{_NAVIRES} (?:\w+ ){{0,2}}(?:attaquee?s?|touchee?s?|saisie?s?|en feu"
    rf"|en flammes)",
    rf"{_ROUTES} (?:\w+ ){{0,3}}(?:fermee?|bloquee?)",
    r"(?:guerre|conflit|tensions?|combats|violences) (?:\w+ ){0,3}"
    r"(?:s aggrave(?:nt)?|s intensifie(?:nt)?|montent|remontent|s etend(?:ent)?"
    r"|repren(?:d|nent)|eclate(?:nt)?|s embrase(?:nt)?)",
    r"(?:nouvelle|dangereuse) escalade (?:\w+ ){0,3}(?:militaire|en|au|entre|du"
    r"|dans)", r"(?:montee|regain|hausse) (?:des|de|de la) tensions?",
)
_SCELLE = (r"(?:agree[sd]?(?: to| on)?|reach(?:es|ed)?|sign(?:s|ed)?"
           r"|announc(?:es|ed)|declar(?:es|ed)|accept(?:s|ed)?|clinch(?:es|ed)?"
           r"|seal(?:s|ed)?|broker(?:s|ed)?|secur(?:es|ed)|strikes?|struck"
           r"|extend(?:s|ed)?|approv(?:es|ed)|begins?|began|enter(?:s|ed)?"
           r"|signe(?:nt)?|conclu(?:t|ent)|annonce(?:nt)?|accepte(?:nt)?"
           r"|decrete(?:nt)?|proclame(?:nt)?|approuve(?:nt)?|prolonge(?:nt)?"
           r"|s accordent sur|parviennent a|confirme(?:nt)?|instaure(?:nt)?)")
CONFLIT_RETOMBE_VERBES = motif(
    rf"{_SCELLE} (?:\w+ ){{0,4}}{_TREVE}",
    r"end(?:s|ed)? (?:\w+ ){0,3}(?:war|fighting|hostilities)",
    rf"re ?open(?:s|ed)? (?:\w+ ){{0,3}}{_ROUTES}",
    rf"(?:call(?:s|ed)? off|cancell?(?:s|ed)?|suspend(?:s|ed)?|paus(?:es?|ed))"
    rf" (?:\w+ ){{0,4}}{_FRAPPES}",
    r"(?:lift(?:s|ed)?|end(?:s|ed)?) (?:\w+ ){0,3}blockade",
    rf"rouvre(?:nt)? (?:\w+ ){{0,3}}{_ROUTES}",
    rf"(?:annule(?:nt)?|suspend(?:ent)?|cesse(?:nt)?|interromp(?:t|ent))"
    rf" (?:\w+ ){{0,3}}{_FRAPPES}", r"leve(?:nt)? (?:\w+ ){0,3}blocus",
)
CONFLIT_RETOMBE = motif(
    rf"{_TREVE} (?:\w+ ){{0,3}}(?:agreed|reached|signed|announced|declared"
    rf"|accepted|extended|holds?|holding|begins?|began|starts?|started"
    rf"|takes? (?:effect|hold)|in (?:effect|force|place)|approved|sealed"
    rf"|signee?s?|conclue?s?|annoncee?s?|acceptee?s?|approuvee?s?|prolongee?s?"
    rf"|en vigueur|commence(?:nt)?|debute(?:nt)?|tien(?:t|nent)|respectee?s?)",
    r"tensions? (?:\w+ ){0,3}(?:eas(?:e|es|ed)|cool(?:s|ed)?|reced(?:e|es|ed)"
    r"|abat(?:e|es|ed)|subsid(?:e|es|ed)|retombent|s apaisent|se detendent)",
    rf"{_ROUTES} (?:\w+ ){{0,3}}(?:re ?open(?:s|ed)?|rouvert|rouvre)",
    r"(?:blockade|blocus) (?:is |was )?(?:lifted|ended|leve)",
)
# Un navire saisi, puis relâché : l'affaire se dénoue.
CONFLIT_DENOUE = motif(
    rf"(?:releases?|released|frees?|freed) (?:\w+ ){{0,4}}{_NAVIRES}",
    rf"{_NAVIRES} (?:\w+ ){{0,5}}(?:released|freed|free to go)",
    rf"(?:libere(?:nt)?|relache(?:nt)?) (?:\w+ ){{0,3}}{_NAVIRES}",
    rf"{_NAVIRES} (?:\w+ ){{0,5}}(?:liberee?s?|relachee?s?)",
)
# « Israel denies strike on Iran » : ni frappe, ni détente.
CONFLIT_NIE = motif(
    rf"(?:den(?:y|ies|ied|ying)|refut(?:es|ed)|rul(?:es|ed) out|no|not|never"
    rf"|dement(?:ent)?|nie(?:nt)?|exclu(?:t|ent)|aucune?|pas (?:de|d))"
    rf" (?:\w+ ){{0,4}}{_FRAPPES}")
# Des lieux et des camps dont les conflits atteignent les marchés que nous
# suivons. « Conflict escalates: 19-year-old inflicts cuts on partner », vu
# dans un vrai flux, n'en fait pas partie.
CONFLIT_SUIVI = motif(
    CAMPS, r"middle east|gulf|gaza|yemen|syria|iraq|kuwait|qatar|bahrain|uae"
    r"|emirates|hormuz|red sea|black sea|nato|taiwan|north korea|tanker\w*",
    r"moyen orient|golfe|syrie|irak|koweit|emirats|ormuz|mer rouge|mer noire"
    r"|otan|coree du nord|petroliers?",
    r"(?:russian|ukrainian|israeli|iranian|houthi|saudi|russes?|ukrainien\w*"
    r"|israelien\w*|iranien\w*|saoudien\w*)",
)
# Des guerres qui n'en sont pas, et des grèves : « strike » est les deux.
PAS_UN_CONFLIT = motif(
    r"(?:trade|chip|price|tariff|currency|culture|bidding|drug|turf|talent"
    r"|civil|cold|gang|streaming|star|world|legal|colou?r|economic) wars?",
    r"war (?:of words|on words|room|chest|crimes?|films?|movies?|memorial"
    r"|museum|hero(?:es)?|on (?:drugs?|cancer|waste|poverty|crime|inflation))",
    r"guerres? (?:des (?!etats)\w+|commerciales?|froide|mondiale|civile"
    r"|economique|d usure)",
    r"(?:voies?|murs?|salles?|clubs?|parois?) d escalade",
    r"(?:charm|legal|diplomatic|media|verbal|political) offensives?",
    r"coach|coordinator|bowl|films?|movies?|novel|romans?|livres?|musee|museum"
    r"|exposition|exhibition|veterans?|drugs?|cartels?|gangs?|wildlife|union"
    r"|walkout|staff|drivers?|nurses?|pilots?|workers|hunger strikes?|greves?"
    r"|syndicats?|dogs?|sharks?|police|season|rap|matchs?|football"
    r"|(?:heart|panic|cyber|acid|knife) attacks?|cyber ?atta\w+|hackers?"
    r"|ransomware",
)

# ── Les sanctions ───────────────────────────────────────────────────────────

_SANCTIONS = r"(?:sanctions|embargo)"
SANCTIONS_TOMBENT_VERBES = motif(
    r"(?:impos(?:es?|ed)|announc(?:es?|ed)|tighten(?:s|ed)?|expand(?:s|ed)?"
    r"|toughen(?:s|ed)?|slaps?|slapped|unveil(?:s|ed)?|adopt(?:s|ed)?"
    r"|approv(?:es?|ed)|agree[sd]?(?: on)?|widen(?:s|ed)?|reimpos(?:es?|ed)"
    r"|reinstat(?:es?|ed)|rolls? out|rolled out|ramps? up|steps? up)"
    rf" (?:\w+ ){{0,6}}{_SANCTIONS}",
    rf"(?:hits?|targets?|targeted|slaps?|slapped) (?:\w+ ){{1,8}}(?:with|in)"
    rf" (?:\w+ ){{0,4}}{_SANCTIONS}",
    r"(?:bans?|banned|interdi(?:t|sent)) (?:\w+ ){0,3}(?:imports?|exports?|oil"
    r"|crude|gas|lng|importations?|exportations?|petrole|gaz)",
    # « sanctions » est aussi un verbe : « US sanctions Chinese refinery ».
    rf"(?:{ACTEUR}|ministry|state department) sanctions"
    r" (?!bills?|acts?|laws?|envoy|office|relief|waivers?|exemptions?"
    r"|threats?|fears?|lists?|looms?|on\b|against|over|won|have|has|are|were|is"
    r"|was|will|hit|bite|push|packages?|regime|pressure|violations?|evasion)"
    r"(?:\w+ ){0,6}(?:oil|crude|gas|lng|energy|refiner\w+|tankers?|fleet"
    r"|vessels?|ships?|shipping|banks?|exports?|traders?|compan(?:y|ies)|firms?"
    r"|networks?|entit(?:y|ies)|ports?|rosneft|lukoil|gazprom|exchanges?)",
    r"(?:impose(?:nt)?|adopte(?:nt)?|annonce(?:nt)?|durci(?:t|ssent)"
    r"|renforce(?:nt)?|elargi(?:t|ssent)|etend(?:ent)?|decrete(?:nt)?"
    r"|retabli(?:t|ssent)|approuve(?:nt)?|devoile(?:nt)?)"
    rf" (?:\w+ ){{0,6}}{_SANCTIONS}",
)
SANCTIONS_TOMBENT = motif(
    "faveurfinie",
    r"targeted in (?:\w+ ){0,4}sanctions",
    r"(?:train|paquet) de sanctions (?:\w+ ){0,5}(?:adopte|approuve"
    r"|entre en vigueur)",
    r"sanctions (?:\w+ ){0,5}(?:take effect|come into force|entrent en vigueur)",
)
_ALLEGE = (r"(?:relief|waivers?|exemptions?|allegements?|levee|suspension"
           r"|assouplissement|derogations?)")
SANCTIONS_LEVEES_VERBES = motif(
    r"(?:lift(?:s|ed)?|eas(?:es?|ed)|remov(?:es?|ed)|relax(?:es|ed)?"
    r"|suspend(?:s|ed)?|waiv(?:es?|ed)|drops?|dropped|scraps?|scrapped"
    r"|loosen(?:s|ed)?|rolls? back|rolled back|end(?:s|ed)?)"
    rf" (?:\w+ ){{0,5}}{_SANCTIONS}",
    rf"(?:announc(?:es?|ed)|grants?|granted|issues?|issued|extends?|extended"
    rf"|renews?|renewed|approves?|approved) (?:\w+ ){{0,5}}sanctions {_ALLEGE}",
    rf"(?:annonce(?:nt)?|decide(?:nt)?|approuve(?:nt)?|accorde(?:nt)?)"
    rf" (?:\w+ ){{0,3}}{_ALLEGE} (?:\w+ ){{0,3}}{_SANCTIONS}",
    rf"(?:leve(?:nt)?|allege(?:nt)?|assoupli(?:t|ssent)|suspend(?:ent)?)"
    rf" (?:\w+ ){{0,5}}{_SANCTIONS}",
)
SANCTIONS_LEVEES = motif(
    r"sanctions (?:are |were |have been |finally )?(?:eased|lifted|removed"
    r"|suspended)",
)
# Des sanctions bloquées, reportées ou en panne ne sont ni prises ni levées.
SANCTIONS_EN_PANNE = motif(
    r"(?:block(?:s|ed|ing)?|veto(?:es|ed)?|delay(?:s|ed)?|postpon(?:es|ed)"
    r"|shelv(?:es|ed)|stall(?:s|ed)?|bloque(?:nt)?|reporte(?:nt)?"
    rf"|repousse(?:nt)?) (?:\w+ ){{0,6}}(?:{_SANCTIONS}|bans?|interdiction)",
    rf"{_SANCTIONS} (?:\w+ ){{0,3}}(?:stall(?:s|ed)?|blocked|delayed|postponed"
    rf"|shelved|on hold|fail(?:s|ed)?)",
    r"(?:from|off) (?:\w+ ){0,2}sanctions list",
)
# Le mot sert aussi au sport, à la justice et aux personnes.
PAS_UN_PAYS_VISE = motif(
    r"doping|dopage|antidopage|disciplin\w+|prosecution|fifa|uefa|league|ligue"
    r"|referees?|icc|international criminal court|corruption|cnil|arcom|crore"
    r"|kinetic|oligarchs?|oligarques?|billionaires?|judges?|juges?|individuals"
    r"|settlers?|settlements?|colons?|colonies|games?|athletes?|al shabaab"
    r"|tren de aragua|crimes?|criminal|cartels?|gangs?|traffick\w+|drugs?"
    r"|narco\w*|cyber\w*|hack\w*|fsb|gru|spy|spies|espionnage|espionage"
    r"|influence|scam\w*|fraud\w*|appeals?|lawsuits?|court|tribunal|trials?",
)

# ── Les droits de douane ────────────────────────────────────────────────────

_TAXE = r"(?:tariffs?|import duties|droits de douane|surtaxes?)"
# « Walmart raises PRICES over tariffs » : les prix montent, pas les droits.
_VISE = (r"(?:(?!prices?|costs?|forecasts?|guidance|over|due|from|profit\w*"
         r"|revenue|sales|questions?|doubts?|stakes|money|funds?|prix|marges?"
         r"|ventes)\w+ ){0,6}")
DOUANE_MONTE_VERBES = motif(
    r"(?:impos(?:es?|ed)|rais(?:es?|ed)|hik(?:es?|ed)|increas(?:es?|ed)"
    r"|doubl(?:es?|ed)|tripl(?:es|ed)|reimpos(?:es?|ed)|reinstat(?:es?|ed)"
    r"|announc(?:es?|ed)|unveil(?:s|ed)?|slaps?|slapped|retaliat(?:es?|ed) with"
    rf"|orders?|ordered) {_VISE}{_TAXE}",
    rf"(?:hits?|slaps?|slapped|targets?) (?:\w+ ){{1,5}}with (?:\w+ ){{0,4}}"
    rf"{_TAXE}",
    r"(?:impose(?:nt)?|releve(?:nt)?|augmente(?:nt)?|annonce(?:nt)?"
    r"|instaure(?:nt)?|double(?:nt)?|durci(?:t|ssent)|retabli(?:t|ssent)"
    rf"|decrete(?:nt)?|riposte(?:nt)? avec) {_VISE}{_TAXE}",
)
DOUANE_MONTE = motif(
    "faveurfinie",
    rf"{_TAXE} (?:\w+ ){{0,6}}(?:takes? effect|kicks? in|(?:into|in) (?:force"
    rf"|effect)|entrent en vigueur|augmentent|doublent)",
)
_REMISE = (r"(?:cuts?|relief|pause|exemptions?|reductions?|suspension|truce"
           r"|delays?|reprieve)")
_REMISE_FR = (r"(?:baisse|reduction|suspension|levee|suppression|report|pause"
              r"|gel|allegement|exemption)")
DOUANE_BAISSE_VERBES = motif(
    r"(?:cuts?|lower(?:s|ed)?|reduc(?:es?|ed)|remov(?:es?|ed)|scrap(?:s|ped)?"
    r"|lift(?:s|ed)?|eas(?:es?|ed)|suspend(?:s|ed)?|paus(?:es?|ed)"
    r"|drop(?:s|ped)?|delay(?:s|ed)?|postpon(?:es?|ed)|rolls? back|rolled back"
    r"|eliminat(?:es?|ed)|slash(?:es|ed)?|waiv(?:es?|ed)|strikes? down"
    rf"|struck down|overturn(?:s|ed)?|end(?:s|ed)?) {_VISE}{_TAXE}",
    rf"exempt(?:s|ed)? (?:\w+ ){{1,6}}from (?:\w+ ){{0,3}}{_TAXE}",
    rf"(?:announc(?:es?|ed)|grants?|granted|extends?|extended|agree[sd]?(?: on"
    rf"| to)?) (?:\w+ ){{0,5}}tariff {_REMISE}",
    r"(?:sign(?:s|ed)?|reach(?:es|ed)?|agree[sd]?(?: on| to)?|seal(?:s|ed)?"
    r"|clinch(?:es|ed)?|strikes?|struck|inks?|inked|announc(?:es?|ed)"
    r"|conclud(?:es?|ed)) (?:\w+ ){0,5}trade (?:deal|agreement|pact|truce)",
    rf"(?:annonce(?:nt)?|decide(?:nt)?|accorde(?:nt)?) (?:\w+ ){{0,3}}"
    rf"{_REMISE_FR} (?:\w+ ){{0,3}}{_TAXE}",
    r"(?:leve(?:nt)?|supprime(?:nt)?|suspend(?:ent)?|redui(?:t|sent)"
    r"|baisse(?:nt)?|abaisse(?:nt)?|allege(?:nt)?|repousse(?:nt)?"
    rf"|reporte(?:nt)?|annule(?:nt)?|gele(?:nt)?) {_VISE}{_TAXE}",
    r"(?:signe(?:nt)?|conclu(?:t|ent)|trouve(?:nt)?|scelle(?:nt)?"
    r"|annonce(?:nt)?) (?:\w+ ){0,4}(?:accord commercial|treve commerciale)",
)
DOUANE_BAISSE = motif(
    rf"courts? (?:\w+ ){{0,2}}(?:strikes? down|struck down|blocks?|blocked"
    rf"|overturns?|overturned|voids?|voided) (?:\w+ ){{0,4}}{_TAXE}",
    rf"{_TAXE} (?:\w+ ){{0,5}}(?:are |were )?(?:lifted|suspended|removed"
    rf"|scrapped|struck down|suspendus|leves)",
)
# Une faveur qui prend fin : « US ends tariff exemption », « waiver expires ».
FAVEUR_FINIE = motif(
    rf"(?:end(?:s|ed)?|scrap(?:s|ped)?|revok(?:es|ed)|kill(?:s|ed)?"
    rf"|cancel(?:s|led)?|lets?|abandon(?:s|ed)?|met(?:tent)? fin a|fin de"
    rf"|supprime(?:nt)?|annule(?:nt)?|revoque(?:nt)?)"
    rf" (?:(?!talks|hopes?|debate|bid|push|discussions?)\w+ ){{0,6}}"
    rf"(?:{_ALLEGE}|{_REMISE}|tariff free|duty free)",
    rf"(?:{_ALLEGE}|pause|truce|treve|trade deal|accord commercial)"
    rf" (?:\w+ ){{0,5}}(?:expires?|expired|lapses?|lapsed|collapses?|collapsed"
    rf"|ends?|ended|falls? apart|expire(?:nt)?|prend fin)",
)
# « tariff » est aussi le prix de l'électricité, et des droits sur le whisky ou
# le blé ne disent rien d'un fabricant de téléphones.
PAS_UNE_DOUANE = motif(
    r"electricity|water|power|utilit(?:y|ies)|telecoms?|feed in|mobile|fares?"
    r"|electricite|eau|refund(?:s|ed)?|remboursements?",
    r"whiske?ys?|scotch|wines?|spirits|champagne|beer|cheese|beef|pork|meat"
    r"|poultry|dairy|fish|seafood|agri\w*|farm(?:ers?|ing)?|food|soybeans?"
    r"|wheat|rice|corn|grains?|sugar|coffee|cocoa|fruits?|tomato(?:es)?|citrus"
    r"|textiles?|shoes?|footwear|toys|furniture|lumber|timber|wood|steel"
    r"|alumini?um|copper|cars?|autos?|vehicles?|trucks?|drugs?|pharma\w*"
    r"|generics?|films?|movies?",
    r"vins?|spiritueux|bieres?|fromages?|viandes?|porc|boeuf|poissons?"
    r"|agricoles?|alimentaires?|soja|ble|riz|mais|sucre|cafe|cacao"
    r"|chaussures?|jouets|meubles|bois|acier|cuivre|voitures?|automobiles?"
    r"|vehicules?|camions?|medicaments?|pharmaceutiques?",
)
DOUANE_SUIVIE = motif(AMERIQUE, CHINE, r"american|chinese|americaine?s?"
                      r"|chinois(?:e|es)?")

# ── Les taux ────────────────────────────────────────────────────────────────

# « taux de chômage » n'est pas un taux d'intérêt, et le crédit immobilier
# n'est pas la banque centrale.
AUTRE_TAUX = motif(
    r"(?:unemployment|jobless|employment|inflation|growth|tax|exchange|birth"
    r"|crime|success|participation|vacancy|default|savings?|mortgage|loan"
    r"|credit card|rental|occupancy|approval|turnout|freight|shipping|water"
    r"|insurance|death|divorce) rates?",
    r"rates? of",
    r"taux (?:de |d )(?:chomage|croissance|change|participation|activite"
    r"|emploi|inflation|natalite|fecondite|mortalite|reussite|occupation"
    r"|remplissage|marge|imposition|tva|defaut|epargne|penetration|pauvrete"
    r"|abstention|incidence|vacance|conversion|couverture|rendement)",
)
_QUEL_TAUX = (r"(?:(?:its|the|key|main|benchmark|base|policy|deposit|interest"
              r"|lending|repo|official|overnight|short term|us|again) ){0,4}")
_UN_TAUX = rf"{_QUEL_TAUX}(?:rates?|borrowing costs)"
_SES_TAUX = (r"(?:(?!et\b|mais\b|prevision|inflation|croissance|laisse|garde"
             r"|maintien)\w+ ){0,7}taux")
TAUX_MONTENT_VERBES = motif(
    rf"(?:hik(?:es?|ed)|rais(?:es?|ed)|lift(?:s|ed)?|increas(?:es?|ed)"
    rf"|jacks? up) {_UN_TAUX}",
    r"(?:deliver(?:s|ed)?|announc(?:es|ed)) (?:\w+ ){0,5}(?:rate )?hike",
    rf"(?:releve(?:nt)?|augmente(?:nt)?|remonte(?:nt)?) {_SES_TAUX}",
    rf"(?:annonce(?:nt)?|decide(?:nt)?|procede(?:nt)? a) (?:\w+ ){{0,3}}(?:hausse"
    rf"|relevement) {_SES_TAUX}",
)
TAUX_BAISSENT_VERBES = motif(
    rf"(?:cuts?|lower(?:s|ed)?|slash(?:es|ed)?|trim(?:s|med)?"
    rf"|reduc(?:es?|ed)) {_UN_TAUX}",
    r"(?:deliver(?:s|ed)?|announc(?:es|ed)) (?:\w+ ){0,5}(?:rate )?cut",
    rf"(?:abaisse(?:nt)?|baisse(?:nt)?|redui(?:t|sent)|diminue(?:nt)?) {_SES_TAUX}",
    rf"(?:annonce(?:nt)?|decide(?:nt)?|procede(?:nt)? a) (?:\w+ ){{0,3}}(?:baisse"
    rf"|reduction) {_SES_TAUX}",
)
# « The Fed's rate hike hits your mortgage » : c'est fait. « Another Fed rate
# hike is back in play » : non.
_SA = rf"{BANQUE} s (?!next |likely |planned |expected )(?:\w+ ){{0,4}}"
_UN_CYCLE = (r"(?! (?:path|cycle|campaign|odds|bets|outlook|timeline|calculus"
             r"|dilemma|regime))")
TAUX_MONTENT = motif(rf"{_SA}rate (?:hike|increase){_UN_CYCLE}",
                     rf"rate (?:hike|increase) (?:by|from) (?:the )?{BANQUE}")
TAUX_BAISSENT = motif(rf"{_SA}rate (?:cut|reduction){_UN_CYCLE}",
                      rf"rate (?:cut|reduction) (?:by|from) (?:the )?{BANQUE}")
# Une décision qui s'éloigne, un cycle qui finit : l'effet va à l'envers de ce
# que disent les mots « hausse » et « baisse ». On ne le devine pas.
TAUX_EN_SUSPENS = motif(
    r"(?:(?:end|pause|delay|halt|skip|stop|slow|hold|dash|dampen|cool|dim|pare"
    r"|trim|finish|postpone)(?:s|es|d|ed|ped|ding|ping|ing)?(?: off)?"
    r"|(?:scal|push|roll|dial|walk)(?:e|es|ed|s|ing)? back|wind(?:s|ing)? down)"
    r" (?:\w+ ){0,5}(?:rate )?(?:hikes?|cuts?|hiking|cutting)",
    r"end (?:of|to) (?:\w+ ){0,4}(?:hikes?|cuts?|hiking|cutting)",
    r"rate (?:hikes?|cuts?) (?:\w+ ){0,4}(?:fad\w+|eas\w+|reced\w+|dim\w*|wan\w+"
    r"|evaporat\w+|decreas\w+|shr[iau]nk\w*|off the table)",
    r"(?:met(?:tent)? fin a|suspend(?:ent)?|repousse(?:nt)?|fin (?:de|du|des))"
    r" (?:\w+ ){0,6}taux",
)
TAUX_INCHANGES = motif(
    rf"(?:holds?|held|holding|keeps?|kept|leaves?|left) {_UN_TAUX}",
    r"rates? (?:steady|unchanged|on hold)", r"(?:on hold|stays? put)",
    r"(?:laisse(?:nt)?|maintien(?:t|nent)|garde(?:nt)?) (?:\w+ ){0,4}taux",
    r"taux (?:\w+ ){0,2}inchanges?",
)

# Une hausse ou une baisse dont on parle, décidée ou non. Quand l'inflation va
# dans l'autre sens, le titre dit deux choses.
PARLE_DE_HAUSSE = motif(
    r"(?:rate )?hik(?:es?|ed|ing)", r"higher (?:interest )?rates",
    r"rais(?:es?|ed|ing) (?:\w+ ){0,3}rates?", r"rates? (?:\w+ ){0,1}higher",
    r"(?:hausses?|relevements?|remontee) (?:\w+ ){0,3}taux",
    r"(?:relever?|releve(?:nt)?|augmenter?|remonter?) (?:\w+ ){0,4}taux")
PARLE_DE_BAISSE = motif(
    r"(?:rate )?cut(?:s|ting)?", r"lower (?:interest )?rates",
    r"lower(?:s|ed|ing)? (?:\w+ ){0,3}rates?",
    r"(?:baisses?|detente|reduction|assouplissement) (?:\w+ ){0,3}taux",
    r"(?:baisser?|abaisser?|abaisse(?:nt)?|reduire) (?:\w+ ){0,4}taux")

# ── Le pétrole ──────────────────────────────────────────────────────────────

# Le pétrole qui se vend, et celui qu'on produit : quand la PRODUCTION baisse,
# le PRIX a plutôt tendance à monter. Ne pas les séparer lisait « Russia to
# cut oil output » comme une baisse du baril.
OFFRE = motif(
    r"(?:crude )?(?:oil|crude) (?:output|production|exports?|suppl(?:y|ies)"
    r"|shipments?|flows?)",
    r"(?:production|exportations?|offre|livraisons?)(?: \w+){0,2}"
    r" (?:de|du|d) (?:petrole|brut)",
)
PAS_LE_PRIX = motif(
    r"(?:crude oil|oil|crude|petroleum|brent|wti)(?: prices?| price)? (?:and gas )?"
    r"(?:marketing|compan(?:y|ies)|firms?|giants?|majors?|stocks?|shares?"
    r"|stockpiles?|inventor(?:y|ies)|tankers?|ships?|workers?|fields?"
    r"|refiner(?:y|ies)|refining|trade|traders?|markets?|blockade|sector|spills?"
    r"|drilling|industry|deals?|embargo|sanctions|imports?|facilit(?:y|ies)"
    r"|sites?|depots?|terminals?|pipelines?|revenues?|profits?|earnings"
    r"|minist(?:er|ry)|rigs?|wells?|producers?|importers?|exporters?|buyers?"
    r"|purchasers?|caps?|demand|consumption|forecasts?|outlook|targets?"
    r"|estimates?|reserves?|coke|patch|jobs|services?|barrels?|freight|shock"
    r"|crisis|bills?|infrastructure|assets|projects?|waivers?|exemptions?"
    r"|cargo(?:es)?|hub|ports?|theft|money|cut|draw|build|transfers?|sellers?"
    r"|routes?|strikes?|attacks?|diplomacy|chokepoints?|capacity|licen[cs]es?"
    r"|smuggling|lifeline|sales|leaks?|slicks?)",
    r"(?:olive|palm|cooking|fish|seed|sunflower|essential|snake|vegetable"
    r"|soybean|heating|fuel|cod liver) oil",
    r"(?:strategic|us) petroleum reserves?", r"brut(?:e|es|aux|ale)",
    r"(?:stocks?|reserves?|importations?|demande|raffineries?|compagnies?"
    r"|gisements?|champs|chocs?|sanctions|embargo)(?: \w+){0,3} (?:de|du|d|sur le)"
    r" (?:petrole|brut)", r"huiles?",
)
BARIL = re.compile(
    r"\b(?:(?:prices?|cost|prix|cours) (?:of|du) (?:a |the )?(?:barrel of |baril de )?)?"
    r"(?:oil|crude|brent|wti|petroleum|petrole|barils?|brut|or noir)"
    r"(?: (?:oil|crude|prices?|futures?|benchmarks?|s price))*\b"
)
# « US waives sanctions on Russian oil for 30 days » parle des sanctions. Le
# pétrole n'y est qu'un complément : ce n'est pas de son cours qu'il s'agit.
VISE_LE_PETROLE = re.compile(
    r"\b(?:sanctions?|bans?|embargo|waivers?|exemptions?|relief|tariffs?|curbs?"
    r"|restrictions?|strikes?|attacks?|raids?|interdiction|frappes?|attaques?)"
    r" (?:\w+ ){0,2}(?:on|against|for|sur|contre|du) (?:\w+ ){0,3}$")
OFFRE_BAISSE_VERBES = motif(
    r"(?:cuts?|slash(?:es|ed)?|halt(?:s|ed)?|curb(?:s|ed)?|reduc(?:es?|ed)"
    r"|disrupt(?:s|ed)?|crush(?:es|ed)?|chok(?:es|ed)|redui(?:t|sent)"
    r"|coupe(?:nt)?|suspend(?:s|ed|ent)?|stoppe(?:nt)?) (?:\w+ ){0,4}offrepetrole",
)
OFFRE_BAISSE = motif(
    r"offrepetrole (?:\w+ ){0,2}(?:halted|disrupted|curbed|crushed|falls?|fell"
    r"|drops?|dropped|plung(?:es?|ed)|slumps?|baisse(?:nt)?|recule(?:nt)?"
    r"|chute(?:nt)?)",
)
OFFRE_MONTE_VERBES = motif(
    r"(?:boost(?:s|ed)?|rais(?:es?|ed)|increas(?:es?|ed)|hik(?:es?|ed)"
    r"|resum(?:es?|ed)|restor(?:es?|ed)|augmente(?:nt)?|releve(?:nt)?"
    r"|repren(?:d|nent)) (?:\w+ ){0,4}offrepetrole",
)
OFFRE_MONTE = motif(
    r"offrepetrole (?:\w+ ){0,2}(?:rises?|rose|jumps?|resum(?:es?|ed)|recover"
    r"(?:s|ed)?|rebound(?:s|ed)?|augmente(?:nt)?|repren(?:d|nent))",
)

# ── Les prix, la croissance, l'emploi ───────────────────────────────────────

INFLATION = re.compile(
    r"\b(?:(?:inflation|cpi|pce)(?: (?:rate|measure|gauge|index|pce))*"
    r"|consumer prices|hausse des prix|prix a la consommation)\b"
)
_CIBLE = r"(?:\w+ ){0,4}(?:target|goal|objectif|cible)"
AU_DESSUS_DE_LA_CIBLE = motif(rf"(?:above|exceeds) {_CIBLE}",
                              rf"au dessus {_CIBLE}")
SOUS_LA_CIBLE = motif(rf"below {_CIBLE}", rf"(?:sous|en dessous) {_CIBLE}")
ACTIVITE = re.compile(
    r"\b(?:gdp|pib|economic growth|economy|croissance|economie)"
    r"(?: (?:growth|economique|mondiale))*\b"
)
CONTRACTION = motif(r"contract(?:s|ed|ion)|se contractent?|contraction")
# « Fed cuts rates to boost growth » n'abaisse aucune prévision de croissance.
_PREVISION = (r"(?:(?:its|us|global|world|china|china s|german|euro ?zone|french|uk"
              r"|economic|annual|\d+|sa|ses|la|les|leur|leurs|le|de|du) ){0,4}")
_CROISSANCE = r"(?:gdp|growth|croissance|pib)"
_CHIFFREE = (rf"(?:{_PREVISION}{_CROISSANCE} (?:forecasts?|outlook|estimates?"
             rf"|projections?|targets?)|{_PREVISION}(?:previsions?|objectifs?|estimations?)"
             rf" {_PREVISION}{_CROISSANCE})")
# Une prévision chiffrée est une annonce, pas un doute : on la range à part
# avant de chercher les mots du doute, dont « forecast » fait partie.
PREVISION_DE_CROISSANCE = motif(_CHIFFREE)
RECESSION = motif(
    r"(?:enter(?:s|ed)?|falls? into|fell into|slips? into|slipped into"
    r"|slides? into|tips? into|plunges? into|is in|now in|entre(?:nt)? en"
    r"|tombe(?:nt)? en|bascule(?:nt)? (?:en|dans la)|plonge(?:nt)? (?:en|dans la)"
    r"|est en|sont en) (?:\w+ ){0,3}recession",
    r"(?:cuts?|lower(?:s|ed)?|slash(?:es|ed)?|trims?|abaisse(?:nt)?|redui(?:t|sent)"
    r"|revise(?:nt)? a la baisse) previsionpib",
)
REPRISE = motif(
    r"(?:rais(?:es?|ed)|lift(?:s|ed)?|upgrad(?:es|ed)|releve(?:nt)?"
    r"|revise(?:nt)? a la hausse) previsionpib",
    r"(?:exit(?:s|ed)?|sort(?:ent)? de) (?:\w+ ){0,2}recession",
)
CHOMAGE = re.compile(
    r"\b(?:unemployment(?: rate)?|jobless (?:rate|claims)|(?:taux de )?chomage"
    r"|demandeurs? d emploi)\b"
)
EMBAUCHES = re.compile(
    r"\b(?:(?:nonfarm )?payrolls?|hiring|job growth|creations? d emplois?)\b"
)
LICENCIEMENTS_VERBES = motif(
    r"(?:loses?|lost|sheds?|cuts?|detrui(?:t|sent)|ont detruit|a detruit"
    r"|supprime(?:nt)?) (?:\w+ ){0,4}(?:jobs|emplois)",
)
LICENCIEMENTS = motif(r"(?:jobs|emplois) (?:lost|cut|shed|detruits|supprimes)")
PARLE_DE_LICENCIEMENTS = motif(
    r"job (?:cuts|losses)|layoffs|licenciements"
    r"|(?:suppressions?|destructions?|pertes?) d emplois?")
CREATIONS_VERBES = motif(
    r"(?:adds?|added|creates?|created|cree(?:nt)?) (?:\w+ ){0,4}(?:jobs|emplois)",
)
CREATIONS = motif(r"(?:jobs|emplois) (?:added|created|crees)")
# Un chiffre ne compte que pour une économie qui pèse sur nos marchés. « Angola
# cuts main interest rate as inflation slows » n'explique pas le cours d'Apple.
GRANDE_ECONOMIE = motif(
    AMERIQUE, CHINE, EUROPE, BANQUE,
    r"euro ?zone|euro area|zone euro|germany|german|france|french|uk|britain"
    r"|british|japan|japanese|american|chinese|european",
    r"allemagne|allemande?|francaise?|royaume uni|britannique|japon"
    r"|japonaise?|americaine?|chinoise?|europeenne?",
)

# Les pays dont le chiffre fait la marge des banques cotées chez eux, et d'elles
# seules : « UK inflation falls » ne dit rien de JPMorgan.
PAYS = {
    "ROYAUME-UNI": motif(r"uk|britain|british", r"royaume uni|britanniques?"),
    "UE": motif(r"germany|german|france|french|italy|italian|spain|spanish",
                r"allemagne|allemande?|francaise?|francais|italie|italien(?:ne)?"
                r"|espagne|espagnole?"),
}

# Le chiffre d'un autre pays, même quand le titre cite aussi l'Amérique : « US
# yields, rising inflation may push RBI towards rate hike ».
AILLEURS = motif(
    r"india|indian|rbi|brazil\w*|turk\w+|argentin\w+|pakistan\w*|bangladesh"
    r"|sri lanka|nigeria\w*|ghana\w*|kenya\w*|angola|egypt\w*|south africa\w*"
    r"|mexic\w+|banxico|indonesia\w*|philippin\w+|malaysia\w*|thai\w*|vietnam\w*"
    r"|korea\w*|australia\w*|rba|new zealand|rbnz|canad\w+|boc|swiss|switzerland"
    r"|snb|swed\w+|norw\w+|poland|polish|hungar\w+|czech|romania\w*|russia\w*"
    r"|israel\w*|iran\w*|saudi|chile\w*|colombia\w*|peru\w*|uganda|zambia",
    r"inde|bresil\w*|turquie|turc\w*|argentine|nigeria|egypte|afrique|mexique"
    r"|coree|australie|suisse|suede|norvege|pologne|hongrie|roumanie|russie"
    r"|russe|maroc\w*|algeri\w*|tunisi\w*|senegal\w*")

# ── Le cours de l'actif lui-même ────────────────────────────────────────────

# Quand le titre dit où va l'or, une banque ou une compagnie aérienne, c'est un
# fait. Le mécanisme n'est qu'une hypothèse, et ne doit pas dire l'inverse.
# « US oil stocks fall » : là, ce sont les réserves de brut.
_ACTIONS = r"(?:stocks|shares|sector)"
COURS_DU_PANIER: dict[str, re.Pattern] = {
    "OR": motif(r"(?:spot |comex )?gold(?: (?:prices?|futures?))?|bullion",
                r"(?:(?:cours|prix) de )?l or"),
    "ENERGIE": motif(rf"(?:energy|(?<!us )(?<!crude )(?<!fuel )oil) (?:{_ACTIONS}|majors|giants)",
                     r"valeurs petrolieres|petrolieres"),
    "TRANSPORT": motif(rf"airlines?(?: {_ACTIONS})?|shipping {_ACTIONS}",
                       r"(?:compagnies|valeurs) aeriennes|transporteurs"),
    "BANQUES": motif(rf"(?:bank|banking|lender) {_ACTIONS}|banks|lenders",
                     r"(?:valeurs |actions )?bancaires|les banques"),
    "TECH": motif(rf"(?:tech|technology|chip) {_ACTIONS}|nasdaq(?: 100)?"
                  r"|chipmakers|big tech", r"(?:valeurs|actions) tech\w*"),
    "IMMOBILIER": motif(rf"(?:real estate|property) {_ACTIONS}|reits"
                        r"|homebuilders", r"foncieres"),
}
COURS_DU_PANIER["PETROLE"] = COURS_DU_PANIER["ENERGIE"]

# « Apple increases iPhone prices », « airlines increase fares » : le verbe a un
# complément, ce n'est pas l'action qui monte. Quand le titre ne dit pas
# « action », on ne garde que ce qui peut suivre un cours : la fin de la phrase,
# un chiffre, ou un mot de liaison.
UNE_ACTION = motif(r"shares?|stocks?|nasdaq", r"actions?|valeurs?")
SUIT_UN_COURS = re.compile(
    r"\s*(?:$|\d|(?:on|in|at|to|from|ahead|by|since|for|with|when|sharply|again|today"
    r"|nearly|over|more|further|than|during|and|or|lower|higher|slightly|under|below"
    r"|above|pct|de|sur|grace|dans|a|au|aux|et|avec|pour|en|nettement|fortement"
    r"|legerement)\b)")

# Le nom d'une entreprise dans un titre, pour lire son propre cours. Seulement
# ceux qu'on ne peut pas confondre : « Orange », « Total » ou « Gap » seraient
# trouvés partout.
NOMS: dict[str, str] = {
    "XOM": "exxon(?: ?mobil)?", "CVX": "chevron", "COP": "conocophillips",
    "OXY": "occidental(?: petroleum)?", "SLB": "slb|schlumberger",
    "HAL": "halliburton", "SHEL.L": "shell", "BP.L": "bp",
    "TTE.PA": "total ?energies", "ENI.MI": "eni", "EQNR.OL": "equinor",
    "ENGI.PA": "engie", "RWE.DE": "rwe", "EOAN.DE": "e on",
    # Pas « gas prices » seul : aux États-Unis, c'est l'essence.
    "NG=F": "natural gas(?: (?:prices?|futures?))*|(?:european|dutch|ttf) gas(?: (?:prices?|futures?))+"
            "|(?:prix|cours) du gaz(?: (?:naturel|europeen))?|gaz (?:naturel|europeen)",
    "SI=F": "silver(?: (?:prices?|futures?))*|(?:prix|cours) de l argent",
    "NEM": "newmont", "GOLD": "barrick(?: (?:gold|mining))?", "AEM": "agnico(?: eagle)?",
    "DAL": "delta(?: air(?: ?lines)?)?", "UAL": "united airlines",
    "AAL": "american airlines", "LUV": "southwest(?: airlines)?",
    "AF.PA": "air france(?: klm)?", "LHA.DE": "lufthansa",
    "IAG.L": "iag|british airways", "RYA.IR": "ryanair", "FDX": "fedex",
    "UPS": "united parcel service", "MAERSK-B.CO": "maersk",
    "DPW.DE": "dhl|deutsche post", "ZIM": "zim", "MATX": "matson",
    "JPM": "jp ?morgan(?: chase)?", "BAC": "bank of america|bofa",
    "C": "citi(?:group)?", "WFC": "wells fargo", "GS": "goldman(?: sachs)?",
    "MS": "morgan stanley", "BNP.PA": "bnp(?: paribas)?",
    "ACA.PA": "credit agricole", "GLE.PA": "societe generale|socgen",
    "DBK.DE": "deutsche bank", "HSBA.L": "hsbc", "BARC.L": "barclays",
    "SAN.MC": "(?:banco )?santander", "UCG.MI": "unicredit",
    "ISP.MI": "intesa(?: sanpaolo)?", "UBSG.SW": "ubs",
    "AAPL": "apple", "MSFT": "microsoft", "NVDA": "nvidia",
    "GOOGL": "alphabet|google", "AMZN": "amazon", "META": "meta(?: platforms)?",
    "AMD": "amd", "INTC": "intel", "AVGO": "broadcom",
    "TSM": "tsmc|taiwan semiconductor", "ASML.AS": "asml", "SAP.DE": "sap",
    "IFX.DE": "infineon", "STMPA.PA": "stmicro(?:electronics)?",
    "CAP.PA": "capgemini", "PLD": "prologis", "AMT": "american tower",
    "SPG": "simon property", "O": "realty income", "VNA.DE": "vonovia",
    "URW.PA": "unibail(?: rodamco)?(?: westfield)?", "LI.PA": "klepierre",
    "GFC.PA": "gecina", "COV.PA": "covivio", "ICAD.PA": "icade", "CARM.PA": "carmila", "ALTA.PA": "altarea",
    "MAU.PA": r"maurel (?:\S+ )?prom",
}
