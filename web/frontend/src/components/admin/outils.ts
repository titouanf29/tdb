/** Les petites choses communes aux écrans d’administration. */

const n = (v: number, mot: string) => `il y a ${v} ${mot}${v > 1 && mot !== "mois" ? "s" : ""}`;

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

/** « 24 décembre à 15 h 03 », toujours à l’heure de Paris. */
export function quand(iso?: string | null): string {
  const d = new Date(iso || "");
  if (Number.isNaN(d.getTime())) return "";
  const jour = d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
  const heure = d.toLocaleTimeString("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });
  return `${jour} à ${heure.replace(":", " h ")}`;
}

/** « 24 décembre 2026 ». */
export function leJour(iso?: string | null): string {
  const d = new Date(iso || "");
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

/** Un jour seul (AAAA-MM-JJ), lu à midi pour ne pas glisser d’un fuseau. */
export function jourSeul(j: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${j}T12:00:00`).toLocaleDateString("fr-FR", options);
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
