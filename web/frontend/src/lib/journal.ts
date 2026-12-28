import type { JournalEntry } from "@/lib/api";

/**
 * Ce qu'une ligne du journal contient : les mots de la personne d'un côté, le constat du site de l'autre.
 *
 * À chaque achat et à chaque vente, le serveur écrit seul les faits dans « Avant » et ses remarques dans « Après »
 * (backend, _trade_review.py et wallet.py), avec des débuts de phrase à compléter. Relue des mois plus tard, une ligne
 * ne doit pas répéter des chiffres déjà affichés, ni montrer une question restée sans réponse. Le serveur fait la même
 * lecture pour ses rappels (services/mots_du_journal.py) : les mêmes exemples tiennent les deux (essais/journal.json).
 */

const N = String.raw`[\d\s\u00a0\u202f.,]+`;
// « Achat de 150,00 €, entrée à 186,00, stop à 183,50, objectif à 196,02. »
const OUVERTURE = new RegExp(String.raw`(Achat|Vente) de ${N}€( avec un levier ×[\d.,]+)?, entrée à ${N}?, (stop à ${N}?|sans stop), (objectif à ${N}?|sans objectif)( \(turbo\))?\.(\s|$)`, "g");
// « Achat, levier ×3. » ; avant décembre 2026, « AI.PA · achat · levier ×3 »
const ENTETE = /(^|\s)([\^A-Z0-9.=-]{1,30} · (achat|vente à découvert|turbo (long|short))( · .*)?|(Achat|Vente à découvert)(, levier ×[\d.,]+)?\.|Turbo (long|short), .+ titres à .+, barrière .+\.)$/;
const FAITS = [
  /^Entrée à .+, sortie à .+ après .+\.$/, /^Plan\s?: stop .+, objectif .+\.$/, /^Aucun niveau n['’]était posé au départ\.$/,
  /^Résultat\s?: .+ engagés.*\.$/, /^Clôture (automatique (sur|à)|à la main)/,
];
const QUESTION = /^Pourquoi suis-je entré\s?\?\s*/;
const AMORCE = /^Ce que je (referais pareil|changerais)\s?:$/;

type Textes = { pre_trade_notes?: string | null; post_trade_notes?: string | null };
/** Ce que le site a écrit (`faits`, `constats`) et ce que la personne y a mis (`avant`, `apres`). */
export type Voix = { faits: string[]; avant: string; constats: string[]; apres: string };

/** Les deux voix d'une ligne. On ne corrige que la seconde ; la première revient telle quelle avec `reunir`. */
export function separer(e: Textes): Voix {
  const brut = e.pre_trade_notes ?? "", faits = (brut.match(OUVERTURE) ?? []).map((f) => f.trim()), avant: string[] = [];
  for (const l of brut.replace(OUVERTURE, "").split("\n").map((x) => x.trim())) {
    const tete = ENTETE.exec(l), reste = (tete ? l.slice(0, tete.index) : l).trim();
    if (tete) faits.push(tete[0].trim());
    if (FAITS.some((f) => f.test(reste))) faits.push(reste);
    else avant.push(reste.replace(QUESTION, ""));
  }
  const apres = (e.post_trade_notes ?? "").split("\n").map((x) => x.trim()), du = (l: string) => l.startsWith("•");
  return { faits, avant: avant.join("\n").trim(), constats: apres.filter(du), apres: apres.filter((l) => !du(l)).map((l) => (AMORCE.test(l) ? `${l} ` : l)).join("\n").replace(/^\n+|\n+$/g, "") };
}

/** À l'enregistrement, les deux voix se rejoignent. */
export function reunir(site: Pick<Voix, "faits" | "constats">, avant = "", apres = ""): { pre_trade_notes: string; post_trade_notes: string } {
  const joindre = (du: string[], elle: string) => [...du, elle.trim()].filter(Boolean).join("\n");
  return { pre_trade_notes: joindre(site.faits, avant), post_trade_notes: joindre(site.constats, apres) };
}

const pleines = (t: string) => t.split("\n").filter(Boolean);
export function lireLigne(e: Textes): { mots: string[]; constats: string[] } {
  const v = separer(e);
  return { mots: [...pleines(v.avant), ...pleines(v.apres).filter((l) => !AMORCE.test(l.trim()))], constats: v.constats.map((l) => l.replace(/^•\s*/, "")) };
}

/** Un achat que rien n'a encore refermé : la ligne attend sa sortie. */
export const enCours = (e?: Pick<JournalEntry, "setup" | "exit_time" | "result">): boolean => e?.setup === "ouverture" && !e.exit_time && !e.result;

/** L'instant qui range une ligne : sa sortie, sinon son entrée, sinon le jour où elle a été écrite. */
export const instantDe = (e: JournalEntry): number => [e.exit_time, e.entry_time, e.created_at].map((x) => Date.parse(x ?? "")).find(Number.isFinite) ?? 0;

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
