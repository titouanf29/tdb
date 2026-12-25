"use client";

import { useEffect } from "react";
import { welcomeBackAPI } from "@/lib/api";

/**
 * Quand on quitte le site (onglet caché, fermé, téléphone verrouillé), l'état
 * du compte devient la base de la prochaine visite. Au plus une fois toutes
 * les dix minutes : passer d'un onglet à l'autre ne doit pas solliciter le
 * serveur à chaque fois.
 */
export function useSignalDepart(actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    const CLE = "tdb_dernier_depart";
    const partir = (e: Event) => {
      if (e.type !== "pagehide" && document.visibilityState !== "hidden") return;
      try {
        const avant = Number(localStorage.getItem(CLE) || 0);
        if (Date.now() - avant < 10 * 60_000) return;
        localStorage.setItem(CLE, String(Date.now()));
      } catch { /* navigation privée : on signale quand même */ }
      welcomeBackAPI.activite();
    };
    document.addEventListener("visibilitychange", partir);
    window.addEventListener("pagehide", partir);
    return () => {
      document.removeEventListener("visibilitychange", partir);
      window.removeEventListener("pagehide", partir);
    };
  }, [actif]);
}
