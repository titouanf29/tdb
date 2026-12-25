"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { ScanUniverse } from "@/lib/api";
import { Text, DUR, EASE } from "@/components/design-system";
import { etatPlace, etatZone, type EtatZone } from "./horaires";

/**
 * Le choix de ce qu'on balaie.
 *
 * Deux niveaux, et l'ordre compte.
 *
 * LES ZONES D'ABORD. Personne ne se dit « aujourd'hui je regarde Lisbonne » ;
 * on se dit « l'Europe », « les États-Unis », « la crypto ». Seize pastilles
 * de places en tête d'écran demandaient un arbitrage fin avant même d'avoir
 * choisi le terrain. Les places existent toujours, repliées derrière
 * « Affiner », pour qui veut exactement ses six marchés.
 *
 * ET LES ZONES S'ADDITIONNENT. C'est une différence de nature avec les
 * places, pas de présentation : places et classes se CROISENT, ce qui rend
 * « Europe et crypto » impossible à exprimer — aucune crypto ne cote à Paris.
 * Une zone porte sa définition complète et l'univers est leur RÉUNION, donc
 * toutes les combinaisons se disent : Europe + US, US + crypto + or, etc.
 *
 * Rien n'est écrit en dur ici. Zones, places, classes et effectifs viennent
 * du serveur : proposer une zone vide serait promettre un résultat que le
 * scan ne rendrait pas.
 */

export interface Selection {
  /** Les zones cochées. Leur réunion forme l'univers. */
  zones: string[];
  /** Le mode fin, quand on a déplié « Affiner ». Ignoré si des zones sont cochées. */
  places: string[];
  classes: string[];
}

export const SELECTION_VIDE: Selection = { zones: [], places: [], classes: [] };

function Chip({
  label,
  count,
  active,
  onClick,
  size = "md",
  seance,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
  size?: "md" | "sm";
  /** L'état de la séance, quand la zone ou la place en a un. */
  seance?: EtatZone;
}) {
  const ferme = seance?.ouvert === false;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={
        seance?.ouvert == null
          ? undefined
          : seance.ouvert
            ? `${label}, marché ouvert`
            : `${label}, marché fermé${seance.quand ? `, ${seance.quand.charAt(0).toLowerCase() + seance.quand.slice(1)}` : ""}`
      }
      className={size === "md" ? "cap-pastille" : "cap-pastille !px-3.5"}
    >
      {/* La coche pousse le libellé au lieu de le recouvrir : un chip qui
          change de largeur en changeant d'état se remarque, ce qui est le but. */}
      {active && <Check aria-hidden className="h-4 w-4" strokeWidth={3} />}
      {label}
      {/* La pastille de séance. Elle n'apparaît que sur les zones FERMÉES :
          marquer aussi les ouvertes ferait cinq points verts en permanence,
          c'est-à-dire un motif décoratif que l'œil cesse de lire au bout de
          deux visites. Ce qui mérite d'être signalé, c'est l'exception. */}
      {ferme && (
        <span
          aria-hidden
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            backgroundColor: active ? "var(--cap-surface)" : "var(--cap-ink-4)",
            opacity: active ? 0.65 : 1,
          }}
        />
      )}
      {count != null && (
        <span className="cap-num font-medium">
          {count}
        </span>
      )}
    </button>
  );
}

export function UniversePicker({
  universe,
  value,
  onChange,
  count,
  simple,
}: {
  universe: ScanUniverse | null;
  value: Selection;
  onChange: (s: Selection) => void;
  count: number | null;
  /** Débutant : les zones, et rien d'autre. */
  simple?: boolean;
}) {
  const [affiner, setAffiner] = useState(false);

  if (!universe) return <Text size="caption">Chargement de l’univers…</Text>;

  const zones = universe.zones ?? [];
  const fin = value.places.length > 0 || value.classes.length > 0;

  const basculerZone = (key: string) => {
    const dedans = value.zones.includes(key);
    onChange({
      ...value,
      zones: dedans ? value.zones.filter((z) => z !== key) : [...value.zones, key],
      // Cocher une zone abandonne la composition fine : les deux ne se
      // combinent pas, et laisser les deux actives ferait un univers que
      // personne ne saurait expliquer.
      places: [],
      classes: [],
    });
  };

  const basculerFin = (axe: "places" | "classes", key: string) => {
    const cur = value[axe];
    onChange({
      ...value,
      zones: [],
      [axe]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key],
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap gap-2">
          {zones.map((z) => (
            <Chip
              key={z.key}
              label={z.label}
              count={z.count}
              active={value.zones.includes(z.key)}
              onClick={() => basculerZone(z.key)}
              seance={etatZone(z.key)}
            />
          ))}
          {(value.zones.length > 0 || fin) && (
            <button
              type="button"
              onClick={() => onChange(SELECTION_VIDE)}
              className="cap-action"
            >
              Tout effacer
            </button>
          )}
        </div>
        <Text size="caption" className="mt-2">
          {value.zones.length > 1
            ? "Les zones s’additionnent."
            : value.zones.length === 0 && !fin
              ? "Rien de coché : tout est passé en revue."
              : ""}
        </Text>
      </div>

      {/* Le mode fin, replié. Il existe pour qui veut exactement ses places ;
          le montrer d'emblée ferait porter le choix le plus précis à
          quelqu'un qui n'a pas encore choisi le terrain. */}
      <div className={simple ? "hidden" : "border-t pt-3"} style={{ borderColor: "var(--cap-line)" }}>
        <button
          type="button"
          onClick={() => setAffiner((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 font-semibold"
          aria-expanded={affiner}
        >
          <ChevronDown
            className="h-5 w-5 transition-transform duration-200"
            style={{ transform: affiner ? "rotate(180deg)" : "none" }}
          />
          Affiner place par place
        </button>

        <AnimatePresence initial={false}>
          {affiner && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: DUR.base, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="space-y-4 pt-4">
                <Text size="caption">
                  Ce mode remplace les zones : ici les critères se croisent au
                  lieu de s’additionner.
                </Text>
                <div>
                  <Text size="caption" className="mb-2">
                    Places {value.places.length === 0 && "(toutes)"}
                  </Text>
                  <div className="flex flex-wrap gap-1.5">
                    {universe.places.map((pl) => (
                      <Chip
                        key={pl.key}
                        size="sm"
                        label={pl.label}
                        count={pl.count}
                        active={value.places.includes(pl.key)}
                        onClick={() => basculerFin("places", pl.key)}
                        seance={etatPlace(pl.key)}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <Text size="caption" className="mb-2">
                    Types d’actifs {value.classes.length === 0 && "(tous)"}
                  </Text>
                  <div className="flex flex-wrap gap-1.5">
                    {universe.classes.map((c) => (
                      <Chip
                        key={c.key}
                        size="sm"
                        label={c.label}
                        count={c.count}
                        active={value.classes.includes(c.key)}
                        onClick={() => basculerFin("classes", c.key)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Le compte en direct : sans lui on coche à l'aveugle et on découvre à
          la fin qu'on vient de lancer 819 actifs, ou zéro. */}
      <Text size="small" tone={count === 0 ? "down" : "ink"}>
        {count === null
          ? ""
          : count === 0
            ? "Aucun actif ne correspond à cette combinaison."
            : `${count} actif${count > 1 ? "s" : ""} à balayer.`}
      </Text>
    </div>
  );
}
