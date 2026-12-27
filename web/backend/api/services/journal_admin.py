"""Le journal de l'administration, relu en français et avec des noms.

En base, une ligne ne retient que des numéros, jamais un nom ni une adresse :
effacer un compte (routes/users.py) en laisserait sinon une trace. C'est donc
à la lecture qu'on retrouve la personne. Un compte effacé n'a plus de nom, et
la ligne le dit. Les textes rangés en base, dont les plus vieux sont en
anglais, ne s'affichent jamais tels quels : chaque geste a sa phrase ici.
"""
from __future__ import annotations

import re
from itertools import groupby

from ..database import execute_query
from ..temps import jour_paris

# Pour chaque geste : ce qu'on en dit et, quand le détail en apprend davantage, où le lire et la phrase complète.
GESTES: dict[str, tuple[str, str | None, str | None]] = {
    "ban_user": ("Compte suspendu", r"^Compte \d+ suspendu (.+)", "Compte suspendu {}"),
    "unban_user": ("Compte rouvert", None, None),
    "delete_user": ("Compte supprimé avec toutes ses données", None, None),
    "adjust_wallet": ("Argent fictif modifié", r"^Argent fictif du compte \d+ : (.+? €)", "Argent fictif : {}"),
    "reset_wallet": ("Argent fictif remis à 10 000 €", None, None),
    "promote_admin": ("Ajout à l’équipe", None, None),
    "demote_admin": ("Retrait de l’équipe", None, None),
    "message": ("Message envoyé", None, None),
    "ticket_reply": ("Message envoyé", None, None),
    "ticket_close": ("Conversation réglée", None, None),
    "ticket_reopen": ("Conversation rouverte", None, None),
    "signalement_garder": ("Message signalé, gardé dans la Communauté", None, None),
    "signalement_masquer": ("Message signalé, masqué dans la Communauté", None, None),
    "signalement_supprimer": ("Message signalé, supprimé de la Communauté", None, None),
    "broadcast": ("Annonce envoyée à tous", r"^Sent broadcast: (.+)", "Annonce envoyée à tous : « {} »"),
    "delete_broadcast": ("Annonce supprimée", r"^Annonce supprimée : (.+)", "Annonce supprimée : « {} »"),
    "create_changelog": ("Nouveauté publiée", r"^Changelog created: (.+)", "Nouveauté publiée : « {} »"),
    "delete_changelog": ("Nouveauté supprimée", r"^Nouveauté supprimée : (.+)", "Nouveauté supprimée : « {} »"),
    "reglage": ("Réglage changé", r"^(.+)", "{}"),
    "force_close_position": ("Achat fictif fermé à la main", None, None),
    "email_test": ("E-mail d’essai envoyé", r" envoyé à (\S+)", "E-mail d’essai envoyé à {}"),
    "asset_added": ("Actif ajouté au site", r"^(\S+) added", "Actif ajouté au site : {}"),
    "asset_request_accepted": ("Demande d’actif acceptée", r"\((.+?)\)", "Demande d’actif acceptée : {}"),
    "asset_request_rejected": ("Demande d’actif refusée", r"\((.+?)\)", "Demande d’actif refusée : {}"),
    "asset_request_question": ("Précision demandée sur un actif", None, None),
    "asset_request_added": ("Actif demandé, ajouté au site", r": (\S+) added", "Actif demandé, ajouté au site : {}"),
    "premium_request_approved": ("Demande Premium acceptée", None, None),
    "premium_request_rejected": ("Demande Premium refusée", None, None),
    "grant_premium": ("Premium offert", r" for (\d+) days", "Premium offert pour {} jours"),
    "revoke_premium": ("Premium retiré", None, None),
}

# De qui parle la ligne : un compte, ou bien une conversation ou une demande, qui mène à lui.
_VISEE = (
    (re.compile(r"\b(?:compte|user) (\d{1,9})\b", re.I), None),
    (re.compile(r"\b(?:conversation|ticket) (\d{1,9})\b", re.I), "admin_tickets"),
    (re.compile(r"\basset request (\d{1,9})\b", re.I), "asset_requests"),
    (re.compile(r"\bpremium request (\d{1,9})\b", re.I), "premium_requests"),
)
# Ceux-là ne visent personne. Leur détail est un texte libre : « compte 12 » n'y désignerait pas un compte.
_POUR_TOUS = {"broadcast", "delete_broadcast", "create_changelog", "delete_changelog", "reglage", "email_test",
              "asset_added", "force_close_position"}


def phrase(action: str, details: str | None) -> str:
    """« Compte suspendu jusqu'au vendredi 1er janvier. Motif : … », sans aucun numéro."""
    simple, ou, complete = GESTES.get(action, ("Autre geste", None, None))
    trouve = re.search(ou, details or "", re.S) if ou else None
    return complete.format(trouve[1].strip()) if trouve else simple


def visee(action: str, details: str | None) -> tuple[str | None, int] | None:
    """La table et le numéro qui mènent à la personne (sans table : c'est déjà le numéro du compte)."""
    if action in _POUR_TOUS:
        return None
    for motif, table in _VISEE:
        if m := motif.search(details or ""):
            return table, int(m[1])
    return None


async def _par_numero(colonnes: str, table: str, numeros: set[int]) -> dict[int, dict]:
    if not numeros:
        return {}
    trous = ", ".join("?" * len(numeros))
    lignes = await execute_query(f"SELECT id, {colonnes} FROM {table} WHERE id IN ({trous})", tuple(sorted(numeros)))
    return {int(r["id"]): r for r in lignes or []}


def _ensemble(memes: list[dict]) -> dict:
    """Le même geste, pour la même personne, plusieurs fois de suite le même jour : une seule ligne, et combien de fois."""
    derniere, n = memes[0], len(memes)
    if n == 1:
        dit = derniere["phrase"]
    elif derniere["phrase"] == "Message envoyé":
        dit = f"{n} messages envoyés"
    else:
        dit = f"{derniere['phrase']} ({n} fois)"
    return {**derniere, "phrase": dit, "fois": n}


async def raconter(lignes: list[dict]) -> list[dict]:
    """Les lignes du journal, prêtes pour l'écran. S'ajoutent à chacune : `personne` (numéro, nom, adresse ; sans nom
    si le compte n'existe plus ; None si le geste ne vise personne), `phrase` et `fois`."""
    visees = [visee(l["action"], l["details"]) for l in lignes]
    comptes: dict[tuple[str | None, int], int] = {v: v[1] for v in visees if v and not v[0]}
    for table in {v[0] for v in visees if v and v[0]}:
        trouves = await _par_numero("user_id", table, {v[1] for v in visees if v and v[0] == table})
        comptes.update({(table, n): int(r["user_id"]) for n, r in trouves.items()})
    gens = await _par_numero("email, username, first_name", "web_users", set(comptes.values()))

    racontees = []
    for ligne, v in zip(lignes, visees):
        uid = comptes.get(v) if v else None
        g = gens.get(uid) if uid else None
        racontees.append({**ligne, "phrase": phrase(ligne["action"], ligne["details"]), "personne": uid and {
            "id": uid, "nom": (g["first_name"] or g["username"] or g["email"]) if g else None,
            "email": g["email"] if g else None}})
    return [_ensemble(list(memes)) for _, memes in groupby(racontees, key=lambda l: (
        l["admin_id"], l["personne"] and l["personne"]["id"], l["phrase"], jour_paris(l["created_at"])))]
