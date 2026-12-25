import type { Analysis } from "@/lib/api";
// LA VIRGULE DÉCIMALE, PAS LE POINT.
//
// Ce fichier est celui qui écrit les phrases de l'écran d'analyse, et il les
// écrivait avec `toFixed` : « ce plan a perdu 0.06 R », « volume 1.5× la
// moyenne », « une résistance est à 2.3 % au-dessus ». Dans une interface
// française c'est une faute, et c'est précisément pour elle que `fr()` existe.
import { fr } from "@/lib/SettingsContext";

/**
 * Turning an analysis into sentences.
 *
 * This is the product's actual promise — "des données financières complexes
 * en décisions compréhensibles" — so it lives in one place rather than being
 * scattered through the screen as ternaries. Every line here is derived from
 * a number the engine computed; nothing is invented, and nothing is softened.
 *
 * The rules, in order of importance:
 *
 *   1. Say the direction, then why, then what would make it wrong.
 *   2. Never state more confidence than the data supports. When the sample is
 *      thin or the bars are stale, that IS the headline.
 *   3. Name the disagreement when factors disagree. A verdict that hides its
 *      own contradiction is how a user ends up asking "pourquoi il dit de
 *      vendre alors que l'EMA dit l'inverse".
 */

export interface Reason {
  text: string;
  tone: "up" | "down" | "neutral" | "warn";
}

const FACTOR_LABELS: Record<string, string> = {
  trend: "la tendance",
  momentum: "le momentum",
  flow: "les flux",
  oscillators: "les oscillateurs",
  volume: "le volume",
};

/** Direction as a word people use, from the engine's own trend string. */
export function directionLabel(a: Analysis): { text: string; tone: "up" | "down" | "neutral" } {
  const t = (a.trend || "").toUpperCase();
  if (t.includes("BULL") || t.includes("HAUSS")) return { text: "Haussier", tone: "up" };
  if (t.includes("BEAR") || t.includes("BAISS")) return { text: "Baissier", tone: "down" };
  return { text: "Neutre", tone: "neutral" };
}

/**
 * Ce que « Tendance de fond » mesure, avec les chiffres.
 *
 * Le mot seul trompait : « Neutre » à côté d'un score de 71 et d'une
 * proposition d'achat se lisait comme une contradiction. Il n'y en a pas —
 * la tendance se lit sur l'alignement du cours et de ses moyennes 20 et 50,
 * le score sur l'ensemble des signaux, dont le momentum. La phrase dit où est
 * le cours par rapport aux deux moyennes, et la tendance de l'unité
 * supérieure quand elle ne va pas dans le même sens.
 */
export function tendanceExpliquee(a: Analysis, prix: (v: number) => string): string | null {
  const e = a.indicators?.ema;
  const c = a.price?.current;
  if (!e || e.ema20 == null || e.ema50 == null || c == null) return null;
  const sur20 = c > e.ema20, sur50 = c > e.ema50;
  const m20 = `sa moyenne 20 (${prix(e.ema20)})`, m50 = `sa moyenne 50 (${prix(e.ema50)})`;
  let phrase: string;
  const t = directionLabel(a).tone;
  if (t === "up") phrase = `Le cours est au-dessus de ${m20} et de ${m50}, rangées vers le haut.`;
  else if (t === "down") phrase = `Le cours est sous ${m20} et sous ${m50}, rangées vers le bas.`;
  else if (sur20 && !sur50) phrase = `Le cours est repassé au-dessus de ${m20}, mais pas encore de ${m50}\u00a0: la reprise n’est pas confirmée.`;
  else if (!sur20 && sur50) phrase = `Le cours est retombé sous ${m20}, mais reste au-dessus de ${m50}\u00a0: la tendance hésite.`;
  else phrase = `Le cours et ses moyennes 20 (${prix(e.ema20)}) et 50 (${prix(e.ema50)}) ne sont pas rangés dans un sens net.`;
  const h = a.higher_timeframe;
  const unite: Record<string, string> = { "1wk": "hebdomadaire", "1d": "journalière", "1mo": "mensuelle", "4h": "en 4 heures" };
  if (h && h.interval && (h.trend === "BULLISH" || h.trend === "BEARISH")) {
    const sensH = h.trend === "BULLISH" ? "up" : "down";
    if (sensH !== t) {
      phrase += ` La tendance ${unite[h.interval] ?? "de l’unité supérieure"} est ${h.trend === "BULLISH" ? "haussière" : "baissière"}.`;
    }
  }
  return phrase;
}

