/**
 * Les séances : quand cote chaque marché, et avec quel retard ses cours arrivent.
 *
 * LA MÊME TABLE QUE LE SERVEUR (backend/api/routes/_seances.py), qui la commente
 * en détail ; un essai du serveur lit ce fichier et compare les deux, ligne à
 * ligne. Changer une heure ici, c'est la changer là-bas.
 *
 * Chaque heure est celle de la place, jamais celle de Paris. L'or s'arrête à
 * 17 h à New York : 23 h à Paris presque toute l'année, 22 h les quelques
 * semaines où les deux villes n'ont pas encore changé d'heure ensemble. Écrite
 * en heure de Paris, la table fermait l'or et les devises une heure trop tôt.
 *
 * Les jours fériés et les demi-journées sont dans lib/feries.ts : tout ce qui
 * lit une séance d'un jour précis passe par `joursDeBourse`, qui les compte.
 */

import { calendrierConnu, jourSpecial, type JourSpecial } from "./feries";

/** Une heure du jour de Bourse, en minutes depuis minuit. */
const h = (heures: number, minutes = 0) => heures * 60 + minutes;
/** La même, la veille au soir : la séance de lundi de l'or s'ouvre dimanche à 18 h. */
const veille = (heures: number, minutes = 0) => h(heures, minutes) - 24 * 60;

export interface Horaire {
  fuseau: string;
  /** Les séances de chaque jour de Bourse, du lundi au vendredi : [ouverture, fermeture]. */
  seances: [number, number][];
  /** Le retard annoncé par Yahoo, en minutes : un maximum. */
  retard: number;
}

export const HORAIRES = {
  NEWYORK: { fuseau: "America/New_York", seances: [[h(9, 30), h(16)]], retard: 0 },
  PARIS: { fuseau: "Europe/Paris", seances: [[h(9), h(17, 30)]], retard: 15 },
  FRANCFORT: { fuseau: "Europe/Berlin", seances: [[h(9), h(17, 30)]], retard: 15 },
  AMSTERDAM: { fuseau: "Europe/Amsterdam", seances: [[h(9), h(17, 30)]], retard: 15 },
  BRUXELLES: { fuseau: "Europe/Brussels", seances: [[h(9), h(17, 30)]], retard: 15 },
  MILAN: { fuseau: "Europe/Rome", seances: [[h(9), h(17, 30)]], retard: 20 },
  MADRID: { fuseau: "Europe/Madrid", seances: [[h(9), h(17, 30)]], retard: 15 },
  ZURICH: { fuseau: "Europe/Zurich", seances: [[h(9), h(17, 30)]], retard: 30 },
  VIENNE: { fuseau: "Europe/Vienna", seances: [[h(9), h(17, 30)]], retard: 15 },
  STOCKHOLM: { fuseau: "Europe/Stockholm", seances: [[h(9), h(17, 30)]], retard: 0 },
  COPENHAGUE: { fuseau: "Europe/Copenhagen", seances: [[h(9), h(17)]], retard: 0 },
  OSLO: { fuseau: "Europe/Oslo", seances: [[h(9), h(16, 20)]], retard: 15 },
  HELSINKI: { fuseau: "Europe/Helsinki", seances: [[h(10), h(18, 30)]], retard: 0 },
  LISBONNE: { fuseau: "Europe/Lisbon", seances: [[h(8), h(16, 30)]], retard: 15 },
  LONDRES: { fuseau: "Europe/London", seances: [[h(8), h(16, 30)]], retard: 20 },
  DUBLIN: { fuseau: "Europe/Dublin", seances: [[h(8), h(16, 30)]], retard: 15 },
  EUROPE: { fuseau: "Europe/Paris", seances: [[h(9), h(17, 30)]], retard: 15 },
  TOKYO: { fuseau: "Asia/Tokyo", seances: [[h(9), h(11, 30)], [h(12, 30), h(15, 30)]], retard: 20 },
  HONGKONG: { fuseau: "Asia/Hong_Kong", seances: [[h(9, 30), h(12)], [h(13), h(16)]], retard: 15 },
  SEOUL: { fuseau: "Asia/Seoul", seances: [[h(9), h(15, 30)]], retard: 20 },
  SHANGHAI: { fuseau: "Asia/Shanghai", seances: [[h(9, 30), h(11, 30)], [h(13), h(15)]], retard: 30 },
  MUMBAI: { fuseau: "Asia/Kolkata", seances: [[h(9, 15), h(15, 30)]], retard: 15 },
  TAIPEI: { fuseau: "Asia/Taipei", seances: [[h(9), h(13, 30)]], retard: 20 },
  SINGAPOUR: { fuseau: "Asia/Singapore", seances: [[h(9), h(12)], [h(13), h(17)]], retard: 20 },
  SYDNEY: { fuseau: "Australia/Sydney", seances: [[h(10), h(16)]], retard: 20 },
  DEVISES: { fuseau: "America/New_York", seances: [[veille(17), h(17)]], retard: 0 },
  METAUX_ENERGIE: { fuseau: "America/New_York", seances: [[veille(18), h(17)]], retard: 30 },
  CEREALES: { fuseau: "America/New_York", seances: [[veille(20), h(8, 45)], [h(9, 30), h(14, 20)]], retard: 10 },
  BETAIL: { fuseau: "America/New_York", seances: [[h(9, 30), h(14, 5)]], retard: 10 },
  CAFE: { fuseau: "America/New_York", seances: [[h(4, 15), h(13, 30)]], retard: 30 },
  CACAO: { fuseau: "America/New_York", seances: [[h(4, 45), h(13, 30)]], retard: 30 },
  SUCRE: { fuseau: "America/New_York", seances: [[h(3, 30), h(13)]], retard: 30 },
  COTON: { fuseau: "America/New_York", seances: [[veille(21), h(14, 20)]], retard: 30 },
  JUS_ORANGE: { fuseau: "America/New_York", seances: [[h(8), h(14)]], retard: 30 },
} satisfies Record<string, Horaire>;

