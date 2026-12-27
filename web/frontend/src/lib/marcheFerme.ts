import { HORAIRES, dateA, estOuvert, jourFerme, placesDe, prochainChangement, type Place } from "./seances";

/**
 * Passer un ordre quand le marché dort.
 *
 * Le simulateur exécute au dernier prix ; chez un courtier, l'ordre attendrait
 * l'ouverture. On le dit avant le geste, avec le jour de ce prix et l'heure de
 * la réouverture. Les mêmes phrases partout : l'espace (facade/espace/ferme.js)
 * et les pages des ordres avancés et du portefeuille.
 */
export interface Ferme {
  /** « Noël », ou vide un jour ordinaire. */
  fete: string;
  /** « aujourd’hui (Noël) », « le week-end », « en ce moment ». */
  quand: string;
  /** « lundi à 15 h 30 ». */
  rouvre: string;
}

const HEURE = 36e5;
const MURALE = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", minute: "numeric", hourCycle: "h23" });

/** Midi à Paris, ce jour-là : la séance du jour y est la même pour toutes les places. */
function midi(t: number): number {
  const [h, m] = MURALE.format(t).split(":").map(Number);
  return t + (12 - h - m / 60) * HEURE;
}

/** « Ouvre lundi à 9 h », « Ferme dans 2 h 05 » : sans le fuseau, et avec nos apostrophes. */
export const ceQuiChange = (places: Place[], t: number): string =>
  prochainChangement(places, t).replace(/, heure de Paris$/, "").replace(/ 00$/, "").replace(/'/g, "’");

/** Fermé en ce moment ? Null quand ça cote, et toujours pour une crypto. */
export function fermeDe(places: Place[], t: number = Date.now()): Ferme | null {
  if (!places.length || estOuvert(places, t)) return null;
  const fete = jourFerme(places[0], midi(t))?.nom ?? "";
  const repos = [0, 6].includes(new Date(midi(t)).getUTCDay());
  return {
    fete,
    quand: fete ? `aujourd’hui (${fete})` : repos ? "le week-end" : "en ce moment",
    rouvre: ceQuiChange(places, t).replace(/^Ouvre /, ""),
  };
}

/** De quel jour est le dernier prix : « jour » pour la séance d'aujourd'hui, « jeudi », ou vide si on ne sait pas. */
export type Seance = string;

/** La phrase. `sec` : pour qui trade déjà. */
export function direOrdreFerme(f: Ferme, seance: Seance, { sec = false, verbe = "achetez" }: { sec?: boolean; verbe?: string } = {}): string {
  if (sec) {
    const cours = seance === "jour" ? "Cours de clôture" : `Dernier cours : ${seance || "la séance d’avant"}`;
    return `Fermé${f.fete && `, ${f.fete}`}. ${cours}. Réouverture ${f.rouvre}.`;
  }
  const prix = seance === "jour" ? "dernier prix du jour" : seance ? `prix de ${seance}` : "dernier prix";
  return `Le marché est fermé ${f.quand}. Ici, vous ${verbe} au ${prix} ; en vrai, l’ordre attendrait l’ouverture, ${f.rouvre}.`;
}

/** Le jour de la dernière séance, lu dans le calendrier : pour une page qui n'a pas la date du prix. */
export function derniereSeance(places: Place[], t: number = Date.now()): Seance {
  for (let k = 1; k <= 14 * 48; k++) {
    const la = t - k * (HEURE / 2);
    if (!estOuvert(places, la)) continue;
    const place = dateA(HORAIRES[places[0]].fuseau, la), ici = dateA("Europe/Paris", t);
    return place.quantieme === ici.quantieme && place.mois === ici.mois ? "jour" : place.jour;
  }
  return "";
}

/** Devant un bouton d'achat ou de vente. Vide quand ça cote, et pour une crypto. */
export function ordreFerme(symbol: string, options: { sec?: boolean; verbe?: string } = {}, t: number = Date.now()): string {
  const places = placesDe(symbol);
  const f = fermeDe(places, t);
  return f ? direOrdreFerme(f, derniereSeance(places, t), options) : "";
}
