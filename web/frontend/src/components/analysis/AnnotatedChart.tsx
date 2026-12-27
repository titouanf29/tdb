"use client";

import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Maximize2 } from "lucide-react";
import { DUR, EASE, SegmentedControl, Text } from "@/components/design-system";
import { readStructure, type Bar } from "@/lib/trendStructure";
import type { Figure } from "@/lib/api";
import { fr } from "@/lib/SettingsContext";
import { CarteFigure, NUMERO, couleurDe } from "./CarteFigure";
import { borne, ecarter, graduations, moisPlusTot, tempsDe } from "./dessin";
import { compact as enGros, deCombien, type Version } from "./outils";

/**
 * Le graphique commenté : les annotations sont posées sur le prix lui-même.
 *
 * POURQUOI CE N'EST PAS SUR TRADINGVIEW. Leur graphique est un iframe sur une autre origine : le navigateur interdit d'y
 * dessiner, et c'est une bonne chose. Annoter le prix impose de le tracer nous-mêmes. Les deux vues coexistent :
 * TradingView pour ses outils, celle-ci pour comprendre.
 *
 * TROIS VERSIONS, une par profil :
 *   · « je débute » : une courbe, un plancher, un plafond, et une phrase qui dit ce que le prix a fait ;
 *   · « j'ai les bases » : les sommets et les creux reliés, et le prix qui casserait cette lecture ;
 *   · « je trade déjà » : des bougies, le volume, les niveaux, le plan, et rien d'écrit dessous.
 *
 * DEUX RÈGLES DE DESSIN décident de tout :
 *   1. peu d'annotations. Un graphique couvert d'étiquettes ne se lit pas ; ce qui est déjà écrit ailleurs n'est pas répété ;
 *   2. rien n'est dessiné qui ne soit mesuré : les pivots viennent des données, les niveaux du moteur.
 *
 * LES FIGURES CHARTISTES. Plus de 1 500 figures mesurées sur 31 actifs et dix ans (backend/scripts/mesurer_figures.py) :
 * aucune ne bat le hasard de façon stable. On les montre parce qu'on les voit partout, mais jamais d'office, et toujours
 * avec ce qu'elles ont réellement donné (CarteFigure).
 */

export interface PlanDessine {
  entree: number;
  stop: number;
  objectif: number;
  /** Les vérifications passent (trait plein) ou c'est un exemple (atténué). */
  propose: boolean;
}

export interface ChartLevel {
  value: number;
  label: string;
  tone: "up" | "down" | "neutral" | "accent";
}

const TONE: Record<ChartLevel["tone"], string> = {
  up: "var(--cap-up)", down: "var(--cap-down)", neutral: "var(--cap-ink-3)", accent: "var(--cap-ocean)",
};
const FOND = "color-mix(in srgb, var(--cap-surface) 80%, transparent)";

/* LE DESSIN SE FAIT EN PIXELS D'ÉCRAN. Tracé dans un cadre fixe puis mis à l'échelle, il ne faisait que 250 px de haut sur un
   grand écran et prenait tout celui d'un téléphone ; deux étiquettes « assez écartées » dans le cadre se chevauchaient à
   l'arrivée. La largeur est mesurée, la hauteur s'en déduit : 22 px sont 22 px partout. */
const SEUIL_COMPACT = 640;
const PAD_T = 26;
const PAD_B = 28; // les dates
const hauteurPour = (W: number, version: Version) =>
  Math.round(W < SEUIL_COMPACT ? borne(W * (version === 0 ? 0.74 : 0.88), 240, 380) : borne(W * 0.33, 320, version === 2 ? 430 : 380));

/** En dessous, `readStructure` n'a plus assez de bougies pour trouver des pivots. */
const MIN_FENETRE = 12;
const FENETRES = [30, 60, 120];
const DUREES = [
  { cle: "1m", mois: 1, nom: "1 mois", dit: "En un mois" },
  { cle: "3m", mois: 3, nom: "3 mois", dit: "En trois mois" },
  { cle: "6m", mois: 6, nom: "6 mois", dit: "En six mois" },
] as const;
type Duree = (typeof DUREES)[number]["cle"];
type Bougie = Bar & { volume?: number };

/** Le corps et la mèche, en deux tracés par sens : deux cents bougies ne font pas quatre cents éléments. */
function Bougies({ pts, x, y, largeur, pale }: { pts: Bougie[]; x: (i: number) => number; y: (v: number) => number; largeur: number; pale: boolean }) {
  const trace = (monte: boolean) => pts.map((b, i) => {
    if (b.close >= b.open !== monte) return "";
    const c = x(i), haut = y(Math.max(b.open, b.close)), bas = Math.max(haut + 1, y(Math.min(b.open, b.close)));
    return `M${c.toFixed(1)} ${y(b.high).toFixed(1)}V${y(b.low).toFixed(1)}M${(c - largeur / 2).toFixed(1)} ${haut.toFixed(1)}h${largeur.toFixed(1)}V${bas.toFixed(1)}h${(-largeur).toFixed(1)}Z`;
  }).join("");
  return (
    <g className="cap-apparait" opacity={pale ? 0.45 : 1}>
      <path d={trace(true)} fill="var(--cap-up-fill)" stroke="var(--cap-up-fill)" strokeWidth="1.1" />
      <path d={trace(false)} fill="var(--cap-down-fill)" stroke="var(--cap-down-fill)" strokeWidth="1.1" />
    </g>
  );
}

