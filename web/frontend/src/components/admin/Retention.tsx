"use client";

import { useEffect, useState } from "react";
import { adminAPI, type CaseRetour, type Retention as Donnees } from "@/lib/api";
import { EmptyState, Panel, Text } from "@/components/design-system";
import { jourSeul, leJour, leJourVenu, pluriel } from "./outils";

/**
 * Qui revient : la réponse en une phrase, puis le tableau par semaine d'inscription et le chemin d'arrivée. Les
 * définitions sont celles de backend/api/services/retention.py.
 *
 * Un petit nombre se dit « 3 sur 7 » : « 43 % » donnerait à trois personnes l'air d'une tendance. Un chiffre qui n'existe
 * pas encore dit quand il arrivera : « pas encore », partout, avait l'air de contredire ceux qui étaient déjà revenus.
 */
function dire(c: CaseRetour): string {
  if (c.etat === "pas_encore") return c.des ? `dès le ${jourSeul(c.des, { day: "numeric", month: "short" })}` : "";
  if (c.etat === "vide" || c.taux == null) return "";
  return c.petit ? `${c.oui}\u00a0sur\u00a0${c.total}` : `${Math.round(c.taux)}\u00a0%`;
}

const COLONNES = [["lendemain", "1 jour après"], ["jours_7", "7 jours après"], ["jours_30", "30 jours après"]] as const;
type Cle = (typeof COLONNES)[number][0];
const SEMAINE = "sticky left-0 bg-[color:var(--cap-surface)] pr-1.5 text-left";

/** Toutes les semaines ensemble. */
function total(d: Donnees, cle: Cle): CaseRetour {
  const cases = d.inscriptions.map((s) => s[cle]);
  const oui = cases.reduce((t, c) => t + c.oui, 0), n = cases.reduce((t, c) => t + c.total, 0);
  return {
    oui, total: n, taux: n ? (100 * oui) / n : null, etat: n ? "ok" : "pas_encore", petit: n < d.petit_nombre,
    des: cases.map((c) => c.des).filter((x): x is string => !!x).sort()[0],
  };
}

/** « Est-ce que les gens reviennent ? » : la phrase, puis ce qu'on sait déjà ou le jour où on le saura. */
function reponse(d: Donnees): [string, string] {
  const { inscrits, revenus, du_jour, premier_chiffre } = d.reponse;
  const suite = premier_chiffre ? `Premier vrai chiffre ${leJourVenu(premier_chiffre)}\u00a0: combien reviennent dès le lendemain.` : "";
  if (inscrits === du_jour) return [`Trop tôt pour le dire\u00a0: ${inscrits > 1 ? `les ${inscrits} personnes inscrites sont arrivées` : "la seule personne inscrite est arrivée"} aujourd’hui.`, suite];
  const lendemain = total(d, "lendemain"), semaine = total(d, "jours_7");
  return [
    revenus ? `${pluriel(revenus, "personne")} sur ${inscrits.toLocaleString("fr-FR")} ${revenus > 1 ? "sont déjà revenues" : "est déjà revenue"}.`
      : `Pas encore\u00a0: personne n’est revenu, sur ${pluriel(inscrits, "inscrit")}.`,
    suite || `${dire(lendemain)} reviennent dès le lendemain${semaine.etat === "ok" ? `, ${dire(semaine)} une semaine après` : ""}.`,
  ];
}

