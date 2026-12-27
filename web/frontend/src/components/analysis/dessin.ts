import { dateDeBougie, placesDe } from "@/lib/seances";
import type { Bar } from "@/lib/trendStructure";
import { fr } from "@/lib/SettingsContext";

/** Les petits calculs du graphique annoté : tout est en pixels d'écran. */

const JOUR = 86_400_000;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];

export const borne = (v: number, bas: number, haut: number) => Math.min(haut, Math.max(bas, v));

/** Des étiquettes trop proches glissent jusqu'à `pas` pixels l'une de l'autre ; aucune ne disparaît. */
export function ecarter(ys: number[], pas: number, haut: number, bas: number): number[] {
  const rangs = ys.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  let borneHaute = haut;
  for (const r of rangs) { r.v = Math.max(r.v, borneHaute); borneHaute = r.v + pas; }
  let borneBasse = bas;
  for (const r of [...rangs].reverse()) { r.v = Math.min(r.v, borneBasse); borneBasse = r.v - pas; }
  const places = [...ys];
  for (const r of rangs) places[r.i] = r.v;
  return places;
}

/** Des prix ronds pour l'échelle : 140, 150, 160, écrits avec les seules décimales qu'il faut. */
export function graduations(min: number, max: number, combien: number): { v: number; texte: string }[] {
  const brut = (max - min) / combien;
  if (!(brut > 0)) return [];
  const p = 10 ** Math.floor(Math.log10(brut)), pas = ([1, 2, 2.5, 5].find((x) => x * p >= brut) ?? 10) * p;
  let decimales = 0;
  while (decimales < 8 && Math.abs(Math.round(pas * 10 ** decimales) / 10 ** decimales - pas) > pas * 1e-6) decimales++;
  const l: { v: number; texte: string }[] = [];
  for (let k = Math.ceil(min / pas); k * pas <= max; k++) l.push({ v: k * pas, texte: fr(k * pas, decimales) });
  return l;
}

/**
 * La bougie d'« il y a n mois » : la dernière au plus tard à la même date, comme partout sur le site. Zéro quand la série
 * commence dans la semaine qui suit cette date (Yahoo envoie six mois tout juste), `null` quand elle est trop jeune.
 */
export function moisPlusTot(bougies: Bar[], mois: number): number | null {
  if (!bougies.length) return null;
  const d = new Date(bougies[bougies.length - 1].timestamp);
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - mois + 1, 0)).getUTCDate();
  const but = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - mois, Math.min(d.getUTCDate(), fin)) + JOUR - 1;
  let i = -1;
  while (i + 1 < bougies.length && bougies[i + 1].timestamp <= but) i++;
  return i >= 0 ? i : bougies[0].timestamp - but < 7 * JOUR ? 0 : null;
}

const heure = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit" }).replace(":", " h ").replace(" h 00", " h").replace(/ /g, "\u00a0");
/** « ven. 1er janv. », « ven. 1er » : le navigateur, lui, laisse « 1 ». */
const jourDeParis = (t: number, o: Intl.DateTimeFormatOptions) =>
  new Date(t).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", ...o }).replace(/(^|\s)1(?=\s[a-zéû]|$)/, (_, avant: string) => `${avant}1er`);

/** Le temps d'une série : la date d'une bougie (au jour de sa place en journalier, à l'heure de Paris en dessous), et les repères du bas. */
export function tempsDe(symbol: string, bougies: Bar[]) {
  const places = placesDe(symbol);
  const ecarts = bougies.slice(1).map((b, i) => b.timestamp - bougies[i].timestamp).sort((a, b) => a - b);
  const intraday = (ecarts[ecarts.length >> 1] ?? JOUR) < JOUR * 0.8;
  const quand = (t: number) => dateDeBougie(places, t);

  const dite = (t: number): string => {
    if (intraday) return `${jourDeParis(t, { weekday: "short", day: "numeric", month: "short" })}, ${heure(t)}`;
    const d = quand(t);
    return `${d.quantieme === 1 ? "1er" : d.quantieme} ${MOIS[d.mois]} ${d.annee}`;
  };

  /** Un repère au premier jour de chaque mois (ou de chaque séance en dessous du jour), jamais à moins de `ecart` pixels du précédent. */
  const reperes = (pts: Bar[], x: (i: number) => number, large: number, ecart = 66): { x: number; texte: string }[] => {
    const duree = pts[pts.length - 1].timestamp - pts[0].timestamp, l: { x: number; texte: string }[] = [];
    const poser = (i: number, texte: string) => {
      const c = x(i);
      if (c > 22 && c < large - 26 && (!l.length || c - l[l.length - 1].x >= ecart)) l.push({ x: c, texte });
    };
    if (intraday ? duree > 2.2 * JOUR : duree > 50 * JOUR) {
      let avant = "";
      pts.forEach((b, i) => {
        const d = quand(b.timestamp), cle = intraday ? jourDeParis(b.timestamp, { day: "numeric" }) : `${d.mois}`;
        if (i > 0 && cle !== avant) poser(i, intraday ? jourDeParis(b.timestamp, { weekday: "short", day: "numeric" }) : d.mois === 0 || duree > 500 * JOUR ? `${MOIS[d.mois]} ${d.annee}` : MOIS[d.mois]);
        avant = cle;
      });
      return l;
    }
    const pas = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(large / 96))));
    for (let i = Math.floor(pas / 2); i < pts.length; i += pas) {
      const d = quand(pts[i].timestamp);
      poser(i, intraday ? heure(pts[i].timestamp) : `${d.quantieme === 1 ? "1er" : d.quantieme} ${MOIS[d.mois]}`);
    }
    return l;
  };
  return { dite, reperes };
}
