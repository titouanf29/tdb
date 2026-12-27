"""Le serveur s'arrête, ses processus de calcul aussi (api/routes/_rejeu.py)."""
import os
import subprocess
import sys
import textwrap
import time
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]

# Comme uvicorn : la fermeture de l'application, puis le signal reçu, renvoyé à
# soi-même. Rien de ce que Python fait d'habitude en sortant n'a lieu.
SERVEUR = textwrap.dedent("""
    import asyncio, signal
    from api.routes import _rejeu
    if __name__ == "__main__":
        asyncio.run(_rejeu.prechauffer())
        print(*_rejeu._POOL._processes, flush=True)
        _rejeu.arreter()
        signal.raise_signal(signal.SIGTERM)
""")


def _tourne(pid: int) -> bool:
    """Un processus fini que personne n'a encore ramassé (« zombie ») ne tourne plus."""
    try:
        return "zombie" not in Path(f"/proc/{pid}/status").read_text()
    except OSError:
        return False


def test_les_calculateurs_ne_survivent_pas_au_serveur(tmp_path):
    (tmp_path / "serveur.py").write_text(SERVEUR, encoding="utf-8")
    sortie = tmp_path / "sortie.txt"
    with sortie.open("w") as f:  # un fichier : un calculateur oublié tiendrait le tuyau ouvert
        subprocess.run([sys.executable, str(tmp_path / "serveur.py")], cwd=WEB, stdout=f, stderr=subprocess.DEVNULL,
                       env={**os.environ, "PYTHONPATH": str(WEB), "REJEU_PROCESSUS": "2"}, timeout=90)
    pids = [int(p) for p in sortie.read_text().split()]
    assert len(pids) == 2, "les calculateurs n'ont pas démarré"
    fin = time.time() + 6
    while time.time() < fin and any(map(_tourne, pids)):
        time.sleep(0.1)
    restes = [p for p in pids if _tourne(p)]
    for p in restes:
        os.kill(p, 15)
    assert restes == []
