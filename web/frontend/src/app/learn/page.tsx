"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { learnAPI, type LessonRecord } from "@/lib/api";
import { LEARN_MODULES, type Lesson, type Module } from "@/lib/learnContent";
import { soigner } from "@/lib/cours/liens";
import { useUserLevel } from "@/hooks/useUserLevel";
import { Attente, Bande, Button } from "@/components/design-system";
import { chiffresSoudes, LessonBody } from "@/components/learn/LessonBody";
import { LessonDiagram } from "@/components/learn/Diagrams";
import { Quiz } from "@/components/learn/Quiz";

/**
 * Une leçon du premier catalogue, à son adresse : /learn?lecon=module/lecon.
 *
 * L'analyse, le journal et le glossaire y renvoient (« RSI » mène à la leçon qui
 * l'explique). Le parcours lui-même est dans l'espace (/espace/apprendre) : sans
 * `lecon`, le serveur y envoie, et une clé inconnue aussi. Les leçons de la série,
 * suivies sous la clé « serie/lecon-12 », ont leur propre page.
 */

const LEGACY_KEY = "tdb_learn_progress";
const IMPORT_FLAG = "tdb_learn_imported";
const PARCOURS = "/espace/apprendre";

/** Ordre des modules : le niveau de l'utilisateur d'abord, sans rien masquer. */
function orderModules(level: string): Module[] {
  const rank: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, all: 0 };
  const mine = rank[level] ?? 0;
  return [...LEARN_MODULES].sort((a, b) => {
    // Distance au niveau déclaré : ce qui correspond vient en premier, ce qui
    // est plus simple ensuite, ce qui est plus dur en dernier.
    const da = Math.abs((rank[a.level] ?? 0) - mine) + (rank[a.level] ?? 0) * 0.1;
    const db = Math.abs((rank[b.level] ?? 0) - mine) + (rank[b.level] ?? 0) * 0.1;
    return da - db;
  });
}

/** Ce qu'un vieux navigateur gardait encore, envoyé une seule fois au serveur. Un bonus, jamais une condition pour lire. */
async function reprendreAncien() {
  try {
    if (localStorage.getItem(IMPORT_FLAG) === "done") return;
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null") as { completedLessons?: string[]; quizScores?: Record<string, number> } | null;
    if (old?.completedLessons?.length) await learnAPI.importLocal(old.completedLessons, old.quizScores || {});
    localStorage.setItem(IMPORT_FLAG, "done");
  } catch { /* navigation privée, réseau, texte abîmé */ }
}

export default function LearnPage() {
  return <Suspense fallback={<Attente label="Chargement de la leçon" />}><LearnScreen /></Suspense>;
}

function LearnScreen() {
  const router = useRouter();
  const cle = useSearchParams().get("lecon");
  const niveau = useUserLevel();
  const modules = useMemo(() => orderModules(niveau.level), [niveau.level]);
  const [faites, setFaites] = useState<Record<string, LessonRecord>>({});

  const ouverte = useMemo(() => {
    const [mid, lid] = (cle ?? "").split("/");
    const module = LEARN_MODULES.find((m) => m.id === mid);
    const lesson = module?.lessons.find((l) => l.id === lid);
    return module && lesson ? { module, lesson } : null;
  }, [cle]);

  useEffect(() => {
    if (ouverte) return;
    const serie = cle?.match(/^serie\/lecon-(\d{1,2})$/);
    if (serie) router.replace(`/lecon/${serie[1]}`);
    else location.replace(PARCOURS);
  }, [ouverte, cle, router]);

  useEffect(() => {
    let parti = false;
    reprendreAncien().then(() => learnAPI.lessons()).then((r) => { if (!parti) setFaites(r.lessons || {}); }).catch(() => {});
    return () => { parti = true; };
  }, []);

  const terminer = useCallback(async (module: Module, lesson: Lesson, score?: number) => {
    const k = `${module.id}/${lesson.id}`;
    let avant: LessonRecord | undefined;
    // La coche paraît tout de suite ; si l'enregistrement échoue, elle repart : ne pas laisser croire à une progression absente du serveur.
    setFaites((r) => { avant = r[k]; return { ...r, [k]: { quiz_score: score ?? r[k]?.quiz_score ?? null, completed_at: r[k]?.completed_at ?? new Date().toISOString() } }; });
    try { await learnAPI.complete(module.id, lesson.id, score); }
    catch { setFaites((r) => { const n = { ...r }; if (avant) n[k] = avant; else delete n[k]; return n; }); }
  }, []);

  if (!ouverte) return <Attente label="Chargement de la leçon" />;
  const { module, lesson } = ouverte;
  return (
    <LessonView key={lesson.id} module={module} lesson={lesson} record={faites[`${module.id}/${lesson.id}`]}
      onDone={(score) => terminer(module, lesson, score)} nextKey={nextAfter(modules, module, lesson)} />
  );
}

