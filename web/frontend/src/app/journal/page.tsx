"use client";

import type { Colonne } from "@/components/design-system";
import { SaisieNombre } from "@/components/app/SaisieNombre";
import { getAssetName } from "@/lib/assetInfo";
import { useTeinte } from "@/lib/teinte";
import { sommeSignee } from "@/lib/typo";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  journalAPI,
  type JournalEntry, type JournalEntryCreate, type JournalStats,
} from "@/lib/api";
import { fr, useSettings, convertCurrency, useFormatAssetPrice } from "@/lib/SettingsContext";
import {
  Attente, Bande, Button, EmptyState, Field, FormError, TextInput, Modal, Panel, SegmentedControl, Tableau,
  Heading, Num, Text,
} from "@/components/design-system";

/**
 * The trading journal.
 *
 * The point of this screen is the two note fields, not the numbers. What you
 * expected before entering, and what actually happened — the gap between them
 * is where the learning is, and it is the only thing a P&L column cannot tell
 * you.
 *
 * So the form asks for the plan first and the outcome second, in that order,
 * and an entry reads as two paragraphs with a result attached rather than as a
 * row of fields.
 */

type Filter = "all" | "win" | "loss";

const EMPTY: JournalEntryCreate = {
  symbol: "",
  direction: "LONG",
  pre_trade_notes: "",
  post_trade_notes: "",
};

