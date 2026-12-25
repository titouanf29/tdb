"use client";

import type { Colonne } from "@/components/design-system";
import { useTeinte } from "@/lib/teinte";
import { sommeSignee } from "@/lib/typo";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAssetName } from "@/lib/assetInfo";
import { lireNombre, ecrireNombre, lireDate, dureeDetention } from "@/lib/saisie";
import { ListeSuggestions, useAssetSuggestions } from "@/components/app/assetSearch";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  portfolioAPI,
  type CreatePositionData, type PortfolioSummary, type RealPosition,
} from "@/lib/api";
import { fr, useSettings, convertCurrency } from "@/lib/SettingsContext";
import {
  Attente, Bande, Button, EmptyState, Field, FormError, TextInput, Modal, Panel, SegmentedControl, Tableau,
  Heading, Num, Text,
} from "@/components/design-system";

/**
 * The real portfolio — positions actually held at a broker.
 *
 * Distinct from the Wallet, which is the paper-trading account. This one is a
 * record the user keeps themselves, so the screen's job is bookkeeping rather
 * than execution: enter what you hold, see what it is worth, close it when you
 * sell.
 *
 * Three panels in the order the question is asked: what is it worth, what is
 * open, what is finished. The previous version put the create form, the
 * allocation chart, the summary tiles and both lists on one screen at once —
 * 1 385 lines in which the most common action, "how am I doing", competed with
 * a data-entry form.
 */

type Tab = "open" | "closed";

const EMPTY_FORM: CreatePositionData = {
  symbol: "",
  position_type: "long",
  quantity: 0,
  entry_price: 0,
  entry_date: new Date().toISOString().slice(0, 10),
  leverage: 1,
};

