"use client";

import { useEffect, useState } from "react";
import { adminAPI } from "@/lib/api";
import { Panel, Text } from "@/components/design-system";
import { Confier } from "./Confier";
import { Repli } from "./Repli";
import { pluriel, quand } from "./outils";

type Erreur = { a: string; route: string; erreur: string; detail: string };
type Panne = { a: string; ou: string; quoi: string; fois: number; sur: string[] };

const fois = (p: Panne) => (p.fois > 1 ? `${p.fois.toLocaleString("fr-FR")} fois` : "une fois");
/** Ce qu'on transmet : la page touchée, le genre d'erreur et l'heure. Pas le détail d'une erreur du serveur : il peut citer quelqu'un. */
const aTransmettre = (erreurs: Erreur[], pannes: Panne[]) => ["Bonjour, sur CaptenTDB :",
  ...(erreurs.length ? [`Le serveur a renvoyé ${pluriel(erreurs.length, "erreur")} depuis son dernier démarrage. Les dernières :`,
    ...erreurs.slice(0, 5).map((e) => `${quand(e.a)}, ${e.route}, ${e.erreur}`)] : []),
  ...(pannes.length ? [`${pluriel(pannes.length, "panne")} dans les pages, vues chez des visiteurs. Les dernières :`,
    ...pannes.slice(0, 5).map((p) => `${quand(p.a)}, ${p.ou}, ${p.quoi}, ${fois(p)}, ${p.sur.join(" ; ")}`)] : []),
].join("\n");

function Liste({ lignes }: Readonly<{ lignes: { cle: string; titre: string; detail: string }[] }>) {
  return (
    <ul className="cap-lignes mt-1">
      {lignes.map((l) => (
        <li key={l.cle} className="py-3 first:pt-0">
          <p className="break-words text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{l.titre}</p>
          <Text size="caption" className="mt-0.5 break-words">{l.detail}</Text>
        </li>
      ))}
    </ul>
  );
}

/**
 * Ce qui a cassé depuis le dernier démarrage : dans le serveur, et dans les pages, chez les visiteurs. L'équipe est
 * prévenue d'elle-même quand les erreurs du serveur s'enchaînent (cinq en dix minutes) ; ici, on voit s'il y en a, et on
 * les confie à qui sait les lire. Une panne de page dit où et avec quel navigateur, jamais chez qui.
 */
export function ErreursRecentes() {
  const [tout, setTout] = useState<{ erreurs: Erreur[]; pannes: Panne[] } | null>(null);
  const [rate, setRate] = useState(false);
  useEffect(() => {
    Promise.all([adminAPI.erreurs(), adminAPI.pannes()]).then(([erreurs, pannes]) => setTout({ erreurs, pannes })).catch(() => setRate(true));
  }, []);
  const { erreurs, pannes } = tout ?? { erreurs: [], pannes: [] };

  return (
    <Panel title="Erreurs du site" hint="Vous êtes prévenu dès que cinq erreurs du serveur tombent en dix minutes.">
      {rate ? <Text size="small" tone="ink">La liste n’a pas pu être lue. Réessayez dans un instant.</Text>
        : !tout ? <Text size="small">Chargement…</Text>
        : !erreurs.length && !pannes.length ? <Text size="small" tone="ink">Aucune erreur depuis le dernier démarrage du serveur.</Text>
        : (
          <>
            {erreurs.length > 0 && (
              <>
                <Text tone="ink" className="font-semibold">{pluriel(erreurs.length, "erreur")} du serveur depuis son dernier démarrage.</Text>
                <Text size="small" tone="ink" className="mt-1">La dernière&nbsp;: {quand(erreurs[0].a)}.</Text>
              </>
            )}
            {pannes.length > 0 && (
              <div className={erreurs.length ? "mt-4" : ""}>
                <Text tone="ink" className="font-semibold">{pluriel(pannes.length, "panne")} dans les pages, {pannes.length > 1 ? "vues" : "vue"} chez des visiteurs.</Text>
                <Text size="small" tone="ink" className="mt-1">La dernière&nbsp;: {quand(pannes[0].a)}, avec {pannes[0].sur[pannes[0].sur.length - 1]}.</Text>
              </div>
            )}
            <Text size="small" tone="ink" className="mt-3">À confier à la personne qui gère le serveur.</Text>
            <Confier message={aTransmettre(erreurs, pannes)} />
            <Repli titre="Le détail technique" className="mt-4">
              <Liste lignes={[
                ...erreurs.map((e, i) => ({ cle: `e${i}`, titre: e.route, detail: `${quand(e.a)}, ${e.erreur}${e.detail ? `. ${e.detail}` : ""}` })),
                ...pannes.map((p, i) => ({ cle: `p${i}`, titre: p.ou, detail: `${quand(p.a)}, ${fois(p)}, ${p.sur.join(" ; ")}. ${p.quoi}` })),
              ]} />
            </Repli>
          </>
        )}
    </Panel>
  );
}
