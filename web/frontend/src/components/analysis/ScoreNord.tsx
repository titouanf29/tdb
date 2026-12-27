import { avecArticle } from "@/facade/espace/lecture.js";
import { AVERTIR, AVERTIR_COURT, MESURE, compteDit, direRoue, scoreDe } from "@/facade/espace/score-dit.js";
import { COMMENT, FAMILLES, QUESTIONS, direFamilles, direSignes } from "@/facade/espace/score-mots.js";
import type { Dossier } from "@/lib/api";
import { typo } from "@/lib/typo";
import { Text } from "@/components/design-system";

/**
 * Le score de Nord sur les pages React : la même roue, le même nombre et les mêmes mots que sur la fiche d'un actif.
 *
 * La règle et les phrases ne s'écrivent qu'une fois, dans la façade (espace/score-dit.js et score-mots.js) ; ici, on les pose
 * dans la page. La note du scanner (`score.total` de l'analyse) est autre chose, et porte toujours ce nom-là : elle cherche des
 * prix très écartés de leur moyenne, le score compte les signes du moment. Les deux peuvent se contredire.
 */
export type Score = NonNullable<ReturnType<typeof scoreDe>>;
type Sens = "hausse" | "baisse" | "plat";
/** Ce qu'il faut pour écrire les phrases : les douze signes, ce qu'on a mesuré, le marché de l'actif et ce à quoi on le compare. */
export interface Signes { signes: string; valeurs: Record<string, number>; monde: string; repere: string | null }

const TEINTE: Record<string, string> = { hausse: "var(--cap-up)", baisse: "var(--cap-down)", plat: "var(--cap-ink)" };
const MARQUE: Record<string, Sens> = { "+": "hausse", "-": "baisse", "0": "plat" };
const VERS: Record<Sens, string> = { hausse: "Vers la hausse", baisse: "Vers la baisse", plat: "Entre les deux" };

export const signesDu = (d: Dossier | null): Signes | null => (d?.score ? { ...d.score, monde: d.monde, repere: d.force ? avecArticle(d.force.repere.nom) : null } : null);
/** null : l'actif n'a pas de fiche, ou trop de signes manquent. */
export const scoreDu = (d: Dossier | null): Score | null => scoreDe(d?.score?.signes);

const Anneau = ({ s, className }: { s: Score | null; className?: string }) => (
  <svg viewBox="0 0 100 100" aria-hidden className={className ? `anneau ${className}` : "anneau"} data-sens={s?.sens}>
    <circle cx="50" cy="50" r="42" />
    {s && <circle className="plein" cx="50" cy="50" r="42" pathLength={100} strokeDasharray={`${s.v} 100`} transform={`${s.sens === "baisse" ? "matrix(-1 0 0 1 100 0) " : ""}rotate(-90 50 50)`} />}
  </svg>
);

/** La roue. Elle se remplit jusqu'à la force du penchant, par la droite à la hausse, par la gauche à la baisse. Sans score, l'anneau reste vide. */
export function Roue({ s }: { s: Score | null }) {
  return (
    <span className="roue-nord" {...(s ? { role: "img", "aria-label": typo(direRoue(s)) } : { "aria-hidden": true })}>
      <Anneau s={s} />
      {s && <span aria-hidden><b>{s.v}</b><small>sur 100</small></span>}
    </span>
  );
}

/** À côté du verdict : la roue, ce qu'elle dit, le compte des signes, et l'avertissement. `attend` : ses prix se lisent encore. */
export function LeScore({ s, attend = false, unite, className = "w-full shrink-0 sm:w-[22rem]" }: { s: Score | null; attend?: boolean; unite?: string; className?: string }) {
  if (!s && !attend) return null;
  return (
    <div className={className}>
      <div className="flex items-center gap-4">
        <Roue s={s} />
        <div className="min-w-0">
          <h3 className="text-[1rem] font-semibold" style={{ color: "var(--cap-ink-2)", letterSpacing: 0 }}>Le score de Nord</h3>
          <p className="mt-0.5 text-[1.3125rem] font-extrabold leading-[1.15] tracking-[-.02em]" style={{ color: s ? TEINTE[s.sens] : undefined, fontFamily: "var(--cap-font-display)" }}>
            {s ? s.mot : "Je lis ses prix…"}
          </p>
          {s && <p className="mt-1.5 text-[0.9375rem] leading-snug">{compteDit(s)}</p>}
        </div>
      </div>
      <Text size="caption" className="mt-2.5">{unite ? `${unite} ` : ""}{AVERTIR_COURT}</Text>
    </div>
  );
}

