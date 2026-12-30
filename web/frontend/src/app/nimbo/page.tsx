"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAssetName } from "@/lib/assetInfo";
import { Loader2 } from "lucide-react";
import { nimboSuiviAPI, type BilanHorizon, type PropositionSuivie, type SuiviNimbo, type SurDix } from "@/lib/api";
import { fr, frSigned } from "@/lib/SettingsContext";
import { formatCours } from "@/lib/devise";
import { premier } from "@/lib/quand";
import { Bande, Panel, Text } from "@/components/design-system";

/**
 * Le bilan de Nord : ce que ses VRAIES propositions sont devenues.
 *
 * « Sur 10 achats comparables » vient d'un rejeu sur le passé. Ici, chaque
 * proposition faite à l'écran a été notée au moment où elle l'a été, puis
 * suivie jusqu'à l'objectif, au stop ou à l'échéance (backend
 * nimbo_suivi.py). Les deux rangées de points se lisent côte à côte : ce que
 * le passé laissait attendre, et ce qui s'est passé.
 */

const NOM_STATUT: Record<PropositionSuivie["statut"], string> = {
  en_cours: "En cours",
  objectif: "Objectif atteint",
  stop: "Stop touché",
  echeance: "Sorti à l’échéance",
};
const COULEUR_STATUT: Record<PropositionSuivie["statut"], string> = {
  en_cours: "var(--cap-ink-3)",
  objectif: "var(--cap-up)",
  stop: "var(--cap-down)",
  echeance: "var(--cap-ink-2)",
};
const HORIZON: Record<string, string> = { "1d": "Swing", "3d": "Swing long", "1w": "Long terme" };

export default function BilanNimboPage() {
  const [d, setD] = useState<SuiviNimbo | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    nimboSuiviAPI.get().then(setD).catch(() => setErreur(true));
  }, []);

  return (
    <>
      <Bande
        titre="Le bilan de Nord"
        sous="Ce que sont devenus les plans calculés sur le site, un par un, frais compris."
        nord="reflechit"
      />
      <div className="relative space-y-6">
        <Text className="max-w-[44rem]" tone="ink">
          Chaque plan est noté au moment où il est montré, puis suivi jusqu’à son objectif, son stop ou son
          échéance. Quand une même séance touche les deux, c’est le stop qui compte. Ce bilan est celui de tout le
          site, pas seulement le vôtre{d?.depuis ? `, depuis le ${premier(new Date(d.depuis).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }))}` : ""}.
        </Text>
        {erreur ? (
          <Panel><Text tone="down">Le bilan n’a pas pu être chargé. Réessayez dans un instant.</Text></Panel>
        ) : !d ? (
          <div className="flex items-center gap-3 py-12">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--cap-ink-3)" }} />
            <Text>Lecture de chaque plan…</Text>
          </div>
        ) : d.total === 0 ? (
          <Panel>
            <Text>
              Aucun plan suivi pour l’instant. Le suivi commence avec le premier plan dont toutes les vérifications passent.
            </Text>
          </Panel>
        ) : (
          <>
            {d.horizons.map((h) => <Horizon key={h.cle} h={h} />)}
            <Dernieres liste={d.dernieres} />
          </>
        )}
      </div>
    </>
  );
}

function Points({ s, label }: { s: SurDix; label: string }) {
  const couleurs = [
    ...Array(s.objectif).fill("var(--cap-up)"),
    ...Array(s.stop).fill("var(--cap-down)"),
    ...Array(s.echeance).fill("var(--cap-ink-4)"),
  ];
  return (
    <div className="flex gap-1.5" role="img"
      aria-label={`${label}\u00a0: ${s.objectif} objectifs, ${s.stop} stops, ${s.echeance} échéances sur dix`}>
      {couleurs.map((c, i) => <span key={i} className="h-5 w-5 rounded-full" style={{ backgroundColor: c }} />)}
    </div>
  );
}

function Horizon({ h }: { h: BilanHorizon }) {
  const peu = h.closes < 30;
  return (
    <Panel title={`En ${h.libelle}`} hint={`${h.closes} plan${h.closes > 1 ? "s" : ""} terminé${h.closes > 1 ? "s" : ""}, ${h.en_cours} en cours.`}>
      {h.closes === 0 ? (
        <Text size="small">Rien de terminé encore&nbsp;: un plan dure jusqu’à son objectif, son stop ou son échéance.</Text>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <Text size="caption" as="p">En vrai, ramené à 10</Text>
            <div className="mt-2">{h.sur_dix && <Points s={h.sur_dix} label="En vrai" />}</div>
            <Text size="small" className="mt-2">
              <strong>{h.compte.objectif}</strong> objectif{h.compte.objectif > 1 ? "s" : ""},{" "}
              <strong>{h.compte.stop}</strong> stop{h.compte.stop > 1 ? "s" : ""},{" "}
              <strong>{h.compte.echeance}</strong> à l’échéance
              {h.r_moyen != null && <>, {frSigned(h.r_moyen, 2)} R par trade en moyenne</>}
              {h.r_erreur != null && <> (± {fr(h.r_erreur, 2)})</>}.
            </Text>
          </div>
          {h.attendu && (
            <div>
              <Text size="caption" as="p">Ce que le rejeu annonçait</Text>
              <div className="mt-2"><Points s={h.attendu.sur_dix} label="Annoncé" /></div>
              <Text size="small" className="mt-2">
                {h.attendu.sur_dix.objectif} objectifs, {h.attendu.sur_dix.stop} stops, {h.attendu.sur_dix.echeance} à
                l’échéance, +{fr(h.attendu.r_moyen, 2)} R par trade.
              </Text>
            </div>
          )}
        </div>
      )}
      {h.closes > 0 && peu && (
        <Text size="caption" className="mt-4">
          Moins de 30 plans terminés&nbsp;: à ce stade, l’écart avec le rejeu dit surtout le hasard. Le chiffre
          devient lisible avec le nombre.
        </Text>
      )}
    </Panel>
  );
}

function Dernieres({ liste }: { liste: PropositionSuivie[] }) {
  return (
    <Panel title="Les derniers plans" hint="Prix d’entrée au moment du calcul, stop et objectif calculés.">
      <ul className="cap-lignes">
        {liste.map((p) => (
          <li key={`${p.symbol}-${p.timeframe}-${p.cree_le}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <Link href={`/analysis?symbol=${encodeURIComponent(p.symbol)}`} className="inline-flex min-h-[44px] items-center font-bold hover:underline">{getAssetName(p.symbol)}</Link>
              <span className="ml-2 text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
                {p.direction === "SHORT" ? "Vente" : "Achat"}, {HORIZON[p.timeframe] ?? p.timeframe},{" "}
                {premier(new Date(p.cree_le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))}
              </span>
              <Text size="caption" as="p" className="mt-0.5">
                Entrée {formatCours(p.entree, p.symbol)}, stop {formatCours(p.stop, p.symbol)}, objectif {formatCours(p.objectif, p.symbol)}
              </Text>
            </div>
            <span className="text-[0.9375rem] font-medium" style={{ color: COULEUR_STATUT[p.statut] }}>
              {NOM_STATUT[p.statut]}
              {p.r != null && <span className="cap-num ml-2">{frSigned(p.r, 2)} R</span>}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
