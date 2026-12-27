"use client";

import { motion, useReducedMotion } from "framer-motion";
import { DUR, EASE, Num, Text } from "@/components/design-system";
import { fr } from "@/lib/SettingsContext";

/**
 * Two small pictures that replace two lists.
 *
 * A row reading "trend +0.92" asks the reader to hold a scale in their head
 * and place the number on it. A bar does that for them. Same data, same
 * precision — the figure is still printed — but the comparison between
 * families becomes a glance instead of an arithmetic exercise.
 *
 * This is the difference between showing data and dumping it, and it is the
 * whole reason the deeper levels exist rather than a raw JSON view.
 */

const FACTOR_LABELS: Record<string, string> = {
  trend: "Tendance",
  momentum: "Momentum",
  flow: "Flux",
  oscillators: "Oscillateurs",
  volume: "Volume",
};

/** Diverging bars, centred on zero: left is bearish, right is bullish. */
export function FactorBars({ directions }: { directions: Record<string, number> }) {
  const reduce = useReducedMotion();
  const rows = Object.entries(directions).filter(([, v]) => Number.isFinite(v));
  if (rows.length === 0) return null;

  return (
    <div className="space-y-4">
      {rows.map(([key, v], i) => {
        const pct = Math.min(1, Math.abs(v)) * 50; // half the track at most
        const bullish = v >= 0;
        return (
          <div key={key}>
            <div className="mb-1.5 flex items-baseline justify-between gap-4">
              <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
                {FACTOR_LABELS[key] ?? key}
              </span>
              <Num tone={v > 0.1 ? "up" : v < -0.1 ? "down" : "muted"} className="text-[0.9375rem]">
                {v > 0 ? "+" : v < 0 ? "−" : ""}{fr(Math.abs(v), 2)}
              </Num>
            </div>

            <div className="relative h-[6px] w-full rounded-full" style={{ backgroundColor: "var(--cap-line)" }}>
              {/* The zero mark. Without it a short bar reads as "small value"
                  instead of "close to neutral".

                  2px at ink-4: a hairline at line-strong (navy, 15 %) was
                  invisible against the track it sits on. */}
              <span
                aria-hidden
                className="absolute left-1/2 top-[-4px] h-[14px] w-[2px] -translate-x-1/2 rounded-full"
                style={{ backgroundColor: "var(--cap-ink-4)" }}
              />
              <motion.span
                className="absolute top-0 h-full rounded-full"
                // Teinte franche : la barre EST la comparaison d'un facteur à
                // l'autre. En teinte douce elle tenait 1,67:1 sur le panneau,
                // c'est-à-dire qu'on ne la voyait pas — et l'argument « le
                // chiffre à côté porte déjà la couleur » revenait à dire que
                // la barre ne servait à rien.
                style={{
                  backgroundColor: bullish ? "var(--cap-up-fill)" : "var(--cap-down-fill)",
                  left: bullish ? "50%" : undefined,
                  right: bullish ? undefined : "50%",
                }}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: DUR.slow, delay: i * 0.06, ease: EASE }}
              />
            </div>
          </div>
        );
      })}
      <Text size="caption" className="pt-1">
        À gauche du repère&nbsp;: baissier. À droite&nbsp;: haussier. Plus la barre est
        longue, plus la famille est franche.
      </Text>
    </div>
  );
}

/**
 * Where the price stands between its support and its resistance.
 *
 * The three numbers alone never answered the question people actually ask —
 * "suis-je proche d'un niveau ?" — because answering it meant subtracting two
 * of them. Here the position is the picture.
 */
export function LevelScale({
  support,
  resistance,
  price,
  pivot,
  format,
  noms: [bas, haut] = ["Support", "Résistance"],
}: {
  support: number;
  resistance: number;
  price: number;
  pivot?: number;
  format: (v: number) => string;
  /** Le nom des deux bords : « Plus bas » et « Plus haut » quand ce sont ceux d'une fourchette, pas des niveaux testés. */
  noms?: [bas: string, haut: string];
}) {
  const reduce = useReducedMotion();
  const span = resistance - support;
  if (!Number.isFinite(span) || span <= 0) return null;

  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const pos = clamp(((price - support) / span) * 100);
  const pivotPos = pivot != null ? clamp(((pivot - support) / span) * 100) : null;

  const toRes = ((resistance - price) / price) * 100;
  const toSup = ((price - support) / price) * 100;

  return (
    <div>
      <div className="relative h-[46px]">
        {/* The track runs support → resistance, so left is the floor. */}
        <div
          className="absolute inset-x-0 top-[22px] h-[6px] rounded-full"
          style={{
            background:
              "linear-gradient(90deg, var(--cap-up-fill) 0%, var(--cap-line-strong) 50%, var(--cap-down-fill) 100%)",
            opacity: 0.9,
          }}
        />

        {pivotPos != null && (
          <span
            aria-hidden
            className="absolute top-[17px] h-[16px] w-px"
            style={{ left: `${pivotPos}%`, backgroundColor: "var(--cap-ink-4)" }}
          />
        )}

        <motion.span
          className="absolute top-[16px] h-[18px] w-[18px] -translate-x-1/2 rounded-full"
          style={{
            backgroundColor: "var(--cap-surface)",
            boxShadow: "inset 0 0 0 2px var(--cap-ocean)",
          }}
          initial={reduce ? false : { left: "50%", opacity: 0 }}
          animate={{ left: `${pos}%`, opacity: 1 }}
          transition={{ duration: DUR.slow, ease: EASE }}
        />
      </div>

      <div className="flex items-baseline justify-between gap-4">
        <div>
          <Num tone="up" className="block text-[0.9375rem]">{format(support)}</Num>
          <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{bas}</span>
        </div>
        <div className="text-center">
          <Num className="block text-[0.9375rem]">{format(price)}</Num>
          <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>Prix</span>
        </div>
        <div className="text-right">
          <Num tone="down" className="block text-[0.9375rem]">{format(resistance)}</Num>
          <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{haut}</span>
        </div>
      </div>

      <Text size="caption" className="mt-4">
        {toRes < toSup
          ? `Le bord du haut est le plus proche\u00a0: ${fr(Math.max(0, toRes), 1)}\u00a0% au-dessus, contre ${fr(Math.max(0, toSup), 1)}\u00a0% jusqu’en bas.`
          : `Le bord du bas est le plus proche\u00a0: ${fr(Math.max(0, toSup), 1)}\u00a0% en dessous, contre ${fr(Math.max(0, toRes), 1)}\u00a0% jusqu’en haut.`}
      </Text>
    </div>
  );
}
