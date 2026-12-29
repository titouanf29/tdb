"""Les textes tout prêts des vidéos courtes : ce que l'on dit, ce que l'on filme, ce que l'on écrit dessous.

Ils servent quand aucune IA ne répond, et ils partent sous le nom du site : pas de promesse, pas de conseil,
rien que l'image ne montre pas. L'exemple demande de regarder ; il n'annonce jamais ce que le prix va faire.
"""
from __future__ import annotations

import re

from .planche_sujets import sujet

ADRESSE = "captentdb.fr"
PAS_UN_CONSEIL = "Pour apprendre, ce n'est pas un conseil en investissement."
FIN = f"Pour t'entraîner sans argent réel, avec 10 000 € fictifs et des leçons claires : {ADRESSE}. Le lien est en bio."

# Les parties d'un texte, dans l'ordre, et leurs secondes : 45 en tout.
PARTIES = (("ACCROCHE", 4), ("PROBLÈME", 5), ("DÉFINITION", 9), ("COMMENT", 12), ("EXEMPLE", 9), ("FIN", 6))

# sujet : (accroche, problème, définition, comment, exemple, la page qui l'explique). La page s'ouvre sans compte.
_TEXTES: dict[str, tuple[str, str, str, str, str, str]] = {
    "RSI": (
        "Tu regardes le RSI sans savoir ce qu'il dit vraiment ?",
        "On lit souvent : au-dessus de 70, ça va baisser. Ce n'est pas si simple.",
        "Le RSI va de 0 à 100. Il compare la force des hausses et celle des baisses sur les 14 dernières bougies.",
        "Au-dessus de 70, les hausses dominent. En dessous de 30, ce sont les baisses. Dans une forte tendance, il peut y rester longtemps.",
        "Sur ce graphique, cherche un passage sous 30, puis regarde la suite. Parfois le prix remonte, parfois non.",
        "lecon/4"),
    "MACD": (
        "Le MACD donne souvent de faux signaux. Voici pourquoi.",
        "Beaucoup réagissent à chaque croisement. Quand le prix n'a pas de direction, les lignes se croisent sans arrêt.",
        "Le MACD mesure l'écart entre deux moyennes du prix : une rapide, sur 12 bougies, et une lente, sur 26.",
        "Quand il passe au-dessus de sa ligne de signal, l'élan est plutôt à la hausse. Quand il passe dessous, plutôt à la baisse.",
        "Sur ce graphique, compte les croisements, puis regarde combien ont été suivis d'un vrai mouvement.",
        "lecon/8"),
    "EMA": (
        "Une seule ligne peut t'aider à lire la tendance.",
        "Le prix bouge dans tous les sens. On ne sait plus s'il monte ou s'il baisse.",
        "Une moyenne mobile fait la moyenne des derniers prix. L'EMA donne plus de poids aux plus récents.",
        "Prix au-dessus : tendance plutôt à la hausse. Prix dessous : plutôt à la baisse. Elle suit le prix, elle ne le devance pas.",
        "Sur ce graphique, regarde les fois où le prix traverse la ligne. Certaines lancent un mouvement, d'autres non.",
        "lecon/6"),
    "Bollinger Bands": (
        "Ces deux lignes autour du prix, à quoi servent-elles ?",
        "On croit souvent que toucher la bande du haut annonce une baisse. Ce n'est pas si simple.",
        "Les bandes de Bollinger entourent la moyenne des 20 dernières bougies. Elles s'écartent quand le prix s'agite, et se resserrent quand il est calme.",
        "Des bandes serrées disent que le marché est calme. Elles ne disent ni quand il bougera, ni dans quel sens.",
        "Sur ce graphique, repère un endroit où les bandes se resserrent, puis regarde la suite.",
        "lecon/9"),
    "Volume": (
        "Le prix monte. Mais combien d'échanges y a-t-il derrière ?",
        "On regarde le prix, et on oublie les barres du bas.",
        "Le volume compte ce qui s'est échangé pendant chaque bougie.",
        "Beaucoup de volume : le mouvement a réuni du monde. Peu de volume : il tient à moins d'échanges. Il ne dit pas la suite.",
        "Sur ce graphique, cherche la barre la plus haute, puis regarde ce que le prix a fait ce jour-là.",
        "lecon/37"),
    "Stochastique": (
        "Le prix est-il en haut ou en bas de ses derniers jours ?",
        "On confond souvent le stochastique et le RSI.",
        "Le stochastique, de 0 à 100, situe le prix entre le plus bas et le plus haut des 14 dernières bougies.",
        "Au-dessus de 80, le prix est près du haut. En dessous de 20, près du bas. Dans une forte tendance, il peut y rester longtemps.",
        "Sur ce graphique, cherche un passage sous 20, puis regarde la suite. Parfois le prix remonte, parfois non.",
        "cours"),
    "ATR": (
        "De combien un prix bouge-t-il, un jour ordinaire ?",
        "On place souvent son stop au hasard, trop près du prix.",
        "L'ATR donne l'ampleur moyenne des 14 dernières bougies, dans la même unité que le prix.",
        "Un stop plus proche que cette ampleur peut être touché par un mouvement ordinaire. L'ATR ne dit pas dans quel sens le prix ira.",
        "Sur ce graphique, compare l'ATR aux grandes bougies : il monte quand le marché s'agite.",
        "lecon/7"),
    "Ichimoku": (
        "Ce nuage sur le graphique fait peur. Il se lit pourtant en une phrase.",
        "Ichimoku a cinq lignes, et on veut tout lire d'un coup.",
        "Son nuage est tracé à partir de plus hauts et de plus bas passés, puis décalé de 26 bougies vers la droite.",
        "Prix au-dessus du nuage : tendance plutôt à la hausse. Prix dessous : plutôt à la baisse. Prix dedans : pas de direction claire.",
        "Sur ce graphique, regarde les fois où le prix traverse le nuage, et ce qui a suivi.",
        "cours"),
    "Support & Résistance": (
        "Pourquoi le prix s'arrête-t-il plusieurs fois au même endroit ?",
        "On trace souvent une ligne très précise. Un niveau est plutôt une zone.",
        "Un support est une zone où le prix a déjà cessé de baisser. Une résistance, une zone où il a déjà cessé de monter.",
        "Plus une zone a arrêté le prix, plus elle est regardée. Cela ne l'empêche pas de céder un jour.",
        "Sur ce graphique, compte les fois où le prix s'est arrêté près de la ligne.",
        "lecon/33"),
    "Chandelier Japonais": (
        "Une bougie raconte quatre prix. Sais-tu lesquels ?",
        "On apprend des dizaines de figures avant de savoir lire une seule bougie.",
        "Une bougie montre l'ouverture, la clôture, le plus haut et le plus bas.",
        "Le corps va de l'ouverture à la clôture. Les mèches montrent jusqu'où le prix est allé. Une bougie verte a fini plus haut qu'elle n'a commencé.",
        "Sur ce graphique, choisis une bougie et retrouve ses quatre prix.",
        "lecon/3"),
    "Tendance": (
        "Comment voir si un prix monte vraiment ?",
        "On juge sur les deux dernières bougies, et on se trompe de sens.",
        "Dans une tendance à la hausse, les sommets et les creux sont de plus en plus hauts. À la baisse, c'est l'inverse.",
        "Regarde d'abord une durée longue, puis une plus courte. Une tendance peut s'arrêter sans prévenir.",
        "Sur ce graphique, relie les creux entre eux. Est-ce qu'ils montent ?",
        "lecon/28"),
    "Risk Management": (
        "Avant de chercher à gagner, combien acceptes-tu de perdre ?",
        "Beaucoup choisissent d'abord combien ils veulent gagner.",
        "Gérer son risque, c'est fixer avant d'entrer la somme que l'on accepte de perdre.",
        "Avec 10 000 € fictifs et 1 % de risque, on accepte de perdre 100 €. Si le stop est 5 € sous le prix d'entrée, cela fait 20 actions.",
        "Sur cette image, regarde la distance entre l'entrée et le stop : c'est elle qui fixe la quantité.",
        "lecon/19"),
    "Take Profit / Stop Loss": (
        "Sais-tu où tu sortiras, avant d'entrer ?",
        "On décide souvent de sortir sur le moment, sous le coup de l'émotion.",
        "Le stop ferme la position si le prix va trop loin contre toi. L'objectif la ferme quand il est atteint.",
        "Si l'objectif est deux fois plus loin que le stop, il faut l'atteindre plus d'une fois sur trois pour ne pas perdre, avant les frais.",
        "Sur cette image, compare les deux distances : celle du stop et celle de l'objectif.",
        "lecon/14"),
    "Scalping": (
        "Le scalping, c'est quoi, et pourquoi est-ce si difficile ?",
        "On montre surtout les gains. Les frais, eux, se paient à chaque fois.",
        "Le scalping, c'est garder une position quelques secondes ou quelques minutes.",
        "Chaque aller-retour coûte des frais et demande toute ton attention. C'est l'un des styles les plus durs pour débuter.",
        "Sur ce graphique, une bougie dure cinq minutes. Regarde combien le prix bouge peu, et pense aux frais.",
        "lecon/16"),
    "Swing Trading": (
        "Pas le temps de rester devant l'écran ? Le swing trading se compte en jours.",
        "On croit qu'il faut regarder les prix toute la journée.",
        "Le swing trading, c'est garder une position de quelques jours à quelques semaines.",
        "On lit surtout des bougies d'une journée. Mais la position reste ouverte la nuit, et une nouvelle peut faire sauter le prix.",
        "Sur ce graphique, repère un mouvement de plusieurs jours, du creux au sommet.",
        "lecon/24"),
    "Day Trading": (
        "Le day trading tient en une règle : tout est fermé le soir.",
        "On le présente souvent comme un revenu facile. Il ne l'est pas.",
        "Le day trading, c'est ouvrir et fermer ses positions dans la même journée.",
        "On évite les surprises de la nuit. Mais on paie des frais plus souvent, et il faut du temps devant l'écran.",
        "Sur ce graphique, une bougie dure un quart d'heure. Compte les fois où le prix change de sens.",
        "lecon/12"),
}


