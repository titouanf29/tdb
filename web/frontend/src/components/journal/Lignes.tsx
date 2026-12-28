"use client";

import { ChevronDown, Pencil, Trash2, X } from "lucide-react";
import { Num, Text } from "@/components/design-system";
import type { JournalEntry, NoteJournal } from "@/lib/api";
import { getAssetName } from "@/lib/assetInfo";
import { duree, enCours, lireLigne } from "@/lib/journal";
import { leJour, lHeure } from "@/lib/quand";
import { sommeSignee, typo } from "@/lib/typo";

const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const teinte = (v?: number | null) => (v == null || v === 0 ? "ink" : v > 0 ? "up" : "down") as "ink" | "up" | "down";

/** Vos mots, entre guillemets. La croix les retire. */
export function Mots({ texte, quand, onOter }: Readonly<{ texte: string; quand?: string; onOter?: () => void }>) {
  return (
    <blockquote className="flex items-start justify-between gap-3">
      <div className="min-w-0 pt-2.5">
        <p className="whitespace-pre-wrap font-semibold [overflow-wrap:anywhere]">«&nbsp;{typo(texte)}&nbsp;»</p>
        {quand && <Text size="caption" className="mt-1">{quand}</Text>}
      </div>
      {onOter && (
        <button type="button" onClick={onOter} className="cap-icone shrink-0" aria-label={`Retirer cette phrase : ${texte.slice(0, 40)}`}>
          <X className="h-5 w-5" />
        </button>
      )}
    </blockquote>
  );
}

/** Une phrase écrite sans achat à côté. Une note d'avant garde le nom de l'actif qu'elle portait. */
export function LignePhrase({ note, onOter }: Readonly<{ note: NoteJournal; onOter: () => void }>) {
  const jour = leJour(note.j);
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <Mots texte={note.t} quand={note.q ? `${note.q}, ${jour}` : maj(jour)} onOter={onOter} />
    </li>
  );
}

// une date tapée de travers dans l'ancien journal ne se lit pas : on n'en dit rien
const lisible = (t?: string | null) => (t && Number.isFinite(Date.parse(t)) ? t : null);
const SORTIES: Record<string, string> = { stop: "sorti par le stop", objectif: "sorti à l’objectif", liquidation: "liquidé", heure: "sorti à l’heure choisie" };

/** Un achat, ou une vente. Au premier profil : l'actif, la somme, les jours, vos mots. Rien d'autre. */
export function LigneTrade({ e, simple, money, prix, onEdit, onDelete, onOter }: Readonly<{
  e: JournalEntry;
  simple: boolean;
  money: (v: number) => string;
  prix: (v: number, symbol: string) => string;
  onEdit: () => void;
  onDelete: () => void;
  onOter: (n: NoteJournal) => void;
}>) {
  const { mots, constats } = lireLigne(e), nom = getAssetName(e.symbol), achat = e.direction === "LONG";
  const entree = lisible(e.entry_time), sortie = lisible(e.exit_time);
  const [ouvre, ferme] = achat ? ["acheté", "vendu"] : ["vendu", "racheté"], du = entree && leJour(entree), au = sortie && leJour(sortie);
  const jours = simple
    ? du && du === au ? [`${ouvre} et ${ferme} ${du}`] : [du && `${ouvre} ${du}`, au && `${ferme} ${au}`]
    : [
      sortie ? `${leJour(sortie)}, ${lHeure(sortie)}` : entree && `ouvert ${leJour(entree)}, ${lHeure(entree)}`,
      duree(e.entry_time, e.exit_time) && `tenu ${duree(e.entry_time, e.exit_time)}`,
      SORTIES[e.setup ?? ""],
    ];
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-[1.125rem] font-bold">{nom}</span>
            {!simple && <span className="cap-puce">{achat ? "Achat" : "Vente"}</span>}
            {enCours(e) && <span className="cap-puce">En cours</span>}
          </div>
          <Text size="caption" className="mt-1">{maj(jours.filter(Boolean).join(", "))}{simple && "."}</Text>
          {!simple && e.entry_price != null && (
            <Text size="caption" className="mt-0.5">
              Entrée <Num>{prix(e.entry_price, e.symbol)}</Num>{e.exit_price != null && <>, sortie <Num>{prix(e.exit_price, e.symbol)}</Num></>}
            </Text>
          )}
        </div>
        {e.pnl != null && <Num tone={teinte(e.pnl)} className="shrink-0 text-[1.125rem] font-bold">{sommeSignee(e.pnl, money)}</Num>}
      </div>

      {(!!e.raisons?.length || mots.length > 0) && (
        <div className="mt-1.5 space-y-1">
          {e.raisons?.map((n) => <Mots key={n.id} texte={n.t} onOter={() => onOter(n)} />)}
          {mots.length > 0 && <Mots texte={mots.join("\n")} />}
        </div>
      )}

      {!simple && (
        <div className="mt-2 flex items-start justify-between gap-3">
          {constats.length > 0 ? (
            <details className="group min-w-0 flex-1">
              <summary className="flex min-h-[44px] w-fit cursor-pointer list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
                Ce que dit ce trade
                <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="space-y-2 pb-1">{constats.map((c) => <li key={c}><Text size="small" as="span">{typo(c)}</Text></li>)}</ul>
            </details>
          ) : <span />}
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={onEdit} aria-label={`Modifier la ligne ${nom}`} className="cap-icone"><Pencil className="h-5 w-5" /></button>
            <button type="button" onClick={onDelete} aria-label={`Supprimer la ligne ${nom}`} className="cap-icone"><Trash2 className="h-5 w-5" /></button>
          </div>
        </div>
      )}
    </li>
  );
}
