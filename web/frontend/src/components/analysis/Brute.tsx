"use client";

import { ArrowRight } from "lucide-react";
import type { Analysis, Dossier } from "@/lib/api";
import { fr, frSigned, tonSigne, useFormatSomme } from "@/lib/SettingsContext";
import { buildReasons } from "@/lib/explain";
import { fraisParOrdre, resultatNet } from "@/lib/frais";
import { typo } from "@/lib/typo";
import { heureFr } from "@/lib/quand";
import { le, titreDe } from "@/facade/espace/lecture.js";
import { Button, Panel, Tableau, Text, type Colonne } from "@/components/design-system";
import { DepuisLecture } from "./DepuisLecture";
import { assetPrice2 } from "./Details";
import { EnTete, nomDe } from "./EnTete";
import { MePrevenir } from "./MePrevenir";
import { PartagerAnalyse } from "./PartagerAnalyse";
import { DejaOuverte, MemePari, RendezVousDuPlan, reperesDe, verdictDit } from "./Plan";
import { AVERTIR_COURT } from "@/facade/espace/score-dit.js";
import { partageDit, scoreDu, signesDu, signesEnLignes, sensDit } from "./ScoreNord";
import { DEUX_NOMBRES, REGIME_VOL, ageBougie, compact, composantes, dureeFr, leIndice, moisCourt, nomIndice, noteDe, noteDuJour, portes, revoirSimple, sensRegime, sourceDite, uniteFr } from "./outils";
import { usePlan, useVu } from "./usePlan";
import type { VerdictProps } from "./Verdict";

/* ── Je trade déjà : les chiffres, sans une phrase de trop ────────────────── */

type Ton = "up" | "down" | "ink";
const pct = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "n.d." : `${frSigned(v, d)}\u00a0%`);
/** La couleur suit ce qui est écrit : un écart qui se lit « 0,0 » n'est ni vert ni rouge. */
const ton = (v: number | null | undefined, d = 1): Ton => { const t = tonSigne(v, d); return t === "muted" ? "ink" : t; };
const COULEUR: Record<Ton, string> = { up: "var(--cap-up)", down: "var(--cap-down)", ink: "var(--cap-ink)" };

const DU_SENS: Record<string, Ton> = { hausse: "up", baisse: "down", plat: "ink" };

/** Un nom entier, et son petit nom quand trois cases se partagent un téléphone. */
const court = (long: string, petit: string) => <><span className="max-sm:hidden">{long}</span><span className="sm:hidden">{petit}</span></>;

function Case({ nom, v, t = "ink", sous }: { nom: React.ReactNode; v: string; t?: Ton; sous?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{nom}</dt>
      <dd className="cap-num font-bold leading-tight" style={{ color: COULEUR[t] }}>
        {v}{sous && <span className="block text-[0.9375rem] font-medium" style={{ color: "var(--cap-ink-3)" }}>{sous}</span>}
      </dd>
    </div>
  );
}
const GRILLE = "grid grid-cols-2 gap-x-3 gap-y-3 min-[380px]:grid-cols-3 sm:gap-x-5 md:grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))]";

