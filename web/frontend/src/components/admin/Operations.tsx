"use client";

import { useEffect, useState } from "react";
import { adminAPI, type AdminDataHealth } from "@/lib/api";
import { Button, Panel, Text } from "@/components/design-system";
import { Comms } from "./Comms";
import { Confirmer } from "./Confirmer";
import { EmailPanel } from "./EmailPanel";
import { Endroit } from "./Endroit";
import { ErreursRecentes } from "./ErreursRecentes";
import { EtatDeNord } from "./EtatDeNord";
import { Journal } from "./Journal";
import { OuverturePremium } from "./OuverturePremium";
import { PontTiktok } from "./PontTiktok";
import { Positions } from "./Positions";
import { Repli } from "./Repli";
import { quand } from "./outils";

/**
 * Le site : est-il ouvert, marche-t-il, que dit-on à tout le monde, et qu'est-ce qui a été fait.
 *
 * Ouvrir et fermer se disent en phrases, jamais « activé » ou « désactivé » : on ne savait plus si c'était le site ou sa
 * fermeture qui était active. Fermer demande confirmation, rouvrir non. Ce qui parle de clés et de variables est tout en
 * bas, replié, pour la personne qui gère le serveur.
 */

/** Ce que le serveur sait des deux portes. null : pas encore lu, on ne prétend rien. */
export type Reglages = Record<string, string> | null;
type Porte = "maintenance_mode" | "registration_enabled";

const PORTES: Record<Porte, {
  ferme: string; ouvert: string; dit: Record<"ouverte" | "fermee", [string, string]>; question: string; suite: string; oui: string; rouvrir: string;
}> = {
  maintenance_mode: {
    ferme: "true", ouvert: "false",
    dit: {
      ouverte: ["Le site est ouvert", "Tout le monde peut entrer."],
      fermee: ["Le site est fermé au public", "Seule l’équipe peut entrer. Les autres lisent « Le site est en pause »."],
    },
    question: "Fermer le site ?", suite: "Plus personne ne pourra entrer, sauf l’équipe. Chacun lira « Le site est en pause ».",
    oui: "Fermer le site", rouvrir: "Rouvrir le site",
  },
  registration_enabled: {
    ferme: "false", ouvert: "true",
    dit: {
      ouverte: ["Les inscriptions sont ouvertes", "Tout le monde peut créer un compte."],
      fermee: ["Les inscriptions sont fermées", "Aucun nouveau compte ne peut être créé. Les autres continuent comme avant."],
    },
    question: "Fermer les inscriptions ?", suite: "Plus aucun compte ne pourra être créé. Les comptes existants continuent comme avant.",
    oui: "Fermer les inscriptions", rouvrir: "Rouvrir les inscriptions",
  },
};
// Un réglage jamais touché n'est pas en base : le site est ouvert, et les inscriptions aussi.
export const estFerme = (r: Reglages, porte: Porte) => r?.[porte] === PORTES[porte].ferme;

type Regler = (cle: string, valeur: string) => Promise<void>;

