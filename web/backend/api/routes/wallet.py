"""
Wallet routes - Synchronized with Telegram bot
"""
import asyncio
import math
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, ConfigDict

from .. import database
from ..database import USE_POSTGRES, execute_query, execute_write
from .auth import Refus, get_current_user
from .premium import get_user_limits, premium_en_permet_plus
from .market import SYMBOL_NAMES
from ._fr import prix_fr
from ._trade_review import review as review_trade, _fmt as fmt_price, _eur as fmt_eur
from . import _turbo
from ._contrats import contrat_cote, facteur, prix_pour
from ._fr import heure_fr
from ._frais import Frais, frais_de, taux_moyen, taxe_rendue, taxe_sur
from ..temps import PARIS, instant_lu

router = APIRouter()


def get_user_id(user: dict) -> str:
    """Get unified user ID for database queries"""
    if user.get("user_type") == "email":
        return f"web_{user['id']}"
    return str(user.get("telegram_id", user.get("id")))


# ── L'argent ne bouge que d'un bloc ───────────────────────────────────────────
#
# Un ordre lisait le solde, calculait, puis réécrivait le solde : deux achats
# partis ensemble lisaient le même montant, et le second effaçait le débit du
# premier. Une clôture envoyée deux fois créditait deux fois. `execute_write` ne
# rend rien, sur aucune des deux bases : impossible de savoir si une écriture
# conditionnelle a porté. D'où cette transaction, qui compte les lignes touchées.
#
# LA RÈGLE : verrouiller le portefeuille EN PREMIER, partout. Les ordres d'un même
# compte passent alors l'un après l'autre, et ne se bloquent jamais entre eux. Et
# jamais d'appel réseau à l'intérieur : le cours est lu avant.

class _Transaction:
    """Les mêmes gestes sur les deux bases, dans une seule transaction."""

    def __init__(self, conn):
        self._conn = conn

    async def lire(self, sql: str, params: tuple = ()) -> list[dict]:
        if USE_POSTGRES:
            return [dict(r) for r in await self._conn.fetch(database._to_pg(sql), *params)]
        async with self._conn.execute(sql, params) as c:
            return [dict(r) for r in await c.fetchall()]

    async def ecrire(self, sql: str, params: tuple = ()) -> int:
        """Le nombre de lignes touchées."""
        if USE_POSTGRES:
            # asyncpg rend « UPDATE 1 », « INSERT 0 1 ».
            fin = (await self._conn.execute(database._to_pg(sql), *params)).split()[-1]
            return int(fin) if fin.isdigit() else 0
        async with self._conn.execute(sql, params) as c:
            return max(0, c.rowcount)

    async def inserer(self, sql: str, params: tuple = ()) -> int:
        """L'identifiant de la ligne créée."""
        if USE_POSTGRES:
            return int(await self._conn.fetchval(database._to_pg(sql) + " RETURNING id", *params))
        async with self._conn.execute(sql, params) as c:
            return int(c.lastrowid)

    async def verrouiller(self, user_id: str) -> float | None:
        """Le solde, réservé jusqu'à la fin de la transaction. None : pas de portefeuille."""
        r = await self.lire("SELECT balance FROM wallet WHERE user_id = ?"
                            + (" FOR UPDATE" if USE_POSTGRES else ""), (user_id,))
        return float(r[0]["balance"] or 0) if r else None


@asynccontextmanager
async def transaction():
    """Tout passe, ou rien : une exception annule."""
    await database.init_web_tables()
    if USE_POSTGRES:
        pool = await database._get_pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                yield _Transaction(conn)
        return
    import aiosqlite
    async with aiosqlite.connect(database.DATABASE_PATH, timeout=15, isolation_level=None) as conn:
        conn.row_factory = aiosqlite.Row
        # IMMEDIATE : le verrou d'écriture est pris dès la première lecture.
        await conn.execute("BEGIN IMMEDIATE")
        try:
            yield _Transaction(conn)
        except BaseException:
            await conn.rollback()
            raise
        await conn.commit()


OUVERTES = "status = 'open' AND (archived IS NULL OR archived = 0)"


async def creer_portefeuille(user_id: str) -> None:
    """Le portefeuille d'un compte qui n'en a pas. Deux appels ensemble n'en font qu'un.

    Le compte doit exister encore : une page restée ouverte pendant la suppression
    redonnait un portefeuille à un compte effacé."""
    await execute_write(
        "INSERT INTO wallet (user_id, balance, currency, created_at) "
        "SELECT CAST(? AS TEXT), CAST(? AS FLOAT), 'USD', CAST(? AS TEXT) FROM web_users WHERE id = ? "
        "ON CONFLICT DO NOTHING",
        (user_id, await capital_de_depart(), datetime.now(timezone.utc).isoformat(), int(user_id.removeprefix("web_"))))


def refus_limite(maxi: int) -> Refus:
    """Le Premium n'est proposé que s'il est ouvert, et s'il en permet vraiment plus."""
    s = "s" if maxi > 1 else ""
    return Refus(403, f"Vous avez déjà {maxi} position{s} ouverte{s}, c'est le maximum. Fermez-en une pour en ouvrir une autre."
                      + premium_en_permet_plus("max_positions", maxi), "limite")


def refus_solde(total: float, frais: float, solde: float, taxe: float = 0.0) -> Refus:
    return Refus(400, f"Solde insuffisant : il faut {fmt_eur(total)}"
                 + (f" (dont {fmt_eur(frais + taxe)} de frais{' et de taxe' if taxe else ''})" if frais + taxe else "")
                 + f", le solde est de {fmt_eur(solde)}.", "solde")


