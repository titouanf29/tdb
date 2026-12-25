"use client";

import { useEffect, useState } from "react";
import { adminAPI, type CaseRetour, type Retention as Donnees } from "@/lib/api";
import { EmptyState, Panel, Text } from "@/components/design-system";
import { jourSeul, leJour, pluriel } from "./outils";

/**
 * Qui revient : par semaine d'inscription, puis le chemin d'arrivée. Les
 * définitions sont celles de backend/api/services/retention.py.
 *
 * Un petit nombre se dit « 3 sur 7 » : « 43 % » donnerait à trois personnes
 * l'air d'une tendance.
 */
function dire(c: CaseRetour): string {
  if (c.etat === "pas_encore") return "pas encore";
  if (c.etat === "vide" || c.taux == null) return "";
  return c.petit ? `${c.oui}\u00a0sur\u00a0${c.total}` : `${Math.round(c.taux)}\u00a0%`;
}

const COLONNES = [["lendemain", "Le lendemain"], ["jours_7", "7 jours après"], ["jours_30", "30 jours après"]] as const;

export function Retention() {
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { adminAPI.retention().then(setD).catch(() => setErreur(true)); }, []);

  if (erreur) return <Panel><EmptyState title="Chiffres indisponibles" description="Le calcul n’a pas abouti. Réessayez dans un instant." /></Panel>;
  if (!d) return <Panel><Text size="small">Calcul en cours…</Text></Panel>;
  if (!d.chemin.inscrits) return (
    <Panel><EmptyState title="Pas encore de chiffres" description="Ils arriveront avec les premières inscriptions." /></Panel>
  );

  const total = (cle: (typeof COLONNES)[number][0]): CaseRetour => {
    const oui = d.inscriptions.reduce((t, s) => t + s[cle].oui, 0), n = d.inscriptions.reduce((t, s) => t + s[cle].total, 0);
    return { oui, total: n, taux: n ? (100 * oui) / n : null, etat: n ? "ok" : "pas_encore", petit: n < d.petit_nombre };
  };

  return (
    <div className="space-y-6">
      <Panel title="Qui revient" hint={`${pluriel(d.chemin.inscrits, "inscription")}${d.debut_mesure ? ` depuis le ${leJour(d.debut_mesure)}` : ""}, sans l’équipe. 120 jours au plus.`}>
        <table className="w-full table-fixed text-[0.9375rem]">
          <caption className="sr-only">Par semaine d’inscription, combien de personnes sont revenues</caption>
          <thead>
            <tr className="align-bottom" style={{ color: "var(--cap-ink-2)" }}>
              <th scope="col" className="w-[31%] pb-2 pr-2 text-left font-semibold">Inscrits la semaine du</th>
              {COLONNES.map(([c, t]) => <th key={c} scope="col" className="pb-2 pl-1 text-right font-semibold">{t}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t" style={{ borderColor: "var(--cap-line-strong)" }}>
              <th scope="row" className="py-3 pr-2 text-left font-semibold" style={{ color: "var(--cap-ink)" }}>Toutes ces semaines</th>
              {COLONNES.map(([c]) => {
                const v = total(c);
                return (
                  <td key={c} className="cap-num py-3 pl-1 text-right font-semibold" style={{ color: "var(--cap-ink)" }}>
                    {dire(v)}
                    {!v.petit && <span className="block text-[0.9375rem] font-normal" style={{ color: "var(--cap-ink-2)" }}>{v.oui} sur {v.total}</span>}
                  </td>
                );
              })}
            </tr>
            {d.inscriptions.map((s) => (
              <tr key={s.debut} className="border-t" style={{ borderColor: "var(--cap-line)" }}>
                <th scope="row" className="py-2.5 pr-2 text-left font-normal" style={{ color: "var(--cap-ink)" }}>
                  {jourSeul(s.debut, { day: "numeric", month: "short" })}
                  <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{s.inscrits ? pluriel(s.inscrits, "inscrit") : "aucun inscrit"}</span>
                </th>
                {COLONNES.map(([c]) => (
                  <td key={c} className="cap-num py-2.5 pl-1 text-right" style={{ color: s[c].etat === "ok" ? "var(--cap-ink)" : "var(--cap-ink-2)" }}>{dire(s[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <Text size="small" className="mt-4">
          «&nbsp;Pas encore&nbsp;»&nbsp;: ces personnes viennent de s’inscrire, le délai n’est pas écoulé. Autour de 7 jours, on
          compte du 6e au 8e jour&nbsp;; autour de 30 jours, du 28e au 32e.
        </Text>
      </Panel>

      <Panel title="Les premiers pas" hint="Chaque ligne compte toutes les personnes qui ont fait ce pas, dans n’importe quel ordre.">
        <ol className="space-y-4">
          {d.chemin.etapes.map((e) => (
            <li key={e.cle}>
              <div className="flex items-baseline justify-between gap-4 text-[1rem]" style={{ color: "var(--cap-ink)" }}>
                <span>{e.libelle}</span>
                <span className="cap-num shrink-0">
                  {e.cle === "inscrit" ? pluriel(e.oui, "personne")
                    : e.petit || e.taux == null ? `${e.oui} sur ${e.total}` : `${Math.round(e.taux)}\u00a0% (${e.oui} sur ${e.total})`}
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-2.5 overflow-hidden rounded-r-[4px]" style={{ backgroundColor: "var(--cap-surface-2)" }}>
                <div className="h-full rounded-r-[4px]" style={{ width: `${e.taux ?? 0}%`, backgroundColor: "var(--cap-ocean)" }} />
              </div>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
