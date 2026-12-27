"use client";

import type { Colonne } from "@/components/design-system";
import { useTeinte } from "@/lib/teinte";
import { sommeSignee, typo } from "@/lib/typo";
import { getAssetName } from "@/lib/assetInfo";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import {
  walletAPI,
  type CourbeWallet, type Position, type SymbolSummary, type TradingStats, type WalletBalance,
} from "@/lib/api";
import { fr, frResultat, useSettings, convertCurrency, useFormatAssetPrice } from "@/lib/SettingsContext";
import {
  Attente, Bande, Button, EmptyState, Field, FormError, TextInput, LiveNum, Modal, Panel, SegmentedControl,
  Tableau, Heading, Num, Text,
} from "@/components/design-system";
import { CourbeCapital } from "@/components/wallet/CourbeCapital";
import { noterGeste } from "@/lib/parcours";
import { PositionSheet } from "@/components/wallet/PositionSheet";
import { JournalPrompt } from "@/components/wallet/JournalPrompt";
import { SymbolReview } from "@/components/wallet/SymbolReview";
import { ClosedSheet } from "@/components/wallet/ClosedSheet";
import { draftFromPosition, type JournalDraft } from "@/lib/journalDraft";
import { RefreshTimer, useAutoRefresh } from "@/components/app/RefreshTimer";
import { useTradingStyle } from "@/lib/tradingStyle";
import { retardAnnonce } from "@/lib/seances";
import { coutEntree, direCouts, resultatAuCours, venteDe } from "@/lib/frais";
import { ordreFerme } from "@/lib/marcheFerme";
import { direTitres } from "@/lib/titres";

/**
 * The paper-trading account.
 *
 * Everything here is virtual, and the screen says so once rather than
 * apologising for it on every line. Three questions, three panels: how much do
 * I have, what is running, what happened.
 *
 * Editing a stop on an open position is the one action that belongs here
 * rather than on the trading screen — it is a correction to something already
 * live, not a new decision.
 */

type Tab = "open" | "closed";

/** Tout, ou une part. Les bases ont trois mots ; qui trade déjà, quatre pourcentages. Un débutant ferme tout. */
const PARTS: Record<number, [number, string, string][]> = {
  0: [],
  1: [[1, "Tout", "Clôturer"], [0.5, "La moitié", "Clôturer la moitié"], [0.25, "Un quart", "Clôturer un quart"]],
  2: [[0.25, "25\u00a0%", "Clôturer 25\u00a0%"], [0.5, "50\u00a0%", "Clôturer 50\u00a0%"], [0.75, "75\u00a0%", "Clôturer 75\u00a0%"], [1, "100\u00a0%", "Clôturer"]],
};

/** La barre engagé / disponible, sous les chiffres du compte. */
function Repartition({ engage, disponible, money }: Readonly<{ engage: number; disponible: number; money: (v: number) => string }>) {
  const total = engage + disponible;
  const part = total > 0 ? Math.round((engage / total) * 100) : 0;
  return (
    <div className="mt-7">
      <div className="flex h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--cap-surface-2)" }} role="img"
        aria-label={`${part}\u00a0% du compte engagé dans des positions`}>
        <div className="cap-barre h-full rounded-full" style={{ width: `${Math.max(part, part > 0 ? 2 : 0)}%`, backgroundColor: "var(--petrole-3)" }} />
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
        <span><span className="font-bold" style={{ color: "var(--cap-ink)" }}>{part}&nbsp;%</span> engagés dans vos positions, {money(engage)}</span>
        <span>{money(disponible)} disponibles</span>
      </div>
    </div>
  );
}

/** « 185,50 » comme « 185.50 » ; vide = pas de niveau. */
function nombreFr(t: string): number | null {
  const n = Number(t.replace(/\s/g, "").replace(",", "."));
  return t.trim() === "" || !Number.isFinite(n) ? null : n;
}
const ecrireNiveau = (v?: number | null) => (v == null ? "" : String(v).replace(".", ","));

