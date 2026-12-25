import type { Bloc, LeconSerie } from "./types";

/**
 * Une leçon entière, coupée à ses sous-titres.
 *
 * Tout le monde a les mêmes morceaux et les mêmes ancres ; seul un débutant connecté les ouvre un par un
 * (components/cours/LeconVue). La durée de chacun est sa part de la durée de la leçon.
 */
export interface Morceau {
  id: string;
  titre: string;
  blocs: Bloc[];
  /** En minutes, jamais moins d’une. */
  minutes: number;
}

export interface Groupe {
  id: string;
  /** Vide quand la leçon n’a qu’une partie. */
  titre: string;
  /** Ce que la partie dit avant son premier sous-titre. */
  avant: Bloc[];
  morceaux: Morceau[];
}

/** Le résumé et les questions, au bout de la leçon : deux minutes de sa durée. */
const FIN = 2;

const signes = (html = "") => html.replace(/<[^>]*>/g, "").length;
const somme = (textes: (string | undefined)[]) => textes.reduce((s, x) => s + signes(x), 0);

/** Ce qu’un bloc demande, en signes lus : un graphique se regarde, un exercice se fait. */
function poids(b: Bloc): number {
  switch (b.t) {
    case "p":
    case "piege": return signes(b.html);
    case "exemple": return somme([b.titre, b.html]);
    case "nimbo": return signes(b.texte);
    case "liste": return somme(b.items);
    case "graphique": return 250 + signes(b.legende);
    case "scenes": return somme(b.scenes.map((s) => s.legende)) + 200 * b.scenes.length;
    case "outil": return 700 + signes(b.consigne);
    case "tableau": return somme([...b.entetes, ...b.lignes.flat()]);
    case "qr": return somme(b.items.flatMap((x) => [x.q, x.r]));
    default: return 0;
  }
}

export function decouper(lecon: LeconSerie, duree: number): Groupe[] {
  const poidsDe = (blocs: Bloc[]) => blocs.reduce((s, b) => s + poids(b), 0);
  const total = lecon.parties.reduce((s, p) => s + poidsDe(p.blocs), 0) || 1;
  const minutes = (blocs: Bloc[]) => Math.max(1, Math.round((poidsDe(blocs) / total) * (duree - FIN)));

  return lecon.parties.map((p, i) => {
    const id = `partie-${i + 1}`;
    const debuts = p.blocs.flatMap((b, k) => (b.t === "h" ? [k] : []));
    return {
      id,
      titre: p.titre,
      avant: p.blocs.slice(0, debuts[0] ?? p.blocs.length),
      morceaux: debuts.map((k, j) => {
        const blocs = p.blocs.slice(k + 1, debuts[j + 1] ?? p.blocs.length);
        return { id: `${id}-${j + 1}`, titre: (p.blocs[k] as Extract<Bloc, { t: "h" }>).texte, blocs, minutes: minutes(blocs) };
      }),
    };
  });
}
