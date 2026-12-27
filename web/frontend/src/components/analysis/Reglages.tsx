"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ChevronDown, Loader2, Search } from "lucide-react";
import type { Favorite } from "@/lib/api";
import { fr, frSigned, tonSigne } from "@/lib/SettingsContext";
import { TRADING_STYLES, TRADING_STYLE_IDS, type TradingStyleId, type TradingStyleProfile } from "@/lib/tradingStyle";
import { NIVEAUX_RISQUE, RISQUE, type NiveauRisque } from "@/lib/risque";
import { Button, SegmentedControl, Text } from "@/components/design-system";
import { ListeSuggestions, useFermetureExterieure, type useAssetSuggestions } from "@/components/app/assetSearch";
import { deCombien, uniteFr, type Version } from "./outils";

interface Props {
  version: Version;
  /** La recherche d'actif, partagée avec l'en-tête du site. */
  recherche: ReturnType<typeof useAssetSuggestions>;
  texte: string;
  onTexte: (t: string) => void;
  onEnvoyer: (e: React.FormEvent) => void;
  onChoisir: (symbole: string) => void;
  occupe: boolean;
  symbol: string;
  mesActifs: Favorite[];
  horizon: TradingStyleId;
  style: TradingStyleProfile;
  onHorizon: (id: string) => void;
  unite: string;
  onUnite: (t: string) => void;
  risque: NiveauRisque;
  onRisque: (n: NiveauRisque) => void;
  /** L'horizon choisi ici n'est pas celui du compte : le dire, et proposer d'en faire le réglage. */
  autreQueLeCompte: string | null;
  onAdopter: () => void;
  adopte: boolean;
}

const pctRisque = (n: NiveauRisque) => `${fr(RISQUE[n].pct, Number.isInteger(RISQUE[n].pct) ? 0 : 1)}\u00a0%`;

/**
 * Quel actif, et comment le regarder.
 *
 * « Je débute » ne voit que la recherche : horizon, bougies et risque sont réglés pour lui, sur les bougies d'un jour, comme
 * sur la fiche. « J'ai les bases » lit ses réglages en une ligne et les ouvre s'il veut. « Je trade déjà » a tout sur la même
 * ligne que la recherche, sans une phrase.
 */