async def inscrire_position(tx: _Transaction, user_id: str, pos: dict, maxi: int) -> tuple[int, float]:
    """Débite le solde et crée la position, d'un bloc. Rend son identifiant et le nouveau solde.

    Le solde et le nombre de positions sont relus ICI, portefeuille verrouillé : ce
    que la route a vérifié avant de demander le cours a pu changer entre-temps."""
    frais, taxe = pos["frais"], pos.get("taxe") or 0.0
    en_plus = round(frais + taxe, 2)
    total = round(pos["amount"] + en_plus, 2)
    solde = await tx.verrouiller(user_id)
    n = await tx.lire(f"SELECT COUNT(*) AS n FROM positions WHERE user_id = ? AND {OUVERTES}", (user_id,))
    if int(n[0]["n"]) >= maxi:
        raise refus_limite(maxi)
    # Au centime, comme à l'écran : 9 999,999999 € paient 10 000 €.
    touche = await tx.ecrire(
        "UPDATE wallet SET balance = CASE WHEN balance > ? THEN balance - ? ELSE 0 END "
        "WHERE user_id = ? AND balance >= ?", (total, total, user_id, total - 0.005))
    if touche != 1:
        raise refus_solde(total, frais, solde or 0.0, taxe)
    pid = await tx.inserer(
        """INSERT INTO positions
           (user_id, symbol, direction, entry_price, quantity, amount, leverage,
            take_profit, stop_loss, status, created_at,
            instrument, unites, prix_unitaire, parite, barriere, frais_ordre, frais_payes, frais_entree,
            frais_taux, taxe, taux_change, contrat, fin)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (user_id, pos["symbol"], pos["direction"], pos["entry_price"], pos["quantity"], pos["amount"],
         pos["leverage"], pos["take_profit"], pos["stop_loss"], pos["created_at"], pos["instrument"],
         pos.get("unites"), pos.get("prix_unitaire"), pos.get("parite"), pos.get("barriere"), frais, en_plus, en_plus,
         pos.get("frais_taux"), taxe, pos.get("taux_change"), pos.get("contrat"), pos.get("fin")))
    return pid, float((await tx.lire("SELECT balance FROM wallet WHERE user_id = ?", (user_id,)))[0]["balance"] or 0)


async def inscrire_cloture(tx: _Transaction, user_id: str, pid: int, sortie_a: float, realise: float,
                           frais: float, credit: float, quand: str) -> bool:
    """Ferme la position et crédite le solde, d'un bloc.

    False : quelqu'un d'autre l'a déjà fermée, et rien n'est crédité. Une position
    archivée (« Recommencer ») ne rend plus d'argent non plus."""
    touche = await tx.ecrire(
        f"""UPDATE positions
           SET status = 'closed', exit_price = ?, realized_pnl = ?, closed_at = ?,
               frais_payes = COALESCE(frais_payes, 0) + ?
           WHERE id = ? AND user_id = ? AND {OUVERTES}""",
        (sortie_a, realise, quand, frais, pid, user_id))
    if touche != 1:
        return False
    await tx.ecrire("UPDATE wallet SET balance = balance + ? WHERE user_id = ?", (credit, user_id))
    return True


# ── Ce que coûte une position, et ce qu'elle rend ─────────────────────────────

def _turbo_(pos: dict) -> bool:
    return (pos.get("instrument") or "cfd") == "turbo"


def frais_entree(pos: dict) -> float:
    """Ce que l'ouverture a coûté en plus de la mise, taxe comprise. Une position d'avant n'a que ses frais d'ordre."""
    v = pos.get("frais_entree")
    return float((pos.get("frais_ordre") if v is None else v) or 0)


def a_son_heure(pos: dict) -> bool:
    """Fermée par l'heure que la personne avait choisie ? Vendue à la main, elle l'a forcément été avant."""
    fin, le = instant_lu(pos.get("fin")), instant_lu(pos.get("closed_at"))
    return bool(fin and le and le >= fin)


def sens_de(pos: dict) -> str:
    return (pos.get("direction") or "LONG").upper()


def sans_levier(pos: dict) -> bool:
    """Ni levier ni turbo, à l'achat ou à la vente à découvert : l'espace en regroupe plusieurs sur une seule ligne."""
    return int(pos.get("leverage") or 1) == 1 and not _turbo_(pos)


def au_comptant(pos: dict) -> bool:
    """Un achat sans levier ni turbo."""
    return sens_de(pos) == "LONG" and sans_levier(pos)


def a_decouvert(pos: dict) -> bool:
    """Une vente à découvert sans levier ni turbo."""
    return sens_de(pos) == "SHORT" and sans_levier(pos)


def suit_le_montant(pos: dict) -> bool:
    """Ses frais sont-ils une part du montant ? Sinon, c'est le montant fixe d'un courtier, payé en entier à chaque
    ordre. Une position d'avant ne le dit pas : on compare avec le coût moyen."""
    if pos.get("frais_taux") is not None:
        return float(pos["frais_taux"]) > 0
    exposition = float(pos.get("amount") or 0) * int(pos.get("leverage") or 1)
    moyen = Frais(taux=taux_moyen(pos["symbol"])).par_ordre(exposition)
    return abs(float(pos.get("frais_ordre") or 0) - moyen) < 0.005


def deja_paye(pos: dict, payes: set) -> bool:
    """Le montant fixe d'un courtier se paie une fois par ordre : une ligne sans levier ouverte en trois fois se ferme
    quand même en un seul. `payes` retient les lignes déjà servies."""
    if not sans_levier(pos) or suit_le_montant(pos):
        return False
    ligne = (pos["symbol"], sens_de(pos))
    vu = ligne in payes
    payes.add(ligne)
    return vu


def frais_de_vente(positions: list[dict]) -> float:
    """Ce que coûtera l'ordre qui vend toute la ligne."""
    payes: set = set()
    return round(sum(0.0 if deja_paye(p, payes) else float(p.get("frais_ordre") or 0) for p in positions), 2)


def compte_de_vente(pos: dict, cours: float, gratuit: bool = False) -> dict:
    """Ce que rend la position vendue à ce cours : un seul calcul pour le stop, le bouton et l'espace.

    `frais` : l'ordre de vente (`gratuit` : déjà payé par un autre achat de la ligne). `rendue` : la taxe d'un achat
    du jour. `realise` : le gain ou la perte, tout compris. `credit` : ce qui revient sur le solde, jamais moins que zéro."""
    brut = resultat_brut(pos, cours)
    frais = 0.0 if gratuit else frais_de_sortie(pos, brut)
    rendue = taxe_rendue(pos)
    return {"brut": brut, "frais": frais, "rendue": rendue,
            "realise": round(brut - float(pos.get("frais_payes") or 0) - frais + rendue, 4),
            "credit": round(max(0.0, float(pos.get("amount") or 0) + brut - frais) + rendue, 4)}


def titres_reels(pos: dict) -> float | None:
    """Combien d'actions, d'onces ou de bitcoins la position représente. None : on ne sait pas encore.

    `quantity` est en euros par point de cours : elle donne le bon gain, pas le bon nombre, car 1 000 € n'achètent pas
    1 000 $ d'actions. Le taux du jour de l'achat la remet dans la devise du cours ; une position d'avant prend celui
    du moment."""
    if _turbo_(pos):
        return pos.get("unites")
    from .market import fiche_catalogue, taux_vers
    f = fiche_catalogue(pos["symbol"])
    taux = pos.get("taux_change") or taux_vers(f["devise"])
    return float(pos.get("quantity") or 0) * float(taux) * f.get("echelle", 1) if taux else None


async def taux_du_moment(symbol: str) -> float | None:
    """Combien vaut un euro dans la devise du cours. L'ordre ne l'attend jamais plus de deux secondes."""
    from .market import fiche_catalogue, les_taux, taux_vers
    devise = fiche_catalogue(symbol)["devise"]
    if devise != "EUR":
        try:
            await asyncio.wait_for(les_taux(), 2)
        except Exception:
            pass  # la dernière lecture, ou rien
    return taux_vers(devise)


# ── Vendre, tout ou une partie ────────────────────────────────────────────────

def part_lue(v) -> float:
    """La part à vendre, entre 0 et 1. Rien d'écrit : tout."""
    if v is None:
        return 1.0
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 < v <= 1:
        raise Refus(400, "Cette part n'existe pas : on vend une partie de la ligne, ou toute la ligne.", "part")
    return float(v)


async def _detacher(tx: _Transaction, pos: dict, part: float) -> dict:
    """Sépare la part à vendre : une ligne de plus, aux mêmes prix et aux mêmes niveaux, que l'on ferme aussitôt.

    La mise se partage au centime, et tout le reste dans le même rapport : les deux morceaux font exactement la
    position d'avant. Le montant fixe d'un courtier, lui, se paiera à chaque vente."""
    mise, n = float(pos["amount"] or 0), int(pos.get("unites") or 0)
    titres = min(n - 1, max(1, math.floor(n * part + 0.5))) if n > 1 else 0  # un turbo ne se coupe pas
    vendu = round(mise * (titres / n if n > 1 else 0.0 if _turbo_(pos) else part), 2)
    if vendu < 0.01 or mise - vendu < 0.01:
        raise Refus(400, "Cette ligne est trop petite pour être partagée. Vous pouvez la vendre en entier.", "part")
    g = titres / n if n > 1 else vendu / mise
    avant = {"quantity": float(pos["quantity"]), "frais_payes": float(pos.get("frais_payes") or 0),
             "taxe": float(pos.get("taxe") or 0), "frais_entree": frais_entree(pos)}
    sorti = {k: v * g if k == "quantity" else round(v * g, 4) for k, v in avant.items()}
    reste = {k: v - sorti[k] if k == "quantity" else round(v - sorti[k], 4) for k, v in avant.items()}
    sorti["amount"], reste["amount"] = vendu, round(mise - vendu, 2)
    if n > 1:
        sorti["unites"], reste["unites"] = titres, n - titres
    if suit_le_montant(pos):
        ordre = float(pos.get("frais_ordre") or 0)
        sorti["frais_ordre"] = round(ordre * g, 4)
        reste["frais_ordre"] = round(ordre - sorti["frais_ordre"], 4)
    await tx.ecrire(f"UPDATE positions SET {', '.join(f'{k} = ?' for k in reste)} WHERE id = ?", (*reste.values(), pos["id"]))
    neuve = {k: v for k, v in {**pos, **sorti}.items() if k != "id"}
    pid = await tx.inserer(f"INSERT INTO positions ({', '.join(neuve)}) VALUES ({', '.join('?' * len(neuve))})",
                           tuple(neuve.values()))
    return {**neuve, "id": pid}


async def vendre_position(tx: _Transaction, user_id: str, lue: dict, cours: float, quand: str,
                          part: float = 1.0, gratuit: bool = False) -> dict | None:
    """Vend la position, ou une part, au cours lu pour elle. Le portefeuille est déjà verrouillé.

    Elle est relue ici : à moitié vendue depuis un autre écran, elle ne rend que ce qu'il en reste ; passée au contrat à
    terme suivant depuis la lecture du cours, son prix est redit dans le nouveau. Rend la ligne vendue, avec son
    `compte_de_vente` et son cours de sortie. None : elle n'est plus là."""
    r = await tx.lire(f"SELECT * FROM positions WHERE id = ? AND user_id = ? AND {OUVERTES}", (lue["id"], user_id))
    if not r:
        return None
    pos = r[0]
    if lue.get("contrat") and pos["contrat"] not in (None, lue["contrat"]):
        f = facteur(pos["symbol"], lue["contrat"], pos["contrat"])
        if not f:
            raise Refus(409, "Le prix vient de changer de contrat. Rien n'a bougé : regardez le nouveau prix, "
                             "puis réessayez.", "prix")
        cours = cours * f
    if part < 1:
        pos = await _detacher(tx, pos, part)
    c = compte_de_vente(pos, cours, gratuit)
    await inscrire_cloture(tx, user_id, pos["id"], cours, c["realise"], c["frais"] - c["rendue"], c["credit"], quand)
    return {**pos, **c, "cours": cours, "partielle": part < 1}


class OpenPositionRequest(BaseModel):
    # NaN et l'infini refusés : {"amount": NaN} mettait le solde à NULL,
    # et le compte répondait ensuite en erreur 500.
    model_config = ConfigDict(allow_inf_nan=False)
    symbol: str
    direction: str  # "LONG" or "SHORT"
    amount: float = 0
    leverage: float = 1
    take_profit: Optional[float] = None
    stop_loss: Optional[float] = None
    # « cfd » : un montant × un levier. « turbo » : un nombre entier de
    # titres d'un produit à barrière (voir _turbo.py). Sans précision, le
    # mode enregistré dans les réglages de l'utilisateur s'applique.
    instrument: Optional[str] = None
    unites: Optional[int] = None


class ClosePositionRequest(BaseModel):
    position_id: int
    part: Optional[float] = None  # 0,25 pour un quart ; rien pour toute la position


async def _trading_style(numeric_id) -> str:
    """L'horizon déclaré, qui change ce qu'on a le droit de reprocher au trade.

    Tenir trois jours n'a pas le même sens en scalping et en long terme.
    """
    try:
        rows = await execute_query(
            "SELECT trading_style FROM web_user_settings WHERE user_id = ?", (numeric_id,)
        )
        if rows and rows[0].get("trading_style"):
            from .users import style_normalise
            return style_normalise(rows[0]["trading_style"])
    except Exception:
        pass
    return "day"


async def _notify(numeric_id, type_: str, title: str, message: str, link: str, cle: str | None = None) -> None:
    """Une notification dans le fil de l'utilisateur.

    Une position fermée par son stop l'est SANS lui, souvent la nuit. Sans
    cette ligne, il découvrait la clôture en rouvrant son wallet, sans savoir
    quand ni pourquoi. Un échec d'écriture ne doit jamais faire échouer la
    clôture elle-même : le trade est déjà fermé et le solde déjà crédité.
    """
    # Dans le site et sur les appareils, selon les choix de la personne :
    # c'est précisément la nuit qu'un stop se fait toucher.
    from ..services.notifications import notifier
    await notifier(numeric_id, type_, title, message, link, cle)


async def _journal_ouverture(user_id, symbol: str, direction: str, entry_price: float, quantity: float,
                             amount: float, leverage: float, stop_loss, take_profit, created_at: str,
                             instrument: str | None = None) -> None:
    """La ligne du journal, écrite dès l'ouverture.

    Deux visiteurs ont ouvert une position la veille et trouvé le journal
    vide le lendemain : « le site a les deux moitiés et ne les écrit pas ».
    Les faits de l'entrée sont notés tout de suite ; la clôture complète la
    même ligne (voir _journal_trace), et la personne ajoute ce qu'elle seule
    sait, avant comme après.
    """
    try:
        now = datetime.now(timezone.utc).isoformat()
        sens = "Achat" if direction == "LONG" else "Vente"
        faits = f"{sens} de {fmt_eur(amount)}" + (f" avec un levier ×{leverage:g}" if leverage and leverage > 1 else "")
        faits += f", entrée à {fmt_price(entry_price)}"
        faits += f", stop à {fmt_price(stop_loss)}" if stop_loss is not None else ", sans stop"
        faits += f", objectif à {fmt_price(take_profit)}" if take_profit is not None else ", sans objectif"
        faits += "." if instrument != "turbo" else " (turbo)."
        await execute_write(
            """INSERT INTO trading_journal
               (user_id, symbol, direction, timeframe, setup, entry_time, entry_price, quantity,
                pre_trade_notes, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (user_id, symbol, direction, None, "ouverture", created_at, entry_price, quantity, faits, now, now),
        )
    except Exception as exc:
        print(f"[wallet] trace d'ouverture non écrite : {exc}")


async def _journal_trace(user_id, rev: dict, partielle: bool = False) -> int | None:
    """La trace au journal, écrite d'office à chaque clôture. Une vente partielle a sa propre ligne : celle de
    l'ouverture attend la fin de la position.

    Elle ne l'était que pour une clôture automatique ; à la clôture manuelle,
    on PROPOSAIT d'écrire, et la note vivait ensuite à part de la position :
    la fiche du trade disait « Aucune note » même après coup, et la
    statistique comptait des entrées sans résultat. Chaque position fermée a
    maintenant sa ligne, avec les faits et le constat ; la personne y ajoute
    ce qu'elle seule sait. Rend l'identifiant de la ligne, pour que la
    proposition de note la complète au lieu d'en créer une seconde.
    """
    try:
        now = datetime.now(timezone.utc).isoformat()
        ferme = rev.get("closed_by")
        setup = ("stop" if ferme == "stop_loss" else "objectif" if ferme == "take_profit"
                 else ferme if ferme in ("liquidation", "heure") else "manuel")
        # La ligne écrite à l'ouverture de CETTE position, reconnue à son heure d'entrée : on la complète. Deux achats
        # du même actif ont chacun la leur ; en prenant la dernière, vendre les deux échangeait leurs résultats.
        ouverte = await execute_query(
            "SELECT id, pre_trade_notes, post_trade_notes FROM trading_journal WHERE user_id = ? AND symbol = ? "
            "AND setup = 'ouverture' AND exit_time IS NULL AND entry_time = ? ORDER BY id DESC LIMIT 1",
            (user_id, rev["symbol"], rev["entry_time"])) if not partielle else None
        if ouverte:
            avant = (ouverte[0].get("pre_trade_notes") or "").strip()
            notes_avant = rev["pre_trade_notes"] if not avant else (avant if not rev["pre_trade_notes"] else f"{avant} {rev['pre_trade_notes']}")
            # Ce que la personne avait déjà mis dans « Après » reste, sous le constat du site.
            notes_apres = "\n".join(x for x in (rev["post_trade_notes"], (ouverte[0].get("post_trade_notes") or "").strip()) if x)
            await execute_write(
                """UPDATE trading_journal SET setup = ?, exit_time = ?, exit_price = ?, risk_reward = ?, result = ?, pnl = ?,
                   quantity = ?, pre_trade_notes = ?, post_trade_notes = ?, updated_at = ? WHERE id = ? AND user_id = ?""",
                (setup, rev["exit_time"], rev["exit_price"], rev["risk_reward"], rev["result"], rev["pnl"],
                 rev["quantity"], notes_avant, notes_apres, now, int(ouverte[0]["id"]), user_id))
            return int(ouverte[0]["id"])
        await execute_write(
            """INSERT INTO trading_journal
               (user_id, symbol, direction, timeframe, setup,
                entry_time, exit_time, entry_price, exit_price, quantity,
                risk_reward, result, pnl,
                pre_trade_notes, post_trade_notes, screenshot,
                created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (user_id, rev["symbol"], rev["direction"], None, setup,
             rev["entry_time"], rev["exit_time"],
             rev["entry_price"], rev["exit_price"], rev["quantity"],
             rev["risk_reward"], rev["result"], rev["pnl"],
             rev["pre_trade_notes"], rev["post_trade_notes"], None,
             now, now),
        )
        rows = await execute_query(
            "SELECT id FROM trading_journal WHERE user_id = ? AND symbol = ? AND created_at = ? ORDER BY id DESC LIMIT 1",
            (user_id, rev["symbol"], now))
        return int(rows[0]["id"]) if rows else None
    except Exception as exc:
        print(f"[wallet] trace de journal non écrite : {exc}")
        return None


async def _execute_levels(user_id, positions: list, numeric_id=None) -> list:
    """Close the positions whose stop or target has been reached, or whose chosen hour has come.

    Until this existed, stop_loss and take_profit were decoration. They were
    validated on the way in — a stop on the wrong side of the entry was
    rejected — and then nothing ever looked at them again. A user could set a
    stop, watch the price fall straight through it, and find the position
    still open and still losing. In a product whose whole purpose is to teach
    risk management, the one mechanism that must be modelled faithfully was
    the one that did nothing.

    The check runs whenever the positions are read, which is whenever the user
    looks at their wallet or their dashboard, and it costs nothing extra: the
    prices have already been fetched by the caller.

    LIMITE ASSUMÉE, et elle est écrite dans l'interface : nous observons le
    cours par instantanés, pas en continu. Une mèche qui traverse le niveau et
    revient entre deux lectures n'est pas vue. La sortie est donc enregistrée
    AU PRIX DU NIVEAU, jamais au cours courant — c'est le comportement d'un
    ordre stop, et cela évite d'inventer une perte plus grande que celle que
    l'utilisateur avait acceptée.

    L'HEURE CHOISIE (« refermer à 19 h ») passe après les niveaux, et ferme au
    dernier cours lu, comme une vente à la main. La veille du serveur passe
    toutes les trois minutes : c'est à ces minutes près.
    """
    closed = []
    maintenant = datetime.now(timezone.utc)
    now = maintenant.isoformat()
    payes: set = set()

    for pos in positions:
        if pos.get("status") != "open" or not pos.get("price_available"):
            continue
        quote = pos.get("current_price")
        direction = (pos.get("direction") or "LONG").upper()
        sl, tp = pos.get("stop_loss"), pos.get("take_profit")
        if quote is None:
            continue

        # Le niveau qui arrête la perte, en descendant pour un achat et en
        # montant pour une vente : le stop s'il existe, la liquidation
        # toujours, et c'est le PLUS PROCHE de l'entrée qui est touché en
        # premier. Un stop placé au-delà de la liquidation — ce qui arrive dès
        # qu'on met un stop à 15 % avec un levier ×10 — ne sera donc jamais
        # atteint : le courtier ferme avant.
        liq = niveau_de_sortie_forcee(pos)

        hit, level = None, None
        if direction == "LONG":
            arret = max([x for x in (sl, liq) if x is not None], default=None)
            if arret is not None and quote <= arret:
                hit, level = ("stop_loss" if arret == sl else "liquidation"), arret
            elif tp is not None and quote >= tp:
                hit, level = "take_profit", tp
        else:
            arret = min([x for x in (sl, liq) if x is not None], default=None)
            if arret is not None and quote >= arret:
                hit, level = ("stop_loss" if arret == sl else "liquidation"), arret
            elif tp is not None and quote <= tp:
                hit, level = "take_profit", tp

        fin = instant_lu(pos.get("fin"))
        if not hit and fin and fin <= maintenant:
            hit, level = "heure", quote

        if not hit:
            continue

        # Le capital engagé revient, augmenté ou diminué du résultat net : ce que
        # le trade a vraiment rapporté ou coûté, frais d'achat et de vente compris.
        c = compte_de_vente(pos, level, deja_paye(pos, payes))
        realized, credit, sortie = c["realise"], c["credit"], c["frais"] - c["rendue"]

        # ── QUI A REELLEMENT FERME LA POSITION ? ─────────────────────────
        #
        # L'écran appelle /balance ET /positions en parallèle, et les deux
        # exécutent les niveaux ; la veille du serveur aussi. On a vu deux
        # notifications identiques, à la même seconde, pour une position. Seul
        # celui dont la clôture a porté crédite, prévient et écrit au journal.
        async with transaction() as tx:
            await tx.verrouiller(user_id)
            # Le stop a pu être déplacé pendant qu'on lisait les cours : on ne
            # ferme pas sur un niveau que la personne vient de changer, ni sur le
            # prix d'un contrat à terme que la position vient de quitter, ni sur
            # la mise d'avant une vente partielle, ni à une heure que l'on vient
            # d'enlever.
            encore = await tx.lire("SELECT stop_loss, take_profit, contrat, amount, fin FROM positions WHERE id = ?", (pos["id"],))
            if not encore or tuple(encore[0][k] for k in ("stop_loss", "take_profit", "contrat", "amount", "fin")) != \
                    (sl, tp, pos.get("contrat"), pos.get("amount"), pos.get("fin")):
                continue
            ferme = await inscrire_cloture(tx, user_id, pos["id"], _px(level), realized, sortie, credit, now)
        if not ferme:
            # Le perdant n'a rien à faire : la position est fermée, et bien fermée.
            pos["status"] = "closed"
            continue

        pos["status"] = "closed"
        pos["closed_by"] = hit

        # ── La trace, et l'avertissement ─────────────────────────────────
        #
        # Jusqu'ici la position se fermait en silence. L'utilisateur n'était
        # pas là — c'est le principe d'un stop — et retrouvait plus tard une
        # ligne disparue de son wallet, sans savoir quand ni à quel prix.
        # Le trade dont on apprend le plus était le seul qui ne racontait
        # rien.
        rev = None
        if numeric_id is not None:
            try:
                style = await _trading_style(numeric_id)
                rev = review_trade(pos, float(level), float(realized),
                                   style=style, closed_by=hit,
                                   frais=float(pos.get("frais_payes") or 0) + sortie)
                gagnant = realized >= 0
                nom = SYMBOL_NAMES.get(pos["symbol"], pos["symbol"])
                a_ce_prix = prix_fr(level, pos["symbol"])
                titre = f"{nom} : " + ("objectif atteint" if hit == "take_profit"
                                       else f"position refermée à {heure_fr(fin.astimezone(PARIS))}" if hit == "heure"
                                       else "turbo désactivé" if hit == "liquidation" and pos.get("instrument") == "turbo"
                                       else "position liquidée" if hit == "liquidation" else "stop touché")
                # Virgule décimale : un message qui dit « 0.3521 · -42.86 € »
                # n'est pas du français, et c'est la faute qui revient le plus
                # souvent dès qu'un nombre est mis dans une phrase.
                await _notify(
                    numeric_id, "position_closed", titre,
                    (f"Le cours a touché la barrière à {a_ce_prix}, et le turbo ne vaut plus rien : "
                     f"{fmt_eur(realized)}. C'est le risque propre aux turbos."
                     if hit == "liquidation" and pos.get("instrument") == "turbo" else
                     f"Le prix a doublé depuis votre vente à découvert, et toute la mise y est passée : "
                     f"{fmt_eur(realized)}, à {a_ce_prix}. La position a été fermée d'office. "
                     "Dans la vraie vie, la perte peut dépasser la mise."
                     if hit == "liquidation" and sans_levier(pos) else
                     f"Le levier ×{pos.get('leverage')} a consommé toute la marge à "
                     f"{a_ce_prix} : {fmt_eur(realized)}. La position a été fermée "
                     "d'office : c'est ce qu'un courtier appelle un appel de marge."
                     if hit == "liquidation" else
                     f"C'est l'heure que vous aviez choisie. La position s'est refermée toute seule, à {a_ce_prix} : "
                     f"{'+' if gagnant else ''}{fmt_eur(realized)}. C'est noté dans votre journal."
                     if hit == "heure" else
                     f"La position s'est fermée toute seule à {a_ce_prix} : "
                     f"{'+' if gagnant else ''}{fmt_eur(realized)}. C'est noté dans votre journal."),
                    "/journal", cle=f"position:{pos['id']}",
                )
                await _journal_trace(user_id, rev)
            except Exception as exc:
                # Ni la notification ni la trace ne peuvent faire échouer une
                # clôture : la position est fermée et le solde crédité.
                print(f"[wallet] suivi de clôture automatique : {exc}")

        closed.append({
            "id": pos["id"],
            "symbol": pos["symbol"],
            "reason": hit,
            "credit": credit,
            "frais_sortie": c["frais"],
            "taxe_rendue": c["rendue"],
            "exit_price": _px(level),
            "realized_pnl": realized,
            "review": rev,
        })

    return closed


def niveau_de_sortie_forcee(pos: dict) -> float | None:
    """Le cours auquel la position est fermée d'office, quel que soit le produit.

    CFD : la liquidation, quand la perte a mangé la marge. Turbo : la
    barrière désactivante, fixée à l'achat et écrite sur le produit.
    """
    if (pos.get("instrument") or "cfd") == "turbo" and pos.get("barriere"):
        return float(pos["barriere"])
    return prix_de_liquidation(pos.get("entry_price"), pos.get("direction"),
                               pos.get("leverage"))


def resultat_brut(pos: dict, cours: float) -> float:
    """Le gain ou la perte au cours donné, AVANT frais de courtage.

    CFD : le mouvement × la quantité, jamais pire que la marge engagée.
    Turbo : ce que valent les titres (jamais moins que zéro) moins ce qu'ils
    ont coûté. L'écart d'achat — un tick par titre — y est donc compté, comme
    chez un vrai émetteur.
    """
    direction = (pos.get("direction") or "LONG").upper()
    amount = float(pos.get("amount") or 0)
    if (pos.get("instrument") or "cfd") == "turbo" and pos.get("barriere"):
        exercice = float(pos["barriere"])
        ecart = (cours - exercice) if direction == "LONG" else (exercice - cours)
        valeur = max(0.0, ecart) * float(pos.get("parite") or 0) * int(pos.get("unites") or 0)
        return valeur - amount
    entry = float(pos["entry_price"])
    move = (cours - entry) if direction == "LONG" else (entry - cours)
    pnl = move * float(pos["quantity"])
    return max(pnl, -amount) if amount else pnl


def frais_de_sortie(pos: dict, brut: float) -> float:
    """Les frais d'un ordre de vente. Un turbo désactivé ne se vend pas : il
    n'y a pas d'ordre, donc pas de frais — et on ne facture jamais plus que
    ce que la position rend."""
    frais = float(pos.get("frais_ordre") or 0)
    rendu = float(pos.get("amount") or 0) + brut
    return round(min(frais, max(0.0, rendu)), 4)


def prix_de_liquidation(entry: float, direction: str, leverage: float) -> float | None:
    """Le cours auquel la perte a mangé toute la marge.

    C'EST LA SEULE CHOSE QUE LE LEVIER FAIT VRAIMENT, et elle n'était modélisée
    nulle part. Avec un levier ×10, une baisse de 10 % efface la totalité du
    capital engagé : à ce cours-là, un courtier ferme la position d'office.
    Ici, la position restait ouverte et continuait de perdre — un compte
    pouvait donc afficher −10 000 € après une baisse de 20 %, ce qu'aucun
    compte à levier ne permet.

    Le calcul est exact, pas prudentiel : la quantité vaut marge × levier ÷
    entrée, donc un mouvement de entrée ÷ levier contre soi rend exactement
    la marge. À levier 1, un achat ne se liquide qu'à zéro — ce qui est la
    réalité d'un achat comptant, et c'est pourquoi la fonction rend None.

    Une VENTE à levier 1, elle, a tout perdu quand le prix a doublé. Elle
    restait ouverte, à zéro, et reprenait de la valeur si le prix revenait :
    aucun courtier ne laisse faire cela.
    """
    try:
        lev = float(leverage or 1)
        entry = float(entry)
    except (TypeError, ValueError):
        return None
    long = (direction or "LONG").upper() == "LONG"
    if entry <= 0 or lev < 1 or (long and lev <= 1):
        return None
    ecart = entry / lev
    return entry - ecart if long else entry + ecart


def _px(value: float) -> float:
    """Un prix, arrondi selon sa grandeur.

    « round(exit_price, 2) » rendait 0,35 pour un actif à 0,3463 : le journal
    de trade aurait enregistré un prix de sortie faux, et le résultat affiché
    n'aurait pas correspondu au calcul. Mêmes seuils que partout ailleurs.
    """
    v = abs(value)
    if v >= 100:
        d = 2
    elif v >= 1:
        d = 3
    elif v >= 0.01:
        d = 5
    elif v >= 0.0001:
        d = 6
    else:
        d = 8
    return round(value, d)


def _decrire_turbo(pos: dict, cours: float) -> None:
    """Ce qu'un écran de courtier affiche pour un turbo : le prix d'un titre
    maintenant, le levier du moment, et la distance à la barrière."""
    barriere = float(pos["barriere"])
    long = (pos.get("direction") or "LONG").upper() == "LONG"
    ecart = (cours - barriere) if long else (barriere - cours)
    pos["prix_titre_actuel"] = round(max(0.0, ecart) * float(pos.get("parite") or 0), 4)
    pos["levier_actuel"] = round(cours / ecart, 2) if ecart > 0 else None
    pos["distance_barriere_pct"] = round(ecart / cours * 100, 2) if cours else None


async def _price_positions(positions: list, prices: dict | None = None) -> list:
    """Attach live price, P&L and availability to open positions.

    Shared by /balance and /positions on purpose. The two used to compute this
    separately — and /balance read "current_value" and "unrealized_pnl"
    straight off the database rows, where no such columns exist. Both sums
    were therefore always zero, so the headline figures of the Wallet ignored
    every open position: a user with 700 EUR committed and 100 EUR of profit
    was told their total was their cash balance alone.
    """
    if not positions:
        return positions

    if prices is None:
        from ._prices import fetch_prices as fetch_prices_safe
        symbols = list({pos["symbol"] for pos in positions})
        prices = await fetch_prices_safe(symbols)

    for pos in positions:
        p = prices.get(pos["symbol"])
        quote = prix_pour(pos, p)
        entry_price = pos["entry_price"]
        quantity = pos["quantity"]
        direction = pos["direction"]
        leverage = pos.get("leverage") or 1
        invested = pos.get("amount") or (entry_price * quantity / leverage if entry_price else 0)

        if not quote or not entry_price:
            # No quote: say so rather than substituting the entry price, which
            # reported "0.00" — indistinguishable from a market that had not
            # moved. The committed amount is still known, so the position
            # keeps its weight in the totals at cost.
            pos["price_available"] = False
            pos["current_price"] = None
            pos["unrealized_pnl"] = None
            pos["pnl_percent"] = None
            pos["current_value"] = round(invested, 4)
            continue

        brut = resultat_brut(pos, quote)
        # Le résultat affiché compte les frais déjà payés à l'achat : c'est ce
        # que l'utilisateur gagnerait (hors frais de vente) en vendant maintenant.
        frais_entree = float(pos.get("frais_payes") or 0)
        pnl = brut - frais_entree

        # The percentage is measured against the sum actually committed, not
        # the notional. Since the open route folds leverage into the quantity,
        # entry x quantity IS amount x leverage — dividing by it made a 5x
        # position report a fifth of its own percentage.
        engage = invested + frais_entree
        pnl_percent = (pnl / engage * 100) if engage else 0.0

        pos["price_available"] = True
        # Six decimals: rounding to the cent turns a crypto quoted at
        # 0.00001234 into 0.00.
        pos["current_price"] = round(quote, 6)
        pos["unrealized_pnl"] = round(pnl, 4)
        pos["pnl_percent"] = round(pnl_percent, 2)
        pos["day_change_percent"] = p.get("change")
        # What the position is worth now: what was put in, plus what it made.
        # Les frais d'achat sont déjà sortis du solde : ils ne comptent pas ici.
        pos["current_value"] = round(max(0.0, invested + brut), 4)
        if pos.get("instrument") == "turbo":
            _decrire_turbo(pos, quote)

    return positions


@router.get("/balance")
async def get_wallet_balance(current_user: dict = Depends(get_current_user)):
    """Get user's wallet balance"""
    user_id = get_user_id(current_user)

    wallets = await execute_query(
        "SELECT * FROM wallet WHERE user_id = ?",
        (user_id,)
    )

    if not wallets:
        # Create default wallet
        await creer_portefeuille(user_id)
        return {
            "balance": await capital_de_depart(),
            "currency": "USD",
            "total_pnl": 0.0,
            "positions_value": 0.0
        }

    wallet = wallets[0]

    # Calculate total positions value
    positions = await execute_query(
        "SELECT * FROM positions WHERE user_id = ? AND status = 'open' AND (archived IS NULL OR archived = 0)",
        (user_id,)
    )

    await _price_positions(positions)
    # Le tableau de bord lit le solde sans passer par /positions : sans cet
    # appel, un stop touché ne serait exécuté que le jour où l'utilisateur
    # ouvre son wallet.
    await _execute_levels(user_id, positions, current_user.get("id"))
    positions = [p for p in positions if p.get("status") == "open"]

    # Le solde a pu changer juste au-dessus.
    refreshed = await execute_query("SELECT balance FROM wallet WHERE user_id = ?", (user_id,))
    if refreshed:
        wallet = {**wallet, "balance": refreshed[0]["balance"]}
    # Un solde jamais écrit (une très vieille ligne) se lit zéro, comme partout ailleurs.
    solde = float(wallet["balance"] or 0)

    positions_value = sum(p.get("current_value") or 0 for p in positions)
    total_pnl = sum(p.get("unrealized_pnl") or 0 for p in positions)

    return {
        "balance": solde,
        "currency": wallet.get("currency") or "USD",
        "total_pnl": round(total_pnl, 2),
        "positions_value": round(positions_value, 2),
        "total_equity": round(solde + positions_value, 2)
    }


@router.get("/positions")
async def get_positions(
    status: str = "open",
    current_user: dict = Depends(get_current_user)
):
    """Get user's positions"""
    user_id = get_user_id(current_user)

    positions = await execute_query(
        "SELECT * FROM positions WHERE user_id = ? AND status = ? AND (archived IS NULL OR archived = 0) ORDER BY created_at DESC",
        (user_id, status)
    )

    triggered = []
    if status == "open":
        await _price_positions(positions)
        # Les niveaux s'exécutent ici, au moment où l'utilisateur regarde.
        triggered = await _execute_levels(user_id, positions, current_user.get("id"))
        # Une position qui vient d'être fermée ne fait plus partie des
        # positions ouvertes : la renvoyer laisserait l'écran l'afficher une
        # dernière fois avec un P&L qui n'existe plus.
        positions = [p for p in positions if p.get("status") == "open"]

    # Le nom lisible de l'actif. Sans lui, tout écran qui parle d'une position
    # ne peut que citer son code : « Revoyez votre position sur CL=F ».
    for p in positions:
        p["name"] = SYMBOL_NAMES.get(p.get("symbol", ""), p.get("symbol", ""))
        p["titres"] = titres_reels(p)
        if status == "open":
            p["taxe_rendue"] = taxe_rendue(p)

    return {"positions": positions, "triggered": triggered}


async def _reglages_ordre(current_user: dict) -> tuple[str, str, str]:
    """Le produit, le courtier et son tarif, tels que la personne les a
    enregistrés. Par défaut : CFD, sans courtier, donc le coût moyen d'un ordre
    (voir _frais.py)."""
    rows = []
    if current_user.get("user_type") == "email":
        try:
            rows = await execute_query(
                "SELECT order_mode, broker, order_fee FROM web_user_settings WHERE user_id = ?",
                (current_user["id"],),
            )
        except Exception:
            rows = []
    r = rows[0] if rows else {}
    mode = r["order_mode"] if r.get("order_mode") in ("cfd", "turbo") else "cfd"
    return mode, r.get("broker") or "none", r.get("order_fee") or "0"


def _devis_turbo(cours: float, direction: str, levier: float,
                 montant: float = 0, unites: Optional[int] = None,
                 frais: float = 0.0) -> dict:
    """Le turbo proposé, et ce que coûte l'ordre, titre par titre."""
    c = _turbo.conditions(cours, direction, levier)
    n = int(unites) if unites is not None else _turbo.titres_pour(montant, c["prix_titre"])
    cout = round(n * c["prix_titre"], 2)
    return {
        **c,
        "cours": cours,
        "unites": n,
        "cout_titres": cout,
        "frais": round(frais, 2),
        "total": round(cout + frais, 2),
        # Ce qu'on contrôle vraiment : la valeur du sous-jacent derrière les titres.
        "exposition": round(n * c["parite"] * cours, 2),
        "perte_maxi": round(cout + frais, 2),
        "montant_non_investi": round(max(0.0, montant - cout), 2) if unites is None else 0.0,
    }


@router.get("/turbo/devis")
async def devis_turbo(
    symbol: str,
    direction: str = "LONG",
    levier: float = 5,
    montant: float = 0,
    unites: Optional[int] = None,
    current_user: dict = Depends(get_current_user),
):
    """Ce qu'un courtier à turbos proposerait pour ce trade, avant de le passer."""
    from .market import _fetch_quote_data

    if direction.upper() not in ("LONG", "SHORT"):
        raise HTTPException(status_code=400, detail="Sens invalide : LONG ou SHORT.")
    if unites is not None and not (1 <= unites <= 1_000_000):
        raise HTTPException(status_code=400, detail="Nombre de titres invalide.")
    quote = await _fetch_quote_data(symbol.upper())
    cours = quote.get("price") if quote else None
    if not cours:
        raise HTTPException(status_code=400, detail=f"Cours de {symbol.upper()} indisponible.")
    _, courtier, tarif = await _reglages_ordre(current_user)
    return _devis_turbo(float(cours), direction.upper(), levier,
                        montant=max(0.0, montant), unites=unites,
                        frais=frais_de(courtier, tarif, symbol, turbo=True).fixe)


@router.post("/positions/open")
async def open_position(
    request: OpenPositionRequest,
    current_user: dict = Depends(get_current_user)
):
    """Open a new trading position"""
    from .market import _fetch_quote_data

    user_id = get_user_id(current_user)
    direction = (request.direction or "").upper()
    if direction not in ("LONG", "SHORT"):
        raise HTTPException(status_code=400, detail="Sens invalide : LONG ou SHORT.")

    mode_defaut, courtier, tarif = await _reglages_ordre(current_user)
    instrument = (request.instrument or mode_defaut).lower()
    if instrument not in ("cfd", "turbo"):
        raise HTTPException(status_code=400, detail="Produit invalide : cfd ou turbo.")
    cout = frais_de(courtier, tarif, request.symbol, turbo=instrument == "turbo")

    # Check positions limit
    limits = await get_user_limits(current_user)
    max_positions = limits.get("max_positions", 5)

    open_positions = await execute_query(
        "SELECT COUNT(*) as count FROM positions WHERE user_id = ? AND status = 'open' AND (archived IS NULL OR archived = 0)",
        (user_id,)
    )
    count = open_positions[0]["count"] if open_positions else 0

    if count >= max_positions:
        raise refus_limite(max_positions)

    # Get current price (robust: Polygon/Twelve Data fallback)
    symbol = request.symbol.upper()
    quote = await _fetch_quote_data(symbol)
    current_price = quote.get("price") if quote else None
    if not current_price:
        raise HTTPException(
            status_code=400,
            detail=f"Symbole \"{symbol}\" introuvable ou données indisponibles"
        )

    # Check balance
    wallets = await execute_query(
        "SELECT * FROM wallet WHERE user_id = ?",
        (user_id,)
    )
    solde = float(wallets[0]["balance"] or 0) if wallets else 0.0

    # A stop on the wrong side of the entry is not a stop, and a target on the
    # wrong side is already reached. Nothing rejected these, so impossible
    # positions could be stored and then shown as if they were plans.
    _validate_levels(direction, current_price,
                     request.stop_loss, request.take_profit)

    turbo = None
    if instrument == "turbo":
        # Le turbo est recalculé au cours d'exécution : entre le devis et
        # l'ordre, le cours a pu bouger, comme chez un vrai courtier.
        if request.unites is not None and not (1 <= request.unites <= 1_000_000):
            raise HTTPException(status_code=400, detail="Nombre de titres invalide.")
        turbo = _devis_turbo(float(current_price), direction, request.leverage,
                             montant=max(0.0, request.amount or 0),
                             unites=request.unites, frais=cout.fixe)
        if turbo["unites"] < 1:
            raise HTTPException(
                status_code=400,
                detail=f"Montant trop faible : un titre coûte {_turbo.prix_titre_fr(turbo['prix_titre'])}.",
            )
        montant = turbo["cout_titres"]
        levier = int(round(turbo["levier"]))
        quantity = turbo["unites"] * turbo["parite"]
        # Un stop au-delà de la barrière ne servirait à rien : le produit
        # serait désactivé avant. Mieux vaut le dire que l'enregistrer.
        sl = request.stop_loss
        if sl is not None and ((direction == "LONG" and sl <= turbo["barriere"])
                               or (direction == "SHORT" and sl >= turbo["barriere"])):
            raise HTTPException(
                status_code=400,
                detail=(f"Ce stop est au-delà de la barrière ({fmt_price(turbo['barriere'])}) : "
                        "le turbo serait désactivé avant de l'atteindre."),
            )
    else:
        montant = float(request.amount or 0)
        levier = int(round(request.leverage or 1))
        if montant <= 0:
            raise HTTPException(status_code=400, detail="Le montant doit être positif.")
        if not (1 <= levier <= 100):
            raise HTTPException(status_code=400, detail="Levier invalide (1 à 100).")
        quantity = (montant * levier) / current_price

    frais = cout.par_ordre(montant * levier)
    taxe = taxe_sur(symbol, montant, direction, levier, instrument)
    total = round(montant + frais + taxe, 2)
    if round(solde, 2) < total:
        raise refus_solde(total, frais, solde, taxe)

    change = await taux_du_moment(symbol)
    cree_le = datetime.now(timezone.utc).isoformat()
    async with transaction() as tx:
        _, new_balance = await inscrire_position(tx, user_id, {
            "symbol": symbol, "direction": direction, "entry_price": current_price, "quantity": quantity,
            "amount": montant, "leverage": levier, "take_profit": request.take_profit,
            "stop_loss": request.stop_loss, "created_at": cree_le, "instrument": instrument,
            "unites": turbo["unites"] if turbo else None,
            "prix_unitaire": turbo["prix_titre"] if turbo else None,
            "parite": turbo["parite"] if turbo else None,
            "barriere": turbo["barriere"] if turbo else None,
            "frais": frais, "frais_taux": cout.taux, "taxe": taxe, "taux_change": change,
            "contrat": contrat_cote(symbol, quote)}, max_positions)

    await _journal_ouverture(user_id, symbol, direction, current_price, quantity, montant, levier,
                             request.stop_loss, request.take_profit, cree_le, instrument)

    return {
        "success": True,
        "message": (f"{turbo['unites']} titres achetés : turbo {direction} {symbol}"
                    if turbo else f"Position opened: {direction} {symbol}"),
        "instrument": instrument,
        "entry_price": round(current_price, 2),
        "quantity": round(quantity, 6),
        "turbo": turbo,
        "frais": frais,
        "taxe": taxe,
        "new_balance": round(new_balance, 2)
    }


@router.post("/positions/close")
async def close_position(
    request: ClosePositionRequest,
    current_user: dict = Depends(get_current_user)
):
    """Ferme une position, ou en vend une part."""
    from ._prices import fetch_prices

    user_id = get_user_id(current_user)
    part = part_lue(request.part)

    # Get position
    positions = await execute_query(
        f"SELECT * FROM positions WHERE id = ? AND user_id = ? AND {OUVERTES}",
        (request.position_id, user_id)
    )

    if not positions:
        raise HTTPException(status_code=404, detail="Cette position n'existe pas, ou n'est plus ouverte.")

    position = positions[0]

    # Get current price
    prices = await fetch_prices([position["symbol"]])
    p = prices.get(position["symbol"], {})
    exit_price = prix_pour(position, p)
    if not exit_price:
        # Elle se fermait au prix d'ENTRÉE : une perte de 20 % disparaissait dès
        # que la source de cours se taisait. Un prix inventé n'est pas un prix.
        nom = SYMBOL_NAMES.get(position["symbol"], position["symbol"])
        raise Refus(409, f"Le cours de {nom} n'arrive pas pour l'instant. La position reste ouverte : "
                         "réessayez dans quelques minutes.", "prix")

    direction = position["direction"]

    # ── LA MÊME LIMITE QUE SUR LA CLÔTURE AUTOMATIQUE ──────────────────────
    #
    # Les deux chemins de sortie ne disaient pas la même chose du même trade.
    # La clôture automatique plafonne la perte à la marge engagée
    # (`credit = max(0, amount + realized)`), la clôture manuelle non : elle
    # créditait `solde + marge + pnl` sans plancher. Mesuré sur les règles
    # telles qu'écrites, un achat ×10 sur une baisse de 20 %, tout le solde
    # engagé : 0 € par le stop, −10 000 € par le bouton « Clôturer ». Un solde
    # négatif que rien ne permet ensuite de rattraper.
    #
    # La sortie est donc ramenée au prix de liquidation quand le cours l'a
    # dépassé : c'est le prix auquel un courtier aurait fermé, et le seul qui
    # rende les deux chemins cohérents.
    liq = niveau_de_sortie_forcee(position)
    liquidee = False
    if liq is not None:
        if direction == "LONG" and exit_price <= liq:
            exit_price, liquidee = liq, True
        elif direction != "LONG" and exit_price >= liq:
            exit_price, liquidee = liq, True
    if liquidee:
        part = 1.0  # un courtier ferme tout, pas la moitié

    async with transaction() as tx:
        await tx.verrouiller(user_id)
        vendue = await vendre_position(tx, user_id, position, exit_price, datetime.now(timezone.utc).isoformat(), part)
        if not vendue:
            # Un double toucher, ou un stop arrivé en même temps : déjà vendue.
            raise HTTPException(status_code=404, detail="Cette position n'existe pas, ou n'est plus ouverte.")
        r = await tx.lire("SELECT balance FROM wallet WHERE user_id = ?", (user_id,))
        new_balance = float(r[0]["balance"] or 0) if r else 0.0
    pnl, exit_price = vendue["realise"], vendue["cours"]
    frais = float(vendue.get("frais_payes") or 0) + vendue["frais"] - vendue["rendue"]

    # Le même jugement que sur une clôture automatique, produit au même
    # endroit. L'écrire une seconde fois côté interface aurait garanti qu'au
    # premier ajustement les deux versions disent des choses différentes du
    # même trade.
    rev = None
    journal_id = None
    try:
        style = await _trading_style(current_user.get("id"))
        rev = review_trade(vendue, float(exit_price), float(pnl), style=style,
                           closed_by="liquidation" if liquidee else None, frais=frais)
        # La ligne du journal, écrite tout de suite : la note viendra la
        # compléter, ou pas, mais le trade est tracé.
        journal_id = await _journal_trace(user_id, rev, vendue["partielle"])
    except Exception as exc:
        print(f"[wallet] bilan de clôture : {exc}")

    return {
        "success": True,
        "message": f"Position fermée : {position['symbol']}",
        "liquidated": liquidee,
        "review": rev,
        "journal_entry_id": journal_id,
        "exit_price": _px(exit_price),
        "realized_pnl": round(pnl, 2),
        "frais": round(frais, 2),
        "taxe_rendue": round(vendue["rendue"], 2),
        "partielle": vendue["partielle"],
        "new_balance": round(new_balance, 2)
    }


@router.get("/history")
async def get_trade_history(
    limit: int = 50,
    current_user: dict = Depends(get_current_user)
):
    """Get trading history"""
    user_id = get_user_id(current_user)

    positions = await execute_query(
        """SELECT * FROM positions
           WHERE user_id = ? AND status = 'closed'
             AND (archived IS NULL OR archived = 0)
           ORDER BY closed_at DESC
           LIMIT ?""",
        (user_id, limit)
    )
    for p in positions:
        p["titres"] = titres_reels(p)

    return {"history": positions}


@router.get("/history/by-symbol")
async def get_history_by_symbol(current_user: dict = Depends(get_current_user)):
    """Le bilan de chaque actif tradé, et pas seulement la liste des trades.

    L'historique est une suite de lignes classées par date. On y voit ce qu'on
    a fait, jamais SUR QUOI on gagne ou on perd. Or c'est la seule question
    que l'historique peut réellement trancher : quinze trades sur le même
    actif avec un résultat cumulé négatif est un fait, pas une impression, et
    il ne se lit sur aucune ligne prise isolément.

    Les agrégats sont calculés ici plutôt que côté interface : celle-ci ne
    reçoit que les cinquante derniers trades et compterait donc sur un
    échantillon tronqué — un bilan faux, et faux sans le dire.
    """
    user_id = get_user_id(current_user)
    rows = await execute_query(
        """SELECT symbol, direction, leverage, amount, frais_ordre, frais_entree, realized_pnl,
                  created_at, closed_at
           FROM positions
           WHERE user_id = ? AND status = 'closed'
             AND (archived IS NULL OR archived = 0)""",
        (user_id,),
    )

    par_actif: dict[str, dict] = {}
    for r in rows or []:
        sym = r["symbol"]
        pnl = float(r.get("realized_pnl") or 0)
        # Ce que l'ouverture a coûté : une position liquidée perd 100 %, pas 110 %.
        engage = float(r.get("amount") or 0) + frais_entree(r)
        a = par_actif.setdefault(sym, {
            "symbol": sym, "trades": 0, "wins": 0, "losses": 0, "breakeven": 0,
            "pnl": 0.0, "engaged": 0.0, "best": None, "worst": None,
            "long": 0, "short": 0, "held_minutes": 0.0, "held_n": 0,
            "last_closed_at": None,
        })
        a["trades"] += 1
        a["pnl"] += pnl
        a["engaged"] += engage
        if pnl > 0:
            a["wins"] += 1
        elif pnl < 0:
            a["losses"] += 1
        else:
            a["breakeven"] += 1
        a["best"] = pnl if a["best"] is None else max(a["best"], pnl)
        a["worst"] = pnl if a["worst"] is None else min(a["worst"], pnl)
        if (r.get("direction") or "LONG").upper() == "LONG":
            a["long"] += 1
        else:
            a["short"] += 1

        mins = _held_minutes_between(r.get("created_at"), r.get("closed_at"))
        if mins is not None:
            a["held_minutes"] += mins
            a["held_n"] += 1

        closed = r.get("closed_at")
        if closed and (a["last_closed_at"] is None or str(closed) > str(a["last_closed_at"])):
            a["last_closed_at"] = closed

    out = []
    for a in par_actif.values():
        t = a["trades"]
        out.append({
            "symbol": a["symbol"],
            "trades": t,
            "wins": a["wins"],
            "losses": a["losses"],
            "breakeven": a["breakeven"],
            # Le taux de réussite ignore les trades nuls : les compter comme
            # des échecs punirait une sortie à l'équilibre, qui n'en est pas un.
            "win_rate": round(a["wins"] / (a["wins"] + a["losses"]) * 100, 1)
                        if (a["wins"] + a["losses"]) else None,
            "pnl": round(a["pnl"], 2),
            "avg_pnl": round(a["pnl"] / t, 2) if t else 0.0,
            # Le rendement rapporté au capital réellement immobilisé. Deux
            # actifs au même résultat en euros ne se valent pas si l'un a
            # mobilisé dix fois plus.
            "return_pct": round(a["pnl"] / a["engaged"] * 100, 2) if a["engaged"] else None,
            "engaged": round(a["engaged"], 2),
            "best": round(a["best"], 2) if a["best"] is not None else None,
            "worst": round(a["worst"], 2) if a["worst"] is not None else None,
            "long": a["long"],
            "short": a["short"],
            "avg_held_minutes": round(a["held_minutes"] / a["held_n"]) if a["held_n"] else None,
            "last_closed_at": a["last_closed_at"],
        })

    # Du plus coûteux au plus rentable : ce qu'on doit regarder en premier est
    # ce qui perd, pas ce qui gagne.
    out.sort(key=lambda x: x["pnl"])
    return {
        "by_symbol": out,
        "total_trades": sum(x["trades"] for x in out),
        "total_pnl": round(sum(x["pnl"] for x in out), 2),
    }


def _held_minutes_between(opened, closed) -> float | None:
    """Durée de détention, en minutes, ou None si les dates sont inexploitables."""
    if not opened or not closed:
        return None
    try:
        a = datetime.fromisoformat(str(opened).replace("Z", "+00:00"))
        b = datetime.fromisoformat(str(closed).replace("Z", "+00:00"))
    except ValueError:
        return None
    if a.tzinfo is None:
        a = a.replace(tzinfo=timezone.utc)
    if b.tzinfo is None:
        b = b.replace(tzinfo=timezone.utc)
    delta = (b - a).total_seconds() / 60.0
    return delta if delta >= 0 else None


def _validate_levels(direction: str, reference_price: float,
                     stop_loss, take_profit, ref_label: str = "prix d'entrée") -> None:
    """Reject a stop or target sitting on the wrong side of the price.

    A stop above the entry on a LONG protects nothing, and a target below it
    is already reached. Both paths that write these values call this, so the
    two can never drift apart.
    """
    d = (direction or "").upper()
    if stop_loss is not None:
        if d == "LONG" and stop_loss >= reference_price:
            raise HTTPException(status_code=400, detail=(
                f"Stop loss à {stop_loss} au-dessus du {ref_label} ({round(reference_price, 2)}) : "
                "sur un achat, le stop se place en dessous."))
        if d == "SHORT" and stop_loss <= reference_price:
            raise HTTPException(status_code=400, detail=(
                f"Stop loss à {stop_loss} en dessous du {ref_label} ({round(reference_price, 2)}) : "
                "sur une vente, le stop se place au-dessus."))
    if take_profit is not None:
        if d == "LONG" and take_profit <= reference_price:
            raise HTTPException(status_code=400, detail=(
                f"Objectif à {take_profit} en dessous du {ref_label} ({round(reference_price, 2)}) : "
                "sur un achat, l'objectif se place au-dessus."))
        if d == "SHORT" and take_profit >= reference_price:
            raise HTTPException(status_code=400, detail=(
                f"Objectif à {take_profit} au-dessus du {ref_label} ({round(reference_price, 2)}) : "
                "sur une vente, l'objectif se place en dessous."))


class UpdatePositionRequest(BaseModel):
    # NaN et l'infini refusés (voir OpenPositionRequest) : gardé sur une ligne, un
    # stop NaN faisait répondre 500 au portefeuille et à l'espace entiers.
    model_config = ConfigDict(allow_inf_nan=False)
    take_profit: Optional[float] = None
    stop_loss: Optional[float] = None


@router.patch("/positions/{position_id}")
async def update_position(
    position_id: int,
    request: UpdatePositionRequest,
    current_user: dict = Depends(get_current_user)
):
    """Update TP/SL on an open position"""
    user_id = get_user_id(current_user)

    positions = await execute_query(
        f"SELECT * FROM positions WHERE id = ? AND user_id = ? AND {OUVERTES}",
        (position_id, user_id)
    )
    if not positions:
        raise HTTPException(status_code=404, detail="Cette position n'existe pas, ou n'est plus ouverte.")

    # Un niveau inchangé n'est pas rejugé : l'espace permet de remonter un stop
    # au-dessus du prix d'achat pour protéger un gain, et changer seulement
    # l'objectif d'une telle position était refusé ici.
    _validate_levels(positions[0]["direction"], float(positions[0]["entry_price"]),
                     None if request.stop_loss == positions[0]["stop_loss"] else request.stop_loss,
                     None if request.take_profit == positions[0]["take_profit"] else request.take_profit)

    async with transaction() as tx:
        await tx.verrouiller(user_id)
        # Des niveaux choisis sur l'ancien contrat à terme ne se posent pas sur le nouveau : le stop partirait aussitôt.
        if not await tx.ecrire(f"UPDATE positions SET take_profit = ?, stop_loss = ? WHERE id = ? AND COALESCE(contrat, '') = ? AND {OUVERTES}",
                               (request.take_profit, request.stop_loss, position_id, positions[0].get("contrat") or "")):
            raise Refus(409, "Cette position vient de changer. Rien n'a bougé : relisez-la, puis réessayez.", "prix")

    return {"success": True, "message": "Position mise à jour."}


class AddFundsRequest(BaseModel):
    # NaN et l'infini refusés : {"amount": NaN} mettait le solde à NULL,
    # et le compte répondait ensuite en erreur 500.
    model_config = ConfigDict(allow_inf_nan=False)
    amount: float


class SetBalanceRequest(BaseModel):
    """`amount` absent = le capital de départ. C'est le bouton « remettre à
    10 000 € » : il ne doit pas avoir à connaître le chiffre, sans quoi
    l'interface et le serveur finiront par ne plus dire le même."""
    # NaN et l'infini refusés (voir AddFundsRequest).
    model_config = ConfigDict(allow_inf_nan=False)
    amount: Optional[float] = None


@router.post("/add-funds")
async def add_funds_to_wallet(
    request: AddFundsRequest,
    current_user: dict = Depends(get_current_user)
):
    """Créditer ou RETIRER de l'argent virtuel du compte d'entraînement.

    Un montant négatif retire. Le retrait manquait, et son absence avait une
    conséquence concrète : un compte dont le solde avait dérapé ne pouvait
    aller que vers le haut. La seule sortie était « Recommencer », qui archive
    aussi tout l'historique — une réponse bien trop large à « j'ai 200 € de
    trop ».

    Le solde ne peut pas devenir négatif : ce n'est pas un découvert, c'est
    un simulateur, et un solde négatif n'y veut rien dire.
    """
    if request.amount == 0:
        raise HTTPException(status_code=400, detail="Indiquez un montant.")

    if abs(request.amount) > 100000:
        raise HTTPException(status_code=400,
                            detail="Maximum 100 000 $ par opération.")

    user_id = get_user_id(current_user)

    async with transaction() as tx:
        solde = await tx.verrouiller(user_id)
        ancien = solde or 0.0
        new_balance = ancien + request.amount
        if new_balance < 0:
            dispo = f"{ancien:,.2f}".replace(",", "\u202f").replace(".", ",")
            raise HTTPException(status_code=400, detail=f"Il n'y a que {dispo} $ sur le compte.")
        if solde is None:
            await tx.ecrire("INSERT INTO wallet (user_id, balance, currency, created_at) VALUES (?, ?, 'USD', ?)",
                            (user_id, new_balance, datetime.now(timezone.utc).isoformat()))
        else:
            await tx.ecrire("UPDATE wallet SET balance = balance + ? WHERE user_id = ?", (request.amount, user_id))

    verbe = "retirés du" if request.amount < 0 else "ajoutés au"
    somme = f"{abs(request.amount):,.2f}".replace(",", "\u202f").replace(".", ",")
    return {
        "success": True,
        "message": f"{somme} $ {verbe} compte",
        "previous_balance": ancien,
        "new_balance": new_balance
    }


async def capital_de_depart() -> float:
    """Le capital avec lequel un compte commence.

    Lu dans les réglages d'administration, comme à l'inscription. Deux
    valeurs différentes pour la même promesse, c'est la garantie qu'elles
    divergeront le jour où l'une des deux change.
    """
    try:
        rows = await execute_query(
            "SELECT value FROM admin_settings WHERE key = 'welcome_bonus_amount'"
        )
        if rows:
            return float(rows[0]["value"])
    except Exception:
        pass
    return 10000.0


# Un plafond, et il a une raison précise : au-delà, les sommes affichées
# redeviennent illisibles — c'est exactement le problème que « Recommencer »
# existe pour réparer. Dix millions laissent toute la marge de manœuvre utile
# à un simulateur sans ramener des soldes à neuf chiffres.
SOLDE_MAX = 10_000_000.0


@router.post("/set-balance")
async def set_balance(request: SetBalanceRequest,
                      current_user: dict = Depends(get_current_user)):
    """Poser le solde à une valeur, sans toucher aux positions ni à l'historique.

    La différence avec `/reset` est le seul point qui compte : celle-ci
    remet le COMPTEUR à sa place et laisse tout le reste en l'état, là où
    « Recommencer » archive aussi les trades. Quelqu'un dont le solde a
    dérapé mais qui tient à son historique a besoin de la première, pas de
    la seconde.
    """
    user_id = get_user_id(current_user)
    cible = request.amount if request.amount is not None else await capital_de_depart()

    if cible < 0:
        raise HTTPException(status_code=400, detail="Le solde ne peut pas être négatif.")
    if cible > SOLDE_MAX:
        # Le séparateur de milliers se pose sur le NOMBRE, pas sur la phrase :
        # appliqué à la chaîne entière, `.replace(",", " ")` avait mangé la
        # virgule de « au-delà, les montants ».
        plafond = f"{SOLDE_MAX:,.0f}".replace(",", "\u202f")
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {plafond} $ : au-delà, les montants affichés "
                   "deviennent illisibles.",
        )

    wallets = await execute_query("SELECT * FROM wallet WHERE user_id = ?", (user_id,))
    if wallets:
        await execute_write(
            "UPDATE wallet SET balance = ? WHERE user_id = ?", (cible, user_id)
        )
    else:
        await execute_write(
            "INSERT INTO wallet (user_id, balance, currency, created_at) VALUES (?, ?, 'USD', ?)",
            (user_id, cible, datetime.now(timezone.utc).isoformat()),
        )

    return {"success": True, "balance": cible,
            "previous_balance": wallets[0]["balance"] if wallets else 0.0}


@router.post("/reset")
async def reset_wallet(current_user: dict = Depends(get_current_user)):
    """Repartir du capital de départ, sans rien détruire.

    POURQUOI CE BOUTON EXISTE. Le simulateur autorise à engager tout le solde
    sur une seule position, levier compris. C'est le comportement d'un compte
    à marge et ce n'est pas un bug — mais il compose : avec le levier ×10, une
    suite de trades gagnants à +5 % multiplie le solde par 1,5 à chaque fois.
    Trente-quatre trades suffisent pour passer de 10 000 € à plus de neuf
    milliards. À partir de là, plus un seul nombre de l'application n'est
    lisible ni instructif, et rien, côté utilisateur, ne permettait de
    revenir en arrière : seule une action d'administrateur le pouvait.

    Les positions sont ARCHIVÉES, pas supprimées. Elles disparaissent des
    écrans et des statistiques — leurs montants n'ont plus de rapport avec le
    nouveau compte — mais la trace reste en base, et le journal, qui contient
    les notes écrites par l'utilisateur, n'est pas touché du tout.
    """
    user_id = get_user_id(current_user)

    depart = await capital_de_depart()

    # D'un bloc : un stop exécuté entre l'archivage et le solde laissait un
    # compte neuf avec l'argent d'un ancien trade en plus.
    async with transaction() as tx:
        solde = await tx.verrouiller(user_id)
        archivees = await tx.lire("SELECT COUNT(*) AS n FROM positions WHERE user_id = ? "
                                  "AND (archived IS NULL OR archived = 0)", (user_id,))
        n = archivees[0]["n"] if archivees else 0
        await tx.ecrire("UPDATE positions SET archived = 1 WHERE user_id = ?", (user_id,))
        if solde is None:
            await tx.ecrire("INSERT INTO wallet (user_id, balance, currency, created_at) VALUES (?, ?, 'USD', ?)",
                            (user_id, depart, datetime.now(timezone.utc).isoformat()))
        else:
            await tx.ecrire("UPDATE wallet SET balance = ? WHERE user_id = ?", (depart, user_id))

    return {"success": True, "balance": depart, "archived": n}


@router.get("/stats")
async def get_trading_stats(current_user: dict = Depends(get_current_user)):
    """Get trading statistics"""
    user_id = get_user_id(current_user)

    # Get all closed positions
    positions = await execute_query(
        "SELECT * FROM positions WHERE user_id = ? AND status = 'closed' AND (archived IS NULL OR archived = 0)",
        (user_id,)
    )

    if not positions:
        return {
            "total_trades": 0,
            "winning_trades": 0,
            "losing_trades": 0,
            "win_rate": 0,
            "total_pnl": 0,
            "best_trade": 0,
            "worst_trade": 0,
            "avg_pnl": 0
        }

    pnls = [p.get("realized_pnl", 0) or 0 for p in positions]
    winning = [p for p in pnls if p > 0]
    losing = [p for p in pnls if p < 0]

    return {
        "total_trades": len(positions),
        "winning_trades": len(winning),
        "losing_trades": len(losing),
        "win_rate": round(len(winning) / len(positions) * 100, 1) if positions else 0,
        "total_pnl": round(sum(pnls), 2),
        "best_trade": round(max(pnls), 2) if pnls else 0,
        "worst_trade": round(min(pnls), 2) if pnls else 0,
        "avg_pnl": round(sum(pnls) / len(pnls), 2) if pnls else 0
    }


@router.get("/courbe")
async def courbe_de_capital(current_user: dict = Depends(get_current_user)):
    """Le résultat cumulé, trade après trade, et comment les trades se sont terminés.

    Le résultat cumulé plutôt que le solde : un dépôt ou un solde reposé
    ferait un saut sur la courbe sans qu'aucun trade l'ait gagné. La courbe
    dit ce que les DÉCISIONS ont rapporté.

    La sortie n'est pas enregistrée : elle se déduit du cours de sortie —
    égal au stop, c'est le stop ; égal à l'objectif, c'est l'objectif ;
    après l'heure choisie, c'est l'heure ; ailleurs, une sortie à la main.
    Les mêmes trois issues que les dix points de Nord (objectif, stop,
    échéance) : la sortie à la main, ou à l'heure, tient le rôle de l'échéance.
    """
    from ._calibrage import CALIBRAGE, sur_dix

    user_id = get_user_id(current_user)
    rows = await execute_query(
        """SELECT symbol, direction, entry_price, exit_price, quantity, stop_loss, take_profit,
                  realized_pnl, created_at, closed_at, instrument, fin
           FROM positions WHERE user_id = ? AND status = 'closed' AND (archived IS NULL OR archived = 0)
           ORDER BY closed_at""",
        (user_id,),
    ) or []
    depart = await capital_de_depart()

    def proche(a, b) -> bool:
        try:
            a, b = float(a), float(b)
        except (TypeError, ValueError):
            return False
        return abs(a - b) <= max(1e-9, abs(b) * 0.0005)

    cumul = 0.0
    points, issues, rs = [], {"objectif": 0, "stop": 0, "heure": 0, "manuelle": 0}, []
    for r in rows:
        pnl = float(r.get("realized_pnl") or 0)
        cumul += pnl
        if r.get("take_profit") and proche(r.get("exit_price"), r["take_profit"]):
            issue = "objectif"
        elif r.get("stop_loss") and proche(r.get("exit_price"), r["stop_loss"]):
            issue = "stop"
        else:
            issue = "heure" if a_son_heure(r) else "manuelle"
        issues[issue] += 1
        # Le résultat en R : gagné ou perdu, rapporté à ce que le stop
        # risquait. Seulement quand un stop était posé — sans stop, il n'y a
        # pas d'unité de risque.
        try:
            if (r.get("instrument") or "cfd") != "turbo" and r.get("stop_loss"):
                risque = abs(float(r["entry_price"]) - float(r["stop_loss"])) * float(r["quantity"])
                if risque > 0:
                    rs.append(pnl / risque)
        except (TypeError, ValueError):
            pass
        points.append({"t": r.get("closed_at"), "cumul": round(cumul, 2), "pnl": round(pnl, 2),
                       "symbol": r.get("symbol"), "issue": issue})

    n = len(rows)
    attendu = CALIBRAGE["1d"]
    return {
        "capital_depart": depart,
        "points": points,
        "trades": n,
        "issues": issues,
        "gagnants": sum(1 for p in points if p["pnl"] > 0),
        "sur_dix": sur_dix(issues["objectif"] / n, issues["stop"] / n) if n else None,
        "r_moyen": round(sum(rs) / len(rs), 2) if rs else None,
        "trades_avec_stop": len(rs),
        "nimbo": {"sur_dix": sur_dix(attendu["objectif"], attendu["stop"]), "r_moyen": attendu["r_moyen"],
                  "echeance_seances": attendu["echeance_seances"]},
    }

