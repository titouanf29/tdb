"""Le moteur des stratégies utilisateur, sur des cours inventés, et ses routes."""

import asyncio
import json
import random
import time
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.routes import _strategie as S, strategies as R
from api.services import actifs_facade as A

client = TestClient(app)


def cours(n=400, pente=0.001, bruit=0.01, graine=1):
    rng = np.random.default_rng(graine)
    c = 100 * np.exp(np.cumsum(pente + bruit * rng.standard_normal(n)))
    idx = pd.date_range("2020-01-01", periods=n, freq="B")
    return pd.DataFrame({"Open": c, "High": c * 1.01, "Low": c * 0.99, "Close": c,
                         "Volume": rng.integers(1_000, 2_000, n).astype(float)}, index=idx)


def cles(avis):
    return {a["cle"] for a in avis}


def test_normaliser_borne_les_reglages():
    s = S.normaliser({"stop_atr": 99, "objectif_r": -3, "risque_pct": "abc",
                      "conditions": [{"type": "inconnu"}, {"type": "rsi", "seuil": 500}], "actifs": ["aapl", "AAPL"]})
    assert s["stop_atr"] == 8.0 and s["objectif_r"] == 0.3 and s["risque_pct"] == 1.0
    assert s["conditions"] == [{"type": "rsi", "seuil": 99, "mode": "sous"}]
    assert s["actifs"] == ["AAPL"]


def test_conditions_contradictoires_bloquent():
    s = S.normaliser({"conditions": [{"type": "tendance_ma", "periode": 200, "position": "dessus"},
                                     {"type": "tendance_ma", "periode": 200, "position": "dessous"}],
                      "actifs": ["X"]})
    avis = S.verifier(s)
    assert S.bloquante(avis) and "ma_contradictoire" in cles(avis)
    assert sum(1 for a in avis if a["cle"] == "ma_contradictoire") == 1


def test_sans_condition_ni_actif():
    avis = S.verifier(S.normaliser({}))
    assert {"aucune_condition", "aucun_actif"} <= cles(avis)


def test_plan_incoherent_signale():
    s = S.normaliser({"conditions": [{"type": "rsi", "seuil": 30, "mode": "repasse_dessus"}], "actifs": ["X"],
                      "stop_atr": 0.5, "objectif_r": 0.6, "risque_pct": 8})
    assert {"objectif_court", "stop_serre", "risque_ruineux"} <= cles(S.verifier(s))


def test_strategie_saine_sans_remarque():
    s = S.normaliser({"conditions": [{"type": "tendance_ma", "periode": 200, "position": "dessus"},
                                     {"type": "rsi", "seuil": 40, "mode": "repasse_dessus"}], "actifs": ["X"],
                      "stop_atr": 2, "objectif_r": 2, "duree_max": 20, "risque_pct": 1})
    assert S.verifier(s) == []


def test_rejeu_une_position_a_la_fois_et_sans_futur():
    h = cours()
    s = S.normaliser({"conditions": [{"type": "tendance_ma", "periode": 50, "position": "dessus"}],
                      "actifs": ["X"], "stop_atr": 2, "objectif_r": 2, "duree_max": 20})
    r = S.rejouer(h, s, "X")
    assert r["trades"]
    # Aucune position ne commence avant la fermeture de la précédente.
    for a, b in zip(r["trades"], r["trades"][1:]):
        assert b["entree_le"] >= a["sortie_le"]
    # Le résultat d'une date ne dépend pas des cours qui suivent : couper la
    # fin ne change pas les premiers trades.
    r2 = S.rejouer(h.iloc[:300], s, "X")
    assert r2["trades"][0] == r["trades"][0]


def test_aucun_trade_nomme_la_condition_rare():
    h = cours()
    s = S.normaliser({"conditions": [{"type": "rsi", "seuil": 2, "mode": "sous"}], "actifs": ["X"]})
    syn = S.synthese([S.rejouer(h, s, "X")], s)
    assert syn["stats"]["trades"] == 0 and "le RSI est sous 2" in syn["lecture"][0]["texte"]


def test_signal_du_jour():
    h = cours(pente=0.003)
    s = S.normaliser({"conditions": [{"type": "tendance_ma", "periode": 50, "position": "dessus"}], "actifs": ["X"]})
    sig = S.signal_du_jour(h, s)
    assert sig["reunies"] is True and sig["plan"]["stop"] < sig["plan"]["entree"] < sig["plan"]["objectif"]


