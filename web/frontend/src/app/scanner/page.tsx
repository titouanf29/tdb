"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Moon, Radar, RotateCcw } from "lucide-react";
import {
  analysisAPI, missionsAPI,
  type ScanEvent, type ScanIntent, type ScanQuota, type ScanResultItem, type ScanUniverse,
} from "@/lib/api";
import { fr, frSigned, tonSigne, useSettings } from "@/lib/SettingsContext";
import { formatCours } from "@/lib/devise";
import { TRADING_STYLE_IDS, TRADING_STYLES, useTradingStyle } from "@/lib/tradingStyle";
import { NIVEAUX_RISQUE, RISQUE, niveauRisque } from "@/lib/risque";
import { useUserLevel } from "@/hooks/useUserLevel";
import type { Colonne } from "@/components/design-system";
import {
  Bande, Lien, Button, EmptyState, FormError, Panel, SegmentedControl, Tableau, Num, Text, DUR, EASE,
} from "@/components/design-system";
import { UniversePicker, SELECTION_VIDE, type Selection } from "@/components/scanner/UniversePicker";
import { IntentBox } from "@/components/scanner/IntentBox";
import { Sweep, type SweepState } from "@/components/scanner/Sweep";
import { Opportunity } from "@/components/scanner/Opportunity";
import { DEUX_NOMBRES } from "@/components/analysis/outils";
import { avertissementSeance } from "@/components/scanner/horaires";
import { enregistrerScan } from "@/lib/scanNote";

/**
 * Le scanner à critères : la page complète. Le scanner de tous les jours est dans le nouvel espace (/espace/occasions).
 *
 * L'univers se compose sur deux axes, le balayage est diffusé au fil de l'eau et l'écran montre ce qui se passe vraiment.
 * Débutant : un marché, un bouton, trois actifs par famille. Bases : la phrase libre, les réglages, les raisons. « Je trade
 * déjà » : un tableau, qui se trie. Les familles ne se mélangent pas : une cassure et un rebond ne se jouent pas pareil.
 */

type Famille = "cassure" | "rebond" | "tendance";

const FAMILLES: { key: Famille; titre: string; quoi: string }[] = [
  { key: "cassure", titre: "Près d’une cassure", quoi: "Le prix bute sur un plafond, ou sort d’une période calme." },
  { key: "rebond", titre: "Rebonds", quoi: "Le prix revient sur un support, ou le rythme vient de changer." },
  { key: "tendance", titre: "Tendances établies", quoi: "Un mouvement déjà en place, rien d’imminent." },
];

const CLE_SELECTION = "tdb_scan_selection";

/* Les unités, dites en français. « 1d » est un code : il a sa place dans une
   URL, pas dans une phrase qui explique à quelqu'un ce que l'outil va faire. */
const UNITE_FR: Record<string, string> = {
  "5m": "5 minutes", "15m": "15 minutes", "30m": "30 minutes",
  "1h": "1 heure", "4h": "4 heures",
  "1d": "journalier", "3d": "3 jours", "1w": "hebdomadaire", "1mo": "mensuel",
};
const uniteFr = (tf: string) => UNITE_FR[tf] ?? tf;

