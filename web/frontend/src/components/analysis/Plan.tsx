"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Analysis, Dossier } from "@/lib/api";
import { fr, frResultat, useFormatSomme } from "@/lib/SettingsContext";
import { directionLabel } from "@/lib/explain";
import { ORDRE_MINIMUM } from "@/lib/frais";
import { RISQUE } from "@/lib/risque";
import { typo } from "@/lib/typo";
import { Button, Nord, Num, Text } from "@/components/design-system";
import { MePrevenir } from "./MePrevenir";
import { PartagerAnalyse } from "./PartagerAnalyse";
import { PlanBar } from "./PlanBar";
import { deCombien, leIndice, noteDe, pctEcart, raisonSimple, revoirSimple, testes, uniteAdjectif } from "./outils";
import { partageDit, scoreDu } from "./ScoreNord";
import type { usePlan } from "./usePlan";

type LePlan = ReturnType<typeof usePlan>;
interface Commun { a: Analysis; d: Dossier | null; nom: string; cours: number; assetPrice: (v: number) => string; p: LePlan }

/** Les prix qu'on propose de surveiller : ceux que la page vient de montrer, sous le même nom. */
export function reperesDe(a: Analysis, d: Dossier | null, plan: LePlan["plan"]) {
  const { support, resistance } = testes(d);
  return [
    ...(plan ? [{ libelle: "L’objectif", prix: plan.suggested_tp }, { libelle: "Le stop", prix: plan.suggested_sl }] : []),
    resistance ? { libelle: "La résistance", prix: resistance.prix } : { libelle: "Le plus haut récent", prix: a.levels.resistance },
    support ? { libelle: "Le support", prix: support.prix } : { libelle: "Le plus bas récent", prix: a.levels.support },
  ].filter((r) => r.prix > 0);
}

export function Bit({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "up" | "down" }) {
  return (
    <div>
      <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{label}</span>
      <Num tone={tone} className="mt-0.5 block text-[1.1875rem] font-bold">{value}</Num>
    </div>
  );
}

/* ── Je débute ────────────────────────────────────────────────────────────── */

/**
 * Le plan en mots de tous les jours, ou pourquoi il n'y en a pas. Une vente à découvert n'est pas proposée ici : le
 * reste du site ne la montre pas non plus à quelqu'un qui débute.
 */
