import type { Analysis, Dossier, NimboAvis } from "@/lib/api";
import { fr } from "@/lib/SettingsContext";
import { enGros } from "@/facade/espace/nombres.js";
import type { ChartLevel, PlanDessine } from "./AnnotatedChart";

/**
 * Les mots et les petits calculs de l'analyse complète, communs à ses trois versions.
 *
 * Trois règles, parce qu'un même nombre sous deux noms (ou l'inverse) fait douter de toute la page :
 *   · le score est celui de Nord, le même que sur la fiche (ScoreNord.tsx) ; `score.total` est la note du scanner, elle porte
 *     toujours ce nom et dit en quelles bougies ;
 *   · « support » et « résistance » sont les niveaux testés de la fiche ; les bords des 20 dernières bougies s'appellent
 *     « plus haut » et « plus bas » ;
 *   · les moyennes montrées sont les moyennes simples, comme sur la fiche.
 */

/** 0 je débute, 1 j'ai les bases, 2 je trade déjà. */
export type Version = 0 | 1 | 2;

/* ── Les unités de temps ──────────────────────────────────────────────────── */

const UNITES: Record<string, string> = { "5m": "5 min", "15m": "15 min", "30m": "30 min", "1h": "1 h", "4h": "4 h", "1d": "1 jour", "3d": "3 jours", "1w": "1 semaine", "1wk": "1 semaine", "1mo": "1 mois" };
export const uniteFr = (t: string) => UNITES[t] ?? t;

const BOUGIES: Record<string, string> = { "5m": "de 5 minutes", "15m": "de 15 minutes", "30m": "de 30 minutes", "1h": "d’une heure", "4h": "de 4 heures", "1d": "d’un jour", "3d": "de 3 jours", "1w": "d’une semaine", "1wk": "d’une semaine", "1mo": "d’un mois" };
/** Après « bougies » : « d’une heure », « de 15 minutes ». */
export const deCombien = (t: string) => BOUGIES[t] ?? `de ${t}`;

const ADJECTIFS: Record<string, string> = { "1h": "horaire", "4h": "en 4 heures", "1d": "journalière", "3d": "sur 3 jours", "1w": "hebdomadaire", "1wk": "hebdomadaire", "1mo": "mensuelle" };
/** Après « la tendance » : « hebdomadaire ». */
export const uniteAdjectif = (t: string) => ADJECTIFS[t] ?? "de l’unité au-dessus";

export const TIMEFRAMES_VALIDES = ["5m", "15m", "30m", "1h", "4h", "1d", "3d", "1w", "1mo"];

/** Unité de temps du site -> unité TradingView. */
export function tvInterval(timeframe: string): string {
  const table: Record<string, string> = { "5m": "5", "15m": "15", "30m": "30", "1h": "60", "4h": "240", "1d": "D", "3d": "3D", "1w": "W", "1wk": "W", "1mo": "M" };
  return table[timeframe] ?? "D";
}

/* ── Les marchés ──────────────────────────────────────────────────────────── */

const INDICES: Record<string, [court: string, avecArticle: string]> = {
  "^GSPC": ["S&P 500", "le S&P 500"], "^STOXX50E": ["Euro Stoxx 50", "l’Euro Stoxx 50"], "^N225": ["Nikkei 225", "le Nikkei 225"],
  "^FCHI": ["CAC 40", "le CAC 40"], "BTC-USD": ["Bitcoin", "le bitcoin"], "DX-Y.NYB": ["Indice dollar", "l’indice du dollar"],
};
export const nomIndice = (s: string) => INDICES[s]?.[0] ?? s;
export const leIndice = (s: string) => INDICES[s]?.[1] ?? s;

export const sensRegime = (r: string | null | undefined) => (r === "BULL" ? "haussier" : r === "BEAR" ? "baissier" : "neutre");
export const REGIME_VOL: Record<string, string> = { LOW: "faible", NORMAL: "normale", HIGH: "forte", EXTREME: "extrême" };

/** Le prix au comptant qu'un courtier affiche pour ces contrats à terme. */
export const COMPTANT: Record<string, string> = {
  "GC=F": "XAU/USD", "SI=F": "XAG/USD", "PL=F": "XPT/USD", "PA=F": "XPD/USD",
  "CL=F": "WTI au comptant", "BZ=F": "Brent au comptant", "NG=F": "gaz naturel au comptant",
};