export default function ScannerPage() {
  const style = useTradingStyle();
  const { settings, saveSettings } = useSettings();
  const level = useUserLevel();
  const expert = level.level === "expert", debute = level.level === "beginner";

  const [universe, setUniverse] = useState<ScanUniverse | null>(null);
  const [sel, setSel] = useState<Selection>(SELECTION_VIDE);
  /* L'horizon peut venir de la phrase d'intention ; sinon c'est celui du
     profil. Une phrase ne doit pas modifier le réglage du compte, elle
     vaut pour ce scan-là. */
  const [horizonScan, setHorizonScan] = useState<string | null>(null);
  const [direction, setDirection] = useState<"long" | "short" | "both">("both");
  const [minScore, setMinScore] = useState(60);

  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");
  const [phase, setPhase] = useState("");
  const [sweep, setSweep] = useState<SweepState>({ symbols: [], done: new Map() });
  const [results, setResults] = useState<ScanResultItem[]>([]);
  const [quota, setQuota] = useState<ScanQuota | null>(null);
  const [fini, setFini] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  /* LE PROFIL, CHANGEABLE ICI. Nord vérifie chaque opportunité avec
     l'horizon et le risque enregistrés : les changer change ce qu'il
     propose. On enregistre d'abord (le serveur relit le profil au moment du
     scan), puis on efface les résultats, qui ne valent plus pour ce profil.
     Le scan n'est pas relancé tout seul : il compte dans le quota du jour. */
  const [profilEnCours, setProfilEnCours] = useState(false);
  const [profilChange, setProfilChange] = useState(false);
  const changerProfil = async (patch: { tradingStyle?: string; riskLevel?: string }) => {
    setProfilEnCours(true);
    setErreur("");
    try {
      await saveSettings(patch);
      setHorizonScan(null);
      setResults([]);
      setFini(false);
      setProfilChange(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le profil n’a pas pu être enregistré.");
    } finally {
      setProfilEnCours(false);
    }
  };

  const abort = useRef<AbortController | null>(null);
  const t0 = useRef(0);

  /* L'univers et le quota, une fois. Le choix précédent est restauré : c'est
     un outil qu'on utilise tous les jours avec la même sélection, et la
     reposer à chaque visite serait une corvée quotidienne. */
  useEffect(() => {
    analysisAPI.getScanUniverse().then(setUniverse).catch(() => setUniverse(null));
    analysisAPI.getScanLimit().then(setQuota).catch(() => {});
    try {
      const brut = localStorage.getItem(CLE_SELECTION);
      if (brut) {
        const v = JSON.parse(brut);
        if (Array.isArray(v?.places) && Array.isArray(v?.classes))
          setSel({ zones: Array.isArray(v.zones) ? v.zones : [], places: v.places, classes: v.classes });
      }
    } catch { /* mode privé ou valeur abîmée : on garde le défaut */ }
  }, []);

  /* ON ENREGISTRE UN CHOIX, PAS UN ÉTAT.
   *
   * La sélection était sauvegardée par un effet dépendant de `sel`. Cet effet
   * s'exécutait au montage avec la valeur PAR DÉFAUT — capturée dans sa
   * clôture — et écrasait ce que l'effet de lecture venait tout juste de
   * lire. Poser un verrou levé par la lecture n'y changeait rien : les deux
   * effets tournent dans la même passe, le verrou était déjà levé.
   *
   * Mesuré deux fois : « Paris, 58 actifs » avant un rechargement, « 819
   * actifs » après. La persistance est maintenant déclenchée par l'action de
   * l'utilisateur, donc elle ne peut pas se produire quand il n'a rien fait. */
  /* Une intention pose des réglages, elle ne lance rien. L'utilisateur voit
     ce qui a changé et peut le reprendre avant de balayer, c'est la seule
     façon qu'un texte libre reste vérifiable. */
  const appliquerIntention = useCallback((it: ScanIntent) => {
    if (it.zones.length) {
      const s: Selection = { zones: it.zones, places: [], classes: [] };
      setSel(s);
      try { localStorage.setItem(CLE_SELECTION, JSON.stringify(s)); } catch { /* ignore */ }
    }
    if (it.timeframe) setHorizonScan(it.timeframe);
    if (it.min_score != null) setMinScore(it.min_score);
    setDirection(it.direction);
  }, []);

  const choisir = useCallback((s: Selection) => {
    setSel(s);
    try { localStorage.setItem(CLE_SELECTION, JSON.stringify(s)); }
    catch { /* mode privé : la sélection vaut pour cette visite */ }
  }, []);

  /* Combien d'actifs la sélection représente, calculé sur les effectifs que
     le serveur a donnés. Sans ce compte on coche à l'aveugle. */
  const compte = useMemo(() => {
    if (!universe) return null;
    // Les zones s'ADDITIONNENT — leurs effectifs se somment. Les places et
    // classes se CROISENT, il faut donc parcourir la grille des deux.
    if (sel.zones.length) {
      const z = universe.zones ?? [];
      return sel.zones.reduce((n, k) => n + (z.find((x) => x.key === k)?.count ?? 0), 0);
    }
    if (sel.places.length === 0 && sel.classes.length === 0) return universe.total;
    let n = 0;
    for (const pl of universe.places) {
      if (sel.places.length && !sel.places.includes(pl.key)) continue;
      for (const [cls, k] of Object.entries(pl.classes)) {
        if (sel.classes.length && !sel.classes.includes(cls)) continue;
        n += k;
      }
    }
    return n;
  }, [universe, sel]);

  /* L'avertissement de séance. Il se recalcule à la minute : une page laissée
     ouverte à 17 h 25 annoncerait sinon « Europe ouverte » jusqu'au
     lendemain, ce qui est pire que de ne rien dire. */
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMinute((m) => m + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  const seance = useMemo(() => {
    if (!universe) return null;
    const zones = universe.zones ?? [];
    // Aucune zone cochée = tout l'univers. Dire « l'Europe est fermée » d'un
    // balayage mondial serait faux : une partie de cet univers cote toujours,
    // ne serait-ce que la crypto.
    const choisies = sel.zones.length
      ? zones.filter((z) => sel.zones.includes(z.key))
      : [];
    return avertissementSeance(choisies);
    // `minute` est une dépendance volontaire : c'est l'horloge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [universe, sel.zones, minute]);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setElapsed((Date.now() - t0.current) / 1000), 250);
    return () => clearInterval(id);
  }, [busy]);

  const lancer = useCallback(async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;

    setBusy(true);
    setFini(false);
    setErreur("");
    setResults([]);
    setSweep({ symbols: [], done: new Map() });
    setPhase("Préparation du balayage");
    t0.current = Date.now();
    setElapsed(0);

    try {
      await analysisAPI.scanStream(
        {
          zones: sel.zones,
          places: sel.places,
          classes: sel.classes,
          minScore,
          direction,
          // 24 et non 40 : chaque opportunité retenue est vérifiée par
          // Nord avec le moteur complet, et l'écran n'en montre au plus
          // qu'une douzaine par famille. Quarante vérifications pour en
          // afficher vingt, c'était le gros de l'attente.
          limit: 24,
          timeframe: horizonScan ?? style.defaultTimeframe,
        },
        (e: ScanEvent) => {
          if (e.type === "start") {
            setSweep({ symbols: e.symbols, done: new Map() });
          } else if (e.type === "phase") {
            setPhase(e.phase === "nimbo" && e.total
              ? `Nord vérifie chaque opportunité, ${e.deja ?? 0} sur ${e.total}` : e.label);
          } else if (e.type === "nimbo") {
            // L'avis arrive carte par carte, dès le balayage : celles que
            // Nord propose montent dans « Nord vous propose » aussitôt.
            setResults((rs) => {
              const i = rs.findIndex((r) => r.symbol === e.item.symbol);
              if (i < 0) return [...rs, e.item];
              const n = rs.slice(); n[i] = e.item; return n;
            });
          } else if (e.type === "result") {
            // Une Map neuve à chaque événement : muter celle de l'état ne
            // déclencherait aucun rendu, et le balayage resterait figé.
            setSweep((s) => {
              const d = new Map(s.done);
              d.set(e.item.symbol, true);
              return { ...s, done: d };
            });
            setResults((r) => [...r, e.item]);
          } else if (e.type === "seen") {
            setSweep((s) => {
              const d = new Map(s.done);
              d.set(e.symbol, false);
              return { ...s, done: d };
            });
          } else if (e.type === "done") {
            // La liste finale du serveur fait foi : elle est triée et
            // tronquée à la limite demandée, ce que l'accumulation au fil de
            // l'eau ne peut pas être.
            setResults(e.results);
            // La sélection est gardée pour l'écran d'analyse : sans elle, on
            // y arrive sans savoir d'où l'on vient, et le plan d'entrée que
            // le scanner vient de calculer est perdu entre deux écrans.
            enregistrerScan(e.results, horizonScan ?? style.defaultTimeframe);
            if (e.quota) setQuota(e.quota);
            // Pour « Premier scan » et « Scan du jour », jamais signalés jusqu'ici.
            missionsAPI.recordAction("scanner_run").catch(() => {});
            setPhase("Balayage terminé");
            setFini(true);
          }
        },
        ctrl.signal
      );
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setErreur(err instanceof Error ? err.message : "Le scan a échoué.");
      }
    } finally {
      setBusy(false);
    }
  }, [sel, minScore, direction, horizonScan, style.defaultTimeframe]);

  useEffect(() => () => abort.current?.abort(), []);

  /* Ce que Nord propose passe en tête, dans sa propre section : c'est ce
     qu'on vient chercher. Les familles ne gardent que le reste. */
  const proposes = useMemo(
    () => results.filter((r) => r.nimbo?.propose).sort((a, b) => b.score - a.score),
    [results],
  );
  const parFamille = useMemo(() => {
    const m: Record<Famille, ScanResultItem[]> = { cassure: [], rebond: [], tendance: [] };
    for (const r of results) if (!r.nimbo?.propose) m[(r.family ?? "tendance") as Famille]?.push(r);
    for (const k of Object.keys(m) as Famille[]) m[k].sort((a, b) => b.score - a.score);
    return m;
  }, [results]);

  /* Le niveau déclaré décide de la profondeur, comme partout ailleurs. Un
     débutant qui reçoit quarante opportunités n'en lit aucune. */
  const parFamilleMax = debute ? 3 : 6;
  const [tout, setTout] = useState<Famille[]>([]);
  const traites = sweep.done.size;

  return (
    <>

      <Bande
        titre="Scanner à critères"
        sous={debute ? "Choisissez un marché. Je le passe en revue et je vous montre où quelque chose se passe." : "Un marché entier passé en revue\u00a0: où quelque chose se prépare, à quel prix ça se confirme, à quel prix ça s’annule."}
        nord={debute ? "reflechit" : undefined}
      >
        {quota && !quota.is_premium && quota.daily_limit > 0 && (
          <p className="mt-3 font-semibold">{quota.remaining > 1 ? `${quota.remaining} recherches restantes` : quota.remaining === 1 ? "Une recherche restante" : "Plus de recherche"} aujourd’hui</p>
        )}
      </Bande>
      <div className="space-y-6">

        <Panel
          title={debute ? "Quel marché\u00a0?" : "Ce que vous cherchez"}
          hint={debute ? undefined : `Horizon ${style.label.fr.toLowerCase()}, bougies en ${uniteFr(horizonScan ?? style.defaultTimeframe)}${horizonScan ? ", d’après votre phrase" : ""}.`}
        >
          {!debute && <IntentBox onApply={appliquerIntention} />}

          <div className={debute ? "" : "mt-6 border-t pt-5"} style={{ borderColor: "var(--cap-line)" }}>
          <UniversePicker
            universe={universe}
            value={sel}
            onChange={choisir}
            count={compte}
            simple={debute}
          />

          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t pt-5"
               style={{ borderColor: "var(--cap-line)" }}>
            <div className={debute ? "hidden" : "flex flex-wrap gap-6"}>
            {/* L'horizon et le risque du compte : le moteur vérifie chaque actif avec eux. Les changer ici les enregistre. */}
            <div>
              <Text size="caption" className="mb-2">Horizon</Text>
              <SegmentedControl
                size="sm"
                options={TRADING_STYLE_IDS.map((id) => ({ value: id, label: TRADING_STYLES[id].label.fr }))}
                value={style.id}
                onChange={(v) => { if (v !== style.id && !profilEnCours) changerProfil({ tradingStyle: v }); }}
                aria-label="Horizon de trading"
              />
            </div>
            <div>
              <Text size="caption" className="mb-2">Risque par trade</Text>
              <SegmentedControl
                size="sm"
                options={NIVEAUX_RISQUE.map((n) => ({ value: n, label: `${RISQUE[n].label} ${fr(RISQUE[n].pct, 1)}\u00a0%` }))}
                value={niveauRisque(settings.riskLevel)}
                onChange={(v) => { if (v !== settings.riskLevel && !profilEnCours) changerProfil({ riskLevel: v }); }}
                aria-label="Risque par trade"
              />
            </div>
            <div>
              {/* Le sens n'est pas un filtre d'affichage : la note du moteur
                  est orienté à la hausse, donc chercher à la vente se fait de
                  l'autre côté de l'échelle, avec la même exigence. */}
              <Text size="caption" className="mb-2">Sens</Text>
              <SegmentedControl
                size="sm"
                options={[
                  { value: "both", label: "Les deux" },
                  { value: "long", label: "Achat" },
                  { value: "short", label: "Vente" },
                ]}
                value={direction}
                onChange={(v) => setDirection(v as "long" | "short" | "both")}
                aria-label="Sens recherché"
              />
            </div>
            <div>
              <Text size="caption" className="mb-2">Exigence</Text>
              <SegmentedControl
                size="sm"
                options={[
                  { value: "50", label: "Large" },
                  { value: "60", label: "Normale" },
                  { value: "70", label: "Stricte" },
                ]}
                value={String(minScore)}
                onChange={(v) => setMinScore(Number(v))}
                aria-label="Exigence du scan"
              />
            </div>
            </div>

            <div className="flex items-center gap-2.5">
              {busy && (
                <Button variant="quiet" size="md" onClick={() => abort.current?.abort()}>
                  Arrêter
                </Button>
              )}
              <Button
                size="md"
                onClick={lancer}
                disabled={busy || compte === 0 || (quota?.remaining === 0)}
              >
                {busy ? (
                  <>
                    <Radar className="h-4 w-4 animate-spin" />
                    En cours…
                  </>
                ) : fini ? (
                  <>
                    <RotateCcw className="h-4 w-4" />
                    Relancer
                  </>
                ) : (
                  <>
                    <Radar className="h-4 w-4" />
                    {debute ? "Chercher" : "Lancer la recherche"}
                  </>
                )}
              </Button>
            </div>
          </div>

          {!debute && (style.id === "scalp" || style.id === "day") && (
            <Text size="small" className="mt-4">
              En {style.label.fr.toLowerCase()}, la page décrit ce qu’elle voit sans proposer de plan&nbsp;: nos essais n’y ont
              rien gagné après frais. Les plans se calculent en swing ou en long terme.
            </Text>
          )}
          {profilChange && !busy && results.length === 0 && (
            <Text size="small" tone="ink" className="mt-3">Réglage enregistré. Relancez la recherche pour en tenir compte.</Text>
          )}

          {/* LA SÉANCE, DITE AVANT DE LANCER. Le scanner acceptait de balayer
              l'Europe un dimanche sans un mot : les résultats étaient corrects
              et inutilisables, calculés sur la clôture de vendredi. Ce n'est
              pas une erreur à empêcher, on prépare sa semaine le dimanche,
              c'est une condition à annoncer. */}
          {seance && (
            <div
              className="cap-encart mt-4 flex items-start gap-3"
            >
              <Moon
                className="mt-[0.2rem] h-4 w-4 shrink-0"
                aria-hidden
                style={{ color: "var(--cap-ink-3)" }}
              />
              <Text size="small">{seance.phrase}</Text>
            </div>
          )}

          {quota?.remaining === 0 && (
            <div className="mt-4">
              <Text size="small">
                Vous avez utilisé vos recherches du jour. Le compteur repart demain.
              </Text>
            </div>
          )}
          {erreur && <div className="mt-4"><FormError>{erreur}</FormError></div>}
        </Panel>

        {/* Le balayage en cours. Il disparaît une fois terminé : garder une
            grille figée sous les résultats n'apprendrait plus rien. */}
        <AnimatePresence>
          {(busy || (fini && traites > 0 && results.length === 0)) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: DUR.base, ease: EASE }}
            >
              <Panel>
                <Sweep
                  state={sweep}
                  phase={phase}
                  kept={results.length}
                  elapsed={elapsed}
                  enCours={busy}
                />
              </Panel>
            </motion.div>
          )}
        </AnimatePresence>

        {expert && results.length > 0 && (
          <Panel className="cap-apparait" title={`${results.length} actif${results.length > 1 ? "s" : ""}`}>
            <TableauScan lignes={results} tf={horizonScan ?? style.defaultTimeframe} />
            <Text size="caption" className="mt-3">{DEUX_NOMBRES}</Text>
          </Panel>
        )}

        {!expert && proposes.length > 0 && (
          <Panel
            className="cap-apparait"
            title={debute ? "Là où il se passe quelque chose" : "Toutes les vérifications passent"}
            hint={debute ? "Un constat, pas un conseil. Vous vous entraînez sur de l’argent fictif." : `Le moteur de l’analyse, à votre horizon (${style.label.fr.toLowerCase()})\u00a0: le même plan vous attend au clic. Un constat, pas un conseil.`}
          >
            <ul className="cap-lignes">
              {proposes.map((item, i) => (
                <Opportunity key={item.symbol} item={item} index={i} simple={debute} timeframe={horizonScan ?? style.defaultTimeframe} />
              ))}
            </ul>
          </Panel>
        )}
        {!expert && !debute && fini && results.length > 0 && proposes.length === 0 && (
          <Text>Aucun de ces actifs ne passe toutes les vérifications pour l’instant. Chaque ligne dit pourquoi, et quand revenir voir.</Text>
        )}

        {/* Les opportunités, rangées par famille. */}
        {!expert && results.length > 0 &&
          FAMILLES.map(({ key, titre, quoi }) => {
            const lot = parFamille[key];
            if (lot.length === 0) return null;
            const montres = tout.includes(key) ? lot : lot.slice(0, parFamilleMax);
            return (
              <Panel
                key={key}
                // La famille arrive en douceur quand sa première opportunité
                // tombe, au lieu d'apparaître d'un bloc.
                className="cap-apparait"
                title={titre}
                hint={quoi}
                aside={
                  <Text size="caption" as="span">
                    {lot.length} actif{lot.length > 1 ? "s" : ""}
                  </Text>
                }
              >
                <ul className="cap-lignes">
                  {montres.map((item, i) => (
                    <Opportunity key={item.symbol} item={item} index={i} simple={debute} timeframe={horizonScan ?? style.defaultTimeframe} />
                  ))}
                </ul>
                {lot.length > montres.length && (
                  <Button variant="quiet" className="mt-2" onClick={() => setTout((t) => [...t, key])}>Voir les {lot.length} actifs</Button>
                )}
              </Panel>
            );
          })}

        {!expert && !debute && results.length > 0 && <Text size="small">{DEUX_NOMBRES}</Text>}

        {fini && results.length === 0 && (
          <EmptyState
            title="Rien ne ressort sur ce marché"
            description={
              minScore > 50
                ? "Aucun actif n’atteint l’exigence demandée. Baissez-la, ou élargissez les places et les types d’actifs."
                : "Aucun actif ne ressort, même à l’exigence la plus large. C’est une information\u00a0: le marché sélectionné ne propose rien en ce moment."
            }
          />
        )}

        {!busy && !fini && results.length === 0 && (
          <EmptyState
            title={debute ? "Prêt quand vous l’êtes" : "Rien n’a encore été cherché"}
            description={
              compte
                ? `${fr(compte, 0)} actifs à passer en revue, quelques secondes par dizaine.`
                : "Choisissez au moins une place ou un type d’actif."
            }
          />
        )}
      </div>
    </>
  );
}

