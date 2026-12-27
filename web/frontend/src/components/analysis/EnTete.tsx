"use client";

import { Star } from "lucide-react";
import type { Analysis } from "@/lib/api";
import { fr } from "@/lib/SettingsContext";
import { getAssetName } from "@/lib/assetInfo";
import { fraicheur } from "@/lib/seances";
import { typo } from "@/lib/typo";
import { LiveNum, Text } from "@/components/design-system";
import { RefreshTimer } from "@/components/app/RefreshTimer";
import { COMPTANT, type Version } from "./outils";

export interface Compteur { remaining: number; busy: boolean; paused: boolean; refreshNow: () => void }

/** Le nom du site, le même que dans la recherche et sur la fiche ; celui de la source (« AIR LIQUIDE ») pour un actif que le catalogue ne connaît pas. */
export const nomDe = (a: Analysis) => {
  const nom = getAssetName(a.symbol);
  return nom !== a.symbol ? nom : a.company?.name || nom;
};

const variation = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v), 2)}\u00a0%`;

/** Quel actif, à quel prix, et de quand. Le prix est la dernière cotation connue, pas celle du chargement de la page. */
export function EnTete({ a, version, assetPrice, live, ticker, cadence, suivi, onSuivre }: {
  a: Analysis;
  version: Version;
  assetPrice: (v: number) => string;
  live: { price: number; change: number } | null;
  ticker: Compteur;
  /** D'où vient la cadence de lecture du cours, dit au survol. */
  cadence: string;
  suivi: boolean;
  onSuivre: () => void;
}) {
  const nom = nomDe(a), change = live?.change ?? a.price.change, code = a.symbol.toUpperCase();
  const etoile = (
    <button type="button" onClick={onSuivre} aria-label={suivi ? "Ne plus suivre" : "Suivre cet actif"} className="cap-icone" aria-pressed={suivi}>
      <Star className="h-6 w-6" fill={suivi ? "var(--corail)" : "none"} />
    </button>
  );
  const horloge = <RefreshTimer remaining={ticker.remaining} busy={ticker.busy} paused={ticker.paused} onRefresh={ticker.refreshNow} hint={cadence} />;
  if (version === 2) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
        <h2 className="text-[1.5rem]">{nom}</h2>
        {nom !== a.symbol && <span style={{ color: "var(--cap-ink-3)" }}>{a.symbol}</span>}
        <span className="-mx-2">{etoile}</span>
        <LiveNum value={live?.price ?? a.price.current} format={assetPrice} className="text-[1.75rem] font-extrabold leading-none" />
        <LiveNum value={change} format={variation} tone={change >= 0 ? "up" : "down"} className="text-[1.1875rem] font-bold" />
        <Text size="caption" as="span" className="first-letter:uppercase">{typo(fraicheur(a.symbol))}{code.endsWith("=F") ? `, contrat à terme${COMPTANT[code] ? `, pas ${COMPTANT[code]}` : ""}` : ""}</Text>
        {horloge}
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2.5">
        <h2 className="text-[clamp(1.75rem,2.6vw,2.25rem)]">{nom}</h2>
        {nom !== a.symbol && <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{a.symbol}</span>}
        {etoile}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <LiveNum value={live?.price ?? a.price.current} format={assetPrice} className="text-[2.1rem] font-extrabold" />
        <LiveNum value={change} format={variation} tone={change >= 0 ? "up" : "down"} className="text-[1.25rem] font-bold" />
        {/* Relu toutes les cinq secondes, un cours de Paris a quand même quinze minutes : le compteur seul laissait croire au direct. */}
        <Text size="caption" as="span" className="first-letter:uppercase">{typo(fraicheur(a.symbol))}</Text>
        {version > 0 && horloge}
      </div>
      {/* Un contrat à terme n'est pas le prix au comptant qu'affiche un courtier : l'écart est petit mais réel. */}
      {version > 0 && code.endsWith("=F") && (
        <Text size="caption" className="mt-1 max-w-[38rem]">
          Contrat à terme{COMPTANT[code] ? `, pas le prix au comptant (${COMPTANT[code]})` : ""}&nbsp;: il cote en général un peu au-dessus.
        </Text>
      )}
    </div>
  );
}
