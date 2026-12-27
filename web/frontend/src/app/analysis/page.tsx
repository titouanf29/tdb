"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  analysisAPI, favoritesAPI, marketAPI, missionsAPI,
  type Analysis, type ChartData, type Dossier, type Favorite, type Figure,
} from "@/lib/api";
import { useFormatAssetPrice, useFormatSomme, useSettings } from "@/lib/SettingsContext";
import { getAssetName } from "@/lib/assetInfo";
import { TRADING_STYLES, TRADING_STYLE_IDS, type TradingStyleId } from "@/lib/tradingStyle";
import { niveauRisque } from "@/lib/risque";
import { quoteState } from "@/lib/quoteState";
import { useProfile } from "@/lib/useProfile";
import { useTeinte } from "@/lib/teinte";
import { estAuComptant, hasTradingView } from "@/lib/tradingViewSymbol";
import { Attente, Bande, Button, EmptyState, FormError, Heading, LigneDatee, Panel, SegmentedControl, Text } from "@/components/design-system";
import { useAutoRefresh } from "@/components/app/RefreshTimer";
import { useAssetSuggestions } from "@/components/app/assetSearch";
import { AnnotatedChart } from "@/components/analysis/AnnotatedChart";
import { AskAssistant } from "@/components/analysis/AskAssistant";
import { TableauxBruts, VerdictBrut } from "@/components/analysis/Brute";
import { ClimatMarche } from "@/components/analysis/ClimatMarche";
import { Details, GuideDuGraphique } from "@/components/analysis/Details";
import { Intentions } from "@/components/analysis/Intentions";
import { MaStrategie } from "@/components/analysis/MaStrategie";
import { MacroContext } from "@/components/analysis/MacroContext";
import { NoteScanner } from "@/components/analysis/NoteScanner";
import { PourVous } from "@/components/analysis/PourVous";
import { PressContext } from "@/components/analysis/PressContext";
import { Reglages } from "@/components/analysis/Reglages";
import { StructureMouvement } from "@/components/analysis/StructureMouvement";
import { TradingViewChart } from "@/components/analysis/TradingViewChart";
import { VerdictBases, VerdictSimple, type VerdictProps } from "@/components/analysis/Verdict";
import { TIMEFRAMES_VALIDES, lignesDuGraphique, planDessine, tvInterval, type Version } from "@/components/analysis/outils";

/**
 * L'analyse complète d'un actif, en trois versions qui suivent le profil.
 *
 *   Je débute         ce que fait le prix, une note, trois raisons, un geste. Aucun réglage.
 *   J'ai les bases    le mot juste, les vérifications du moteur, puis le détail replié, une question par ligne.
 *   Je trade déjà     tous les chiffres sur le premier écran, puis des tableaux. Presque pas de phrases.
 *
 * Un bouton en bas ouvre la version au-dessus, pour cette visite seulement : le profil se choisit dans les réglages.
 *
 * Deux règles tiennent dans les trois :
 *   · un même mot porte le même chiffre que sur la fiche de l'actif (components/analysis/outils.ts) ;
 *   · une contradiction se dit, et un historique défavorable aussi.
 */

export default function AnalysisPage() {
  return (
    <Suspense fallback={<Attente label="Chargement" />}>
      <AnalysisScreen />
    </Suspense>
  );
}

const SANS_FIGURES: Figure[] = [];

function AnalysisScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { settings, saveSettings, isLoaded: reglagesLus } = useSettings();
  // Le profil, et la version au-dessus quand on la demande. `null` au tout premier rendu : on attend, sinon l'analyse partirait deux fois.
  const teinte = useTeinte();
  const [attendu, setAttendu] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAttendu(true), 1500); return () => clearTimeout(t); }, []);
  const profilLu = teinte !== null || attendu;
  const niveau = (teinte?.niveau ?? 1) as Version;
  const [plus, setPlus] = useState(0);
  const version = Math.min(2, niveau + plus) as Version;

  /**
   * L'horizon choisi ici ne change pas le réglage du compte : comparer deux lectures ne doit pas régler tout le site. Un
   * lien propose d'en faire le réglage, et c'est le seul moment où le compte change.
   *
   * « Je débute » regarde toujours en bougies d'un jour, comme sa fiche : la note est la même aux deux endroits.
   */
  const demandeUnite = params.get("tf"), urlTf = niveau > 0 && demandeUnite && TIMEFRAMES_VALIDES.includes(demandeUnite) ? demandeUnite : null;
  const [horizonLocal, setHorizonLocal] = useState<TradingStyleId | null>(null);
  const duCompte = (niveau === 0 ? "swing" : settings.tradingStyle in TRADING_STYLES ? settings.tradingStyle : "swing") as TradingStyleId;
  // Le scanner envoie son unité dans l'adresse : si l'horizon du compte ne la connaît pas, on prend celui qui la connaît.
  const horizonId = horizonLocal
    ?? (urlTf && !TRADING_STYLES[duCompte].timeframes.includes(urlTf) ? TRADING_STYLE_IDS.find((id) => TRADING_STYLES[id].timeframes.includes(urlTf)) ?? duCompte : duCompte);
  const style = TRADING_STYLES[horizonId];
  // L'unité appartient toujours à l'horizon : un plan de plusieurs jours ne se calcule pas sur des bougies de cinq minutes.
  const [unite, setUnite] = useState<string | null>(null);
  const timeframe = [unite, horizonLocal ? null : urlTf].find((t): t is string => !!t && style.timeframes.includes(t)) ?? style.defaultTimeframe;
  const [switching, setSwitching] = useState(false);

  /** Changer d'horizon change le calcul : les distances du stop et de l'objectif, le poids des comptes de l'entreprise, les bougies. */
  const changeStyle = useCallback((id: string) => {
    if (!(id in TRADING_STYLES)) return;
    setUnite(null);
    setHorizonLocal(id as TradingStyleId);
  }, []);
  /** Le compte prend l'horizon de la page : le seul geste qui touche au réglage. */
  const adopterHorizon = useCallback(async () => {
    if (!horizonLocal) return;
    setSwitching(true);
    try { await saveSettings({ tradingStyle: horizonLocal }); setHorizonLocal(null); }
    catch { /* le réglage reste, l’horizon de la page aussi */ }
    finally { setSwitching(false); }
  }, [horizonLocal, saveSettings]);

  // Ses réponses (somme engagée, perte acceptée, disponibilités) : le serveur en fait le bloc `personnel` de l'analyse.
  const somme = useFormatSomme();
  const { profile, save: saveProfile } = useProfile();
  const [questionsOuvertes, setQuestionsOuvertes] = useState(false);

  const urlSymbol = (params.get("symbol") || "").toUpperCase();
  const [symbol, setSymbol] = useState(urlSymbol);
  // Le champ montre le nom, comme la recherche : « Air Liquide », pas « AI.PA ».
  const [query, setQuery] = useState(() => getAssetName(urlSymbol));

  // Notre graphique d'abord ; TradingView pour ses outils ; « Comment le lire » pour qui apprend.
  const [chartMode, setChartMode] = useState<"annotated" | "chart" | "howto">("annotated");
  const tvAvailable = hasTradingView(symbol);

  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [chart, setChart] = useState<ChartData | null>(null);
  const [figures, setFigures] = useState<Figure[]>([]);
  // Le dossier de la fiche : les mêmes horizons, niveaux et rendez-vous que là-bas. Sans lui, l'analyse tient toute seule.
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [dossierLu, setDossierLu] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  // Les favoris avec leur variation du jour : le raccourci « Mes actifs »
  // sous la recherche, pour que l'usage quotidien tienne en deux gestes.
  const [mesActifs, setMesActifs] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const etapeChargement = useEtapesAnalyse(getAssetName(symbol), loading);

  useEffect(() => {
    favoritesAPI.getFavorites()
      .then((d) => {
        const liste = d.favorites || [];
        setFavorites(new Set(liste.map((f) => f.symbol)));
        setMesActifs(liste.filter((f) => !f.error));
      })
      .catch(() => {});
  }, []);

  /**
   * Un compteur de demandes, et rien de plus compliqué.
   *
   * Deux analyses peuvent être en vol en même temps — on change d'horizon
   * pendant qu'une requête tourne, on tape un autre symbole. Sans ordre, la
   * réponse la plus LENTE écrase la plus récente, et l'écran affiche une
   * analyse qu'on n'a pas demandée. Ce n'est pas théorique : le mensuel met
   * plus longtemps à revenir que le 5 minutes, donc passer à un horizon long
   * perdait systématiquement la course.
   */
  const demande = useRef(0);
  // Les actifs déjà comptés pour les missions pendant cette visite : changer
  // d'horizon relance l'analyse, ce n'est pas une analyse de plus.
  const comptes = useRef(new Set<string>());

  // Le risque par trade part au moteur avec la demande. Il ne change le
  // verdict qu'en passant d'un profil prudent/modéré à un profil agressif (le
  // seuil d'achat en journalier) : l'analyse n'est relancée que dans ce cas,
  // pas à chaque cran du bouton.
  const risqueRef = useRef(settings.riskLevel);
  risqueRef.current = settings.riskLevel;
  const profilAgressif = settings.riskLevel === "aggressive" || settings.riskLevel === "very_aggressive";

  const run = useCallback(async (sym: string, tf: string) => {
    if (!sym) return;
    const n = ++demande.current;
    setLoading(true);
    setError("");
    // Le graphique et les figures partent EN MÊME TEMPS que l'analyse : ils
    // n'en dépendent pas, et ils attendaient qu'elle soit arrivée pour être
    // demandés, une seconde de plus à chaque actif.
    // Le graphique est secondaire : un échec ici ne doit pas perdre
    // l'analyse. Sa fenêtre suit l'horizon — « 3 mois en journalier » pour
    // tout le monde donnait treize bougies en long terme, et le graphique
    // commenté n'y trouvait aucune structure à lire.
    marketAPI.getChart(sym, style.chartWindow.period, style.chartWindow.interval)
      .then((c) => { if (n === demande.current) setChart(c); })
      .catch(() => { if (n === demande.current) setChart(null); });
    // Les figures sur la MÊME fenêtre que le graphique : leurs indices
    // pointent dans ses bougies. Un échec les efface, il ne casse rien —
    // le graphique commenté se lit très bien sans.
    setFigures([]);
    marketAPI.getFigures(sym, style.chartWindow.period, style.chartWindow.interval)
      .then((r) => { if (n === demande.current) setFigures(r.figures ?? []); })
      .catch(() => { if (n === demande.current) setFigures([]); });
    try {
      // The profile drives the stop, the target and the weight given to
      // fundamentals, so the plan shown here is the plan the backtest
      // validated and the one the trading screen will receive.
      const a = await analysisAPI.analyze(sym, tf, style.atr.sl, style.atr.tp,
                                          style.fundWeight, style.id, risqueRef.current);
      if (n !== demande.current) return; // une demande plus récente a pris la main
      setAnalysis(a);
      // « Première analyse » et « Analyse du jour » attendaient ce signal,
      // que rien n'envoyait : les deux missions ne se validaient jamais.
      if (!comptes.current.has(sym)) {
        comptes.current.add(sym);
        missionsAPI.recordAction("analysis_open").catch(() => {});
      }
    } catch (err) {
      if (n !== demande.current) return;
      setAnalysis(null);
      setError(err instanceof Error ? err.message : "Analyse impossible.");
    } finally {
      if (n === demande.current) setLoading(false);
    }
  }, [style.id, style.atr.sl, style.atr.tp, style.fundWeight,
      style.chartWindow.period, style.chartWindow.interval, profilAgressif]);

  useEffect(() => {
    // Tant que les réglages et le profil ne sont pas lus, l'horizon est un défaut : l'analyse partirait sur le mauvais, puis se referait.
    if (symbol && reglagesLus && profilLu) run(symbol, timeframe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, timeframe, run, reglagesLus, profilLu]);

  // Le dossier arrive en deux temps : ce qui manque (comptes, rendez-vous) se redemande un peu plus tard, trois fois au plus.
  useEffect(() => {
    setDossier(null);
    setDossierLu(false);
    if (!symbol) return;
    let vit = true, attente: ReturnType<typeof setTimeout>;
    const lire = async (reste: number) => {
      const d = await marketAPI.getFiche(symbol);
      if (!vit) return;
      if (d) setDossier(d);
      setDossierLu(true);
      if (d?.attend?.length && reste > 0) attente = setTimeout(() => lire(reste - 1), 4500);
    };
    lire(3);
    return () => { vit = false; clearTimeout(attente); };
  }, [symbol]);

  /**
   * Le cours, suivi en direct — à la cadence de l'horizon.
   *
   * L'écran chargeait son analyse une fois et n'y revenait jamais. Le
   * graphique TradingView, lui, est branché sur son propre flux : il bougeait
   * sous les yeux de l'utilisateur pendant que le prix affiché juste au-dessus
   * restait celui du chargement de la page. En scalping, ce décalage se
   * comptait en minutes.
   *
   * Seule la COTATION est relue à cette cadence, pas l'analyse entière :
   * recalculer les indicateurs toutes les cinq secondes retéléchargerait des
   * bougies qui ne changent qu'au quart d'heure, pour rendre exactement le
   * même verdict. Les niveaux tiennent la séance ; le prix, non.
   */
  const [live, setLive] = useState<{ price: number; change: number } | null>(null);
  useEffect(() => { setLive(null); }, [symbol]);

  const pollQuote = useCallback(async () => {
    if (!symbol) return;
    const d = await marketAPI.getPrices([symbol]);
    const q = d.prices?.[symbol.toUpperCase()];
    if (q && q.price > 0) setLive({ price: q.price, change: q.change });
  }, [symbol]);

  const ticker = useAutoRefresh(
    pollQuote,
    style.refreshSeconds,
    Boolean(symbol) && Boolean(analysis)
  );

  /* La recherche d'actif, partagée avec l'en-tête. */
  const sugg = useAssetSuggestions(query);
  /* L'ADRESSE FAIT FOI. `useState(urlSymbol)` ne lit l'adresse qu'au montage :
     depuis une analyse déjà ouverte, choisir un actif dans la recherche de
     l'en-tête changeait l'URL (/analysis?symbol=TTE.PA) sans changer l'écran,
     qui restait sur l'actif précédent, le clic semblait ne rien faire. Même
     chose avec les boutons précédent / suivant du navigateur. */
  useEffect(() => {
    if (urlSymbol && urlSymbol !== symbol) {
      sugg.poser(getAssetName(urlSymbol));
      setSymbol(urlSymbol);
      setQuery(getAssetName(urlSymbol));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSymbol]);

  const choisirActif = useCallback((s: string) => {
    sugg.poser(getAssetName(s));
    setQuery(getAssetName(s));
    setSymbol(s);
    router.replace(`/analysis?symbol=${encodeURIComponent(s)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // La proposition retenue, pas le texte brut. Et s'il n'y en a aucune, le
    // texte majusculé reste le repli : quelqu'un qui tape un symbole que le
    // catalogue ne connaît pas encore doit pouvoir l'analyser quand même.
    if (sugg.choisi) { choisirActif(sugg.choisi.symbol); return; }
    if (symbol && query.trim() === getAssetName(symbol)) { run(symbol, timeframe); return; }
    const s = query.trim().toUpperCase();
    if (!s) return;
    choisirActif(s);
  };

  const toggleFavorite = async () => {
    if (!symbol) return;
    const has = favorites.has(symbol);
    setFavorites((f) => {
      const n = new Set(f);
      has ? n.delete(symbol) : n.add(symbol);
      return n;
    });
    try {
      has ? await favoritesAPI.removeFavorite(symbol) : await favoritesAPI.addFavorite(symbol);
    } catch {
      setFavorites((f) => {
        const n = new Set(f);
        has ? n.add(symbol) : n.delete(symbol);
        return n;
      });
    }
  };

  // L'état de cotation vient de la DERNIÈRE BOUGIE reçue, pas d'un calendrier
  // que nous tiendrions : la donnée est sa propre preuve.
  const quote = useMemo(
    () =>
      quoteState(
        symbol,
        chart?.data?.length ? chart.data[chart.data.length - 1].timestamp : null,
        style.chartWindow.interval
      ),
    [symbol, chart, style.chartWindow.interval]
  );

  /* Un COURS et une SOMME ne se formatent pas pareil, et cet écran ne montre
     que des cours : stop, objectif, EMA, bandes de Bollinger, supports,
     objectifs de prix. Tous passaient par le formateur des sommes, figé à
     deux décimales, sur un actif sous l'euro, le plan affichait
     « stop 0,35 € / objectif 0,35 € », deux nombres différents rendus
     identiques. Le contexte envoyé à l'assistant portait les mêmes valeurs
     arrondies : il raisonnait sur un stop égal à son objectif. */
  // Dans la devise de cotation de l'actif (dollars pour Apple, euros pour LVMH…).
  const assetPrice = useFormatAssetPrice(analysis?.symbol ?? symbol);

  const sonDossier = dossier && dossier.symbol === analysis?.symbol ? dossier : null;
  const communs: VerdictProps | null = analysis && {
    a: analysis, d: sonDossier, enLecture: !dossierLu, assetPrice, live, ticker, suivi: favorites.has(symbol), onSuivre: toggleFavorite,
    cadence: `Le cours est relu toutes les ${style.refreshSeconds} secondes, selon votre horizon (${style.label.fr}).`,
    onPasserEnSwing: () => changeStyle("swing"),
  };
  const Verdict = version === 0 ? VerdictSimple : version === 1 ? VerdictBases : VerdictBrut;
  // Gardés d'un relevé du prix à l'autre : le graphique ne se redessine que quand l'analyse change. « Je débute » ne voit qu'un plan proposé.
  const plan = useMemo(() => { const p = analysis && planDessine(analysis); return p && (version > 0 || p.propose) ? p : null; }, [analysis, version]);
  const lignes = useMemo(() => (analysis ? lignesDuGraphique(analysis, sonDossier, plan, version) : []), [analysis, sonDossier, plan, version]);
  // Une version de plus ou de moins : la page change au-dessus du bouton, on repart de son début. « Je débute » retrouve ses bougies d'un jour.
  const voir = (n: number) => {
    setPlus(n);
    setChartMode("annotated");
    if (n === 0 && niveau === 0) { setHorizonLocal(null); setUnite(null); }
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <Bande titre={version === 0 ? "Analyse" : "Analyse complète"} sous={version === 2 && symbol ? undefined : <LigneDatee />} nord={symbol ? undefined : "reflechit"}
        serree={symbol ? (version === 2 ? "fine" : true) : false} />
      <div className="relative space-y-6">
        <Reglages
          version={version} recherche={sugg} texte={query} onTexte={setQuery} onEnvoyer={submit} onChoisir={choisirActif}
          occupe={loading || !query.trim()} symbol={symbol} mesActifs={mesActifs}
          horizon={horizonId} style={style} onHorizon={changeStyle} unite={timeframe} onUnite={setUnite}
          risque={niveauRisque(settings.riskLevel)} onRisque={(n) => { saveSettings({ riskLevel: n }).catch(() => { /* le réglage précédent reste */ }); }}
          autreQueLeCompte={niveau > 0 && horizonLocal && horizonLocal !== settings.tradingStyle ? TRADING_STYLES[duCompte].label.fr : null}
          onAdopter={adopterHorizon} adopte={switching}
        />

        {error && <FormError>{error}</FormError>}
        {loading && !analysis && <Attente label={etapeChargement} />}
        {!symbol && !loading && (
          <Panel>
            <EmptyState title="Aucun actif choisi" description="Cherchez une entreprise, une crypto, un indice."
              action={{ label: "Analyser Apple", onClick: () => choisirActif("AAPL") }} />
          </Panel>
        )}

        {analysis && communs && (
          <>
            {/* Un nouvel actif rejoue l'arrivée du verdict : sans clé, les chiffres changeaient sans que rien le signale. */}
            <div data-visite="analyse-verdict"><Verdict key={`${analysis.symbol}-${analysis.timeframe}-${version}`} {...communs} /></div>

            {(chart?.data?.length ?? 0) > 1 && (
              <Panel
                title={version === 2 ? "Graphique" : "Le prix"}
                aside={
                  <SegmentedControl size="sm" value={chartMode} onChange={setChartMode} aria-label="Affichage du graphique"
                    options={version === 2
                      ? [{ value: "annotated", label: "Bougies et plan" }, { value: "chart", label: "TradingView" }]
                      : version === 1 ? [{ value: "annotated", label: "Commenté" }, { value: "chart", label: "Complet" }, { value: "howto", label: "Guide" }]
                      : [{ value: "annotated", label: "La courbe" }, { value: "howto", label: "Guide" }]} />
                }
              >
                {/* Un marché fermé est déjà dit sous le prix ; ici, seulement des bougies qui manquent sans raison. */}
                {chartMode !== "howto" && quote.suspicious && <Text size="small" className="mb-3" tone="down">{quote.sentence}</Text>}
                {chartMode === "howto" ? (
                  <GuideDuGraphique a={analysis} d={communs.d} assetPrice={assetPrice} simple={version === 0} />
                ) : chartMode === "chart" && tvAvailable ? (
                  <>
                    <TradingViewChart symbol={symbol} interval={tvInterval(timeframe)} />
                    {estAuComptant(symbol) && (
                      <Text size="caption" className="mt-3" tone="ink">
                        Ce graphique montre le prix au comptant, pas le contrat à terme ({symbol}) sur lequel sont calculés l’analyse, le stop et l’objectif. Le contrat cote en général un peu au-dessus.
                      </Text>
                    )}
                    <Text size="caption" className="mt-3">Graphique fourni par TradingView, chargé depuis ses serveurs&nbsp;: le symbole consulté leur est transmis.</Text>
                  </>
                ) : (
                  <>
                    <AnnotatedChart symbol={analysis.symbol} bars={chart!.data} unite={style.chartWindow.interval} levels={lignes} figures={version === 0 ? SANS_FIGURES : figures}
                      format={assetPrice} plan={plan} version={version} cours={analysis.price.current} performance={analysis.performance} />
                    {chartMode === "chart" && <Text size="caption" className="mt-3">TradingView ne connaît pas cet actif.</Text>}
                  </>
                )}
              </Panel>
            )}

            {version > 0 && (
              <>
                {/* Ce que le scanner a vu, quand on arrive de là ; puis la stratégie de la personne, appliquée à cet actif. */}
                <NoteScanner symbol={analysis.symbol} format={assetPrice} />
                <MaStrategie symbol={analysis.symbol} brut={version === 2} assetPrice={assetPrice} nimboPropose={!!analysis.nimbo?.propose} nimboSens={analysis.nimbo?.sens ?? null} />
              </>
            )}

            {version === 2 && <TableauxBruts a={analysis} d={communs.d} assetPrice={assetPrice} />}

            <Heading level={3} as="h2" className="pt-2">{version === 2 ? "Compléments" : "Pour aller plus loin"}</Heading>
            <div className={version === 2 ? "cap-rubriques sans-mots" : "cap-rubriques"}>
              {version > 0 && <PourVous bloc={analysis.personnel} devise={somme} onOuvrirQuestions={() => setQuestionsOuvertes(true)} onChangerHorizon={changeStyle} />}
              {version === 1 && <Details a={analysis} d={communs.d} assetPrice={assetPrice} />}
              {/* L'ATR rapporté au prix sert de seuil : 2 % n'est pas le même événement sur un distributeur d'eau et sur une crypto. */}
              <PressContext symbol={analysis.symbol} variationPct={live?.change ?? analysis.price.change} volumeRatio={analysis.indicators?.volume_ratio ?? undefined}
                volatiliteJour={analysis.indicators?.atr && analysis.price.current ? (analysis.indicators.atr / analysis.price.current) * 100 : undefined} />
              {version === 2 && (
                <>
                  <MacroContext symbol={analysis.symbol} />
                  <StructureMouvement contexte={analysis.contexte_technique} assetPrice={assetPrice} />
                  <ClimatMarche climat={analysis.climat_marche} />
                </>
              )}
              <AskAssistant analysis={analysis} assetPrice={assetPrice} simple={version === 0} />
            </div>

            {(version < 2 || plus > 0) && (
              <div className="flex flex-wrap gap-3">
                {version < 2 && <Button variant="secondary" onClick={() => voir(plus + 1)}>{version === 0 ? "Voir l’analyse détaillée" : "Tout voir en chiffres"}</Button>}
                {plus > 0 && <Button variant="quiet" onClick={() => voir(0)}>Revenir à ma version</Button>}
              </div>
            )}
          </>
        )}
      </div>

      {/* L'analyse est relancée après enregistrement : le bloc « avec vos montants » se calcule côté serveur à partir des réponses. */}
      <Intentions open={questionsOuvertes} onClose={() => setQuestionsOuvertes(false)} profil={profile} enregistrer={saveProfile}
        onEnregistre={() => { if (symbol) run(symbol, timeframe); }} />
    </>
  );
}

/**
 * Ce que fait l'analyse pendant qu'on l'attend. Un rideau muet de cinq
 * secondes se lit comme une panne ; dire l'étape en cours fait patienter.
 * Les étapes sont celles du serveur, dans l'ordre (cours, rejeu de
 * l'historique avec le plan de l'utilisateur, actualité et agenda, avis).
 */
function useEtapesAnalyse(nom: string, enCours: boolean): string {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!enCours) return;
    const t = setInterval(() => setI((x) => Math.min(x + 1, 3)), 1600);
    return () => clearInterval(t);
  }, [enCours, nom]);
  return [
    `${nom}\u00a0: je lis ses prix…`,
    "Je rejoue le plan dans son passé…",
    "Je regarde l’actualité et l’agenda économique…",
    "Je prépare mon avis…",
  ][i];
}
