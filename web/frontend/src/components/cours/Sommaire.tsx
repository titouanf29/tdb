"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { CHAPITRES, FICHES, ORDRE, fiche } from "@/lib/cours/catalogue";
import { rangGlobal, soigner } from "@/lib/cours/liens";
import { DISPONIBLES } from "@/lib/cours/lecons";
import { Lien, SegmentedControl } from "@/components/design-system";
import { etatLecon, type Etat, type Suivi } from "@/lib/cours/suivi";

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Le sommaire de la série : par chapitres (l’ordre où l’on progresse) ou dans
 * l’ordre des vidéos (le numéro entendu sur TikTok). La recherche vient d’une
 * remarque : « Je venais avec un mot, « stop », et j’ai dû lire les 37 lignes. »
 */
export function Sommaire({ suivi }: { suivi?: Suivi }) {
  const [vue, setVue] = useState<"chapitres" | "videos">("chapitres");
  const [recherche, setRecherche] = useState("");
  const q = sansAccents(recherche.trim());
  const trouvees = q.length >= 2
    ? ORDRE.filter((n) => { const f = fiche(n)!; return sansAccents(`${f.titre} ${f.court} ${f.resume}`).includes(q); })
    : null;

  return (
    <>
      <div className="grid items-end gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <label htmlFor="cours-recherche" className="cap-encart-titre">Chercher dans les leçons</label>
          <input id="cours-recherche" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)}
            placeholder="stop, levier, bougie…" className="cap-champ mt-2 !bg-[color:var(--craie)]" />
        </div>
        <SegmentedControl size="sm" className="justify-self-start" aria-label="Classement des leçons" value={vue} onChange={setVue}
          options={[{ value: "chapitres", label: "Par chapitre" }, { value: "videos", label: "Par vidéo" }]} />
      </div>

      <p role="status" className="mt-4">
        {trouvees && (trouvees.length === 0
          ? "Aucune leçon ne parle de ça, avec ces mots. Essayez un mot plus court."
          : `${trouvees.length} leçon${trouvees.length > 1 ? "s" : ""} pour «\u00a0${recherche.trim()}\u00a0»`)}
        {!trouvees && (vue === "chapitres"
          ? "Dans l’ordre où l’on progresse. Rien n’est verrouillé\u00a0: commencez où vous voulez."
          : "Le numéro est celui de la vidéo. Le parcours, lui, suit les chapitres.")}
      </p>

      {trouvees ? (
        <ul className="lecons-liste mt-4 max-w-[54rem]">
          {trouvees.map((n) => <Ligne key={n} n={n} rang={rangGlobal(n)} etat={etatLecon(suivi, n)} />)}
        </ul>
      ) : vue === "chapitres" ? (
        <ol className="mt-8">
          {CHAPITRES.map((c) => {
            const vues = c.lecons.filter((n) => etatLecon(suivi, n)).length, finies = c.lecons.filter((n) => etatLecon(suivi, n) === "terminee").length;
            return (
              <li key={c.id} className="chapitre">
                <div className="chapitre-tete">
                  <h2>{soigner(c.titre)}</h2>
                  <p className="mt-2" style={{ color: "var(--cap-ink-2)" }}>{soigner(c.resume)}</p>
                  {vues > 0 && <p className="mt-2 font-semibold">{finies === c.lecons.length ? "Chapitre terminé" : `${vues} leçon${vues > 1 ? "s" : ""} sur ${c.lecons.length}`}</p>}
                </div>
                <ul className="lecons-liste min-w-0 lg:-mt-3">
                  {c.lecons.map((n, j) => <Ligne key={n} n={n} rang={j + 1} etat={etatLecon(suivi, n)} />)}
                </ul>
              </li>
            );
          })}
        </ol>
      ) : (
        <ul className="lecons-liste mt-6 max-w-[54rem]">
          {FICHES.map((f) => <Ligne key={f.numero} n={f.numero} rang={f.numero} etat={etatLecon(suivi, f.numero)} />)}
        </ul>
      )}
    </>
  );
}

function Ligne({ n, rang, etat }: { n: number; rang: number; etat: Etat | null }) {
  const f = fiche(n)!;
  const dispo = DISPONIBLES.has(n);
  const contenu = (
    <>
      <span className="rang">{rang}</span>
      <span className="nom">{soigner(f.court)}</span>
      <span className="duree">
        {etat === "terminee" && <><Check aria-hidden className="h-5 w-5" strokeWidth={3} style={{ color: "var(--cap-up)" }} /><span className="sr-only">Terminée, </span></>}
        {dispo ? f.duree : "bientôt"}
      </span>
      <span className="resume">{etat === "essentiel" && <b>Essentiel vu. </b>}{soigner(f.resume)}</span>
    </>
  );
  return <li>{dispo ? <Lien href={`/lecon/${n}`} className="lecon-ligne">{contenu}</Lien> : <div className="lecon-ligne">{contenu}</div>}</li>;
}
