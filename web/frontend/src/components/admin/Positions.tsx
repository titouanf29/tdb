"use client";

import { sommeSignee } from "@/lib/typo";
import { useCallback, useEffect, useState } from "react";
import { adminAPI, type AdminPosition } from "@/lib/api";
import { fr } from "@/lib/SettingsContext";
import { Button, Num, Panel, SegmentedControl, Text } from "@/components/design-system";
import { Confirmer } from "./Confirmer";
import { leJour, pluriel } from "./outils";

/**
 * Les achats fictifs, sans dire à qui ils sont : l'actif, le montant et la date suffisent pour retrouver celui dont
 * quelqu'un nous parle. On ne vient ici que pour en fermer un qui n'a pas de sens ou qui reste coincé.
 */

export function Positions({ money }: { money: (v: number) => string }) {
  const [statut, setStatut] = useState<"open" | "closed" | "all">("open");
  const [rows, setRows] = useState<AdminPosition[]>([]);
  const [total, setTotal] = useState(0);
  const [charge, setCharge] = useState(true);
  const [aFermer, setAFermer] = useState<AdminPosition | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [rate, setRate] = useState(false);

  const charger = useCallback(async () => {
    setCharge(true);
    try {
      const d = await adminAPI.getPositions(statut, 1, 50);
      setRows(d.positions || []);
      setTotal(d.total || 0);
      setRate(false);
    } catch {
      setRate(true);
    } finally {
      setCharge(false);
    }
  }, [statut]);

  useEffect(() => { charger(); }, [charger]);

  const fermer = async () => {
    if (!aFermer) return;
    setOccupe(true);
    setErreur("");
    try {
      await adminAPI.forceClosePosition(aFermer.id);
      setAFermer(null);
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Cet achat n’a pas pu être fermé.");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <>
      <Panel
        title="Achats fictifs"
        hint="Pour débloquer un achat fictif resté coincé."
        repliable="admin_positions"
      >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Text size="caption" as="span">{pluriel(total, "achat")}</Text>
            <SegmentedControl
              size="md"
              options={[
                { value: "open", label: "En cours" },
                { value: "closed", label: "Fermés" },
                { value: "all", label: "Tous" },
              ]}
              value={statut}
              onChange={(v) => setStatut(v as typeof statut)}
              aria-label="Quels achats"
            />
          </div>
        {charge ? (
          <Text size="small">Chargement…</Text>
        ) : rate ? (
          <Text size="small" tone="ink">La liste n’a pas pu être lue. Réessayez dans un instant.</Text>
        ) : rows.length === 0 ? (
          <Text size="small">{statut === "open" ? "Personne n’a d’achat en cours en ce moment." : "Aucun achat ici."}</Text>
        ) : (
          <ul className="cap-lignes">
            {rows.map((p) => {
              const levierFort = (p.leverage ?? 1) >= 10;
              return (
                <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold" style={{ color: "var(--cap-ink)" }}>
                        {p.symbol}
                      </span>
                      <span className="rounded-full px-2.5 py-0.5 text-[0.9375rem]"
                            style={{ backgroundColor: "var(--cap-surface-2)", color: "var(--cap-ink-3)" }}>
                        {p.direction === "LONG" ? "Achat" : "Vente"}
                      </span>
                      {/* Le levier n'est signalé que lorsqu'il est extrême :
                          l'afficher sur chaque ligne le rendrait invisible. */}
                      {levierFort && (
                        <span className="rounded-full px-2.5 py-0.5 text-[0.9375rem]"
                              style={{ backgroundColor: "var(--cap-down-soft)", color: "var(--cap-ink)" }}>
                          levier ×{p.leverage}
                        </span>
                      )}
                    </div>
                    <Text size="caption" className="mt-1">
                      {leJour(p.created_at)}, {money(p.amount)} engagés
                      {!levierFort && (p.leverage ?? 1) > 1 ? `, levier ×${p.leverage}` : ""}
                      {", entrée "}{fr(p.entry_price, p.entry_price >= 100 ? 2 : 5)}
                    </Text>
                  </div>

                  <div className="flex items-center gap-4">
                    {p.status === "closed" ? (
                      <Num tone={(p.realized_pnl ?? 0) >= 0 ? "up" : "down"} className="text-[0.9375rem]">
                        {p.realized_pnl != null
                          ? `${sommeSignee(p.realized_pnl, money)}`
                          : ""}
                      </Num>
                    ) : (
                      <Button variant="quiet" size="md" onClick={() => { setAFermer(p); setErreur(""); }}>
                        Fermer
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Confirmer question={aFermer && `Fermer cet achat de ${aFermer.symbol}\u00a0?`} oui="Fermer cet achat" occupe={occupe} erreur={erreur}
        onOui={fermer} onNon={() => setAFermer(null)}>
        {aFermer && (
          <Text size="small" tone="ink">
            Ouvert le {leJour(aFermer.created_at)}, {money(aFermer.amount)} engagés{(aFermer.leverage ?? 1) > 1 ? ` avec un levier ×${aFermer.leverage}` : ""}. Il
            sera fermé sans gain ni perte, et l’argent engagé rendu. La personne n’en sera pas avertie.
          </Text>
        )}
      </Confirmer>
    </>
  );
}
