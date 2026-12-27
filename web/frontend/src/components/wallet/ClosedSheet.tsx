"use client";

import { sommeSignee, typo } from "@/lib/typo";
import { getAssetName } from "@/lib/assetInfo";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { journalAPI, type JournalEntry, type Position } from "@/lib/api";
import { fr, frResultat } from "@/lib/SettingsContext";
import { coutEntree } from "@/lib/frais";
import { duree, lireLigne, reunir, separer } from "@/lib/journal";
import { leMoment } from "@/lib/quand";
import { direTitres } from "@/lib/titres";
import { Mots } from "@/components/journal/Lignes";
import { Button, Drawer, FormError, Heading, Num, Text } from "@/components/design-system";

/**
 * La fiche d'un trade terminé.
 *
 * Les positions ouvertes avaient la leur ; les trades passés n'avaient rien.
 * Or c'est sur eux qu'on apprend : une position ouverte pose la question
 * « qu'est-ce que je fais maintenant », un trade clôturé pose la seule qui
 * fasse progresser — « qu'est-ce que j'ai fait, et est-ce que je le referais ».
 *
 * La fiche répond aux deux moitiés de cette question :
 *
 *   – LES FAITS, que la mémoire déforme en premier : entrée, sortie, durée,
 *     plan initial, et par quoi la position s'est fermée ;
 *   – LE JOURNAL : les mots de la personne d'un côté, le constat du site de
 *     l'autre. Le site remplit une ligne à chaque vente ; ce n'est pas une
 *     note tant qu'elle n'y a rien mis.
 *
 * Quand elle n'a rien écrit, elle le fait ici, sans changer de page. Un trade
 * sans un mot est une leçon perdue, et c'est le seul endroit où on s'en rend
 * compte.
 */

function quand(iso?: string | null): string {
  if (!iso) return "n.d.";
  return Number.isFinite(new Date(iso).getTime()) ? leMoment(iso) : "n.d.";
}

function Line({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-5 py-3">
      <div className="min-w-0">
        <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{label}</span>
        {hint && (
          <span className="mt-0.5 block text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{hint}</span>
        )}
      </div>
      <div className="shrink-0 text-right">
        {typeof value === "string" ? <Num className="text-[1rem]">{value}</Num> : value}
      </div>
    </div>
  );
}