def _tenir(texte: str) -> str:
    """Un signe ou une unité ne passe pas seul à la ligne ; l'apostrophe est la bonne."""
    texte = re.sub(r" ([:;?!»%€])", "\u00a0\\1", texte.replace("'", "’")).replace("« ", "«\u00a0")
    return re.sub(r"(\d) (?=\d{3}(?!\d))", "\\1\u202f", texte)


def _parties(nom: str) -> tuple[str, str, str, str, str, str]:
    """Un sujet tapé à la main garde la trame : ce qu'il reste à écrire est dit, rien n'est inventé."""
    return _TEXTES.get(nom) or (
        f"{nom} : on en entend parler partout. Mais qu'est-ce que c'est ?",
        "(À compléter : l'erreur que l'on fait souvent.)",
        "(À compléter : ce que c'est, en une phrase simple.)",
        "(À compléter : comment on le lit, et ce qu'il ne dit pas.)",
        "(À compléter : ce qu'il faut regarder sur l'image.)",
        "cours")


def modele(nom: str) -> dict:
    """Le texte d'une vidéo de 45 secondes et ses trois légendes, sans IA."""
    *dits, page = _parties(nom)
    titre, mot = sujet(nom)[0], re.sub(r"[^a-z0-9à-ÿ]", "", nom.lower().replace("&", "et"))
    fin = _tenir(FIN)
    legende = _tenir(f"{titre} La réponse en 45 secondes." if titre.endswith("?") else f"{titre}, en 45 secondes.")
    note = _tenir(PAS_UN_CONSEIL)
    mots = ["trading", mot, "bourse", "apprendre", "debutant", "captentdb"]
    return {
        "hook": _tenir(dits[0]),
        "script": "\n\n".join(f"[{partie}]\n{texte}" for (partie, _), texte in zip(PARTIES, [*map(_tenir, dits), fin])),
        "cta": fin,
        "hashtags_tiktok": [f"#{m}" for m in mots],
        "hashtags_youtube": mots,
        "hashtags_instagram": [f"#{m}" for m in mots],
        "description_tiktok": f"{legende}\n{note}\n\n{' '.join(f'#{m}' for m in mots)}",
        "description_youtube": f"{legende}\nLa page : {ADRESSE}/{page}\n{note}".replace(" :", "\u00a0:"),
        "description_instagram": f"{legende} Le lien est en bio.\n{note}\n\n{' '.join(f'#{m}' for m in mots)}",
        "site_page_url": f"/{page}",
    }


