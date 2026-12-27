"use client";

import { sommeSignee, typo } from "@/lib/typo";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { getAssetName } from "@/lib/assetInfo";
import { lireLigne, reunir, separer } from "@/lib/journal";
import { journalAPI } from "@/lib/api";
import type { JournalDraft } from "@/lib/journalDraft";
import { Button, FormError, Nord, Drawer, Heading, Num, Text } from "@/components/design-system";

/**
 * Le moment où l'on a quelque chose à écrire.
 *
 * Il arrive une fois par trade et dure trente secondes : juste après la
 * clôture, pendant qu'on sait encore pourquoi on est entré. Passé ce
 * moment-là, on ne s'en souvient plus, et le journal reste vide — c'est ce
 * qui lui arrivait ici.
 *
 * Deux choix : ajouter un mot, ou passer. La ligne du journal existe déjà,
 * remplie de tout ce que le site sait ; ce que l'utilisateur ajoute est la
 * seule chose qu'il est le seul à connaître.
 *
 * Le conseil est affiché AVANT le formulaire et séparément, parce qu'il se
 * lit même par quelqu'un qui va cliquer « Plus tard ». C'est le seul retour
 * que le site donne sur une décision passée ; le perdre dans un champ de
 * texte reviendrait à ne pas le donner.
 */
export function JournalPrompt({
  draft,
  onClose,
  formatMoney,
}: {
  draft: JournalDraft | null;
  onClose: () => void;
  formatMoney: (v: number) => string;
}) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Le brouillon change à chaque clôture : le champ doit suivre, pas garder
  // les notes du trade précédent.
  useEffect(() => {
    if (draft) {
      setNotes(separer(draft).apres);
      setSaved(false);
      setError("");
    }
  }, [draft]);

  if (!draft) return <Drawer open={false} onClose={onClose}><span /></Drawer>;

  const win = draft.pnl > 0;
  const aGarder = reunir(separer(draft), "", notes).post_trade_notes;

  const save = async () => {
    if (!lireLigne({ post_trade_notes: notes }).mots.length)
      return setError("Rien d’écrit pour l’instant. Le trade, lui, est déjà dans votre journal.");
    setBusy(true);
    setError("");
    try {
      // La clôture a déjà écrit la ligne : la note la complète. Sans ligne
      // (réponse sans identifiant), on la crée comme avant.
      if (draft.journal_entry_id) {
        await journalAPI.update(draft.journal_entry_id, { post_trade_notes: aGarder });
        setSaved(true);
        return;
      }
      await journalAPI.create({
        symbol: draft.symbol,
        direction: draft.direction,
        timeframe: draft.timeframe,
        entry_time: draft.entry_time,
        exit_time: draft.exit_time,
        entry_price: draft.entry_price,
        exit_price: draft.exit_price,
        quantity: draft.quantity,
        risk_reward: draft.risk_reward ?? undefined,
        result: draft.result,
        pnl: draft.pnl,
        pre_trade_notes: draft.pre_trade_notes,
        post_trade_notes: aGarder,
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={draft.partielle ? "Vendu en partie" : "Position clôturée"}>
      <div className="flex items-start justify-between gap-4 pr-10">
        <div className="min-w-0">
          <Heading level={3}>{getAssetName(draft.symbol)}</Heading>
          <Text size="caption" className="mt-1">
            {draft.partielle
              ? "Une partie est clôturée. Le reste garde ses niveaux."
              : <>{draft.direction === "LONG" ? "Achat clôturé" : "Vente à découvert clôturée"}</>}
          </Text>
        </div>
        <Num tone={win ? "up" : draft.pnl < 0 ? "down" : "ink"} className="shrink-0 text-[1.3rem]">
          {sommeSignee(draft.pnl, formatMoney)}
        </Num>
      </div>

      {/* Le retour sur le trade. Visible sans rien cliquer. */}
      <div
        className="mt-6 rounded-[18px] p-4"
        style={{ backgroundColor: "var(--cap-surface-2)" }}
      >
        {/* Nord commente : il fête un gain, et accompagne une perte sans
            la juger, le conseil qui suit dit quoi en retenir. */}
        <div className="flex items-center gap-3">
          <Nord humeur={win ? "fete" : draft.pnl < 0 ? "triste" : "content"} taille={56} />
          <div className="min-w-0">
            <p className="text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>
              {win ? "Trade gagnant." : draft.pnl < 0 ? "Celui-ci n’est pas passé, ça arrive." : "Sorti à l’équilibre."}
            </p>
            <span className="font-semibold">
              Ce que dit ce trade
            </span>
          </div>
        </div>
        <ul className="mt-2.5 space-y-2">
          {draft.advice.map((a, i) => (
            <li key={i} className="text-[0.9375rem] leading-[1.55]" style={{ color: "var(--cap-ink-2)" }}>
              {typo(a)}
            </li>
          ))}
        </ul>
      </div>

      {saved ? (
        <div className="mt-6">
          <div className="flex items-center gap-3" role="status">
            <Nord humeur="content" taille={44} />
            <Text size="small" tone="ink" as="span">
              <Check className="mr-1.5 inline h-5 w-5 align-[-3px]" style={{ color: "var(--cap-up)" }} aria-hidden />
              Noté dans votre journal.
            </Text>
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button size="md" href="/journal">
              Voir le journal
              <ArrowRight className="h-5 w-5" />
            </Button>
            <Button variant="secondary" size="md" onClick={onClose}>Fermer</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <label
              htmlFor="journal-notes"
              className="block text-[0.9375rem]"
              style={{ color: "var(--cap-ink-2)" }}
            >
              Votre note
            </label>
            <Text size="caption" className="mt-1">
              Tout le reste, prix, quantité, durée, résultat, niveaux, est déjà rempli.
            </Text>
            <textarea
              id="journal-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="cap-champ mt-2.5 resize-y"
            />
          </div>

          {error && <div className="mt-3"><FormError>{error}</FormError></div>}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button size="md" onClick={save} disabled={busy}>
              {busy ? "Enregistrement…" : "Noter dans le journal"}
            </Button>
            <Button variant="quiet" size="md" onClick={onClose} disabled={busy}>
              Plus tard
            </Button>
          </div>

          <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--cap-line)" }}>
            <Link
              href="/journal"
              className="cap-lien inline-flex min-h-[44px] items-center gap-1.5"
            >
              Voir tous mes trades notés
              <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </>
      )}
    </Drawer>
  );
}
