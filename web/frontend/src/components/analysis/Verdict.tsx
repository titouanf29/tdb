"use client";

import { useMemo, useState } from "react";
import { MoveRight, TrendingDown, TrendingUp } from "lucide-react";
import type { Analysis, Dossier } from "@/lib/api";
import { buildReasons, directionLabel, raisonsSimples, tendanceExpliquee, type Reason } from "@/lib/explain";
import { typo } from "@/lib/typo";
import { agite, bientot, direRendezVous, ouIlEnEst, points } from "@/facade/espace/lecture.js";
import { Panel, Text } from "@/components/design-system";
import { DepuisLecture } from "./DepuisLecture";
import { EnTete, nomDe, type Compteur } from "./EnTete";
import { PlanSimple, Verifications } from "./Plan";
import { CommentLeScore, FamillesDuScore, LeScore, scoreDu, signesDu, signesEnRaisons } from "./ScoreNord";
import { noteDe } from "./outils";
import { usePlan, useVu } from "./usePlan";

export interface VerdictProps {
  a: Analysis;
  /** Le dossier de la fiche ; `null` tant qu'il n'est pas là, ou quand l'actif n'en a pas. */
  d: Dossier | null;
  /** Le dossier se lit encore. */
  enLecture: boolean;
  /** Un cours n'a pas la précision d'une somme : sur un actif à 0,34 €, deux décimales affichent le même nombre avant et après un vrai mouvement. */
  assetPrice: (v: number) => string;
  live: { price: number; change: number } | null;
  ticker: Compteur;
  cadence: string;
  suivi: boolean;
  onSuivre: () => void;
  onPasserEnSwing?: () => void;
}

const tete = (p: VerdictProps, version: 0 | 1) => (
  <EnTete a={p.a} version={version} assetPrice={p.assetPrice} live={p.live} ticker={p.ticker} cadence={p.cadence} suivi={p.suivi} onSuivre={p.onSuivre} />
);

/* ── Je débute : ce que fait le prix, le score de Nord, ses quatre raisons, un geste ───── */

export function VerdictSimple(p: VerdictProps) {
  const { a, d, enLecture, assetPrice, live } = p;
  const nom = nomDe(a), cours = live?.price ?? a.price.current, plan = usePlan(a, cours), vu = useVu<HTMLDivElement>();
  const raisons = useMemo(() => raisonsSimples(a), [a]);
  const s = scoreDu(d), signes = signesDu(d);
  const ton = directionLabel(a).tone;
  const phrases: string[] = d
    ? [ouIlEnEst(d, nom), agite(d)].filter((t): t is string => !!t)
    // La phrase de secours est pour un actif sans fiche : affichée une seconde puis remplacée, elle disait parfois l'inverse.
    : enLecture ? ["Je relis ses derniers mois…"]
    : [ton === "up" ? "Ces derniers temps, le prix monte." : ton === "down" ? "Ces derniers temps, le prix baisse." : "Ces derniers temps, le prix ne va nulle part de net."];
  // Le rendez-vous peut arriver après le reste du dossier : ne rien dire vaut mieux qu'« aucun rendez-vous » suivi d'un rendez-vous.
  const rdv = d && (d.rendez_vous.length || !d.attend.includes("rendez_vous")) ? direRendezVous(bientot(d)) : null;
  return (
    <Panel>
      <div ref={vu} className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-[38rem]">
          {tete(p, 0)}
          <div className="cap-apparait mt-4 space-y-1.5" style={{ ["--d" as string]: ".15s" }}>
            {phrases.map((t) => <Text key={t} size="lead" tone="ink">{t}</Text>)}
            {rdv && d!.rendez_vous.length > 0 && <Text>{rdv.t} {rdv.s}</Text>}
          </div>
        </div>
        <LeScore s={s} attend={enLecture && !d} />
      </div>
      <PlanSimple a={a} d={d} nom={nom} cours={cours} assetPrice={assetPrice} p={plan} />
      {s && signes ? (
        <div className="mt-8 border-t pt-6" style={{ borderColor: "var(--cap-line)" }}>
          <h3 className="text-[1.3125rem]">Pourquoi ce score</h3>
          <FamillesDuScore d={signes} />
          <CommentLeScore />
        </div>
      ) : !enLecture && <Raisons titre="Ce que disent ses prix passés" liste={raisons} combien={3} />}
    </Panel>
  );
}

/* ── J'ai les bases : le mot juste, puis les vérifications ────────────────── */