/**
 * The "why", in three to five sentences.
 *
 * Ordered by what a reader needs first: the blockers that make the setup
 * untradeable, then the factors that agree, then the ones that do not, then
 * the risk to watch.
 */
/**
 * Les signaux nommés du moteur, dits en français courant.
 *
 * « MACD positif · Prix > EMA20 · ADX fort (32) tendance haussière » est la
 * liste que le moteur se fait à lui-même. Une lectrice qui débute y a vu du
 * bruit et a fermé la page. Chaque signal devient une phrase qui dit ce
 * qu'il mesure ; le nom de l'indicateur reste entre parenthèses, pour ceux
 * qui le connaissent et pour le glossaire. Un signal inconnu passe tel quel.
 */
const SIGNAUX: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^MACD positif$/, () => "L’élan est orienté à la hausse (MACD positif)."],
  [/^MACD négatif$/, () => "L’élan est orienté à la baisse (MACD négatif)."],
  [/^Croisement haussier MACD$/, () => "L’élan vient de tourner à la hausse (croisement haussier du MACD)."],
  [/^Croisement baissier MACD$/, () => "L’élan vient de tourner à la baisse (croisement baissier du MACD)."],
  [/^Prix > EMA(\d+)(?: \(zone dorée\))?$/, (m) => `Le cours est au-dessus de sa moyenne des ${m[1]} dernières bougies (EMA${m[1]}).`],
  [/^Prix < EMA(\d+)$/, (m) => `Le cours est sous sa moyenne des ${m[1]} dernières bougies (EMA${m[1]}).`],
  [/^ADX fort \(([^)]+)\) tendance haussière$/, (m) => `La tendance est nette et orientée à la hausse (ADX ${m[1]}).`],
  [/^ADX fort \(([^)]+)\) tendance baissière$/, (m) => `La tendance est nette et orientée à la baisse (ADX ${m[1]}).`],
  [/^RSI survendu/, () => "Le cours a beaucoup baissé en peu de temps, zone de survente (RSI sous 30)."],
  [/^RSI suracheté/, () => "Le cours a beaucoup monté en peu de temps, zone de surachat (RSI au-dessus de 70)."],
  [/^Divergence haussière RSI\/Prix$/, () => "Le cours fait un nouveau plus bas que l’élan ne confirme pas (divergence haussière du RSI)."],
  [/^Divergence baissière RSI\/Prix$/, () => "Le cours fait un nouveau plus haut que l’élan ne confirme pas (divergence baissière du RSI)."],
  [/^Stochastique survendu$/, () => "Le cours est au plus bas de sa fourchette récente (stochastique en survente)."],
  [/^Stochastique suracheté$/, () => "Le cours est au plus haut de sa fourchette récente (stochastique en surachat)."],
  [/^Croisement haussier Stochastique$/, () => "Le cours repart du bas de sa fourchette récente (croisement haussier du stochastique)."],
  [/^Croisement baissier Stochastique$/, () => "Le cours redescend du haut de sa fourchette récente (croisement baissier du stochastique)."],
  [/^Williams %R survendu$/, () => "Le cours est au plus bas de sa fourchette récente (Williams %R en survente)."],
  [/^Williams %R suracheté$/, () => "Le cours est au plus haut de sa fourchette récente (Williams %R en surachat)."],
  [/^OBV en tendance haussière$/, () => "Les volumes accompagnent la hausse (OBV en hausse)."],
  [/^OBV en tendance baissière$/, () => "Les volumes accompagnent la baisse (OBV en baisse)."],
  [/^CMF positif \(([^)]+)\)/, (m) => `L’argent entre sur l’actif (CMF ${m[1]}).`],
  [/^CMF négatif \(([^)]+)\)/, (m) => `L’argent sort de l’actif (CMF ${m[1]}).`],
  [/^Prix sous la bande Bollinger basse$/, () => "Le cours est sorti par le bas de sa zone habituelle (sous la bande de Bollinger basse)."],
  [/^Prix au-dessus de la bande Bollinger haute$/, () => "Le cours est sorti par le haut de sa zone habituelle (au-dessus de la bande de Bollinger haute)."],
  [/^Volume élevé à la hausse \(([^)]+)\)$/, (m) => `Beaucoup d’échanges dans la hausse (volume à ${m[1]}).`],
  [/^Volume élevé à la baisse \(([^)]+)\)$/, (m) => `Beaucoup d’échanges dans la baisse (volume à ${m[1]}).`],
  [/^Volume très faible$/, () => "Très peu d’échanges\u00a0: le mouvement n’est pas porté (volume très faible)."],
  [/^Momentum (\S+) fort \(([^)]+)\)$/, (m) => `Le cours a nettement monté sur ${m[1]} (${m[2]}).`],
  [/^Momentum (\S+) faible \(([^)]+)\)$/, (m) => `Le cours a nettement baissé sur ${m[1]} (${m[2]}).`],
  [/^Confirmé par la tendance (\S+) haussière$/, (m) => `La tendance de l’unité supérieure (${m[1]}) va aussi vers le haut.`],
  [/^Confirmé par la tendance (\S+) baissière$/, (m) => `La tendance de l’unité supérieure (${m[1]}) va aussi vers le bas.`],
];

