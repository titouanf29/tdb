"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { learnAPI, type LessonRecord } from "@/lib/api";
import { MODULE_SERIE, chapitreDe, cleLecon, fiche, voisines } from "@/lib/cours/catalogue";
import type { LeconSerie } from "@/lib/cours/types";
import { decouper } from "@/lib/cours/morceaux";
import { etatDe } from "@/lib/cours/suivi";
import { Bande, Button, Lien, Nord } from "@/components/design-system";
import { useTeinte } from "@/lib/teinte";
import { Quiz } from "@/components/learn/Quiz";
import { Blocs } from "./Blocs";
import { Continuer, Pli, usePlis } from "./Pli";
import { lier, nommer, place, soigner } from "@/lib/cours/liens";

const titres = "text-[clamp(1.625rem,2.4vw,2.125rem)]";

/**
 * Une leçon de la série, en entier : l’accroche de la vidéo, les parties, les
 * mots des traders, ce qu’il faut retenir, le quiz, et de quoi pratiquer sur
 * le site. Lisible sans compte : c’est la page où arrive un visiteur venu de
 * la vidéo.
 *
 * Avec un compte, c’est aussi la suite de la leçon courte de l’espace
 * (src/facade/espace/apprendre.js) : la page dit où l’on en est, ramène aux
 * leçons, et garde la leçon entière une fois lue. Un débutant l’ouvre partie
 * par partie (Pli.tsx).
 */

