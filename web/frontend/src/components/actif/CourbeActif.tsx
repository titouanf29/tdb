"use client";

import { useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DUR, EASE, VIEWPORT } from "@/components/design-system";
import { useMouvementReduit } from "@/components/design-system/useMouvementReduit";

/**
 * Un actif, dessiné comme le site lit un marché : le prix, sa tendance, deux
 * niveaux, et rien d'autre. Les points sont les dernières séances réelles.
 */

export interface VisualSeries {
  points: number[];
  support: number;
  resistance: number;
}

export function buildPath(
  values: number[],
  w: number,
  h: number,
  padY = 10,
  /** D'autres valeurs à faire tenir dans le cadre (les niveaux). */
  etendue: number[] = []
): { d: string; x: (i: number) => number; y: (v: number) => number } {
  const min = Math.min(...values, ...etendue);
  const max = Math.max(...values, ...etendue);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => padY + (1 - (v - min) / span) * (h - padY * 2);
  const d = values
    .map((v, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(2)} ${y(v).toFixed(2)}`)
    .join(" ");
  return { d, x, y };
}

/** Des prix ronds à écrire sur le côté, trois à six. */
export function gradations(min: number, max: number): number[] {
  const brut = (max - min) / 6 || 1, dix = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * dix).find((p) => p >= brut) ?? brut, l: number[] = [];
  for (let k = Math.ceil(min / pas); k * pas <= max; k++) l.push(k * pas);
  return l;
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
/** « 2026-12-24 » → « 24 déc. » */
const jourCourt = (iso: string) => `${Number(iso.slice(8))}\u00a0${MOIS[Number(iso.slice(5, 7)) - 1]}`;

const CSS_VISUEL = `@keyframes cap-direct{0%{transform:translate(-50%,-50%) scale(.6);opacity:.55}100%{transform:translate(-50%,-50%) scale(3.2);opacity:0}}
.cap-direct-onde{animation:cap-direct 2.2s cubic-bezier(.2,.6,.3,1) infinite}
.anim-off .cap-direct-onde{animation:none;opacity:0}
@media (prefers-reduced-motion: reduce){.cap-direct-onde{animation:none;opacity:0}}
.cap-reticule{opacity:0;transition:opacity .2s}
.cap-reticule[data-on="1"]{opacity:1}`;

export function AnalysisVisual({
  series,
  className,
  showLevels = true,
  prix,
  nom,
  decimales = 2,
  jours = [],
  direct = false,
}: {
  series: VisualSeries;
  className?: string;
  showLevels?: boolean;
  /** Le dernier cours affiché (« 245,18 € ») : le réticule reprend
   *  l'unité. Sans lui, pas de réticule. */
  prix?: string;
  nom?: string;
  decimales?: number;
  /** La date de chaque point (AAAA-MM-JJ) : écrites sous la courbe et sous le curseur. */
  jours?: string[];
  /** Le marché cote en ce moment : le dernier point bat. */
  direct?: boolean;
}) {
  const boite = useRef<HTMLDivElement>(null);
  const [dessine, setDessine] = useState(false);
  const [survol, setSurvol] = useState<number | null>(null);
  const reduce = useMouvementReduit();
  const W = 800;
  const H = 300;
  // The page renders this twice. A shared gradient id is invalid HTML and
  // leaves the second instance depending on the first one's defs.
  const gradientId = `cap-fill-${useId().replace(/:/g, "")}`;

  const { d, y, areaD, trendD, traits } = useMemo(() => {
    // Les niveaux comptent dans l'échelle : sur de vrais cours, un support
    // peut se trouver sous le plus bas des séances dessinées.
    const niveaux = [series.support, series.resistance].filter((v) => Number.isFinite(v)), tous = [...series.points, ...niveaux];
    const { d, x, y } = buildPath(series.points, W, H, 10, niveaux);
    const traits = gradations(Math.min(...tous), Math.max(...tous));
    const areaD = `${d} L ${W} ${H} L 0 ${H} Z`;
    // A straight regression through the series: the trend, stated once.
    const n = series.points.length;
    const meanX = (n - 1) / 2;
    const meanY = series.points.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    series.points.forEach((v, i) => {
      num += (i - meanX) * (v - meanY);
      den += (i - meanX) ** 2;
    });
    const slope = den === 0 ? 0 : num / den;
    const at = (i: number) => meanY + slope * (i - meanX);
    const trendD = `M ${x(0)} ${y(at(0))} L ${x(n - 1)} ${y(at(n - 1))}`;
    return { d, y, areaD, trendD, traits };
  }, [series]);

  const n = series.points.length;
  const dernier = series.points[n - 1];
  const pct = (v: number) => `${(y(v) / H) * 100}%`;
  // L'unité du cours affiché (€, $, pts), reprise sous le curseur et sur les niveaux.
  // Ancrée au début, l'expression ne parcourt la chaîne qu'une fois.
  const unite = prix?.replace(/^[\d\s,.\-−]+/, "").trim();
  const nombre = (v: number, dec: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const format = (v: number) => nombre(v, v >= 10000 ? 0 : decimales) + (unite ? `\u00a0${unite}` : "");
  // Les prix sur le côté : ronds, sans décimales inutiles. Le dernier cours a sa pastille, un prix rond trop proche lui laisse la place.
  const rond = traits.length > 1 && traits[1] - traits[0] >= 1 ? 0 : decimales;
  const ici = nombre(dernier, dernier >= 10000 ? 0 : decimales), cote = prix ? traits.map((v) => ({ v, t: nombre(v, rond) })) : [];
  const large = Math.max(ici.length, ...cote.map((c) => c.t.length));
  const dates = jours.length === n && prix ? [0, .25, .5, .75, 1].map((p) => ({ p, t: jourCourt(jours[Math.round(p * (n - 1))]) })) : [];
  const bouge = (e: React.PointerEvent) => {
    const r = boite.current?.getBoundingClientRect();
    if (!r || e.pointerType === "touch") return;
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setSurvol(Math.max(0, Math.min(n - 1, i)));
  };
  const iSurvol = survol ?? n - 1;

  return (
    <div className={`relative text-[0.875rem] ${className ?? ""}`}>
    <div ref={boite} className="absolute left-0 top-0" style={{ right: prix ? `calc(${large}ch + 26px)` : 0, bottom: dates.length ? 30 : 0 }}
      onPointerMove={prix ? bouge : undefined} onPointerLeave={() => setSurvol(null)}>
    <style dangerouslySetInnerHTML={{ __html: CSS_VISUEL }} />
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${nom ? `${nom}, ` : ""}${n} dernières séances\u00a0: le prix, sa tendance, un support à ${format(series.support)} et une résistance à ${format(series.resistance)}`}
    >
      <defs>
        {/* userSpaceOnUse rather than the default. Mapped to the path's own
            bounding box, the gradient follows the line's height, so a rising
            series ends up tinted only on its right half. Anchored to the
            viewBox it washes evenly under the whole curve. */}
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
          <stop offset="0%" stopColor="var(--cap-ocean)" stopOpacity="0.15" />
          <stop offset="100%" stopColor="var(--cap-ocean)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {cote.map((c) => <line key={c.v} x1="0" x2={W} y1={y(c.v)} y2={y(c.v)} stroke="var(--cap-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}

      {showLevels && (
        <>
          {/* Two levels, labelled by position rather than by a legend. */}
          {/* Chaque niveau se trace de gauche à droite. */}
          {[{ v: series.resistance, c: "var(--cap-down)" }, { v: series.support, c: "var(--cap-up)" }].map((l, k) => (
            <motion.line key={k}
              x1="0" y1={y(l.v)} y2={y(l.v)}
              stroke={l.c} strokeWidth="1" strokeDasharray="6 5" vectorEffect="non-scaling-stroke"
              initial={reduce ? false : { x2: 0 }}
              animate={{ x2: W }}
              transition={{ duration: 0.9, delay: k * 0.12, ease: EASE }}
            />
          ))}
        </>
      )}

      <motion.path
        d={trendD}
        stroke="var(--cap-ink-4)"
        strokeWidth="1"
        fill="none"
        initial={reduce ? false : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={VIEWPORT}
        transition={{ duration: DUR.draw, delay: 0.5, ease: EASE }}
      />

      <motion.path
        d={areaD}
        fill={`url(#${gradientId})`}
        initial={reduce ? false : { opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={VIEWPORT}
        // Only once the line has finished. Fading the fill in underneath a
        // half-drawn line puts colour where no data has been plotted yet.
        transition={{ duration: DUR.slow, delay: DUR.draw }}
      />

      {/* Une fois tracée, la courbe devient un chemin simple : le tiret animé
          (pathLength) se recalculait mal avec vector-effect à chaque rendu, et
          la courbe se retrouvait coupée avant la fin au survol. */}
      {dessine || reduce ? (
        <path d={d} fill="none" stroke="var(--cap-ocean)" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      ) : (
      <motion.path
          d={d}
          fill="none"
          stroke="var(--cap-ocean)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          initial={reduce ? false : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={VIEWPORT}
          transition={{ duration: DUR.draw, ease: EASE }}
          onAnimationComplete={() => setDessine(true)}
        />
      )}

      {/* A scan sweeping across as the curve is drawn.
          Not a dot riding the path: this SVG stretches with
          preserveAspectRatio="none", which turns any circle into an ellipse
          and made the marker read as a squashed oval. A vertical rule is the
          one shape that survives non-uniform scaling intact — and it says
          "this is being read left to right", which is exactly what the curve
          is doing. */}
      {!reduce && (
        <motion.line
          y1="0"
          y2={H}
          stroke="var(--cap-ocean)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
          initial={{ x1: 0, x2: 0, opacity: 0 }}
          whileInView={{ x1: W, x2: W, opacity: [0, 0.45, 0.45, 0] }}
          viewport={VIEWPORT}
          transition={{
            duration: DUR.draw,
            ease: EASE,
            opacity: { duration: DUR.draw, times: [0, 0.08, 0.88, 1], ease: "linear" },
          }}
        />
      )}

    </svg>

      {/* Les éléments ronds et le texte sont en HTML, par-dessus : dans le SVG
          étiré, un cercle deviendrait une ellipse. */}
      {prix && (
        <div aria-hidden className="cap-reticule pointer-events-none absolute inset-y-0" data-on={survol !== null ? "1" : "0"}
          style={{ left: `${(iSurvol / (n - 1)) * 100}%` }}>
          <span className="absolute inset-y-0 w-px" style={{ backgroundColor: "var(--cap-ink-4)" }} />
          <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ top: pct(series.points[iSurvol]), backgroundColor: "var(--cap-ocean)", boxShadow: "0 0 0 3px var(--cap-surface)" }} />
          <span className="cap-num absolute -translate-y-[170%] whitespace-nowrap rounded-[12px] px-3 py-1.5 text-[1rem] font-semibold"
            style={{ top: pct(series.points[iSurvol]), left: iSurvol > n * 0.8 ? "auto" : 8, right: iSurvol > n * 0.8 ? 8 : "auto",
                     backgroundColor: "var(--cap-navy)", color: "var(--ivoire)" }}>
            {jours.length === n && <span className="font-normal">{jourCourt(jours[iSurvol])}{"\u2002"}</span>}{format(series.points[iSurvol])}
          </span>
        </div>
      )}

      {/* Le dernier cours. Il bat doucement quand le marché cote. */}
      {(dessine || reduce) && survol === null && (
        <span aria-hidden className="pointer-events-none absolute" style={{ left: "calc(100% - 6px)", top: pct(dernier) }}>
          {direct && <span className="cap-direct-onde absolute left-0 top-0 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "var(--cap-ocean)" }} />}
          <span className="absolute left-0 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ backgroundColor: "var(--cap-ocean)", boxShadow: "0 0 0 3px var(--cap-surface)" }} />
        </span>
      )}

      {cote.map((c) => Math.abs(y(c.v) - y(dernier)) > H * .09 && (
        <span key={c.v} aria-hidden className="absolute left-full -translate-y-1/2 whitespace-nowrap pl-[18px] tabular-nums" style={{ top: pct(c.v), color: "var(--cap-ink-2)" }}>{c.t}</span>
      ))}
      {prix && <span aria-hidden className="absolute left-full ml-[10px] -translate-y-1/2 whitespace-nowrap rounded-[10px] px-2 py-1 font-bold tabular-nums"
        style={{ top: pct(dernier), backgroundColor: "var(--cap-navy)", color: "var(--ivoire)" }}>{ici}</span>}
      {dates.map((q) => (
        <span key={q.p} aria-hidden className={`absolute top-full whitespace-nowrap pt-2 ${q.p === .25 || q.p === .75 ? "hidden sm:block" : ""}`}
          style={{ left: `${q.p * 100}%`, transform: `translateX(${-q.p * 100}%)`, color: "var(--cap-ink-2)" }}>{q.t}</span>
      ))}
    </div>
    </div>
  );
}
