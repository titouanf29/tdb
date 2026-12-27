import type { Metadata } from "next";
import { PetitScore } from "@/components/analysis/ScoreNord";
import { Bande, Lien } from "@/components/design-system";
import { AVERTIR, scoreDe } from "@/facade/espace/score-dit.js";
import { typo } from "@/lib/typo";
import { etatDeLaRubrique, listeActifs, pourcent, teinteDe } from "@/lib/actifs-serveur";

export const metadata: Metadata = {
  title: "Analyses du jour\u00a0: actions, crypto, indices, matières premières",
  description: "Le prix, le score et l’analyse du jour d’une trentaine d’actifs (LVMH, Apple, Bitcoin, CAC 40, or…), expliqués simplement. Gratuit, sans compte.",
  alternates: { canonical: "/actifs" },
};

// Calculée à la demande (la liste reste en cache dix minutes) : figée à la
// compilation, elle serait vide si le serveur d'analyse n'était pas joignable
// à ce moment-là.
export const dynamic = "force-dynamic";

// L'ordre des rubriques sur la page.
const ORDRE = ["Actions françaises", "Actions américaines", "Indices", "Cryptomonnaies", "Matières premières", "Devises"];

export default async function Page() {
  const liste = await listeActifs();
  const rubriques = ORDRE.map((c) => ({ c, actifs: liste.filter((a) => a.categorie === c) })).filter((r) => r.actifs.length);

  return (
    <article>
      <Bande
        titre="Les analyses du jour"
        sous="Une trentaine d’actifs parmi les plus suivis&nbsp;: leur prix, le score que leur donne Nord, et une analyse expliquée simplement. Touchez un nom pour l’ouvrir."
        nord="pointe"
      />

      {rubriques.length === 0 ? (
        <p className="text-[1.125rem]">La liste ne répond pas pour le moment. Revenez dans quelques minutes.</p>
      ) : rubriques.map((r, i) => (
        <section key={r.c} className="chapitre" aria-labelledby={`r-${i}`}>
          <div className="chapitre-tete">
            <h2 id={`r-${i}`}>{r.c}</h2>
            <p className="mt-2 max-w-[17rem]" style={{ color: "var(--cap-ink-2)" }}>{etatDeLaRubrique(r.actifs)}</p>
          </div>
          <ul className="grid min-w-0 content-start gap-x-10 sm:grid-cols-2 lg:-mt-2">
            {r.actifs.map((a) => { const s = scoreDe(a.signes); return (
              <li key={a.id} className="border-b" style={{ borderColor: "var(--cap-line)" }}>
                <Lien href={`/actif/${a.id}`} className="cap-ligne -mx-3 flex min-h-[68px] items-center justify-between gap-4 rounded-[14px] px-3 py-2">
                  <span className="min-w-0">
                    <span className="cap-encart-titre block">{a.nom}</span>
                    {s && <PetitScore s={s} />}
                  </span>
                  {a.prix && (
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block font-semibold">{a.prix}</span>
                      {a.jour != null && <span className="block font-semibold" style={{ color: teinteDe(a.jour) }}>{pourcent(a.jour)}</span>}
                    </span>
                  )}
                </Lien>
              </li>
            ); })}
          </ul>
        </section>
      ))}

      <p className="mt-10 max-w-[46rem]" style={{ color: "var(--cap-ink-2)" }}>
        Le score, de 50 à 100, dit de quel côté penchent les signes d’un actif, et avec quelle force. {typo(AVERTIR)} Investir
        comporte un risque de perte en capital.
      </p>
    </article>
  );
}