export function ClosedSheet({
  position: p,
  onClose,
  money,
  price,
}: {
  position: Position | null;
  onClose: () => void;
  money: (v: number) => string;
  price: (v: number) => string;
}) {
  const [note, setNote] = useState<JournalEntry | null>(null);
  const [cherche, setCherche] = useState(false);

  /* La ligne du journal porte l'heure d'entrée de sa position : deux achats du
     même actif vendus ensemble ont chacun la leur. Une vente en deux fois en
     a deux : la plus proche de cette sortie. */
  useEffect(() => {
    if (!p) { setNote(null); return; }
    let vivant = true;
    setCherche(true);
    setNote(null);
    journalAPI.list({ symbol: p.symbol })
      .then((d) => {
        if (!vivant) return;
        const ferme = p.closed_at ? new Date(p.closed_at).getTime() : null;
        const ecart = (e: JournalEntry) => (e.exit_time && ferme ? Math.abs(new Date(e.exit_time).getTime() - ferme) : NaN);
        const proches = (d.entries || []).filter((e) => ecart(e) < 10 * 60 * 1000).sort((a, b) => ecart(a) - ecart(b));
        setNote(proches.find((e) => e.entry_time === p.created_at) ?? proches[0] ?? null);
      })
      .catch(() => { if (vivant) setNote(null); })
      .finally(() => { if (vivant) setCherche(false); });
    return () => { vivant = false; };
  }, [p]);

  if (!p) return <Drawer open={false} onClose={onClose}><span /></Drawer>;

  const long = p.direction === "LONG";
  const pnl = p.realized_pnl ?? null;
  const gain = (pnl ?? 0) > 0;
  const pct = pnl != null && p.amount ? (pnl / coutEntree(p)) * 100 : null;

  const risk = p.stop_loss != null ? Math.abs(p.entry_price - p.stop_loss) : null;
  const reward = p.take_profit != null ? Math.abs(p.take_profit - p.entry_price) : null;
  const rr = risk && reward && risk > 0 ? reward / risk : null;

  // Par quoi ça s'est terminé. On ne le déduit que d'une coïncidence exacte
  // avec un niveau : un trade clôturé à la main tout près du stop n'est pas
  // un stop touché, et l'affirmer serait réécrire l'histoire.
  const auStop = p.stop_loss != null && p.exit_price != null
    && Math.abs(p.exit_price - p.stop_loss) < Math.max(1e-8, Math.abs(p.stop_loss) * 1e-6);
  const aObjectif = p.take_profit != null && p.exit_price != null
    && Math.abs(p.exit_price - p.take_profit) < Math.max(1e-8, Math.abs(p.take_profit) * 1e-6);

  const { mots, constats } = lireLigne(note ?? {}), raisons = note?.raisons ?? [], ecrit = raisons.length + mots.length > 0;

  return (
    <Drawer open onClose={onClose} title={`Trade ${p.name || getAssetName(p.symbol)}`}>
      <div className="flex items-start justify-between gap-4 pr-10">
        <div className="min-w-0">
          <Heading level={3}>{p.name || getAssetName(p.symbol)}{(p.name || getAssetName(p.symbol)) !== p.symbol ? <span className="ml-2 text-[0.9375rem] font-normal" style={{ color: "var(--cap-ink-3)" }}>{p.symbol}</span> : null}</Heading>
          <Text size="caption" className="mt-1">
            {long ? "Achat" : "Vente à découvert"}
            {p.leverage > 1 ? `, levier ×${p.leverage}` : ""}, clôturé {quand(p.closed_at)}
          </Text>
        </div>
        {pnl != null && (
          <div className="shrink-0 text-right">
            <Num tone={gain ? "up" : pnl < 0 ? "down" : "ink"} className="block text-[1.3rem]">
              {sommeSignee(pnl, money)}
            </Num>
            {pct != null && (
              <Num tone={gain ? "up" : pnl < 0 ? "down" : "ink"} className="block text-[0.9375rem]">
                {frResultat(pct)}
              </Num>
            )}
          </div>
        )}
      </div>

      {(auStop || aObjectif) && (
        <div
          className="mt-5 rounded-[18px] px-3.5 py-2.5"
          style={{ backgroundColor: "var(--cap-surface-2)" }}
        >
          <Text size="small" as="span">
            {auStop
              ? "Fermée automatiquement sur le stop, la perte s’est arrêtée où vous l’aviez décidée."
              : "Fermée automatiquement sur l’objectif, le plan est allé au bout."}
          </Text>
        </div>
      )}

      <div className="mt-6 cap-lignes">
        <Line label="Somme engagée" value={money(p.amount)} />
        <Line
          label="Prix d’entrée"
          value={price(p.entry_price)}
          hint={[direTitres(p.symbol, p.titres), quand(p.created_at)].filter(Boolean).join(", ")}
        />
        <Line
          label="Prix de sortie"
          value={p.exit_price != null ? price(p.exit_price) : "n.d."}
          hint={`Position tenue ${duree(p.created_at, p.closed_at) || "n.d."}`}
        />
        {!!p.frais_payes && (
          <Line label="Frais" value={money(p.frais_payes)} hint="Ouverture et clôture, déjà comptés dans le résultat" />
        )}
      </div>

      <div className="mt-6">
        <Text size="caption">Le plan que vous aviez posé</Text>
        <div className="mt-1 cap-lignes">
          <Line label="Stop" value={p.stop_loss != null ? price(p.stop_loss) : "Aucun"}
                hint={p.stop_loss == null ? "Rien n’arrêtait la perte automatiquement." : undefined} />
          <Line label="Objectif" value={p.take_profit != null ? price(p.take_profit) : "Aucun"} />
          {rr != null && <Line label="Rapport gain / risque" value={`${fr(rr, 2)} pour 1`} hint={rr < 1 ? "Vous risquiez plus que vous ne visiez." : undefined} />}
        </div>
      </div>

      {/* Ses mots d'abord. C'est eux qui transforment une ligne d'historique en
          quelque chose dont on apprend. */}
      <div className="mt-7 border-t pt-5" style={{ borderColor: "var(--cap-line)" }}>
        <Heading level={4}>Votre journal</Heading>
        {cherche ? (
          <Text size="caption" className="mt-2.5">Recherche de la note…</Text>
        ) : (
          <>
            {raisons.map((n) => <Mots key={n.id} texte={n.t} />)}
            {mots.length > 0 && <Mots texte={mots.join("\n")} />}
            {!ecrit && <NoterIci key={p.id} p={p} note={note} onNote={setNote} />}
            {constats.length > 0 && (
              <div className="mt-4 space-y-2 rounded-[18px] p-3.5" style={{ backgroundColor: "var(--cap-surface-2)" }}>
                <p className="font-semibold">Ce que dit ce trade</p>
                {constats.map((c) => <Text key={c} size="small">{typo(c)}</Text>)}
              </div>
            )}
            {ecrit && (
              <Button variant="secondary" size="md" href="/journal" className="mt-4">
                Ouvrir le journal
                <ArrowRight className="h-5 w-5" />
              </Button>
            )}
          </>
        )}
      </div>

      <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
        <Link
          href={`/analysis?symbol=${encodeURIComponent(p.symbol)}`}
          className="cap-lien inline-flex min-h-[44px] items-center gap-1.5"
        >
          Où en est {p.name || getAssetName(p.symbol)} aujourd’hui
          <ArrowRight className="h-5 w-5" />
        </Link>
      </div>
    </Drawer>
  );
}

