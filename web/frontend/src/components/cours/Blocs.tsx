"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Bloc } from "@/lib/cours/types";
import { lier, nommer } from "@/lib/cours/liens";
import { Button, Nord, useMouvementReduit } from "@/components/design-system";
import { GraphiqueEcole, type ConfigGraphique } from "./GraphiqueEcole";

/** Le texte d’une leçon, écrit par nous : quelques balises de mise en valeur seulement. */
export function Html({ html, className, as = "p" }: { html: string; className?: string; as?: "p" | "span" | "div" }) {
  const T = as;
  return <T className={className} dangerouslySetInnerHTML={{ __html: lier(html) }} />;
}

/** Une chose à part dans le texte : un exemple chiffré, un piège. La couleur du fond dit laquelle, son titre aussi. */
function Encart({ titre, fond, children }: { titre: string; fond: string; children: React.ReactNode }) {
  return (
    <div className="my-7 rounded-[22px] px-5 py-4 sm:px-6 sm:py-5" style={{ backgroundColor: fond }}>
      <p className="cap-encart-titre mb-1">{titre}</p>
      <div className="cours-texte text-[1.0625rem] leading-[1.6]" style={{ color: "var(--cap-ink)" }}>{children}</div>
    </div>
  );
}

/** Les graphiques et les exercices sont posés sur une carte blanche, qui déborde un peu du texte sur un grand écran. */
const CARTE = "rounded-[26px] bg-[color:var(--craie)] p-3 sm:p-6 xl:-mx-6";

