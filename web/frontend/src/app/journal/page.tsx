"use client";

import type { Colonne } from "@/components/design-system";
import { SaisieNombre } from "@/components/app/SaisieNombre";
import { getAssetName } from "@/lib/assetInfo";
import { duree, enCours, instantDe, lireLigne, reunir, separer } from "@/lib/journal";
import { leMoment } from "@/lib/quand";
import { useTeinte } from "@/lib/teinte";
import { sommeSignee, typo } from "@/lib/typo";
import { LignePhrase, LigneTrade, Mots } from "@/components/journal/Lignes";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  journalAPI,
  type JournalEntry, type JournalEntryCreate, type JournalStats, type NoteJournal,
} from "@/lib/api";
import { fr, tonSigne, useSettings, convertCurrency, useFormatAssetPrice } from "@/lib/SettingsContext";
import {
  Attente, Bande, Button, EmptyState, Field, FormError, TextInput, Modal, Panel, SegmentedControl, Tableau,
  Heading, Num, Text,
} from "@/components/design-system";

/**
 * Le journal. Un seul : les achats et les ventes s'y écrivent tout seuls, et les phrases de la personne s'y rangent
 * avec l'achat dont elles parlent. Ses mots passent devant les chiffres, car un résultat ne dit pas ce que l'on pensait.
 *
 * Trois versions : pour qui débute, l'actif, la somme et ses mots ; avec les bases, le détail de chaque trade et ce qu'il
 * dit ; pour qui trade déjà, un tableau.
 */

