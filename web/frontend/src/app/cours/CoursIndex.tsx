"use client";

import { useEffect, useState } from "react";
import { Sommaire, estFaite } from "@/components/cours/Sommaire";
import { Bande, Button } from "@/components/design-system";
import { FICHES, ORDRE, fiche } from "@/lib/cours/catalogue";
import { soigner } from "@/lib/cours/liens";
import { DISPONIBLES } from "@/lib/cours/lecons";
import { useAuth } from "@/lib/AuthContext";
import { learnAPI } from "@/lib/api";

export function CoursIndex() {
  const { isAuthenticated } = useAuth();
  // Les leçons terminées, pour que les coches soient les mêmes ici que sur le
  // parcours : une lectrice a cru avoir tout perdu en tombant sur /cours.
  const [faites, setFaites] = useState<Set<string> | undefined>(undefined);
  useEffect(() => {
    if (!isAuthenticated) { setFaites(undefined); return; }
    learnAPI.lessons().then((r) => setFaites(new Set(Object.keys(r.lessons || {})))).catch(() => {});
  }, [isAuthenticated]);

  const nb = faites ? ORDRE.filter((n) => estFaite(faites, n)).length : 0;
  const prochaine = ORDRE.find((n) => DISPONIBLES.has(n) && !estFaite(faites, n));

  return (
    <>
      <Bande
        titre="Apprendre le trading, une leçon après l’autre"
        sous={isAuthenticated
          ? `${nb === 0 ? "Aucune leçon terminée pour l’instant" : `${nb} leçon${nb > 1 ? "s" : ""} terminée${nb > 1 ? "s" : ""}`}, sur ${FICHES.length}.`
          : `${FICHES.length} leçons gratuites, sans compte, avec des graphiques à manipuler et un quiz.`}
        nord="content"
      >
        {prochaine && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button href={`/lecon/${prochaine}`}>{nb === 0 ? "Commencer" : "Reprendre"}</Button>
            <span className="font-semibold">{soigner(fiche(prochaine)!.titre)}</span>
          </div>
        )}
      </Bande>
      <Sommaire faites={faites} />
    </>
  );
}
