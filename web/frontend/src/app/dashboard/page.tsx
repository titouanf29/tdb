"use client";

import { formatCours } from "@/lib/devise";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CloudOff, Globe2, RefreshCw, Sun } from "lucide-react";
import { FaconDeTrader } from "@/components/dashboard/FaconDeTrader";
import { Intention } from "@/components/dashboard/Intention";
import { ProchaineLecon } from "@/components/dashboard/ProchaineLecon";
import { RechercheActif } from "@/components/dashboard/RechercheActif";
import { ActionsRapides, Anneau, TuilesCompte } from "@/components/dashboard/Tuiles";
import { estOuvert, placesDe } from "@/lib/seances";
import { lundiAPreparer, weekendOuvert } from "@/lib/semaine";
import { useAuth } from "@/lib/AuthContext";
import { fr, useSettings, convertCurrency } from "@/lib/SettingsContext";
import { coutEntree, valeurRendue } from "@/lib/frais";
import { useTradingStyle } from "@/lib/tradingStyle";
import {
  dailyIntentAPI, favoritesAPI, walletAPI,
  type DailyIntentResult, type Favorite, type Position,
  type TradingStats, type WalletBalance,
} from "@/lib/api";
import {
  CloudCurtain, DataList, DataRow, EmptyState, Heading, LigneDatee, MotsApp, Nimbo, Panel,
  Reveal, Text, Waypoint, WeatherBackdrop, WEATHER_LABEL,
  conditionFromChange, useAnimationsEnabled,
} from "@/components/design-system";
import { NuageImage } from "@/components/design-system/NuageImage";
import { ParcoursNimbo } from "@/components/app/ParcoursNimbo";
import { AvisDeveloppement } from "@/components/app/AvisDeveloppement";
import { DepuisDerniereVisite } from "@/components/app/DepuisDerniereVisite";
import { Aujourdhui } from "@/components/app/Aujourdhui";
import { NotificationsAppareil } from "@/components/app/NotificationsAppareil";
import { PointDuMatin } from "@/components/app/PointDuMatin";
import { Demain } from "@/components/app/Demain";
import { InstallerApplication } from "@/components/app/InstallerApplication";
import { useProfile } from "@/lib/useProfile";
import { ilYA } from "@/lib/quand";

/**
 * The signed-in home screen.
 *
 * It answers four questions in order and nothing else: where am I, what should
 * I do next, where does my money stand, what am I watching. Each one is a
 * panel, because a workspace is scanned rather than read and the eye needs
 * edges to land on.
 *
 * The version before this showed eleven widgets at once — wallet, win rate,
 * news, favourites, P&L, scanner, market status, an AI panel, trades,
 * indicators. Everything was available and nothing was recommended, which is
 * the same as having no dashboard: the user had to do the prioritising the
 * product exists to do for them.
 */