export function Reglages(p: Props) {
  const { version, recherche: sugg, style } = p;
  const forme = useRef<HTMLFormElement>(null);
  useFermetureExterieure(forme, sugg.ouvert, () => sugg.setOuvert(false));
  const [ouvert, setOuvert] = useState(false);

  const champ = (
    <div className="relative min-w-0 flex-1 sm:min-w-[15rem]">
      <label htmlFor="analyse-actif" className={version === 2 ? "sr-only" : "mb-2 block font-semibold"}>Chercher un actif</label>
      <input id="analyse-actif" value={p.texte} onChange={(e) => p.onTexte(e.target.value)} onKeyDown={sugg.touche}
        onFocus={() => sugg.hits.length && sugg.setOuvert(true)} placeholder="Apple, bitcoin, CAC 40…"
        role="combobox" aria-expanded={sugg.ouvert} aria-autocomplete="list" autoComplete="off" className="cap-champ !text-[1.1875rem]" />
      <AnimatePresence>
        {sugg.ouvert && p.texte.trim().length >= 2 && (
          <ListeSuggestions requete={p.texte} hits={sugg.hits} actif={sugg.actif} cherche={sugg.cherche} onSurvol={sugg.setActif} onChoisir={p.onChoisir}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 overflow-hidden p-1.5 sm:right-auto sm:w-[24rem]" />
        )}
      </AnimatePresence>
    </div>
  );
  const bouton = (
    <Button type="submit" size="md" disabled={p.occupe} className="shrink-0 max-sm:!h-[54px] max-sm:!w-[54px] max-sm:!px-0">
      {p.occupe ? <><Loader2 className="h-5 w-5 animate-spin" aria-hidden /><span className="sr-only">Analyse en cours</span></>
        : <><Search className="h-5 w-5 sm:hidden" aria-hidden /><span className="max-sm:sr-only">Analyser</span></>}
    </Button>
  );

  return (
    <section data-panneau="surface" className={version === 2 ? "px-4 py-3 sm:px-5" : "px-5 py-6 sm:px-7 sm:py-7"} aria-label="L’actif à analyser">
      <form ref={forme} onSubmit={p.onEnvoyer} className="flex flex-wrap items-end gap-2.5 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-end gap-2.5 max-sm:basis-full sm:gap-3">{champ}{bouton}</div>
        {version === 2 && (
          <div className="flex w-full gap-2 sm:w-auto sm:gap-3">
            <Choix nom="Horizon" valeur={p.horizon} onChange={p.onHorizon} court={HORIZON_COURT[p.horizon]} options={TRADING_STYLE_IDS.map((id) => [id, TRADING_STYLES[id].label.fr])} />
            <Choix nom="Bougies" valeur={p.unite} onChange={p.onUnite} court={uniteFr(p.unite).replace("semaine", "sem.")} options={style.timeframes.map((t) => [t, `Bougies ${uniteFr(t)}`])} />
            <Choix nom="Risque" valeur={p.risque} onChange={(v) => p.onRisque(v as NiveauRisque)} options={NIVEAUX_RISQUE.map((n) => [n, `Risque ${pctRisque(n)}`])} />
          </div>
        )}
      </form>

      {/* Mes actifs, en un geste : celui qui a le plus bougé d'abord. */}
      {p.mesActifs.length > 0 && (
        <div role="group" aria-label="Mes actifs"
          className={version === 2 ? "-mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]" : "mt-4 flex flex-wrap items-center gap-2"}>
          {version < 2 && <span className="mr-1 font-semibold">Mes actifs</span>}
          {[...p.mesActifs].sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0)).slice(0, version === 0 ? 5 : version === 1 ? 8 : 20).map((f) => {
            const v = f.change ?? 0;
            return (
              <button key={f.symbol} type="button" onClick={() => p.onChoisir(f.symbol)} aria-pressed={f.symbol === p.symbol} className="cap-pastille shrink-0">
                {f.name || f.symbol}
                <span className="cap-num" style={{ color: { up: "var(--cap-up)", down: "var(--cap-down)", muted: "inherit" }[tonSigne(v, 1)] }}>{frSigned(v, 1)}&nbsp;%</span>
              </button>
            );
          })}
        </div>
      )}

      {version === 1 && (
        <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--cap-line)" }}>
          <div className="flex items-center justify-between gap-3">
            <Text size="small" as="span" tone="ink" className="min-w-0">
              {style.label.fr}, bougies {deCombien(p.unite)}, risque {pctRisque(p.risque)}
            </Text>
            <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} className="cap-lien min-h-[44px] shrink-0">{ouvert ? "Fermer" : "Régler"}</button>
          </div>
          {ouvert && (
            <div className="cap-apparait mt-2 flex flex-col gap-4 pb-1">
              <Reglage titre="Combien de temps vous gardez une position">
                <SegmentedControl size="sm" options={TRADING_STYLE_IDS.map((id) => ({ value: id, label: TRADING_STYLES[id].label.fr }))} value={p.horizon} onChange={p.onHorizon} aria-label="Horizon d’analyse" />
              </Reglage>
              <Reglage titre="Ce que montre une bougie">
                <SegmentedControl size="sm" options={style.timeframes.map((t) => ({ value: t, label: uniteFr(t) }))} value={p.unite} onChange={p.onUnite} aria-label="Unité de temps" />
              </Reglage>
              <Reglage titre="Ce que vous acceptez de perdre sur une position">
                <SegmentedControl size="sm" options={NIVEAUX_RISQUE.map((n) => ({ value: n, label: `${RISQUE[n].label} ${pctRisque(n)}` }))} value={p.risque} onChange={p.onRisque} aria-label="Risque par trade" />
              </Reglage>
            </div>
          )}
        </div>
      )}

      {version > 0 && p.autreQueLeCompte && (
        <Text size="caption" className="mt-2">
          Pour cette analyse seulement. Votre réglage du site reste {p.autreQueLeCompte}.{" "}
          <button type="button" onClick={p.onAdopter} disabled={p.adopte} className="cap-lien">En faire mon réglage</button>
        </Text>
      )}
    </section>
  );
}

function Reglage({ titre, children }: { titre: string; children: React.ReactNode }) {
  return <div className="min-w-0"><Text size="caption" className="mb-1.5">{titre}</Text>{children}</div>;
}

const HORIZON_COURT: Record<TradingStyleId, string> = { scalp: "Scalping", day: "Day", swing: "Swing", long: "Long" };

/** `court` : ce qui s'écrit sur un téléphone, où trois choix tiennent sur une ligne. */
function Choix({ nom, valeur, options, onChange, court }: { nom: string; valeur: string; options: [valeur: string, titre: string][]; onChange: (v: string) => void; court?: string }) {
  const id = useId(), titre = options.find(([v]) => v === valeur)?.[1] ?? "";
  return (
    <div className="cap-champ cap-choisir min-w-0 !w-auto !px-3 max-sm:flex-auto max-sm:!text-[1rem]">
      <span aria-hidden className="truncate">{court ? <><span className="sm:hidden">{court}</span><span className="max-sm:hidden">{titre}</span></> : titre}</span>
      <ChevronDown aria-hidden className="h-4 w-4 shrink-0" />
      <label htmlFor={id} className="sr-only">{nom}</label>
      <select id={id} value={valeur} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  );
}