const signe = (n: number | null | undefined, d = 1) => (n == null ? "n.d." : frSigned(n, d));
const Var = ({ v }: { v: number | null | undefined }) => <Num tone={tonSigne(v, 1)}>{signe(v)}{v != null && "\u00a0%"}</Num>;

/** Tout, d'un coup, pour qui sait lire : une ligne par actif, chaque colonne se trie. */
function TableauScan({ lignes, tf }: { lignes: ScanResultItem[]; tf: string }) {
  const cours = (v: number | null | undefined, l: ScanResultItem) => (v == null ? "n.d." : formatCours(v, l.symbol));
  const plan = (l: ScanResultItem) => (l.nimbo?.propose ? { stop: l.nimbo.stop, objectif: l.nimbo.objectif, rr: l.nimbo.rr } : null);
  const col: Colonne<ScanResultItem>[] = [
    { cle: "nom", titre: "Actif", valeur: (l) => l.name || l.symbol, rendu: (l) => <Lien className="inline-flex min-h-[44px] max-w-[11rem] items-center hover:underline" href={`/analysis?symbol=${encodeURIComponent(l.symbol)}&tf=${tf}`}><span className="truncate">{l.name || l.symbol}</span></Lien> },
    { cle: "score", titre: "Note", droite: true, valeur: (l) => l.score, rendu: (l) => l.score },
    { cle: "setup", titre: "Configuration", valeur: (l) => l.setup ?? l.family, rendu: (l) => l.setup ?? l.family ?? "n.d." },
    { cle: "prix", titre: "Prix", droite: true, valeur: (l) => l.price, rendu: (l) => cours(l.price, l) },
    { cle: "jour", titre: "Jour", droite: true, valeur: (l) => l.change, rendu: (l) => <Var v={l.change} /> },
    { cle: "sem", titre: "Sem.", droite: true, valeur: (l) => l.change_1w, rendu: (l) => <Var v={l.change_1w} /> },
    { cle: "mois", titre: "Mois", droite: true, valeur: (l) => l.change_1m, rendu: (l) => <Var v={l.change_1m} /> },
    { cle: "rsi", titre: "RSI", droite: true, valeur: (l) => l.rsi, rendu: (l) => fr(l.rsi, 0) },
    { cle: "vol", titre: "Vol. rel.", droite: true, valeur: (l) => l.volume_ratio, rendu: (l) => (l.volume_ratio == null ? "n.d." : `×${fr(l.volume_ratio, 1)}`) },
    { cle: "force", titre: "Force rel.", droite: true, valeur: (l) => l.relative_strength, rendu: (l) => signe(l.relative_strength) },
    { cle: "sens", titre: "Sens", valeur: (l) => l.sens, rendu: (l) => (l.sens === "long" ? "achat" : l.sens === "short" ? "vente" : "aucun") },
    { cle: "stop", titre: "Stop", droite: true, rendu: (l) => (plan(l) ? cours(plan(l)!.stop, l) : "") },
    { cle: "obj", titre: "Objectif", droite: true, rendu: (l) => (plan(l) ? cours(plan(l)!.objectif, l) : "") },
    { cle: "rr", titre: "R", droite: true, valeur: (l) => plan(l)?.rr, rendu: (l) => (plan(l)?.rr != null ? fr(plan(l)!.rr!, 1) : "") },
  ];
  return <Tableau colonnes={col} lignes={lignes} cleLigne={(l) => l.symbol} tri="score" legende="Les actifs retenus, triables par colonne" />;
}
