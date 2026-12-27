"""Les chiffres de la rétention, calculés à partir du journal des gestes.

Les définitions, pour qu'on lise tous la même chose :

  · ACTIVATION : la part des inscrits qui ont fait une analyse ET pris une
    position dans les 24 heures suivant l'inscription ;
  · RETOUR À J1 : la part des inscrits revenus le lendemain ;
  · RETOUR À J7 : revenus entre le 6e et le 8e jour ;
  · RETOUR À J30 : revenus entre le 28e et le 32e jour ;
  · SEMAINES ACTIVES : les personnes qui, sur les 7 derniers jours, ont fait
    au moins une analyse ou une leçon (le chiffre à faire monter) ;
  · NOTIFICATIONS ACTIVÉES : parmi les actifs des 7 derniers jours, ceux qui
    ont au moins un appareil abonné ;
  · L'ENTONNOIR : pour chaque semaine d'inscription, combien ont confirmé
    leur e-mail, fait une analyse, pris une position, puis sont revenus le
    lendemain et à J7. Chaque étape compte toute personne qui l'a franchie,
    même dans le désordre ; les retours ne comptent que les inscrits dont le
    délai est écoulé.

Un inscrit n'entre dans un taux qu'une fois le délai écoulé (on ne compte pas
« pas revenu à J7 » quelqu'un inscrit avant-hier), et seulement s'il s'est
inscrit après le début de la mesure : avant, aucun geste n'était noté, et
tout le monde paraîtrait parti. Chaque taux vient avec son effectif, pour
qu'un 100 % sur deux personnes se lise comme tel.
"""
from __future__ import annotations

from collections import defaultdict

from ..temps import aujourdhui_paris, jour_paris
from datetime import date, datetime, timedelta, timezone


def _jour(iso: str) -> date | None:
    """Le jour à Paris ; un jour seul (« 2026-03-01 ») reste ce jour-là."""
    if len(str(iso)) == 10:
        try:
            return date.fromisoformat(str(iso))
        except ValueError:
            return None
    return jour_paris(iso)


def _instant(iso: str) -> datetime | None:
    try:
        d = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _taux(oui: int, total: int) -> dict:
    return {"oui": oui, "total": total, "taux": round(oui / total * 100, 1) if total else None}


# En dessous, un pourcentage tromperait : on écrit « 3 sur 7 ».
PETIT_NOMBRE = 20
SEMAINES_MONTREES = 12
# Les trois retours : (clé, premier jour, dernier jour) après l'inscription.
RETOURS = (("lendemain", 1, 1), ("jours_7", 6, 8), ("jours_30", 28, 32))


def _case(oui: int, total: int, inscrits: int) -> dict:
    """Une case du tableau. « pas_encore » : des gens se sont inscrits, mais le
    délai n'est écoulé pour aucun d'eux."""
    etat = "vide" if not inscrits else "pas_encore" if not total else "ok"
    return {**_taux(oui, total), "etat": etat, "petit": 0 < total < PETIT_NOMBRE}


def par_semaine_d_inscription(inscrits: list[dict], venues: dict[int, set[date]], debut: str | None,
                              aujourdhui: date | None = None) -> list[dict]:
    """Par semaine d'inscription (du lundi au dimanche, à Paris), la part des
    gens revenus le lendemain, à 7 jours et à 30 jours. `venues` : les jours où
    chacun est venu (services/usages.py). La plus récente d'abord."""
    aujourdhui = aujourdhui or aujourdhui_paris()
    debut_j = _jour(debut) if debut else None
    if not debut_j:
        return []
    lundi = aujourdhui - timedelta(days=aujourdhui.weekday())
    groupes: dict[date, list[tuple[int, date]]] = defaultdict(list)
    for u in inscrits:
        j = _jour(u["created_at"])
        if j and j >= debut_j:
            groupes[j - timedelta(days=j.weekday())].append((int(u["id"]), j))
    semaines = []
    for k in range(SEMAINES_MONTREES):
        d0 = lundi - timedelta(weeks=k)
        gens = groupes.get(d0, [])
        if not gens and d0 + timedelta(days=6) < debut_j:
            break
        ligne = {"debut": d0.isoformat(), "inscrits": len(gens)}
        for cle, de, a in RETOURS:
            # Le dernier jour doit être fini : inscrit hier, on a encore la soirée pour revenir « le lendemain ».
            attendus = [(uid, j) for uid, j in gens if j + timedelta(days=a) < aujourdhui]
            revenus = sum(1 for uid, j in attendus
                          if any(j + timedelta(days=n) in venues.get(uid, ()) for n in range(de, a + 1)))
            ligne[cle] = _case(revenus, len(attendus), len(gens))
            if ligne[cle]["etat"] == "pas_encore":
                # Le jour où le premier d'entre eux aura son délai derrière lui.
                ligne[cle]["des"] = (min(j for _, j in gens) + timedelta(days=a + 1)).isoformat()
        semaines.append(ligne)
    return semaines


