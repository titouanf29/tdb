"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { TERMES, chercher, plat, type Terme } from "@/lib/glossary";
import { typo } from "@/lib/typo";
import { useUserLevel, type VocabularyMode } from "@/hooks/useUserLevel";
import { Bande, Button, EmptyState, Panel, SegmentedControl, Text } from "@/components/design-system";

/**
 * Les mots du trading, dits à trois profondeurs. Le compte choisit la sienne ; on en change d'un geste.
 *
 * Simple : deux phrases et un exemple, et les dix mots à connaître en premier. Le reste attend derrière un bouton :
 * plus de cent mots d'un coup, c'est la meilleure façon de n'en lire aucun.
 * Détaillé : les deux phrases, puis comment le mot se calcule ou se lit.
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

export default function GlossairePage() {
  const { vocabularyMode } = useUserLevel();
  const [choisi, setChoisi] = useState<VocabularyMode | null>(null);
  const [recherche, setRecherche] = useState("");
  const [tout, setTout] = useState(false);
  const mode = choisi ?? vocabularyMode;
  const q = plat(recherche);

  const groupes = useMemo<[string, Terme[]][]>(() => {
    if (q) {
      const { noms, textes } = chercher(recherche, mode !== "simple");
      const trouves: [string, Terme[]][] = [
        [noms.length > 1 ? `${noms.length} mots trouvés` : "Un mot trouvé", noms],
        [noms.length ? "On en parle aussi ici" : "On en parle ici", textes],
      ];
      return trouves.filter(([, l]) => l.length);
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
  }, [q, recherche, mode, tout]);

  const caches = TERMES.filter((t) => t.simple && !t.premier).length;
  // la liste entière est longue : on y saute à une lettre
  const lettres = q ? [] : groupes.map(([titre]) => titre).filter((titre) => titre.length === 1);

  return (
    <>
      <Bande titre="Glossaire" sous="Les mots du trading, en deux phrases simples." />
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
          {lettres.length > 0 && (
            <nav aria-label="Aller à une lettre" className="-mx-2 mt-3 flex flex-wrap">
              {lettres.map((l) => (
                <a key={l} href={`#lettre-${l}`} className="cap-icone text-[1.0625rem] font-bold">
                  {l}
                </a>
              ))}
            </nav>
          )}
        </Panel>

        <div className="space-y-5" aria-live="polite">
          {groupes.map(([titre, termes]) => (
            <div key={titre} id={titre.length === 1 ? `lettre-${titre}` : undefined} className="scroll-mt-28">
              <Panel title={titre}>
                <dl className="cap-colonnes">
                  {termes.map((t) => (
                    <Mot key={t.nom} t={t} mode={mode} />
                  ))}
                </dl>
              </Panel>
            </div>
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
        {t.lecon && (
          <Link href={`/lecon/${t.lecon}`} className="cap-lien mt-1 inline-flex min-h-[44px] items-center gap-1.5">
            Leçon {t.lecon}, {t.titreLecon}
            <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
          </Link>
        )}
      </dd>
    </div>
  );
}
