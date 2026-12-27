"""
Écrit web/frontend/src/lib/nomsActifs.ts : le nom de chaque actif, tel que le serveur le dit.

    python scripts/noms_des_actifs.py          depuis web/backend

Les pages tenaient leur propre liste, et elle s'était éloignée : 64 actifs n'y
étaient pas (on lisait « STMPA.PA »), 85 portaient un autre nom, dont trois
celui d'une autre entreprise. À relancer dès qu'un nom change ou qu'un actif
arrive ; tests/test_catalogue.py refuse un écart.
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
FICHIER = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "nomsActifs.ts"

# Le site ne le propose plus, quelqu'un peut l'avoir gardé en portefeuille ou dans son journal. Les autres, le serveur les nomme encore.
ANCIENS = {"SHIB-USD": "Shiba Inu"}


def noms() -> dict[str, str]:
    from api.routes.market import SYMBOL_NAMES
    return {**ANCIENS, **SYMBOL_NAMES}


def texte() -> str:
    lignes, ligne = [], " "
    for s, n in sorted(noms().items()):
        case = f" {json.dumps(s)}: {json.dumps(n, ensure_ascii=False)},"
        if len(ligne) + len(case) > 150:
            lignes.append(ligne)
            ligne = " "
        ligne += case
    return ("/** Le nom de chaque actif, écrit par web/backend/scripts/noms_des_actifs.py d'après le serveur. Ne pas retoucher à la main. */\n"
            "export const NOMS: Record<string, string> = {\n" + "\n".join([*lignes, ligne]) + "\n};\n")


if __name__ == "__main__":
    os.environ.setdefault("DATABASE_PATH", str(Path(tempfile.mkdtemp()) / "noms.db"))
    FICHIER.write_text(texte(), encoding="utf-8")
    print(f"{len(noms())} noms, {FICHIER}")