export function LeconVue({ lecon }: { lecon: LeconSerie }) {
  const f = fiche(lecon.numero)!;
  const ch = chapitreDe(lecon.numero);
  const { avant, apres } = voisines(lecon.numero);
  // Le numéro de la vidéo reste dans l’adresse ; à l’écran, la place dans le chapitre.
  const pl = place(lecon.numero);
  const aPratique = !!lecon.pratique && lecon.pratique.length > 0;
  const quiz = lecon.quiz.map((q) => ({ ...q, question: nommer(q.question), options: q.options.map(nommer), explanation: nommer(q.explanation) }));
  const { isAuthenticated } = useAuth();
  const cle = cleLecon(lecon.numero);
  const [suivi, setSuivi] = useState<LessonRecord | null>(null);
  const [envoi, setEnvoi] = useState<{ note?: number; etat: "part" | "rate" } | null>(null);
  const etat = isAuthenticated ? etatDe(suivi) : null;

  useEffect(() => {
    if (!isAuthenticated) return;
    learnAPI.lessons().then((r) => setSuivi(r.lessons[`${MODULE_SERIE}/${cle}`] ?? null)).catch(() => {});
  }, [isAuthenticated, cle]);

  /** La leçon entière est lue : par ses questions (avec la note, sur 100), ou parce que la personne le dit. */
  const terminer = (note?: number) => {
    if (!isAuthenticated) return;
    setEnvoi({ note, etat: "part" });
    learnAPI.complete(MODULE_SERIE, cle, note).then((r) => { setSuivi(r); setEnvoi(null); }).catch(() => setEnvoi({ note, etat: "rate" }));
  };

  const niveau = useTeinte()?.niveau;
  const brut = niveau === 2; // « je trade déjà » : le texte, sans Nord
  const plusieurs = lecon.parties.length > 1;
  const groupes = useMemo(() => decouper(lecon, parseInt(f.duree, 10)), [lecon, f.duree]);
  const morceaux = useMemo(() => groupes.flatMap((g) => g.morceaux), [groupes]);
  const plis = usePlis(useMemo(() => morceaux.map((m) => m.id), [morceaux]), isAuthenticated && niveau === 0);
  const ancres = [
    ...(plusieurs ? groupes : morceaux).map((m) => ({ id: m.id, titre: nommer(m.titre) })),
    { id: "retenir", titre: "À retenir" },
    { id: "mots", titre: "Les mots des traders" },
    { id: "quiz", titre: "Vérifier" },
  ];

  return (
    <article>
      <Bande
        fil={<>{!isAuthenticated && <Lien href="/cours">Les leçons</Lien>}{ch && <span>{soigner(ch.titre)}{pl ? `, leçon ${pl.rang} sur ${pl.total}` : ""}</span>}</>}
        titre={soigner(f.titre)}
        sous={nommer(lecon.accroche)}
        nord={brut ? undefined : "pointe"}
      >
        <p className="mt-3 font-semibold">
          {f.duree} de lecture
          {etat === "essentiel" && " · Essentiel vu"}
          {etat === "terminee" && ` · Terminée${suivi?.quiz_score != null ? `, quiz ${Math.round((suivi.quiz_score * quiz.length) / 100)} sur ${quiz.length}` : ""}`}
        </p>
      </Bande>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,44rem)_minmax(0,1fr)] lg:gap-20">
        <div className="min-w-0">
          <p className="mb-8 text-[1.25rem] font-semibold leading-normal">{nommer(lecon.promesse)}</p>
          {groupes.map((g) => (
            <section key={g.id} id={g.id} className="scroll-mt-28">
              {plusieurs && <h2 className={`mb-2 mt-14 ${titres}`}>{nommer(g.titre)}</h2>}
              <Blocs blocs={g.avant} niveau={plusieurs ? 3 : 2} sansNord={brut} />
              {g.morceaux.map((m) => {
                const suivante = plis.suite(m.id);
                return (
                  <Pli key={m.id} {...plis.pli(m.id)} niveau={plusieurs ? 3 : 2} titre={nommer(m.titre)} detail={`${m.minutes}\u00a0min`} className="mb-2 mt-10 text-[1.4375rem]">
                    <Blocs blocs={m.blocs} niveau={plusieurs ? 3 : 2} sansNord={brut} />
                    {suivante && <Continuer titre={nommer(morceaux[morceaux.indexOf(m) + 1].titre)} onClick={suivante} />}
                  </Pli>
                );
              })}
            </section>
          ))}

          <section id="retenir" className="mt-14 scroll-mt-28 rounded-[30px] bg-[color:var(--petrole)] p-6 text-[color:var(--ivoire)] sm:p-8">
            <h2 className={titres}>À retenir</h2>
            <ul className="mt-4 space-y-3">
              {lecon.retenir.map((r, i) => (
                <li key={i} className="flex gap-3 text-[1.125rem] leading-normal">
                  <Check aria-hidden className="mt-[0.2em] h-5 w-5 flex-none text-[color:var(--corail)]" strokeWidth={3} />
                  <span dangerouslySetInnerHTML={{ __html: lier(r) }} />
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-14">
            <Pli {...plis.pli("mots")} niveau={2} titre="Les mots des traders" detail={`${lecon.mots.length} mots`} className={titres}>
              <dl className="mt-3 [&>*+*]:border-t [&>*+*]:border-[color:var(--cap-line)]">
                {lecon.mots.map((m) => (
                  <div key={m.terme} className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[13rem_minmax(0,1fr)]">
                    <dt className="font-bold">{nommer(m.terme)}{m.en && m.en.toLowerCase() !== m.terme.toLowerCase() && <span className="block font-medium" style={{ color: "var(--cap-ink-3)" }} lang="en">{m.en}</span>}</dt>
                    <dd style={{ color: "var(--cap-ink-2)" }}>{nommer(m.def)}</dd>
                  </div>
                ))}
              </dl>
            </Pli>
          </div>

          <section id="quiz" className="mt-14 scroll-mt-28 rounded-[30px] bg-[color:var(--craie)] p-5 sm:p-8">
            <h2 className={titres}>Vérifier que c’est clair</h2>
            {!isAuthenticated && <p className="mt-2" style={{ color: "var(--cap-ink-2)" }}>Avec un compte gratuit, votre progression est gardée.</p>}
            <div className="mt-5"><Quiz questions={quiz} onDone={terminer} /></div>
          </section>

          {isAuthenticated && (
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              {etat === "terminee"
                ? <p className="flex items-center gap-2 font-bold" style={{ color: "var(--cap-up)" }}><Check aria-hidden className="h-5 w-5 flex-none" strokeWidth={3} />Leçon terminée</p>
                : <Button variant="secondary" disabled={envoi?.etat === "part"} onClick={() => terminer(envoi?.note)}>{envoi?.note != null ? "Garder ma note" : "J’ai tout lu"}</Button>}
              <Button href="/espace/apprendre" variant="quiet">Revenir à mes leçons</Button>
              <p role="status" className="basis-full empty:hidden">{envoi?.etat === "rate" ? "Ce n’est pas parti. Réessayez dans un instant." : ""}</p>
            </div>
          )}

          {isAuthenticated && aPratique && (
            <section className="mt-14">
              <h2 className={titres}>Mettre en pratique</h2>
              <ul className="mt-3 [&>*+*]:border-t [&>*+*]:border-[color:var(--cap-line)]">
                {(lecon.pratique ?? []).map((p) => (
                  <li key={p.href} className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
                    <span className="min-w-0 flex-1">{nommer(p.texte)}</span>
                    <Button href={p.href} variant="secondary">{p.bouton}</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* La plupart arrivent ici depuis une vidéo ou un moteur de recherche : la suite, pour qui n’a pas de compte. */}
          {!isAuthenticated && (
            <section className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-4" aria-labelledby="essayer-titre">
              <Nord humeur="salue" taille={120} />
              <div className="min-w-[15rem] flex-1">
                <h2 id="essayer-titre" className={titres}>Essayez-le sur de vrais prix.</h2>
                <p className="mt-2">Un compte gratuit, 10&nbsp;000&nbsp;€ fictifs, et je vous explique ce que vous voyez.</p>
                <Button href="/register" className="mt-4">Créer mon compte</Button>
              </div>
            </section>
          )}

          <nav className="mt-14 grid gap-3 sm:grid-cols-2" aria-label="Leçons voisines">
            {avant ? <Voisine href={`/lecon/${avant.numero}`} mot="Avant" titre={soigner(avant.court)} /> : <span className="hidden sm:block" />}
            {apres && <Voisine href={`/lecon/${apres.numero}`} mot="Ensuite" titre={soigner(apres.court)} suite />}
          </nav>
        </div>

        <aside className="hidden lg:block">
          <nav className="sticky top-28" aria-labelledby="dans-lecon">
            <h2 id="dans-lecon" className="cap-encart-titre">Dans cette leçon</h2>
            <ol className="mt-2">
              {ancres.map((a) => <li key={a.id}><a href={`#${a.id}`} className="flex min-h-[44px] items-center py-1.5 leading-snug underline-offset-4 hover:underline" style={{ color: "var(--cap-ink-2)" }}>{a.titre}</a></li>)}
            </ol>
          </nav>
        </aside>
      </div>
    </article>
  );
}

function Voisine({ href, mot, titre, suite }: { href: string; mot: string; titre: string; suite?: boolean }) {
  return (
    <Lien href={href} className={`flex items-center gap-4 rounded-[22px] bg-[color:var(--craie)] px-5 py-4 transition-colors hover:bg-[color:var(--cap-surface-3)] ${suite ? "justify-between text-right sm:flex-row" : ""}`}>
      {!suite && <ArrowLeft aria-hidden className="h-5 w-5 flex-none" />}
      <span className={suite ? "ml-auto" : ""}>
        <span className="block" style={{ color: "var(--cap-ink-3)" }}>{mot}</span>
        <span className="cap-encart-titre block">{titre}</span>
      </span>
      {suite && <ArrowRight aria-hidden className="cap-fleche h-5 w-5 flex-none" />}
    </Lien>
  );
}
