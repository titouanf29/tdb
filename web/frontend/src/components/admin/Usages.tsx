"use client";

import { useEffect, useState } from "react";
import { adminAPI, type UsageDuSite } from "@/lib/api";
import { EmptyState, Panel, SegmentedControl, Text } from "@/components/design-system";
import { pluriel } from "./outils";

/** Ce que font les gens, en gros. Le serveur ne rend que des comptes : ni
 *  actif, ni question, ni montant n'arrivent jusqu'ici. */
export function Usages() {
  const [liste, setListe] = useState<UsageDuSite[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [periode, setPeriode] = useState<"jours_7" | "jours_30">("jours_7");
  useEffect(() => { adminAPI.usages().then((d) => setListe(d.usages)).catch(() => setErreur(true)); }, []);

  if (erreur) return <Panel><EmptyState title="Chiffres indisponibles" description="Réessayez dans un instant." /></Panel>;
  if (!liste) return <Panel><Text size="small">Calcul en cours…</Text></Panel>;

  const rangee = [...liste].sort((a, b) => b[periode].personnes - a[periode].personnes || b[periode].fois - a[periode].fois);
  const max = Math.max(1, ...rangee.map((u) => u[periode].personnes));

  return (
    <Panel title="Ce que font les gens" hint="Sans l’équipe. Des nombres seulement, jamais ce qu’une personne a écrit, cherché ou acheté.">
      <SegmentedControl aria-label="Période" value={periode} onChange={setPeriode}
        options={[{ value: "jours_7", label: "7 derniers jours" }, { value: "jours_30", label: "30 derniers jours" }]} />
      <ul className="mt-6 space-y-5">
        {rangee.map((u) => {
          const v = u[periode];
          return (
            <li key={u.cle}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4" style={{ color: "var(--cap-ink)" }}>
                <span className="text-[1rem] font-semibold">{u.libelle}</span>
                <span className="cap-num text-[1rem]">
                  {v.personnes ? `${pluriel(v.personnes, "personne")}, ${v.fois.toLocaleString("fr-FR")} fois` : "personne"}
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-2.5 overflow-hidden rounded-r-[4px]" style={{ backgroundColor: "var(--cap-surface-2)" }}>
                <div className="h-full rounded-r-[4px]" style={{ width: `${(v.personnes / max) * 100}%`, backgroundColor: "var(--cap-ocean)" }} />
              </div>
            </li>
          );
        })}
      </ul>
      <Text size="small" className="mt-6">
        La barre compare le nombre de personnes. Le jeu, la presse, les questions à Nord et les analyses comptent au plus une fois
        toutes les dix minutes&nbsp;: le «&nbsp;nombre de fois&nbsp;» est donc un minimum.
      </Text>
    </Panel>
  );
}