export function PlanSimple({ a, cours, assetPrice, p }: Commun) {
  const somme = useFormatSomme();
  const { plan, propose, vente, taille, perte, blocage } = p;
  const oui = propose && !vente && !!plan;
  const achat = `/espace/actif/${encodeURIComponent(a.symbol)}/ordre`;
  return (
    <div className="mt-7 rounded-[22px] p-5 max-sm:-mx-2 sm:p-6" style={{ backgroundColor: "var(--cap-surface-2)" }}>
      <div className="flex items-start gap-4">
        <Nord humeur={oui ? "cap" : "reflechit"} taille={88} className="-my-2 -ml-2 max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.3125rem]">{oui ? "Un plan possible, pour vous entraîner" : "Pas de plan pour le moment"}</h3>
          <Text tone="ink" className="mt-1.5">
            {oui
              ? "Si le prix monte jusqu’au prix visé, vous gagnez. S’il baisse trop, vous sortez, et la perte s’arrête là."
              : propose ? "Les signaux vont plutôt vers la baisse." : raisonSimple(blocage ?? "")}
            {!oui && a.nimbo?.revoir ? ` ${revoirSimple(a.nimbo.revoir)}` : ""}
          </Text>
        </div>
      </div>
      {oui && plan && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
            <Bit label="Prix visé" value={assetPrice(plan.suggested_tp)} tone="up" />
            <Bit label="Sortie si ça baisse trop" value={assetPrice(plan.suggested_sl)} tone="down" />
            {taille?.position != null && <Bit label="Somme placée" value={somme(taille.position)} />}
            {perte != null && <Bit label="Perte dans ce cas" value={somme(perte)} tone="down" />}
          </div>
          <div className="mt-4"><PlanBar stop={plan.suggested_sl} objectif={plan.suggested_tp} cours={cours} /></div>
        </>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button href={achat} size="lg" variant={oui ? "primary" : "secondary"} className="w-full sm:w-auto">
          {oui ? "Acheter" : "Acheter quand même"}
          <ArrowRight className="cap-fleche h-5 w-5" />
        </Button>
        <Text size="caption">En argent fictif&nbsp;: vous décidez, et vous voyez ce que ça donne.</Text>
      </div>
    </div>
  );
}

/* ── J'ai les bases ───────────────────────────────────────────────────────── */

/**
 * Les vérifications du moteur, puis le plan. Quand elles ne passent pas toutes, le plan n'est qu'un exemple replié : le
 * montrer à égalité revenait à proposer un ordre que la même page dit perdant.
 */
export function Verifications({ a, d, nom, cours, assetPrice, p, avertissements, onPasserEnSwing }: Commun & {
  avertissements: string[];
  onPasserEnSwing?: () => void;
}) {
  const { plan, blocage, propose, vente, ouverte } = p;
  const intraday = !!blocage?.startsWith("Intraday"), ton = directionLabel(a).tone, score = scoreDu(d);
  return (
    <div className="cap-creux mt-7 rounded-[22px] p-4 max-sm:-mx-2 sm:p-6" style={{ backgroundColor: "var(--cap-surface-2)" }}>
      <div className="flex items-start gap-4">
        <Nord humeur={propose ? "cap" : ton === "neutral" ? "reflechit" : "prudent"} taille={88} className="nord-explique -my-2 -ml-2 max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.3125rem]">
            {propose ? `Toutes les vérifications passent, ${vente ? "à la vente" : "à l’achat"}.` : intraday ? "Pas de plan sur quelques heures." : "Les vérifications ne passent pas toutes."}
          </h3>
          <Text className="mt-1.5" tone="ink">
            <Raison a={a} cours={cours} assetPrice={assetPrice} p={p} />
            {intraday && onPasserEnSwing && <> <button type="button" onClick={onPasserEnSwing} className="cap-lien inline">Passer en bougies d’un jour</button></>}
          </Text>
          {!propose && !intraday && a.nimbo?.revoir && <Text size="small" className="mt-1.5">{typo(a.nimbo.revoir.texte)}</Text>}
          {avertissements.length > 0 && (
            <ul className="mt-2 space-y-1">
              {avertissements.map((t) => <li key={t} className="flex gap-2.5"><span aria-hidden className="font-bold" style={{ color: "var(--braise)" }}>!</span><Text size="small" as="span">{typo(t)}</Text></li>)}
            </ul>
          )}
          {ouverte && <DejaOuverte p={p} nom={nom} assetPrice={assetPrice} />}
        </div>
      </div>

      {propose && plan ? (
        <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
          <h3 className="mb-3 text-[1.1875rem]">Le plan calculé</h3>
          <Chiffres cours={cours} assetPrice={assetPrice} p={p} />
          {(a.correlation_positions?.proches.length ?? 0) > 0 && <MemePari c={a.correlation_positions!} vente={vente} />}
          <RendezVousDuPlan a={a} />
          <Ordre p={p} />
        </div>
      ) : plan && (
        <details className="mt-4 border-t pt-2" style={{ borderColor: "var(--cap-line)" }}>
          <summary className="cap-lien min-h-[44px] cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden">Voir un plan d’exemple</summary>
          <h3 className="mb-1 mt-2 text-[1.1875rem]">{vente ? "Exemple de vente à découvert" : "Exemple d’achat"}</h3>
          <Text size="small" className="mb-3">
            {vente ? "Une vente à découvert gagne quand le prix baisse, et perd quand il monte\u00a0: le stop est donc au-dessus du prix." : "Pour voir comment se place un ordre. Le moteur, lui, ne le propose pas."}
          </Text>
          <Chiffres cours={cours} assetPrice={assetPrice} p={p} />
          <Ordre p={p} />
        </details>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-1 border-t pt-3" style={{ borderColor: "var(--cap-line)" }}>
        <MePrevenir symbol={a.symbol} nom={nom} cours={cours} assetPrice={assetPrice} reperes={reperesDe(a, d, plan)} />
        <PartagerAnalyse symbol={a.symbol} nom={nom} score={score ? null : noteDe(a)} verdict={score ? partageDit(score) : verdictDit(p)} />
      </div>
    </div>
  );
}

export const verdictDit = (p: LePlan) => (p.propose ? (p.vente ? "Vérifications passées, à la vente" : "Vérifications passées, à l’achat") : "Vérifications non passées");

/** Pourquoi oui, pourquoi non : une ou deux phrases, avec les chiffres de cet actif. */
function Raison({ a, cours, assetPrice, p }: { a: Analysis; cours: number; assetPrice: (v: number) => string; p: LePlan }) {
  const somme = useFormatSomme();
  const { plan, blocage, propose, vente, pct, niveau, taille, frais } = p;
  const ton = directionLabel(a).tone, note = noteDe(a), portes = a.portes;

  if (propose && plan) {
    const phrases = [`Vous risquez 1 pour viser ${fr(plan.risk_reward, 1)}.`];
    // Un achat contre la tendance, dit comme tel : la note peut porter un achat avant qu'elle ne se retourne.
    if (vente ? ton !== "down" : ton !== "up") phrases.push(vente ? "C’est une vente sur un essoufflement\u00a0: la tendance n’est pas encore baissière." : "C’est un achat de rebond\u00a0: la tendance n’est pas encore haussière.");
    if (plan.obstacle && !plan.tp_capped_at_level && plan.tp_structure != null) phrases.push(`Le ${vente ? "plus bas" : "plus haut"} récent (${assetPrice(plan.tp_structure)}) est sur la route, l’objectif vise au-delà.`);
    if (a.seuil_achat?.abaisse) phrases.push(`La note du scanner est sous 60\u00a0: avec un risque ${RISQUE[niveau].label.toLowerCase()}, le moteur retient les achats dès ${a.seuil_achat.valeur}.`);
    if (taille?.plafonnee) phrases.push("Votre solde limite la taille\u00a0: elle prend tout votre argent disponible.");
    if (taille?.tropPetit) phrases.push(`Votre solde est trop petit pour un risque de ${fr(pct, Number.isInteger(pct) ? 0 : 1)}\u00a0%${frais.fixe > 0 ? ` avec des frais de ${somme(frais.fixe)} par ordre` : ""}\u00a0: l’ordre ferait moins de ${ORDRE_MINIMUM}\u00a0€.`);
    return <>{phrases.join(" ")}</>;
  }
  if (blocage?.startsWith("Intraday")) return <>Sur quelques minutes ou quelques heures, les frais mangent le gain&nbsp;: rejoués sur 40 actifs, les signaux n’y gagnaient rien. Sur plusieurs jours, ils ont gagné.</>;

  // Le signal seul passerait, mais la tendance de fond ou le marché le ramène au neutre. Les deux nombres font toujours la note.
  const seuil = a.seuil_achat?.valeur ?? 60;
  if (portes && blocage?.startsWith("Verdict neutre") && portes.score_avant >= seuil && a.score.total < seuil && (portes.unite_superieure < 0 || portes.contexte < 0)) {
    const avant = Math.round(portes.score_avant), ctx = a.market_context;
    const raisons = [
      portes.unite_superieure < 0 && a.higher_timeframe?.interval ? `la tendance ${uniteAdjectif(a.higher_timeframe.interval)} est baissière` : null,
      portes.contexte < 0 && ctx ? (ctx.regime === "BEAR" ? `son marché (${leIndice(ctx.benchmark)}) baisse` : `il fait moins bien que son marché (${leIndice(ctx.benchmark)})`) : null,
    ].filter(Boolean).join(", et ");
    return <>Pour le scanner, le signal seul serait à {avant} sur 100, mais {raisons}&nbsp;: il retire {avant - note} points.</>;
  }
  // Un bon signal, mais l'objectif bute tout près : dire l'endroit plutôt que la règle.
  if (plan && (plan.tp_capped_at_level || plan.obstacle) && blocage?.startsWith("Rapport gain/risque")) {
    const marge = Math.abs((plan.tp_structure ?? plan.suggested_tp) - cours), risque = Math.abs(cours - plan.suggested_sl);
    return <>Le signal du scanner est bon ({note} sur 100), mais le {vente ? "plus bas" : "plus haut"} des dernières bougies est tout près ({assetPrice(vente ? a.levels.support : a.levels.resistance)})&nbsp;: {pctEcart(marge, cours)} de gain possible pour {pctEcart(risque, cours)} de perte.</>;
  }
  // La mesure complète (« −0,16 R sur 4 000 ventes ») est dans les chiffres ; ici, la phrase se lit d'une traite.
  return <>{blocage ? `${typo(blocage.replace(/\s*\([^)]*\bR\b[^)]*\)/g, "").replace(/\.\s*$/, ""))}.` : "Le moteur ne voit pas de plan assez net."}</>;
}

function Chiffres({ cours, assetPrice, p }: { cours: number; assetPrice: (v: number) => string; p: LePlan }) {
  const somme = useFormatSomme();
  const { plan, taille, perte, part } = p;
  if (!plan) return null;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
        <Bit label="Stop" value={assetPrice(plan.suggested_sl)} tone="down" />
        <Bit label="Objectif" value={assetPrice(plan.suggested_tp)} tone="up" />
        <Bit label="Gain visé pour 1 risqué" value={fr(plan.risk_reward, 1)} />
        {taille?.position != null && <Bit label="Taille de position" value={somme(taille.position)} />}
        {perte != null && <Bit label={`Perte au stop (${fr(part, Number.isInteger(part) ? 0 : 1)}\u00a0%)`} value={somme(perte)} tone="down" />}
      </div>
      <div className="mt-4"><PlanBar stop={plan.suggested_sl} objectif={plan.suggested_tp} cours={cours} /></div>
    </>
  );
}

function Ordre({ p }: { p: LePlan }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2" data-visite="analyse-position">
      <Button href={p.href} size="lg" variant={p.propose ? "primary" : "secondary"} className="w-full sm:w-auto">
        {p.propose ? "Préparer cet ordre" : "Essayer cet exemple"} <ArrowRight className="cap-fleche h-5 w-5" />
      </Button>
      <Text size="caption">Argent fictif. L’ordre s’ouvre déjà rempli, vous changez ce que vous voulez.</Text>
    </div>
  );
}

/** « Rien de net » se lit autrement quand on porte déjà une position sur cet actif. */
export function DejaOuverte({ p, nom, assetPrice }: { p: LePlan; nom: string; assetPrice: (v: number) => string }) {
  const o = p.ouverte, sl = p.plan?.suggested_sl;
  if (!o) return null;
  const compare = o.stop_loss != null && sl ? ` (${o.stop_loss > sl ? "au-dessus" : o.stop_loss < sl ? "en dessous" : "au niveau"} du stop calculé, ${assetPrice(sl)})` : "";
  return (
    <Text size="small" tone="ink" className="mt-2">
      Vous avez déjà une position {o.direction === "LONG" ? "à l’achat" : "à la vente"} sur {nom}
      {o.pnl_percent != null ? ` (${frResultat(o.pnl_percent)} depuis l’entrée)` : ""}
      {o.stop_loss != null ? `, stop à ${assetPrice(o.stop_loss)}` : ", sans stop"}{compare}.{" "}
      <Link href="/wallet" className="cap-lien">La revoir</Link>
    </Text>
  );
}

/* ── Ce qui entoure le plan ───────────────────────────────────────────────── */

const quandRelatif = (dans: number, longue: string) => (dans === 0 ? "aujourd’hui" : dans === 1 ? "demain" : dans < 8 ? `dans ${dans} jours` : `le ${longue}`);

/** Les annonces qui tombent avant l'échéance du plan. Mesuré (_evenements.py) : pas pire en moyenne, mais des écarts plus grands. */
export function RendezVousDuPlan({ a, className = "mt-4" }: { a: Analysis; className?: string }) {
  const ev = a.evenements_plan;
  if (!ev || (!ev.resultats && !ev.macro.length)) return null;
  const l = [
    ...(ev.resultats ? [`Résultats de l’entreprise ${quandRelatif(ev.resultats.dans_jours, ev.resultats.date_longue)}\u00a0: le prix peut ouvrir loin de la veille, au-delà du stop.`] : []),
    ...ev.macro.map((m) => `Décision de ${m.banque === "FED" ? "la Fed" : "la BCE"} ${quandRelatif(m.dans_jours, m.date_longue)}\u00a0: le prix peut bouger fort ce jour-là.`),
  ];
  return (
    <div className={className}>
      <p className="font-semibold">Pendant ce trade</p>
      <ul className="mt-1 space-y-1">{l.map((t) => <li key={t}><Text size="small">{t}</Text></li>)}</ul>
    </div>
  );
}

/** Les positions déjà ouvertes qui bougent avec celle-ci : corrélation sur 90 séances au-dessus de 0,7. */
export function MemePari({ c, vente, className = "mt-4" }: { c: NonNullable<Analysis["correlation_positions"]>; vente: boolean; className?: string }) {
  const n = c.proches.length;
  return (
    <div className={className}>
      <p className="font-semibold">Déjà dans votre portefeuille</p>
      <Text size="small" className="mt-1">
        {n === 1 ? "Une de vos positions bouge" : `${n} de vos positions bougent`} presque comme celle-ci&nbsp;:{" "}
        {c.proches.slice(0, 4).map((x, i) => (
          <span key={x.symbol}>
            {i > 0 && ", "}
            <Link href={`/analysis?symbol=${encodeURIComponent(x.symbol)}`} className="cap-lien">{x.nom || x.symbol}</Link> ({x.direction === "SHORT" ? "vente, " : ""}corrélation {fr(x.correlation, 2)})
          </span>
        ))}
        . {vente ? "Vendre" : "Acheter"} celle-ci renforce le même pari&nbsp;: les stops risquent de sauter ensemble.
      </Text>
    </div>
  );
}

/** Dix points plutôt qu'un pourcentage : « 2 sur 10 » se retient. */
export function DixAchats({ p }: { p: NonNullable<Analysis["probabilites"]> }) {
  const { objectif, stop, echeance } = p.sur_dix, gain = Math.round(p.echeance_en_gain * 10);
  const l = [...Array(objectif).fill("var(--cap-up)"), ...Array(stop).fill("var(--cap-down)"), ...Array(echeance).fill("var(--cap-ink-4)")];
  return (
    <div className="mt-4">
      <p className="font-semibold">Sur 10 achats comparables, tous actifs confondus</p>
      <div className="mt-2 flex gap-1.5" role="img" aria-label={`${objectif} objectifs atteints, ${stop} stops touchés, ${echeance} sorties à l’échéance, sur dix achats`}>
        {l.map((c, i) => <span key={i} className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: c }} />)}
      </div>
      <Text size="small" tone="ink" className="mt-2.5">
        <strong style={{ color: "var(--cap-up)" }}>{objectif}</strong> ont atteint l’objectif (en {p.duree_objectif_seances} séances environ),{" "}
        <strong style={{ color: "var(--cap-down)" }}>{stop}</strong> ont touché le stop
        {echeance > 0 && <>, <strong>{echeance}</strong> sont sortis au bout de {p.echeance_seances} séances ({gain} fois sur 10 en gain)</>}.
      </Text>
      <Text size="caption" className="mt-1">
        Mesuré sur {p.n.toLocaleString("fr-FR")} achats du moteur, {p.actifs} actifs, horizon {p.libelle}, frais compris. <Link href="/nimbo" className="cap-lien">Et depuis le lancement&nbsp;?</Link>
      </Text>
    </div>
  );
}

/** « en bougies d'un jour » : la note ne se lit jamais sans son unité. */
export const enBougies = (a: Analysis) => `en bougies ${deCombien(a.timeframe)}`;