def test_film_coherent_avec_le_rejeu():
    h = cours()
    s = S.normaliser({"conditions": [{"type": "tendance_ma", "periode": 50, "position": "dessus"},
                                     {"type": "rsi", "seuil": 45, "mode": "dessus"}],
                      "actifs": ["X"], "stop_atr": 2, "objectif_r": 2, "duree_max": 20})
    f = S.film(h, s, "X")
    n = len(f["dates"])
    assert len(f["c"]) == n and all(len(x["masque"]) == n for x in f["conditions"])
    assert [x["cle"] for x in f["superpositions"]] == ["ema50"] and f["panneaux"][0]["type"] == "rsi"
    for t in f["trades"]:
        # Le jour de l'entrée, toutes les conditions étaient vraies.
        assert all(x["masque"][t["i_e"]] == "1" for x in f["conditions"])
        assert f["dates"][t["i_e"]] == t["entree_le"] and f["dates"][t["i_s"]] == t["sortie_le"]
        assert t["stop"] < t["entree"] < t["objectif"]
    json.dumps(f)


# ── Les ajouts de la nouvelle façade ───────────────────────────────────────

ANCIENS = (13, -0.961)   # essais, total en R : mesuré sur le moteur d'avant (−0,962), puis l'amorce de Wilder corrigée (2.2.1)


def base(**plus):
    return {"conditions": [{"type": "tendance_ma", "periode": 50, "position": "dessus"}], "actifs": ["X"],
            "stop_atr": 2, "objectif_r": 2, "duree_max": 20, **plus}


def test_les_anciennes_strategies_ne_changent_pas():
    """Les chiffres d'avant l'ajout, relevés sur la même série."""
    s = S.normaliser(base())
    assert (s["lien"], s["suit"], s["sans_objectif"], s["sortie"], s["calcul"]) == ("toutes", False, False, None, "moteur")
    assert s["conditions"] == [{"type": "tendance_ma", "periode": 50, "position": "dessus"}]
    r = S.rejouer(cours(), s, "X")
    assert (len(r["trades"]), round(sum(t["r"] for t in r["trades"]), 3)) == ANCIENS
    assert set(S.synthese([r], s)["stats"]["issues"]) == {"objectif", "stop", "durée"}


def test_rien_n_est_jete_en_silence():
    s = S.normaliser({"truc": 1, "stop_atr": 99, "objectif_r": "abc", "suit": "oui", "lien": "deux", "duree_max": 260,
                      "conditions": [{"type": "inconnu"}, "rien", {"type": "rsi", "seuil": 30.4, "couleur": "bleu"}],
                      "actifs": ["AAPL", "aapl", "pas un symbole", "A", "B", "C", "D", "E"], "nom": "x" * 80})
    champs = [i["champ"] for i in s["ignores"]]
    assert champs == ["truc", "conditions[0]", "conditions[1]", "conditions[2].couleur", "conditions[2].seuil",
                      "actifs[2]", "actifs[7]", "nom", "lien", "stop_atr", "suit", "objectif_r"]
    assert all(i["raison"] for i in s["ignores"])
    assert s["duree_max"] == 260 and s["actifs"] == ["AAPL", "A", "B", "C", "D"]
    # relire ce que l'on a rendu ne signale plus rien
    assert S.normaliser(s)["ignores"] == [] and S.normaliser(base())["ignores"] == []


def test_normaliser_ne_tombe_jamais():
    for brut in (None, [], "x", {"conditions": 5, "actifs": {"a": 1}}, {"conditions": [None, [], 3]},
                 {"stop_atr": 10 ** 400, "risque_pct": float("nan"), "duree_max": True}, {"nom": "a\x00b\ud800"},
                 {"conditions": [{"type": ["rsi"]}, {"type": {}}]}, {"sortie": {"type": []}},
                 {"sortie": "x"}, {"sortie": {"type": "score_nimbo"}}, {"unite": ["1d"], "sens": {}}):
        s = S.normaliser(brut)
        assert s["nom"] and s["stop_atr"] == 2.0 and s["risque_pct"] == 1.0
        S.verifier(s)