/** La leçon suivante dans l'ordre du parcours, ou null à la fin. */
function nextAfter(modules: Module[], module: Module, lesson: Lesson): string | null {
  const flat = modules.flatMap((m) => m.lessons.map((l) => `${m.id}/${l.id}`));
  const i = flat.indexOf(`${module.id}/${lesson.id}`);
  return i >= 0 && i < flat.length - 1 ? flat[i + 1] : null;
}

function LessonView({ module, lesson, record, onDone, nextKey }: {
  module: Module; lesson: Lesson; record?: LessonRecord; onDone: (score?: number) => void; nextKey: string | null;
}) {
  const [quizOuvert, setQuizOuvert] = useState(false);
  const aQuiz = !!lesson.quiz?.length;

  return (
    <article>
      <Bande
        fil={<span>{soigner(module.title)}</span>}
        titre={soigner(lesson.title)}
        nord="pointe"
      >
        <p className="mt-3 font-semibold">
          {lesson.duration} de lecture{record && ` · Terminée${record.quiz_score != null ? `, quiz ${record.quiz_score}\u00a0%` : ""}`}
        </p>
      </Bande>

      <div className="max-w-[46rem]">
        {/* Les points clés avant le texte : ils disent où l'on va. */}
        <section className="rounded-[30px] bg-[color:var(--petrole)] p-6 text-[color:var(--ivoire)] sm:p-8">
          <h2 className="text-[1.625rem]">À retenir</h2>
          <ul className="mt-4 space-y-3">
            {lesson.keyPoints.map((p, i) => (
              <li key={i} className="flex gap-3 text-[1.125rem] leading-normal">
                <Check aria-hidden className="mt-[0.2em] h-5 w-5 flex-none text-[color:var(--corail)]" strokeWidth={3} />
                <span>{chiffresSoudes(soigner(p))}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Le schéma d'abord : voir la forme avant de lire sa description. */}
        <div className="mt-10">
          <LessonDiagram lessonKey={`${module.id}/${lesson.id}`} />
          <LessonBody content={lesson.content} />
        </div>

        <section className="mt-12 rounded-[30px] bg-[color:var(--craie)] p-5 sm:p-8">
          <h2 className="text-[1.625rem]">{aQuiz ? "Vérifier que c’est clair" : "Terminer la leçon"}</h2>
          {aQuiz && quizOuvert ? (
            <div className="mt-5"><Quiz questions={lesson.quiz!} onDone={(score) => onDone(score)} /></div>
          ) : (
            <>
              {aQuiz && <p className="mt-2">{lesson.quiz!.length} question{lesson.quiz!.length > 1 ? "s" : ""}. L’explication s’affiche à chaque réponse.</p>}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {aQuiz
                  ? <Button onClick={() => setQuizOuvert(true)}>{record?.quiz_score != null ? "Refaire le quiz" : "Faire le quiz"}</Button>
                  : <Button onClick={() => onDone()} disabled={!!record}>{record ? "Leçon terminée" : "Marquer comme terminée"}</Button>}
                {!record && aQuiz && <Button variant="secondary" onClick={() => onDone()}>Marquer sans le quiz</Button>}
              </div>
            </>
          )}
        </section>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          {nextKey && <Button href={`/learn?lecon=${encodeURIComponent(nextKey)}`} variant={record ? "primary" : "secondary"}>Leçon suivante</Button>}
          <Button href={PARCOURS} variant="quiet">Retour au parcours</Button>
        </div>
      </div>
    </article>
  );
}