type Filter = "all" | "win" | "loss";
/** Une ligne de la page : un trade, ou une phrase qui ne parle d'aucun. */
type Ligne = { cle: string; t: number; e?: JournalEntry; n?: NoteJournal };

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
  const [notes, setNotes] = useState<NoteJournal[]>([]);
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
  const [lue, setLue] = useState<NoteJournal | null>(null);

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
    if (e.status === "fulfilled") { setEntries(e.value.entries || []); setNotes(e.value.notes || []); }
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
    const { avant, apres } = separer(e);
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
      pre_trade_notes: avant,
      post_trade_notes: apres,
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
      const notes = reunir(separer(editing ?? {}), form.pre_trade_notes, form.post_trade_notes);
      const payload = { ...form, ...notes, symbol: form.symbol.trim().toUpperCase() };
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

  // Une phrase retirée l'est partout où elle se lit : une vente partielle a deux lignes, avec la même raison.
  const oterNote = async (n: NoteJournal) => {
    const avant = [entries, notes] as const, sans = (l?: NoteJournal[]) => l?.filter((x) => x.id !== n.id);
    setEntries((l) => l.map((e) => ({ ...e, raisons: sans(e.raisons) })));
    setNotes((l) => sans(l) ?? []);
    try {
      await journalAPI.oterNote(n.id);
    } catch {
      setEntries(avant[0]);
      setNotes(avant[1]);
    }
  };

  // Vendu en deux fois, un achat a deux lignes avec la même raison : elle ne se lit qu'une fois, sur la ligne de l'achat.
  const lignes = useMemo<Ligne[]>(() => {
    const chez = new Map<number, number>();
    for (const e of entries) for (const n of e.raisons ?? []) chez.set(n.id, Math.min(e.id, chez.get(n.id) ?? e.id));
    return [
      ...entries.map((e) => ({ cle: `e${e.id}`, t: instantDe(e), e: { ...e, raisons: e.raisons?.filter((n) => chez.get(n.id) === e.id) } })),
      ...notes.map((n) => ({ cle: `n${n.id}`, t: n.j, n })),
    ].sort((a, b) => b.t - a.t);
  }, [entries, notes]);

  if (loading) return <Attente label="Chargement de votre journal" />;

  const simple = niveau === 0;
  const chiffre = (v: number | undefined, e?: JournalEntry) => (!e ? "" : v ? prix(v, e.symbol) : "n.d.");
  const motsDe = ({ e, n }: Ligne) => (e ? [...(e.raisons ?? []).map((x) => x.t), ...lireLigne(e).mots].join(" ") : n?.t ?? "");
  const colonnes: Colonne<Ligne>[] = [
    { cle: "date", titre: "Date", rendu: (l) => (l.t ? new Date(l.t).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "n.d."), valeur: (l) => l.t },
    { cle: "actif", titre: "Actif", rendu: (l) => <span className="font-bold">{l.e ? getAssetName(l.e.symbol) : l.n?.q}</span>, valeur: (l) => (l.e ? getAssetName(l.e.symbol) : l.n?.q || null) },
    { cle: "sens", titre: "Sens", large: true, rendu: (l) => (l.e ? (l.e.direction === "LONG" ? "Achat" : "Vente") : ""), valeur: (l) => l.e?.direction },
    { cle: "entree", titre: "Entrée", droite: true, large: true, rendu: (l) => chiffre(l.e?.entry_price, l.e), valeur: (l) => l.e?.entry_price },
    { cle: "sortie", titre: "Sortie", droite: true, large: true, rendu: (l) => (enCours(l.e) ? "" : chiffre(l.e?.exit_price, l.e)), valeur: (l) => l.e?.exit_price },
    { cle: "pnl", titre: "Résultat", droite: true, rendu: ({ e }) => (!e ? "" : enCours(e) ? "en cours" : e.pnl == null ? "n.d." : <Num tone={e.pnl > 0 ? "up" : e.pnl < 0 ? "down" : "ink"}>{sommeSignee(e.pnl, money)}</Num>), valeur: (l) => l.e?.pnl },
    { cle: "duree", titre: "Durée", droite: true, large: true, rendu: ({ e }) => (e && !enCours(e) ? duree(e.entry_time, e.exit_time) || "n.d." : "") },
    { cle: "note", titre: "Note", rendu: (l) => <span className="block max-w-[min(46vw,280px)] truncate">{motsDe(l)}</span> },
    { cle: "supprimer", titre: "Supprimer", muette: true, large: true, rendu: ({ e, n }) => (
      <button type="button" className="cap-icone" aria-label={`Supprimer ${e ? `la ligne ${getAssetName(e.symbol)}` : "cette phrase"}`}
        onClick={(ev) => { ev.stopPropagation(); if (e) remove(e); else if (n) oterNote(n); }}><Trash2 className="h-5 w-5" /></button>
    ) },
  ];

  return (
    <>
      <Bande
        titre="Journal"
        serree={niveau === 2}
        sous={niveau === 2 ? undefined : simple ? "Vos achats, vos ventes, et vos mots à vous." : "Ce que vous attendiez avant d’entrer, et ce qui s’est réellement passé."}
      >
        {!simple && <div className="mt-5"><Button onClick={startCreate} size="md"><Plus className="h-5 w-5" />Nouvelle entrée</Button></div>}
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

        {!simple && stats && stats.total > 0 && (
          <Panel title="Ce que disent vos trades">
            <div className="grid grid-cols-2 items-start gap-x-6 gap-y-5 sm:flex sm:items-end sm:flex-wrap sm:gap-x-12">
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {fr(stats.win_rate, 0)}&nbsp;%
                </Num>
                <Text size="caption" className="mt-2">
                  de réussite sur {stats.total} trade{stats.total > 1 ? "s" : ""} tranché{stats.total > 1 ? "s" : ""}
                </Text>
              </div>
              <div>
                <Num
                  tone={tonSigne(stats.total_pnl)}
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
          title={simple ? undefined : "Vos lignes"}
          aside={!simple && (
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
          )}
        >
          <Noter discret={!simple} onNote={(n) => { setFilter("all"); setNotes((l) => [n, ...l]); }} />
          {lignes.length === 0 ? (
            <EmptyState
              title="Rien encore"
              description={filter === "all" ? "Chaque achat et chaque vente s’écrivent ici tout seuls. Ajoutez-y une phrase quand vous voulez." : "Aucune ligne de ce côté pour l’instant."}
              action={filter === "all" ? { label: "Voir les marchés", href: "/espace/marches" } : undefined}
            />
          ) : niveau === 2 ? (
            <Tableau className="mt-4" colonnes={colonnes} lignes={lignes} cleLigne={(l) => l.cle} legende="Lignes du journal" onLigne={(l) => (l.e ? startEdit(l.e) : setLue(l.n ?? null))} />
          ) : (
            <ul className="cap-lignes mt-6">
              {lignes.map(({ cle, e, n }) => (e ? (
                <LigneTrade key={cle} e={e} simple={simple} money={money} prix={prix} onEdit={() => startEdit(e)} onDelete={() => remove(e)} onOter={oterNote} />
              ) : n && <LignePhrase key={cle} note={n} onOter={() => oterNote(n)} />))}
            </ul>
          )}
        </Panel>
      </div>

      <Modal open={!!lue} onClose={() => setLue(null)} title="Phrase du journal">
        {lue && (
          <>
            <Heading level={3}>{lue.q || "Votre phrase"}</Heading>
            <div className="mt-3"><Mots texte={lue.t} quand={leMoment(lue.j)} /></div>
            <Button variant="secondary" size="md" className="mt-6" onClick={() => { oterNote(lue); setLue(null); }}>Retirer</Button>
          </>
        )}
      </Modal>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Entrée de journal">
        <Heading level={3}>{editing ? getAssetName(editing.symbol) : "Nouvelle entrée"}</Heading>
        {editing?.raisons?.map((n) => <Mots key={n.id} texte={n.t} />)}
        {editing && lireLigne(editing).constats.map((c) => <Text key={c} size="small" className="mt-3">{typo(c)}</Text>)}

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

          {/* Le plan d'abord : c'est l'ordre dans lequel les choses se sont passées. */}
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

/** Une phrase, une touche : le journal se remplit plus souvent qu'avec un formulaire. */
function Noter({ onNote, discret }: Readonly<{ onNote: (n: NoteJournal) => void; discret: boolean }>) {
  const [t, setT] = useState("");
  const [part, setPart] = useState(false);
  const [rate, setRate] = useState("");
  const envoyer = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!t.trim() || part) return;
    setPart(true);
    setRate("");
    try {
      onNote((await journalAPI.noter(t.trim())).note);
      setT("");
    } catch (err) {
      setRate(err instanceof Error ? err.message : "Votre phrase n’est pas partie. Réessayez.");
    } finally {
      setPart(false);
    }
  };
  return (
    <form onSubmit={envoyer} noValidate>
      <label htmlFor="j-phrase" className="sr-only">Une phrase sur aujourd’hui</label>
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1"><TextInput id="j-phrase" value={t} onChange={setT} placeholder="Écrire une phrase" /></div>
        <Button type="submit" size="md" variant={discret ? "secondary" : "primary"} disabled={part} className="shrink-0">Noter</Button>
      </div>
      {rate && <div className="mt-3"><FormError>{rate}</FormError></div>}
    </form>
  );
}