def test_une_seule_condition_suffit():
    h = cours()
    conds = [{"type": "rsi", "seuil": 70, "mode": "dessus"}, {"type": "rsi", "seuil": 30, "mode": "sous"}]
    toutes, une = S.normaliser(base(conditions=conds)), S.normaliser(base(conditions=conds, lien="une"))
    assert "rsi_contradictoire" in cles(S.verifier(toutes)) and S.verifier(une) == []
    assert S.rejouer(h, toutes, "X")["trades"] == [] and S.rejouer(h, une, "X")["trades"]
    M = S.masques(h, conds)
    for fin in range(61, 400, 7):
        a, b = S.signal_du_jour(h.iloc[:fin], une), S.signal_du_jour(h.iloc[:fin], toutes)
        vrai = any(bool(m.iloc[fin - 1]) for m in M.values())
        assert a["reunies"] is vrai and a["manquantes"] == (0 if vrai else 1) and b["reunies"] is False


def test_le_score_dans_une_strategie_ou_une_condition_suffit(monkeypatch):
    vus = []
    monkeypatch.setattr(S, "_score_nimbo_a", lambda h, t: vus.append(t) or 90)
    conds = [{"type": "rsi", "seuil": 1, "mode": "sous"}, {"type": "score_nimbo", "min": 60}]
    assert S.rejouer(cours(), S.normaliser(base(conditions=conds, lien="une")), "X")["trades"] and vus
    vus.clear()
    assert S.rejouer(cours(), S.normaliser(base(conditions=conds)), "X")["trades"] == [] and vus == []


def test_stop_suiveur_sans_objectif_et_sortie():
    h = cours(pente=0.004)
    suivi = S.rejouer(h, S.normaliser(base(suit=True, sans_objectif=True, duree_max=260)), "X")["trades"]
    assert suivi and all(t["objectif"] is None for t in suivi)
    gagnant = next(t for t in suivi if t["issue"] == "suivi")
    assert gagnant["stop_final"] > gagnant["stop"] and gagnant["sortie"] > gagnant["entree"]
    s = S.normaliser(base(sortie={"type": "rsi", "seuil": 60, "mode": "dessus"}, sans_objectif=True))
    r = S.rejouer(h, s, "X")
    assert "signal" in {t["issue"] for t in r["trades"]} and S.synthese([r], s)["stats"]["issues"]["signal"] > 0
    plan = S.signal_du_jour(h, s)["plan"]
    assert plan["objectif"] is None and plan["rr"] is None and plan["stop"] < plan["entree"]
    assert "sans_sortie_gagnante" in cles(S.verifier(S.normaliser(base(sans_objectif=True))))
    json.dumps(S.film(h, s, "X"), allow_nan=False)


def test_moyenne_simple_par_condition():
    h = cours()
    simple = [{"type": "tendance_ma", "periode": 30, "position": "dessus", "moyenne": "simple"}]
    attendu = h["Close"] > h["Close"].rolling(30).mean()
    assert (S.masques(h, S.normaliser(base(conditions=simple))["conditions"])["0:tendance_ma"] == attendu).all()
    assert [x["cle"] for x in S.film(h, S.normaliser(base(conditions=simple)), "X")["superpositions"]] == ["sma30"]


ORIGINE = {"sens": "achat", "lien": "toutes", "bougie": "j", "stop": 2, "suit": False, "but": 2, "duree": 40,
           "sortie": None, "risque": 1, "versions": 3, "monde": "or", "actifs": ["or", "ble"], "nom": "Mon or",
           "conditions": [{"k": "cassure", "sens": "haut", "n": 20}], "veille": False}


