"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import type { QuizQuestion } from "@/lib/learnContent";
import { Button, DUR, EASE, Nord } from "@/components/design-system";
import { soigner } from "@/lib/cours/liens";
import { chiffresSoudes } from "./LessonBody";

/**
 * Le quiz de fin de leçon.
 *
 * Une question à la fois, et — c'est le point — l'explication s'affiche dès la
 * réponse, juste et fausse. Un quiz qui se contente d'un score à la fin
 * enseigne le score ; celui-ci enseigne la raison, au moment précis où le
 * lecteur a une opinion sur la question et où il va donc retenir la réponse.
 *
 * Aucune pénalité, aucun chronomètre, aucune série à préserver. Une mauvaise
 * réponse dans un module d'apprentissage est un renseignement, pas une faute,
 * et l'enjeu artificiel n'ajoute que de la pression à un public qui vient
 * souvent ici parce qu'il se sent déjà dépassé.
 */
export function Quiz({
  questions,
  onDone,
}: {
  questions: QuizQuestion[];
  /** Score en pourcentage, arrondi. */
  onDone: (score: number) => void;
}) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const debut = useRef<HTMLDivElement>(null);
  const [tour, setTour] = useState(0);
  // Le bouton touché disparaît avec l'écran du score : le focus va à la première question.
  useEffect(() => { if (tour) debut.current?.focus({ preventScroll: true }); }, [tour]);

  const q = questions[index];
  const last = index === questions.length - 1;

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.correct) setCorrect((c) => c + 1);
  };

  const next = () => {
    if (last) {
      // `correct` est déjà à jour : choose() l'a incrémenté et l'utilisateur a
      // dû re-rendre l'écran pour atteindre ce bouton.
      setFinished(true);
      onDone(Math.round((correct / questions.length) * 100));
      return;
    }
    setIndex((n) => n + 1);
    setPicked(null);
  };

  const refaire = () => {
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setFinished(false);
    setTour((t) => t + 1);
  };

  if (finished) {
    const score = Math.round((correct / questions.length) * 100);
    return (
      <div className="flex items-end gap-4" role="status">
        <Nord humeur={score >= 70 ? "fete" : "reflechit"} taille={96} className="flex-none" />
        <div className="min-w-0 pb-1">
          <p className="text-[1.375rem]" style={{ fontFamily: "var(--cap-font-display)", fontWeight: 900, letterSpacing: "-.02em" }}>
            {score === 100 ? "Sans faute." : score >= 70 ? "C’est acquis." : "À revoir, et c’est normal."}
          </p>
          <p className="mt-1">
            {score >= 70
              ? `${correct} bonne${correct > 1 ? "s" : ""} réponse${correct > 1 ? "s" : ""} sur ${questions.length}.`
              : `${correct} sur ${questions.length}. Relisez ce qui vous a échappé, puis recommencez.`}
          </p>
          {score < 100 && <Button variant="secondary" size="md" className="mt-3" onClick={refaire}>Refaire le quiz</Button>}
        </div>
      </div>
    );
  }

  return (
    <div ref={debut} tabIndex={-1} className="outline-none">
      <p className="font-semibold" style={{ color: "var(--cap-ink-3)" }}>Question {index + 1} sur {questions.length}</p>
      <h3 className="mt-1 text-[1.25rem]">{chiffresSoudes(soigner(q.question))}</h3>

      <div className="mt-5 space-y-2">
        {q.options.map((opt, i) => {
          const isAnswer = i === q.correct;
          const isPicked = picked === i;
          const revealed = picked !== null;
          // Une fois répondu, la bonne réponse se montre toujours — y compris
          // quand l'utilisateur s'est trompé. Cacher la solution après une
          // erreur oblige à deviner deux fois.
          const tone = !revealed
            ? "idle"
            : isAnswer
              ? "good"
              : isPicked
                ? "bad"
                : "idle";

          return (
            <button
              key={i}
              onClick={() => choose(i)}
              disabled={revealed}
              className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[18px] px-5 py-3 text-left font-semibold leading-snug transition-colors disabled:cursor-default ${
                tone === "good" ? "bg-[color:var(--cap-up-soft)]" : tone === "bad" ? "bg-[color:var(--cap-down-soft)]" : revealed ? "bg-[color:var(--cap-surface-2)]" : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-3)]"
              }`}
            >
              <span>{soigner(opt)}</span>
              {tone === "good" && <><span className="sr-only">Bonne réponse</span><Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} style={{ color: "var(--cap-up)" }} /></>}
              {tone === "bad" && <><span className="sr-only">Votre réponse, fausse</span><X aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} style={{ color: "var(--cap-down)" }} /></>}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DUR.base, ease: EASE }}
          className="mt-5"
        >
          <p aria-live="polite">{chiffresSoudes(soigner(q.explanation))}</p>
          <div className="mt-4 flex justify-end">
            <Button size="md" onClick={next}>
              {last ? "Voir mon score" : "Question suivante"}
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