export function signalLisible(brut: string): string {
  for (const [re, phrase] of SIGNAUX) {
    const m = brut.match(re);
    if (m) return phrase(m);
  }
  return brut;
}

export function buildReasons(a: Analysis): Reason[] {
  const out: Reason[] = [];

  // 1. Anything that makes the verdict unusable comes before the verdict.
  a.tradeability?.blockers?.forEach((b) => out.push({ text: b, tone: "warn" }));

  // 1 bis. LES AVERTISSEMENTS, QUE PERSONNE N'AFFICHAIT.
  //
  // Le moteur les compose avec soin — « Volatilité élevée pour cet actif,
  // réduisez la taille de position », « Facteurs en désaccord (34 %) »,
  // « Confiance des données à 62 % » — et aucun écran du site ne les lisait.
  // Ils partaient dans la réponse HTTP et s'arrêtaient là.
  //
  // C'est ce qui rendait l'edge historique inerte : le seuil d'alerte
  // n'avait aucune sortie, donc tout ce qui n'allait pas jusqu'au blocage ne
  // se voyait nulle part. Un avertissement qui n'atteint pas le lecteur ne
  // se distingue pas d'un avertissement qu'on n'a pas écrit.
  a.tradeability?.warnings?.forEach((w) => out.push({ text: w, tone: "warn" }));

  if (a.data_quality?.stale) {
    out.push({
      text: "La dernière bougie est ancienne, le marché est probablement fermé, et les niveaux datent de la dernière séance.",
      tone: "warn",
    });
  }

  // 1 ter. LES FIGURES QUE LE MOTEUR A VUES SANS LEUR DONNER DE POIDS.
  //
  // Celles qui pèsent dans le score arrivent plus bas, parmi les signaux
  // nommés. Les autres — toutes, aujourd'hui — doivent quand même être
  // citées : un utilisateur qui voit un double sommet sur le graphique et
  // aucune mention dans le « pourquoi » conclura que le moteur ne l'a pas vu.
  // Il l'a vu ; il dit pourquoi il n'en tient pas compte.
  (a.figures ?? []).filter((f) => f.poids === 0).slice(0, 2).forEach((f) => {
    // « figure » porte l'accord : « Double sommet repéré » et « Épaule-tête-
    // épaule repérée » ne s'écrivent pas pareil, « figure repérée » si.
    const cause =
      f.raison === "invalidee"
        ? "elle est déjà invalidée, le prix a franchi le niveau qui l’annule"
        : f.raison === "non_mesuree"
          ? "les figures n’ont été mesurées qu’en bougies journalières"
          : f.raison === "trop_peu"
            ? "trop peu de cas mesurés pour conclure"
            : `mesurée sur ${f.n_mesure ?? "plusieurs centaines de"} cas, cette figure ne fait pas mieux que le hasard`;
    out.push({
      text: `${f.nom} (figure repérée ${f.age}), sans poids dans le score\u00a0: ${cause}.`,
      tone: "neutral",
    });
  });

  // 2. Les signaux que le moteur a NOMMÉS, quand il y en a.
  //
  // Ils étaient calculés et jetés : « Prix > EMA200 (zone dorée) »,
  // « Confirmé par la tendance 1wk haussière », « Volume élevé (2.0x la
  // moyenne) » — déjà en français, déjà précis, déjà chiffrés. Pendant ce
  // temps cette fonction redérivait des formulations plus faibles à partir
  // des directions de facteurs. Le moteur sait mieux que nous pourquoi il a
  // conclu ; on affiche ce qu'il dit, et la dérivation reste en repli pour
  // les actifs où il ne renvoie rien.
  const named = a.conviction;
  if (named && (named.bullish_signals?.length || named.bearish_signals?.length)) {
    named.bullish_signals?.slice(0, 4).forEach((t) => out.push({ text: signalLisible(t), tone: "up" }));
    named.bearish_signals?.slice(0, 3).forEach((t) => out.push({ text: signalLisible(t), tone: "down" }));
    if (named.bullish_signals?.length && named.bearish_signals?.length) {
      out.push({
        text: "Des signaux vont dans les deux sens, c’est ce qui limite la confiance du verdict.",
        tone: "warn",
      });
    }
    return out.slice(0, 8);
  }

  // 2 bis. Sans signaux nommés : les facteurs, séparés en ce qui s'accorde et
  // ce qui diverge.
  const dirs = a.factor_directions ?? {};
  const entries = Object.entries(dirs).filter(([, v]) => Number.isFinite(v));
  const agreeing = entries.filter(([, v]) => Math.abs(v) >= 0.25);
  const bullish = agreeing.filter(([, v]) => v > 0).map(([k]) => FACTOR_LABELS[k] ?? k);
  const bearish = agreeing.filter(([, v]) => v < 0).map(([k]) => FACTOR_LABELS[k] ?? k);

  if (bullish.length) {
    out.push({ text: `${capitalise(list(bullish))} ${agrees(bullish)} à la hausse.`, tone: "up" });
  }
  if (bearish.length) {
    out.push({ text: `${capitalise(list(bearish))} ${agrees(bearish)} à la baisse.`, tone: "down" });
  }
  // The contradiction gets its own line, named.
  if (bullish.length && bearish.length) {
    out.push({
      text: "Les facteurs se contredisent, c’est ce qui limite la confiance du verdict.",
      tone: "warn",
    });
  }

  // 3. Volume, said only when it is actually notable.
  const vr = a.indicators?.volume_ratio;
  if (typeof vr === "number" && vr >= 1.3) {
    out.push({ text: `Volume ${fr(vr, 1)}× la moyenne, le mouvement est confirmé par les échanges.`, tone: "up" });
  } else if (typeof vr === "number" && vr <= 0.6) {
    out.push({ text: `Volume à ${fr(vr, 1)}× la moyenne, peu d’échanges derrière ce mouvement.`, tone: "warn" });
  }

  // 4. Volatility, relative to this asset's own history rather than absolute.
  const vol = a.volatility_context;
  if (vol?.regime === "EXTREME" || vol?.regime === "HIGH") {
    out.push({
      text: vol.percentile != null
        ? `Volatilité au ${Math.round(vol.percentile)}ᵉ percentile de son historique, les écarts seront larges.`
        : "Volatilité élevée pour cet actif, les écarts seront larges.",
      tone: "warn",
    });
  }

  // 5. The nearest level, which is what actually stops a move.
  const px = a.price?.current;
  const res = a.levels?.resistance;
  const sup = a.levels?.support;
  if (px && res && sup) {
    const toRes = ((res - px) / px) * 100;
    const toSup = ((px - sup) / px) * 100;
    if (toRes >= 0 && toRes < 3) {
      out.push({ text: `Une résistance est à ${fr(toRes, 1)}\u00a0% au-dessus, c’est le point de vigilance.`, tone: "warn" });
    } else if (toSup >= 0 && toSup < 3) {
      out.push({ text: `Un support est à ${fr(toSup, 1)}\u00a0% en dessous, c’est le niveau à surveiller.`, tone: "neutral" });
    }
  }

  // 6. The market this asset lives in.
  const ctx = a.market_context;
  if (ctx && ctx.regime !== "UNKNOWN") {
    const reg = ctx.regime === "BULL" ? "haussier" : ctx.regime === "BEAR" ? "baissier" : "neutre";
    const rs = ctx.relative_strength;
    if (rs != null && Math.abs(rs) >= 5) {
      out.push({
        text: `${rs > 0 ? "Surperforme" : "Sous-performe"} ${ctx.benchmark} de ${fr(Math.abs(rs), 1)} points sur 20 périodes, dans un marché ${reg}.`,
        tone: rs > 0 ? "up" : "down",
      });
    } else if (ctx.regime !== "NEUTRAL") {
      out.push({ text: `Le marché de référence (${ctx.benchmark}) est ${reg}.`, tone: ctx.regime === "BULL" ? "up" : "down" });
    }
  }

  return out.slice(0, 6);
}