export type Place = keyof typeof HORAIRES;

/** Les contrats à terme qui ne suivent pas les heures de l'or et du pétrole. */
const CONTRATS: Record<string, Place> = {
  "ZC=F": "CEREALES", "ZW=F": "CEREALES", "ZS=F": "CEREALES",
  "LE=F": "BETAIL", "GF=F": "BETAIL", "HE=F": "BETAIL",
  "KC=F": "CAFE", "CC=F": "CACAO", "SB=F": "SUCRE", "CT=F": "COTON", "OJ=F": "JUS_ORANGE",
};

const SUFFIXES: Record<string, Place> = {
  ".PA": "PARIS", ".DE": "FRANCFORT", ".L": "LONDRES", ".AS": "AMSTERDAM", ".BR": "BRUXELLES",
  ".MI": "MILAN", ".MC": "MADRID", ".SW": "ZURICH", ".LS": "LISBONNE",
  ".VI": "VIENNE", ".ST": "STOCKHOLM", ".CO": "COPENHAGUE", ".OL": "OSLO", ".HE": "HELSINKI", ".IR": "DUBLIN",
  ".T": "TOKYO", ".HK": "HONGKONG", ".KS": "SEOUL", ".SS": "SHANGHAI", ".SZ": "SHANGHAI",
  ".NS": "MUMBAI", ".BO": "MUMBAI", ".TW": "TAIPEI", ".SI": "SINGAPOUR", ".AX": "SYDNEY",
};

/** Un indice sans suffixe se rattache à sa place par son nom. */
const INDICES: [string, Place][] = [
  ["FCHI", "PARIS"], ["SBF", "PARIS"], ["GDAXI", "FRANCFORT"], ["FTSE", "LONDRES"], ["AEX", "AMSTERDAM"],
  ["IBEX", "MADRID"], ["SSMI", "ZURICH"], ["STOXX", "EUROPE"], ["BFX", "EUROPE"], ["N225", "TOKYO"],
  ["HSI", "HONGKONG"], ["KS11", "SEOUL"], ["KOSPI", "SEOUL"], ["BSESN", "MUMBAI"], ["NSEI", "MUMBAI"],
];