/** Le volume, au pied des bougies. */
function Volumes({ pts, x, largeur, bas, haut }: { pts: Bougie[]; x: (i: number) => number; largeur: number; bas: number; haut: number }) {
  const max = Math.max(...pts.map((b) => b.volume ?? 0));
  if (!(max > 0)) return null;
  const trace = (monte: boolean) => pts.map((b, i) => (b.close >= b.open !== monte || !b.volume ? "" : `M${(x(i) - largeur / 2).toFixed(1)} ${bas}h${largeur.toFixed(1)}v${(-(b.volume / max) * haut).toFixed(1)}h${(-largeur).toFixed(1)}Z`)).join("");
  return <g opacity="0.24"><path d={trace(true)} fill="var(--cap-up-fill)" /><path d={trace(false)} fill="var(--cap-down-fill)" /></g>;
}

export const AnnotatedChart = memo(function AnnotatedChart({ symbol, bars, unite, levels = [], figures = [], format, plan: lePlan = null, version = 1, cours, performance }: {
  symbol: string;
  bars: Bougie[];
  /** La durée d'une bougie : « 1d », « 1h ». */
  unite: string;
  levels?: ChartLevel[];
  /** Placées par horodatage sur `bars`. */
  figures?: Figure[];
  format: (v: number) => string;
  /** Le plan, dessiné à droite du dernier cours : la zone de perte jusqu'au stop, la zone de gain jusqu'à l'objectif. */
  plan?: PlanDessine | null;
  version?: Version;
  /** Le prix et ses variations, comptés par le serveur : la phrase de « je débute » dit les mêmes nombres que la fiche. */
  cours?: number;
  performance?: Partial<Record<Duree, number | null>> | null;
}) {
  const simple = version === 0, bougies = version === 2;

  /* UNE FIGURE À LA FOIS, ET AUCUNE D'OFFICE. Deux figures se chevauchent souvent, sur les mêmes pivots ; dessinées ensemble,
     on ne savait plus quelle ligne appartenait à quoi. On touche celle qu'on veut voir. */
  const [choix, setChoix] = useState<number | null>(null);
  useEffect(() => { setChoix(null); }, [figures]);
  const figureChoisie = choix !== null ? figures[choix] ?? null : null;

  const [largeur, setLargeur] = useState(0);
  const veille = useRef<ResizeObserver | null>(null);
  const racine = useCallback((el: HTMLDivElement | null) => {
    veille.current?.disconnect();
    if (!el) return;
    setLargeur(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    veille.current = new ResizeObserver(([e]) => setLargeur(Math.round(e.contentRect.width)));
    veille.current.observe(el);
  }, []);
  const W = Math.max(260, largeur || 900), compact = W < SEUIL_COMPACT, H = hauteurPour(W, version), SOL = H - PAD_B;
  // La colonne des étiquettes, à la mesure de la plus longue ; sur un téléphone elles se posent à gauche, sur les prix les plus vieux.
  const PAD_R = compact ? 2 : levels.length ? Math.round(borne(Math.max(...levels.map((l) => `${l.label} ${format(l.value)}`.length)) * 7.8 + 28, 110, 215)) : 6;
  /* LE ZOOM EST UN RECALCUL, pas un agrandissement : la fenêtre est découpée AVANT la lecture de structure. Les sommets et les
     creux sont cherchés dans la période visible, l'échelle se recale dessus, et la phrase du bas décrit ce morceau-là. */
  const complet = useMemo(() => bars.filter((b) => Number.isFinite(b.close)), [bars]);
  const [fenetre, setFenetre] = useState<[number, number] | null>(null);
  // LA PLACE DU PLAN : une bande à droite du dernier cours, comme l'outil « position » des plateformes. Le prix s'arrête avant,
  // le plan regarde devant : c'est une projection, pas un historique. Sur une période déjà passée, il n'a rien à y faire.
  const plan = !simple && fenetre && fenetre[1] < complet.length - 1 ? null : lePlan;
  const PLAN_W = plan ? Math.round((W - PAD_R) * (compact ? 0.21 : 0.14)) : 0;
  const XT = W - PAD_R - PLAN_W;
  const reduce = useReducedMotion();
  const gid = `ac-${useId().replace(/:/g, "")}`;

  // Un changement d'actif ou d'unité remet la vue à plat : une période choisie pour d'autres bougies n'a plus de sens.
  useEffect(() => { setFenetre(null); }, [complet.length, complet[0]?.timestamp]);
  // « Je débute » choisit des mois, pas des bougies.
  const [duree, setDuree] = useState<Duree>("6m");
  const durees = useMemo(() => (simple ? DUREES.map((d) => ({ ...d, de: moisPlusTot(complet, d.mois) })).filter((d) => d.de !== null) : []), [simple, complet]);
  const choisie = durees.find((d) => d.cle === duree) ?? durees[durees.length - 1] ?? null;
  // Moins de trois pixels par bougie, ce n'est plus qu'une tache : tant qu'on n'a rien choisi, les dernières qui se lisent.
  const placeBougies = XT - (compact ? 0 : 44), serre = bougies && placeBougies < complet.length * 3;
  const lisibles = serre ? FENETRES.filter((n) => n * 3 <= placeBougies && n + 4 < complet.length).pop() : undefined;
  const [debut, fin] = simple ? [choisie?.de ?? 0, complet.length - 1] : fenetre ?? [lisibles ? complet.length - lisibles : 0, complet.length - 1];
  const zoome = debut > 0 || fin < complet.length - 1;
  const temps = useMemo(() => tempsDe(symbol, complet), [symbol, complet]);

  const model = useMemo(() => {
    const pts = complet.slice(debut, fin + 1);
    if (pts.length < 8) return null;
    const struct = readStructure(pts, format);

    // Par horodatage, jamais par indice : le graphique et les figures arrivent par deux requêtes, et une bougie ajoutée entre les deux décalerait tout.
    const rang = new Map<number, number>();
    pts.forEach((b, i) => rang.set(b.timestamp, i));
    const versPts = (ts: number): number | null => rang.get(ts) ?? null;

    // La figure choisie, ramenée dans la fenêtre. Un seul point hors champ et elle n'est pas dessinée : à moitié coupée, elle se lit comme une erreur.
    let fig: null | {
      zone: { i: number; prix: number }[];
      traces: { role: string; i1: number; p1: number; i2: number; p2: number }[];
      cassure: { i: number; prix: number };
    } = null;
    if (figureChoisie?.dessin) {
      const d = figureChoisie.dessin;
      const zoneP = d.zone.map((z) => ({ i: versPts(z.ts), prix: z.prix }));
      const tracesP = d.traces.map((t) => ({ ...t, i1: versPts(t.ts1), i2: versPts(t.ts2) }));
      const cass = versPts(d.cassure.ts);
      if (cass !== null && zoneP.every((z) => z.i !== null) && tracesP.every((t) => t.i1 !== null && t.i2 !== null)) {
        fig = {
          zone: zoneP as { i: number; prix: number }[],
          traces: tracesP as { role: string; i1: number; p1: number; i2: number; p2: number }[],
          cassure: { i: cass, prix: d.cassure.prix },
        };
      }
    }

    // Un niveau loin de la période regardée écraserait les prix : il attend qu'on revoie plus large. Le plan et la figure affichée, eux, tiennent toujours dans le cadre.
    const vus = simple ? pts.map((b) => b.close) : pts.flatMap((b) => [b.high, b.low]);
    const h = Math.max(...vus), b0 = Math.min(...vus), marge = (h - b0 || h * 0.01) * 0.35;
    const lignes = levels.filter((l) => (plan && (l.value === plan.stop || l.value === plan.objectif)) || (l.value <= h + marge && l.value >= b0 - marge));
    const tout = [h, b0, ...lignes.map((l) => l.value), ...(plan ? [plan.stop, plan.objectif, plan.entree] : []),
      ...(fig && figureChoisie ? [figureChoisie.objectif, figureChoisie.invalidation] : [])].filter((v): v is number => v != null && Number.isFinite(v));
    const min = Math.min(...tout), max = Math.max(...tout), span = max - min || 1;

    // L'échelle a sa marge à gauche sur grand écran : écrite par-dessus les bougies, elle ne se lisait pas.
    const echelle = !simple && !compact ? graduations(min, max, 5) : [];
    const gauche = echelle.length ? Math.max(...echelle.map((g) => g.texte.length)) * 7.4 + 12 : 0;
    // Une bougie a une largeur : la première et la dernière gardent une demi-place au bord. Le volume tient dans le bas, sous les prix.
    const pas = (XT - gauche) / pts.length, bord = bougies ? pas / 2 : 0, pied = bougies && pts.some((b) => (b.volume ?? 0) > 0) ? 34 : 0;
    const x = (i: number) => gauche + bord + (i / (pts.length - 1)) * (XT - gauche - 2 * bord);
    const y = (v: number) => PAD_T + (1 - (v - min) / span) * (SOL - pied - PAD_T);
    const line = pts.map((b, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(b.close).toFixed(1)}`).join(" ");
    return { pts, struct, x, y, line, fig, lignes, echelle, gauche, pas, reperes: temps.reperes(pts, x, XT), rising: pts[pts.length - 1].close >= pts[0].close };
  }, [complet, debut, fin, levels, figureChoisie, SOL, XT, plan, bougies, simple, compact, format, temps]);

  /* Tirer pour zoomer, et lire un prix en passant dessus. La position se mesure en fraction du tracé : l'échelle et la colonne des étiquettes n'en font pas partie. */
  const G = model?.gauche ?? 0;
  const zone = useRef<HTMLDivElement | null>(null);
  const [trace, setTrace] = useState<{ a: number; b: number } | null>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const tracant = useRef(false);
  const fraction = useCallback((clientX: number): number => {
    const r = zone.current?.getBoundingClientRect();
    if (!r || r.width === 0) return 0;
    return borne(((clientX - r.left) * (W / r.width) - G) / (XT - G), 0, 1);
  }, [W, XT, G]);

  const finirTrace = useCallback(() => {
    if (!tracant.current) return;
    tracant.current = false;
    setTrace((t) => {
      if (!t) return null;
      const visibles = fin - debut || 1;
      const i1 = debut + Math.round(Math.min(t.a, t.b) * visibles), i2 = debut + Math.round(Math.max(t.a, t.b) * visibles);
      // Un simple clic, ou une sélection trop courte pour rester lisible, n'est pas un zoom.
      if (i2 - i1 + 1 >= MIN_FENETRE) setFenetre([i1, i2]);
      return null;
    });
  }, [debut, fin]);
  useEffect(() => {
    // Le relâchement est écouté sur la fenêtre : un geste qui sort du cadre laisserait sinon la sélection collée au curseur.
    window.addEventListener("pointerup", finirTrace);
    window.addEventListener("pointercancel", finirTrace);
    return () => { window.removeEventListener("pointerup", finirTrace); window.removeEventListener("pointercancel", finirTrace); };
  }, [finirTrace]);

  if (!model) {
    return (
      <div ref={racine} className="flex items-center justify-center" style={{ height: 220, color: "var(--cap-ink-3)" }}>
        <span>Pas assez de prix pour tracer ce graphique.</span>
      </div>
    );
  }

  const { pts, struct, x, y, line, rising, fig, lignes } = model;
  // La figure passe au premier plan, le reste s'efface sans disparaître : on garde le repère, on perd la concurrence visuelle.
  const focus = fig !== null && figureChoisie !== null;
  const couleurFig = figureChoisie ? couleurDe(figureChoisie) : "";

  /** De quelques bougies avant le début de la figure jusqu'au dernier cours : la forme, et ce qui a suivi. */
  const zoomerSurFigure = () => {
    if (!figureChoisie?.dessin) return;
    const idx = new Map<number, number>();
    complet.forEach((b, i) => idx.set(b.timestamp, i));
    const debuts = [...figureChoisie.dessin.zone.map((z) => z.ts), ...figureChoisie.dessin.traces.map((t) => t.ts1)].map((t) => idx.get(t)).filter((v): v is number => v !== undefined);
    if (!debuts.length) return;
    const d = Math.min(...debuts), a = Math.max(0, d - Math.max(3, Math.round((complet.length - d) * 0.12)));
    if (complet.length - a >= MIN_FENETRE) setFenetre([a, complet.length - 1]);
  };

  /* La courbe commentée suit la STRUCTURE, pas ses deux extrémités : une grande courbe verte s'affichait au-dessus de la phrase
     « structure baissière ». Sans structure nette, ou pour qui débute, c'est le sens du mouvement affiché. */
  const monte = simple || struct.kind === "range" ? rising : struct.kind === "up";
  const stroke = monte ? "var(--cap-up)" : "var(--cap-down)";
  const highs = struct.swings.filter((s) => s.kind === "high"), lows = struct.swings.filter((s) => s.kind === "low");
  const seuil = version === 1 ? struct.invalidation : null;

  /* Les étiquettes : dans la colonne de droite ; sur un téléphone, posées sur le graphique avec celle du seuil, du côté où
     elles cachent le moins de prix. Il y en a jusqu'à cinq : là, elles ne portent que leur nom et les prix s'écrivent dessous. */
  const enBas = compact && !simple;
  const noms = focus ? [] : [
    ...lignes.map((l) => ({ nom: l.label, v: l.value, couleur: TONE[l.tone] })),
    ...(compact && seuil != null ? [{ nom: "Invalidation", v: seuil, couleur: "var(--cap-ink-2)" }] : []),
  ].map((n) => ({ ...n, texte: enBas ? n.nom : `${n.nom} ${format(n.v)}` }));
  const places = ecarter(noms.map((n) => y(n.v)), 23, 12, SOL - 8);
  const caches = (yy: number, de: number, a: number) => pts.filter((b, i) => x(i) >= de && x(i) <= a && Math.abs(y(b.close) - yy) < 13).length;
  const aDroite = noms.map((n, k) => { const l = n.texte.length * 7.8 + 14; return compact && caches(places[k], XT - l, XT) < caches(places[k], 0, l); });

  const p = choisie ? performance?.[choisie.cle] : null;
  const phrase = !simple ? struct.sentence
    : p == null || !cours || !choisie ? ""
    : Math.abs(p) < 0.05 ? `${choisie.dit}, le prix n’a presque pas bougé.`
    : `${choisie.dit}, le prix a ${p > 0 ? "gagné" : "perdu"} ${fr(Math.abs(p), 1)}\u00a0%\u00a0: il est passé de ${format(cours / (1 + p / 100))} à ${format(cours)}.`;

  const lu = survol !== null && !trace ? pts[survol] : null;
  const luTexte = !lu ? "" : bougies && !compact
    ? `${temps.dite(lu.timestamp)}, O ${format(lu.open)}, H ${format(lu.high)}, B ${format(lu.low)}, C ${format(lu.close)}${lu.volume ? `, V ${enGros(lu.volume)}` : ""}`
    : `${temps.dite(lu.timestamp)}\u00a0: ${format(lu.close)}`;

  const nombre = zoome ? (fin === complet.length - 1 && FENETRES.includes(pts.length) ? String(pts.length) : "") : "tout";
  const fenetres = FENETRES.filter((n) => complet.length > n + 4);

  return (
    <div ref={racine}>
      {simple && phrase && <Text tone="ink" className="mb-3">{phrase}</Text>}

      {figures.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span style={{ color: "var(--cap-ink-3)" }}>Figures repérées</span>
          {figures.map((f, k) => {
            const actif = choix === k, c = couleurDe(f);
            return (
              <button key={`${f.cle}-${f.i_fin}`} type="button" onClick={() => setChoix(actif ? null : k)} aria-pressed={actif}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-[1rem] underline-offset-[6px] transition-colors"
                style={{ color: actif ? c : "var(--cap-ink-2)", textDecoration: actif ? `underline 2px ${c}` : "none", fontWeight: actif ? 600 : 500 }}>
                <span aria-hidden>{NUMERO[k] ?? ""}</span>
                {f.nom}
                {f.statut === "annulee" && <span style={{ color: "var(--cap-ink-3)" }}>(annulée)</span>}
              </button>
            );
          })}
          {figureChoisie && (
            <span className="ml-auto flex flex-wrap items-center gap-x-5">
              <button type="button" onClick={zoomerSurFigure} className="cap-lien inline-flex min-h-[44px] items-center gap-1.5"><Maximize2 className="h-5 w-5" aria-hidden />Zoomer dessus</button>
              <button type="button" onClick={() => setChoix(null)} className="cap-lien min-h-[44px]">La retirer</button>
            </span>
          )}
        </div>
      )}

      <div ref={zone} className="relative w-full select-none"
        // La boîte a les proportions du dessin : une étiquette placée au pixel tombe sur ce qu'elle désigne, à toutes les largeurs.
        style={{ aspectRatio: `${W} / ${H}`, cursor: simple ? "default" : "col-resize", touchAction: "pan-y" }}
        onPointerDown={(e) => {
          const f = fraction(e.clientX);
          if (simple) { setSurvol(Math.round(f * (pts.length - 1))); return; }
          if (e.button !== 0) return; // un clic droit ouvre le menu, il ne laisse pas une sélection derrière lui
          tracant.current = true;
          setTrace({ a: f, b: f });
        }}
        onPointerMove={(e) => {
          const f = fraction(e.clientX);
          if (tracant.current) setTrace((t) => (t ? { ...t, b: f } : null));
          else setSurvol(Math.round(f * (pts.length - 1)));
        }}
        onPointerLeave={() => setSurvol(null)}
        onPointerCancel={() => setSurvol(null)}
        onDoubleClick={() => setFenetre(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={phrase ? `Graphique du prix. ${phrase}` : "Graphique du prix"}>
          <defs>
            <marker id={`${gid}-fleche`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={couleurFig} />
            </marker>
            <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" y1={PAD_T} x2="0" y2={SOL}>
              <stop offset="0%" stopColor={stroke} stopOpacity="0.16" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* L'échelle et les dates : assez pâles pour rester derrière. */}
          {model.echelle.map((g) => (
            <g key={g.v}>
              <line x1={G} x2={W - PAD_R} y1={y(g.v)} y2={y(g.v)} stroke="var(--cap-line)" strokeWidth="1" />
              <text x={G - 10} y={y(g.v) + 4.5} fontSize="13" textAnchor="end" fill="var(--cap-ink-3)">{g.texte}</text>
            </g>
          ))}
          <line x1={G} x2={XT} y1={SOL + 0.5} y2={SOL + 0.5} stroke="var(--cap-line)" />
          {model.reperes.map((r) => <text key={`${r.x}`} x={r.x} y={H - 7} fontSize="13" textAnchor="middle" fill="var(--cap-ink-3)">{r.texte}</text>)}

          {lignes.map((l) => (
            <line key={l.label} x1={G} x2={W - PAD_R} y1={y(l.value)} y2={y(l.value)} stroke={TONE[l.tone]} strokeWidth="1.2" strokeDasharray="5 5" opacity={focus ? 0.18 : 0.6} />
          ))}

          {bougies ? (
            <>
              <Volumes pts={pts} x={x} largeur={model.pas * 0.64} bas={SOL} haut={(SOL - PAD_T) * 0.17} />
              <Bougies pts={pts} x={x} y={y} largeur={model.pas * 0.64} pale={focus} />
            </>
          ) : (
            <>
              <motion.path d={`${line} L ${XT} ${SOL} L ${G} ${SOL} Z`} fill={`url(#${gid})`}
                initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DUR.slow, delay: reduce ? 0 : DUR.draw * 0.7 }} />
              {!simple && <path d={pts.map((b, i) => `M${x(i).toFixed(1)} ${y(b.high).toFixed(1)}V${y(b.low).toFixed(1)}`).join("")} stroke={stroke} strokeWidth="1" opacity={focus ? 0.12 : 0.3} />}
              <motion.path d={line} fill="none" stroke={stroke} strokeWidth={simple ? 2.6 : 2} strokeLinecap="round" strokeLinejoin="round"
                initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: DUR.draw, ease: EASE }} />
            </>
          )}

          {/* LA STRUCTURE : les pivots, reliés. C'est le seul schéma que nous posons, parce que c'est une description et non une
              prédiction. La pente de ces deux lignes EST la tendance. */}
          {version === 1 && (
            <g opacity={focus ? 0.16 : 1} style={{ transition: "opacity 200ms" }}>
              {[[highs, "var(--cap-down)"], [lows, "var(--cap-up)"]].map(([l, c]) => (l as typeof highs).length > 1 && (
                <polyline key={c as string} points={(l as typeof highs).map((s) => `${x(s.i)},${y(s.price)}`).join(" ")} fill="none" stroke={c as string} strokeWidth="1.3" strokeDasharray="4 4" opacity="0.75" />
              ))}
              {struct.swings.map((s) => <circle key={`${s.kind}-${s.i}`} cx={x(s.i)} cy={y(s.price)} r="3.5" fill={s.kind === "high" ? "var(--cap-down)" : "var(--cap-up)"} />)}
              {/* En trait plein : c'est le prix qui change la lecture, il ne se confond pas avec les niveaux. */}
              {seuil != null && <line x1={G} x2={XT} y1={y(seuil)} y2={y(seuil)} stroke="var(--cap-ink-3)" strokeWidth="1.4" />}
            </g>
          )}

          {/* LA FIGURE CHOISIE : une zone teintée plutôt qu'un trait épais sur le prix, ses lignes en trait net, la cassure marquée,
              et, depuis la cassure, l'objectif qu'elle annonce et ce qui l'annulerait. */}
          {focus && fig && figureChoisie && (() => {
            const xc = x(fig.cassure.i), yc = y(fig.cassure.prix), xfin = W - PAD_R, obj = figureChoisie.objectif, inv = figureChoisie.invalidation;
            const forme = fig.zone.map((z) => `${x(z.i)},${y(z.prix)}`).join(" ");
            return (
              <g>
                <polygon points={forme} fill={couleurFig} opacity="0.13" />
                <polygon points={forme} fill="none" stroke={couleurFig} strokeWidth="1" strokeLinejoin="round" opacity="0.45" />
                {fig.traces.map((t, k) => (
                  <line key={k} x1={x(t.i1)} y1={y(t.p1)} x2={x(t.i2)} y2={y(t.p2)} stroke={couleurFig} strokeWidth={t.role === "mat" ? 1.4 : 2} strokeDasharray={t.role === "mat" ? "3 3" : undefined} strokeLinecap="round" />
                ))}
                {obj != null && <line x1={xc} x2={xfin} y1={y(obj)} y2={y(obj)} stroke={couleurFig} strokeWidth="1.6" strokeDasharray="7 5" />}
                {inv != null && <line x1={xc} x2={xfin} y1={y(inv)} y2={y(inv)} stroke="var(--cap-ink-2)" strokeWidth="1.3" strokeDasharray="2 4" />}
                {obj != null && <line x1={xc} y1={yc} x2={xc + Math.min(60, (xfin - xc) * 0.5)} y2={y(obj)} stroke={couleurFig} strokeWidth="1.4" opacity="0.7" markerEnd={`url(#${gid}-fleche)`} />}
                <circle cx={xc} cy={yc} r="7" fill={couleurFig} opacity="0.18" />
                <circle cx={xc} cy={yc} r="4" fill={couleurFig} stroke="var(--cap-surface)" strokeWidth="1.5" />
              </g>
            );
          })()}

          {/* LE PLAN : en rouge ce qu'on perd si le stop est touché, en vert ce qu'on gagne si l'objectif l'est. Le rapport des deux
              hauteurs EST le gain pour 1 risqué : il se voit avant de se lire. */}
          {plan && (() => {
            const x0 = XT + 4, l = PLAN_W - 6, ye = y(plan.entree), ys = y(plan.stop), yo = y(plan.objectif), xd = x(pts.length - 1);
            return (
              <g opacity={focus ? 0.35 : plan.propose ? 1 : 0.6} style={{ transition: "opacity 200ms" }}>
                <rect x={x0} width={l} y={Math.min(ye, ys)} height={Math.abs(ys - ye)} fill="var(--cap-down)" fillOpacity="0.14" stroke="var(--cap-down)" strokeOpacity="0.45" />
                <rect x={x0} width={l} y={Math.min(ye, yo)} height={Math.abs(yo - ye)} fill="var(--cap-up)" fillOpacity="0.14" stroke="var(--cap-up)" strokeOpacity="0.45" />
                <line x1={xd} x2={x0 + l} y1={ye} y2={ye} stroke="var(--cap-ink-2)" strokeWidth="1.2" strokeDasharray={plan.propose ? undefined : "4 3"} />
                <circle cx={xd} cy={ye} r="3.5" fill="var(--cap-ink)" stroke="var(--cap-surface)" strokeWidth="1.5" />
              </g>
            );
          })()}

          {/* Une étiquette qui a glissé garde un fil vers son niveau. */}
          {!compact && noms.map((n, k) => <path key={n.nom} d={`M${W - PAD_R} ${y(n.v).toFixed(1)}l12 ${(places[k] - y(n.v)).toFixed(1)}`} fill="none" stroke={n.couleur} strokeWidth="1.2" opacity="0.6" />)}

          {lu && (
            <g>
              <line x1={x(survol!)} x2={x(survol!)} y1={PAD_T - 2} y2={SOL} stroke="var(--cap-ink-3)" strokeWidth="1" />
              <circle cx={x(survol!)} cy={y(lu.close)} r="4.5" fill="var(--cap-ink)" stroke="var(--cap-surface)" strokeWidth="2" />
            </g>
          )}
        </svg>

        {/* La période qu'on est en train de choisir : sans ce rectangle, on tire à l'aveugle. */}
        {trace && Math.abs(trace.a - trace.b) > 0.004 && (
          <div className="pointer-events-none absolute top-0" style={{ height: SOL, left: G + Math.min(trace.a, trace.b) * (XT - G), width: Math.abs(trace.a - trace.b) * (XT - G), backgroundColor: "var(--cap-ocean)", opacity: 0.12, boxShadow: "inset 1px 0 0 var(--cap-ocean), inset -1px 0 0 var(--cap-ocean)" }} />
        )}

        <div className="pointer-events-none absolute inset-0 text-[0.9375rem]">
          {plan && !focus && (() => {
            const pct = (v: number) => `${v >= plan.entree ? "+" : "−"}${fr(Math.abs(v / plan.entree - 1) * 100, 1)}\u00a0%`;
            const yo = y(plan.objectif), ys = y(plan.stop), ye = y(plan.entree), haut = Math.min(yo, ys), sous = haut < 34, min = compact ? 30 : 26;
            return (
              <>
                {PLAN_W >= 118 && <span className="absolute whitespace-nowrap rounded-full px-1 font-semibold" style={{ left: XT + 2, color: "var(--cap-ink-3)", backgroundColor: FOND, top: sous ? Math.max(yo, ys) + 4 : haut - 24 }}>{plan.propose ? "Plan calculé" : "Plan d’exemple"}</span>}
                {([[plan.objectif, yo, "var(--cap-up)"], [plan.stop, ys, "var(--cap-down)"]] as const).map(([v, yy, c]) => Math.abs(yy - ye) >= min && (
                  <span key={c} className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-semibold" style={{ left: XT + 1 + PLAN_W / 2, top: (yy + ye) / 2, color: c }}>{pct(v)}</span>
                ))}
              </>
            );
          })()}
          {noms.map((n, k) => (
            <span key={n.nom} className="absolute -translate-y-1/2 whitespace-nowrap rounded-full"
              style={{ top: places[k], color: n.couleur, ...(!compact ? { left: W - PAD_R + 16 } : { padding: "0 7px", backgroundColor: FOND, ...(aDroite[k] ? { right: W - XT } : { left: 0 }) }) }}>{n.texte}</span>
          ))}
          {!compact && !focus && seuil != null && (
            <span className="absolute -translate-y-1/2 whitespace-nowrap rounded-full px-2" style={{ left: G, top: y(seuil), color: "var(--cap-ink-2)", backgroundColor: FOND }}>Invalidation {format(seuil)}</span>
          )}
          {focus && fig && figureChoisie && (() => {
            const xs = fig.zone.map((z) => x(z.i)), ysz = fig.zone.map((z) => y(z.prix));
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2, haut = Math.min(...ysz), bas = Math.max(...ysz), dessus = haut > 48;
            const obj = figureChoisie.objectif, inv = figureChoisie.invalidation;
            const [yObj, yInv] = ecarter([obj != null ? y(obj) : -99, inv != null ? y(inv) : 9999], 24, -99, 9999);
            return (
              <>
                {/* Sur téléphone, pas de nom dans le tracé : le bouton choisi, juste au-dessus, nomme déjà la figure. */}
                {!compact && <span className="absolute whitespace-nowrap rounded-full px-2 py-0.5 font-semibold" style={{ left: borne(cx, 90, XT - 90), top: dessus ? haut : bas, transform: `translate(-50%, ${dessus ? "-135%" : "35%"})`, color: couleurFig, backgroundColor: FOND, boxShadow: `0 0 0 1px ${couleurFig}` }}>{NUMERO[choix ?? 0] ?? ""} {figureChoisie.nom}</span>}
                {obj != null && <span className="absolute right-0 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 font-medium" style={{ top: yObj, color: couleurFig, backgroundColor: FOND }}>Objectif {format(obj)}</span>}
                {inv != null && <span className="absolute right-0 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5" style={{ top: yInv, color: "var(--cap-ink-2)", backgroundColor: FOND }}>Annulée {figureChoisie.sens === "haussier" ? "sous" : "au-dessus de"} {format(inv)}</span>}
              </>
            );
          })()}
          {lu && (
            <span className="cap-num absolute top-0 whitespace-nowrap rounded-full px-2.5 font-semibold" style={{ color: "var(--ivoire)", backgroundColor: "var(--encre)", ...(x(survol!) > W / 2 ? { right: Math.max(0, W - x(survol!) - 60) } : { left: Math.max(0, x(survol!) - 60) }) }}>{luTexte}</span>
          )}
        </div>
      </div>

      {simple ? durees.length > 1 && choisie && (
        <SegmentedControl size="sm" className="mt-4" value={choisie.cle} onChange={setDuree} options={durees.map((d) => ({ value: d.cle, label: d.nom }))} aria-label="Durée affichée" />
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Text size="caption">
            {pts.length} bougies {deCombien(unite)}, du {temps.dite(pts[0].timestamp)} au {temps.dite(pts[pts.length - 1].timestamp)}.
            {version === 1 && !zoome && !compact ? " Tirez sur le graphique pour regarder une période de près." : ""}
          </Text>
          {fenetres.length > 0 && (
            <SegmentedControl size="sm" value={nombre} onChange={(v) => setFenetre([v === "tout" ? 0 : complet.length - Number(v), complet.length - 1])}
              options={[...fenetres.map((n) => ({ value: String(n), label: String(n) })), { value: "tout", label: "Toutes" }]} aria-label="Nombre de bougies affichées" />
          )}
        </div>
      )}

      {/* Le stop et l'objectif ont déjà leur prix dans le plan, juste au-dessus. */}
      {enBas && noms.some((n) => n.nom !== "Stop" && n.nom !== "Objectif") && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
          {noms.filter((n) => n.nom !== "Stop" && n.nom !== "Objectif").map((n) => (
            <div key={n.nom}>
              <dt className="text-[0.9375rem]" style={{ color: n.couleur }}>{n.nom}</dt>
              <dd className="cap-num font-semibold">{format(n.v)}</dd>
            </div>
          ))}
        </dl>
      )}

      {version === 1 && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            {([["Les sommets", "var(--cap-down)", 3], ["Les creux", "var(--cap-up)", 3], ...(seuil != null && !compact ? [["Le prix qui casse cette lecture", "var(--cap-ink-3)", 2]] : [])] as [string, string, number][]).map(([nom, c, e]) => (
              <span key={nom} className="flex items-center gap-1.5">
                <span aria-hidden className="w-4 rounded-full" style={{ backgroundColor: c, height: e }} />
                <Text size="caption" as="span">{nom}</Text>
              </span>
            ))}
          </div>
          <Text tone="ink" className="mt-3">{struct.sentence}</Text>
        </>
      )}

      {figureChoisie && <CarteFigure figure={figureChoisie} rang={choix ?? 0} format={format} court={bougies} horsChamp={!fig} onZoomer={zoomerSurFigure} />}
    </div>
  );
});
