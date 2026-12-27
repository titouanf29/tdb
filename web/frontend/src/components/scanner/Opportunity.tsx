"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { ScanResultItem } from "@/lib/api";
import { fr, frSigned, tonSigne } from "@/lib/SettingsContext";
import { formatCours } from "@/lib/devise";
import { Button, Num, Text, DUR, EASE } from "@/components/design-system";

/**
 * Une opportunité, telle qu'elle se lit.
 *
 * Le scanner affichait un tableau : symbole, score, RSI, volume, tendance.
 * Des colonnes de chiffres se comparent bien et ne s'expliquent pas — il
 * fallait déjà savoir ce qu'on cherchait pour y trouver quoi que ce soit.
 *
 * Ici chaque opportunité tient en deux phrases, dans cet ordre : ce qui se
 * passe, puis ce qui l'invalide. La seconde compte plus que la première ;
 * c'est elle qui transforme une observation en décision, et c'est elle qui
 * manquait entièrement.
 *
 * Le score reste, en petit et à droite. Il départage à l'intérieur d'une
 * famille ; il n'est pas ce qu'on lit en premier.
 */

export function Opportunity({
  item,
  index,
  simple,
  timeframe,
}: {
  item: ScanResultItem;
  /** L'unité du scan : l'analyse doit s'ouvrir sur la même. */
  timeframe?: string;
  /** Rang dans sa famille, pour décaler l'entrée. */
  index: number;
  /** Débutant : ce qui se passe, en une phrase, sans note ni plan. */
  simple?: boolean;
}) {
  // Arrondi d'abord : -0,004 % s'affichait « +-0,00 % ».
  const variation = Math.round(item.change * 100) / 100 || 0;
  const href = `/analysis?symbol=${encodeURIComponent(item.symbol)}${timeframe ? `&tf=${timeframe}` : ""}`;
  const avis = item.nimbo;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      /* Le décalage suit le rang, plafonné : au-delà d'une poignée de cartes
         l'escalier devient une attente au lieu d'un mouvement. */
      transition={{ duration: DUR.base, ease: EASE, delay: Math.min(index, 6) * 0.05 }}
      className="py-5 first:pt-0 last:pb-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link
              href={href}
              className="text-[1.1875rem] font-bold hover:underline"
            >
              {item.name || item.symbol}
            </Link>
            {item.name && item.name !== item.symbol && (
              <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
                {item.symbol}
              </span>
            )}
            <Num tone={tonSigne(variation)} className="font-semibold">
              {frSigned(variation, 2)}&nbsp;%
            </Num>
          </div>

          {/* Les deux phrases. */}
          {item.headline && (
            <Text tone="ink" className="mt-1.5 max-w-[54rem]">
              {item.headline}
            </Text>
          )}
          {!simple && item.action && (
            <Text size="small" className="mt-1.5 max-w-[54rem]">
              {item.action}
            </Text>
          )}

          {/* ACHAT, VENTE, OU RIEN — et pourquoi, pour CET horizon.
              Le scanner décrivait ce qu'il voyait et laissait le lecteur en
              tirer un sens. Or la convention de la note, au-dessus de 60 on
              achète, sous 40 on vend, n'est écrite nulle part à l'écran :
              « RSI à 27, en zone de survente » ne dit pas s'il faut acheter
              le creux ou s'en écarter. Et la réponse dépend de l'horizon : un
              rebond à contre-tendance se joue en day trading et ne se tient
              pas en long terme. */}
          {/* L'AVIS DE NIMBO, VÉRIFIÉ AVEC LE MOTEUR DE L'ANALYSE. Avant, le
              sens venait d'une règle propre au scanner, et l'analyse ouverte
              au clic pouvait ne rien proposer. Ici, c'est la même décision :
              s'il propose, le plan est là et le bouton mène à sa proposition ;
              sinon il dit pourquoi, et quand revenir voir. */}
          {simple ? null : avis ? (
            <div
              className="cap-encart mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"
            >
              <div className="min-w-[14rem] flex-1">
                <Text size="small" tone="ink" className="font-semibold">{item.sens_phrase}</Text>
                {avis.propose && avis.stop != null && avis.objectif != null && (
                  <Text size="caption" className="mt-0.5">
                    Stop {formatCours(avis.stop, item.symbol)}, objectif {formatCours(avis.objectif, item.symbol)}
                    {avis.rr != null ? `, 1 pour ${fr(avis.rr, 1)}` : ""}.
                  </Text>
                )}
                {!avis.propose && avis.revoir && (
                  <Text size="caption" className="mt-0.5">{avis.revoir.texte}</Text>
                )}
              </div>
              {avis.propose && (
                <Button href={href} size="sm" variant="secondary" className="shrink-0">
                  Voir le détail
                </Button>
              )}
            </div>
          ) : item.sens_phrase && (
            <div className="mt-2.5 flex items-start gap-2.5">
              <span
                aria-hidden
                className="mt-[0.42rem] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    item.sens === "long" ? "var(--cap-up-fill)"
                    : item.sens === "short" ? "var(--cap-down-fill)"
                    : "var(--cap-ink-4)",
                }}
              />
              <Text size="caption" as="span" className="max-w-[52rem]">
                {item.sens_phrase}
              </Text>
            </div>
          )}

        </div>

        <div className="flex shrink-0 items-center gap-4">
          <div className="text-right">
            {!simple && <><Num className="block text-[1.5rem] font-extrabold leading-none" tone="ink">{item.score}</Num><span className="mb-1 block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>note du scanner</span></>}
            <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
              {item.setup ?? item.family ?? ""}
            </span>
          </div>
          <Link
            href={href}
            aria-label={`Analyser ${item.symbol}`}
            className="cap-icone"
          >
            <ArrowUpRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </motion.li>
  );
}
