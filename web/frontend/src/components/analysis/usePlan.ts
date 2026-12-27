"use client";

import { useEffect, useRef, useState } from "react";
import { walletAPI, type Analysis, type Position } from "@/lib/api";
import { useSettings } from "@/lib/SettingsContext";
import { directionLabel } from "@/lib/explain";
import { fraisDe, tauxTaxe } from "@/lib/frais";
import { RISQUE, niveauRisque, tailleSelonRisque } from "@/lib/risque";
import { noterGeste } from "@/lib/parcours";

/**
 * Le plan du moteur, mis à la taille du compte : ce qu'il propose ou refuse, la somme que cela fait avec le risque choisi,
 * la position déjà ouverte sur cet actif, et l'adresse de l'ordre prêt. Le calcul est le même pour les trois versions.
 */
export function usePlan(a: Analysis, cours: number) {
  const { settings } = useSettings();
  const niveau = niveauRisque(settings.riskLevel), pct = RISQUE[niveau].pct;

  // Un plan dégénéré (objectif sous zéro en mensuel, actif sans cotation) n'est pas montré : une ligne absurde disqualifie la page.
  const plan = a.risk?.suggested_sl != null && a.risk?.suggested_tp != null && !a.risk.degenere ? a.risk : null;
  const blocage = a.tradeability?.blockers?.[0] ?? null;
  // C'est le MOTEUR qui décide : pour un profil agressif en journalier, il propose l'achat dès 55 (_risque.py) et le dit.
  const propose = !!plan && !plan.illustratif && !blocage;
  const vente = plan?.direction === "SHORT";

  const [solde, setSolde] = useState<{ compte: number; disponible: number } | null>(null);
  const [ouverte, setOuverte] = useState<Position | null>(null);
  useEffect(() => {
    let vit = true;
    setOuverte(null);
    walletAPI.getBalance().then((b) => { if (vit) setSolde({ compte: b.total_equity ?? b.balance, disponible: b.balance }); }).catch(() => {});
    walletAPI.getPositions("open")
      .then((r) => { if (vit) setOuverte((r.positions || []).find((p) => p.symbol.toUpperCase() === a.symbol.toUpperCase()) ?? null); })
      .catch(() => {});
    return () => { vit = false; };
  }, [a.symbol]);

  // La taxe française ne touche que l'achat d'une grande action de Paris : la fiche et l'ordre avancé la comptent, le plan aussi.
  const frais = fraisDe(settings.broker, settings.orderFee, a.symbol, false), taxe = vente ? 0 : tauxTaxe(a.symbol);
  const taille = solde && plan ? tailleSelonRisque(solde.compte, solde.disponible, pct, cours, plan.suggested_sl, frais, taxe) : null;
  const perte = taille ? taille.perte : solde ? (solde.compte * pct) / 100 : null;

  // Quand l'argent disponible limite la taille, la perte fait moins que le risque choisi : on dit la vraie part du compte.
  const part = taille?.plafonnee && solde && perte != null ? Math.round((perte / solde.compte) * 1000) / 10 : pct;

  const sens = a.risk?.direction ?? (directionLabel(a).tone === "down" ? "SHORT" : "LONG");
  const href = `/trading?symbol=${encodeURIComponent(a.symbol)}&direction=${sens}` +
    (plan ? `&sl=${plan.suggested_sl}&tp=${plan.suggested_tp}` : "") + `&from=analysis&risk=${pct}`;

  return { plan, blocage, propose, vente, niveau, pct, part, frais, taxe, taille, perte, ouverte, href };
}

/** Le premier parcours (lib/parcours.ts) : « analyser un actif » est fait quand l'avis a été VU, pas seulement chargé. */
export function useVu<T extends HTMLElement>() {
  const carte = useRef<T | null>(null);
  useEffect(() => {
    const el = carte.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { noterGeste("analyse"); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return carte;
}