export function VerdictBases(p: VerdictProps) {
  const { a, d, enLecture, assetPrice, live, onPasserEnSwing } = p;
  const nom = nomDe(a), cours = live?.price ?? a.price.current, plan = usePlan(a, cours), vu = useVu<HTMLDivElement>();
  const dir = directionLabel(a), s = scoreDu(d);
  const tendance = d ? points(d, { nom, px: assetPrice, argent: String }).find((x) => x.id === "tendance") : null;
  const sens = tendance ? (tendance.teinte === "hausse" ? "up" : tendance.teinte === "baisse" ? "down" : "neutral") : dir.tone;
  const Fleche = sens === "up" ? TrendingUp : sens === "down" ? TrendingDown : MoveRight;

  // Le premier blocage est dit par la carte des vérifications ; les autres et les mises en garde la suivent.
  const avertissements = useMemo(() => {
    const premier = a.tradeability?.blockers?.[0];
    return [...new Set([...(a.tradeability?.blockers ?? []), ...(a.tradeability?.warnings ?? [])])]
      .filter((t) => t !== premier && !(premier?.startsWith("Intraday") && t.startsWith("Intraday"))).slice(0, 3);
  }, [a]);
  // Sans fiche, donc sans score : les raisons du scanner, sous leur nom.
  const raisons = useMemo(() => { const n = scoreDu(d), l = signesDu(d); return n && l ? signesEnRaisons(l, n) : raisonsDuScanner(a); }, [a, d]);

  return (
    <Panel>
      <div ref={vu} className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-[38rem]">
          {tete(p, 1)}
          <div className="cap-apparait mt-4 flex items-start gap-2.5 text-[1.1875rem] font-bold leading-snug"
            style={{ color: sens === "up" ? "var(--cap-up)" : sens === "down" ? "var(--cap-down)" : "var(--cap-ink-2)", ["--d" as string]: ".15s" }}>
            <Fleche aria-hidden className="mt-0.5 h-6 w-6 shrink-0" />
            <span>{tendance ? `Tendance ${tendance.dit.charAt(0).toLowerCase()}${tendance.dit.slice(1)}` : `Tendance ${dir.text.toLowerCase()}.`}</span>
          </div>
          {!tendance && <Text size="small" className="mt-1">{tendanceExpliquee(a)}</Text>}
          <DepuisLecture a={a} score={noteDe(a)} />
        </div>
        <LeScore s={s} attend={enLecture && !d} unite={a.timeframe !== "1d" ? "Toujours en bougies d’un jour, comme sur sa fiche." : undefined} />
      </div>
      <Verifications a={a} d={d} nom={nom} cours={cours} assetPrice={assetPrice} p={plan} avertissements={avertissements} onPasserEnSwing={onPasserEnSwing} />
      {s ? <Raisons titre="Pourquoi ce score" liste={raisons} combien={4} mot="signe"><CommentLeScore /></Raisons>
        : !enLecture && <Raisons titre="Ce que dit la note du scanner" liste={raisons} combien={3} />}
    </Panel>
  );
}

/** Ce qui explique la note du scanner. Un blocage ou une mise en garde se dit ailleurs, et une figure « sans poids dans la note » se regarde sur le graphique. */
export function raisonsDuScanner(a: Analysis): Reason[] {
  const dits = new Set([...(a.tradeability?.blockers ?? []), ...(a.tradeability?.warnings ?? [])]);
  return buildReasons(a).filter((r) => !dits.has(r.text) && !r.text.includes("sans poids dans la note"));
}

/** Les premières raisons, les autres à la demande : la liste en compte jusqu'à douze, trois écrans de téléphone. */
export function Raisons({ titre, liste, combien, mot = "raison", children }: { titre: string; liste: Reason[]; combien: number; mot?: "raison" | "signe"; children?: React.ReactNode }) {
  const [tout, setTout] = useState(false);
  if (!liste.length) return null;
  return (
    <div className="mt-8 border-t pt-6" style={{ borderColor: "var(--cap-line)" }}>
      <h3 className="text-[1.3125rem]">{titre}</h3>
      <ul className="cap-liste mt-4 space-y-2.5">
        {(tout ? liste : liste.slice(0, combien)).map((r) => (
          <li key={r.text} className="flex gap-3">
            <span aria-hidden className="w-4 shrink-0 text-center font-bold" style={{ color: r.tone === "up" ? "var(--cap-up)" : r.tone === "down" ? "var(--cap-down)" : "var(--cap-ink-3)" }}>
              {r.tone === "up" ? "▲" : r.tone === "down" ? "▼" : r.tone === "warn" ? "!" : "·"}
            </span>
            <Text tone="ink" as="span">{typo(r.text)}</Text>
          </li>
        ))}
      </ul>
      {liste.length > combien && (
        <button type="button" onClick={() => setTout((v) => !v)} aria-expanded={tout} className="cap-lien mt-2 min-h-[44px]">
          {tout ? "Voir moins" : liste.length - combien === 1 ? `Voir l’autre ${mot}` : `Voir les ${liste.length - combien} autres ${mot}s`}
        </button>
      )}
      {children}
    </div>
  );
}