/** Un graphique qui avance d’étape en étape. Quand seule la partie visible change, le temps défile. */
export function Scenes({ titre, scenes }: { titre?: string; scenes: { legende: string; cfg: ConfigGraphique }[] }) {
  const [k, setK] = useState(0);
  const reduce = useMouvementReduit();
  const s = scenes[k];
  const cible = s.cfg.jusqua ?? s.cfg.bougies.length - 1;
  const [jusqua, setJusqua] = useState(cible);
  const prec = useRef(cible);

  useEffect(() => {
    const depart = prec.current;
    prec.current = cible;
    if (reduce || cible <= depart) { setJusqua(cible); return; }
    let raf = 0;
    const t0 = performance.now();
    const duree = Math.min(4500, 110 * (cible - depart));
    const pas = (t: number) => {
      const f = Math.min(1, (t - t0) / duree);
      setJusqua(Math.round(depart + (cible - depart) * f));
      if (f < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [cible, reduce]);

  return (
    <figure className={`my-8 ${CARTE}`}>
      {titre && <figcaption className="cap-encart-titre mb-3 px-1">{titre}</figcaption>}
      <GraphiqueEcole {...s.cfg} jusqua={jusqua} />
      <p className="mt-4 min-h-[3.1em] px-1 text-[1.0625rem] leading-normal" aria-live="polite" dangerouslySetInnerHTML={{ __html: lier(s.legende) }} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
        <span className="font-semibold" style={{ color: "var(--cap-ink-3)" }}>Étape {k + 1} sur {scenes.length}</span>
        <div className="flex items-center gap-2">
          {k > 0 && (
            <button type="button" onClick={() => setK(k - 1)} aria-label="Étape précédente" data-btn="secondary" data-taille="sm" className="!px-3.5"><ArrowLeft aria-hidden className="h-5 w-5" /></button>
          )}
          {k < scenes.length - 1
            ? <Button size="sm" onClick={() => setK(k + 1)}>Étape suivante</Button>
            : <Button size="sm" variant="secondary" onClick={() => setK(0)}>Revoir</Button>}
        </div>
      </div>
    </figure>
  );
}

/** `niveau` : celui des sous-titres. 3 sous une partie titrée (h2), 2 quand
 *  la leçon n’a qu’une partie, pour ne jamais sauter de h1 à h3. */
export function Blocs({ blocs, niveau = 3, sansNord = false }: Readonly<{ blocs: Bloc[]; niveau?: 2 | 3; sansNord?: boolean }>) {
  const Sous = `h${niveau}` as "h2" | "h3";
  const Carte = `h${niveau + 1}` as "h3" | "h4";
  return (
    <>
      {blocs.map((b, i) => {
        switch (b.t) {
          case "p":
            return <Html key={i} html={b.html} className="cours-texte my-4 text-[1.125rem] leading-[1.65]" />;
          case "h":
            return <Sous key={i} className="mb-2 mt-10 text-[1.4375rem]">{nommer(b.texte)}</Sous>;
          case "liste": {
            const L = b.numerotee ? "ol" : "ul";
            return (
              <L key={i} className={`cours-texte my-4 space-y-2 pl-6 text-[1.125rem] leading-[1.6] ${b.numerotee ? "list-decimal" : "list-disc"}`}>
                {b.items.map((it, j) => <li key={j} dangerouslySetInnerHTML={{ __html: lier(it) }} />)}
              </L>
            );
          }
          case "exemple":
            return <Encart key={i} titre={nommer(b.titre ?? "Un exemple chiffré")} fond="#DDECEA"><Html html={b.html} as="div" /></Encart>;
          case "piege":
            return <Encart key={i} titre="Le piège" fond="#F9DFD5"><Html html={b.html} as="div" /></Encart>;
          case "nimbo":
            return sansNord ? null : (
              <div key={i} className="my-7 flex items-end gap-3">
                <Nord humeur={b.humeur ?? "pointe"} taille={84} className="-ml-2 flex-none" />
                <p className="cours-texte mb-2 rounded-[22px] rounded-bl-[6px] bg-[color:var(--craie)] px-5 py-3.5 text-[1.0625rem] leading-[1.55]" dangerouslySetInnerHTML={{ __html: lier(b.texte) }} />
              </div>
            );
          case "graphique":
            return (
              <figure key={i} className={`my-8 ${CARTE}`}>
                <GraphiqueEcole {...b.cfg} />
                {b.legende && <figcaption className="mt-3 px-1 text-[1rem]" style={{ color: "var(--cap-ink-2)" }} dangerouslySetInnerHTML={{ __html: lier(b.legende) }} />}
              </figure>
            );
          case "scenes":
            return <Scenes key={i} titre={b.titre && nommer(b.titre)} scenes={b.scenes} />;
          case "outil":
            return (
              <section key={i} className={`exo my-9 ${CARTE} !p-5 sm:!p-7`}>
                <Carte className="text-[1.375rem]">{nommer(b.titre)}</Carte>
                {b.consigne && <p className="mt-1.5" style={{ color: "var(--cap-ink-2)" }} dangerouslySetInnerHTML={{ __html: lier(b.consigne) }} />}
                <div className="mt-4">{b.el}</div>
              </section>
            );
          case "tableau":
            return (
              // Au téléphone, un tableau de plus de deux colonnes défile : le clavier doit pouvoir le faire aussi.
              <figure key={i} className={`my-7 overflow-x-auto ${CARTE}`} tabIndex={b.entetes.length > 2 ? 0 : undefined}>
                <table className={`w-full border-collapse text-[1rem] ${b.entetes.length > 2 ? "min-w-[420px]" : ""}`}>
                  <thead>
                    <tr>{b.entetes.map((e, j) => <th key={j} className="border-b px-3 py-2 text-left font-bold" style={{ borderColor: "var(--cap-line-strong)", color: "var(--cap-ink)" }}>{nommer(e)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.lignes.map((l, j) => (
                      <tr key={j}>{l.map((c, m) => <td key={m} className="border-b px-3 py-2.5 align-top" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-2)" }} dangerouslySetInnerHTML={{ __html: lier(c) }} />)}</tr>
                    ))}
                  </tbody>
                </table>
                {b.legende && <figcaption className="mt-3 px-1 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>{nommer(b.legende)}</figcaption>}
              </figure>
            );
          case "qr":
            return (
              <dl key={i} className="cap-qr my-7">
                {b.items.map((it, j) => (
                  <div key={j} className="cap-qr-item">
                    <dt>{nommer(it.q)}</dt>
                    <dd dangerouslySetInnerHTML={{ __html: lier(it.r) }} />
                  </div>
                ))}
              </dl>
            );
          default:
            return null;
        }
      })}
    </>
  );
}
