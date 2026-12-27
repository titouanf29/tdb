"use client";

import { sommeSignee } from "@/lib/typo";
import { getAssetName } from "@/lib/assetInfo";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Position } from "@/lib/api";
import { Button, LiveNum, Drawer, Heading, Num, Text } from "@/components/design-system";
import { PlanBar } from "@/components/analysis/PlanBar";
import { estOuvert, placesDe } from "@/lib/seances";
import { frResultat } from "@/lib/SettingsContext";
import { venteDe } from "@/lib/frais";
import { direTitres } from "@/lib/titres";

/**
 * La fiche d'une position — tout ce qui la concerne, en un endroit.
 *
 * La ligne de la liste ne peut montrer que trois chiffres sans devenir
 * illisible. Le reste — la distance au stop, le rapport gain/risque
 * effectif, depuis quand la position est ouverte, ce qu'elle vaut
 * maintenant — existait dans les données et n'était nulle part.
 *
 * L'ordre suit ce qu'on veut savoir dans cet ordre : où j'en suis, où ça
 * s'arrête, depuis quand, et quoi faire. Les actions sont en bas parce
 * qu'on décide après avoir lu, pas avant.
 *
 * Une règle tenue partout : aucune valeur dérivée n'est affichée quand la
 * donnée manque. Un « — » est une information ; un zéro inventé n'en est
 * pas une.
 */

function Line({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "up" | "down";
}) {
  return (
    <div className="flex items-start justify-between gap-5 py-3">
      <div className="min-w-0">
        <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
          {label}
        </span>
        {hint && (
          <span className="mt-0.5 block text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
            {hint}
          </span>
        )}
      </div>
      <div className="shrink-0 text-right">
        {typeof value === "string" || typeof value === "number" ? (
          <Num tone={tone} className="text-[1rem]">{value}</Num>
        ) : (
          value
        )}
      </div>
    </div>
  );
}

/** Un pourcentage à la française : 12.3 -> « 12,3 ». toFixed rend un point,
 *  et c'est le piège qui revient à chaque nouveau chiffre affiché. */
const pc = (v: number) =>
  Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** « il y a 3 jours », « il y a 4 h ». */
function since(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "n.d.";
  const min = ms / 60000;
  if (min < 60) return `il y a ${Math.round(min)} min`;
  const h = min / 60;
  if (h < 48) return `il y a ${Math.round(h)} h`;
  return `il y a ${Math.round(h / 24)} jours`;
}