export default function JournalPage() {
  const niveau = useTeinte()?.niveau ?? 1;
  const prix = useFormatAssetPrice();
  const { settings, eurUsd } = useSettings();

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  const [form, setForm] = useState<JournalEntryCreate>(EMPTY);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Juste après un enregistrement : l'étape suivante, au lieu d'une liste
  // qui se contente de s'allonger.
  const [apres, setApres] = useState<{ symbole: string; complet: boolean } | null>(null);

  // Arrivée depuis un ordre (« Noter mon plan au journal ») : le formulaire
  // s'ouvre avec l'actif, le sens et le prix d'entrée.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const nouveau = (q.get("nouveau") || "").toUpperCase();
    if (!nouveau) return;
    setEditing(null);
    setForm({
      ...EMPTY,
      symbol: nouveau,
      direction: q.get("sens") === "SHORT" ? "SHORT" : "LONG",
      entry_price: Number(q.get("prix")) || undefined,
    });
    setFormOpen(true);
    window.history.replaceState(null, "", "/journal");
  }, []);

  const load = useCallback(async (f: Filter) => {
    const [e, s] = await Promise.allSettled([
      journalAPI.list(f === "all" ? undefined : { result: f }),
      journalAPI.getStats(),
    ]);
    if (e.status === "fulfilled") setEntries(e.value.entries || []);
    if (s.status === "fulfilled") setStats(s.value);
  }, []);

  useEffect(() => {
    load(filter).finally(() => setLoading(false));
  }, [load, filter]);

  const money = useCallback(
    (v: number) =>
      convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
        style: "currency",
        currency: settings.currency,
        maximumFractionDigits: 2,
      }),
    [settings.currency, eurUsd]
  );

  const startCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError("");
    setFormOpen(true);
  };

  const startEdit = (e: JournalEntry) => {
    setEditing(e);
    setForm({
      symbol: e.symbol,
      direction: e.direction,
      setup: e.setup,
      entry_price: e.entry_price,
      exit_price: e.exit_price,
      result: e.result,
      pnl: e.pnl,
      risk_reward: e.risk_reward,
      pre_trade_notes: e.pre_trade_notes ?? "",
      post_trade_notes: e.post_trade_notes ?? "",
    });
    setError("");
    setFormOpen(true);
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form.symbol.trim()) return setError("Indiquez un actif.");
    setBusy(true);
    setError("");
    try {
      const payload = { ...form, symbol: form.symbol.trim().toUpperCase() };
      if (editing) await journalAPI.update(editing.id, payload);
      else await journalAPI.create(payload);
      setFormOpen(false);
      setApres({ symbole: payload.symbol, complet: !!(payload.post_trade_notes?.trim() || payload.result) });
      await load(filter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (e: JournalEntry) => {
    const before = entries;
    setEntries((l) => l.filter((x) => x.id !== e.id));
    try {
      await journalAPI.delete(e.id);
      await load(filter);
    } catch {
      setEntries(before);
    }
  };

  if (loading) return <Attente label="Chargement de votre journal" />;

  const nomDe = (e: JournalEntry) => getAssetName(e.symbol);
  const colonnes: Colonne<JournalEntry>[] = [
    { cle: "date", titre: "Date", rendu: (e) => { const d = e.exit_time ?? e.entry_time; return d ? new Date(d).toLocaleDateString("fr-FR") : "n.d."; }, valeur: (e) => new Date(e.exit_time ?? e.entry_time ?? 0).getTime() },
    { cle: "actif", titre: "Actif", rendu: (e) => <span className="font-bold">{nomDe(e)}</span>, valeur: nomDe },
    { cle: "sens", titre: "Sens", rendu: (e) => (e.direction === "LONG" ? "Achat" : "Vente"), valeur: (e) => e.direction ?? "" },
    { cle: "entree", titre: "Entrée", droite: true, rendu: (e) => (e.entry_price ? prix(e.entry_price, e.symbol) : "n.d."), valeur: (e) => e.entry_price ?? 0 },
    { cle: "sortie", titre: "Sortie", droite: true, rendu: (e) => (e.exit_price ? prix(e.exit_price, e.symbol) : "n.d."), valeur: (e) => e.exit_price ?? 0 },
    { cle: "pnl", titre: "Résultat", droite: true, rendu: (e) => (e.pnl == null ? "n.d." : <Num tone={e.pnl > 0 ? "up" : e.pnl < 0 ? "down" : "ink"}>{sommeSignee(e.pnl, money)}</Num>), valeur: (e) => e.pnl ?? 0 },
    { cle: "duree", titre: "Durée", droite: true, rendu: (e) => duree(e.entry_time, e.exit_time) || "n.d." },
    { cle: "supprimer", titre: "Supprimer", rendu: (e) => (
      <button type="button" className="cap-icone" aria-label={`Supprimer l’entrée ${e.symbol}`} onClick={(ev) => { ev.stopPropagation(); remove(e); }}><Trash2 className="h-5 w-5" /></button>
    ) },
  ];

  return (
    <>

      <Bande
        titre="Journal"
        sous={niveau === 0 ? "Ce que vous attendiez, et ce qui s’est passé." : "Ce que vous attendiez avant d’entrer, et ce qui s’est réellement passé."}
      >
        <div className="mt-5"><Button onClick={startCreate} size="md"><Plus className="h-5 w-5" />Nouvelle entrée</Button></div>
      </Bande>
      <div className="relative space-y-6">
        {apres && (
          <div role="status" className="cap-encart flex flex-col gap-4 !bg-[color:var(--cap-surface)] sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Text tone="ink" className="font-medium">Entrée {apres.symbole} enregistrée.</Text>
              <Text size="small" className="mt-1">
                {apres.complet
                  ? "Relisez-la dans une semaine\u00a0: c’est là qu’elle sert. En attendant, voyez où en sont vos positions."
                  : "Une fois la position fermée, revenez écrire ce qui s’est passé\u00a0: l’écart avec votre plan est la leçon."}
              </Text>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Button href="/wallet" size="md" variant={apres.complet ? "primary" : "secondary"}>Mes positions</Button>
              <Button href={`/analysis?symbol=${encodeURIComponent(apres.symbole)}`} size="md" variant="quiet">
                Analyser {apres.symbole}
              </Button>
            </div>
          </div>
        )}

        {stats && stats.total > 0 && (
          <Panel title="Ce que disent vos trades">
            <div className="flex flex-wrap items-end gap-x-12 gap-y-7">
              <div>
                <Num className="text-[2.25rem] font-extrabold leading-none">
                  {fr(stats.win_rate, 0)}&nbsp;%
                </Num>
                <Text size="caption" className="mt-2">
                  de réussite sur {stats.total} trade{stats.total > 1 ? "s" : ""} tranché{stats.total > 1 ? "s" : ""}
                </Text>
              </div>
              <div>
                <Num
                  tone={stats.total_pnl >= 0 ? "up" : "down"}
                  className="text-[1.5rem] font-bold leading-none"
                >
                  {sommeSignee(stats.total_pnl, money)}
                </Num>
                <Text size="caption" className="mt-2">Résultat cumulé</Text>
              </div>
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {stats.avg_rr ? fr(stats.avg_rr, 2) : "n.d."}
                </Num>
                <Text size="caption" className="mt-2">Gain visé pour 1 risqué</Text>
              </div>
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {stats.wins} / {stats.losses}
                </Num>
                <Text size="caption" className="mt-2">gagnants / perdants</Text>
              </div>
            </div>
          </Panel>
        )}

        <Panel
          title="Vos entrées"
          aside={
            <SegmentedControl
              size="sm"
              options={[
                { value: "all", label: "Toutes" },
                { value: "win", label: "Gagnantes" },
                { value: "loss", label: "Perdantes" },
              ]}
              value={filter}
              onChange={setFilter}
              aria-label="Filtre"
            />
          }
        >
          {entries.length === 0 ? (
            <EmptyState
              title="Aucune entrée"
              description="Notez une décision, même une que vous n’avez pas prise."
              action={{ label: "Nouvelle entrée", onClick: startCreate }}
            />
          ) : niveau === 2 ? (
            <Tableau colonnes={colonnes} lignes={entries} cleLigne={(e) => e.id} legende="Entrées du journal" onLigne={startEdit} />
          ) : (
            <ul className="cap-lignes">
              {entries.map((e) => (
                <EntryRow
                  key={e.id}
                  entry={e}
                  money={money}
                  onEdit={() => startEdit(e)}
                  onDelete={() => remove(e)}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Entrée de journal">
        <Heading level={3}>{editing ? `Modifier ${editing.symbol}` : "Nouvelle entrée"}</Heading>

        <form onSubmit={save} className="mt-6 space-y-4" noValidate>
          {error && <FormError>{error}</FormError>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Actif" htmlFor="j-symbol">
              <TextInput
                id="j-symbol"
                value={form.symbol}
                onChange={(v) => setForm({ ...form, symbol: v.toUpperCase() })}
                placeholder="AAPL"
                required
              />
            </Field>
            <div>
              <span className="mb-2 block font-semibold">
                Sens
              </span>
              <SegmentedControl
                options={[
                  { value: "LONG", label: "Achat" },
                  { value: "SHORT", label: "Vente" },
                ]}
                value={form.direction}
                onChange={(v) => setForm({ ...form, direction: v })}
                aria-label="Sens"
              />
            </div>
          </div>

          {/* The plan comes first, because that is the order it happened in. */}
          <Field
            label="Avant d’entrer"
            htmlFor="j-pre"
            hint="Qu’attendiez-vous, et pourquoi&nbsp;?"
          >
            <textarea
              id="j-pre"
              value={form.pre_trade_notes ?? ""}
              onChange={(ev) => setForm({ ...form, pre_trade_notes: ev.target.value })}
              rows={3}
              className="cap-champ resize-y"
              placeholder="Tendance haussière confirmée, stop sous le dernier creux…"
            />
          </Field>

          <Field
            label="Après coup"
            htmlFor="j-post"
            hint="Ce qui s’est passé, et ce que vous en retenez."
          >
            <textarea
              id="j-post"
              value={form.post_trade_notes ?? ""}
              onChange={(ev) => setForm({ ...form, post_trade_notes: ev.target.value })}
              rows={3}
              className="cap-champ resize-y"
              placeholder="Sorti trop tôt par peur, le scénario s’est réalisé ensuite…"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Entrée" htmlFor="j-in">
              <SaisieNombre id="j-in" value={form.entry_price ?? null} decimales={8}
                onChange={(n) => setForm((v) => ({ ...v, entry_price: n ?? undefined }))} />
            </Field>
            <Field label="Sortie" htmlFor="j-out">
              <SaisieNombre id="j-out" value={form.exit_price ?? null} decimales={8}
                onChange={(n) => setForm((v) => ({ ...v, exit_price: n ?? undefined }))} />
            </Field>
            <Field label="Résultat" htmlFor="j-pnl">
              <SaisieNombre id="j-pnl" value={form.pnl ?? null} decimales={2} negatif
                onChange={(n) => setForm((v) => ({ ...v, pnl: n ?? undefined }))} />
            </Field>
          </div>

          <div>
            <span className="mb-2 block font-semibold">
              Issue
            </span>
            <SegmentedControl
              options={[
                { value: "win", label: "Gagnant" },
                { value: "breakeven", label: "Neutre" },
                { value: "loss", label: "Perdant" },
              ]}
              value={form.result ?? "breakeven"}
              onChange={(v) => setForm({ ...form, result: v })}
              aria-label="Issue"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button type="submit" size="md" disabled={busy} className="flex-1">
              {busy ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter"}
            </Button>
            <Button variant="secondary" size="md" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** « 22 sept. 2026 à 14:35 » — la date telle qu'on la dit, pas un ISO. */
function dateHeure(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleString("fr-FR", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/** Combien de temps la position a été tenue — la question que pose un journal. */
function duree(debut?: string, fin?: string): string {
  if (!debut || !fin) return "";
  const ms = new Date(fin).getTime() - new Date(debut).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const j = Math.floor(h / 24);
  return h % 24 ? `${j} j ${h % 24} h` : `${j} j`;
}

/* Ce qui a fermé la position. La clôture automatique range « stop » ou
   « objectif » dans le champ setup ; le dire explicitement évite de confondre
   une sortie décidée avec une sortie subie. */
function origine(setup?: string): string {
  if (setup === "stop") return "fermé automatiquement sur le stop";
  if (setup === "objectif") return "fermé automatiquement sur l’objectif";
  return "";
}

function EntryRow({
  entry: e,
  money,
  onEdit,
  onDelete,
}: {
  entry: JournalEntry;
  money: (v: number) => string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const tone = e.result === "win" ? "up" : e.result === "loss" ? "down" : "muted";
  const label = e.result === "win" ? "Gagnant" : e.result === "loss" ? "Perdant" : "Neutre";

  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex min-h-[44px] flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold" style={{ color: "var(--cap-ink)" }}>
            {getAssetName(e.symbol)}
          </span>
          <span
            className="cap-puce"
          >
            {e.direction === "LONG" ? "Achat" : "Vente"}
          </span>
          {e.result && (
            <Num tone={tone} className="text-[0.9375rem]">
              {label}
              {e.pnl != null && `, ${sommeSignee(e.pnl, money)}`}
            </Num>
          )}
          {/* La ligne écrite à l'ouverture, pas encore fermée. */}
          {!e.result && e.setup === "ouverture" && !e.exit_time && (
            <span className="cap-puce">
              En cours
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center">
          <button
            onClick={onEdit}
            aria-label={`Modifier l’entrée ${e.symbol}`}
            className="cap-icone"
          >
            <Pencil className="h-5 w-5" />
          </button>
          <button
            onClick={onDelete}
            aria-label={`Supprimer l’entrée ${e.symbol}`}
            className="cap-icone"
          >
            <Trash2 className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* QUAND. Un journal de trading sans date n'est pas un journal : on ne
          peut ni retrouver la séance, ni relire un trade « celui de mardi »,
          ni voir combien de temps une position a été tenue. Les deux horodatages
          étaient enregistrés depuis le début, la clôture automatique écrit
          `exit_time` à la seconde où le stop est touché, et aucun écran ne
          les affichait.

          La fin d'abord : c'est elle qu'on cherche quand on relit. */}
      {(e.exit_time || e.entry_time) && (
        <Text size="caption" tone="faint" className="mt-2">
          {e.exit_time && `Clôturé le ${dateHeure(e.exit_time)}`}
          {e.exit_time && e.entry_time && ", "}
          {e.entry_time && `ouvert le ${dateHeure(e.entry_time)}`}
          {duree(e.entry_time, e.exit_time) && `, tenu ${duree(e.entry_time, e.exit_time)}`}
          {origine(e.setup) && `, ${origine(e.setup)}`}
        </Text>
      )}

      {/* The two notes, labelled, because which one you are reading matters. */}
      {(e.pre_trade_notes || e.post_trade_notes) && (
        <div className="mt-3 space-y-3">
          {e.pre_trade_notes && <Note label="Avant" text={e.pre_trade_notes} />}
          {e.post_trade_notes && <Note label="Après" text={e.post_trade_notes} />}
        </div>
      )}
    </li>
  );
}

function Note({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <span
        className="block font-semibold"
      >
        {label}
      </span>
      <Text size="small" className="mt-1 whitespace-pre-wrap">{text}</Text>
    </div>
  );
}