/** « +47,0 % » en vert, « −3,2 % » en rouge : la couleur suit le signe, pas la place dans le classement. */
function pctSigne(v: number): string { return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v), 1)}\u00a0%`; }
function tonPct(v: number): "up" | "down" | "ink" { return v > 0 ? "up" : v < 0 ? "down" : "ink"; }

type SaisieLue = { symbole: string; quantite: number; prix: number; date: string } | { erreur: string };

/** Les champs du formulaire, lus à la française, ou le premier problème en clair. */
function lireSaisie(x: { symbole: string; choisi: string | null; qteTexte: string; prixTexte: string; dateTexte: string }): SaisieLue {
  const tape = x.symbole.trim();
  if (!tape) return { erreur: "Indiquez l’actif\u00a0: son nom ou son code." };
  // Un nom tapé sans choisir dans la liste : la première proposition.
  // Un code s'écrit en capitales (AI.PA) ; des minuscules disent un nom (Air Liquide).
  const codeProbable = /^[A-Z0-9.^=-]{1,15}$/.test(tape);
  const symbole = codeProbable ? tape.toUpperCase() : (x.choisi ?? "");
  if (!symbole) return { erreur: `Choisissez «\u00a0${tape}\u00a0» dans la liste, ou tapez son code (AI.PA pour Air Liquide).` };
  const quantite = lireNombre(x.qteTexte);
  if (quantite == null || quantite <= 0) return { erreur: "La quantité\u00a0: un nombre plus grand que zéro, par exemple 60 ou 2,5." };
  const prix = lireNombre(x.prixTexte);
  if (prix == null || prix <= 0) return { erreur: "Le prix d’achat\u00a0: un nombre plus grand que zéro, avec une virgule ou un point, par exemple 131,50." };
  const date = lireDate(x.dateTexte);
  if (!date) return { erreur: "La date d’achat\u00a0: choisissez-la dans le calendrier, ou écrivez-la comme 20/03/2020." };
  if (date > new Date().toISOString().slice(0, 10)) return { erreur: "La date d’achat ne peut pas être dans le futur." };
  return { symbole, quantite, prix, date };
}

/** Le résultat d'une ligne, ouverte (cours du moment) ou fermée (prix de sortie). */
function resultatDe(p: RealPosition): { pnl: number | null; pct: number | null } {
  if (p.status === "open") return { pnl: p.unrealized_pnl ?? null, pct: p.pnl_percent ?? null };
  if (p.exit_price == null) return { pnl: null, pct: null };
  const sens = p.position_type === "long" ? 1 : -1;
  const ecart = (p.exit_price - p.entry_price) * sens;
  return { pnl: ecart * p.quantity, pct: p.entry_price ? (ecart / p.entry_price) * 100 : null };
}

export default function PortfolioPage() {
  const niveau = useTeinte()?.niveau ?? 1;
  const { settings, eurUsd } = useSettings();

  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [open, setOpen] = useState<RealPosition[]>([]);
  const [closed, setClosed] = useState<RealPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("open");

  const [form, setForm] = useState<CreatePositionData>(EMPTY_FORM);
  // Les champs chiffrés et la date se saisissent en texte, à la française
  // (« 131,50 », « 20/03/2020 »), et ne sont lus qu'à l'enregistrement.
  const [qteTexte, setQteTexte] = useState("");
  const [prixTexte, setPrixTexte] = useState("");
  const [dateTexte, setDateTexte] = useState(EMPTY_FORM.entry_date);
  const sugg = useAssetSuggestions(form.symbol);
  const [editing, setEditing] = useState<RealPosition | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [closingPos, setClosingPos] = useState<RealPosition | null>(null);
  const [exitPrice, setExitPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [s, o, c] = await Promise.allSettled([
      portfolioAPI.getSummary(),
      portfolioAPI.getPositions("open"),
      portfolioAPI.getPositions("closed"),
    ]);
    if (s.status === "fulfilled") setSummary(s.value);
    if (o.status === "fulfilled") setOpen(o.value.positions || []);
    if (c.status === "fulfilled") setClosed(c.value.positions || []);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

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
    setForm(EMPTY_FORM);
    setQteTexte(""); setPrixTexte(""); setDateTexte(EMPTY_FORM.entry_date);
    setError("");
    setFormOpen(true);
  };

  const startEdit = (p: RealPosition) => {
    setEditing(p);
    setForm({
      symbol: p.symbol,
      position_type: p.position_type,
      quantity: p.quantity,
      entry_price: p.entry_price,
      entry_date: p.entry_date?.slice(0, 10) ?? EMPTY_FORM.entry_date,
      leverage: p.leverage ?? 1,
      broker: p.broker,
      notes: p.notes,
    });
    sugg.poser(p.symbol);
    setQteTexte(ecrireNombre(p.quantity));
    setPrixTexte(ecrireNombre(p.entry_price));
    setDateTexte(p.entry_date?.slice(0, 10) ?? EMPTY_FORM.entry_date);
    setError("");
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const lu = lireSaisie({ symbole: form.symbol, choisi: sugg.choisi?.symbol ?? null, qteTexte, prixTexte, dateTexte });
    if ("erreur" in lu) return setError(lu.erreur);

    setBusy(true);
    setError("");
    try {
      const payload = { ...form, symbol: lu.symbole, quantity: lu.quantite, entry_price: lu.prix, entry_date: lu.date };
      if (editing) await portfolioAPI.updatePosition(editing.id, payload);
      else await portfolioAPI.createPosition(payload);
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const close = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingPos) return;
    const px = Number(exitPrice);
    if (!px || px <= 0) return setError("Indiquez le prix de sortie.");
    setBusy(true);
    setError("");
    try {
      await portfolioAPI.closePosition(closingPos.id, px);
      setClosingPos(null);
      setExitPrice("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clôture impossible.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: RealPosition) => {
    // Optimistic, with rollback. Deleting a line the user can see is safe to
    // show immediately; getting it wrong puts the line back.
    const before = { open, closed };
    setOpen((l) => l.filter((x) => x.id !== p.id));
    setClosed((l) => l.filter((x) => x.id !== p.id));
    try {
      await portfolioAPI.deletePosition(p.id);
      await load();
    } catch {
      setOpen(before.open);
      setClosed(before.closed);
    }
  };

  const avgChange = useMemo(() => {
    if (open.length === 0) return null;
    return open.reduce((a, p) => a + (p.pnl_percent ?? 0), 0) / open.length;
  }, [open]);

  if (loading) return <Attente label="Chargement de votre portefeuille" />;

  const list = tab === "open" ? open : closed;

  const colonnes: Colonne<RealPosition>[] = [
    { cle: "actif", titre: "Actif", rendu: (p) => <Link href={`/analysis?symbol=${encodeURIComponent(p.symbol)}`} className="inline-flex min-h-[44px] items-center font-bold hover:underline">{getAssetName(p.symbol)}</Link>, valeur: (p) => getAssetName(p.symbol) },
    { cle: "sens", titre: "Sens", rendu: (p) => (p.position_type === "long" ? "Achat" : "Vente"), valeur: (p) => p.position_type },
    { cle: "qte", titre: "Quantité", droite: true, rendu: (p) => p.quantity.toLocaleString("fr-FR", { maximumFractionDigits: 6 }), valeur: (p) => p.quantity },
    { cle: "entree", titre: "Entrée", droite: true, rendu: (p) => money(p.entry_price), valeur: (p) => p.entry_price },
    { cle: "cours", titre: tab === "open" ? "Cours" : "Sortie", droite: true, rendu: (p) => { const v = tab === "open" ? p.current_price : p.exit_price; return v == null ? "n.d." : money(v); }, valeur: (p) => (tab === "open" ? p.current_price : p.exit_price) ?? 0 },
    { cle: "pnl", titre: "Résultat", droite: true, rendu: (p) => { const { pnl } = resultatDe(p); return pnl == null ? "n.d." : <Num tone={tonPct(pnl)}>{sommeSignee(pnl, money)}</Num>; }, valeur: (p) => resultatDe(p).pnl ?? 0 },
    { cle: "pct", titre: "%", droite: true, rendu: (p) => { const { pct } = resultatDe(p); return pct == null ? "n.d." : <Num tone={tonPct(pct)}>{pctSigne(pct)}</Num>; }, valeur: (p) => resultatDe(p).pct ?? 0 },
    { cle: "courtier", titre: "Courtier", rendu: (p) => p.broker || "n.d.", valeur: (p) => p.broker ?? "" },
    { cle: "gestes", titre: "Gestes", rendu: (p) => (
      <span className="flex">
        {p.status === "open" && <button type="button" className="cap-lien min-h-[44px] pr-2" onClick={() => { setClosingPos(p); setExitPrice(String(p.current_price ?? "")); setError(""); }}>Clôturer</button>}
        <button type="button" className="cap-icone" aria-label={`Modifier ${p.symbol}`} onClick={() => startEdit(p)}><Pencil className="h-5 w-5" /></button>
        <button type="button" className="cap-icone" aria-label={`Supprimer ${p.symbol}`} onClick={() => remove(p)}><Trash2 className="h-5 w-5" /></button>
      </span>
    ) },
  ];

  return (
    <>

      <Bande titre="Placements hors du site" sous="Un registre de ce que vous détenez chez votre courtier. Rien n’est exécuté ici.">
        <div className="mt-5"><Button onClick={startCreate} size="md"><Plus className="h-5 w-5" />Ajouter une position</Button></div>
      </Bande>
      <div className="relative space-y-6">
        {summary && (
          <Panel title="Où ça en est">
            <div className="flex flex-wrap items-end gap-x-12 gap-y-7">
              <div>
                <Num className="text-[clamp(2.25rem,4vw,3rem)] font-extrabold leading-none">
                  {money(summary.total_current_value)}
                </Num>
                <Text size="caption" className="mt-2">Valeur actuelle</Text>
              </div>
              <div>
                <Num
                  tone={tonPct(summary.unrealized_pnl)}
                  className="text-[1.5rem] font-bold leading-none"
                >
                  {sommeSignee(summary.unrealized_pnl, money)}
                </Num>
                <Text size="caption" className="mt-2">
                  Latent, {pctSigne(summary.unrealized_pnl_pct)}
                </Text>
              </div>
              <div>
                <Num
                  tone={tonPct(summary.realized_pnl)}
                  className="text-[1.5rem] font-bold leading-none"
                >
                  {sommeSignee(summary.realized_pnl, money)}
                </Num>
                <Text size="caption" className="mt-2">Réalisé</Text>
              </div>
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {money(summary.total_invested)}
                </Num>
                <Text size="caption" className="mt-2">Investi</Text>
              </div>
            </div>

            {/* Meilleure et moins bonne n'ont de sens qu'à partir de deux lignes :
                avec une seule, la même apparaissait des deux côtés. */}
            {open.length >= 2 && (summary.best_position || summary.worst_position) && (
              <div
                className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t pt-5"
                style={{ borderColor: "var(--cap-line)" }}
              >
                {summary.best_position && (
                  <Text size="small" as="span">
                    Meilleure&nbsp;: <strong style={{ color: "var(--cap-ink)" }}>{getAssetName(summary.best_position.symbol)}</strong>{" "}
                    <Num tone={tonPct(summary.best_position.pnl_percent)}>{pctSigne(summary.best_position.pnl_percent)}</Num>
                  </Text>
                )}
                {summary.worst_position && (
                  <Text size="small" as="span">
                    Moins bonne&nbsp;: <strong style={{ color: "var(--cap-ink)" }}>{getAssetName(summary.worst_position.symbol)}</strong>{" "}
                    <Num tone={tonPct(summary.worst_position.pnl_percent)}>{pctSigne(summary.worst_position.pnl_percent)}</Num>
                  </Text>
                )}
              </div>
            )}
          </Panel>
        )}

        <Panel
          title="Vos positions"
          aside={
            <SegmentedControl
              size="sm"
              options={[
                { value: "open", label: `Ouvertes${open.length ? ` (${open.length})` : ""}` },
                { value: "closed", label: `Fermées${closed.length ? ` (${closed.length})` : ""}` },
              ]}
              value={tab}
              onChange={setTab}
              aria-label="Statut"
            />
          }
        >
          {list.length === 0 ? (
            <EmptyState
              title={tab === "open" ? "Aucune position ouverte" : "Aucune position fermée"}
              description={
                tab === "open"
                  ? "Ajoutez ce que vous détenez pour suivre sa valeur et sa performance."
                  : "Les positions que vous clôturez apparaîtront ici avec leur résultat."
              }
              action={tab === "open" ? { label: "Ajouter une position", onClick: startCreate } : undefined}
            />
          ) : niveau === 2 ? (
            <Tableau colonnes={colonnes} lignes={list} cleLigne={(p) => p.id} legende="Placements hors du site" />
          ) : (
            <ul className="cap-lignes">
              {list.map((p) => (
                <PositionRow
                  key={p.id}
                  position={p}
                  money={money}
                  onEdit={() => startEdit(p)}
                  onClose={() => { setClosingPos(p); setExitPrice(String(p.current_price ?? "")); setError(""); }}
                  onDelete={() => remove(p)}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ── Create / edit ──────────────────────────────────────────────── */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Position">
        <Heading level={3}>{editing ? `Modifier ${editing.symbol}` : "Ajouter une position"}</Heading>
        <Text size="small" className="mt-2">
          Ce que vous avez acheté, à quel prix, et quand.
        </Text>

        <form onSubmit={save} className="mt-6 space-y-4" noValidate>
          {error && <FormError>{error}</FormError>}

          {/* PAR SON NOM, COMME LA RECHERCHE DU BANDEAU. « Air Liquide » n'était
              pas reconnu ici alors que le reste du site le trouve. */}
          <Field label="Actif" htmlFor="pf-symbol" hint="Son nom ou son code&nbsp;: Air Liquide, AI.PA.">
            <div className="relative" onKeyDown={sugg.touche}>
              <TextInput
                id="pf-symbol"
                value={form.symbol}
                onChange={(v) => setForm({ ...form, symbol: v })}
                placeholder="Air Liquide"
                autoComplete="off"
                required
              />
              {sugg.ouvert && (
                <ListeSuggestions
                  hits={sugg.hits} actif={sugg.actif} cherche={sugg.cherche} requete={form.symbol}
                  onSurvol={sugg.setActif}
                  onChoisir={(sym) => { sugg.poser(sym); setForm({ ...form, symbol: sym }); }}
                  className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden"
                />
              )}
            </div>
          </Field>

          <div>
            <span className="mb-2 block font-semibold">
              Sens
            </span>
            <SegmentedControl
              options={[
                { value: "long", label: "Achat" },
                { value: "short", label: "Vente" },
              ]}
              value={form.position_type}
              onChange={(v) => setForm({ ...form, position_type: v })}
              aria-label="Sens"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quantité" htmlFor="pf-qty">
              <TextInput
                id="pf-qty"
                value={qteTexte}
                onChange={setQteTexte}
                placeholder="60"
                inputMode="decimal"
                required
              />
            </Field>
            <Field label="Prix d’entrée" htmlFor="pf-entry">
              <TextInput
                id="pf-entry"
                value={prixTexte}
                onChange={setPrixTexte}
                placeholder="131,50"
                inputMode="decimal"
                required
              />
            </Field>
          </div>

          <Field label="Date d’achat" htmlFor="pf-date" hint="Le calendrier, ou au clavier&nbsp;: 20/03/2020.">
            <TextInput
              id="pf-date"
              type="date"
              value={lireDate(dateTexte) ?? dateTexte}
              onChange={setDateTexte}
              max={new Date().toISOString().slice(0, 10)}
            />
          </Field>

          <Field label="Courtier" htmlFor="pf-broker" hint="Facultatif.">
            <TextInput
              id="pf-broker"
              value={form.broker ?? ""}
              onChange={(v) => setForm({ ...form, broker: v })}
              placeholder="Trade Republic"
            />
          </Field>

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

      {/* ── Close ──────────────────────────────────────────────────────── */}
      <Modal open={!!closingPos} onClose={() => setClosingPos(null)} title="Clôturer">
        <Heading level={3}>Clôturer {closingPos?.symbol}</Heading>
        <Text size="small" className="mt-2">
          À quel prix avez-vous vendu&nbsp;? Le résultat sera calculé à partir de là.
        </Text>

        <form onSubmit={close} className="mt-6 space-y-4" noValidate>
          {error && <FormError>{error}</FormError>}
          <Field label="Prix de sortie" htmlFor="pf-exit">
            <TextInput
              id="pf-exit"
              value={exitPrice}
              onChange={setExitPrice}
              placeholder="0.00"
              required
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" size="md" disabled={busy} className="flex-1">
              {busy ? "Clôture…" : "Clôturer"}
            </Button>
            <Button variant="secondary" size="md" onClick={() => setClosingPos(null)}>
              Annuler
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function PositionRow({
  position: p,
  money,
  onEdit,
  onClose,
  onDelete,
}: {
  position: RealPosition;
  money: (v: number) => string;
  onEdit: () => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const isOpen = p.status === "open";
  const { pnl, pct } = resultatDe(p);

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/analysis?symbol=${encodeURIComponent(p.symbol)}`}
              className="inline-flex min-h-[44px] items-center text-[1.125rem] font-bold hover:underline"
            >
              {/* Le nom d'abord : « Air Liquide » se lit, « AI.PA » se décode. */}
              {getAssetName(p.symbol)}
            </Link>
            {getAssetName(p.symbol) !== p.symbol && (
              <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{p.symbol}</span>
            )}
            <span
              className="cap-puce"
            >
              {p.position_type === "long" ? "Achat" : "Vente"}
            </span>
          </div>
          <Text size="caption" className="mt-1">
            {p.quantity} × {money(p.entry_price)}
            {p.broker ? `, ${p.broker}` : ""}
            {p.days_held != null ? `, depuis ${dureeDetention(p.days_held)}` : ""}
          </Text>
        </div>

        <div className="flex items-center gap-x-5 gap-y-2 max-sm:w-full max-sm:flex-wrap">
          <div className="max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:items-baseline max-sm:gap-x-3 sm:text-right">
            {isOpen && p.current_price != null && (
              <Num className="block text-[1rem]">{money(p.current_price)}</Num>
            )}
            {!isOpen && p.exit_price != null && (
              <Num className="block text-[1rem]">{money(p.exit_price)}</Num>
            )}
            {pnl != null && (
              <Num tone={pnl >= 0 ? "up" : "down"} className="mt-0.5 block text-[0.9375rem]">
                {sommeSignee(pnl, money)}
                {pct != null && `, ${pctSigne(pct)}`}
              </Num>
            )}
          </div>

          <div className="flex items-center gap-1">
            {isOpen && (
              <Button variant="secondary" size="sm" onClick={onClose}>
                Clôturer
              </Button>
            )}
            <button
              onClick={onEdit}
              aria-label={`Modifier ${p.symbol}`}
              className="cap-icone"
            >
              <Pencil className="h-5 w-5" />
            </button>
            <button
              onClick={onDelete}
              aria-label={`Supprimer ${p.symbol}`}
              className="cap-icone"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
