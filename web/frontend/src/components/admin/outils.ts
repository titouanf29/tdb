/** Les petites choses communes aux écrans d’administration. */

import type { AdminAIHealth } from "@/lib/api";

const n = (v: number, mot: string) => `il y a ${v}\u00a0${mot}${v > 1 && mot !== "mois" ? "s" : ""}`;

/** « il y a 2 heures », « il y a 3 jours ». */
export function depuis(iso?: string | null): string {
  if (!iso) return "jamais";
  const min = (Date.now() - new Date(iso).getTime()) / 60000;
  if (!Number.isFinite(min)) return "";
  if (min < 2) return "à l’instant";
  if (min < 60) return n(Math.floor(min), "minute");
  if (min < 60 * 24) return n(Math.floor(min / 60), "heure");
  const jours = Math.floor(min / 1440);
  if (jours < 60) return n(jours, "jour");
  if (jours < 730) return n(Math.floor(jours / 30.4), "mois");
  return n(Math.floor(jours / 365), "an");
}

/** « 1er janvier » : le navigateur écrit « 1 janvier ». Le jour et le mois ne se séparent pas en bout de ligne. */
const premier = (jour: string) => jour.replace(/(^|\s)(\d{1,2}) (?=[a-zéû])/, (_, avant: string, n: string) => `${avant}${n === "1" ? "1er" : n}\u00a0`);

/** « 24 décembre à 15 h 03 », toujours à l’heure de Paris. */
export function quand(iso?: string | null): string {
  const d = new Date(iso || "");
  if (Number.isNaN(d.getTime())) return "";
  const jour = premier(d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }));
  const heure = d.toLocaleTimeString("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });
  return `${jour} à ${heure.replace(":", "\u00a0h\u00a0")}`;
}

/** « 24 décembre 2026 ». */
export function leJour(iso?: string | null): string {
  const d = new Date(iso || "");
  return Number.isNaN(d.getTime()) ? "" : premier(d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }));
}

/** Un jour seul (AAAA-MM-JJ), lu à midi pour ne pas glisser d’un fuseau. */
export function jourSeul(j: string, options: Intl.DateTimeFormatOptions): string {
  return premier(new Date(`${j}T12:00:00`).toLocaleDateString("fr-FR", options));
}

/** Un jour à venir : « demain », sinon « le 27 décembre ». */
export function leJourVenu(j: string): string {
  const auj = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  const demain = new Date(Date.parse(`${auj}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return j <= auj ? "aujourd’hui" : j === demain ? "demain" : `le ${jourSeul(j, { day: "numeric", month: "long" })}`;
}

/** « 1 personne », « 12 personnes ». */
export function pluriel(v: number, un: string, plusieurs = `${un}s`): string {
  return `${v.toLocaleString("fr-FR")} ${v > 1 ? plusieurs : un}`;
}

export const zoneTexte = {
  backgroundColor: "var(--cap-bg)",
  color: "var(--cap-ink)",
  boxShadow: "inset 0 0 0 1px var(--cap-line-strong)",
} as const;

export const CLASSE_ZONE =
  "w-full resize-y rounded-[12px] px-3.5 py-3 text-[1rem] leading-[1.5] placeholder:text-[color:var(--cap-ink-2)]";

/** Pourquoi Nord se tait, et à qui le confier. Aucun mot technique : le détail reste replié dans « Le site ». */
export function panneDeNord(ia: AdminAIHealth): string {
  const confier = "À confier à la personne qui gère le serveur.", siDure = "Si cela dure, confiez-le à la personne qui gère le serveur.";
  switch (ia.raison) {
    case "sans_cle": return `Il manque la clé de l’IA. ${confier}`;
    case "cle_refusee": return `La clé de l’IA est refusée. ${confier}`;
    case "limite": return `L’IA a atteint sa limite de questions pour le moment. ${siDure}`;
    default: return `Le service de l’IA ne répond pas. ${siDure}`;
  }
}