/** Rien d'écrit encore : deux lignes suffisent, et elles s'écrivent ici. */
function NoterIci({ p, note, onNote }: Readonly<{ p: Position; note: JournalEntry | null; onNote: (e: JournalEntry) => void }>) {
  const [texte, setTexte] = useState("");
  const [part, setPart] = useState(false);
  const [rate, setRate] = useState("");
  const garder = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (part) return;
    if (!texte.trim()) return setRate("Écrivez un mot d’abord.");
    setPart(true);
    setRate("");
    const pnl = p.realized_pnl ?? undefined, gagne = (pnl ?? 0) > 0 ? "win" as const : (pnl ?? 0) < 0 ? "loss" as const : "breakeven" as const;
    try {
      onNote(note
        ? { ...note, ...(await journalAPI.update(note.id, { post_trade_notes: reunir(separer(note), "", texte).post_trade_notes })) }
        : await journalAPI.create({
          symbol: p.symbol, direction: p.direction, entry_time: p.created_at, exit_time: p.closed_at ?? undefined,
          entry_price: p.entry_price, exit_price: p.exit_price ?? undefined, quantity: p.quantity,
          result: pnl == null ? undefined : gagne, pnl, post_trade_notes: texte.trim(),
        }));
    } catch (err) {
      setRate(err instanceof Error ? err.message : "Votre note n’est pas partie. Réessayez.");
    } finally {
      setPart(false);
    }
  };
  return (
    <form onSubmit={garder} className="mt-3" noValidate>
      <label htmlFor="trade-note" className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
        Pourquoi ce trade, et le referiez-vous&nbsp;?
      </label>
      <textarea id="trade-note" value={texte} onChange={(e) => setTexte(e.target.value)} rows={2} className="cap-champ mt-2 resize-y" />
      {rate && <div className="mt-3"><FormError>{rate}</FormError></div>}
      <Button type="submit" size="md" disabled={part} className="mt-3">Noter</Button>
    </form>
  );
}
