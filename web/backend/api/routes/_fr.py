"""Un nombre écrit en français, pour toutes les phrases que le moteur compose.

`f"{x:.1f}"` produit « 2.1 » : dans une interface française, c'est une faute,
et elle se répète dans chaque phrase où un nombre apparaît — « ATR 2.1 % »,
« 0.09 R perdus », « 4.3 sem ». Corrigées une par une, elles reviennent au
prochain message écrit ; un formateur qu'on attrape plus facilement que
`:.1f` est la seule correction qui tienne.
"""


def nombre_fr(x: float, decimales: int = 1, signe: bool = False) -> str:
    """« 2,1 », « +12,4 », « −0,09 » — virgule décimale, vrai signe moins."""
    try:
        v = float(x)
    except (TypeError, ValueError):
        return "n.d."
    texte = f"{abs(v):,.{decimales}f}".replace(",", " ").replace(".", ",")
    if v < 0 and texte.strip("0, "):
        return "−" + texte
    return ("+" if signe and v > 0 else "") + texte


_SIGNES = {"EUR": "€", "USD": "$", "GBP": "£", "JPY": "¥", "CHF": "CHF", "INR": "₹", "KRW": "₩"}


def _decimales(p: float, classe: str | None, symbole: str | None) -> int:
    if symbole == "GC=F":
        return 1
    if classe == "devise":
        return 2 if p >= 20 else 4
    if classe == "indice":
        return 1 if p >= 1000 else 2
    return 0 if p >= 10000 else 2 if p >= 1 else 4 if p >= .01 else 6 if p >= .0001 else 8


def prix_fr(v, symbole: str | None = None, face=None, rond: bool = False) -> str:
    """Un prix écrit comme à l'écran : « 0,6475 $ », « 7 430,9 pts », « 25,30 £ ».

    Les décimales et la monnaie sont celles de la page (facade/donnees/symboles.js, `decimales` et `SIGNES`). Un cours
    de Londres arrive en pence, celui du blé en cents : l'écran les dit en livres et en dollars, une phrase aussi.
    `face` : l'autre prix de la phrase, quand elle en compare deux. S'ils diffèrent, ils ne s'écrivent pas pareil.
    `rond` : un prix choisi par la personne ne reçoit pas de décimales qu'elle n'a pas tapées (« 250 $ »).
    """
    try:
        x = float(v)
    except (TypeError, ValueError):
        return "n.d."
    fiche = {}
    if symbole:
        from .market import fiche_catalogue  # ici, et non en tête : market lui-même se sert de ce fichier
        fiche = fiche_catalogue(symbole)
    k = fiche.get("echelle", 1)
    x, classe = x / k, fiche.get("classe")
    d = _decimales(abs(x), classe, symbole)
    if rond and x == int(x):
        d = 0
    if face is not None:
        y = float(face) / k
        while d < 8 and x != y and round(x, d) == round(y, d):
            d += 1
    unite = "pts" if classe == "indice" else "" if classe in (None, "devise") else _SIGNES.get(fiche["devise"], fiche["devise"])
    return f"{x:,.{d}f}".replace(",", "\u202f").replace(".", ",").replace("-", "−") + (f"\u00a0{unite}" if unite else "")


JOURS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
_MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
         "septembre", "octobre", "novembre", "décembre")


def jour_fr(d) -> str:
    """« jeudi 31 décembre », « vendredi 1er janvier »."""
    return f"{JOURS[d.weekday()]} {'1er' if d.day == 1 else d.day} {_MOIS[d.month - 1]}"


def heure_fr(d) -> str:
    """« 9 h », « 17 h 30 » : l'heure d'un instant déjà mis dans le bon fuseau."""
    return f"{d.hour} h" + (f" {d.minute:02d}" if d.minute else "")
