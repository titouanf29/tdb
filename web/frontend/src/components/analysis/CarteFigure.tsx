"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Figure } from "@/lib/api";
import { lessonForFigure } from "@/lib/lessonLinks";
import { typo } from "@/lib/typo";
import { Text } from "@/components/design-system";

export const NUMERO = ["①", "②", "③", "④"];
export const couleurDe = (f: Figure) => (f.sens === "haussier" ? "var(--cap-up)" : "var(--cap-down)");

const TON_VERDICT: Record<Figure["verdict"]["ton"], string> = {
  favorable: "var(--cap-up)", defavorable: "var(--cap-down)", neutre: "var(--cap-ink-3)", inconnu: "var(--cap-ink-3)",
};
const MOT_VERDICT: Record<Figure["verdict"]["ton"], string> = {
  favorable: "Mieux que le hasard", defavorable: "Moins bien que le hasard", neutre: "Pas mieux que le hasard",
  // Trop peu d'exemples, ou une unité de temps où la mesure n'a pas été faite : la phrase en dessous dit lequel.
  inconnu: "Valeur non établie",
};

/* Ce qu'est la figure, en une phrase. Le verdict dit ce qu'elle VAUT ; sans cette ligne, qui n'a pas suivi le cours voit une
   zone teintée et un nom, sans savoir ce qu'il doit y reconnaître. */
const DEFINITION: Record<string, string> = {
  double_sommet: "Deux sommets au même niveau\u00a0; la figure se confirme quand le prix casse le creux qui les sépare.",
  double_creux: "Deux creux au même niveau\u00a0; la figure se confirme quand le prix franchit le sommet qui les sépare.",
  ete: "Trois sommets, celui du milieu plus haut\u00a0; confirmée par la cassure de la ligne qui relie les deux creux.",
  ete_inversee: "Trois creux, celui du milieu plus bas\u00a0; confirmée par le franchissement de la ligne qui relie les deux sommets.",
  triangle_ascendant: "Un plafond plat et des creux de plus en plus hauts\u00a0; confirmé par la sortie au-dessus du plafond.",
  triangle_descendant: "Un plancher plat et des sommets de plus en plus bas\u00a0; confirmé par la sortie sous le plancher.",
  triangle_symetrique: "Des sommets qui baissent et des creux qui montent\u00a0; c’est le côté par lequel le prix sort qui donne le sens.",
  drapeau_haussier: "Une hausse brutale, puis une pause étroite\u00a0; confirmé par la sortie au-dessus de la pause.",
  drapeau_baissier: "Une baisse brutale, puis une pause étroite\u00a0; confirmé par la sortie sous la pause.",
};

/**
 * Ce que vaut la figure affichée : ce que c'est, ce qu'elle annonce, ce qu'elle a réellement donné. C'est la partie qui manque
 * à toutes les captures qui circulent. Le détail chiffré est à un geste. « Je trade déjà » n'a ni définition ni leçon.
 */
export function CarteFigure({ figure: f, rang, format, court, horsChamp, onZoomer }: {
  figure: Figure;
  rang: number;
  format: (v: number) => string;
  court: boolean;
  /** Elle sort de la période affichée. */
  horsChamp: boolean;
  onZoomer: () => void;
}) {
  const [detail, setDetail] = useState(false);
  useEffect(() => { setDetail(false); }, [f]);
  const couleur = couleurDe(f), monte = f.sens === "haussier", mouvement = monte ? "hausse" : "baisse", lecon = lessonForFigure(f.cle);
  const [phrase, ...suite] = typo(f.verdict.phrase).split(/(?<=\.)\s/);
  const vers = f.objectif != null ? <> vers {format(f.objectif)}</> : null;
  return (
    <div className="mt-5 rounded-[18px] px-4 py-3.5" style={{ backgroundColor: "var(--cap-surface-2)" }}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="text-[1rem] font-semibold" style={{ color: couleur }}>{NUMERO[rang] ?? ""} {f.nom}</span>
        <span className="text-[1rem]" style={{ color: TON_VERDICT[f.verdict.ton], fontFamily: "var(--cap-font-display)" }}>{MOT_VERDICT[f.verdict.ton]}</span>
      </div>
      {!court && DEFINITION[f.cle] && <Text size="caption" className="mt-1.5">{DEFINITION[f.cle]}</Text>}
      {/* Ce qu'elle est devenue, au présent : une règle d'annulation écrite au futur sous un cours qui l'a déjà franchie se lisait comme une figure active. */}
      <p className="mt-1.5 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
        {f.statut === "annulee" ? (
          <>Elle annonçait une {mouvement}{vers}. <strong style={{ color: "var(--cap-down)" }}>Elle est annulée</strong>&nbsp;: le prix est repassé {monte ? "sous" : "au-dessus de"} {f.invalidation != null ? format(f.invalidation) : "son niveau d’annulation"} depuis.</>
        ) : f.statut === "objectif_atteint" ? (
          <>Elle annonçait une {mouvement}{vers}, et <strong style={{ color: couleur }}>l’objectif a été atteint</strong> depuis.</>
        ) : (
          <>Elle annonce une <strong style={{ color: couleur }}>{mouvement}</strong>{vers}{f.invalidation != null && <>, et elle est annulée {monte ? "sous" : "au-dessus de"} <strong>{format(f.invalidation)}</strong></>}.</>
        )}
      </p>
      <p className="mt-1.5 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
        {phrase}{" "}
        {suite.length > 0 && <button type="button" onClick={() => setDetail((v) => !v)} aria-expanded={detail} className="cap-lien -my-1.5 inline-flex min-h-[44px] items-center py-1.5">{detail ? "Moins" : "Le détail"}</button>}
      </p>
      {detail && <Text size="caption" className="mt-1.5">{suite.join(" ")}</Text>}
      {!court && lecon && <Link href={lecon} className="cap-lien mt-1 inline-flex min-h-[44px] items-center">Comprendre cette figure, le cours</Link>}
      {horsChamp && <Text size="caption" className="mt-2">Elle est hors de la période affichée, <button type="button" onClick={onZoomer} className="cap-lien">zoomer dessus</button>.</Text>}
    </div>
  );
}