def reponse(inscrits: list[dict], venues: dict[int, set[date]], debut: str | None,
            aujourdhui: date | None = None) -> dict:
    """« Est-ce que les gens reviennent ? » : combien l'ont déjà fait, un autre
    jour que celui de leur inscription. Inscrit aujourd'hui, on ne peut pas
    encore l'avoir fait : `du_jour` compte ceux-là. `premier_chiffre` : le jour
    où l'on saura combien reviennent le lendemain ; None, on le sait déjà."""
    aujourdhui = aujourdhui or aujourdhui_paris()
    debut_j = _jour(debut) if debut else None
    gens = {int(u["id"]): j for u in inscrits if (j := _jour(u["created_at"])) and debut_j and j >= debut_j}
    premier = min(gens.values(), default=None)
    _, _, fin = RETOURS[0]
    des = premier + timedelta(days=fin + 1) if premier else None
    return {
        "inscrits": len(gens),
        "revenus": sum(1 for uid, j in gens.items() if any(v > j for v in venues.get(uid, ()))),
        "du_jour": sum(1 for j in gens.values() if j >= aujourdhui),
        "premier_chiffre": des.isoformat() if des and des > aujourdhui else None,
    }


def chemin(inscrits: list[dict], venues: dict[int, set[date]], ont_lu: set[int], ont_achete: set[int],
           debut: str | None) -> dict:
    """Le chemin d'arrivée : inscrit, première leçon, premier achat fictif,
    revenu un autre jour. Chaque étape compte toute personne qui l'a franchie,
    même dans le désordre."""
    debut_j = _jour(debut) if debut else None
    gens = {int(u["id"]): j for u in inscrits if (j := _jour(u["created_at"])) and debut_j and j >= debut_j}
    n = len(gens)

    def etape(cle: str, libelle: str, combien: int) -> dict:
        return {"cle": cle, "libelle": libelle, **_case(combien, n, n)}

    return {"inscrits": n, "etapes": [
        etape("inscrit", "Se sont inscrits", n),
        etape("lecon", "Ont suivi une leçon", len(ont_lu & gens.keys())),
        etape("achat", "Ont fait un achat fictif", len(ont_achete & gens.keys())),
        etape("retour", "Sont revenus un autre jour",
              sum(1 for uid, j in gens.items() if any(v > j for v in venues.get(uid, ())))),
    ]}


