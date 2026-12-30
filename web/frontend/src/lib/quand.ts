/**
 * « aujourd'hui », « hier », « il y a 3 jours », puis la date : la distance
 * d'un instant passé, en jours, telle qu'on la dit.
 */
export function jours(iso: string, maintenant: number = Date.now()): number {
  return Math.max(0, Math.floor((maintenant - new Date(iso).getTime()) / 86_400_000));
}

/** « 1er janvier » : le navigateur écrit « 1 janvier ». Le jour et le mois ne se séparent pas en bout de ligne. */
export const premier = (jour: string): string =>
  jour.replace(/(^|\s)(\d{1,2}) (?=[a-zéû])/, (_, avant: string, n: string) => `${avant}${n === "1" ? "1er" : n}\u00a0`);

export function ilYA(iso: string, maintenant: number = Date.now()): string {
  const j = jours(iso, maintenant);
  if (j <= 0) return "aujourd’hui";
  if (j === 1) return "hier";
  if (j < 14) return `il y a ${j} jours`;
  return `le ${premier(new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}`;
}

/** L'heure d'une annonce : « 16 h », « 14 h 30 ». */
export const heureFr = (h: string): string => h.replace(/^0?(\d{1,2}):(\d{2})$/, (_, a, m) => (m === "00" ? `${a}\u00a0h` : `${a}\u00a0h\u00a0${m}`));

/** L'heure d'un instant : « 9 h 05 », « 13 h ». Celle de la personne, ou celle de Paris si on la demande. */
export const lHeure = (t: number | string, timeZone?: string): string =>
  heureFr(new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone }));

/** Le moment d'un titre, au calendrier de la personne : « aujourd'hui à 14 h 05 », « mardi à 9 h », « le 12 décembre à 9 h ». */
export function quandVu(iso: string, maintenant: number = Date.now()): string {
  const minuit = (t: number | string) => new Date(t).setHours(0, 0, 0, 0);
  const j = Math.round((minuit(maintenant) - minuit(iso)) / 86_400_000), d = new Date(iso);
  const jour = j <= 0 ? "aujourd’hui" : j === 1 ? "hier" : j < 7 ? d.toLocaleDateString("fr-FR", { weekday: "long" })
    : `le ${premier(d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}`;
  return `${jour} à ${lHeure(iso)}`;
}

/** « 27 décembre 2026 à 13 h 53 ». */
export const leMoment = (t: number | string): string =>
  `${premier(new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }))} à ${lHeure(t)}`;

/** « d'hier », « d'il y a 3 jours », « du 12 octobre » : après « votre lecture ». */
export function deQuand(iso: string, maintenant: number = Date.now()): string {
  const j = jours(iso, maintenant);
  if (j <= 1) return "d’hier";
  if (j < 14) return `d’il y a ${j} jours`;
  return `du ${premier(new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}`;
}

/** « le 24 décembre », « aujourd'hui », « hier » : le jour du calendrier, pas une distance de vingt-quatre heures. */
export function leJour(t: number | string, maintenant: number = Date.now()): string {
  const d = new Date(t), rang = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5;
  const ici = new Date(maintenant), ecart = rang(ici) - rang(d);
  if (ecart <= 0) return "aujourd’hui";
  if (ecart === 1) return "hier";
  const an = d.getFullYear() === ici.getFullYear() ? {} : { year: "numeric" as const };
  return `le ${premier(d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", ...an }))}`;
}