/** Des indices servis avec plus de retard que les actions de leur place. */
const RETARDS_A_PART: Record<string, number> = { "^VIX": 15, "^RUT": 15, "^NYA": 15, "^N225": 30 };

/** Les places dont un symbole Yahoo suit les heures. Aucune : il cote toujours (crypto). */
export function placesDe(symbol: string): Place[] {
  const s = (symbol || "").toUpperCase();
  if (s.endsWith("=X")) return ["DEVISES"];
  if (s.endsWith("=F")) return [CONTRATS[s] ?? "METAUX_ENERGIE"];
  if (s.endsWith("-USD") || s.endsWith("-EUR")) return [];
  const point = s.lastIndexOf(".");
  const parSuffixe = point > 0 ? SUFFIXES[s.slice(point)] : undefined;
  const parNom = s.startsWith("^") ? INDICES.find(([nom]) => s.includes(nom))?.[1] : undefined;
  return [parSuffixe ?? parNom ?? "NEWYORK"];
}

/** Le retard des cours de cet actif, en minutes, au plus. */
export function retardAnnonce(symbol: string): number {
  const s = (symbol || "").toUpperCase();
  return RETARDS_A_PART[s] ?? Math.max(0, ...placesDe(s).map((p) => HORAIRES[p].retard));
}

/* ── Le temps ─────────────────────────────────────────────────────────────── */

const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;

const formats = new Map<string, Intl.DateTimeFormat>();

/** L'heure murale d'un fuseau à un instant, écrite comme si elle était en temps universel. */
function murale(fuseau: string, instant: number): number {
  let f = formats.get(fuseau);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: fuseau, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    });
    formats.set(fuseau, f);
  }
  const v: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(instant))) v[p.type] = Number(p.value);
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second);
}

/** L'inverse : l'instant où l'horloge de ce fuseau affiche cette heure. */
function instantDe(fuseau: string, mur: number): number {
  const essai = mur - (murale(fuseau, mur) - mur);
  return mur - (murale(fuseau, essai) - essai);
}

type Seances = [number, number][];
/** Changer un fuseau en instant coûte cher, et les écrans le demandent chaque seconde : chaque jour se calcule une fois. */
const calcules = new Map<string, Seances>();

/** Les séances d'un jour (son rang depuis 1970), en instants. Aucune : un jour férié. `ordinaire` : sans les fêtes. */
function seancesDu(place: Place, jour: number, ordinaire: boolean): Seances {
  const cle = `${place} ${jour} ${ordinaire}`;
  let s = calcules.get(cle);
  if (!s) {
    const { fuseau, seances }: Horaire = HORAIRES[place];
    s = ((!ordinaire && jourSpecial(place, jour)?.seances) || seances)
      .map(([o, f]) => [instantDe(fuseau, jour * JOUR + o * MINUTE), instantDe(fuseau, jour * JOUR + f * MINUTE)]);
    if (calcules.size > 3000) calcules.clear();
    calcules.set(cle, s);
  }
  return s;
}

/** Les jours de Bourse d'une place autour d'un instant : pour chacun, ses séances. Un jour férié n'y est pas. */
function joursDeBourse(place: Place, t: number, avant: number, apres: number, ordinaire = false): Seances[] {
  const ici = Math.floor(murale(HORAIRES[place].fuseau, t) / JOUR);
  const jours: Seances[] = [];
  for (let jour = ici - avant; jour <= ici + apres; jour++) {
    const semaine = new Date(jour * JOUR).getUTCDay();
    if (semaine === 0 || semaine === 6) continue;
    const s = seancesDu(place, jour, ordinaire);
    if (s.length) jours.push(s);
  }
  return jours;
}

/** Le plus long arrêt connu : onze jours, au Nouvel An lunaire. */
const LOIN = 20;