def test_origine_refusee_quand_elle_decide_d_un_achat():
    faux = [{"conditions": []}, {"conditions": None}, {"conditions": ORIGINE["conditions"] * 6}, {"actifs": []},
            {"actifs": ["xyz"]}, {"actifs": ["al", 5]}, {"actifs": ["al"] * 6}, {"stop": 0}, {"stop": "2"},
            {"stop": True}, {"stop": float("nan")}, {"stop": 10 ** 400}, {"but": -1}, {"duree": 12.5}, {"duree": 500},
            {"risque": 50}, {"sens": "long"}, {"lien": 1}, {"bougie": "h"}, {"suit": "oui"}, {"sortie": {"k": "zz"}},
            {"sortie": []}, {"conditions": [{"k": "tendance", "sens": "haut", "n": 50}]},
            {"conditions": [{"k": "tendance", "sens": "sur"}]}, {"conditions": [{"k": "tendance", "sens": "sur", "n": 5}]},
            {"conditions": [{"k": "croisement", "sens": "sur", "a": 50, "b": 20}]}, {"conditions": [{"k": ["rsi"]}]}]
    for f in faux:
        with pytest.raises(S.OrigineInvalide):
            S.lire_origine({**ORIGINE, **f})
    # le reste se corrige, et se dit
    lue, ignores = S.lire_origine({**ORIGINE, "versions": "x", "monde": "lune", "couleur": 1, "veille": 3,
                                   "actifs": ["or", "GC=F"], "but": 40})
    assert [i["champ"] for i in ignores] == ["couleur", "actifs[1]", "versions", "monde", "veille"]
    assert (lue["actifs"], lue["monde"], lue["versions"], lue["but"], lue["veille"]) == (["or"], "or", 1, 20, False)


def test_or_et_loreal_ne_se_confondent_pas():
    assert A.symbole("or") == "GC=F" and A.symbole("oreal") == "OR.PA" and A.symbole("OR") == "OR"
    assert A.identifiant("OR.PA") == "oreal" and A.identifiant("TTE.PA") == "TTE.PA"
    assert [A.monde(x) for x in ("TTE.PA", "7203.T", "DOGE-USD", "HG=F", "EURCHF=X", "KO", "BRK-B")] == \
           ["europe", "asie", "crypto", "or", "devises", "usa", "usa"]
    assert A.symbole("mc.pa") is None and A.symbole(None) is None and A.symbole("A B") is None


def test_une_ancienne_strategie_traduite_et_ce_qui_change():
    s = S.normaliser(base(actifs=["MC.PA", "KO"], sens="vente", unite="1wk", conditions=[
        {"type": "croisement_ma", "rapide": 37, "lente": 90, "sens": "baissier"}, {"type": "volume", "multiple": 1.35}]))
    o, ecarts = S.vers_origine(s)
    assert o["conditions"] == [{"k": "croisement", "sens": "sous", "a": 37, "b": 90}, {"k": "volume", "x": 1.35}]
    assert (o["actifs"], o["monde"], o["bougie"], o["sens"]) == (["lvmh", "KO"], "europe", "s", "vente")
    assert len(ecarts) == 2
    assert S.lire_origine(o)[1] == []
    # aller et retour : les mêmes règles, à la façon de compter près
    r = S.vers_regles(o)
    for c in r["conditions"]:
        c.pop("moyenne", None)
    assert {**r, "calcul": "moteur"} == s
    # le score du moteur n'existe pas dans l'atelier
    s = S.normaliser(base(conditions=[{"type": "score_nimbo", "min": 60}]))
    assert S.vers_origine(s)[0] is None


# ── Les routes ─────────────────────────────────────────────────────────────

def _compte():
    n = int(time.time() * 1000) * 1000 + random.randrange(1000)
    ip = {"X-Forwarded-For": ".".join(str(random.randrange(1, 250)) for _ in range(4))}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"regles.{n}@example.com", "password": "Bonjour2026", "username": f"regles{n % 10**9}"}).json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}", **ip}


def _envoyer(h, **corps):
    return client.post("/api/strategies", headers=h, json=corps)


def _liste(h):
    return client.get("/api/strategies", headers=h).json()["strategies"]


def _activer(h, sid, **o):
    return client.post(f"/api/strategies/{sid}/activer", headers=h, **o)


def test_l_origine_suffit_et_revient_telle_quelle():
    _, h = _compte()
    r = _envoyer(h, origine=ORIGINE)
    assert r.status_code == 200
    d = r.json()
    s = d["strategie"]
    assert d["ignores"] == [] and s["origine"] == ORIGINE and s["lecture_seule"] is False and s["ecarts"] == []
    assert s["regles"]["actifs"] == ["GC=F", "ZW=F"] and s["regles"]["calcul"] == "atelier"
    assert s["active"] is False and s["surveillable"] is True and s["maj"]
    # modifiée : même identifiant, et la liste dit la même chose
    neuve = {**ORIGINE, "nom": "Mon or 2", "stop": 3.25, "lien": "une", "suit": True, "but": 20, "versions": 4,
             "sortie": {"k": "tendance", "sens": "sous", "n": 50}}
    r = _envoyer(h, origine=neuve, id=s["id"]).json()["strategie"]
    assert r["id"] == s["id"] and r["origine"] == neuve and _liste(h) == [r]
    assert (r["nom"], r["regles"]["sans_objectif"], r["regles"]["suit"]) == ("Mon or 2", True, True)