def guide(nom: str) -> dict:
    """Quoi filmer, plan par plan : les écrans du site et l'image de l'outil, dans l'ordre du texte."""
    page = _parties(nom)[-1]
    quoi = (
        ("Votre visage, ou l'image du sujet en plein écran.", "Dites l'accroche tout de suite, sans bonjour."),
        ("La page Marchés du site, puis la fiche d'un actif connu.", "Un geste lent, au pouce. Choisissez un nom que tout le monde connaît."),
        ("L'image du sujet, fixe.", "Elle se dessine dans la carte « Graphique », avec de vrais prix."),
        ("La même image, animée.", "Choisissez « Animé » dans la carte « Graphique »."),
        ("L'image encore : montrez du doigt ce que le texte demande de regarder.", "Dites ce que l'on voit, jamais ce que le prix va faire."),
        (f"La page {ADRESSE}/{page}, puis le logo.", "Laissez l'adresse à l'écran deux secondes."),
    )
    return {
        "concept": _tenir(f"{sujet(nom)[0]}, avec les écrans du site"),
        "duree_totale": f"{sum(s for _, s in PARTIES)} secondes",
        "plans": [{"n": i, "duree": f"{s}\u00a0s", "type": partie.lower(), "action": _tenir(action), "conseil": _tenir(conseil)}
                  for i, ((partie, s), (action, conseil)) in enumerate(zip(PARTIES, quoi), 1)],
        "apps": ["CaptenTDB", "Un outil de montage, CapCut par exemple"],
        "equipement": ["Un téléphone, tenu droit", "Une lumière douce, une fenêtre suffit", "Un micro, si vous en avez un"],
        "ambiance": "Calme et claire. La musique reste moins forte que la voix.",
        "tips": [_tenir(x) for x in (
            "Vérifiez chaque chiffre à l'écran avant de publier.",
            "Ajoutez les sous-titres du dossier : la vidéo se comprend alors sans le son.",
            f"Gardez la phrase « {PAS_UN_CONSEIL} » dans la description.")],
    }