/** Le premier jour de Bourse, à partir d'aujourd'hui, qui répond oui. On s'arrête au premier trouvé. */
function premiereSeance(place: Place, t: number, oui: (s: [number, number]) => boolean, ordinaire: boolean): [number, number] | undefined {
  for (let k = 0; k <= LOIN; k++) {
    const trouvee = joursDeBourse(place, t, -k, k, ordinaire).flat().find(oui);
    if (trouvee) return trouvee;
  }
}

/** La fin de la séance en cours dans cette place. null : elle est fermée. */
function finDeSeance(place: Place, t: number, ordinaire = false): number | null {
  // Demain aussi : la séance de lundi de l'or a commencé dimanche soir.
  return joursDeBourse(place, t, 0, 1, ordinaire).flat().find(([o, f]) => o <= t && t < f)?.[1] ?? null;
}

/* ── Les jours fériés ─────────────────────────────────────────────────────── */

/** Le jour de Bourse en cours : le soir, la séance de demain de l'or a déjà commencé. */
function jourDeBourse(place: Place, t: number): number {
  const { fuseau, seances }: Horaire = HORAIRES[place];
  return Math.floor((murale(fuseau, t) + Math.max(0, -seances[0][0]) * MINUTE) / JOUR);
}

/** La fête qui ferme cette place toute la journée : « Noël ». null : un jour ordinaire, raccourci, ou un week-end. */
export function jourFerme(place: Place, t: number = Date.now()): { nom: string } | null {
  const j = jourSpecial(place, jourDeBourse(place, t));
  return j && !j.seances.length ? { nom: j.nom } : null;
}

/** La fête qui change les heures de cette place ce jour-là : « veille de Noël ». null : ses heures sont celles de tous les jours. */
export function jourRaccourci(place: Place, t: number = Date.now()): { nom: string } | null {
  const j: JourSpecial | null = jourSpecial(place, jourDeBourse(place, t));
  return j && j.seances.length ? { nom: j.nom } : null;
}

/** Faux au-delà du calendrier publié par la place : on ne sait pas si elle sera fermée ce jour-là. */
export function feriesConnus(place: Place, t: number = Date.now()): boolean {
  return calendrierConnu(place, jourDeBourse(place, t));
}

/* Un groupe de places vaut une place : l'Asie cote dès que Tokyo ouvre et
   jusqu'à ce que Mumbai ferme. Un groupe vide cote toujours. */

export function estOuvert(places: Place[], t: number = Date.now()): boolean {
  return places.length === 0 || places.some((p) => finDeSeance(p, t) !== null);
}

export function prochaineOuverture(places: Place[], t: number = Date.now(), ordinaire = false): number {
  return Math.min(...places.map((p) => premiereSeance(p, t, ([o]) => o > t, ordinaire)?.[0] ?? Infinity));
}

/** L'instant où la cotation en cours s'arrête vraiment (les devises enchaînent les jours). null : déjà arrêtée. */
export function fermeture(places: Place[], t: number = Date.now(), ordinaire = false): number | null {
  let fin: number | null = null;
  for (let ici = t; ; ici = fin) {
    const fins = places.map((p) => finDeSeance(p, ici, ordinaire)).filter((f): f is number => f !== null);
    if (!fins.length) return fin;
    fin = Math.max(...fins);
  }
}

/** Après la fermeture, l'enchère de clôture s'ajoute au volume du jour. Elle arrive avec le retard de la place. */
const CLOTURE = 15;

/** La bougie de ce jour (minuit UTC de sa date) est-elle complète, volume compris ? Même règle que le serveur : _seances.en_cours. */
export function jourComplet(symbol: string, jour: number, t: number = Date.now()): boolean {
  const places = placesDe(symbol);
  if (!places.length) return t >= jour + JOUR;
  if (/=X$/i.test(symbol)) return t >= instantDe("Europe/London", jour + JOUR);
  return places.every((p) => {
    const s = seancesDu(p, Math.floor(jour / JOUR), false);
    return !s.length || t >= s[s.length - 1][1] + (retardAnnonce(symbol) + CLOTURE) * MINUTE;
  });
}

