"use client";

import Link from "next/link";
import type { Analysis, Dossier } from "@/lib/api";
import { fr, frSigned } from "@/lib/SettingsContext";
import { directionLabel, edgeSentence, scenarioSentence, tendanceExpliquee } from "@/lib/explain";
import { lessonFor, lessonHref } from "@/lib/lessonLinks";
import { typo } from "@/lib/typo";
import { points, voisins } from "@/facade/espace/lecture.js";
import { Num, Panel, Progress, Text } from "@/components/design-system";
import { LevelScale } from "./Gauges";
import { nomDe } from "./EnTete";
import { DixAchats, enBougies } from "./Plan";
import { Raisons, raisonsDuScanner } from "./Verdict";
import { DEUX_NOMBRES, composantes, deCombien, dureeFr, fenetreDite, leIndice, noteDe, portes, sensRegime, uniteAdjectif } from "./outils";

/* ── J'ai les bases : le détail, replié, une question par ligne ───────────── */

type Prix = (v: number) => string;

/** Les panneaux repliés du niveau « les bases ». Chacun se ferme sur sa réponse : on n'ouvre que ce qu'on se demande. */
export function Details({ a, d, assetPrice }: { a: Analysis; d: Dossier | null; assetPrice: Prix }) {
  return (
    <>
      <DetailNote a={a} avecScore={!!d?.score} />
      <DetailNiveaux a={a} d={d} assetPrice={assetPrice} />
      <DetailDuree a={a} />
      <DetailMarche a={a} d={d} assetPrice={assetPrice} />
      <DetailIndicateurs a={a} assetPrice={assetPrice} />
      <DetailHistorique a={a} />
    </>
  );
}

const points2 = (v: number) => `${frSigned(v, 0)} point${Math.abs(Math.round(v)) > 1 ? "s" : ""}`;

function DetailNote({ a, avecScore }: { a: Analysis; avecScore: boolean }) {
  const l = composantes(a), p = portes(a).filter((x) => Math.round(x.points) !== 0), phrase = tendanceExpliquee(a);
  if (!l.length) return null;
  return (
    <Panel title="La note du moteur" repliable="an-note">
      {avecScore && <Text size="small" className="mb-3">{DEUX_NOMBRES}</Text>}
      <Text size="small" className="mb-4">Chaque famille est notée sur 100, puis pesée. La note finale, {enBougies(a)}, est {noteDe(a)}.</Text>
      <div className="space-y-4">
        {l.map((c) => <Progress key={c.cle} label={`${c.nom} (${fr(c.poids, 0)}\u00a0% de la note)`} value={c.note} />)}
      </div>
      {p.length > 0 && a.portes && (
        <Text size="small" className="mt-5" tone="ink">
          Avant de regarder autour, la note était à {Math.round(a.portes.score_avant)}. {p.map((x) => `${x.nom}\u00a0: ${points2(x.points)}`).join(". ")}.
        </Text>
      )}
      {phrase && <Text size="small" className="mt-3">{phrase}</Text>}
      {avecScore && <Raisons titre="Pourquoi cette note" liste={raisonsDuScanner(a)} combien={3} />}
    </Panel>
  );
}

function DetailNiveaux({ a, d, assetPrice }: { a: Analysis; d: Dossier | null; assetPrice: Prix }) {
  const x = d ? points(d, { nom: nomDe(a), px: assetPrice, argent: String }).find((y) => y.id === "niveaux") : null;
  return (
    <Panel title="Support et résistance" repliable="an-niveaux">
      {x && (
        <div className="mb-6">
          <Text tone="ink">{x.dit}</Text>
          <Text size="small" className="mt-1.5">{x.veut}</Text>
        </div>
      )}
      <p className="mb-3 font-semibold">Dans la fourchette {fenetreDite(a)}</p>
      <LevelScale support={a.levels.support} resistance={a.levels.resistance} price={a.price.current} pivot={a.levels.pivot} format={assetPrice} noms={["Plus bas", "Plus haut"]} />
    </Panel>
  );
}

function DetailDuree({ a }: { a: Analysis }) {
  const w = a.trade_window;
  if (!w?.label_optimal) return null;
  const mesure = ["1d", "1w", "1mo"].includes(w.bar_label ?? a.timeframe);
  return (
    <Panel title="Combien de temps garder" repliable="an-duree">
      <Text tone="ink">Le plus souvent <strong>{dureeFr(w.label_optimal)}</strong>, entre {dureeFr(w.label_min)} et {dureeFr(w.label_max)}.</Text>
      <Text size="small" className="mt-1.5">
        {mesure ? "Mesuré sur 40 actifs\u00a0: le temps qu’il a fallu, en pratique, aux positions de ce moteur." : `Estimé d’après l’agitation du prix et la force de la tendance, en bougies ${deCombien(w.bar_label ?? a.timeframe)}.`}
      </Text>
      {[...(w.unreliable ? ["Sur cet actif, les données ne permettent pas de trancher."] : []), ...(w.warnings ?? [])].map((t) => (
        <Text key={t} size="small" tone="ink" className="mt-2">{typo(t)}</Text>
      ))}
    </Panel>
  );
}

