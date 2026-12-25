"use client";

import { useEffect, useState } from "react";
import { Lien } from "@/components/app/Lien";
import { CaptenLogo } from "@/components/design-system/Logo";
import { Nord } from "@/components/design-system/Nord";

const DEFAUT = "Le site est fermé le temps d’une mise à jour. Revenez dans un moment.";

const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit" });
/** « dans 2 h 05 », « dans 12 min », « d’une minute à l’autre ». Jamais de secondes : personne ne sait finir à la seconde. */
function reste(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  if (min <= 1) return "d’une minute à l’autre";
  if (min < 60) return `dans ${min}\u00a0min`;
  return `dans ${Math.floor(min / 60)}\u00a0h\u00a0${String(min % 60).padStart(2, "0")}`;
}

/** Le site est fermé : pourquoi, jusqu'à quand si on le sait, et ce qui ne bouge pas. La page se relit toute seule. */
export function MaintenanceScreen({ message, endTime }: { message?: string; endTime?: string }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  const fin = endTime ? new Date(endTime).getTime() : NaN;

  return (
    <div className="cap cadre">
      <header className="tete" data-visiteur=""><span className="logo"><CaptenLogo /></span></header>
      <main className="porte-page">
        <Nord humeur="dort" taille={178} className="porte-nord" />
        <div className="porte-carte">
          <h1>Le site est en pause.</h1>
          <p className="mt-3 text-[1.125rem]" role="status">{message || DEFAUT}</p>
          {Number.isFinite(fin) && (
            <p className="mt-5 text-[1.375rem] leading-tight" style={{ fontFamily: "var(--titre)", fontWeight: 800 }}>
              Retour prévu {fin > maintenant ? `à ${HEURE.format(fin).replace(":", "\u00a0h\u00a0")}, ${reste(fin - maintenant)}` : "d’une minute à l’autre"}.
            </p>
          )}
          <p className="mt-5">Votre compte, vos positions et votre journal n’ont pas bougé. Cette page se rouvre toute seule.</p>
        </div>
        <Lien href="/login" className="cap-lien mt-6 inline-flex min-h-[44px] items-center">Accès de l’équipe</Lien>
      </main>
    </div>
  );
}
