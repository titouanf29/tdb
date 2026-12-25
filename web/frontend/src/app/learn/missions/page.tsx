"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { typo } from "@/lib/typo";
import { missionsAPI, type Mission, type UserProgress } from "@/lib/api";
import { Attente, Bande, EmptyState, Panel, Progress, SegmentedControl, Num, Text } from "@/components/design-system";

/**
 * Missions — short objectives that turn reading into practice.
 *
 * Deliberately not gamified into a points arcade. The XP and the level are
 * shown once, at the top, as a statement of where you are; the missions
 * themselves are phrased as things worth doing, not as rewards worth
 * collecting. A learning product that makes the badge more attractive than the
 * skill has taught the wrong thing.
 *
 * Active first, then not started, completed last and collapsed to one line.
 * What you could do now is the only part that needs room.
 */

type Filter = "todo" | "done" | "all";

export default function MissionsPage() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("todo");

  useEffect(() => {
    Promise.allSettled([missionsAPI.list(), missionsAPI.progress()])
      .then(([m, p]) => {
        if (m.status === "fulfilled") setMissions(m.value.missions || []);
        if (p.status === "fulfilled") setProgress(p.value);
      })
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const rank = (m: Mission) =>
      m.status === "active" ? 0 : m.status === "not_started" ? 1 : 2;
    const list = missions.filter((m) =>
      filter === "all" ? true
      : filter === "done" ? m.status === "completed"
      : m.status !== "completed"
    );
    // Les plus courtes d'abord : ce sont elles qu'on peut finir tout de suite.
    return list.sort((a, b) => rank(a) - rank(b) || a.xp - b.xp);
  }, [missions, filter]);

  const done = missions.filter((m) => m.status === "completed").length;

  if (loading) return <Attente label="Chargement de vos missions" />;

  return (
    <>

      <Bande titre="Missions" sous="Des objectifs courts, à terminer en une séance. Rien n’est obligatoire, rien n’expire." />
      <div className="relative space-y-6">
        {progress && (
          <Panel title="Où vous en êtes">
            <div className="flex flex-wrap items-end gap-x-12 gap-y-6">
              <div>
                <Num className="text-[2.25rem] font-extrabold leading-none">
                  Niveau {progress.level}
                </Num>
                <Text size="caption" className="mt-2">
                  {progress.xp} points d’expérience
                </Text>
              </div>
              <div>
                <Num className="text-[1.5rem] font-bold leading-none">
                  {done} / {missions.length}
                </Num>
                <Text size="caption" className="mt-2">missions terminées</Text>
              </div>
              {progress.streak_days > 0 && (
                <div>
                  <Num className="text-[1.5rem] font-bold leading-none">
                    {progress.streak_days}
                  </Num>
                  <Text size="caption" className="mt-2">{progress.streak_days > 1 ? "jours de suite" : "jour de suite"}</Text>
                </div>
              )}
            </div>

            {progress.xp_for_next_level > 0 && (
              <div className="mt-6 max-w-[26rem]">
                <Progress
                  value={progress.xp_in_current_level}
                  max={progress.xp_for_next_level}
                  label={`Vers le niveau ${progress.level + 1}`}
                  showValue={false}
                />
                <Text size="caption" className="mt-2">
                  {progress.xp_for_next_level - progress.xp_in_current_level} points
                  restants
                </Text>
              </div>
            )}
          </Panel>
        )}

        <Panel
          title="Vos missions"
          aside={
            <SegmentedControl
              size="sm"
              options={[
                { value: "todo", label: "À faire" },
                { value: "done", label: "Terminées" },
                { value: "all", label: "Toutes" },
              ]}
              value={filter}
              onChange={setFilter}
              aria-label="Filtre"
            />
          }
        >
          {shown.length === 0 ? (
            <EmptyState
              title={filter === "done" ? "Aucune mission terminée" : "Tout est fait pour l’instant"}
              description={
                filter === "done"
                  ? "Elles apparaîtront ici au fur et à mesure."
                  : "Vous avez terminé tout ce qui était disponible. Revenez demain."
              }
            />
          ) : (
            <ul className="cap-lignes">
              {shown.map((m) => (
                <MissionRow key={m.id} mission={m} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function MissionRow({ mission: m }: { mission: Mission }) {
  const completed = m.status === "completed";
  const pct = m.target > 0 ? Math.min(100, (m.progress / m.target) * 100) : 0;

  return (
    <li className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: completed ? "var(--petrole-3)" : "transparent",
          boxShadow: completed ? "none" : "inset 0 0 0 2px var(--cap-ink-4)",
        }}
      >
        {completed && <Check className="h-5 w-5 text-white" strokeWidth={3} />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <span
            className="font-bold"
            style={{
              color: completed ? "var(--cap-ink-3)" : "var(--cap-ink)",
              textDecoration: completed ? "line-through" : undefined,
            }}
          >
            {typo(m.title)}
          </span>
          <Num tone="muted" className="shrink-0 text-[0.9375rem]">
            +{m.xp} points
          </Num>
        </div>

        {!completed && (
          <>
            <Text size="caption" className="mt-1">{m.description}</Text>
            {/* Only when there is something to show: a bar stuck at zero
                tells you nothing you did not already know from the tick. */}
            {m.target > 1 && m.progress > 0 && (
              <div className="mt-3 max-w-[18rem]">
                <Progress value={pct} label={`${m.progress} / ${m.target}`} showValue={false} />
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}
