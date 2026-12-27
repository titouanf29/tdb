import type { JournalEntry } from "@/lib/api";

/**
 * Ce qu'une ligne du journal contient : les mots de la personne d'un côté, le constat du site de l'autre.
 *
 * À chaque achat et à chaque vente, le serveur écrit seul les faits dans « Avant » et ses remarques dans « Après »
 * (backend, _trade_review.py et wallet.py), avec des débuts de phrase à compléter. Relue des mois plus tard, une ligne
 * ne doit pas répéter des chiffres déjà affichés, ni montrer une question restée sans réponse.
 */

const N = String.raw`[\d\s\u00a0\u202f.,]+`;
// « Achat de 150,00 €, entrée à 186,00, stop à 183,50, objectif à 196,02. »
const OUVERTURE = new RegExp(String.raw`(Achat|Vente) de ${N}€( avec un levier ×[\d.,]+)?, entrée à ${N}?, (stop à ${N}?|sans stop), (objectif à ${N}?|sans objectif)( \(turbo\))?\.(\s|$)`, "g");
// « Achat, levier ×3. » ; avant décembre 2026, « AI.PA · achat · levier ×3 »
const ENTETE = /(^|\s)([\^A-Z0-9.=-]{1,30} · (achat|vente à découvert|turbo (long|short))( · .*)?|(Achat|Vente à découvert)(, levier ×[\d.,]+)?\.|Turbo (long|short), .+ titres à .+, barrière .+\.)$/;
const FAITS = [
  /^Entrée à .+, sortie à .+ après .+\.$/, /^Plan\s?: stop .+, objectif .+\.$/, /^Aucun niveau n['’]était posé au départ\.$/,
  /^Résultat\s?: .+ engagés.*\.$/, /^Clôture (automatique sur|à la main)/,
];
const QUESTION = /^Pourquoi suis-je entré\s?\?\s*/;
const AMORCE = /^Ce que je (referais pareil|changerais)\s?:$/;

const lignes = (t?: string | null) => (t ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

export function lireLigne(e: Pick<JournalEntry, "pre_trade_notes" | "post_trade_notes">): { mots: string[]; constats: string[] } {
  const avant = lignes((e.pre_trade_notes ?? "").replace(OUVERTURE, ""))
    .map((l) => l.replace(ENTETE, "").trim())
    .filter((l) => l && !FAITS.some((f) => f.test(l)))
    .map((l) => l.replace(QUESTION, "")).filter(Boolean);
  const apres = lignes(e.post_trade_notes);
  return {
    mots: [...avant, ...apres.filter((l) => !l.startsWith("•") && !AMORCE.test(l))],
    constats: apres.filter((l) => l.startsWith("•")).map((l) => l.replace(/^•\s*/, "")),
  };
}

/** Un achat que rien n'a encore refermé : la ligne attend sa sortie. */
export const enCours = (e?: Pick<JournalEntry, "setup" | "exit_time" | "result">): boolean => e?.setup === "ouverture" && !e.exit_time && !e.result;

/** L'instant qui range une ligne : sa sortie, sinon son entrée, sinon le jour où elle a été écrite. */
export const instantDe = (e: JournalEntry): number => new Date(e.exit_time ?? e.entry_time ?? e.created_at).getTime() || 0;

/** Combien de temps la position a été tenue : la question que pose un journal. */
export function duree(debut?: string | null, fin?: string | null): string {
  if (!debut || !fin) return "";
  const ms = new Date(fin).getTime() - new Date(debut).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.round(ms / 60000);
  if (min < 1) return "moins d’une minute";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const j = Math.floor(h / 24);
  return h % 24 ? `${j} j ${h % 24} h` : `${j} j`;
}