export default function WalletPage() {
  const niveau = useTeinte()?.niveau ?? 1;
  const { settings, eurUsd } = useSettings();

  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [stats, setStats] = useState<TradingStats | null>(null);
  const [courbe, setCourbe] = useState<CourbeWallet | null>(null);
  const [open, setOpen] = useState<Position[]>([]);
  const [history, setHistory] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("open");

  const [closing, setClosing] = useState<Position | null>(null);
  const [editing, setEditing] = useState<Position | null>(null);
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [sheet, setSheet] = useState<Position | null>(null);
  const [journal, setJournal] = useState<JournalDraft | null>(null);
  const [bySymbol, setBySymbol] = useState<SymbolSummary[]>([]);
  /* Un trade clôturé a sa propre fiche : la fiche des positions ouvertes
     répond à « qu'est-ce que je fais maintenant », celle-ci à la seule
     question qui fasse progresser, « qu'est-ce que j'ai fait ». */
  const [closedSheet, setClosedSheet] = useState<Position | null>(null);
  const [funding, setFunding] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [fundAmount, setFundAmount] = useState("1000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Le solde n'a pas répondu : « 0 € » serait faux, on le dit.
  const [soldeIndisponible, setSoldeIndisponible] = useState(false);

  const load = useCallback(async () => {
    walletAPI.getCourbe().then(setCourbe).catch(() => {});
    const [b, s, o, h, y] = await Promise.allSettled([
      walletAPI.getBalance(),
      walletAPI.getStats(),
      walletAPI.getPositions("open"),
      walletAPI.getHistory(30),
      walletAPI.getHistoryBySymbol(),
    ]);
    if (b.status === "fulfilled") setBalance(b.value);
    setSoldeIndisponible(b.status === "rejected");
    if (s.status === "fulfilled") setStats(s.value);
    if (o.status === "fulfilled") setOpen(o.value.positions || []);
    if (h.status === "fulfilled") setHistory(h.value.history || []);
    /* Le bilan par actif porte sur TOUS les trades clôturés, pas sur les
       trente que la liste affiche : un cumul calculé sur un échantillon
       tronqué serait faux, et faux sans le dire. Il est agrégé côté serveur. */
    if (y.status === "fulfilled") setBySymbol(y.value.by_symbol || []);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  /* « Historique », à l'accueil de qui trade déjà, mène ici avec #historique :
     les ventes tout de suite, sans descendre ni changer d'onglet. La courbe
     arrive après et repousse le tableau : on y revient, dans les premières
     secondes seulement. Après, c'est la personne qui a la main. */
  const arrivee = useRef(0);
  useEffect(() => {
    if (loading || window.location.hash !== "#historique") return;
    arrivee.current ||= Date.now();
    if (Date.now() - arrivee.current > 4000) return;
    setTab("closed");
    // après le sous-menu, qui ramène la page en haut quand il se met en place
    const t = setTimeout(() => document.getElementById("historique")?.scrollIntoView(), 150);
    return () => clearTimeout(t);
  }, [loading, courbe]);

  /* La cadence suit l'horizon déclaré, elle n'est plus la même pour tout le
     monde. Trente secondes fixes étaient à la fois trop lentes et trop
     rapides : un scalpeur voyait le graphique bouger pendant que le cours de
     sa position restait figé une demi-minute à côté, et un investisseur long
     terme faisait interroger le fournisseur deux fois par minute pour une
     ligne qu'il regarde une fois par semaine.

     Cinq secondes en scalping ne coûtent rien en amont : le backend met les
     cotations en cache quelques secondes, donc la cadence de l'écran est
     découplée du débit vers le fournisseur (voir _prices.py).

     Le compteur ne tourne que sur l'onglet des positions ouvertes, un
     historique figé n'a rien à rafraîchir. */
  const style = useTradingStyle();
  const { remaining, busy: refreshing, paused, refreshNow } = useAutoRefresh(
    load,
    style.refreshSeconds,
    tab === "open"
  );

  /* La fiche suit les données : après un rafraîchissement, elle doit montrer
     le nouveau cours, pas celui du clic. Et si la position s'est clôturée
     d'elle-même sur un niveau, la fiche se ferme plutôt que d'afficher une
     position qui n'existe plus. */
  useEffect(() => {
    if (!sheet) return;
    const fresh = open.find((p) => p.id === sheet.id);
    if (!fresh) setSheet(null);
    else if (fresh !== sheet) setSheet(fresh);
  }, [open, sheet]);

  const money = useCallback(
    (v: number) =>
      convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
        style: "currency",
        currency: settings.currency,
        maximumFractionDigits: 2,
      }),
    [settings.currency, eurUsd]
  );

  /* Les cours n'ont pas la même précision que les sommes. Sur un actif à
     0,34 €, deux décimales affichaient « entrée 0,34 € » et « cours 0,34 € »
     à côté d'un résultat non nul : les deux nombres différaient à la
     quatrième décimale. */
  const assetPrice = useFormatAssetPrice();

  /* Le plus grand retard parmi les positions : une ligne en crypto est en
     direct, une ligne sur l'or non, et la phrase vaut pour toute la liste. */
  const retard = Math.max(0, ...open.map((p) => retardAnnonce(p.symbol)));

  /* Fermer coûte aussi : le résultat annoncé avant la clôture est celui qui
     sera écrit après, pas celui de la liste, où la sortie n'est pas payée. */
  const [part, setPart] = useState(1);
  const fermer = (p: Position) => { setSheet(null); setPart(1); setClosing(p); setError(""); };
  const vente = closing ? venteDe(closing, part) : null;
  // Un turbo d'un seul titre ne se coupe pas.
  const parts = closing && (closing.instrument !== "turbo" || (closing.unites ?? 0) > 1) ? PARTS[niveau] ?? [] : [];
  const dort = closing ? ordreFerme(closing.symbol, { sec: niveau === 2, verbe: closing.direction === "LONG" ? "vendez" : "rachetez" }) : "";

  /* La clôture enchaîne sur la proposition de journal.
     C'est le seul moment où l'utilisateur sait encore POURQUOI il était
     entré ; une demi-heure plus tard, la réponse est perdue et le journal
     reste vide, c'est ce qui lui arrivait. Le brouillon est construit à
     partir de la position qu'on vient de fermer, donc AVANT le rechargement
     qui la fera disparaître de la liste. */
  const doClose = async () => {
    if (!closing) return;
    const closed = closing;
    setBusy(true);
    setError("");
    try {
      const res = await walletAPI.closePosition(closed.id, part);
      setClosing(null);
      const exit = res.exit_price ?? closed.current_price ?? closed.entry_price;
      const pnl = res.realized_pnl ?? closed.unrealized_pnl ?? 0;
      /* Le bilan vient du SERVEUR quand il l'envoie. C'est le même que celui
         écrit d'office au journal quand un stop se déclenche sans personne :
         deux jugements différents du même trade selon qu'on était devant
         l'écran ou non serait la pire des incohérences ici. La version locale
         ne sert plus que de filet si la réponse n'en porte pas. */
      setJournal(
        res.review
          ? {
              ...draftFromPosition(closed, exit, pnl, style),
              advice: res.review.advice,
              pre_trade_notes: res.review.pre_trade_notes,
              post_trade_notes: res.review.post_trade_notes,
              result: res.review.result,
              risk_reward: res.review.risk_reward,
              exit_price: res.review.exit_price,
              pnl: res.review.pnl,
              journal_entry_id: res.journal_entry_id ?? null,
              partielle: res.partielle,
            }
          : { ...draftFromPosition(closed, exit, pnl, style), journal_entry_id: res.journal_entry_id ?? null, partielle: res.partielle }
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clôture impossible.");
    } finally {
      setBusy(false);
    }
  };

  const saveLevels = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    try {
      await walletAPI.updatePosition(editing.id, {
        stop_loss: nombreFr(sl),
        take_profit: nombreFr(tp),
      });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setBusy(false);
    }
  };

  /**
   * Créditer, ou retirer avec un montant négatif.
   *
   * Le retrait manquait, et son absence avait une conséquence concrète : un
   * solde qui avait dérapé ne pouvait aller que vers le haut. La seule sortie
   * était « Recommencer », qui archive aussi tout l'historique — une réponse
   * bien trop large à « j'ai 200 € de trop ».
   */
  const addFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    // La virgule décimale est ce qu'un clavier français produit, et
    // `Number("−200,5")` rend NaN. L'espace est ce que produit un
    // copier-coller depuis l'écran.
    const amt = Number(fundAmount.replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(amt) || amt === 0) return setError("Indiquez un montant.");
    setBusy(true);
    setError("");
    try {
      await walletAPI.addFunds(amt);
      setFunding(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opération impossible.");
    } finally {
      setBusy(false);
    }
  };

  /** Le capital de départ, sans rien archiver. C'est la version douce de
   *  « Recommencer » : le compteur revient, l'historique reste. */
  const retourAuDepart = async () => {
    setBusy(true);
    setError("");
    try {
      await walletAPI.setBalance();
      setFunding(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opération impossible.");
    } finally {
      setBusy(false);
    }
  };

  /**
   * Repartir du capital de départ.
   *
   * Le simulateur autorise à engager tout le solde sur une position, levier
   * compris — comportement d'un compte à marge, et qui COMPOSE : au levier
   * ×10, une suite de gains à +5 % multiplie le solde par 1,5 à chaque trade,
   * donc trente-quatre trades suffisent à passer de 10 000 € à neuf
   * milliards. Passé ce point, plus un nombre de l'application n'est lisible,
   * et rien côté utilisateur ne permettait de revenir en arrière.
   */
  const resetSimulation = async () => {
    setBusy(true);
    setError("");
    try {
      await walletAPI.resetSimulation();
      setResetting(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remise à zéro impossible.");
    } finally {
      setBusy(false);
    }
  };

  const nomDe = (p: Position) => p.name || getAssetName(p.symbol);
  const sensDe = (p: Position) => `${p.instrument === "turbo" ? "Turbo " : ""}${p.direction === "LONG" ? "Achat" : "Vente"}${p.leverage > 1 ? ` ×${fr(p.levier_actuel ?? p.leverage, p.instrument === "turbo" ? 1 : 0)}` : ""}`;
  const ton = (v?: number | null) => (v == null || v === 0 ? "ink" : v > 0 ? "up" : "down") as "ink" | "up" | "down";
  const pctDe = (p: Position, v?: number | null) => (v != null && p.amount ? (v / coutEntree(p)) * 100 : null);
  const prixDe = (v: number | null | undefined, p: Position) => (v == null ? "aucun" : assetPrice(v, p.symbol));
  const communes: Colonne<Position>[] = [
    { cle: "actif", titre: "Actif", rendu: (p) => <span className="font-bold">{nomDe(p)}</span>, valeur: nomDe },
    { cle: "sens", titre: "Sens", rendu: sensDe, valeur: sensDe },
    { cle: "engage", titre: "Engagé", droite: true, rendu: (p) => money(p.amount), valeur: (p) => p.amount },
    { cle: "entree", titre: "Entrée", droite: true, rendu: (p) => assetPrice(p.entry_price, p.symbol), valeur: (p) => p.entry_price },
  ];
  const colonnesOuvertes: Colonne<Position>[] = [
    ...communes,
    { cle: "quantite", titre: "Quantité", droite: true, large: true, rendu: (p) => direTitres(p.symbol, p.titres) || "n.d.", valeur: (p) => p.titres ?? 0 },
    { cle: "cours", titre: "Cours", droite: true, rendu: (p) => (p.current_price != null ? assetPrice(p.current_price, p.symbol) : "n.d."), valeur: (p) => p.current_price ?? 0 },
    { cle: "pnl", titre: "Résultat", droite: true, rendu: (p) => (p.unrealized_pnl == null ? "n.d." : <Num tone={ton(p.unrealized_pnl)}>{sommeSignee(p.unrealized_pnl, money)}</Num>), valeur: (p) => p.unrealized_pnl ?? 0 },
    { cle: "pct", titre: "%", droite: true, rendu: (p) => { const v = pctDe(p, p.unrealized_pnl); return v == null ? "n.d." : <Num tone={ton(v)}>{frResultat(v)}</Num>; }, valeur: (p) => pctDe(p, p.unrealized_pnl) ?? 0 },
    { cle: "stop", titre: "Stop", droite: true, rendu: (p) => prixDe(p.stop_loss, p), valeur: (p) => p.stop_loss ?? 0 },
    { cle: "objectif", titre: "Objectif", droite: true, rendu: (p) => prixDe(p.take_profit, p), valeur: (p) => p.take_profit ?? 0 },
  ];
  const colonnesFermees: Colonne<Position>[] = [
    { cle: "date", titre: "Clôture", rendu: (p) => (p.closed_at ? new Date(p.closed_at).toLocaleDateString("fr-FR") : "n.d."), valeur: (p) => (p.closed_at ? new Date(p.closed_at).getTime() : 0) },
    ...communes,
    { cle: "sortie", titre: "Sortie", droite: true, rendu: (p) => (p.exit_price != null ? assetPrice(p.exit_price, p.symbol) : "n.d."), valeur: (p) => p.exit_price ?? 0 },
    { cle: "frais", titre: "Frais", droite: true, rendu: (p) => money(p.frais_payes ?? 0), valeur: (p) => p.frais_payes ?? 0 },
    { cle: "pnl", titre: "Résultat", droite: true, rendu: (p) => (p.realized_pnl == null ? "n.d." : <Num tone={ton(p.realized_pnl)}>{sommeSignee(p.realized_pnl, money)}</Num>), valeur: (p) => p.realized_pnl ?? 0 },
    { cle: "pct", titre: "%", droite: true, rendu: (p) => { const v = pctDe(p, p.realized_pnl); return v == null ? "n.d." : <Num tone={ton(v)}>{frResultat(v)}</Num>; }, valeur: (p) => pctDe(p, p.realized_pnl) ?? 0 },
  ];

  const equity = balance ? (balance.total_equity ?? balance.balance + balance.positions_value) : 0;
  const avgChange = useMemo(() => {
    if (open.length === 0) return null;
    return open.reduce(
      (a, p) => a + (p.unrealized_pnl != null && p.amount ? (p.unrealized_pnl / coutEntree(p)) * 100 : 0),
      0
    ) / open.length;
  }, [open]);

  if (loading) return <Attente label="Chargement de votre compte" />;

  const list = tab === "open" ? open : history;

  return (
    <>

      <Bande
        titre="Compte d’entraînement"
        sous={niveau === 0 ? "De l’argent fictif, de vrais prix. Rien ici ne vous coûte." : "Argent fictif, vrais prix, frais compris."}
      >
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Button size="md" href="/trading?from=menu"><Plus className="h-5 w-5" />Ouvrir une position</Button>
          <button type="button" className="cap-action" onClick={() => { setFunding(true); setError(""); }}>Ajuster le solde</button>
          <button type="button" className="cap-action" onClick={() => { setResetting(true); setError(""); }}>Recommencer</button>
        </div>
      </Bande>
      <div className="sans-mots relative space-y-6">
        <div data-visite="wallet-compte">
        <Panel title="Votre argent fictif">
          {soldeIndisponible && !balance && (
            <FormError>
              Le solde ne s’est pas chargé&nbsp;: le serveur n’a pas répondu. Votre compte n’a pas changé.{" "}
              <button type="button" onClick={() => { load(); }} className="cap-lien">Réessayer</button>
            </FormError>
          )}
          <div className={`flex flex-wrap items-end gap-x-9 gap-y-6 [&>:first-child]:max-sm:w-full${soldeIndisponible && !balance ? " hidden" : ""}`}>
            {/* Les trois chiffres vivants du compte. Ils défilent d'une valeur
                à l'autre au lieu d'être remplacés : c'est le seul endroit de
                l'écran où l'on voit son argent bouger, autant que ça se voie. */}
            <div>
              <LiveNum
                value={equity}
                format={money}
                className="text-[clamp(2.25rem,4vw,3rem)] font-extrabold leading-none"
              />
              <Text size="caption" className="mt-2">Valeur totale</Text>
            </div>
            <div>
              <LiveNum
                value={balance?.balance ?? 0}
                format={money}
                className="text-[1.5rem] font-bold leading-none"
              />
              <Text size="caption" className="mt-2">Disponible</Text>
            </div>
            <div>
              <LiveNum
                value={balance?.total_pnl ?? 0}
                format={(v) => `${sommeSignee(v, money)}`}
                tone={ton(balance?.total_pnl)}
                className="text-[1.5rem] font-bold leading-none"
              />
              {/* « Résultat total » était faux, et le bilan par actif l'a
                  rendu visible : ce chiffre est le gain LATENT des positions
                  encore ouvertes, et il s'affichait en vert à côté d'un
                  historique intégralement perdant. Un lecteur y lisait son
                  résultat global. */}
              <Text size="caption" className="mt-2">{niveau === 0 ? "En cours" : "Latent"}</Text>
            </div>
            {stats && stats.total_trades > 0 && (
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {fr(stats.win_rate, 0)}&nbsp;%
                </Num>
                <Text size="caption" className="mt-2">
                  de réussite sur {stats.total_trades} trade{stats.total_trades > 1 ? "s" : ""}
                </Text>
              </div>
            )}
          </div>

          {/* LA RÉPARTITION DU COMPTE, D'UN COUP D'ŒIL : ce qui travaille dans
              les positions, ce qui reste disponible. Trois chiffres en ligne
              ne disaient pas la proportion ; une barre la montre. */}
          {balance && equity > 0 && <Repartition engage={Math.max(0, equity - balance.balance)} disponible={balance.balance} money={money} />}

          {niveau > 0 && stats && stats.total_trades > 0 && (
            <div
              className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t pt-5"
              style={{ borderColor: "var(--cap-line)" }}
            >
              <Text size="small" as="span">
                Meilleur trade <Num tone={stats.best_trade >= 0 ? "up" : "down"}>{sommeSignee(stats.best_trade, money)}</Num>
              </Text>
              <Text size="small" as="span">
                Pire trade <Num tone={stats.worst_trade >= 0 ? "up" : "down"}>{sommeSignee(stats.worst_trade, money)}</Num>
              </Text>
              <Text size="small" as="span">
                Moyenne{" "}
                <Num tone={stats.avg_pnl >= 0 ? "up" : "down"}>
                  {sommeSignee(stats.avg_pnl, money)}
                </Num>
              </Text>
            </div>
          )}
        </Panel>
        </div>

        {niveau > 0 && courbe && courbe.trades > 0 && <CourbeCapital c={courbe} money={money} />}

        <Panel
          title="Vos positions"
          hint={list.length === 0 ? undefined
            : tab === "open"
              ? `Touchez un actif pour sa fiche complète.${retard ? ` Les cours ont jusqu’à ${retard} min de retard.` : ""}`
              : "Touchez une ligne pour son récapitulatif et sa note de journal."}
          aside={
            <div id="historique" className="flex scroll-mt-32 flex-wrap items-center gap-x-2 gap-y-1">
              {tab === "open" && (
                <RefreshTimer
                  remaining={remaining}
                  busy={refreshing}
                  paused={paused}
                  onRefresh={refreshNow}
                  hint={`Cadence ${style.label.fr}, toutes les ${style.refreshSeconds} s. Elle suit votre horizon de trading, modifiable dans Réglages.`}
                />
              )}
            <SegmentedControl
              size="sm"
              options={[
                { value: "open", label: `En cours${open.length ? ` (${open.length})` : ""}` },
                { value: "closed", label: "Historique" },
              ]}
              value={tab}
              onChange={setTab}
              aria-label="Statut"
            />
            </div>
          }
        >
          {list.length === 0 ? (
            <EmptyState
              title={tab === "open" ? "Aucune position en cours" : "Aucun trade passé"}
              description={
                tab === "open"
                  ? "Une position ouverte ici suit le vrai prix, avec de l’argent fictif."
                  : "Vos trades clôturés apparaîtront ici avec leur résultat."
              }
              action={tab === "open" ? { label: "Ouvrir une position", href: "/trading?from=menu" } : undefined}
            />
          ) : niveau === 2 ? (
            <Tableau
              colonnes={tab === "open" ? colonnesOuvertes : colonnesFermees}
              lignes={list}
              cleLigne={(p) => p.id}
              legende={tab === "open" ? "Positions en cours" : "Historique des positions"}
              onLigne={(p) => { if (p.status === "closed") setClosedSheet(p); else { setSheet(p); noterGeste("suivi"); } }}
            />
          ) : (
            <ul className="cap-lignes">
              {list.map((p) => (
                <li key={p.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        {/* Le symbole ouvre la fiche de la position, pas
                            l'analyse de l'actif : depuis le wallet, la
                            question est « où en est CETTE position », pas
                            « que vaut cet actif ». Le lien vers l'analyse
                            est dans la fiche. */}
                        <button
                          onClick={() => {
                            if (p.status === "closed") setClosedSheet(p);
                            else { setSheet(p); noterGeste("suivi"); }
                          }}
                          className="min-h-[44px] text-left text-[1.125rem] font-bold hover:underline"
                        >
                          {/* Le nom, le code à côté : « LVMH », pas « MC.PA ». */}
                          {p.name || getAssetName(p.symbol)}
                          {(p.name || getAssetName(p.symbol)) !== p.symbol && (
                            <span className="ml-1.5 text-[0.9375rem] font-normal" style={{ color: "var(--cap-ink-3)" }}>{p.symbol}</span>
                          )}
                        </button>
                        <span
                          className="cap-puce"
                        >
                          {p.instrument === "turbo"
                            ? `Turbo ${p.direction === "LONG" ? "long" : "short"} ×${fr(p.levier_actuel ?? p.leverage, 1)}`
                            : <>{p.direction === "LONG" ? "Achat" : "Vente"}{p.leverage > 1 ? ` ×${p.leverage}` : ""}</>}
                        </span>
                      </div>
                      <Text size="caption" className="mt-1">
                        {p.instrument === "turbo" && p.unites
                          ? <>{p.unites} titres à {fr(p.prix_unitaire ?? 0, (p.prix_unitaire ?? 0) < 1 ? 3 : 2)}&nbsp;€
                              {p.status !== "closed" && p.prix_titre_actuel != null && <> (maintenant {fr(p.prix_titre_actuel, p.prix_titre_actuel < 1 ? 3 : 2)}&nbsp;€)</>}
                              {", "}barrière {assetPrice(p.barriere ?? 0, p.symbol)}
                              {p.status !== "closed" && p.distance_barriere_pct != null && <> à {fr(p.distance_barriere_pct, 1)}&nbsp;%</>}
                              {", "}</>
                          : null}
                        {money(p.amount)}, entrée {assetPrice(p.entry_price, p.symbol)}
                        {p.frais_payes ? `, frais ${money(p.frais_payes)}` : ""}
                        {p.status === "closed" ? "" : p.stop_loss ? `, stop ${assetPrice(p.stop_loss, p.symbol)}` : ""}
                        {p.status === "closed" ? "" : p.take_profit ? `, objectif ${assetPrice(p.take_profit, p.symbol)}` : ""}
                      </Text>
                    </div>

                    <div className="flex items-center gap-x-5 gap-y-2 max-sm:w-full max-sm:flex-wrap">
                      {/* Trois états, pas deux. Une position qui n'a pas bougé
                          et une position dont on n'a pas le cours affichaient
                          exactement la même chose, « 0,00 € · 0,0 % », et
                          l'utilisateur ne pouvait pas savoir laquelle il
                          regardait. Le troisième état le dit. */}
                      <div className="max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:items-baseline max-sm:gap-x-3 sm:text-right">
                        {/* UN TRADE CLÔTURÉ A UN RÉSULTAT, PAS UNE VARIATION.
                            L'historique affichait ces lignes avec la logique
                            des positions ouvertes : il lisait unrealized_pnl,
                            qui est nul une fois la position fermée. Résultat,
                            chaque trade passé se montrait avec son plan
                            d'origine, « stop 0,35210 · objectif 0,38662 »,
                            et AUCUN résultat. L'historique ne disait donc pas
                            la seule chose qu'on lui demande. */}
                        {p.status === "closed" ? (
                          <>
                            {p.realized_pnl != null ? (
                              <Num
                                tone={p.realized_pnl > 0 ? "up" : p.realized_pnl < 0 ? "down" : "ink"}
                                className="block text-[1rem]"
                              >
                                {sommeSignee(p.realized_pnl, money)}
                                {p.amount
                                  ? `, ${frResultat((p.realized_pnl / coutEntree(p)) * 100)}`
                                  : ""}
                              </Num>
                            ) : (
                              <Text size="caption" as="span" className="block">Résultat inconnu</Text>
                            )}
                            {p.exit_price != null && (
                              <Text size="caption" as="span" className="mt-0.5 block">
                                sortie {assetPrice(p.exit_price, p.symbol)}
                              </Text>
                            )}
                          </>
                        ) : p.price_available === false ? (
                          <>
                            <Text size="caption" as="span" className="block">
                              Cours indisponible
                            </Text>
                            <Text size="caption" as="span" className="mt-0.5 block">
                              entrée {assetPrice(p.entry_price, p.symbol)}
                            </Text>
                          </>
                        ) : (
                          <>
                            {p.current_price != null && (
                              <LiveNum
                                value={p.current_price}
                                format={(v: number) => assetPrice(v, p.symbol)}
                                className="block text-[1rem]"
                              />
                            )}
                            {p.unrealized_pnl != null && (
                              p.unrealized_pnl === 0 ? (
                                // Et, quand l'actif a bougé dans la séance, on
                                // le dit. C'est la réponse à « aucune
                                // variation » : le marché a bien bougé, mais
                                // l'entrée s'est faite au cours du moment, donc
                                // la position part de zéro. Sans cette ligne,
                                // le zéro ressemble à une panne.
                                <Text size="caption" as="span" className="mt-0.5 block">
                                  Inchangé depuis l’entrée
                                  {p.day_change_percent != null && p.day_change_percent !== 0
                                    ? `, séance ${p.day_change_percent > 0 ? "+" : ""}${p.day_change_percent.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0%`
                                    : ""}
                                </Text>
                              ) : (
                                <LiveNum
                                  value={p.unrealized_pnl}
                                  /* Le pourcentage est RECALCULÉ depuis la
                                     valeur en cours de défilement, pas lu sur
                                     la réponse : sinon l'euro défile pendant
                                     que le pourcentage a déjà sauté, et les
                                     deux ne se correspondent plus pendant une
                                     demi-seconde.
                                     Virgule décimale : toFixed rend « 50.0 »,
                                     qui n'est pas du français. */
                                  format={(v) => {
                                    const pct = p.amount ? (v / coutEntree(p)) * 100 : null;
                                    return (
                                      `${sommeSignee(v, money)}` +
                                      (pct != null ? `, ${frResultat(pct)}` : "")
                                    );
                                  }}
                                  tone={p.unrealized_pnl >= 0 ? "up" : "down"}
                                  className="mt-0.5 block text-[0.9375rem]"
                                />
                              )
                            )}
                          </>
                        )}
                      </div>

                      {tab === "open" && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => {
                              setEditing(p);
                              setSl(ecrireNiveau(p.stop_loss));
                              setTp(ecrireNiveau(p.take_profit));
                              setError("");
                            }}
                          >
                            Niveaux
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => fermer(p)}>
                            Clôturer
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Le bilan n'a rien à dire de positions encore ouvertes : il ne
            s'affiche que sous l'historique. */}
        {tab === "closed" && <SymbolReview rows={bySymbol} money={money} />}
      </div>

      {/* ── Close ──────────────────────────────────────────────────────── */}
      <ClosedSheet
        position={closedSheet}
        onClose={() => setClosedSheet(null)}
        money={money}
        price={(v: number) => assetPrice(v, closedSheet?.symbol)}
      />

      <JournalPrompt
        draft={journal}
        onClose={() => setJournal(null)}
        formatMoney={money}
      />

      <PositionSheet
        position={sheet}
        onClose={() => setSheet(null)}
        onEditLevels={(p) => {
          setSheet(null);
          setEditing(p);
          setSl(ecrireNiveau(p.stop_loss));
          setTp(ecrireNiveau(p.take_profit));
          setError("");
        }}
        onClosePosition={fermer}
        money={money}
        price={(v: number) => assetPrice(v, sheet?.symbol)}
      />

      <Modal open={!!closing} onClose={() => setClosing(null)} title="Clôturer">
        <Heading level={3}>Clôturer {closing?.name || getAssetName(closing?.symbol ?? "")}&nbsp;?</Heading>
        {parts.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Quelle part clôturer">
            {parts.map(([v, texte]) => (
              <button key={v} type="button" className="cap-pastille" aria-pressed={part === v} onClick={() => setPart(v)}>{texte}</button>
            ))}
          </div>
        )}
        {vente && closing && (
          <div className="mt-5" aria-live="polite">
            <Text size="small" tone="ink">
              {niveau === 0 || !direTitres(closing.symbol, vente.titres)
                ? <>Vous récupérez {money(vente.recu)}.</>
                : <>{direTitres(closing.symbol, vente.titres)}, pour {money(vente.recu)}.</>}
            </Text>
            <Num tone={ton(vente.resultat)} className="mt-1 block text-[1.75rem] font-bold">
              {sommeSignee(vente.resultat, money)}
            </Num>
            <Text size="caption" className="mt-1">{direCouts(closing, vente, money)}</Text>
          </div>
        )}
        {!vente && <Text size="small" className="mt-4">Pas de cours pour l’instant&nbsp;: le résultat se lira après la clôture.</Text>}
        {dort && <Text size="small" className="mt-4">{typo(dort)}</Text>}
        {error && <div className="mt-4"><FormError>{error}</FormError></div>}
        <div className="mt-6 flex gap-2">
          <Button size="md" onClick={doClose} disabled={busy} className="flex-1">
            {busy ? "Clôture…" : parts.find(([v]) => v === part)?.[2] ?? "Clôturer"}
          </Button>
          <Button variant="secondary" size="md" onClick={() => setClosing(null)}>
            Annuler
          </Button>
        </div>
      </Modal>

      {/* ── Levels ─────────────────────────────────────────────────────── */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Niveaux">
        <Heading level={3}>Niveaux de {editing?.name || getAssetName(editing?.symbol ?? "")}</Heading>
        {/* LE COURS, LA DISTANCE, LES EUROS PENDANT LA SAISIE. Deux champs
            nus demandaient de calculer de tête « 178, ça fait −4,6 %, soit
            −93 € avec le levier » ; la fenêtre le fait maintenant. */}
        <Text size="small" className="mt-2">
          {editing?.current_price != null
            ? <>Cours actuel {assetPrice(editing.current_price, editing.symbol)}, entrée à {assetPrice(editing.entry_price, editing.symbol)}. </>
            : null}
          Laissez vide pour retirer un niveau.
        </Text>
        <form onSubmit={saveLevels} className="mt-6 space-y-4" noValidate>
          {error && <FormError>{error}</FormError>}
          <Field label="Stop de protection" htmlFor="w-sl" hint={editing ? effetNiveau(editing, sl, "stop", money) : undefined}>
            <TextInput id="w-sl" value={sl} onChange={setSl} placeholder="0,00" />
          </Field>
          <Field label="Objectif de gain" htmlFor="w-tp" hint={editing ? effetNiveau(editing, tp, "objectif", money) : undefined}>
            <TextInput id="w-tp" value={tp} onChange={setTp} placeholder="0,00" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" size="md" disabled={busy} className="flex-1">
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
            <Button variant="secondary" size="md" onClick={() => setEditing(null)}>
              Annuler
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Recommencer la simulation ──────────────────────────────────── */}
      <Modal open={resetting} onClose={() => setResetting(false)} title="Recommencer">
        <Heading level={3}>Recommencer la simulation</Heading>
        <Text size="small" className="mt-2">
          Le solde repart du capital de départ et vos positions en cours sont
          refermées. Vos trades passés ne sont pas supprimés&nbsp;: ils sortent des
          écrans et des statistiques, parce que leurs montants n’ont plus
          de rapport avec le nouveau compte. Le journal, lui, n’est pas
          touché, vos notes restent.
        </Text>
        {error && <div className="mt-4"><FormError>{error}</FormError></div>}
        <div className="mt-6 flex gap-2">
          <Button size="md" disabled={busy} onClick={resetSimulation} className="flex-1">
            {busy ? "Remise à zéro…" : "Recommencer"}
          </Button>
          <Button variant="secondary" size="md" onClick={() => setResetting(false)}>
            Annuler
          </Button>
        </div>
      </Modal>

      {/* ── Add funds ──────────────────────────────────────────────────── */}
      <Modal open={funding} onClose={() => setFunding(false)} title="Ajuster le solde">
        <Heading level={3}>Ajuster le solde</Heading>
        <Text size="small" className="mt-2">
          De l’argent fictif, pour continuer à s’entraîner.{" "}
          <strong>Un montant négatif retire</strong>&nbsp;: «&nbsp;−500&nbsp;» enlève 500&nbsp;€.
        </Text>
        <form onSubmit={addFunds} className="mt-6 space-y-4" noValidate>
          {error && <FormError>{error}</FormError>}
          <Field label="Montant" htmlFor="w-amt" hint="Positif pour créditer, négatif pour retirer.">
            <TextInput id="w-amt" value={fundAmount} onChange={setFundAmount} placeholder="1000 ou -500" />
          </Field>
          {/* Les quatre gestes qu'on fait réellement, pour ne pas avoir à
              taper un nombre qu'on connaît déjà. */}
          <div className="flex flex-wrap gap-1.5">
            {["1000", "-1000", "10000", "-10000"].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => { setFundAmount(v); setError(""); }}
                className="cap-pastille"
              >
                {v.startsWith("-") ? "−" : "+"}{Number(v.replace("-", "")).toLocaleString("fr-FR")}&nbsp;€
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="md" disabled={busy} className="flex-1">
              {busy ? "Enregistrement…" : "Appliquer"}
            </Button>
            <Button variant="secondary" size="md" onClick={() => setFunding(false)}>
              Annuler
            </Button>
          </div>
        </form>

        {/* LA VERSION DOUCE DE « RECOMMENCER ».
            Remettre le compteur à sa place sans archiver l'historique : c'est
            ce dont on a besoin quand le solde a dérapé mais que les trades
            passés valent encore la peine d'être relus. */}
        <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
          <button
            type="button"
            onClick={retourAuDepart}
            disabled={busy}
            className="text-[0.9375rem] underline underline-offset-4 disabled:opacity-40"
            style={{ color: "var(--cap-ink-2)" }}
          >
            Remettre le solde au capital de départ
          </button>
          <Text size="caption" className="mt-1.5">
            Les positions en cours et l’historique ne bougent pas, seul le solde
            revient à son point de départ.
          </Text>
        </div>
      </Modal>
    </>
  );
}

/**
 * Ce que ferait un niveau, pendant qu'on le tape : la distance au cours en
 * pourcentage, et le résultat en euros, levier et frais compris : celui qui
 * sera écrit au compte. « −4,6 %, soit −93 € » se décide ; « 178 » se devine.
 */
function effetNiveau(p: Position, saisie: string, quoi: "stop" | "objectif", money: (v: number) => string): string | undefined {
  const niveau = Number(String(saisie).replace(",", "."));
  const cours = p.current_price ?? p.entry_price;
  if (!saisie.trim() || !Number.isFinite(niveau) || niveau <= 0 || !cours) return undefined;
  const long = p.direction === "LONG";
  const distance = ((niveau - cours) / cours) * 100;
  const gain = resultatAuCours(p, niveau);
  const sens = distance >= 0 ? "au-dessus" : "en dessous";
  const d = `${Math.abs(distance).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0% ${sens} du cours`;
  // Un stop se place du côté de la perte, un objectif du côté du gain.
  const cotePerte = long ? niveau >= cours : niveau <= cours;
  const mauvaisCote = quoi === "stop" ? cotePerte : !cotePerte && niveau !== cours;
  const rappel = quoi === "stop" ? "un stop se place du côté de la perte" : "un objectif se place du côté du gain";
  if (mauvaisCote || niveau === cours) return `${d}\u00a0: ${rappel}, il se déclencherait tout de suite.`;
  // Plus loin que la liquidation, ou que la barrière d'un turbo.
  if (gain <= -coutEntree(p)) return `${d}\u00a0: la position serait fermée d’office avant, avec toute la mise perdue (${money(gain)}).`;
  const compris = [p.leverage > 1 && `levier ×${p.leverage.toLocaleString("fr-FR")}`, p.frais_ordre && "frais"].filter(Boolean).join(" et ");
  return `${d}, ${sommeSignee(gain, money)} si ce niveau est touché${compris ? ` (${compris} compris)` : ""}.`;
}