export default function DashboardPage() {
  const { user } = useAuth();
  const { settings, eurUsd } = useSettings();
  const style = useTradingStyle();
  const [animOn, setAnimOn] = useAnimationsEnabled();
  const { profile } = useProfile();

  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [stats, setStats] = useState<TradingStats | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [intent, setIntent] = useState<DailyIntentResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Le serveur n'a pas rendu le solde : on le dit, au lieu d'afficher « 0 € ».
  // Sur un site de finance, un zéro qui n'en est pas un est le pire message.
  const [soldeIndisponible, setSoldeIndisponible] = useState(false);

  const load = useCallback(async () => {
    // allSettled, not all: one endpoint being down must not blank the screen.
    const [b, s, p, f, i] = await Promise.allSettled([
      walletAPI.getBalance(),
      walletAPI.getStats(),
      walletAPI.getPositions("open"),
      favoritesAPI.getFavorites(),
      dailyIntentAPI.get(),
    ]);
    if (b.status === "fulfilled") setBalance(b.value);
    setSoldeIndisponible(b.status === "rejected");
    if (s.status === "fulfilled") setStats(s.value);
    if (p.status === "fulfilled") setPositions(p.value.positions || []);
    if (f.status === "fulfilled") setFavorites(f.value.favorites || []);
    if (i.status === "fulfilled") setIntent(i.value);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const money = useCallback(
    (v: number) =>
      convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
        style: "currency",
        currency: settings.currency,
        maximumFractionDigits: 0,
      }),
    [settings.currency, eurUsd]
  );

  const equity = balance ? (balance.total_equity ?? balance.balance + balance.positions_value) : 0;
  // Le solde compte jusqu'à sa valeur à l'arrivée, puis suit ses mises à jour.
  const equityAffichee = useCompteur(equity, animOn);

  // The sky reads the assets this user follows, so it says something about
  // their day rather than about the market in general.
  const avgChange = useMemo(() => {
    if (favorites.length === 0) return null;
    return favorites.reduce((a, f) => a + (f.change ?? 0), 0) / favorites.length;
  }, [favorites]);
  const condition = conditionFromChange(avgChange);

  const first = user?.first_name || user?.username || "";
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 6) return "Bonne nuit";
    if (h < 13) return "Bonjour";
    if (h < 18) return "Bon après-midi";
    return "Bonsoir";
  }, []);

  if (loading) return <CloudCurtain active label="Préparation de votre espace" />;

  // L'objectif déclaré, et la phrase qui dit ce qu'il a changé. Une
  // personnalisation silencieuse ne se distingue pas d'une absence de
  // personnalisation : l'utilisateur doit pouvoir constater qu'on l'a écouté.
  const goal = profile.goal;
  const goalLine =
    goal === "comprendre" ? "Le parcours est placé en premier, comme vous l'avez demandé."
    : goal === "suivre" ? "Vos actifs suivis passent avant le reste."
    : goal === "tester" ? "Portefeuille et positions en tête."
    : "";

  return (
    <>
      <WeatherBackdrop condition={condition} enabled={animOn} />

      {/* flex-col plutôt que le flux normal : `order` n'agit que dans un
          conteneur flex ou grid, et c'est lui qui réalise la personnalisation. */}
      <div className="relative flex flex-col gap-8">
        {/* ── 1. Where you are ─────────────────────────────────────────── */}
        {/* `order-first` aussi : le parcours d'un compte neuf passe devant
            tout, mais pas devant le bonjour. À égalité, l'ordre du DOM
            tranche, et l'en-tête est écrit le premier. */}
        <Reveal className="order-first">
          <header className="flex flex-wrap items-end justify-between gap-5 pt-2">
            <div className="flex items-center gap-4">
            {/* Nimbo suit le ciel de l'accueil, qui suit les actifs suivis :
                il salue sous un ciel dégagé, reste serein quand c'est couvert,
                devient prudent quand le ciel est bas. */}
            <Nimbo
              humeur={condition === "clear" || condition === "fair" ? "salue"
                : condition === "cloudy" ? "content" : "prudent"}
              taille={72}
              className="hidden sm:inline-flex"
            />
            <div>
              {/* La ligne datée de la page de présentation : en arrivant dans
                  son espace, on lit d'abord le jour et l'état des marchés,
                  comme en tête d'un journal. C'est la signature du site. */}
              <p className="cap-dateline mb-4 text-[0.92rem]">
                <LigneDatee />
              </p>
              <Heading level={1}>
                <MotsApp texte={`${greeting}${first ? `, ${first}` : ""}.`} delai={0.4} />
              </Heading>
              <Text className="mt-2.5 max-w-[38rem]">
                {/* RÉGLÉ PAR DÉFAUT, ET DIT COMME TEL. « Espace réglé pour swing »
                    sans qu'on ait rien choisi, c'était le site qui décidait en
                    silence : deux visiteurs ne savaient ni d'où ça venait, ni
                    ce que « swing » voulait dire. */}
                {user?.trading_level == null ? "Réglé par défaut pour " : "Espace réglé pour "}
                <Link
                  href="/settings?section=trading"
                  className="underline decoration-[color:var(--cap-ink-4)] underline-offset-2 transition-colors hover:text-[color:var(--cap-ink)]"
                >
                  {style.label.fr.toLowerCase()}
                </Link>
                , horizon {style.horizon.fr.toLowerCase()}.
                {goalLine && ` ${goalLine}`}
                {user?.trading_level == null && (
                  <>
                    {" "}
                    <Link href="/settings?section=experience" className="cap-lien whitespace-nowrap">Dites-nous votre niveau</Link>
                    , le site s&apos;ajuste.
                  </>
                )}
              </Text>
              {/* Le point du matin du jour, pour ceux qui ne l'ont pas reçu
                  sur leur appareil. */}
              <PointDuMatin />
            </div>
            </div>

            {/* Au téléphone, ces trois réglages passaient avant la recherche : ils
                restent sur grand écran, les mêmes sont dans le menu et les réglages. */}
            <div className="hidden sm:block">
              <WeatherToggle
                on={animOn}
                onChange={setAnimOn}
                label={WEATHER_LABEL[condition]}
                hasData={avgChange != null}
              />
            </div>
          </header>
        </Reveal>

        {/* LE GESTE PRINCIPAL, EN GRAND : la question du site, dès l'arrivée. */}
        <Reveal delay={0.02}>
          <RechercheActif favoris={favorites} />
        </Reveal>

        {/* Après une absence : ce qui s'est passé entre-temps. */}
        <DepuisDerniereVisite />

        {/* ── 2. One thing to do ───────────────────────────────────────── */}
        <Reveal delay={0.04}>
          <NextStep intent={intent} positions={positions} favorites={favorites} money={money} equity={equity} />
        </Reveal>

        {/* Les gestes du quotidien, à portée de main dès l'arrivée. */}
        <Reveal delay={0.05}>
          <ActionsRapides />
        </Reveal>

        {/* ── 3 & 4. L'argent et la veille — dans l'ordre de l'objectif ──
            L'objectif déclaré au premier lancement réordonne réellement cette
            page. Poser la question et ne rien changer derrière, c'est le
            reproche qu'on nous faisait : « comprendre » fait remonter le
            parcours, « suivre » fait remonter les actifs suivis, « tester »
            garde le portefeuille en tête. Ce n'est pas un thème, c'est
            l'ordre dans lequel les choses arrivent sous les yeux.

            ICI, ET PAS SIX ÉCRANS PLUS BAS. Au téléphone, les 10 000 € étaient
            la première chose cherchée et la dernière trouvée : « le site cache
            l'essentiel ». L'argent vient juste après la prochaine étape. */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Reveal delay={0.06} className={goal === "suivre" ? "order-2" : "order-1"}>
            {/* CE PANNEAU LIT LE WALLET, PAS LE PORTEFEUILLE. Il s'intitulait
                « Votre portefeuille » et son lien menait à /portfolio, les
                placements réels saisis à la main, alors que le solde, le
                résultat et les positions affichés viennent tous de
                walletAPI, c'est-à-dire du compte d'entraînement.
                « Voir le détail » ouvrait donc un autre compte que celui
                qu'on venait de lire. C'est la confusion Wallet / Portefeuille
                sous sa forme la plus coûteuse : sur l'écran d'accueil, et
                sur un chiffre d'argent. */}
            <Panel
              title="Votre wallet de simulation"
              className="h-full"
              aside={
                <button
                  onClick={refresh}
                  disabled={refreshing}
                  className="-my-2 flex min-h-[44px] items-center gap-1.5 px-1 text-[0.8rem] transition-colors hover:text-[color:var(--cap-ink)] disabled:opacity-50"
                  style={{ color: "var(--cap-ink-3)" }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                  Actualiser
                </button>
              }
              action={{ label: "Ouvrir le wallet", href: "/wallet" }}
            >
              {/* LES CHIFFRES EN TUILES. Le solde et trois chiffres alignés
                  deviennent quatre tuiles qui se soulèvent au survol, avec
                  la courbe du compte et celle des positions : le geste d'un
                  tableau de bord « en verre », sur des surfaces opaques. */}
              {soldeIndisponible && !balance ? (
                <EmptyState
                  title="Le solde ne s'est pas chargé"
                  description="Le serveur n'a pas répondu. Votre compte n'a pas changé : réessayez dans un instant."
                  action={{ label: refreshing ? "Nouvel essai…" : "Réessayer", onClick: refresh }}
                />
              ) : (
                <TuilesCompte equity={equityAffichee} stats={stats} positions={positions} money={money} />
              )}

              {positions.length > 0 && (
                <div className="mt-5 border-t pt-2" style={{ borderColor: "var(--cap-line)" }}>
                  <DataList>
                    {positions.slice(0, 3).map((p) => (
                      <DataRow
                        key={p.id}
                        // Une position OUVERTE se consulte dans le wallet.
                        // Elle menait à /trading, l'écran qui sert à en
                        // ouvrir une nouvelle : cliquer sur ce qu'on possède
                        // déjà proposait d'acheter autre chose.
                        href="/wallet"
                        // Le nom, le code en second : « LVMH » se lit, « MC.PA » se décode.
                        label={p.name || p.symbol}
                        // « +0,00 % » à côté d'un actif à +3,3 % se lisait comme
                        // une contradiction : la séance de l'actif est dite ici.
                        sub={[
                          p.name ? p.symbol : null,
                          `${p.direction === "LONG" ? "Achat" : "Vente"} · ${money(p.amount)}`,
                          p.day_change_percent != null ? `séance ${p.day_change_percent >= 0 ? "+" : ""}${fr(p.day_change_percent, 1)} %` : null,
                        ].filter(Boolean).join(" · ")}
                        change={
                          p.unrealized_pnl != null && p.amount
                            ? (p.unrealized_pnl / coutEntree(p)) * 100
                            : null
                        }
                      />
                    ))}
                  </DataList>
                </div>
              )}
            </Panel>
          </Reveal>

          <Reveal delay={0.08} className={goal === "suivre" ? "order-1" : "order-2"}>
            <Panel
              title="Vos actifs"
              hint={favorites.length > 0 ? "Variation depuis la clôture précédente." : undefined}
              className="h-full"
              action={favorites.length > 0 ? { label: "Tous les favoris", href: "/favorites" } : undefined}
            >
              {favorites.length === 0 ? (
                <EmptyState
                  title="Aucun actif suivi"
                  description="Ajoutez ceux que vous voulez garder à l'œil, ils apparaîtront ici chaque jour."
                  action={{ label: "Chercher un actif", href: "/analysis" }}
                />
              ) : (
                <DataList>
                  {favorites.slice(0, 6).map((f) => (
                    <DataRow
                      key={f.symbol}
                      href={`/analysis?symbol=${encodeURIComponent(f.symbol)}`}
                      label={f.name || f.symbol}
                      // Le code, et le score vu à la dernière lecture : une
                      // raison de rouvrir l'analyse, « il était à 58 hier ».
                      sub={[
                        f.name && f.name !== f.symbol ? f.symbol : null,
                        f.lecture?.score != null ? `score ${Math.round(f.lecture.score)} ${ilYA(f.lecture.lu_le)}` : null,
                      ].filter(Boolean).join(" · ") || undefined}
                      value={formatCours(f.price, f.symbol)}
                      change={f.change}
                    />
                  ))}
                </DataList>
              )}
            </Panel>
          </Reveal>
        </div>

        {/* ── Demain, juste après la prochaine étape ─────────────────────
            Ce qui attend à la prochaine séance : annonces, plans de Nimbo
            encore ouverts sur les favoris, positions sans stop. Un visiteur
            l'a trouvé « le bloc le plus utile de la page, et le dernier » :
            il passe avant les missions. Il s'efface quand il n'a rien à dire. */}
        <Reveal delay={0.06}>
          <Demain />
        </Reveal>

        {/* La série de jours d'affilée et les missions du jour. */}
        <Aujourdhui />

        {/* LE RENDEZ-VOUS DU MATIN. Le site savait prévenir quand quelque
            chose arrivait ; rien ne donnait de raison de revenir un matin
            ordinaire. L'invitation ne vient qu'à ceux qui ont déjà quelque
            chose à suivre, et seulement si cet appareil peut la recevoir. */}
        {(favorites.length > 0 || positions.length > 0) && <NotificationsAppareil forme="matin" />}

        {/* Au troisième jour d'affilée : une place sur l'écran d'accueil. */}
        <InstallerApplication />

        {/* ── 4. Ce que la personne fait vraiment ──────────────────────────
            Mesuré sur ses trades, à côté de ses réglages. Il remonte quand
            l'objectif déclaré est de tester : c'est la question qu'elle pose. */}
        <Reveal delay={0.13} className={goal === "tester" ? "order-1" : ""}>
          <FaconDeTrader />
        </Reveal>

        {/* ── 4 bis. L'intention du jour et la semaine qui vient ─────────
            Deux panneaux que la refonte avait laissés derrière elle. Celui de
            l'intention fermait une boucle ouverte : l'accueil LISAIT déjà
            l'intention pour composer sa recommandation, mais plus aucun écran
            ne permettait de l'écrire, elle était donc toujours vide. Celui
            de la semaine affichait un briefing que le serveur continuait de
            générer chaque dimanche pour personne.

            Les deux s'effacent quand ils n'ont rien à dire : la préparation
            hebdomadaire hors de sa fenêtre, l'intention avant sa réponse si
            le serveur ne répond pas. */}
        <Reveal delay={0.14}>
          {/* L'ancien panneau « La semaine qui vient » a été remplacé par la
              préparation du week-end : ses niveaux et ses rendez-vous étaient
              écrits par un modèle de langage, sans source. */}
          <Intention />
        </Reveal>

        {/* Le site évolue encore : un nouvel inscrit sait où écrire. En
            dernier : en premier bloc, c'était la première chose lue dans un
            espace tout neuf, et ce n'est pas une bienvenue ; au milieu, il
            repoussait l'argent au sixième écran du téléphone. */}
        <AvisDeveloppement />

        {/* ── 5. Le démarrage guidé et le parcours ─────────────────────── */}
        {/* « Votre premier parcours » monte en tête tant que le compte n'a
            rien fait : le bloc qui s'appelle « premier » était le dernier de
            la page. */}
        <Reveal delay={0.16} className={goal === "comprendre" || (positions.length === 0 && (stats?.total_trades ?? 0) === 0) ? "order-first" : ""}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <ParcoursNimbo aUnePosition={positions.length > 0 || (stats?.total_trades ?? 0) > 0} />
            {/* La prochaine leçon par son nom, pas une description du
                parcours : c'est ce qu'on lit le soir pour savoir quoi faire
                en dix minutes. */}
            <ProchaineLecon aUnePosition={positions.length > 0} />
          </div>
        </Reveal>
      </div>
    </>
  );
}

/**
 * Un nombre qui va jusqu'à sa valeur au lieu d'y sauter : de zéro à
 * l'arrivée, puis de l'ancienne valeur à la nouvelle quand elle change.
 * Animations coupées ou mouvement réduit : la valeur, tout de suite.
 */
function useCompteur(cible: number, actif: boolean): number {
  const [v, setV] = useState(actif ? 0 : cible);
  const depuis = useRef(0);
  useEffect(() => {
    const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!actif || reduit) { setV(cible); depuis.current = cible; return; }
    const debut = performance.now(), a = depuis.current, duree = 1100;
    let raf = 0;
    const pas = (t: number) => {
      const k = Math.min(1, (t - debut) / duree);
      const val = a + (cible - a) * (1 - Math.pow(1 - k, 3));
      setV(val); depuis.current = val;
      if (k < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [cible, actif]);
  return v;
}

/* ── Bits ─────────────────────────────────────────────────────────────────── */


/**
 * The ambient-animation switch.
 *
 * It names the weather before offering to stop it, because a background
 * nobody can interpret is just movement. And it lives on the screen rather
 * than in a settings page three navigations away: someone who finds it
 * distracting should be able to end it the moment they notice.
 */
function WeatherToggle({
  on,
  onChange,
  label,
  hasData,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hasData: boolean;
}) {
  return (
    /* `flex-wrap` et `whitespace-nowrap` vont ensemble : sur 390 px, les deux
       boutons et la météo ne tiennent pas sur une ligne, et sans consigne le
       navigateur coupait À L'INTÉRIEUR des libellés, « Les / marchés ».
       Un libellé de bouton ne se coupe pas ; c'est la rangée qui passe à la
       ligne. */
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {on && (
        <span
          className="flex items-center gap-1.5 text-[0.82rem]"
          style={{ color: "var(--cap-ink-2)" }}
          title={
            hasData
              ? "Le ciel reflète la tendance moyenne de vos actifs suivis."
              : "Suivez des actifs pour que le ciel reflète leur tendance."
          }
        >
          <Sun className="h-3.5 w-3.5" />
          {label}
        </span>
      )}
      {/* L'ENTRÉE DIRECTE VERS LES MARCHÉS. L'accueil parlait déjà du climat
          des marchés, c'est ce que le ciel raconte, mais aucun lien ne
          menait à l'écran qui l'explique : il fallait ouvrir le menu
          « Analyser » et descendre au troisième élément. Le mettre ici le
          place à côté de la seule chose de cette page qui parle de l'état
          général, plutôt que dans un menu dédié à l'étude d'une valeur. */}
      <Link
        href="/markets"
        className="flex min-h-[44px] items-center gap-2 whitespace-nowrap px-1.5 text-[0.85rem] underline decoration-[color:var(--cap-line-strong)] underline-offset-[6px] transition-colors hover:text-[color:var(--cap-ink)] hover:decoration-[color:var(--cap-ambre)]"
        style={{ color: "var(--cap-ink-2)" }}
      >
        <Globe2 className="h-3.5 w-3.5" />
        Les marchés
      </Link>
      <button
        onClick={() => onChange(!on)}
        className="flex min-h-[44px] items-center gap-2 whitespace-nowrap px-1.5 text-[0.85rem] underline decoration-[color:var(--cap-line-strong)] underline-offset-[6px] transition-colors hover:text-[color:var(--cap-ink)] hover:decoration-[color:var(--cap-ambre)]"
        style={{ color: "var(--cap-ink-2)" }}
      >
        {on ? <CloudOff className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        {on ? "Couper les animations" : "Réactiver les animations"}
      </button>
    </div>
  );
}

/* ── The recommendation ───────────────────────────────────────────────────── */

/**
 * Exactly one suggestion, chosen from what the account actually is.
 *
 * It must be doable in one click and must change as the account changes: an
 * empty account gets "pick something to look at", one with open positions gets
 * pointed at them, an established one gets the engine's pick of the day. A
 * recommendation that says the same thing every morning stops being read by
 * the third one.
 */
/**
 * « Votre position LVMH vaut 512 € (+2,4 %), à 4,6 % au-dessus de son stop. »
 * Le nom, la valeur, et la distance au niveau qui compte, en une phrase.
 */
function etatPosition(p: Position, money: (v: number) => string): string {
  const nom = p.name || p.symbol;
  const valeur = money(valeurRendue(p) ?? p.amount);
  const pct = p.pnl_percent != null ? ` (${p.pnl_percent >= 0 ? "+" : ""}${fr(p.pnl_percent, 1)} %)` : "";
  let niveau = "";
  if (p.stop_loss != null && p.current_price) {
    const d = Math.abs((p.current_price - p.stop_loss) / p.current_price) * 100;
    const dessus = p.direction === "LONG" ? p.current_price > p.stop_loss : p.current_price < p.stop_loss;
    niveau = dessus ? `, à ${fr(d, 1)} % de son stop` : ", sous son stop";
  } else if (p.instrument !== "turbo") {
    niveau = ", sans stop";
  }
  return `Votre position ${nom} vaut ${valeur}${pct}${niveau}.`;
}

function NextStep({
  intent,
  positions,
  favorites,
  money,
  equity,
}: {
  intent: DailyIntentResult | null;
  positions: Position[];
  favorites: Favorite[];
  money: (v: number) => string;
  equity: number;
}) {
  const partEngagee = equity > 0 ? Math.min(100, Math.round((positions.reduce((a, p) => a + p.amount, 0) / equity) * 100)) : 0;
  const suggestion = useMemo(() => {
    const picked = intent?.assets?.[0];

    /* Le nom, jamais le code. « Analysez CL=F » demandait au lecteur de
       savoir que CL=F est le brut WTI, c'est-à-dire de connaître la
       nomenclature Yahoo. Le serveur rend maintenant le nom avec les favoris
       et les positions ; le code reste pour l'URL, où il est à sa place. */
    const nommer = (o: { symbol: string; name?: string }) => o.name || o.symbol;

    /* LE WEEK-END, UNE AUTRE QUESTION. « Il fait −1,47 % aujourd'hui » parle
       d'une séance qui n'existe pas : marchés fermés, la seule chose utile est
       de préparer lundi. La carte ouvre alors l'espace dédié, qui n'est
       accessible que d'ici. */
    if (weekendOuvert()) {
      const sansStop = positions.filter((p) => p.stop_loss == null && p.instrument !== "turbo").length;
      const crypto = positions.filter((p) => /-(USD|EUR)$/.test(p.symbol)).length;
      /* UNE SEULE POSITION : ON LA DÉCRIT. « Vous gardez 1 position ce
         week-end » obligeait à descendre trois écrans pour savoir si elle
         allait bien. Son nom, sa valeur, sa distance au stop, et le fait
         qu'il n'y a rien à faire tant que SON marché est fermé : le bitcoin
         cote le samedi, les devises dès le dimanche soir. */
      const seule = positions.length === 1 ? etatPosition(positions[0], money) : null;
      const cote = positions.length === 1 && estOuvert(placesDe(positions[0].symbol));
      const suite = "Votre semaine, l'agenda macro et l'actualité de vos actifs, au même endroit.";
      let corps: string;
      if (sansStop > 0 && seule) {
        corps = `${seule} Elle n'a pas de stop : c'est ce qu'il faut poser ${cote ? "maintenant, son marché est ouvert" : "avant la réouverture"}. Puis votre semaine, l'agenda macro et l'actualité de vos actifs.`;
      } else if (sansStop > 0) {
        corps = `${sansStop} de vos positions ${sansStop > 1 ? "restent" : "reste"} sans stop pendant le week-end. On commence par là, puis votre semaine, l'agenda macro et l'actualité de vos actifs.`;
      } else if (seule) {
        corps = `${seule} ${cote ? "Son marché est ouvert en ce moment." : "Rien à faire tant que son marché est fermé."} ${suite}`;
      } else if (positions.length > 0) {
        const enCrypto = crypto ? `, dont ${crypto} en crypto qui continue${crypto > 1 ? "nt" : ""} de coter` : "";
        corps = `Vous gardez ${positions.length} position${positions.length > 1 ? "s" : ""} ce week-end${enCrypto}. ${suite}`;
      } else if (favorites.length > 0) {
        corps = `Ce qu'ont fait vos ${favorites.length} actifs suivis, les annonces économiques qui arrivent et l'actualité qui les touche.`;
      } else {
        corps = "Votre semaine, les annonces économiques qui arrivent et l'actualité des marchés, pendant qu'aucune séance ne vous presse.";
      }
      return {
        eyebrow: "Le week-end",
        title: `Préparez la semaine du ${lundiAPreparer()}.`,
        body: corps,
        cta: "Ouvrir la préparation",
        href: "/semaine",
      };
    }

    if (positions.length > 0) {
      /* CELLE QUI MÉRITE LE REGARD, PAS LA PREMIÈRE DE LA LISTE.
         L'écran pointait `positions[0]`, l'ordre de création, et disait la
         même phrase tous les jours. Une position qui approche son stop et une
         position tranquille ne demandent pas la même attention.

         L'urgence se mesure : la distance au stop ou à l'objectif, en part du
         chemin parcouru depuis l'entrée. À 80 % du chemin, la question n'est
         plus « est-ce que le scénario tient » mais « qu'est-ce que je fais
         maintenant ». */
      const chemin = (p: Position) => {
        const prix = p.current_price;
        if (prix == null || !p.entry_price) return null;
        const cible = p.direction === "LONG" ? p.take_profit : p.stop_loss;
        const inverse = p.direction === "LONG" ? p.stop_loss : p.take_profit;
        const bornes = [cible, inverse].filter((v): v is number => v != null);
        if (!bornes.length) return null;
        // La borne la plus proche, et la part du trajet déjà faite vers elle.
        let meilleur: { vers: "stop" | "objectif"; part: number } | null = null;
        for (const b of bornes) {
          const total = Math.abs(b - p.entry_price);
          if (total <= 0) continue;
          const fait = Math.abs(prix - p.entry_price);
          const bonSens = (prix - p.entry_price) * (b - p.entry_price) > 0;
          if (!bonSens) continue;
          const part = Math.min(1, fait / total);
          const vers = b === p.take_profit ? "objectif" : "stop";
          if (!meilleur || part > meilleur.part) meilleur = { vers, part };
        }
        return meilleur;
      };

      const classees = positions
        .map((p) => ({ p, c: chemin(p) }))
        .sort((a, b) => (b.c?.part ?? -1) - (a.c?.part ?? -1));
      const { p, c } = classees[0];
      const pct = p.pnl_percent;

      const etat = etatPosition(p, money);
      const corps =
        c && c.part >= 0.7
          ? `${etat} Le cours a parcouru ${Math.round(c.part * 100)} % de la distance qui sépare votre entrée de votre ${c.vers}. C'est le moment de décider, pas de subir.`
          : pct != null && Math.abs(pct) >= 3
            ? `${etat} Vérifiez que le scénario tient encore, et que le stop est toujours au bon endroit.`
            : `${etat} Rien d'urgent dessus aujourd'hui. Relisez quand même le scénario d'entrée : c'est ce qui vous dira quand sortir.`;

      return {
        eyebrow: "Votre prochaine étape",
        title: `Revoyez votre position sur ${nommer(p)}.`,
        body: corps,
        cta: "Ouvrir le wallet",
        // /trading sert à OUVRIR une position. Envoyer quelqu'un y relire
        // celles qu'il a déjà lui proposait d'en acheter une autre.
        href: "/wallet",
      };
    }

    if (picked?.symbol) {
      return {
        eyebrow: "Votre prochaine étape",
        title: `Analysez ${nommer(picked)}.`,
        body: "Il vient de votre intention du jour. Regardez comment le moteur construit son scénario avant de décider quoi que ce soit.",
        cta: "Voir l'analyse",
        href: `/analysis?symbol=${encodeURIComponent(picked.symbol)}`,
      };
    }

    if (favorites.length > 0) {
      /* CELUI QUI A BOUGÉ, PAS LE PREMIER AJOUTÉ.
         « Vous le suivez déjà, voyez ce que le moteur en dit » ne donnait
         aucune raison de cliquer AUJOURD'HUI plutôt qu'hier, et désignait
         toujours le même actif. La variation du jour en donne une, et elle
         change toute seule d'un matin à l'autre. */
      const lisibles = favorites.filter((f) => !f.error && Number.isFinite(f.change));
      const bouge = [...lisibles].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
      const f = bouge ?? favorites[0];
      const v = bouge?.change;

      const corps =
        v != null && Math.abs(v) >= 1.5
          ? `Il fait ${v >= 0 ? "+" : ""}${fr(v, 2)} % aujourd'hui, le plus gros mouvement parmi vos actifs suivis. Voyez si le moteur y lit quelque chose.`
          : v != null && Math.abs(v) >= 0.4
            ? `Il fait ${v >= 0 ? "+" : ""}${fr(v, 2)} % aujourd'hui. Voyez ce que le moteur en dit, et surtout pourquoi.`
            : "Séance calme sur vos actifs suivis. C'est le bon moment pour lire une analyse sans avoir de décision à prendre dans la foulée.";

      return {
        eyebrow: "Votre prochaine étape",
        title: `Analysez ${nommer(f)}.`,
        body: corps,
        cta: "Voir l'analyse",
        href: `/analysis?symbol=${encodeURIComponent(f.symbol)}`,
      };
    }

    return {
      eyebrow: "Pour commencer",
      title: "Analysez votre premier actif.",
      body: "Choisissez une entreprise que vous connaissez. Comprendre l'analyse compte plus que le choix de l'actif.",
      cta: "Commencer",
      href: "/analysis?symbol=AAPL",
    };
  }, [intent, positions, favorites, money]);

  return (
    <section
      className="relative overflow-hidden p-6 sm:p-8"
      style={{
        borderRadius: "var(--cap-r-xl)",
        backgroundColor: "var(--cap-navy)",
        color: "#E8EDF1",
      }}
    >
      {/* Le ciel, vu de nuit : deux nuages qui passent en transparence et un
          reflet qui balaie la carte de temps en temps. Décor pur, derrière le
          texte, en CSS (AnimationsApp). */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="cap-carte-nuage absolute left-0 top-[-12%] w-[46%] opacity-[0.07]" style={{ ["--t" as string]: "52s" }}>
          <NuageImage forme={0} flou={5} style={{ width: "100%" }} />
        </div>
        <div className="cap-carte-nuage absolute left-0 bottom-[-22%] w-[34%] opacity-[0.05]" style={{ ["--t" as string]: "68s", ["--d" as string]: "-30s" }}>
          <NuageImage forme={2} retourne flou={5} style={{ width: "100%" }} />
        </div>
        <div className="cap-carte-reflet absolute inset-y-0 left-0 w-1/3"
          style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.07), transparent)" }} />
      </div>

      {/* L'ANNEAU DE L'EXPOSITION, à droite du texte : la part du capital
          qui travaille, le geste de la grande tuile d'un tableau « en verre ». */}
      <div className="relative flex items-start justify-between gap-5">
      <div className="min-w-0 flex-1">
      <div className="relative flex items-center gap-2.5">
        <span className="relative inline-flex">
          <span aria-hidden className="cap-app-onde absolute inset-0 rounded-full" style={{ boxShadow: "0 0 0 1.5px var(--cap-amber)" }} />
          <Waypoint size={11} tone="amber" />
        </span>
        <span
          data-sur-nuit className="text-[0.75rem] font-medium uppercase tracking-[0.15em]"
          style={{ color: "rgba(232,237,241,0.82)" }}
        >
          {suggestion.eyebrow}
        </span>
      </div>

      {/* Inverted on purpose: one dark block on a light page is what makes the
          single recommendation impossible to scroll past. */}
      <h2
        className="relative mt-3.5 max-w-[30rem] text-[clamp(1.35rem,2.6vw,1.9rem)] font-semibold leading-[1.15] tracking-[-0.01em]"
        style={{ fontFamily: "var(--cap-font-display)" }}
      >
        {suggestion.title}
      </h2>
      <p
        className="relative mt-3 max-w-[34rem] text-[0.92rem] leading-[1.6]"
        style={{ color: "rgba(232,237,241,0.72)" }}
      >
        {suggestion.body}
      </p>

      <div className="relative mt-6">
        <Link
          href={suggestion.href}
          // Sur le bloc de nuit, le bouton de l'identité en négatif : papier
          // clair, point ambre, flèche ambre. Plus une boîte blanche anonyme.
          className="group inline-flex h-11 items-center gap-2.5 rounded-[12px] px-5 text-[0.925rem] font-semibold transition-transform hover:-translate-y-px"
          style={{ backgroundColor: "#F6F2EA", color: "var(--cap-navy)" }}
        >
          <span aria-hidden className="h-2 w-2 rounded-full transition-transform group-hover:scale-125" style={{ backgroundColor: "var(--cap-ambre)" }} />
          {suggestion.cta}
          <ArrowRight className="cap-fleche h-4 w-4 transition-transform group-hover:translate-x-1" style={{ color: "var(--cap-amber-ink)" }} />
        </Link>
        {/* « À 4,6 % de son stop » : le mot mène à la leçon qui l'explique. */}
        {positions.length > 0 && (
          <Link href="/lecon/7" className="ml-4 inline-flex items-center gap-1.5 text-[0.85rem] underline underline-offset-[5px]"
            style={{ color: "rgba(232,237,241,0.78)", textDecorationColor: "rgba(232,237,241,0.35)" }}>
            Le stop et l&apos;objectif, expliqués en 14 min
          </Link>
        )}
      </div>
      </div>
      {positions.length > 0 && equity > 0 && (
        <>
          <div className="hidden sm:block"><Anneau pct={partEngagee} libelle="engagé" size={124} /></div>
          <div className="sm:hidden"><Anneau pct={partEngagee} libelle="engagé" size={84} /></div>
        </>
      )}
      </div>
    </section>
  );
}