/**
 * What the engine's own backtest says about this score on this asset.
 *
 * Returned as a sentence rather than a number, and it refuses to claim
 * anything below the sample threshold — a 12-trade hit rate read as fact is
 * worse than no figure at all.
 */
/**
 * Ce que l'historique de CET actif dit du plan proposé.
 *
 * La phrase citée ici est celle du SENS proposé, pas la moyenne des deux.
 * Le replay prend l'achat au-dessus de 60 et la vente sous 40 : mesuré sur
 * BTC-USD, l'espérance globale ressortait à -0,004 R — c'est-à-dire « rien à
 * signaler » — alors que l'achat perdait 0,185 R et la vente en gagnait
 * 0,145. Les deux lectures existaient, aucune n'était rendue.
 *
 * Et la conclusion a changé de nature. Elle se terminait par « le verdict
 * reste ce qu'il est, mais l'historique ne le soutient pas » : le moteur
 * constatait que le plan avait perdu de l'argent sur cet actif, puis
 * annonçait qu'il n'en tirait aucune conséquence. Il en tire désormais une —
 * une alerte, ou un blocage quand l'effet dépasse nettement son imprécision —
 * et cette phrase dit laquelle plutôt que de s'en excuser.
 */
export function edgeSentence(a: Analysis): { text: string; tone: "up" | "down" | "warn" } | null {
  const global = a.historical_edge;
  if (!global || !global.n_trades) return null;

  // La mesure du sens proposé quand elle existe ; sinon la globale, que le
  // backend a déjà repliée dedans en marquant `base: "globale"`.
  const e = a.edge_direction ?? {
    base: "globale" as const,
    sens: null,
    n_trades: global.n_trades,
    expectancy_net_r: global.expectancy_net_r,
    se_r: null,
    win_rate: global.win_rate,
    fiable: global.enough_samples,
  };

  const portee =
    e.base === "directionnelle"
      ? e.sens === "short" ? "à la vente" : "à l’achat"
      : "les deux sens confondus";

  if (!e.fiable) {
    return {
      text: `Seulement ${e.n_trades} trades comparables dans l’historique (${portee}), trop peu pour en tirer une statistique.`,
      tone: "warn",
    };
  }

  const exp = e.expectancy_net_r;
  if (exp == null) return null;

  // Au-dessus de l'intraday, le passé d'un seul actif ne prédit pas son
  // avenir (mesuré) : on le montre, on dit qu'il ne pèse pas, et on cite le
  // résultat mesuré sur l'ensemble des actifs.
  if (e.pris_en_compte === false) {
    const panel = e.panel
      ? ` Sur l’ensemble des actifs mesurés (${e.panel.base}), ce plan a rapporté ${e.panel.expectancy_net_r >= 0 ? "+" : "−"}${fr(Math.abs(e.panel.expectancy_net_r), 2)} R par trade.`
      : "";
    return {
      text:
        `Sur cet actif, ${e.n_trades} trades comparables ${portee}\u00a0: ${exp >= 0 ? "+" : "−"}${fr(Math.abs(exp), 2)} R en moyenne. ` +
        "C’est trop peu pour conclure, à cette échelle, le passé d’un seul actif ne prédit pas son avenir, et ce chiffre ne pèse pas sur le verdict." +
        panel,
      tone: "warn",
    };
  }

  if (exp < 0) {
    const bloquant = (a.tradeability?.blockers ?? []).some((b) => b.startsWith("Ce plan a déjà perdu"));
    return {
      text:
        `Sur ${e.n_trades} trades comparables ${portee}, ce plan a perdu ` +
        `${fr(Math.abs(exp), 2)} R en moyenne sur cet actif. ` +
        (bloquant
          ? "L’écart est trop net pour venir du hasard\u00a0: le plan est signalé comme à éviter au-dessus."
          : "Pas assez net pour conclure, assez pour réduire la taille de position."),
      tone: "down",
    };
  }
  return {
    text: `Sur ${e.n_trades} trades comparables ${portee}, ce plan a rapporté ${fr(exp, 2)} R en moyenne${e.win_rate != null ? ` (${fr(e.win_rate, 0)}\u00a0% de réussite)` : ""}.`,
    tone: "up",
  };
}

