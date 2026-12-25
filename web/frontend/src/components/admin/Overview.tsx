"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Check } from "lucide-react";
import { adminAPI, type AdminAIHealth, type Aujourdhui, type AvecAvant, type TroisPeriodes } from "@/lib/api";
import { Num, Panel, Text } from "@/components/design-system";
import { Courbe } from "./Courbe";
import { leJour, pluriel, quand } from "./outils";

/**
 * Aujourd'hui : ce qui demande une action, puis qui est venu.
 *
 * On ouvre cet écran pour savoir s'il y a quelque chose à faire. Les points à
 * traiter viennent donc d'abord, et seulement quand ils sont vrais : une liste
 * d'alertes toujours vertes se lit en diagonale au bout de trois jours.
 */

interface Alerte { cle: string; urgent?: boolean; titre: string; detail: string; vers: string }

function construireAlertes(d: Aujourdhui, ia: AdminAIHealth | null): Alerte[] {
  const out: Alerte[] = [];
  // La maintenance en premier : elle coupe le site pour tout le monde, et
  // c'est le réglage qu'on oublie d'avoir activé.
  if (d.site.maintenance) out.push({ cle: "maintenance", urgent: true, titre: "Le site est en maintenance", detail: "Personne d’autre que vous ne peut entrer.", vers: "operations" });
  const m = d.messages.sans_reponse;
  if (m > 0) out.push({ cle: "messages", titre: `${pluriel(m, "personne attend", "personnes attendent")} votre réponse`, detail: m > 1 ? "Elles vous ont écrit." : "Elle vous a écrit.", vers: "support" });
  const s = d.signalements.a_traiter;
  if (s > 0) out.push({ cle: "signalements", titre: `${pluriel(s, "message signalé", "messages signalés")} dans la communauté`, detail: "À garder, à masquer ou à supprimer.", vers: "support" });
  if (d.actifs_demandes > 0) out.push({ cle: "actifs", titre: pluriel(d.actifs_demandes, "actif demandé", "actifs demandés"), detail: "Des gens cherchent un actif absent du site.", vers: "support" });
  if (d.site.erreurs_24h > 0) out.push({ cle: "erreurs", titre: `${pluriel(d.site.erreurs_24h, "erreur")} du site en 24 heures`, detail: `La dernière\u00a0: ${quand(d.site.derniere_erreur)}.`, vers: "operations" });
  if (ia && !ia.ok) out.push({ cle: "ia", titre: "Nord ne répond plus aux questions libres", detail: "À voir dans «\u00a0Le site\u00a0», puis «\u00a0Réglages techniques\u00a0».", vers: "operations" });
  if (!d.site.inscriptions_ouvertes) out.push({ cle: "inscriptions", titre: "Les inscriptions sont fermées", detail: "Aucun nouveau compte ne peut être créé.", vers: "operations" });
  return out;
}

/** L'évolution, dite en mots : « 3 de plus que… ». Sans mesure avant, on le dit. */
function evolution(v: AvecAvant, avant: string): { texte: string; ton: "up" | "down" | "ink" } {
  if (v.avant == null) return { texte: "Pas encore de comparaison", ton: "ink" };
  const e = v.n - v.avant;
  if (!e) return { texte: `Autant que ${avant}`, ton: "ink" };
  return { texte: `${Math.abs(e).toLocaleString("fr-FR")} de ${e > 0 ? "plus" : "moins"} que ${avant}`, ton: e > 0 ? "up" : "down" };
}

function Nombre({ titre, valeur, note, ton = "ink" }: Readonly<{ titre: string; valeur: number; note: string; ton?: "up" | "down" | "ink" }>) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t py-3 first:border-t-0 sm:block sm:border-t-0 sm:py-0" style={{ borderColor: "var(--cap-line)" }}>
      <div className="text-[1rem]" style={{ color: "var(--cap-ink)" }}>{titre}</div>
      <Num className="row-span-2 text-[1.9rem] font-semibold leading-none sm:my-2 sm:block sm:text-[2.2rem]">{valeur.toLocaleString("fr-FR")}</Num>
      <div className="text-[0.9375rem]" style={{ color: ton === "ink" ? "var(--cap-ink-2)" : `var(--cap-${ton})` }}>{note}</div>
    </div>
  );
}

