"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { BellPlus, X } from "lucide-react";
import { Button, EASE, FormError, Text, useMouvementReduit } from "@/components/design-system";
import { alertsAPI, type PriceAlert } from "@/lib/api";
import { etatPush } from "@/lib/push";

/**
 * « Me prévenir à un prix », sous l'avis de Nord.
 *
 * Le serveur surveillait déjà les alertes toutes les trois minutes, même site
 * fermé, et la notification était prête : il manquait le bouton pour en
 * créer une. C'est le geste le plus simple pour se donner un rendez-vous avec
 * un actif, au lieu d'attendre de repasser par hasard.
 *
 * Les prix proposés sont ceux que l'analyse vient de montrer (l'objectif, le
 * stop, la résistance, le support), et le sens se déduit tout seul : un prix
 * au-dessus du cours actuel prévient quand il est atteint en montant, un prix
 * en dessous, en descendant. Une alerte qui se déclencherait tout de suite
 * n'est donc jamais créée par erreur.
 */

export interface PrixRepere { libelle: string; prix: number }

function lirePrix(texte: string): number | null {
  const n = Number(texte.replace(/[\s  ]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function MePrevenir({ symbol, nom, cours, assetPrice, reperes }: {
  symbol: string;
  nom: string;
  cours: number;
  assetPrice: (v: number) => string;
  reperes: PrixRepere[];
}) {
  const reduit = useMouvementReduit();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [note, setNote] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [cree, setCree] = useState<PriceAlert | null>(null);
  const [miennes, setMiennes] = useState<PriceAlert[]>([]);
  const [pushActif, setPushActif] = useState(true);

  const charger = useCallback(() => {
    alertsAPI.list()
      .then((d) => setMiennes((d.alerts || []).filter((a) => a.symbol === symbol && a.status === "active")))
      .catch(() => {});
  }, [symbol]);

  useEffect(() => { charger(); setCree(null); setSaisie(""); setNote(""); setErreur(""); }, [charger]);
  useEffect(() => {
    if (ouvert) etatPush().then((e) => setPushActif(e === "actif" || e === "non_configure")).catch(() => {});
  }, [ouvert]);

  const prix = lirePrix(saisie);
  const sens: "above" | "below" | null = prix == null || !cours ? null : prix > cours ? "above" : prix < cours ? "below" : null;
  const ecart = prix != null && cours ? ((prix - cours) / cours) * 100 : null;
  // Un même prix n'est proposé qu'une fois : l'objectif est souvent posé
  // pile sur la résistance, et deux boutons identiques font douter.
  const choix = reperes
    .filter((r) => r.prix > 0 && Math.abs(r.prix - cours) / cours > 0.0005)
    .filter((r, i, l) => l.findIndex((x) => assetPrice(x.prix) === assetPrice(r.prix)) === i);

  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    if (prix == null) return setErreur("Indiquez un prix, par exemple " + assetPrice(cours * 1.02) + ".");
    if (!sens) return setErreur("Ce prix est le cours actuel\u00a0: choisissez un prix au-dessus ou en dessous.");
    setOccupe(true);
    try {
      const a = await alertsAPI.create(symbol, sens, prix, note.trim());
      setCree(a);
      setSaisie(""); setNote("");
      charger();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "L’alerte n’a pas pu être créée. Réessayez dans un instant.");
    } finally { setOccupe(false); }
  };

  const supprimer = async (a: PriceAlert) => {
    setMiennes((l) => l.filter((x) => x.id !== a.id));
    try { await alertsAPI.remove(a.id); } catch { charger(); }
  };

  const sensTexte = (d: "above" | "below") => (d === "above" ? "au-dessus de" : "en dessous de");
  const champ = {
    backgroundColor: "var(--cap-surface-2)", color: "var(--cap-ink)",
  };

  return (
    // Posé à côté d'autres gestes : toute la largeur une fois ouvert, ou quand des alertes sont déjà posées.
    <div className={ouvert || miennes.length > 0 ? "basis-full" : undefined}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => setOuvert((v) => !v)}
          aria-expanded={ouvert}
          aria-controls="me-prevenir"
          className="cap-lien inline-flex min-h-[44px] items-center gap-2"
        >
          <BellPlus className="h-5 w-5" aria-hidden />
          Me prévenir à un prix
        </button>
        {miennes.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={`Vos alertes sur ${nom}`}>
            {miennes.map((a) => (
              <li key={a.id} className="inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-[0.9375rem]"
                style={{ backgroundColor: "var(--cap-surface)", color: "var(--cap-ink-2)" }}>
                {a.direction === "above" ? "Au-dessus de" : "En dessous de"} <span className="cap-num" style={{ color: "var(--cap-ink)" }}>{assetPrice(a.target)}</span>
                <button type="button" onClick={() => supprimer(a)} aria-label={`Supprimer l’alerte ${sensTexte(a.direction)} ${assetPrice(a.target)}`}
                  className="cap-icone">
                  <X className="h-5 w-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div
            id="me-prevenir"
            initial={reduit ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduit ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.32, ease: EASE }}
            className="overflow-hidden"
          >
            {cree ? (
              <div className="mt-3 cap-encart !bg-[color:var(--cap-surface)]" role="status">
                <p className="font-bold" style={{ color: "var(--cap-ink)" }}>
                  C’est noté&nbsp;: vous serez prévenu quand {nom} passera {sensTexte(cree.direction)} {assetPrice(cree.target)}.
                </p>
                <Text size="small" className="mt-1">
                  Le cours est vérifié toutes les trois minutes, même quand le site est fermé.
                  {!pushActif && <> Pour être prévenu sur votre téléphone, <Link href="/settings?section=notifications" className="cap-lien">activez les notifications</Link>.</>}
                </Text>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
                  <button type="button" onClick={() => setCree(null)} className="cap-lien">Créer une autre alerte</button>
                  <Link href="/settings?section=notifications" className="cap-lien">Gérer mes alertes</Link>
                </div>
              </div>
            ) : (
              <form onSubmit={creer} className="mt-3 flex flex-col gap-3" noValidate>
                {choix.length > 0 && (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Prix proposés">
                    {choix.map((r) => {
                      const actif = prix != null && Math.abs(prix - r.prix) < 1e-9;
                      return (
                        <button key={r.libelle} type="button"
                          onClick={() => setSaisie(String(Number(r.prix.toPrecision(8))).replace(".", ","))}
                          aria-pressed={actif}
                          className="cap-pastille">
                          {r.libelle}{" "}
                          <span className="cap-num font-medium">{assetPrice(r.prix)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className="flex min-w-0 flex-col gap-1 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
                    Prix
                    <input
                      id={`alerte-prix-${symbol}`}
                      inputMode="decimal"
                      value={saisie}
                      onChange={(e) => setSaisie(e.target.value)}
                      placeholder={assetPrice(cours).replace(/[^\d,.\s ]/g, "").trim()}
                      className="cap-champ sm:!w-44"
                    />
                  </label>
                  <label className="flex min-w-0 flex-1 flex-col gap-1 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
                    Pourquoi (facultatif)
                    <input
                      id={`alerte-note-${symbol}`}
                      value={note}
                      maxLength={140}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Cassure de la résistance, entrée possible…"
                      className="cap-champ"
                    />
                  </label>
                  <Button type="submit" size="md" disabled={occupe} className="w-full sm:w-auto">{occupe ? "Création…" : "Créer l’alerte"}</Button>
                </div>
                <p className="text-[0.9375rem] leading-relaxed" style={{ color: "var(--cap-ink-3)" }} aria-live="polite">
                  {sens && ecart != null
                    ? <>Vous serez prévenu quand {nom} passera {sensTexte(sens)} {assetPrice(prix!)}, à {Math.abs(ecart).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}&nbsp;% {ecart > 0 ? "au-dessus" : "en dessous"} du cours actuel ({assetPrice(cours)}).</>
                    : <>Choisissez un prix proposé ou tapez le vôtre. Le cours actuel est de {assetPrice(cours)}.</>}
                </p>
                {erreur && <FormError>{erreur}</FormError>}
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
