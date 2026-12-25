"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { ListeSuggestions, useAssetSuggestions, useFermetureExterieure } from "./assetSearch";

/** Où mène un actif choisi : on reste sur la page qui sait le recevoir, sinon on ouvre sa fiche dans l'espace. */
function adresse(pathname: string | null, symbole: string): string {
  const s = encodeURIComponent(symbole);
  if (pathname === "/analysis" || pathname === "/trading") return `${pathname}?symbol=${s}`;
  return `/espace/actif/${s}`;
}

/** La loupe de l'en-tête : un champ s'ouvre dessous, et propose les actifs du catalogue. Ctrl ou Cmd + K l'ouvre aussi. */
export function Recherche() {
  const router = useRouter();
  const pathname = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const boite = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const s = useAssetSuggestions(texte);

  const fermer = () => { setOuvert(false); setTexte(""); s.vider(); };
  useFermetureExterieure(boite, ouvert, fermer);
  useEffect(() => { if (ouvert) champ.current?.focus(); }, [ouvert]);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOuvert(true); }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, []);

  const aller = (symbole: string) => {
    const vers = adresse(pathname, symbole);
    fermer();
    if (vers.startsWith("/espace")) window.location.assign(vers); else router.push(vers);
  };

  return (
    <div ref={boite} className="relative" onKeyDown={(e) => { if (e.key === "Escape" && ouvert) { fermer(); bouton.current?.focus(); } }}>
      <button ref={bouton} type="button" className="rond" aria-label="Chercher un actif" aria-expanded={ouvert} onClick={() => (ouvert ? fermer() : setOuvert(true))}>
        <Search aria-hidden />
      </button>
      {ouvert && (
        <div className="volet p-3">
          <form role="search" onSubmit={(e) => { e.preventDefault(); if (s.choisi) aller(s.choisi.symbol); }}>
            <input
              ref={champ}
              className="cap-champ"
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              onKeyDown={s.touche}
              placeholder="Apple, or, bitcoin…"
              aria-label="Chercher un actif"
              role="combobox"
              aria-expanded={s.ouvert}
              aria-controls="recherche-liste"
              aria-autocomplete="list"
              autoComplete="off"
            />
          </form>
          {s.ouvert && texte.trim().length >= 2 && (
            <ListeSuggestions id="recherche-liste" requete={texte} hits={s.hits} actif={s.actif} cherche={s.cherche} onSurvol={s.setActif} onChoisir={aller} className="mt-2" dansUnVolet />
          )}
        </div>
      )}
    </div>
  );
}