def test_les_refus_disent_pourquoi():
    _, h = _compte()
    for corps, statut, code in (({}, 400, "strategie_invalide"), ({"origine": {**ORIGINE, "stop": 0}}, 400, "strategie_invalide"),
                                ({"origine": {**ORIGINE, "pourquoi": "é" * 4000}}, 413, "trop_long"),
                                ({"origine": ORIGINE, "id": 2**31 - 1}, 404, "introuvable"),
                                ({"regles": {}}, 400, "strategie_invalide")):
        r = _envoyer(h, **corps)
        assert (r.status_code, r.json()["code"]) == (statut, code) and r.json()["detail"].endswith(".")
    assert _envoyer(h, origine=ORIGINE, id=2**40).status_code == 422
    assert _activer(h, 2**40).status_code == 422
    assert client.post("/api/strategies", json={"origine": ORIGINE}).status_code in (401, 403)
    # ce qui n'a pas été gardé est dit
    r = _envoyer(h, origine={**ORIGINE, "couleur": "bleu"}).json()
    assert [i["champ"] for i in r["ignores"]] == ["couleur"] and "couleur" not in r["strategie"]["origine"]


def test_ce_qui_est_arrondi_ou_remplace_est_dit():
    lue, ignores = S.lire_origine({**ORIGINE, "stop": 2.123456, "but": 25, "nom": {"a": 1}, "risque": 1 / 3,
                                   "conditions": [{"k": "volume", "x": 1.23456789}]})
    assert (lue["stop"], lue["but"], lue["nom"], lue["conditions"]) == (2.1235, 20, "Ma stratégie", [{"k": "volume", "x": 1.2346}])
    assert {i["champ"] for i in ignores} == {"stop", "nom", "risque", "conditions[0].x"}
    assert S.lire_origine(lue) == (lue, [])


@pytest.mark.parametrize("resume", ['{"x": NaN}', '{"x": 1e999}', '{"x": "\\ud800"}', '{"x": "' + "a" * 20001 + '"}'])
def test_un_resume_de_test_illisible_ne_ferme_pas_la_liste(resume):
    """Gardé tel quel, il faisait répondre 500 à chaque lecture des stratégies."""
    uid, h = _compte()
    regles = json.dumps({"nom": "A", "actifs": ["AAPL"], "conditions": [{"type": "rsi", "seuil": 30}]})
    r = client.post("/api/strategies", headers={**h, "Content-Type": "application/json"},
                    content='{"regles": ' + regles[:-1] + ', "_test": ' + resume + "}}")
    assert r.status_code == 200 and r.json()["strategie"]["dernier_test"] is None
    assert [i["champ"] for i in r.json()["ignores"]] == ["_test"]
    # et une ligne déjà écrite ainsi se relit
    asyncio.run(execute_write("UPDATE strategies SET dernier_test = ? WHERE user_id = ?", (resume, uid)))
    assert len(resume) > 20000 or _liste(h)[0]["dernier_test"] is None


def test_une_condition_illisible_n_est_pas_une_panne():
    _, h = _compte()
    r = client.post("/api/strategies/verifier", headers=h, json={"regles": {"conditions": [{"type": ["rsi"]}], "actifs": ["AAPL"]}})
    assert r.status_code == 200 and r.json()["bloquante"] is True
    assert [i["champ"] for i in r.json()["ignores"]] == ["conditions[0]"]