/** Dans une liste : l'anneau, la force et le sens en mots. */
export function PetitScore({ s }: { s: Score }) {
  return (
    <span className="flex items-center gap-2" style={{ color: "var(--cap-ink-2)" }}>
      <Anneau s={s} className="h-5 w-5 shrink-0" />
      <span><span className="sr-only">Score de Nord&nbsp;: </span><strong className="tabular-nums" style={{ color: TEINTE[s.sens] }}>{s.v}</strong>, {s.court}</span>
    </span>
  );
}

function Fleche({ sens }: { sens: string }) {
  return (
    <span className="w-4 shrink-0 text-center font-bold" style={{ color: sens === "plat" ? "var(--cap-ink-3)" : TEINTE[sens] }}>
      <span aria-hidden>{sens === "hausse" ? "▲" : sens === "baisse" ? "▼" : "·"}</span>
      <span className="sr-only">{VERS[sens as Sens]}&nbsp;:</span>
    </span>
  );
}

/** Les quatre familles, une phrase chacune : pour qui débute, et pour la page publique. */
export function FamillesDuScore({ d, className = "mt-4 space-y-2.5" }: { d: Signes; className?: string }) {
  return (
    <ul className={className}>
      {direFamilles(d, d).map((f) => (
        <li key={f.id as string} className="flex gap-3">
          <Fleche sens={f.sens} />
          <Text tone="ink" as="span"><strong>{f.nom}.</strong> {typo(f.dit)}</Text>
        </li>
      ))}
    </ul>
  );
}

/** Les signes en phrases, pour qui a les bases : ceux qui vont dans le sens du score d'abord, puis ceux qui vont contre. */
export function signesEnRaisons(d: Signes, s: Score): { text: string; tone: "up" | "down" | "neutral" }[] {
  const rang: Record<string, number> = s.sens === "baisse" ? { "-": 0, "+": 1, "0": 2 } : { "+": 0, "-": 1, "0": 2 };
  return direSignes(d, d).filter((x) => x.marque in rang).sort((x, y) => rang[x.marque] - rang[y.marque])
    .map((x) => ({ text: x.base, tone: x.marque === "+" ? "up" : x.marque === "-" ? "down" : "neutral" }));
}

/** Les douze signes en chiffres, pour qui trade déjà : [nom, valeur, sens]. */
export const signesEnLignes = (d: Signes): { cle: string; nom: string; valeur: string; sens: Sens | null }[] =>
  direSignes(d, d).map((x) => ({ cle: x.cle, nom: x.nom, valeur: x.valeur, sens: MARQUE[x.marque] ?? null }));
/** Le sens en un mot, pour une colonne de tableau. */
export const sensDit = (sens: Sens | null) => (sens ? { hausse: "Hausse", baisse: "Baisse", plat: "Neutre" }[sens] : "Inconnu");

/** « Comment se calcule ce score » : les douze questions, ce que veut dire le chiffre, et ce qu'il a valu. Fermé au départ. */
export function CommentLeScore({ className = "mt-3" }: { className?: string }) {
  return (
    <details className={className}>
      <summary className="cap-lien inline-flex min-h-[44px] cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden">Comment se calcule ce score</summary>
      <div className="mt-1.5 max-w-[44rem] space-y-3 pb-1">
        <Text>{COMMENT.tete}</Text>
        <ul className="space-y-1.5">
          {FAMILLES.map(([id, nom]) => <li key={id as string}><Text as="span"><strong>{nom}.</strong> {typo(QUESTIONS[id as keyof typeof QUESTIONS])}</Text></li>)}
        </ul>
        <Text><strong>50&nbsp;:</strong> {COMMENT.milieu} <strong>100&nbsp;:</strong> {COMMENT.bout} {COMMENT.roue}</Text>
        <Text>{MESURE}</Text>
        <Text>{AVERTIR}</Text>
      </div>
    </details>
  );
}

/** Ce que montre une carte partagée dans la Communauté. */
export const partageDit = (s: Score) => `Score de Nord : ${s.dit}`;