export function PositionSheet({
  position: p,
  onClose,
  onEditLevels,
  onClosePosition,
  money,
  price: priceFmt,
}: {
  position: Position | null;
  onClose: () => void;
  onEditLevels: (p: Position) => void;
  onClosePosition: (p: Position) => void;
  /** Une somme d'argent : solde, montant engagé, résultat. Toujours au centime. */
  money: (v: number) => string;
  /** Un cours : précision adaptée à l'ordre de grandeur de l'actif. */
  price: (v: number) => string;
}) {
  if (!p) return <Drawer open={false} onClose={onClose}><span /></Drawer>;

  const long = p.direction === "LONG";
  const price = p.current_price ?? null;
  const pnl = p.unrealized_pnl ?? null;
  const pct = p.pnl_percent ?? null;
  // Le chemin du cours depuis l'entrée. Le résultat, lui, est net de frais :
  // un cours immobile s'affichait en rouge dès l'ouverture.
  const chemin = price != null ? (price - p.entry_price) * (long ? 1 : -1) : 0;

  // Distance aux niveaux, en pourcentage du cours : « le stop est à 1,2 % »
  // se compare d'un actif à l'autre, « le stop est à 4 € » non.
  const dist = (level?: number | null) =>
    level != null && price ? ((level - price) / price) * 100 : null;
  const dStop = dist(p.stop_loss);
  const dTarget = dist(p.take_profit);

  // Le rapport réellement en jeu depuis l'entrée, qui n'est pas celui que
  // l'analyse avait suggéré si les niveaux ont été modifiés depuis.
  const risk = p.stop_loss != null ? Math.abs(p.entry_price - p.stop_loss) : null;
  const reward = p.take_profit != null ? Math.abs(p.take_profit - p.entry_price) : null;
  const rr = risk && reward && risk > 0 ? reward / risk : null;

  return (
    <Drawer open onClose={onClose} title={`Position ${p.name || getAssetName(p.symbol)}`}>
      <div className="flex items-start justify-between gap-4 pr-10">
        <div className="min-w-0">
          <Heading level={3}>{p.name || getAssetName(p.symbol)}{(p.name || getAssetName(p.symbol)) !== p.symbol ? <span className="ml-2 text-[0.9375rem] font-normal" style={{ color: "var(--cap-ink-3)" }}>{p.symbol}</span> : null}</Heading>
          <Text size="caption" className="mt-1">
            {long ? "Achat" : "Vente à découvert"}
            {p.leverage > 1 ? `, levier ×${p.leverage.toLocaleString("fr-FR")}` : ""}, ouverte {since(p.created_at)}
          </Text>
        </div>
        {pnl != null && (
          <div className="shrink-0 text-right">
            {/* La fiche reste ouverte pendant les rafraîchissements — c'est
                même l'endroit où l'on garde l'œil sur une position. Le
                résultat doit donc défiler ici comme dans la liste, pas
                changer d'un coup sous le curseur. */}
            <LiveNum
              value={pnl}
              format={(v) => `${sommeSignee(v, money)}`}
              tone={pnl >= 0 ? "up" : "down"}
              className="block text-[1.3rem]"
            />
            {pct != null && (
              <LiveNum
                value={pct}
                format={frResultat}
                tone={pnl >= 0 ? "up" : "down"}
                className="block text-[0.9375rem]"
              />
            )}
          </div>
        )}
      </div>

      <div className="mt-6 cap-lignes">
        <Line label="Somme engagée" value={money(p.amount)} />
        <Line
          label="Prix d’entrée"
          value={priceFmt(p.entry_price)}
          hint={direTitres(p.symbol, p.titres) || undefined}
        />
        <Line
          label="Cours actuel"
          value={
            <LiveNum
              value={price}
              format={priceFmt}
              tone={chemin > 0 ? "up" : chemin < 0 ? "down" : "ink"}
              className="text-[1rem]"
            />
          }
          hint={price == null ? "Cours indisponible pour cet actif" : undefined}
        />
        {!!p.frais_payes && (
          <Line
            label={p.taxe ? "Frais et taxe à l’achat" : "Frais d’ouverture"}
            value={money(p.frais_payes)}
            hint={p.taxe
              ? `Dont ${money(p.taxe)} de taxe${p.taxe_rendue ? ", rendue si vous revendez aujourd’hui" : ""}. Déjà comptés dans le résultat.`
              : "Déjà comptés dans le résultat. La clôture en coûtera autant."}
          />
        )}
        <Line
          label="Valeur de la position"
          value={
            <LiveNum
              value={venteDe(p)?.recu ?? null}
              format={money}
              className="text-[1rem]"
            />
          }
          hint="Ce que vous récupérez en clôturant maintenant"
        />
      </div>

      <div className="mt-6">
        <Text size="caption">Le plan</Text>
        <div className="mt-1 cap-lignes">
          <Line
            label="Stop"
            value={p.stop_loss != null ? priceFmt(p.stop_loss) : "Aucun"}
            hint={
              p.stop_loss == null
                ? "Sans stop, rien n’arrête la perte automatiquement."
                : dStop != null
                  ? `${pc(dStop)}\u00a0% ${dStop < 0 ? "sous le" : "au-dessus du"} cours`
                  : undefined
            }
            tone={p.stop_loss != null ? "down" : undefined}
          />
          <Line
            label="Objectif"
            value={p.take_profit != null ? priceFmt(p.take_profit) : "Aucun"}
            hint={
              dTarget != null
                ? `${pc(dTarget)}\u00a0% ${dTarget > 0 ? "au-dessus du" : "sous le"} cours`
                : undefined
            }
            tone={p.take_profit != null ? "up" : undefined}
          />
          <Line
            label="Rapport gain / risque"
            value={rr != null ? `${rr.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} pour 1` : "n.d."}
            hint={
              rr == null
                ? "Il faut un stop ET un objectif pour le calculer."
                : rr < 1
                  ? "Vous risquez plus que ce que vous visez."
                  : undefined
            }
          />
        </div>
      </div>

      {/* OÙ EN EST LA POSITION, EN UNE PHRASE. Nord promettait « la fiche
          montre où en est le cours entre le stop et l'objectif, et ce que je
          ferais maintenant » ; la fiche alignait des chiffres et se taisait. */}
      {p.status !== "closed" && price != null && (
        <div className="mt-5 rounded-[var(--cap-r-md)] p-3.5" style={{ backgroundColor: "var(--cap-surface-2)" }}>
          {p.stop_loss != null && p.take_profit != null && (
            <div className="mb-3"><PlanBar stop={p.stop_loss} objectif={p.take_profit} cours={price} /></div>
          )}
          <Text size="small" tone="ink">{ouEnEst(p, dStop, dTarget)}</Text>
        </div>
      )}

      {/* Ce que le simulateur fera tout seul. Une position à stop posé se
          ferme sans intervention, et l'utilisateur doit le savoir avant de
          fermer l'onglet. */}
      {(p.stop_loss != null || p.take_profit != null) && (
        <Text size="caption" className="mt-5">
          {p.stop_loss != null && p.take_profit != null
            ? "La position se clôture d’elle-même dès que l’un des deux niveaux est atteint."
            : p.stop_loss != null
              ? "La position se clôture d’elle-même si le stop est atteint."
              : "La position se clôture d’elle-même si l’objectif est atteint."}
        </Text>
      )}

      <div className="mt-7 flex flex-wrap gap-2.5">
        <Button size="md" onClick={() => onClosePosition(p)}>Clôturer</Button>
        <Button variant="secondary" size="md" onClick={() => onEditLevels(p)}>
          Modifier les niveaux
        </Button>
      </div>

      <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
        <Link
          href={`/analysis?symbol=${encodeURIComponent(p.symbol)}`}
          className="cap-lien inline-flex min-h-[44px] items-center gap-1.5"
        >
          Revoir l’analyse de {p.name || getAssetName(p.symbol)}
          <ArrowRight className="h-5 w-5" />
        </Link>
        {/* La leçon qui explique les mots de cette fiche, à portée de main :
            une lectrice venait de la lire et cherchait le chemin inverse. */}
        <Link
          href="/lecon/7"
          className="mt-2 cap-lien inline-flex min-h-[44px] items-center gap-1.5"
        >
          Comprendre le stop et l’objectif (leçon, 14 min)
          <ArrowRight className="h-5 w-5" />
        </Link>
      </div>
    </Drawer>
  );
}

