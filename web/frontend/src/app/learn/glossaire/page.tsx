"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { TERMES, type Terme } from "@/lib/glossary";
import { typo } from "@/lib/typo";
import { useUserLevel, type VocabularyMode } from "@/hooks/useUserLevel";
import { Bande, Button, EmptyState, Panel, SegmentedControl, Text } from "@/components/design-system";

/**
 * Les mots du trading, dits à trois profondeurs. Le compte choisit la sienne ; on en change d'un geste.
 *
 * Simple : une phrase et un exemple, et les dix mots à connaître en premier. Le reste attend derrière un bouton :
 * soixante-dix mots d'un coup, c'est la meilleure façon de n'en lire aucun.
 * Détaillé : la phrase, puis comment le mot se calcule ou se lit.
 * Technique : la définition serrée, seule, pour qui trade déjà.
 *
 * On vient chercher un mot qu'on a déjà en tête : la recherche passe donc devant, et regarde aussi les autres noms
 * (« take profit » trouve « Objectif »).
 */

const NIVEAUX: { value: VocabularyMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "standard", label: "Détaillé" },
  { value: "technical", label: "Technique" },
];

/** Sans accent ni majuscule : « volatilite » trouve « Volatilité ». */
const plat = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/’/g, "'").toLowerCase();

/** Les mots qui portent ce nom d'abord, puis ceux dont l'explication en parle. */
function chercher(q: string): Terme[] {
  const noms = TERMES.filter((t) => plat(`${t.nom} ${t.aussi ?? ""}`).includes(q));
  const textes = TERMES.filter((t) => !noms.includes(t) && plat(`${t.simple ?? ""} ${t.precis ?? ""}`).includes(q));
  return [...noms, ...textes];
}

export default function GlossairePage() {
  const { vocabularyMode } = useUserLevel();
  const [choisi, setChoisi] = useState<VocabularyMode | null>(null);
  const [recherche, setRecherche] = useState("");
  const [tout, setTout] = useState(false);
  const mode = choisi ?? vocabularyMode;
  const q = plat(recherche.trim());

  const groupes = useMemo<[string, Terme[]][]>(() => {
    if (q) {
      const trouves = chercher(q);
      return trouves.length ? [[trouves.length > 1 ? `${trouves.length} mots trouvés` : "Un mot trouvé", trouves]] : [];
    }
    // Un mot qui n'a pas de phrase simple n'est pas pour qui débute : la recherche le trouve quand même.
    const visibles = mode === "simple" ? TERMES.filter((t) => t.simple) : TERMES;
    const premiers: [string, Terme[]][] = mode === "simple" ? [["À connaître en premier", visibles.filter((t) => t.premier)]] : [];
    if (mode === "simple" && !tout) return premiers;
    const lettres = new Map<string, Terme[]>();
    for (const t of visibles) {
      if (mode === "simple" && t.premier) continue;
      const lettre = plat(t.nom).charAt(0).toUpperCase();
      lettres.set(lettre, [...(lettres.get(lettre) ?? []), t]);
    }
    return [...premiers, ...Array.from(lettres.entries())];
  }, [q, mode, tout]);

  const caches = TERMES.filter((t) => t.simple && !t.premier).length;

  return (
    <>
      <Bande titre="Glossaire" sous="Les mots du trading, en une phrase chacun." />
      <div className="relative space-y-6">
        <Panel
          title="Chercher un mot"
          aside={
            <SegmentedControl
              size="sm"
              options={NIVEAUX}
              value={mode}
              onChange={setChoisi}
              aria-label="Niveau de détail"
            />
          }
        >
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2"
              style={{ color: "var(--cap-ink-4)" }}
            />
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Stop, levier, volatilité…"
              aria-label="Chercher un mot"
              className="cap-champ !pl-12"
            />
          </div>
        </Panel>

        <div className="space-y-5" aria-live="polite">
          {groupes.map(([titre, termes]) => (
            <Panel key={titre} title={titre}>
              <dl className="cap-colonnes">
                {termes.map((t) => (
                  <Mot key={t.nom} t={t} mode={mode} />
                ))}
              </dl>
            </Panel>
          ))}
          {!groupes.length && (
            <Panel>
              <EmptyState
                title="Ce mot n’y est pas encore"
                description="Essayez un mot plus court, ou demandez-le à Nord&nbsp;: il connaît d’autres façons de le dire."
                action={{ label: "Tout afficher", onClick: () => setRecherche("") }}
              />
            </Panel>
          )}
          {!q && mode === "simple" && !tout && (
            <Button variant="secondary" onClick={() => setTout(true)}>
              Voir les {caches} autres mots
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function Mot({ t, mode }: { t: Terme; mode: VocabularyMode }) {
  const technique = mode === "technical";
  const phrase = technique ? t.precis ?? t.simple : t.simple ?? t.precis;
  return (
    <div className="py-4">
      <dt className="text-[1.125rem] font-bold">
        {t.nom}
        {t.aussi && <small className="text-[0.9375rem] font-medium" style={{ color: "var(--cap-ink-3)" }}> {t.aussi}</small>}
      </dt>
      <dd className="mt-1.5">
        <Text size="small">{phrase}</Text>
        {mode === "standard" && t.simple && t.precis && <Text size="small" className="mt-1.5">{t.precis}</Text>}
        {!technique && t.exemple && <p className="cap-encart mt-2">{typo(t.exemple)}</p>}
        <Link href={`/lecon/${t.lecon}`} className="cap-lien mt-1 inline-flex min-h-[44px] items-center gap-1.5">
          Leçon {t.lecon}, {t.titreLecon}
          <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
        </Link>
      </dd>
    </div>
  );
}
