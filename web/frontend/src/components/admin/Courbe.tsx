"use client";

import { useState } from "react";
import type { Aujourdhui } from "@/lib/api";
import { Panel, SegmentedControl } from "@/components/design-system";
import { jourSeul, pluriel } from "./outils";

/**
 * Trente jours, une barre par jour. Une seule mesure à la fois : à 390 pixels,
 * deux séries côte à côte faisaient des traits illisibles. Le doigt ou la
 * souris donne le jour touché ; le tableau replié donne tout, au clavier aussi.
 */
export function Courbe({ courbe }: Readonly<{ courbe: Aujourdhui["courbe"] }>) {
  const [mesure, setMesure] = useState<"venus" | "nouveaux">("venus");
  const [pointe, setPointe] = useState<number | null>(null);
  if (!courbe.length) return null;

  const max = Math.max(1, ...courbe.map((c) => c[mesure]));
  const vu = courbe[Math.min(pointe ?? courbe.length - 1, courbe.length - 1)];
  const phrase = (c: Aujourdhui["courbe"][number]) =>
    mesure === "venus" ? pluriel(c.venus, "personne venue", "personnes venues") : pluriel(c.nouveaux, "nouveau compte", "nouveaux comptes");
  const court = (j: string) => jourSeul(j, { day: "numeric", month: "short" });

  const viser = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * courbe.length);
    setPointe(Math.max(0, Math.min(courbe.length - 1, i)));
  };

  return (
    <Panel title="Jour par jour" hint="Les 30 derniers jours. Touchez une barre pour lire un jour.">
      <SegmentedControl
        options={[{ value: "venus", label: "Personnes venues" }, { value: "nouveaux", label: "Inscriptions" }]}
        value={mesure} onChange={setMesure} aria-label="Ce que montre le graphique" />

      <p className="mt-5 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
        <strong className="cap-num font-semibold" style={{ color: "var(--cap-ink)" }}>{phrase(vu)}</strong>
        {" "}{jourSeul(vu.jour, { weekday: "long", day: "numeric", month: "long" })}
      </p>

      <div className="mt-3 flex items-start gap-2">
        <div className="relative min-w-0 flex-1">
          <div aria-hidden className="absolute inset-x-0 top-0 border-t" style={{ borderColor: "var(--cap-line)" }} />
          <div
            role="img"
            aria-label={`${mesure === "venus" ? "Personnes venues" : "Nouveaux comptes"} chaque jour, de ${courbe[0][mesure]} le ${court(courbe[0].jour)} à ${courbe[courbe.length - 1][mesure]} aujourd'hui. Le plus haut : ${max}.`}
            className="flex h-40 touch-pan-y items-end gap-[2px] border-b"
            style={{ borderColor: "var(--cap-line-strong)" }}
            onPointerMove={viser} onPointerDown={viser} onPointerLeave={() => setPointe(null)}
          >
            {courbe.map((c) => (
              <span key={c.jour} className="flex h-full min-w-0 flex-1 items-end">
                <span className="block w-full rounded-t-[4px] transition-[background-color] duration-150"
                  style={{
                    height: c[mesure] ? `${Math.max(2, (c[mesure] / max) * 100)}%` : 0,
                    backgroundColor: c === vu ? "var(--cap-ink)" : "var(--cap-ocean)",
                  }} />
              </span>
            ))}
          </div>
          <div aria-hidden className="mt-1.5 flex justify-between text-[0.82rem]" style={{ color: "var(--cap-ink-2)" }}>
            <span>{court(courbe[0].jour)}</span>
            <span>{court(courbe[Math.floor(courbe.length / 2)].jour)}</span>
            <span>aujourd&apos;hui</span>
          </div>
        </div>
        <span aria-hidden className="cap-num -mt-2 text-[0.82rem]" style={{ color: "var(--cap-ink-2)" }}>{max}</span>
      </div>

      <details className="mt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.92rem] font-semibold underline decoration-[color:var(--cap-ambre)] decoration-2 underline-offset-[6px]"
          style={{ color: "var(--cap-ink)" }}>Voir tous les chiffres</summary>
        <table className="mt-2 w-full text-[0.92rem]">
          <thead><tr style={{ color: "var(--cap-ink-2)" }}>
            {["Jour", "Venues", "Nouveaux"].map((t, i) => <th key={t} scope="col" className={`py-2 font-semibold ${i ? "text-right" : "text-left"}`}>{t}</th>)}
          </tr></thead>
          <tbody>
            {[...courbe].reverse().map((c) => (
              <tr key={c.jour} className="border-t" style={{ borderColor: "var(--cap-line)" }}>
                <th scope="row" className="py-1.5 text-left font-normal" style={{ color: "var(--cap-ink-2)" }}>{jourSeul(c.jour, { weekday: "short", day: "numeric", month: "short" })}</th>
                <td className="cap-num py-1.5 text-right">{c.venus}</td>
                <td className="cap-num py-1.5 text-right">{c.nouveaux}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Panel>
  );
}