/* ── Les nombres ──────────────────────────────────────────────────────────── */

/** Un écart de prix en pour cent du cours : lisible quel que soit l'actif, là où « 0,51000 € » garde toutes ses décimales. */
export function pctEcart(ecart: number, cours: number): string {
  const v = Math.abs(ecart / cours) * 100;
  return `${fr(v, v < 1 ? 2 : 1)}\u00a0%`;
}

/** « 21098 min » ne se lit pas : « 14 j 15 h », « 3 h 20 », « 12 min ». */
export function ageBougie(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  const j = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return h ? `${j} j ${h} h` : `${j} j`;
}

/** « 3 404 Md$ », « 1,8 M », « 640 000 » : comme sur la fiche. */
export const compact = (v: number, devise?: string): string => (Math.abs(v) < 1e6 ? fr(v, 0) : enGros(v, devise));

/** « 5h » du serveur devient « 5 h ». */
export const dureeFr = (t: string) => t.replace(/(\d)\s*(h|min|j)(?=\d|\b)/g, "$1\u00a0$2").replace(/h(\d)/g, "h\u00a0$1");

const SOURCES: Record<string, string> = { yahoo: "Yahoo Finance", twelvedata: "Twelve Data", polygon: "Polygon", alphavantage: "Alpha Vantage" };
export const sourceDite = (s: string) => SOURCES[s] ?? s;

/* ── La note ──────────────────────────────────────────────────────────────── */

/** LA note du scanner. Elle porte toujours ce nom-là : le score, lui, est celui de Nord (ScoreNord.tsx). */
export const noteDe = (a: Analysis) => Math.round(a.score.total);

/** Une seule phrase pour les deux nombres, partout où la note du scanner se montre. */
export const DEUX_NOMBRES = "La note du scanner cherche des prix très écartés de leur moyenne. Le score de Nord, lui, compte les signes du moment. Les deux peuvent se contredire.";

/** La même note en bougies d'un jour, quand l'analyse en regarde d'autres. */
export const noteDuJour = (a: Analysis, d: Dossier | null) => (d?.note && a.timeframe !== "1d" ? d.note.note : null);

/** Ce qui fait la note : chaque famille, son poids et sa valeur, la plus lourde d'abord. */
export function composantes(a: Analysis): { cle: string; nom: string; poids: number; note: number }[] {
  const s = a.score, p = a.poids ?? {};
  const l: [string, string, number | null | undefined][] = [
    ["etirement", "Écart à la moyenne 200", a.indicators?.extension?.score], ["technique", "Technique", s.technical], ["tendance", "Tendance", s.trend],
    ["volume", "Volume", s.volume], ["elan", "Élan", s.momentum], ["stabilite", "Stabilité", s.volatility],
  ];
  return l.filter((x) => x[2] != null && Number.isFinite(x[2]) && p[x[0]]).map(([cle, nom, note]) => ({ cle, nom, poids: p[cle], note: Math.round(note!) })).sort((x, y) => y.poids - x.poids);
}

const COURTS: Record<string, string> = { janvier: "janv.", février: "févr.", juillet: "juill.", septembre: "sept.", octobre: "oct.", novembre: "nov.", décembre: "déc." };
/** « 23 novembre » → « 23 nov. ». */
export const moisCourt = (date: string) => date.replace(/janvier|février|juillet|septembre|octobre|novembre|décembre/, (m) => COURTS[m]);

/** Ce que la tendance de fond et le marché ajoutent ou retirent. La somme fait la note, à l'arrondi près. `bref` : pour un tableau étroit. */
export function portes(a: Analysis, bref = false): { nom: string; points: number }[] {
  const p = a.portes, u = a.higher_timeframe?.interval ?? "", m = a.market_context?.benchmark;
  if (!p) return [];
  return [
    { nom: bref && u ? `Tendance ${uniteFr(u)}` : `Tendance ${uniteAdjectif(u)}`, points: p.unite_superieure },
    { nom: !m ? "Son marché" : bref ? `Marché, ${nomIndice(m)}` : `Son marché, ${leIndice(m)}`, points: p.contexte },
  ];
}