def test_les_anciennes_ont_une_origine():
    uid, h = _compte()
    regles = {"nom": "Ancienne", "actifs": ["AI.PA"], "conditions": [{"type": "rsi", "seuil": 30, "mode": "repasse_dessus"}]}
    s = _envoyer(h, regles={**regles, "_test": {"r_moyen": 0.2}}).json()["strategie"]
    assert s["active"] is True and s["origine"]["conditions"] == [{"k": "rsi", "sens": "remonte", "v": 30}]
    assert s["origine"]["actifs"] == ["al"] and s["origine"]["veille"] is True and s["dernier_test"] == {"r_moyen": 0.2}
    # une ligne d'avant, écrite sans origine ni les nouveaux réglages
    now = datetime.now(timezone.utc).isoformat()
    for cond in ({"type": "score_nimbo", "min": 60}, {"type": "macd", "mode": "dessus"}):
        asyncio.run(execute_write(
            "INSERT INTO strategies (user_id, nom, regles, active, created_at, updated_at) VALUES (?, 'Vieille', ?, 0, ?, ?)",
            (uid, json.dumps({"nom": "Vieille", "actifs": ["AAPL"], "conditions": [cond]}), now, now)))
    macd, score = _liste(h)[:2]
    assert (score["origine"], score["lecture_seule"]) == (None, True)
    assert macd["origine"]["conditions"] == [{"k": "macd", "sens": "sur"}] and macd["ecarts"] and not macd["lecture_seule"]
    # reprise dans l'atelier : ses règles changent, son ancien test ne vaut plus
    r = _envoyer(h, origine=s["origine"], id=s["id"]).json()["strategie"]
    assert r["regles"]["calcul"] == "atelier" and r["dernier_test"] is None and r["active"] is True


def test_une_seule_active_et_l_ordre_est_explicite():
    _, h = _compte()
    a, b = (_envoyer(h, origine=ORIGINE).json()["strategie"]["id"] for _ in range(2))
    actives = lambda: [s["id"] for s in _liste(h) if s["active"]]
    assert actives() == []
    for _ in range(2):   # le redire ne change rien
        assert _activer(h, a, json={"active": True}).json() == {"id": a, "active": True}
    assert _activer(h, b, json={"active": True}).json()["active"] is True and actives() == [b]
    # éteindre celle qui ne l'est pas n'éteint pas l'autre
    assert _activer(h, a, json={"active": False}).json()["active"] is False and actives() == [b]
    # sans corps : la bascule
    assert _activer(h, b).json()["active"] is False and actives() == []
    assert _activer(h, b).json()["active"] is True and actives() == [b]
    assert [s["origine"]["veille"] for s in _liste(h) if s["id"] == b] == [True]


def test_les_strategies_des_autres_sont_introuvables():
    _, h = _compte()
    sid = _envoyer(h, origine=ORIGINE).json()["strategie"]["id"]
    _, autre = _compte()
    assert _activer(autre, sid, json={"active": True}).status_code == 404
    assert _envoyer(autre, origine={**ORIGINE, "nom": "Volée"}, id=sid).status_code == 404
    client.delete(f"/api/strategies/{sid}", headers=autre)
    assert [s["nom"] for s in _liste(h)] == ["Mon or"] and _liste(autre) == []


@pytest.mark.parametrize("bougie", ["q", "m"])
def test_un_rythme_rapide_se_garde_sans_surveillance(bougie):
    _, h = _compte()
    s = _envoyer(h, origine={**ORIGINE, "duree": 20, "veille": True}).json()["strategie"]
    assert s["active"] is True and s["origine"]["veille"] is True
    # passée à un rythme rapide, elle quitte la surveillance
    s = _envoyer(h, origine={**ORIGINE, "duree": 20, "bougie": bougie, "veille": True}, id=s["id"]).json()["strategie"]
    assert s["origine"]["bougie"] == bougie and s["active"] is False and s["origine"]["veille"] is False
    assert s["surveillable"] is False and "minutes" in s["raison"]
    r = _activer(h, s["id"], json={"active": True})
    assert r.status_code == 400 and r.json()["code"] == "non_surveillable" and _activer(h, s["id"]).status_code == 400
    for chemin in ("backtest", "film"):
        r = client.post(f"/api/strategies/{chemin}", headers=h, json={"regles": s["regles"], "symbol": "GC=F"})
        assert r.status_code == 400 and r.json()["code"] == "rythme"