def calculer(inscrits: list[dict], gestes: list[dict], abonnes: set[int], debut: str | None,
             aujourdhui: date | None = None) -> dict:
    """`inscrits` : {id, created_at} ; `gestes` : {user_id, type, jour, cree_le} ;
    `abonnes` : identifiants avec un appareil abonné aux notifications."""
    aujourdhui = aujourdhui or aujourdhui_paris()
    debut_j = _jour(debut) if debut else None

    jours = defaultdict(set)          # les jours où chacun est venu
    premiers = defaultdict(dict)      # le premier instant de chaque geste
    for g in gestes:
        uid = int(g["user_id"])
        j = _jour(g["jour"]) or _jour(g["cree_le"])
        if j:
            jours[uid].add(j)
        t = _instant(g["cree_le"])
        if t and (g["type"] not in premiers[uid] or t < premiers[uid][g["type"]]):
            premiers[uid][g["type"]] = t

    cohorte = []
    for u in inscrits:
        t = _instant(u["created_at"])
        if t and debut_j and jour_paris(t) >= debut_j:
            cohorte.append((int(u["id"]), t))

    def retour(de: int, a: int):
        eligibles = [(uid, t) for uid, t in cohorte if jour_paris(t) + timedelta(days=a) <= aujourdhui]
        revenus = [uid for uid, t in eligibles
                   if any(jour_paris(t) + timedelta(days=k) in jours[uid] for k in range(de, a + 1))]
        return _taux(len(revenus), len(eligibles))

    # Ceux dont les 24 premières heures sont passées (inscrits avant aujourd'hui).
    activables = [(uid, t) for uid, t in cohorte if jour_paris(t) < aujourdhui]
    actives = [uid for uid, t in activables
               if all(k in premiers[uid] and premiers[uid][k] <= t + timedelta(hours=24) for k in ("analyse", "position"))]

    semaine = aujourdhui - timedelta(days=6)
    actifs_7j = {int(g["user_id"]) for g in gestes
                 if g["type"] in ("analyse", "lecon") and (_jour(g["jour"]) or aujourdhui) >= semaine}
    venus_7j = {uid for uid, js in jours.items() if any(j >= semaine for j in js)}

    # Les huit dernières semaines, du lundi au dimanche.
    lundi = aujourdhui - timedelta(days=aujourdhui.weekday())
    semaines = []
    for k in range(7, -1, -1):
        d0 = lundi - timedelta(weeks=k)
        d1 = d0 + timedelta(days=6)
        semaines.append({
            "debut": d0.isoformat(),
            "inscriptions": sum(1 for u in inscrits if (j := _jour(u["created_at"])) and d0 <= j <= d1),
            "actifs": sum(1 for js in jours.values() if any(d0 <= j <= d1 for j in js)),
        })

    # L'entonnoir, au total et par semaine d'inscription.
    verifies = {int(u["id"]) for u in inscrits if int(u.get("email_verified") or 0) == 1}

    def entonnoir(groupe: list[tuple[int, datetime]]) -> dict:
        def revenus(de: int, a: int):
            el = [(uid, t) for uid, t in groupe if jour_paris(t) + timedelta(days=a) <= aujourdhui]
            ok = [uid for uid, t in el if any(jour_paris(t) + timedelta(days=k) in jours[uid] for k in range(de, a + 1))]
            return _taux(len(ok), len(el))
        n = len(groupe)
        return {
            "inscrits": n,
            "etapes": [
                {"cle": "email", "libelle": "E-mail confirmé", **_taux(sum(1 for u, _ in groupe if u in verifies), n)},
                {"cle": "analyse", "libelle": "Première analyse", **_taux(sum(1 for u, _ in groupe if "analyse" in premiers[u]), n)},
                {"cle": "position", "libelle": "Premier ordre", **_taux(sum(1 for u, _ in groupe if "position" in premiers[u]), n)},
                {"cle": "j1", "libelle": "Revenu le lendemain", **revenus(1, 1)},
                {"cle": "j7", "libelle": "Revenu à J7", **revenus(6, 8)},
            ],
        }

    par_semaine = []
    for k in range(7, -1, -1):
        d0 = lundi - timedelta(weeks=k)
        d1 = d0 + timedelta(days=6)
        groupe = [(uid, t) for uid, t in cohorte if d0 <= jour_paris(t) <= d1]
        if groupe:
            par_semaine.append({"debut": d0.isoformat(), **entonnoir(groupe)})

    return {
        "debut_mesure": debut,
        "entonnoir": entonnoir(cohorte),
        "entonnoir_semaines": par_semaine,
        "cohorte": len(cohorte),
        "activation": _taux(len(actives), len(activables)),
        "j1": retour(1, 1),
        "j7": retour(6, 8),
        "j30": retour(28, 32),
        "semaines_actives": len(actifs_7j),
        "venus_7j": len(venus_7j),
        "notifications": _taux(len(venus_7j & abonnes), len(venus_7j)),
        "semaines": semaines,
    }
