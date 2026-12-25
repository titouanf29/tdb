"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { ALL_TERMS, type TooltipDefinition } from "@/lib/glossary";
import { useUserLevel, type VocabularyMode } from "@/hooks/useUserLevel";
import { Bande, EmptyState, Panel, SegmentedControl, Text } from "@/components/design-system";

/**
 * Every term, defined at the depth you ask for.
 *
 * The same three levels as the analysis screen — simple, standard,
 * technical — because a glossary that only speaks one register is useless to
 * half its readers: a beginner bounces off the technical wording and an
 * experienced reader finds the simple one patronising. The default follows
 * the account's level, and is switchable per visit.
 *
 * Alphabetical, one column, no cards. A glossary is consulted, not browsed:
 * you arrive knowing the word you want, so search and order matter and
 * presentation does not.
 */

type Entry = [string, TooltipDefinition];

const LEVELS: { value: VocabularyMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "standard", label: "Standard" },
  { value: "technical", label: "Technique" },
];

/** Strip accents and case so "volatilite" finds "Volatilité". */
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function GlossairePage() {
  const { vocabularyMode } = useUserLevel();
  const [mode, setMode] = useState<VocabularyMode>(vocabularyMode);
  const [query, setQuery] = useState("");

  const entries = useMemo(() => {
    const all = Object.entries(ALL_TERMS).sort(([a], [b]) => a.localeCompare(b, "fr"));
    const q = fold(query.trim());
    if (!q) return all;
    return all.filter(
      ([term, def]) => fold(term).includes(q) || fold(def[mode] ?? "").includes(q)
    );
  }, [query, mode]);

  // Grouped by first letter, so the list has landmarks rather than being one
  // unbroken run of sixty entries.
  const groups = useMemo(() => {
    const map = new Map<string, Entry[]>();
    entries.forEach((e) => {
      const letter = e[0].charAt(0).toUpperCase();
      map.set(letter, [...(map.get(letter) ?? []), e]);
    });
    // Array.from rather than a spread: the build targets ES5 iteration, where
    // spreading a Map iterator needs downlevelIteration.
    return Array.from(map.entries());
  }, [entries]);

  return (
    <>

      <Bande titre="Glossaire" sous={`${Object.keys(ALL_TERMS).length} termes, expliqués simplement ou en détail.`} />
      <div className="relative space-y-6">
        <Panel
          title="Chercher un terme"
          aside={
            <SegmentedControl
              size="sm"
              options={LEVELS}
              value={mode}
              onChange={setMode}
              aria-label="Niveau de détail"
            />
          }
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2"
              style={{ color: "var(--cap-ink-4)" }}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="RSI, volatilité, levier…"
              aria-label="Chercher un terme"
              className="cap-champ !pl-12"
            />
          </div>
        </Panel>

        {entries.length === 0 ? (
          <Panel>
            <EmptyState
              title="Aucun terme ne correspond"
              description="Essayez le nom d’un indicateur, d’un type d’ordre ou d’une notion de risque."
              action={{ label: "Tout afficher", onClick: () => setQuery("") }}
            />
          </Panel>
        ) : (
          <div className="space-y-5">
            {groups.map(([letter, items]) => (
              <Panel key={letter} title={letter}>
                <dl className="[&>*+*]:mt-0 cap-lignes">
                  {items.map(([term, def]: Entry) => (
                    <div key={term} className="py-4 first:pt-0 last:pb-0">
                      <dt
                        className="text-[1.125rem] font-bold"
                      >
                        {term}
                      </dt>
                      <dd className="mt-1.5">
                        <Text size="small">{def[mode]}</Text>
                        {def.example && (
                          <p
                            className="cap-encart mt-2"
                          >
                            {def.example}
                          </p>
                        )}
                        {def.learnLink && (
                          <Link
                            href={def.learnLink}
                            className="cap-lien mt-1 inline-flex min-h-[44px] items-center gap-1.5"
                          >
                            En savoir plus
                            <ArrowRight className="h-5 w-5" />
                          </Link>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Panel>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