def test_deux_demandes_en_meme_temps():
    """Neuf stratégies, puis cinq envois et des activations au même instant."""
    uid, h = _compte()
    ids = [_envoyer(h, origine=ORIGINE).json()["strategie"]["id"] for _ in range(9)]
    moi = {"id": uid}

    async def ensemble():
        envois = [R.sauvegarder(R.Sauvegarde(origine={**ORIGINE, "veille": True}), moi) for _ in range(5)]
        gestes = [R.activer(i, R.Activation(active=True), moi) for i in ids[:4]]
        return await asyncio.gather(*envois, *gestes)
    r = asyncio.run(ensemble())
    assert sum(isinstance(x, dict) for x in r[:5]) == 1
    n = asyncio.run(execute_query("SELECT COUNT(*) AS n, SUM(active) AS a FROM strategies WHERE user_id = ?", (uid,)))[0]
    assert (int(n["n"]), int(n["a"])) == (10, 1)
    r = _envoyer(h, origine=ORIGINE)
    assert r.status_code == 400 and r.json()["code"] == "limite" and "10" in r.json()["detail"]


def test_le_signal_du_jour_par_la_route(monkeypatch):
    _, h = _compte()
    assert client.get("/api/strategies/active/signal?symbol=GC=F", headers=h).json() == {"strategie": None, "autres": 0}
    hist = cours(pente=0.004)

    async def faux(symbol, period="1mo", interval="1d"):
        return hist
    monkeypatch.setattr(R, "fetch_ohlcv", faux)
    o = {**ORIGINE, "conditions": [{"k": "tendance", "sens": "sur", "n": 50}, {"k": "volume", "x": 5}], "lien": "une"}
    sid = _envoyer(h, origine=o).json()["strategie"]["id"]
    # écrite, pas surveillée : l'écran ne doit pas proposer d'en composer une première
    assert client.get("/api/strategies/active/signal?symbol=GC=F", headers=h).json() == {"strategie": None, "autres": 1}
    _activer(h, sid, json={"active": True})
    sig = client.get("/api/strategies/active/signal?symbol=GC=F", headers=h).json()["signal"]
    assert sig["reunies"] is True and sig["manquantes"] == 0 and [c["ok"] for c in sig["conditions"]] == [True, False]
    assert sig["plan"]["objectif"] > sig["plan"]["entree"]
    # sans objectif, l'ancien écran d'analyse ne doit pas recevoir un plan troué
    _envoyer(h, origine={**o, "but": 20, "suit": True}, id=sid)
    sig = client.get("/api/strategies/active/signal?symbol=GC=F", headers=h).json()["signal"]
    assert sig["plan"] is None and sig["plan_sans_objectif"]["stop"] < sig["plan_sans_objectif"]["entree"]


def test_rejeu_par_la_route_avec_des_moyennes_chaudes(monkeypatch):
    _, h = _compte()
    demandes = []

    async def faux(symbol, period="1mo", interval="1d"):
        demandes.append((symbol, period, interval))
        return cours(n=1500)
    monkeypatch.setattr(R, "fetch_ohlcv", faux)
    s = _envoyer(h, origine=ORIGINE).json()["strategie"]
    r = client.post("/api/strategies/backtest", headers=h, json={"regles": {**s["regles"], "truc": 1}}).json()
    assert r["resultat"]["stats"]["trades"] > 5 and [i["champ"] for i in r["ignores"]] == ["truc"]
    assert demandes == [("GC=F", "10y", "1d"), ("ZW=F", "10y", "1d")]


def test_les_semaines_de_l_atelier_sont_faites_avec_les_jours(monkeypatch):
    """Comme dans le navigateur. Les anciennes stratégies gardent les semaines de la source."""
    _, h = _compte()
    demandes = []

    async def faux(symbol, period="1mo", interval="1d"):
        demandes.append((period, interval))
        return cours(n=2600)
    monkeypatch.setattr(R, "fetch_ohlcv", faux)
    s = _envoyer(h, origine={**ORIGINE, "bougie": "s", "actifs": ["or"], "veille": True}).json()["strategie"]
    r = client.post("/api/strategies/film", headers=h, json={"regles": s["regles"], "symbol": "GC=F"}).json()
    assert len(r["dates"]) in (520, 521)
    assert client.get("/api/strategies/active/signal?symbol=GC=F", headers=h).json()["signal"]["possible"] is True
    assert demandes == [("10y", "1d")] * 2
    ancienne = {**base(actifs=["GC=F"]), "unite": "1wk"}
    client.post("/api/strategies/film", headers=h, json={"regles": ancienne, "symbol": "GC=F"})
    assert demandes[-1] == ("10y", "1wk")