function DetailMarche({ a, d, assetPrice }: { a: Analysis; d: Dossier | null; assetPrice: Prix }) {
  const x = d ? points(d, { nom: nomDe(a), px: assetPrice, argent: String }).find((y) => y.id === "force") : null, c = a.market_context;
  if (!x && (!c || c.regime === "UNKNOWN")) return null;
  const rs = c?.relative_strength;
  return (
    <Panel title="Par rapport à son marché" repliable="an-marche">
      {x && <><Text tone="ink">{x.dit}</Text><Text size="small" className="mt-1.5">{x.veut}</Text></>}
      {c && c.regime !== "UNKNOWN" && (
        <Text size="small" className="mt-3">
          Le moteur le compare aussi à {leIndice(c.benchmark)}, dont la tendance est {sensRegime(c.regime).replace("ier", "ière")}
          {rs != null && Math.abs(rs) >= 1 ? `\u00a0: ${fr(Math.abs(rs), 1)} points de ${rs > 0 ? "plus" : "moins"} sur les 20 dernières bougies` : ""}.
        </Text>
      )}
      {a.higher_timeframe?.interval && (
        <Text size="small" className="mt-3">
          Sur une durée plus longue, sa tendance {uniteAdjectif(a.higher_timeframe.interval)} est {a.higher_timeframe.trend === "BULLISH" ? "haussière" : a.higher_timeframe.trend === "BEARISH" ? "baissière" : "sans direction"}.
        </Text>
      )}
    </Panel>
  );
}

function DetailHistorique({ a }: { a: Analysis }) {
  const edge = edgeSentence(a), scenario = scenarioSentence(a), reg = Object.entries(a.historical_edge?.by_regime ?? {}).filter(([, s]) => s.enough);
  if (!edge && !scenario && !a.probabilites) return null;
  return (
    <Panel title="Ce que dit l’historique" repliable="an-historique">
      {edge && <Text tone="ink">{edge.text}</Text>}
      {scenario && <Text size="small" className="mt-2">{scenario}</Text>}
      {reg.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {reg.map(([r, s]) => (
            <li key={r}>
              <Text size="small" as="span">
                Marché {sensRegime(r)}, {s.n_trades} cas&nbsp;: {s.expectancy_net_r >= 0 ? "gain" : "perte"} moyen{s.expectancy_net_r >= 0 ? "" : "ne"} de {fr(Math.abs(s.expectancy_net_r), 2)} fois la somme risquée.
              </Text>
            </li>
          ))}
        </ul>
      )}
      {a.probabilites && <DixAchats p={a.probabilites} />}
    </Panel>
  );
}

/* ── Les indicateurs, avec ce qu'ils disent aujourd'hui ───────────────────── */