/** Combien de minutes le marché a coté entre deux instants. Au-delà de deux mois, tout compte. */
export function minutesDeCotation(places: Place[], de: number, a: number): number {
  if (a <= de) return 0;
  if (!places.length || a - de > 62 * JOUR) return (a - de) / MINUTE;
  const jours = Math.ceil((a - de) / JOUR) + 1;
  return Math.max(...places.map((p) => joursDeBourse(p, a, jours, 1).flat()
    .reduce((n, [o, f]) => n + Math.max(0, Math.min(f, a) - Math.max(o, de)), 0))) / MINUTE;
}

/** La durée d'un jour de Bourse ordinaire, en minutes. */
export function dureeDuJour(places: Place[]): number {
  if (!places.length) return 24 * 60;
  return Math.max(...places.map((p) => HORAIRES[p].seances.reduce((n, [o, f]) => n + f - o, 0)));
}

/* ── Les mots ─────────────────────────────────────────────────────────────── */

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « 9 h 00 », à l'heure de Paris. */
export function heureDeParis(t: number): string {
  const mur = new Date(murale("Europe/Paris", t));
  return `${mur.getUTCHours()} h ${String(mur.getUTCMinutes()).padStart(2, "0")}`;
}

/** La date d'un instant, lue dans un fuseau. */
export function dateA(fuseau: string, t: number): { jour: string; quantieme: number; mois: number; annee: number } {
  const d = new Date(murale(fuseau, t));
  return { jour: JOURS[d.getUTCDay()], quantieme: d.getUTCDate(), mois: d.getUTCMonth(), annee: d.getUTCFullYear() };
}

/**
 * La date que porte une bougie du jour, de la semaine ou du mois.
 *
 * Elle est datée de minuit dans sa place : celle de Tokyo du 23 décembre
 * arrive avec l'heure du 22 à 16 h à Paris, et l'écran annonçait la séance de
 * la veille. Douze heures plus tard, on est au milieu du bon jour partout.
 */
export function dateDeBougie(places: Place[], t: number): ReturnType<typeof dateA> {
  return dateA(places.length ? HORAIRES[places[0]].fuseau : "UTC", t + JOUR / 2);
}

