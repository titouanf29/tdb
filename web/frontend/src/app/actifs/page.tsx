import type { Metadata } from "next";
import { Bande, Lien } from "@/components/design-system";
import { listeActifs } from "@/lib/actifs-serveur";

export const metadata: Metadata = {
  title: "Analyses du jour\u00a0: actions, crypto, indices, matières premières",
  description: "L’analyse du jour d’une trentaine d’actifs (LVMH, Apple, Bitcoin, CAC 40, or…), mise à jour toutes les dix minutes et expliquée simplement. Gratuit, sans compte.",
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
        sous="Ce que notre moteur lit sur les vrais cours&nbsp;: tendance, élan, volumes, support et résistance, expliqués simplement. Mis à jour toutes les dix minutes."
        nord="pointe"
      />

      {rubriques.length === 0 ? (
        <p className="text-[1.125rem]">La liste ne répond pas pour le moment. Revenez dans quelques minutes.</p>
      ) : rubriques.map((r, i) => (
        <section key={r.c} className="chapitre" aria-labelledby={`r-${i}`}>
          <h2 id={`r-${i}`} className="chapitre-tete">{r.c}</h2>
          <ul className="grid min-w-0 gap-x-10 sm:grid-cols-2 lg:-mt-2">
            {r.actifs.map((a) => (
              <li key={a.id} className="border-b" style={{ borderColor: "var(--cap-line)" }}>
                <Lien href={`/actif/${a.id}`} className="cap-ligne -mx-3 flex min-h-[54px] items-center justify-between gap-3 rounded-[14px] px-3">
                  <span className="cap-encart-titre">{a.nom}</span>
                  <span style={{ color: "var(--cap-ink-3)" }}>{a.symbole}</span>
                </Lien>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="mt-10 max-w-[46rem]" style={{ color: "var(--cap-ink-2)" }}>
        Contenu pédagogique, pas un conseil en investissement. Investir comporte un risque de perte en capital.
      </p>
    </article>
  );
}
