import { estOuvert, jourFerme, placesDe, prochainChangement, fraicheur, type Place } from "./seances";
import { premier } from "./quand";
import { typo } from "./typo";

/**
 * Les pages publiques par actif, lues côté serveur (backend routes/demo.py).
 *
 * Une seule source pour la liste : le serveur. Le plan du site, la page
 * d'index et chaque fiche la lisent, avec un cache de dix minutes, comme
 * l'analyse elle-même.
 */
const API = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export interface ActifListe {
  id: string; nom: string; symbole: string; categorie: string; demo: boolean;
  /** Le dernier prix écrit (« 141,83 $ »), sa variation à cette séance et sa date. Absents tant que le serveur ne les a pas lus. */
  prix?: string; jour?: number | null; seance?: string;
  /** Les douze signes du score de Nord (facade/espace/score-dit.js). */
  signes?: string;
}

export interface AnalysePublique {
  id: string;
  name: string;
  ticker: string;
  /** Le nom du symbole tel qu'il se lit sur les plateformes (« XAU/USD » pour GC=F). */
  affiche?: string;
  price: string;
  change: number;
  /** Les douze signes du score de Nord, le marché de l'actif et ce à quoi on le compare. `null` : pas lus, la page dit alors les phrases du moteur. */
  signes?: string | null;
  monde?: string;
  repere?: string | null;
  reasons: string[];
  factors: { label: string; value: number }[];
  risk: string;
  advanced: { label: string; value: string }[];
  series: number[];
  /** La date de chaque séance de `series` (AAAA-MM-JJ). */
  jours: string[];
  /** L'actif dans une phrase (« l'or », « Nvidia »), et ce qu'on demande (« acheter de l'or »). */
  dit: string;
  question: string;
  support: number;
  resistance: number;
  verdict: string;
  categorie: string;
  presentation: string;
  performance: Record<"1w" | "1m" | "3m" | "ytd", number | null>;
  moyennes: Record<"ema20" | "ema50" | "ema200", number | null>;
  rsi: number | null;
  tendance_hebdo: string;
  analyse_a: string;
}

export async function listeActifs(): Promise<ActifListe[]> {
  try {
    const r = await fetch(`${API}/api/demo`, { next: { revalidate: 120 } });
    return r.ok ? await r.json() : [];
  } catch {
    return [];
  }
}

/** `null` : actif inconnu. `"indisponible"` : le moteur ne répond pas. */
export async function analyseActif(id: string): Promise<AnalysePublique | null | "indisponible"> {
  try {
    const r = await fetch(`${API}/api/demo/${encodeURIComponent(id)}`, { next: { revalidate: 600 } });
    if (r.status === 404) return null;
    return r.ok ? await r.json() : "indisponible";
  } catch {
    return "indisponible";
  }
}

/** « 2026-10-26T20:59+01:00 » → « lundi 26 octobre, 20 h 59 ». */
export function dateAnalyse(iso: string): string {
  const d = new Date(iso);
  const jour = premier(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }));
  const [h, m] = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).split(":");
  return `${jour}, ${Number(h)}\u00a0h\u00a0${m}`;
}

/** « 2026-12-24 » → « jeudi 24 décembre ». */
export function jourDit(iso: string): string {
  return premier(new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }));
}

/** De quand date une séance : « aujourd'hui », « à la séance du jeudi 24 décembre », ou « à la dernière séance » un jour férié où quelques cours passent encore. */
export function seanceDite(iso: string | undefined, symbole: string, t: number = Date.now()): string {
  // Une crypto change de jour à minuit, temps universel ; les autres se lisent à la date de Paris.
  const places = placesDe(symbole), ici = new Date(t).toLocaleDateString("en-CA", { timeZone: places.length ? "Europe/Paris" : "UTC" });
  if (iso && iso !== ici) return `à la séance du ${jourDit(iso)}`;
  return places.length && places.every((p) => jourFerme(p, t)) ? "à la dernière séance" : "aujourd’hui";
}

const phrase = (s: string) => s && `${s[0].toUpperCase()}${s.slice(1)}.`;
const heures = (s: string) => s.replace(/(\d) h 00\b/, "$1\u00a0h").replace(/'/g, "’").replace(" :", "\u00a0:");

/** Où en est ce marché : « Marché fermé aujourd'hui : Noël. Ouvre lundi à 9 h. » */
export function etatDuMarche(symbole: string, releve?: string, t: number = Date.now()): string {
  const places = placesDe(symbole);
  if (!places.length) return typo(`Ouvert jour et nuit. Cours relevé à ${releve}.`);
  if (estOuvert(places, t)) return typo(`Marché ouvert. Cours relevé à ${releve}.`);
  return typo(heures(`${phrase(fraicheur(symbole, t))} ${phrase(prochainChangement(places, t))}`.trim()));
}

/** Le même, pour une rubrique entière de la liste. */
export function etatDeLaRubrique(actifs: ActifListe[], t: number = Date.now()): string {
  const places: Place[] = [...new Set(actifs.flatMap((a) => placesDe(a.symbole)))];
  if (!places.length) return "Ouvert jour et nuit.";
  if (estOuvert(places, t)) return "Marché ouvert. Les prix ont quelques minutes de retard.";
  const dates = [...new Set(actifs.map((a) => a.seance).filter(Boolean))];
  return dates.length === 1 ? `Marché fermé. Prix à la clôture du ${jourDit(dates[0]!)}.` : "Marché fermé.";
}

/** Vert en hausse, rouge en baisse, à l'encre quand l'arrondi est nul. */
export const teinteDe = (v: number | null | undefined): string | undefined =>
  v == null || Math.abs(v) < 0.05 ? undefined : v > 0 ? "var(--cap-up)" : "var(--cap-down)";

export function pourcent(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "n.d.";
  const t = Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nul = Math.abs(v) < 0.05; // « −0,0 % » : un signe devant rien
  let signe = "";
  if (!nul && v > 0) signe = "+";
  else if (!nul && v < 0) signe = "−";
  return `${signe}${t}\u00a0%`;
}
