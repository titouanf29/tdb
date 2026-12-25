"use client";

import { useEffect, useState } from "react";
import { getToken } from "./auth";

/**
 * La couleur, le foulard de Nord et la taille du texte choisis dans « Mon espace », repris par les pages React.
 *
 * Ils vivent sur le compte (GET /api/espace). Une copie reste dans le navigateur pour que la page s'ouvre tout de suite
 * à la bonne couleur : app/layout.tsx la relit avant le premier affichage, ce fichier la remet à jour ensuite.
 * Les couleurs elles-mêmes sont dans styles/cadre.css, une règle par `data-teinte`.
 */
export const CLE_TEINTE = "tdb_teinte";
export interface Teinte { couleur: string; foulard: string | null; taille: number; niveau: number; nom: string }

const COULEURS = ["crypto", "europe", "usa", "or", "devises", "prune", "ardoise"];
const EVT = "tdb-teinte";

export function lireTeinte(): Teinte | null {
  try { return JSON.parse(localStorage.getItem(CLE_TEINTE) || "null"); } catch { return null; }
}

function poser(t: Teinte | null) {
  const h = document.documentElement;
  if (t && COULEURS.includes(t.couleur)) h.dataset.teinte = t.couleur; else delete h.dataset.teinte;
  if (t?.foulard && /^#[0-9a-f]{6}$/i.test(t.foulard)) h.style.setProperty("--foulard", t.foulard); else h.style.removeProperty("--foulard");
  if (t) h.dataset.niveau = String(t.niveau); else delete h.dataset.niveau;
  if (t && t.taille > 100) h.dataset.taille = String(t.taille); else delete h.dataset.taille;
}

export function oublierTeinte() {
  try { localStorage.removeItem(CLE_TEINTE); } catch { /* navigation privée */ }
  poser(null);
  window.dispatchEvent(new Event(EVT));
}

let demande: Promise<void> | null = null;
/** Une seule lecture par ouverture du site : changer de page React n'en refait pas. */
function relire(): Promise<void> {
  demande ??= (async () => {
    const jeton = getToken();
    if (!jeton) return;
    const r = await fetch("/api/espace", { headers: { Authorization: `Bearer ${jeton}` } });
    if (!r.ok) throw new Error(String(r.status));
    const { reglages, profil, moi } = await r.json();
    const t: Teinte = {
      couleur: reglages?.couleur || profil?.mondes?.[0] || "europe",
      foulard: reglages?.foulard || null,
      taille: Number(reglages?.taille) || 100,
      niveau: Number(profil?.niveau ?? 1),
      nom: moi?.prenom || "",
    };
    try { localStorage.setItem(CLE_TEINTE, JSON.stringify(t)); } catch { /* navigation privée */ }
    poser(t);
    window.dispatchEvent(new Event(EVT));
  })().catch(() => { demande = null; });
  return demande;
}

/** Un réglage du compte vient de changer (le niveau) : relire sans attendre la prochaine ouverture. */
export function relireTeinte() { demande = null; return relire(); }

/** La teinte du compte, d'abord la copie du navigateur, puis celle du serveur. `null` au premier rendu et sans compte. */
export function useTeinte(): Teinte | null {
  const [t, setT] = useState<Teinte | null>(null);
  useEffect(() => {
    const maj = () => setT(lireTeinte());
    maj();
    window.addEventListener(EVT, maj);
    void relire();
    return () => window.removeEventListener(EVT, maj);
  }, []);
  return t;
}