def consigne(nom: str) -> tuple[str, str]:
    """Ce que l'on demande à l'IA : la même trame, et les mêmes interdits."""
    trame = "\n".join(f"[{p}] {s} secondes" for p, s in PARTIES)
    return (
        "Tu écris des vidéos courtes pour un site français qui apprend la bourse. Réponds uniquement en JSON valide.",
        f"Écris le texte d'une vidéo de 45 secondes sur : {nom}.\n\n"
        f"Les parties, dans cet ordre, chacune sous son nom entre crochets :\n{trame}\n\n"
        "Règles :\n"
        "- Des phrases courtes et simples, en français, en tutoyant. Pas de mot anglais quand un mot français existe.\n"
        "- Aucune promesse de gain, aucun conseil d'acheter ou de vendre, aucun « signal idéal ».\n"
        "- Dis aussi ce que l'outil ne dit pas : personne ne connaît la suite.\n"
        "- Aucun chiffre que tu ne peux pas vérifier. Pas d'emoji, pas de tiret long.\n"
        "- L'exemple demande de regarder l'image ; il n'invente pas ce qu'elle montre.\n"
        f"- La fin cite {ADRESSE} et dit que le lien est en bio.\n"
        f"- Chaque description se termine par : {PAS_UN_CONSEIL}\n\n"
        "Champs du JSON : hook (l'accroche), script (le texte avec les noms des parties), cta (la fin), "
        "description_tiktok, description_youtube, description_instagram, "
        "hashtags_tiktok (liste), hashtags_youtube (liste), hashtags_instagram (liste).")


_IMAGETTES = re.compile("[\U0001F000-\U0001FAFF\u2300-\u23FF\u2600-\u27BF\u25B6\uFE0F]\\s?")


def relire(ecrit: dict, nom: str) -> dict:
    """Ce que l'IA a écrit, sans emoji ni tiret long, avec l'adresse du site à la fin ; un champ vide reprend le modèle."""
    def propre(x):
        if isinstance(x, list):
            return [propre(v) for v in x]
        return re.sub(r"\s*\u2014\s*", ", ", _IMAGETTES.sub("", x)).strip() if isinstance(x, str) else x
    rendu = {}
    for k, v in modele(nom).items():
        x = propre(ecrit.get(k))
        rendu[k] = x if x and type(x) is type(v) else v
    if ADRESSE not in rendu["cta"]:
        rendu["cta"] = _tenir(FIN)
    return rendu


def legende(texte: str, mots: list[str]) -> str:
    """La légende, suivie des mots-clés qu'elle ne porte pas encore."""
    reste = [m for m in mots if m not in texte]
    return texte + ("\n\n" + " ".join(reste) if reste else "")


def durees() -> str:
    """« Accroche : 0:00 à 0:04 », une ligne par partie."""
    lignes, t = [], 0
    for partie, s in PARTIES:
        lignes.append(f"{partie.capitalize()} : 0:{t:02d} à 0:{t + s:02d}")
        t += s
    return "\n".join(lignes)


def mots_a_dire(script: str) -> list[str]:
    """Les mots des sous-titres : sans le nom des parties, et jamais un « ? » ou un « : » tout seul."""
    texte = re.sub(r"\[[^\]\n]*\]", " ", script).replace('"', " ")
    texte = re.sub(r"[ \u00a0\u202f]([:;?!»%€])", "\u00a0\\1", texte).replace("« ", "«\u00a0")
    return [m for m in re.split(r"[ \t\r\n]+", texte) if m]


def lisez_moi(nom: str) -> str:
    return _tenir(
        f"{sujet(nom)[0].upper()} : FAIRE LA VIDÉO\n\n"
        "1. La voix\n"
        "Lisez texte.txt à voix haute et enregistrez-vous. Une voix de synthèse convient aussi.\n\n"
        "2. Le montage\n"
        "Un projet en 9:16. Ajoutez la voix, les images du dossier « images », puis sous-titres.srt.\n"
        "Durée visée : 45 secondes.\n\n"
        "3. La publication\n"
        "TikTok : legende-tiktok.txt\n"
        "YouTube : legende-youtube.txt\n"
        "Instagram : legende-instagram.txt\n\n"
        "Avant de publier, vérifiez chaque chiffre à l'écran.\n")
