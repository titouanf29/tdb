"use client";

import { useCallback, useEffect, useState } from "react";

const CLE = "tdb_animations";

/**
 * « Couper les animations », un réglage du navigateur. Toutes ses copies restent d'accord sans recharger la page, et la
 * classe `anim-off` sur <html> arrête aussi les mouvements écrits en CSS. Le réglage de l'appareil compte autant.
 */
export function useAnimationsEnabled(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(true);

  useEffect(() => {
    const lire = () => {
      let v = true;
      try { v = localStorage.getItem(CLE) !== "off"; } catch { /* navigation privée : on garde le défaut */ }
      setOn(v);
      const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      document.documentElement.classList.toggle("anim-off", !v || !!reduit);
    };
    lire();
    window.addEventListener("tdb-animations", lire);
    return () => window.removeEventListener("tdb-animations", lire);
  }, []);

  const set = useCallback((v: boolean) => {
    try { localStorage.setItem(CLE, v ? "on" : "off"); } catch { /* navigation privée */ }
    setOn(v);
    window.dispatchEvent(new Event("tdb-animations"));
  }, []);

  return [on, set];
}