/** Tout ce qui décide, sans défiler : prix, score, note, indicateurs, plan. */
export function VerdictBrut(p: VerdictProps) {
  const { a, d, assetPrice, live } = p;
  const somme = useFormatSomme(), nom = nomDe(a), cours = live?.price ?? a.price.current;
  const x = usePlan(a, cours), vu = useVu<HTMLDivElement>();
  const { plan, taille, perte, frais, taxe } = x, couts = taxe ? "frais et taxe" : "frais compris", i = a.indicators, s = i.sma, jour = noteDuJour(a, d), perf = a.performance, score = scoreDu(d);
  const ecart = (m: number | null | undefined) => (m ? pct((cours / m - 1) * 100, 1) : undefined);
  const refus = [...(a.tradeability?.blockers ?? []), ...(a.tradeability?.warnings ?? [])];
  const net = plan && taille?.position != null ? resultatNet(taille.position * (Math.abs(plan.suggested_tp - cours) / cours), taille.position, fraisParOrdre(frais, taille.position) + taille.position * taxe, fraisParOrdre(frais, taille.position)) : null;
  return (
    <Panel>
      <div ref={vu}>
        <EnTete a={a} version={2} assetPrice={assetPrice} live={live} ticker={p.ticker} cadence={p.cadence} suivi={p.suivi} onSuivre={p.onSuivre} />

        <dl className={`${GRILLE} mt-3 border-t pt-3.5`} style={{ borderColor: "var(--cap-line)" }}>
          {(score || p.enLecture) && <Case nom={court("Score de Nord", "Score")} v={score ? `${score.v} / 100` : "…"} t={score ? DU_SENS[score.sens] : "ink"} sous={score?.court} />}
          <Case nom={court("Note du moteur", "Moteur")} v={`${noteDe(a)} / 100`} sous={jour != null ? `${uniteFr(a.timeframe)}, ${jour} en 1 jour` : uniteFr(a.timeframe)} />
          <Case nom="RSI 14" v={fr(i.rsi.value, 1)} />
          <Case nom="MACD" v={assetPrice2(i.macd.value)} sous={`signal ${assetPrice2(i.macd.signal_line)}`} />
          <Case nom="Histogramme" v={assetPrice2(i.macd.histogram)} t={ton(i.macd.histogram, 5)} />
          {i.adx && <Case nom="ADX" v={fr(i.adx.value, 1)} sous={`DI ${fr(i.adx.plus_di, 0)} / ${fr(i.adx.minus_di, 0)}`} />}
          <Case nom="ATR" v={`${fr(i.atr_pct ?? (i.atr / cours) * 100, 2)}\u00a0%`} sous={assetPrice(i.atr)} />
          {([["MM20", s?.sma20], ["MM50", s?.sma50], ["MM200", s?.sma200]] as const).map(([n, m]) => m != null && <Case key={n} nom={n} v={assetPrice(m)} sous={ecart(m)} />)}
          {i.volume_ratio != null && i.volume_ratio > 0 && <Case nom="Volume" v={`× ${fr(i.volume_ratio, 1)}`} sous="moyenne 20" />}
          {perf && ([["1 sem.", perf["1w"]], ["1 mois", perf["1m"]], ["Depuis janv.", perf.ytd], ["1 an", perf["1y"]]] as const).map(([n, v]) => v != null && <Case key={n} nom={n} v={pct(v, 1)} t={ton(v)} />)}
        </dl>
        {score && <Text size="caption" className="mt-2.5">Score de Nord{"\u00a0"}: {AVERTIR_COURT.charAt(0).toLowerCase() + AVERTIR_COURT.slice(1)}</Text>}

        <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-[1.125rem]">
              {x.propose ? `Plan proposé, ${x.vente ? "vente" : "achat"}` : plan ? `Plan d’exemple, ${x.vente ? "vente à découvert" : "achat"}` : "Pas de plan"}
            </h3>
            {/* En quelques minutes, le refus vient des frais : revenir à l'ouverture n'y changerait rien. */}
            {!x.propose && a.nimbo?.revoir && !refus[0]?.startsWith("Intraday") && <Text size="caption" as="span">{revoirSimple(a.nimbo.revoir)}</Text>}
          </div>
          {plan && (
            <dl className={GRILLE}>
              <Case nom="Entrée" v={assetPrice(cours)} />
              <Case nom="Stop" v={assetPrice(plan.suggested_sl)} t="down" sous={pct((plan.suggested_sl / cours - 1) * 100, 1)} />
              <Case nom="Objectif" v={assetPrice(plan.suggested_tp)} t="up" sous={pct((plan.suggested_tp / cours - 1) * 100, 1)} />
              <Case nom="Gain / risque" v={fr(plan.risk_reward, 2)} />
              {taille?.position != null && <Case nom="Taille" v={somme(taille.position)} sous={`${taille.plafonnee ? "max., " : ""}risque ${fr(x.part, Number.isInteger(x.part) ? 0 : 1)}\u00a0%`} />}
              {perte != null && <Case nom="Au stop" v={`−${somme(perte)}`} t="down" sous={couts} />}
              {net != null && <Case nom="À l’objectif" v={`+${somme(net)}`} t="up" sous={couts} />}
            </dl>
          )}
          {refus.length > 0 && (
            <ul className="mt-3 space-y-0.5">
              {refus.map((t) => <li key={t} className="flex gap-2 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}><span aria-hidden className="font-bold" style={{ color: "var(--braise)" }}>!</span>{typo(t)}</li>)}
            </ul>
          )}
          {x.ouverte && <DejaOuverte p={x} nom={nom} assetPrice={assetPrice} />}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1" data-visite="analyse-position">
            <Button href={x.href} size="md" variant={x.propose ? "primary" : "secondary"} className="max-sm:w-full">Préparer cet ordre <ArrowRight className="cap-fleche h-5 w-5" /></Button>
            <MePrevenir symbol={a.symbol} nom={nom} cours={cours} assetPrice={assetPrice} reperes={reperesDe(a, d, plan)} />
            <PartagerAnalyse symbol={a.symbol} nom={nom} score={score ? null : noteDe(a)} verdict={score ? partageDit(score) : verdictDit(x)} />
          </div>
          <DepuisLecture a={a} score={noteDe(a)} />
        </div>
      </div>
    </Panel>
  );
}

/* ── Les tableaux ─────────────────────────────────────────────────────────── */

type Ligne = { cle: string; cases: (React.ReactNode | null)[]; teintes?: (Ton | undefined)[] };

/**
 * Un petit tableau de lecture : pas de tri, les lignes sont déjà dans l'ordre où elles se lisent. Sans `tetes`, un nom et sa
 * valeur. `larges` : les colonnes qui attendent un écran plus large qu'un téléphone.
 */
function Table({ titre, tetes = ["Mesure", "Valeur"], lignes, note, larges = [] }: { titre: string; tetes?: string[]; lignes: Ligne[]; note?: string; larges?: number[] }) {
  if (!lignes.length) return null;
  const colonnes: Colonne<Ligne>[] = tetes.map((t, k) => ({
    cle: `${k}`, titre: t, droite: k > 0, large: larges.includes(k),
    rendu: (l) => <span style={l.teintes?.[k] ? { color: COULEUR[l.teintes[k]!], fontWeight: 700 } : undefined}>{l.cases[k] ?? ""}</span>,
  }));
  return (
    <Panel title={titre} className="min-w-0">
      <Tableau colonnes={colonnes} lignes={lignes} cleLigne={(l) => l.cle} legende={titre} sansTetes={tetes[0] === "Mesure"} />
      {note && <Text size="caption" className="mt-2">{note}</Text>}
    </Panel>
  );
}

const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const PERF_NOMS = [["semaine", "1 sem."], ["mois", "1 mois"], ["trois_mois", "3 mois"], ["an", "1 an"]] as const;
const TENDANCE: Record<string, string> = { hausse: "Hausse", baisse: "Baisse", plat: "Plate" };

/** Tout le reste de l'analyse, en tableaux : ce que les deux autres versions disent en phrases. */
export function TableauxBruts({ a, d, assetPrice }: { a: Analysis; d: Dossier | null; assetPrice: (v: number) => string }) {
  const cours = a.price.current, i = a.indicators, e = a.historical_edge, f = a.fundamentals, c = a.market_context, w = a.trade_window, E = d?.entreprise;

  // Le score de Nord : ses douze signes, chacun avec sa mesure et son sens.
  const signes = signesDu(d), score = scoreDu(d);
  const douze: Ligne[] = signes && score ? signesEnLignes(signes).map((x) => ({ cle: x.cle, cases: [x.nom, x.valeur || "n.d.", sensDit(x.sens)], teintes: [undefined, undefined, x.sens ? DU_SENS[x.sens] : undefined] })) : [];

  // La note du moteur : ses parts, puis ce que la tendance de fond et le marché y changent.
  // Le moteur laisse tomber les décimales : la ligne « Arrondi » le dit, et la colonne tombe juste au dixième.
  const dixieme = (v: number) => Math.round(v * 10) / 10, effets = portes(a, true);
  const parts = composantes(a).map((x) => ({ ...x, part: dixieme((x.note * x.poids) / 100) })), somme10 = parts.reduce((t, x) => t + x.part, 0);
  const arrondi = dixieme(noteDe(a) - effets.reduce((t, x) => t + x.points, somme10));
  const note: Ligne[] = [
    ...parts.map((x) => ({ cle: x.cle, cases: [x.cle === "etirement" ? "Écart à la MM200" : x.nom, x.note, `${fr(x.poids, 0)}\u00a0%`, fr(x.part, 1)] })),
    ...(a.portes ? [{ cle: "avant", cases: ["Somme", "", "", fr(somme10, 1)] }] : []),
    ...effets.map((x, k) => ({ cle: `porte${k}`, cases: [x.nom, "", "", frSigned(x.points, 1)], teintes: [undefined, undefined, undefined, ton(x.points)] })),
    ...(a.portes && arrondi ? [{ cle: "arrondi", cases: ["Arrondi", "", "", frSigned(arrondi, 1)] }] : []),
    { cle: "note", cases: [<strong key="n">Note</strong>, "", "", <strong key="v">{noteDe(a)}</strong>] },
    ...(a.profile_score?.fundamentals_applied ? [{ cle: "fond", cases: ["Avec les comptes", "", `${fr((a.profile_score.fund_weight ?? 0) * 100, 0)}\u00a0%`, Math.round(a.profile_score.total)] }] : []),
  ];

  // Les niveaux, du plus haut au plus bas, le prix à sa place.
  const niveaux = [
    ...(d?.niveaux ?? []).map((n) => ({ prix: n.prix, nom: n.cote === "dessus" ? "Résistance" : "Support", touches: `${n.touches}`, quand: moisCourt(le(n.dernier)) })),
    { prix: a.levels.resistance, nom: "Haut 20", touches: "", quand: "" }, { prix: a.levels.support, nom: "Bas 20", touches: "", quand: "" },
    ...(d?.annee ? [{ prix: d.annee.haut, nom: "Haut 1 an", touches: "", quand: moisCourt(le(d.annee.haut_le)) }, { prix: d.annee.bas, nom: "Bas 1 an", touches: "", quand: moisCourt(le(d.annee.bas_le)) }] : []),
    { prix: cours, nom: "Prix", touches: "", quand: "" },
  ].filter((n) => n.prix > 0).sort((x, y) => y.prix - x.prix);

  // Une mesure par ligne, une unité de temps par colonne : dans l'autre sens, sept colonnes débordaient d'un téléphone.
  type Temps = Dossier["temps"][number];
  const unites = d?.temps ?? [], histo = (t: Temps) => (t.macd != null && t.signal != null ? t.macd - t.signal : null), ecartMM = (k: string) => (t: Temps) => t.moyennes[k]?.ecart ?? null;
  const temps: Ligne[] = unites.length ? ([
    ["RSI", (t) => t.rsi, (v) => fr(v, 0)], ["MACD, hist.", histo, assetPrice2, 5], ["ADX", (t) => t.adx, (v) => fr(v, 0)],
    ["MM20", ecartMM("20"), (v) => pct(v, 1), 1], ["MM50", ecartMM("50"), (v) => pct(v, 1), 1], ["MM200", ecartMM("200"), (v) => pct(v, 1), 1],
  ] as [string, (t: Temps) => number | null | undefined, (v: number) => string, number?][]).map(([nom, lire, ecrire, arrondiA]) => ({
    cle: nom, cases: [nom, ...unites.map((t) => { const v = lire(t); return v == null ? "n.d." : ecrire(v); })],
    teintes: [undefined, ...unites.map((t) => (arrondiA == null ? undefined : ton(lire(t), arrondiA)))],
  })) : [];

  const force = d?.force ? PERF_NOMS.filter(([k]) => d.force![k]).map(([k, n]) => { const x = d.force![k]!; return { cle: k, cases: [n, pct(x.lui, 1), pct(x.autre, 1), frSigned(x.ecart, 1)], teintes: [undefined, ton(x.lui), ton(x.autre), ton(x.ecart)] }; }) : [];

  type Mesure = { n_trades: number; enough?: boolean; expectancy_net_r?: number | null; se_r?: number | null; win_rate?: number | null; p_target?: number | null; p_stop?: number | null };
  const mesure = (cle: string, nom: string, m: Mesure | null | undefined): Ligne[] => (m?.n_trades && m.expectancy_net_r != null ? [{
    cle, cases: [nom, m.n_trades, `${frSigned(m.expectancy_net_r, 2)}${m.se_r != null ? ` ± ${fr(m.se_r, 2)}` : ""}`, m.win_rate != null ? `${fr(m.win_rate, 0)}\u00a0%` : "", m.p_target != null ? `${fr(m.p_target, 0)}\u00a0%` : "", m.p_stop != null ? `${fr(m.p_stop, 0)}\u00a0%` : ""],
    teintes: [undefined, undefined, m.enough === false ? undefined : ton(m.expectancy_net_r, 2)],
  }] : []);
  const histoire = e ? [
    ...mesure("tout", "Tout", { ...e, enough: e.enough_samples }),
    ...mesure("achat", "Achats", e.by_direction?.long), ...mesure("vente", "Ventes", e.by_direction?.short),
    ...Object.entries(e.by_regime ?? {}).flatMap(([r, m]) => mesure(r, maj(sensRegime(r)), m)),
  ] : [];

  const autres: Ligne[] = [
    ["Bollinger", `${assetPrice(i.bollinger.lower)} à ${assetPrice(i.bollinger.upper)}`], ["Bollinger, %B", i.bollinger.percent_b != null ? `${fr(i.bollinger.percent_b, 0)}\u00a0%` : null],
    ["Stochastique", i.stochastic ? `${fr(i.stochastic.k, 0)} / ${fr(i.stochastic.d, 0)}` : null], ["Williams %R", i.williams_r ? frSigned(i.williams_r.value, 0) : null],
    ["CMF", i.cmf ? frSigned(i.cmf.value, 2) : null], ["Écart à la MM200", i.extension?.atr != null ? `${frSigned(i.extension.atr, 1)} ATR` : null],
    ["Volatilité", a.volatility_context ? `${REGIME_VOL[a.volatility_context.regime] ?? a.volatility_context.regime}${a.volatility_context.percentile != null ? `, centile ${Math.round(a.volatility_context.percentile)}` : ""}` : null],
    ["Volatilité 20 / 60 j", a.volatility?.["20d"] != null && a.volatility?.["60d"] != null ? `${fr(a.volatility["20d"], 1)}\u00a0% / ${fr(a.volatility["60d"], 1)}\u00a0%` : null],
    ["Corrélation", c?.correlation != null ? `${fr(c.correlation, 2)} (${nomIndice(c.benchmark)})` : null], ["Marché", c && c.regime !== "UNKNOWN" ? `${nomIndice(c.benchmark)}, ${sensRegime(c.regime)}` : null],
    ["Durée typique", w?.label_optimal ? `${dureeFr(w.label_optimal)} (${dureeFr(w.label_min)} à ${dureeFr(w.label_max)})` : null],
  ].filter((x) => x[1] != null).map((x) => ({ cle: x[0]!, cases: x }));

  // Le chiffre de la fiche d'abord, déjà en pour cent ; ceux de l'analyse sont des fractions, sauf la dette.
  const compte = (cle: string, autre: number | null | undefined, fois = 1) => { const v = E?.[cle]; return typeof v === "number" ? v : autre != null ? autre * fois : null; };
  const part = (n: number) => (v: number) => `${fr(v, n)}\u00a0%`, brut = (n: number) => (v: number) => fr(v, n);
  const comptes: Ligne[] = ([
    ["Capitalisation", compte("vaut", f?.market_cap), (v) => compact(v, typeof E?.devise === "string" ? E.devise : undefined)], ["PER", compte("per", f?.pe_ratio), brut(1)], ["PER prévisionnel", f?.forward_pe, brut(1)],
    ["Dividende", compte("dividende", f?.dividend_yield, 100), part(2)], ["Marge nette", compte("marge", f?.profit_margin, 100), part(1)], ["Ventes, derniers comptes, sur un an", compte("croissance_ventes", f?.revenue_growth, 100), (v) => pct(v, 1)],
    ["ROE", compte("roe", f?.roe, 100), part(1)], ["Dette sur fonds propres", compte("dette_sur_fonds", f?.debt_to_equity), part(0)], ["Bêta", compte("beta", f?.beta), brut(2)],
  ] as [string, number | null | undefined, (v: number) => string][]).filter((x) => x[1] != null).map(([nom, v, ecrire]) => ({ cle: nom, cases: [nom, ecrire(v!)] }));

  const donnees: Ligne[] = ([
    ["Source", a.qualite_donnees?.source ? sourceDite(a.qualite_donnees.source) : null], ["Bougies lues", a.qualite_donnees?.bougies != null ? a.qualite_donnees.bougies.toLocaleString("fr-FR") : null], ["Dernière bougie", a.data_quality ? `il y a ${ageBougie(a.data_quality.last_bar_age_minutes)}` : null],
    ["Confiance", a.score.confidence != null ? `${Math.round(a.score.confidence)}\u00a0%` : null], ["Stop, objectif", a.risk_multiples ? `${fr(a.risk_multiples.sl_atr, 1)} ATR, ${fr(a.risk_multiples.tp_atr, 1)} ATR` : null], ["Moteur", a.engine_version ?? null],
  ] as [string, string | null][]).filter((x) => x[1] != null).map((x) => ({ cle: x[0], cases: x }));

  const rdv: Ligne[] = (d?.rendez_vous ?? []).slice(0, 6).map((r, k) => ({ cle: `${k}`, cases: [titreDe(r), `${r.estime ? "vers le " : ""}${moisCourt(le(r.quand))}${r.heure ? `, ${heureFr(r.heure)}` : ""}`, r.jours === 0 ? "aujourd’hui" : `${r.jours} j`] }));
  const raisons = buildReasons(a).filter((r) => r.tone === "up" || r.tone === "down");
  const pari = (a.correlation_positions?.proches.length ?? 0) > 0, plan = a.risk?.suggested_sl != null;

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:items-start">
      <div className="grid min-w-0 gap-5">
      <Table titre={score ? `Score de Nord\u00a0: ${score.v}, ${score.court}` : "Score de Nord"} tetes={["Signe", "Mesure", "Sens"]} lignes={douze} note={AVERTIR_COURT} />
      <Table titre="La note du moteur" tetes={["Famille", "Sur 100", "Poids", "Part"]} lignes={note} note={douze.length ? DEUX_NOMBRES : undefined} />
      <Table titre="Niveaux" tetes={["Niveau", "Prix", "Écart", "Touches", "Dernier"]} larges={[3]}
        lignes={niveaux.map((n) => ({ cle: `${n.nom}${n.prix}`, cases: n.nom === "Prix" ? [<strong key="p">Prix</strong>, <strong key="v">{assetPrice(n.prix)}</strong>, "", "", ""] : [n.nom, assetPrice(n.prix), pct((n.prix / cours - 1) * 100, 1), n.touches, n.quand] }))} />
      {(raisons.length > 0 || pari || (plan && a.evenements_plan)) && (
        <Panel title="Signaux" repliable="an-signaux">
          <ul className="space-y-1.5">
            {raisons.map((r) => <li key={r.text} className="flex gap-3 text-[1rem]"><span aria-hidden className="w-4 shrink-0 text-center font-bold" style={{ color: COULEUR[r.tone === "up" ? "up" : "down"] }}>{r.tone === "up" ? "▲" : "▼"}</span>{typo(r.text)}</li>)}
          </ul>
          {plan && <RendezVousDuPlan a={a} />}
          {pari && <MemePari c={a.correlation_positions!} vente={a.risk?.direction === "SHORT"} />}
        </Panel>
      )}
      </div>
      <div className="grid min-w-0 gap-5">
      {force.length > 0 && <Table titre="Force relative" tetes={["Durée", nomDe(a), d!.force!.repere.nom, "Écart, pts"]} lignes={force} />}
      <Table titre="Par unité de temps" tetes={["Bougies", ...unites.map((t) => ({ jour: "Jour", semaine: "Semaine", mois: "Mois" }[t.unite] ?? t.unite))]} lignes={temps}
        note={d ? `Semaine ${TENDANCE[d.horizons.semaine?.sens ?? ""]?.toLowerCase() ?? "n.d."}, mois ${TENDANCE[d.horizons.mois?.sens ?? ""]?.toLowerCase() ?? "n.d."}, année ${TENDANCE[d.horizons.an?.sens ?? ""]?.toLowerCase() ?? "n.d."}. Moyennes\u00a0: écart du prix.` : undefined} />
      <Table titre="Autres mesures" lignes={autres} />
      <Table titre="Le plan, rejoué dans son passé" tetes={["Quand", "Cas", "R moyen", "Gagnants", "Objectif", "Stop"]} larges={[4, 5]} lignes={histoire}
        note={a.edge_direction?.panel ? `Sur ${a.edge_direction.panel.base}\u00a0: ${frSigned(a.edge_direction.panel.expectancy_net_r, 2)} R par trade, frais compris.` : `R\u00a0: la somme risquée. Frais compris.${histoire.length > 3 ? ` Haussier, neutre, baissier\u00a0: ${c ? leIndice(c.benchmark) : "le marché"} ce jour-là.` : ""}`} />
      <Table titre="Comptes de l’entreprise" lignes={comptes} />
      <Table titre="Rendez-vous" tetes={["Quoi", "Date", "Dans"]} larges={[2]} lignes={rdv} />
      <Table titre="Données et méthode" lignes={donnees} />
      </div>
    </div>
  );
}
