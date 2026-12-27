"use client";

import { useEffect, useState } from "react";
import { adminAPI } from "@/lib/api";
import { Panel, Text } from "@/components/design-system";
import { Confier } from "./Confier";
import { Repli } from "./Repli";
import { pluriel, quand } from "./outils";

type Erreur = { a: string; route: string; erreur: string; detail: string };

/** Ce qu'on transmet : la page touchée, le genre d'erreur et l'heure. Pas le détail : il peut citer quelqu'un. */
const aTransmettre = (l: Erreur[]) =>
  `Bonjour, sur CaptenTDB, le serveur a renvoyé ${pluriel(l.length, "erreur")} depuis son dernier démarrage. Les dernières :\n${
    l.slice(0, 5).map((e) => `${quand(e.a)}, ${e.route}, ${e.erreur}`).join("\n")}`;

/**
 * Les dernières erreurs du serveur, depuis son dernier démarrage. L'équipe est prévenue d'elle-même quand elles
 * s'enchaînent (cinq en dix minutes) ; ici, on voit s'il y en a, et on les confie à qui sait les lire.
 */
export function ErreursRecentes() {
  const [liste, setListe] = useState<Erreur[] | null>(null);
  const [rate, setRate] = useState(false);
  useEffect(() => { adminAPI.erreurs().then(setListe).catch(() => setRate(true)); }, []);

  return (
    <Panel title="Erreurs du site" hint="Vous êtes prévenu dès que cinq tombent en dix minutes.">
      {rate ? <Text size="small" tone="ink">La liste n’a pas pu être lue. Réessayez dans un instant.</Text>
        : !liste ? <Text size="small">Chargement…</Text>
        : !liste.length ? <Text size="small" tone="ink">Aucune erreur depuis le dernier démarrage du serveur.</Text>
        : (
          <>
            <Text tone="ink" className="font-semibold">{pluriel(liste.length, "erreur")} depuis le dernier démarrage du serveur.</Text>
            <Text size="small" tone="ink" className="mt-1">La dernière&nbsp;: {quand(liste[0].a)}. À confier à la personne qui gère le serveur.</Text>
            <Confier message={aTransmettre(liste)} />
            <Repli titre="Le détail technique" className="mt-4">
              <ul className="cap-lignes mt-1">
                {liste.map((e, i) => (
                  <li key={i} className="py-3 first:pt-0">
                    <p className="break-words text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{e.route}</p>
                    <Text size="caption" className="mt-0.5 break-words">{quand(e.a)}, {e.erreur}{e.detail ? `. ${e.detail}` : ""}</Text>
                  </li>
                ))}
              </ul>
            </Repli>
          </>
        )}
    </Panel>
  );
}
