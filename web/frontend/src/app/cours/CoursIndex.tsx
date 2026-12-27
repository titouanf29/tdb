"use client";

import { useEffect, useState } from "react";
import { Sommaire } from "@/components/cours/Sommaire";
import { Bande, Button } from "@/components/design-system";
import { FICHES, ORDRE, fiche } from "@/lib/cours/catalogue";
import { soigner } from "@/lib/cours/liens";
import { DISPONIBLES } from "@/lib/cours/lecons";
import { etatLecon, type Suivi } from "@/lib/cours/suivi";
import { useAuth } from "@/lib/AuthContext";
import { learnAPI } from "@/lib/api";

export function CoursIndex() {
  const { isAuthenticated } = useAuth();
  // Les leçons vues, pour que ce sommaire dise la même chose que « Apprendre » :
  // une lectrice a cru avoir tout perdu en tombant sur /cours.
  const [suivi, setSuivi] = useState<Suivi | undefined>(undefined);
  useEffect(() => {
    if (!isAuthenticated) { setSuivi(undefined); return; }
    learnAPI.lessons().then((r) => setSuivi(r.lessons || {})).catch(() => {});
  }, [isAuthenticated]);

  const vues = ORDRE.filter((n) => etatLecon(suivi, n)).length;
  const finies = ORDRE.filter((n) => etatLecon(suivi, n) === "terminee").length;
  // D’abord une leçon jamais vue ; quand l’essentiel de toutes est vu, une leçon entière qui reste à lire.
  const prochaine = ORDRE.find((n) => DISPONIBLES.has(n) && !etatLecon(suivi, n)) ?? ORDRE.find((n) => DISPONIBLES.has(n) && etatLecon(suivi, n) !== "terminee");
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const bilan = vues === 0 ? `${FICHES.length} leçons, à lire dans l’ordre que vous voulez.`
    : finies === vues ? `${pluriel(vues, "leçon")} sur ${FICHES.length}, ${vues > 1 ? "lues" : "lue"} en entier.`
    : `${pluriel(vues, "leçon")} sur ${FICHES.length}${finies ? `, dont ${finies} en entier` : ". L’essentiel est vu, la leçon entière vous attend ici"}.`;

  return (
    <>
      <Bande
        titre="Apprendre le trading, une leçon après l’autre"
        sous={isAuthenticated ? bilan : `${FICHES.length} leçons gratuites, sans compte, avec des graphiques à manipuler et un quiz.`}
        nord="content"
      >
        {prochaine && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button href={`/lecon/${prochaine}`}>{vues === 0 ? "Commencer" : "Reprendre"}</Button>
            <span className="font-semibold">{soigner(fiche(prochaine)!.titre)}</span>
          </div>
        )}
      </Bande>
      <Sommaire suivi={suivi} />
    </>
  );
}