export function Retention() {
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { adminAPI.retention().then(setD).catch(() => setErreur(true)); }, []);

  if (erreur) return <Panel><EmptyState title="Chiffres indisponibles" description="Le calcul n’a pas abouti. Réessayez dans un instant." /></Panel>;
  if (!d) return <Panel><Text size="small">Calcul en cours…</Text></Panel>;
  if (!d.reponse.inscrits) return (
    <Panel><EmptyState title="Pas encore de chiffres" description="Ils arriveront avec les premières inscriptions." /></Panel>
  );

  const [phrase, suite] = reponse(d);
  // Les semaines d'avant la première inscription n'apprennent rien.
  const semaines = d.inscriptions.slice(0, 1 + d.inscriptions.reduce((fin, s, i) => (s.inscrits ? i : fin), 0));
  const debut = d.debut_mesure ? leJour(d.debut_mesure) : "";
  // Le serveur ne remonte pas plus loin que 120 jours.
  const longtemps = !!d.debut_mesure && Date.now() - new Date(d.debut_mesure).getTime() > 120 * 86_400_000;

  return (
    <div className="space-y-6">
      <Panel title="Est-ce que les gens reviennent&nbsp;?">
        <p className="cap-titre text-[1.5rem] font-semibold leading-tight" style={{ color: "var(--cap-ink)" }}>{phrase}</p>
        <Text tone="ink" className="mt-2">{suite}</Text>
        <Text size="small" className="mt-2">
          Revenir, c’est ouvrir le site un autre jour que celui de son inscription. Sans l’équipe{longtemps ? ", sur les quatre derniers mois" : debut && `, depuis le ${debut}`}.
        </Text>
      </Panel>

      <Panel title="Semaine par semaine" hint="Parmi les inscrits de chaque semaine, combien sont revenus.">
        {/* Des mots courts et des colonnes à leur mesure : avec un texte agrandi, elles se chevauchaient. S'il ne tient toujours pas, le tableau glisse et la semaine reste en vue. */}
        <div role="region" aria-label="Semaine par semaine" tabIndex={0} className="overflow-x-auto overscroll-x-contain !rounded-none">
          <table className="w-full text-[0.9375rem] sm:table-fixed">
            <caption className="sr-only">Par semaine d’inscription, combien de personnes sont revenues</caption>
            <thead>
              <tr className="align-bottom" style={{ color: "var(--cap-ink-2)" }}>
                <th scope="col" className={`${SEMAINE} pb-2 font-semibold`}>Semaine du</th>
                {COLONNES.map(([c, t]) => <th key={c} scope="col" className="pb-2 pl-1.5 text-right font-semibold">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t" style={{ borderColor: "var(--cap-line-strong)" }}>
                <th scope="row" className={`${SEMAINE} py-3 font-semibold`} style={{ color: "var(--cap-ink)" }}>Au total</th>
                {COLONNES.map(([c]) => {
                  const v = total(d, c);
                  return (
                    <td key={c} className={`cap-num py-3 pl-1.5 text-right ${v.etat === "ok" ? "font-semibold" : ""}`} style={{ color: v.etat === "ok" ? "var(--cap-ink)" : "var(--cap-ink-2)" }}>
                      {dire(v)}
                      {v.etat === "ok" && !v.petit && <span className="block text-[0.9375rem] font-normal" style={{ color: "var(--cap-ink-2)" }}>{v.oui} sur {v.total}</span>}
                    </td>
                  );
                })}
              </tr>
              {semaines.map((s) => (
                <tr key={s.debut} className="border-t" style={{ borderColor: "var(--cap-line)" }}>
                  <th scope="row" className={`${SEMAINE} py-2.5 font-normal`} style={{ color: "var(--cap-ink)" }}>
                    {jourSeul(s.debut, { day: "numeric", month: "short" })}
                    <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{s.inscrits ? pluriel(s.inscrits, "inscrit") : "aucun inscrit"}</span>
                  </th>
                  {COLONNES.map(([c]) => (
                    <td key={c} className="cap-num py-2.5 pl-1.5 text-right" style={{ color: s[c].etat === "ok" ? "var(--cap-ink)" : "var(--cap-ink-2)" }}>{dire(s[c])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Text size="small" className="mt-4">
          Une date&nbsp;: le jour où ce chiffre arrivera. «&nbsp;7&nbsp;jours après&nbsp;» compte ceux qui sont revenus du 6e au
          8e&nbsp;jour, «&nbsp;30&nbsp;jours après&nbsp;» du 28e au 32e.
        </Text>
      </Panel>

      <Panel title="Les premiers pas" hint="Combien ont fait chaque pas, dans n’importe quel ordre.">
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