/* ── Les niveaux ──────────────────────────────────────────────────────────── */

/** Les niveaux testés les plus proches du prix, sur la fiche : un support en dessous, une résistance au-dessus. */
export function testes(d: Dossier | null) {
  const pres = (cote: "dessous" | "dessus") => (d?.niveaux ?? []).filter((n) => n.cote === cote).sort((x, y) => x.jours - y.jours)[0] ?? null;
  return { support: pres("dessous"), resistance: pres("dessus") };
}

/** « des 20 dernières bougies d’un jour ». */
export const fenetreDite = (a: Analysis) => `des ${a.levels.window_bars ?? 20} dernières bougies ${deCombien(a.levels.window_interval ?? a.timeframe)}`;

/** Les lignes du graphique : les niveaux testés d'abord, sinon les bords récents. Le graphique laisse de côté une ligne trop loin des prix affichés. */
export function lignesDuGraphique(a: Analysis, d: Dossier | null, plan: PlanDessine | null, version: Version): ChartLevel[] {
  const { support, resistance } = testes(d);
  const [plafond, plancher, sortie, vise] = version === 0 ? ["Plafond", "Plancher", "Sortie", "Prix visé"] : ["Résistance", "Support", "Stop", "Objectif"];
  const l: ChartLevel[] = [
    resistance ? { value: resistance.prix, label: plafond, tone: "down" } : { value: a.levels.resistance, label: "Plus haut", tone: "neutral" },
    support ? { value: support.prix, label: plancher, tone: "up" } : { value: a.levels.support, label: "Plus bas", tone: "neutral" },
  ];
  if (plan) l.push({ value: plan.stop, label: sortie, tone: "neutral" }, { value: plan.objectif, label: vise, tone: "accent" });
  return l.filter((x) => Number.isFinite(x.value) && x.value > 0);
}

/** Le plan à dessiner sur le graphique. */
export function planDessine(a: Analysis): PlanDessine | null {
  const r = a.risk;
  if (!r?.suggested_sl || !r?.suggested_tp || r.degenere || !a.price?.current) return null;
  return { entree: a.price.current, stop: r.suggested_sl, objectif: r.suggested_tp, propose: !r.illustratif && !a.tradeability?.blockers?.length };
}

/* ── Pourquoi il n'y a pas de plan ────────────────────────────────────────── */

/** La raison du moteur, en une phrase sans jargon. Le texte complet reste dans la liste des raisons. */
export function raisonSimple(blocage: string): string {
  const dire: [RegExp, string][] = [
    [/^Intraday/, "Sur quelques minutes ou quelques heures, les frais mangent le gain."],
    [/^Données douteuses/, "Les prix reçus pour cet actif ont des erreurs\u00a0: on ne peut pas s’y fier."],
    [/^Trop peu échangé/, "Cet actif s’échange trop peu\u00a0: l’acheter puis le revendre coûterait cher."],
    [/^Verdict neutre/, "Les signaux ne vont pas tous dans le même sens."],
    [/^Note basse/, "Les signaux vont plutôt vers la baisse."],
    [/^Rapport gain\/risque/, "Le gain possible est trop petit pour la perte possible."],
    [/^Données de marché périmées/, "Le dernier prix reçu est trop vieux."],
    [/^(Confiance des données|Seulement)/, "Il n’y a pas assez d’historique pour conclure."],
    [/^Volatilité/, "Le prix bouge trop fort en ce moment\u00a0: un stop sauterait sur un simple va-et-vient."],
    [/^Ce plan a déjà perdu/, "Rejoué sur le passé de cet actif, ce plan a perdu."],
  ];
  return dire.find(([r]) => r.test(blocage))?.[1] ?? "Le moteur ne voit pas de plan assez net.";
}

/** Quand revenir, en une phrase courte ; à défaut d'heure, celle du serveur. */
export function revoirSimple(r: NonNullable<NimboAvis["revoir"]>): string {
  if (!r.quand) return r.texte;
  return r.ferme ? `Le marché est fermé, il rouvre ${r.quand}.` : `Le calcul se refait ${r.quand}.`;
}