/** The scenario, said plainly and always with its basis. */
export function scenarioSentence(a: Analysis): string | null {
  const s = a.historical_edge?.scenario;
  if (!s || !s.enough) return null;
  const what =
    s.most_likely === "target" ? "l’objectif est atteint"
    : s.most_likely === "stop" ? "le stop est touché"
    : "la position expire sans toucher ni l’un ni l’autre";
  const basis = s.basis === "conditional" && s.regime
    ? `dans un marché ${s.regime === "BULL" ? "haussier" : s.regime === "BEAR" ? "baissier" : "neutre"}`
    : "toutes conditions confondues";
  return `Le plus probable\u00a0: ${what} (${Math.round(s.most_likely_pct)}\u00a0% des cas ${basis}, sur ${s.n_trades} trades).`;
}

/* ── helpers ──────────────────────────────────────────────────────────────── */

function list(items: string[]): string {
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/**
 * Verb and participle, agreed in number.
 *
 * Every factor label here is masculine in French ("le momentum", "les flux"),
 * so only the number varies. Writing "la tendance est orientés" once was
 * enough to show that a sentence assembled from fragments has to agree like
 * any other sentence — a grammar mistake in the one line the product exists
 * to produce undermines everything above it.
 */
function agrees(items: string[]): string {
  return items.length > 1 ? "sont orientés" : "est orienté";
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