/**
 * La phrase de la fiche : la distance au stop, celle à l'objectif, et ce
 * qu'il y a à faire. Souvent : rien, et c'est dit.
 */
function phraseStop(p: Position, dStop: number | null): string | null {
  if (p.stop_loss == null) {
    return p.instrument === "turbo" ? null
      : "Sans stop, rien ne limite la perte\u00a0: «\u00a0Modifier les niveaux\u00a0» permet d’en poser un.";
  }
  if (dStop == null) return null;
  const long = p.direction === "LONG";
  const dessus = long ? dStop < 0 : dStop > 0;
  const d = Math.abs(dStop).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  if (!dessus) return "Le cours a franchi votre stop\u00a0: la position va se clôturer au prochain cours.";
  if (Math.abs(dStop) < 1) return `Le cours est à ${d}\u00a0% de votre stop\u00a0: la position est sur le point de se fermer d’elle-même, c’est le rôle du stop.`;
  return `Le cours est à ${d}\u00a0% ${long ? "au-dessus" : "en dessous"} de votre stop.`;
}

function phraseObjectif(p: Position, dTarget: number | null): string | null {
  if (p.take_profit == null) return "Sans objectif, la position ne se ferme qu’au stop ou à la main\u00a0: «\u00a0Modifier les niveaux\u00a0» permet d’en fixer un.";
  if (dTarget == null) return null;
  return `L’objectif est à ${Math.abs(dTarget).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %.`;
}

/** Ce qu'il y a à faire maintenant, à l'heure du marché de CET actif : le bitcoin cote le samedi. */
function phraseAFaire(p: Position, dStop: number | null, dTarget: number | null): string | null {
  if (p.stop_loss == null && p.instrument !== "turbo") return null; // poser un stop, et c'est déjà dit
  if (!estOuvert(placesDe(p.symbol))) return "Son marché est fermé\u00a0: rien à faire avant la réouverture.";
  const loin = dStop != null && Math.abs(dStop) >= 2 && (dTarget == null || Math.abs(dTarget) >= 2);
  return loin ? "Rien d’urgent\u00a0: laissez le plan travailler." : null;
}

function ouEnEst(p: Position, dStop: number | null, dTarget: number | null): string {
  return [phraseStop(p, dStop), phraseObjectif(p, dTarget), phraseAFaire(p, dStop, dTarget)].filter(Boolean).join(" ");
}