function Portes({ reglages, illisible, onReglage }: Readonly<{ reglages: Reglages; illisible: boolean; onReglage: Regler }>) {
  const [aFermer, setAFermer] = useState<Porte | null>(null);
  const [occupe, setOccupe] = useState<Porte | null>(null);
  const [erreur, setErreur] = useState("");

  const regler = async (porte: Porte, valeur: string) => {
    setOccupe(porte); setErreur("");
    try { await onReglage(porte, valeur); setAFermer(null); }
    catch { setErreur("Cela n’a pas marché, rien n’a changé. Réessayez dans un instant."); }
    finally { setOccupe(null); }
  };

  return (
    <Panel title="Ouvert ou fermé">
      {!reglages ? <Text size="small">{illisible ? "Les réglages n’ont pas pu être lus. Nouvel essai dans une minute." : "Lecture en cours…"}</Text> : (
        <ul className="cap-lignes">
          {(Object.keys(PORTES) as Porte[]).map((porte) => {
            const p = PORTES[porte], ferme = estFerme(reglages, porte), [titre, detail] = p.dit[ferme ? "fermee" : "ouverte"];
            return (
              <li key={porte} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-[15rem]">
                  <Text tone="ink" className="font-semibold">{titre}</Text>
                  <Text size="small" className="mt-0.5">{detail}</Text>
                </div>
                <Button variant={ferme ? "primary" : "secondary"} disabled={occupe === porte}
                  onClick={() => { setErreur(""); if (ferme) regler(porte, p.ouvert); else setAFermer(porte); }}>
                  {occupe === porte ? "Un instant…" : ferme ? p.rouvrir : p.oui}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {erreur && !aFermer && <Text size="small" tone="down" className="mt-3">{erreur}</Text>}
      <Confirmer question={aFermer && PORTES[aFermer].question} oui={aFermer ? PORTES[aFermer].oui : ""} occupe={!!occupe} erreur={erreur}
        onOui={() => { if (aFermer) regler(aFermer, PORTES[aFermer].ferme); }} onNon={() => setAFermer(null)}>
        {aFermer && <Text size="small" tone="ink">{PORTES[aFermer].suite}</Text>}
      </Confirmer>
    </Panel>
  );
}

/** Tant que le site est fermé, chaque rubrique le rappelle en haut : on ferme pour une heure, et on oublie. */
export function SiteFerme({ onReglage }: Readonly<{ onReglage: Regler }>) {
  const [etat, setEtat] = useState<"" | "occupe" | "rate">("");
  const rouvrir = () => {
    setEtat("occupe");
    onReglage("maintenance_mode", PORTES.maintenance_mode.ouvert).then(() => setEtat("")).catch(() => setEtat("rate"));
  };
  return (
    <section aria-label="Le site est fermé" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[26px] px-5 py-4"
      style={{ backgroundColor: "var(--encre)", color: "var(--ivoire)", "--anneau": "var(--ivoire)" } as React.CSSProperties}>
      <div className="min-w-0 flex-1 basis-[15rem]">
        <p className="text-[1.0625rem] font-semibold">Le site est fermé au public</p>
        <p className="mt-0.5 text-[1rem]">{etat === "rate" ? "Il n’a pas pu être rouvert. Réessayez dans un instant." : "Seule l’équipe peut entrer."}</p>
      </div>
      <Button onClick={rouvrir} disabled={etat === "occupe"}>{etat === "occupe" ? "Un instant…" : "Rouvrir le site"}</Button>
    </section>
  );
}

export function Operations({ reglages, illisible, onReglage, voir, money }: Readonly<{
  reglages: Reglages;
  /** La dernière lecture des réglages a échoué. */
  illisible: boolean;
  onReglage: Regler;
  /** Le bloc visé par l'adresse. */
  voir: string | null;
  money: (v: number) => string;
}>) {
  const [donnees, setDonnees] = useState<AdminDataHealth | null>(null);
  useEffect(() => { adminAPI.getDataHealth().then(setDonnees).catch(() => setDonnees(null)); }, []);

  return (
    <div className="space-y-6">
      <Endroit nom="ouverture" voir={voir}><Portes reglages={reglages} illisible={illisible} onReglage={onReglage} /></Endroit>
      <Endroit nom="nord" voir={voir}><EtatDeNord /></Endroit>
      <Endroit nom="erreurs" voir={voir}><ErreursRecentes /></Endroit>
      <Comms />
      <Journal />

      <Repli titre="Réglages techniques&nbsp;: Premium, e-mails, cours, TikTok">
        <Text size="small" className="mt-1">Pour la personne qui gère le serveur.</Text>
        <div className="mt-4 space-y-6">
          <OuverturePremium />
          <EmailPanel />
          {donnees && <SourcesDeCours d={donnees} />}
          <PontTiktok />
          <Positions money={money} />
        </div>
      </Repli>
    </div>
  );
}

const NOM_SOURCE: Record<string, string> = {
  yahoo: "Yahoo (source principale)",
  twelvedata: "Twelve Data (secours)",
  cache_expire: "Dernière série gardée (expirée)",
  echec: "Aucune donnée",
};

/** D'où viennent les bougies : si Yahoo fléchit, ça se voit ici d'abord. */
function SourcesDeCours({ d }: { d: AdminDataHealth }) {
  const ordre = ["yahoo", "twelvedata", "cache_expire", "echec"] as const;
  const total = ordre.reduce((t, k) => t + (d.compteurs[k] ?? 0), 0);
  return (
    <Panel
      title="Sources de cours"
      hint={`Depuis le démarrage du serveur (${quand(new Date(d.depuis * 1000).toISOString())}). Secours Twelve Data\u00a0: ${d.secours_configure ? "configuré" : "non configuré (clé TWELVEDATA_API_KEY absente)"}.`}
    >
      {total === 0 ? (
        <Text size="caption">Aucune série téléchargée depuis le démarrage.</Text>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-4">
          {ordre.map((k) => (
            <li key={k}>
              <Text size="caption" as="p">{NOM_SOURCE[k]}</Text>
              <span className="cap-num text-[1.3rem] font-semibold" style={{ color: k === "yahoo" ? "var(--cap-ink)" : (d.compteurs[k] ?? 0) > 0 ? "var(--cap-down)" : "var(--cap-ink-3)" }}>
                {d.compteurs[k] ?? 0}
              </span>
            </li>
          ))}
        </ul>
      )}
      {d.incidents.length > 0 && (
        <ul className="mt-5 cap-lignes">
          {d.incidents.slice(0, 12).map((i, n) => (
            <li key={n} className="flex flex-wrap items-baseline justify-between gap-x-5 py-2">
              <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink)" }}>
                {i.symbole} <span style={{ color: "var(--cap-ink-3)" }}>· {NOM_SOURCE[i.source] ?? i.source}, {i.detail}</span>
              </span>
              <Text size="caption" as="span">{quand(new Date(i.quand * 1000).toISOString())}</Text>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
