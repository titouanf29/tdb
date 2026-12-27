"""Ce que le serveur répond quand il refuse : la page l'affiche tel quel, donc en français."""
import ast
import asyncio
import re
from pathlib import Path

import pytest

ROUTES = Path(__file__).resolve().parent.parent / "api"
ANGLAIS = re.compile(r"\b(not found|invalid|required|must be|already|failed|denied|missing|unknown|insufficient|successfully|"
                     r"has been|have been|unauthori[sz]ed|expired|authenticated|too many|error)\b", re.I)


def _textes(noeud):
    """Les morceaux fixes d'un texte : une chaîne, une chaîne à trous, ou le « message » d'un dictionnaire."""
    if isinstance(noeud, ast.Constant) and isinstance(noeud.value, str):
        yield noeud.value
    elif isinstance(noeud, ast.JoinedStr):
        yield " ".join(v.value for v in noeud.values if isinstance(v, ast.Constant) and isinstance(v.value, str))
    elif isinstance(noeud, ast.Dict):
        for cle, valeur in zip(noeud.keys, noeud.values):
            if isinstance(cle, ast.Constant) and cle.value in ("message", "detail"):
                yield from _textes(valeur)
    elif isinstance(noeud, (ast.IfExp, ast.BinOp)):
        for x in ((noeud.body, noeud.orelse) if isinstance(noeud, ast.IfExp) else (noeud.left, noeud.right)):
            yield from _textes(x)


def test_un_refus_se_dit_en_francais():
    fautes = []
    for fichier in sorted(ROUTES.rglob("*.py")):
        for n in ast.walk(ast.parse(fichier.read_text(encoding="utf-8"))):
            if isinstance(n, ast.Call) and getattr(n.func, "id", getattr(n.func, "attr", "")) == "HTTPException":
                details = [k.value for k in n.keywords if k.arg == "detail"] + list(n.args[1:2])
            elif isinstance(n, ast.Return) and isinstance(n.value, ast.Dict):
                details = [n.value]
            else:
                continue
            fautes += [f"{fichier.name}:{n.lineno} {t}" for d in details for t in _textes(d) if ANGLAIS.search(t)]
    assert not fautes, "\n".join(fautes)


@pytest.mark.parametrize("symbole, unite, jours, attendu", [
    ("ZZZZ9", "1d", 0, "Nous n'avons pas de prix pour ZZZZ9"),
    ("AAPL", "1d", 0, "Réessayez dans quelques minutes"),
    ("CC=F", "1d", 7, "pas encore assez de prix passés"),
    ("AAPL", "30m", 500, "pas assez de bougies de 30 minutes"),
    ("AAPL", "1mo", 40, "pas assez de bougies d'un mois"),
])
def test_on_dit_pourquoi_il_n_y_a_pas_d_analyse(symbole, unite, jours, attendu):
    from api.routes.analysis import _pas_de_quoi_lire

    async def reponse():
        async def bougies():
            return range(jours)
        return await _pas_de_quoi_lire(symbole, unite, asyncio.ensure_future(bougies()))
    assert attendu in asyncio.run(reponse())


def test_les_bougies_fines_restent_dans_les_60_jours_de_yahoo():
    """Yahoo ne garde le 5, le 15 et le 30 minutes que soixante jours : « 2mo » en compte souvent 61 ou 62, et ne rendait rien."""
    from api.routes._scoring import TIMEFRAME_FETCH
    from api.routes._qualite import _JOURS_PERIODE
    for unite in ("5m", "15m", "30m"):
        periode = TIMEFRAME_FETCH[unite][0]
        assert periode in ("5d", "1mo", "60d") and periode in _JOURS_PERIODE, unite