function Periodes({ d }: Readonly<{ d: TroisPeriodes }>) {
  return (
    <div className="sm:grid sm:grid-cols-3 sm:gap-6">
      {/* La journée n'est pas finie : la comparer à hier en vert ou en rouge
          annoncerait chaque matin une mauvaise nouvelle. */}
      <Nombre titre="Aujourd’hui" valeur={d.aujourdhui.n}
        note={d.aujourdhui.avant == null ? "Pas encore de comparaison" : `${d.aujourdhui.avant.toLocaleString("fr-FR")} hier, sur toute la journée`} />
      {([["7 derniers jours", d.jours_7, "les 7 jours d’avant"], ["30 derniers jours", d.jours_30, "les 30 jours d’avant"]] as const).map(([t, v, a]) => {
        const e = evolution(v, a);
        return <Nombre key={t} titre={t} valeur={v.n} note={e.texte} ton={e.ton} />;
      })}
    </div>
  );
}

export function Overview({ d, onGo }: Readonly<{ d: Aujourdhui | null; onGo: (section: string) => void }>) {
  const [ia, setIa] = useState<AdminAIHealth | null>(null);
  // Un vrai appel à chaque fournisseur : une fois à l'ouverture, pas en boucle.
  useEffect(() => { adminAPI.getAIHealth().then(setIa).catch(() => setIa(null)); }, []);

  if (!d) return <Panel><Text size="small">Chargement…</Text></Panel>;
  const alertes = construireAlertes(d, ia);
  const recus = (v: { recus_7j: number; recus_7j_avant: number }) =>
    `${v.recus_7j.toLocaleString("fr-FR")} en 7 jours, ${v.recus_7j_avant.toLocaleString("fr-FR")} les 7 jours d’avant`;

  return (
    <div className="space-y-6">
      {alertes.length > 0 ? (
        <Panel title="À faire">
          <ul className="-my-2 cap-lignes">
            {alertes.map((a) => (
              <li key={a.cle}>
                <button type="button" onClick={() => onGo(a.vers)} className="flex min-h-[44px] w-full items-start gap-3 py-3.5 text-left">
                  <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" style={{ color: a.urgent ? "var(--cap-down)" : "var(--cap-amber-ink)" }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{a.titre}</span>
                    <span className="mt-0.5 block text-[0.9375rem] leading-[1.5]" style={{ color: "var(--cap-ink-2)" }}>{a.detail}</span>
                  </span>
                  <ArrowRight aria-hidden className="mt-1 h-5 w-5 shrink-0" style={{ color: "var(--cap-ink-3)" }} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <Panel>
          <p className="flex items-center gap-2.5 text-[1rem]" style={{ color: "var(--cap-ink)" }}>
            <Check aria-hidden className="h-5 w-5 shrink-0" style={{ color: "var(--cap-up)" }} />
            Rien à faire&nbsp;: personne n’attend de réponse, et le site est ouvert.
          </p>
        </Panel>
      )}

      <Panel title="Qui est venu" hint={d.mesure_depuis ? `Les personnes ayant un compte, sans l’équipe. Compté depuis le ${leJour(d.mesure_depuis)}.` : "Les personnes ayant un compte, sans l’équipe."}>
        <Periodes d={d.venus} />
      </Panel>
      <Panel title="Nouveaux comptes" hint={`${pluriel(d.comptes, "compte")} en tout.`}>
        <Periodes d={d.nouveaux} />
      </Panel>

      <Courbe courbe={d.courbe} />

      <Panel title="Ce que les gens vous envoient">
        <div className="sm:grid sm:grid-cols-2 sm:gap-6">
          <Nombre titre="Attendent une réponse" valeur={d.messages.sans_reponse} note={`Messages reçus\u00a0: ${recus(d.messages)}`} />
          <Nombre titre="Messages signalés à traiter" valeur={d.signalements.a_traiter} note={`Signalements reçus\u00a0: ${recus(d.signalements)}`} />
        </div>
      </Panel>

      <Panel title="État du site">
        <ul className="space-y-2.5">
          {([
            [!d.site.maintenance, "Le site est ouvert", "Le site est en maintenance"],
            [d.site.inscriptions_ouvertes, "Les inscriptions sont ouvertes", "Les inscriptions sont fermées"],
            [!d.site.erreurs_24h, "Aucune erreur depuis 24 heures", `${pluriel(d.site.erreurs_24h, "erreur")} depuis 24 heures`],
          ] as const).map(([bien, oui, non]) => {
            const Icone = bien ? Check : AlertTriangle;
            return (
              <li key={oui} className="flex items-center gap-2.5 text-[1rem]" style={{ color: "var(--cap-ink)" }}>
                <Icone aria-hidden className="h-5 w-5 shrink-0" style={{ color: bien ? "var(--cap-up)" : "var(--cap-amber-ink)" }} />
                {bien ? oui : non}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