function DetailIndicateurs({ a, assetPrice }: { a: Analysis; assetPrice: Prix }) {
  const i = a.indicators, s = i.sma, connus = a.personnel?.a_expliquer, px = a.price.current;
  const moy = ([["20", s?.sma20], ["50", s?.sma50], ["200", s?.sma200]] as const).filter((x): x is ["20" | "50" | "200", number] => x[1] != null);
  const dessus = moy.filter((x) => px > x[1]).length;
  const l: { nom: string; cle: string; valeur: string; dit: string; tone?: "up" | "down" }[] = [
    { nom: "RSI", cle: "rsi", valeur: fr(i.rsi.value, 1), dit: i.rsi.value >= 70 ? "Au-dessus de 70\u00a0: le prix a beaucoup monté en peu de temps." : i.rsi.value <= 30 ? "Sous 30\u00a0: le prix a beaucoup baissé en peu de temps." : "Entre 30 et 70\u00a0: pas d’excès, ni en hausse ni en baisse." },
    { nom: "MACD", cle: "macd", valeur: i.macd.value != null ? `${assetPrice2(i.macd.value)}, signal ${assetPrice2(i.macd.signal_line)}` : fr(i.macd.histogram, 3), dit: i.macd.histogram >= 0 ? "Le MACD est au-dessus de sa ligne de signal\u00a0: l’élan court s’améliore." : "Le MACD est sous sa ligne de signal\u00a0: l’élan court faiblit." },
    ...(moy.length ? [{ nom: "Moyennes mobiles", cle: "ema", valeur: moy.map((x) => assetPrice(x[1])).join(", "), dit: `Moyennes ${moy.map((x) => x[0]).join(", ").replace(/, (\d+)$/, " et $1")}. Le prix est ${dessus === moy.length ? "au-dessus de toutes" : dessus === 0 ? "sous toutes" : `au-dessus de ${dessus} sur ${moy.length}`}.` }] : []),
    ...(i.adx ? [{ nom: "ADX", cle: "adx", valeur: fr(i.adx.value, 1), dit: i.adx.value >= 25 ? "Au-dessus de 25\u00a0: il y a une vraie tendance." : "Sous 25\u00a0: pas de tendance nette." }] : []),
    { nom: "ATR", cle: "atr", valeur: `${fr(i.atr_pct ?? (i.atr / px) * 100, 2)}\u00a0%`, dit: `Ce que le prix parcourt dans une bougie ordinaire\u00a0: ${assetPrice(i.atr)}. Un stop plus près saute souvent pour rien.` },
    ...(Number.isFinite(i.volume_ratio) && i.volume_ratio > 0 ? [{ nom: "Volume", cle: "volume", valeur: `${fr(i.volume_ratio, 1)} fois la moyenne`, dit: i.volume_ratio >= 1.2 ? "Beaucoup d’échanges derrière ce mouvement." : i.volume_ratio <= 0.7 ? "Peu d’échanges derrière ce mouvement." : "Dans la moyenne." }] : []),
    { nom: "Bandes de Bollinger", cle: "bollinger", valeur: `${assetPrice(i.bollinger.lower)} à ${assetPrice(i.bollinger.upper)}`, dit: "La zone où le prix passe l’essentiel de son temps. Quand elle se resserre, il bouge peu." },
  ];
  return (
    <Panel title="Les indicateurs" repliable="an-indicateurs">
      <Text size="small" className="mb-2">Calculés {enBougies(a)}. Tendance courte&nbsp;: {directionLabel(a).text.toLowerCase()}.</Text>
      <ul className="cap-lignes">
        {l.map((x) => {
          // Ce qui est masqué, c'est le cours, pas la lecture : la phrase parle de cet actif aujourd'hui, le lien vers la leçon s'efface quand la personne a dit connaître.
          const lecon = connus != null && !connus.includes(x.cle) ? null : lessonFor(x.nom);
          return (
            <li key={x.cle} className="py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-bold">{x.nom}</span>
                <Num className="font-bold">{x.valeur}</Num>
              </div>
              <Text size="small" className="mt-1">{x.dit}{lecon && <> <Link href={lessonHref(lecon.key)} className="cap-lien">{lecon.label}</Link></>}</Text>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Le MACD est un écart de prix : deux décimales suffisent, davantage sous 1. */
export const assetPrice2 = (v: number | null | undefined) => (v == null ? "n.d." : `${v < 0 ? "−" : ""}${fr(Math.abs(v), Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 3 : 5)}`);

/* ── Lire le graphique ────────────────────────────────────────────────────── */

/** « Comment le lire » : cinq gestes, dits avec les chiffres de l'actif affiché. */
export function GuideDuGraphique({ a, d, assetPrice, simple }: { a: Analysis; d: Dossier | null; assetPrice: Prix; simple: boolean }) {
  const { haut, bas } = d ? voisins(d) : { haut: null, bas: null };
  const v = a.indicators?.volume_ratio, x = d ? points(d, { nom: nomDe(a), px: assetPrice, argent: String }).find((y) => y.id === "niveaux") : null;
  const etapes: [string, string][] = [
    ["Commencez par la forme d’ensemble", "Des creux de plus en plus hauts\u00a0: ça monte. Des sommets de plus en plus bas\u00a0: ça baisse. La dernière bougie compte moins que la pente."],
    ["Cherchez les prix où il a déjà fait demi-tour", simple && (haut || bas) ? `En un an, il a fait demi-tour ${[bas && `${bas.touches} fois vers ${assetPrice(bas.prix)}, sous le prix du moment`, haut && `${haut.touches} fois vers ${assetPrice(haut.prix)}, au-dessus`].filter(Boolean).join(", et ")}. Ce sont des repères, pas des murs.` : x ? `${x.dit} Ce sont des repères, pas des murs.` : `Ces ${a.levels.window_bars ?? 20} dernières bougies, il est allé de ${assetPrice(a.levels.support)} à ${assetPrice(a.levels.resistance)}.`],
    ...(!simple && v != null && v > 0 ? [["Regardez le volume", `Un mouvement avec peu d’échanges est plus fragile. Ici, le volume vaut ${fr(v, 1)} fois sa moyenne.`] as [string, string]] : []),
    ["Gardez la même durée que vous", simple ? "Ici, une bougie dure un jour. C’est la bonne échelle pour garder un actif quelques semaines." : "Le même actif peut monter en bougies d’un jour et baisser en bougies de cinq minutes. Prenez celles qui vont avec le temps que vous comptez rester."],
    ["N’oubliez pas ce qu’il ne dit pas", "Un graphique montre le passé. Rien n’oblige le prix à continuer."],
  ];
  return (
    <ol className="space-y-4">
      {etapes.map(([titre, texte], i) => (
        <li key={titre} className="flex gap-3">
          <span aria-hidden className="cap-num w-6 shrink-0 font-bold" style={{ color: "var(--braise)" }}>{i + 1}</span>
          <div><p className="font-semibold">{titre}</p><Text size="small" className="mt-0.5">{texte}</Text></div>
        </li>
      ))}
      <li><Link href={lessonHref("lecon/1")} className="cap-lien">La leçon sur la lecture d’un graphique</Link></li>
    </ol>
  );
}