/** « lundi », ou « le 15 février » au-delà d'une semaine : « lundi » ramènerait la personne trop tôt. */
function nomDuJour(jour: number, ecart: number): string {
  const d = new Date(jour * JOUR);
  return ecart < 7 ? JOURS[d.getUTCDay()] : `le ${d.getUTCDate() === 1 ? "1er" : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}

/**
 * Le jour et l'heure, à Paris. Minuit appartient à la soirée qui finit : l'or
 * rouvre « dimanche à minuit ». « Lundi à 0 h » se lirait comme la nuit d'après.
 */
function momentDeParis(t: number, maintenant: number): { ecart: number; nom: string; semaine: string; heure: string; soir: boolean } {
  const mur = murale("Europe/Paris", t);
  const minuit = mur % JOUR === 0;
  const jour = Math.floor((minuit ? mur - 1 : mur) / JOUR);
  return {
    ecart: jour - Math.floor(murale("Europe/Paris", maintenant) / JOUR),
    nom: nomDuJour(jour, jour - Math.floor(murale("Europe/Paris", maintenant) / JOUR)),
    semaine: JOURS[new Date(jour * JOUR).getUTCDay()],
    heure: minuit ? "minuit" : heureDeParis(t),
    soir: minuit || (mur % JOUR) / MINUTE >= h(18),
  };
}

function dansCombien(ms: number): string {
  const m = Math.max(1, Math.round(ms / MINUTE));
  return m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/**
 * Ce qui change ensuite : « Ferme dans 2 h 05 », « Pause à 23 h 00 »,
 * « Ouvre demain à 9 h 00 ». Vide quand rien ne change avant un jour.
 */
export function prochainChangement(places: Place[], t: number = Date.now()): string {
  if (!places.length) return "";
  const fin = fermeture(places, t);
  if (fin !== null) {
    // L'or s'arrête une heure chaque soir, Tokyo une heure à midi : une pause, pas une fermeture.
    if (prochaineOuverture(places, fin) - fin <= 120 * MINUTE) return `Pause à ${heureDeParis(fin)}`;
    return fin - t < JOUR ? `Ferme ${dansCombien(fin - t)}` : "";
  }
  const o = prochaineOuverture(places, t);
  if (o - t < 360 * MINUTE) return `Ouvre ${dansCombien(o - t)}`;
  const { ecart, nom, heure, soir } = momentDeParis(o, t);
  const jour = ecart === 0 ? (soir ? "ce soir" : "aujourd'hui") : ecart === 1 ? "demain" : nom;
  const precision = places.some((p) => HORAIRES[p].fuseau !== "Europe/Paris") ? ", heure de Paris" : "";
  return `Ouvre ${jour} à ${heure}${precision}`;
}

/** Les heures en clair, à l'heure de Paris, une semaine ordinaire : ni une fête ni sa veille ne les changent. */
export function horairesEnClair(places: Place[], t: number = Date.now()): string {
  if (!places.length) return "Jour et nuit, tous les jours";
  if (dureeDuJour(places) < 20 * 60) {
    // Comparées sur l'horloge, pas dans l'ordre : quand Mumbai finit sa journée,
    // Tokyo en est déjà à celle du lendemain.
    const surLHorloge = (instant: number) => murale("Europe/Paris", instant) % JOUR;
    const jours = places.map((p) => joursDeBourse(p, t, 0, 8, true).find((s) => s[s.length - 1][1] > t) ?? []);
    const ouvre = jours.map((s) => s[0][0]).reduce((a, b) => (surLHorloge(b) < surLHorloge(a) ? b : a));
    const ferme = jours.map((s) => s[s.length - 1][1]).reduce((a, b) => (surLHorloge(b) > surLHorloge(a) ? b : a));
    return `De ${heureDeParis(ouvre)} à ${heureDeParis(ferme)}, heure de Paris, du lundi au vendredi`;
  }
  // Presque sans arrêt : c'est la semaine qui se dit, du dimanche soir au vendredi soir.
  const finApres = (ouvre: number) => fermeture(places, ouvre, true) ?? ouvre;
  let fin = fermeture(places, t, true) ?? finApres(prochaineOuverture(places, t, true));
  while (prochaineOuverture(places, fin, true) - fin < JOUR) fin = finApres(prochaineOuverture(places, fin, true));
  const debut = momentDeParis(prochaineOuverture(places, fin, true), t);
  const pause = dureeDuJour(places) < 24 * 60 ? ", avec une heure de pause chaque soir" : "";
  return `Du ${debut.semaine} ${debut.heure} au vendredi ${heureDeParis(fin)}, heure de Paris${pause}`;
}

/** Ce qu'il faut savoir devant un prix : « en direct », « jusqu'à 15 min de retard », « marché fermé aujourd'hui : Noël ». */
export function fraicheur(symbol: string, t: number = Date.now()): string {
  const places = placesDe(symbol);
  if (!estOuvert(places, t)) {
    // La fête du jour de Paris, lue à midi : à 3 h du matin, New York en est encore à la veille.
    const midi = instantDe("Europe/Paris", Math.floor(murale("Europe/Paris", t) / JOUR) * JOUR + JOUR / 2);
    const fete = jourFerme(places[0], midi);
    return fete ? `marché fermé aujourd'hui : ${fete.nom}` : "marché fermé";
  }
  const retard = retardAnnonce(symbol);
  return retard ? `jusqu'à ${retard} min de retard` : "en direct";
}

/** Le retard des cours d'un groupe de places : « en direct », « 15 à 30 min de retard ». */
export function fraicheurDuGroupe(places: Place[]): string {
  const retards = places.map((p) => HORAIRES[p].retard);
  const max = Math.max(0, ...retards);
  const min = Math.min(max, ...retards);
  if (max === 0) return "en direct";
  return min === max ? `jusqu'à ${max} min de retard` : `${min} à ${max} min de retard`;
}
