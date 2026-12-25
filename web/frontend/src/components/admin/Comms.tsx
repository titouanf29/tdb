"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { adminAPI, type AdminBroadcast, type AdminChangelog } from "@/lib/api";
import { Button, Field, FormError, Panel, SegmentedControl, Text, TextInput } from "@/components/design-system";
import { Choix } from "./Choix";
import { Confirmer } from "./Confirmer";
import { CLASSE_ZONE, leJour, pluriel, zoneTexte } from "./outils";

/**
 * Ce qu'on dit à tout le monde : une annonce (ce soir, en ce moment) ou une nouveauté (ce qui a changé sur le site).
 * Rien ne part au premier bouton : on relit d'abord le mot tel que les gens le liront, et combien ils sont.
 */

type Canal = "annonce" | "nouveaute";
type Mot = { titre: string; texte: string; ton: string };
const VIDE: Mot = { titre: "", texte: "", ton: "info" };
/** Ce que chacun lit au-dessus du titre : les mots de components/app/MessagesEquipe.tsx. */
const TONS = [{ value: "info", label: "Un mot de l’équipe" }, { value: "warning", label: "À savoir" }, { value: "success", label: "Bonne nouvelle" }];

const DIT: Record<Canal, { titre: string; hint: string; exemple: [string, string]; bouton: string; question: string; ou: string; retirer: string }> = {
  annonce: {
    titre: "Écrire à tout le monde", hint: "Pour ce qui passe\u00a0: une fermeture ce soir, un souci en cours, une bonne nouvelle.",
    exemple: ["Une pause ce soir", "Le site sera fermé ce soir, de 22 h à 23 h."], bouton: "Diffuser l’annonce", question: "Envoyer cette annonce",
    ou: "Chacun la verra dans sa cloche et dans «\u00a0Mon espace\u00a0», pendant 30 jours ou jusqu’à ce qu’il la ferme. Elle s’ajoute aussi à la Communauté.",
    retirer: "Supprimer cette annonce\u00a0?",
  },
  nouveaute: {
    titre: "Écrire à tout le monde", hint: "Pour ce qui reste\u00a0: ce qui a changé sur le site.",
    exemple: ["Des alertes sur l’or", "Vous pouvez maintenant être prévenu quand l’or atteint un prix."], bouton: "Publier la nouveauté", question: "Envoyer cette nouveauté",
    ou: "Chacun la verra dans sa cloche et dans «\u00a0Mon espace\u00a0», jusqu’à ce qu’il l’ait lue. Elle s’ajoute aussi à la Communauté.",
    retirer: "Supprimer cette nouveauté\u00a0?",
  },
};

/** Le mot tel qu'il s'affiche chez les gens. */
function Apercu({ canal, mot }: Readonly<{ canal: Canal; mot: Mot }>) {
  return (
    <div className="cap-avis !mt-0 !pr-5" role="group" aria-label="Ce que les gens liront">
      <div className="min-w-0 flex-1">
        <p>{canal === "nouveaute" ? "Nouveau sur CaptenTDB" : TONS.find((t) => t.value === mot.ton)?.label}</p>
        <h3 className="mt-1 break-words text-[1.3125rem]">{mot.titre}</h3>
        <p className="mt-1.5 whitespace-pre-line break-words">{mot.texte}</p>
      </div>
    </div>
  );
}

export function Comms() {
  const [canal, setCanal] = useState<Canal>("annonce");
  const [mot, setMot] = useState<Mot>(VIDE);
  const [annonces, setAnnonces] = useState<AdminBroadcast[]>([]);
  const [nouveautes, setNouveautes] = useState<AdminChangelog[]>([]);
  const [gens, setGens] = useState<{ personnes: number; suspendus: number } | null>(null);
  const [rate, setRate] = useState(false);
  const [relire, setRelire] = useState<Mot | null>(null);
  const [aRetirer, setARetirer] = useState<{ id: number; titre: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [manque, setManque] = useState("");
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState("");

  const charger = useCallback(async () => {
    const [a, n] = await Promise.allSettled([adminAPI.getBroadcasts(), adminAPI.getChangelogs()]);
    if (a.status === "fulfilled") { setAnnonces(a.value.broadcasts); setGens(a.value.destinataires); }
    if (n.status === "fulfilled") setNouveautes(n.value.changelogs || []);
    setRate(a.status === "rejected" || n.status === "rejected");
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const t = DIT[canal];
  const ecrire = (x: Partial<Mot>) => { setMot((m) => ({ ...m, ...x })); setManque(""); setFait(""); };
  const verifier = () => {
    const titre = mot.titre.trim() || (canal === "annonce" ? "Information" : ""), texte = mot.texte.trim();
    if (!titre || !texte) { setManque(!titre ? "Il manque le titre." : "Il manque le message."); document.getElementById(!titre ? "a-titre" : "a-texte")?.focus(); return; }
    setErreur(""); setFait("");
    setRelire({ ...mot, titre, texte });
    charger(); // Le nombre de personnes, relu au moment d'envoyer.
  };
  const agir = async (geste: () => Promise<unknown>, dit: string) => {
    setOccupe(true); setErreur("");
    try { await geste(); setRelire(null); setARetirer(null); setFait(dit); await charger(); return true; }
    catch (e) { setErreur(e instanceof Error ? e.message : "Cela n’a pas marché. Réessayez dans un instant."); return false; }
    finally { setOccupe(false); }
  };
  const aQui = gens?.personnes ? `à ${pluriel(gens.personnes, "personne")}` : "";
  const envoyer = async () => {
    if (!relire) return;
    const parti = await agir(() => canal === "annonce"
      ? adminAPI.sendBroadcast(relire.titre, relire.texte, relire.ton)
      : adminAPI.createChangelog(relire.titre, relire.texte), aQui ? `Envoyée ${aQui}.` : "Envoyée.");
    if (parti) setMot(VIDE);
  };

  const liste = canal === "annonce"
    ? annonces.map((a) => ({ id: a.id, titre: a.title, texte: a.message, le: a.created_at }))
    : nouveautes.map((n) => ({ id: n.id, titre: n.title, texte: n.content, le: n.created_at }));

  return (
    <Panel title={t.titre} hint={t.hint}>
      <SegmentedControl aria-label="Que voulez-vous envoyer" value={canal} onChange={(c) => { setCanal(c); setManque(""); setFait(""); }}
        options={[{ value: "annonce", label: "Une annonce" }, { value: "nouveaute", label: "Une nouveauté" }]} />

      <form className="mt-5 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); verifier(); }}>
        <Field label={canal === "annonce" ? "Titre (facultatif)" : "Titre"} htmlFor="a-titre">
          <TextInput id="a-titre" value={mot.titre} onChange={(v) => ecrire({ titre: v })} placeholder={t.exemple[0]} />
        </Field>
        <Field label="Message" htmlFor="a-texte">
          <textarea id="a-texte" rows={4} maxLength={2000} value={mot.texte} onChange={(e) => ecrire({ texte: e.target.value })}
            className={CLASSE_ZONE} style={zoneTexte} placeholder={t.exemple[1]} />
        </Field>
        {canal === "annonce" && (
          <div>
            <p className="mb-1.5 text-[1rem] font-semibold">Au-dessus du titre, chacun lira</p>
            <Choix aria-label="Au-dessus du titre" value={mot.ton} onChange={(ton) => ecrire({ ton })} options={TONS} />
          </div>
        )}
        {manque && <FormError>{manque}</FormError>}
        <div>
          <Button type="submit" variant="secondary">{t.bouton}</Button>
          <Text size="small" className="mt-2">Vous la relirez avant l’envoi.</Text>
        </div>
      </form>
      <div role="status">{fait && <Text size="small" tone="ink" className="mt-3 font-semibold">{fait}</Text>}</div>

      {rate && <Text size="small" tone="ink" className="mt-4">Ce qui a déjà été envoyé n’a pas pu être lu.</Text>}
      {liste.length > 0 && (
        <div className="mt-6 border-t pt-5" style={{ borderColor: "var(--cap-line)" }}>
          <h3 className="text-[1.05rem]">Déjà envoyées</h3>
          <ul className="cap-lignes mt-1">
            {liste.map((x) => (
              <li key={x.id} className="flex items-start justify-between gap-4 py-3.5 last:pb-0">
                <div className="min-w-0 text-[1rem]" style={{ color: "var(--cap-ink)" }}>
                  <p className="break-words font-semibold">{x.titre}</p>
                  <p className="mt-0.5 whitespace-pre-line break-words">{x.texte}</p>
                  <Text size="caption" className="mt-1">{leJour(x.le)}</Text>
                </div>
                <button type="button" onClick={() => { setErreur(""); setFait(""); setARetirer(x); }} aria-label={`Supprimer «\u00a0${x.titre}\u00a0»`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-[color:var(--cap-surface-2)]" style={{ color: "var(--cap-ink-2)" }}>
                  <Trash2 aria-hidden className="h-5 w-5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Confirmer question={relire && `${t.question}${aQui && ` ${aQui}`}\u00a0?`} oui="Envoyer à tous" occupe={occupe} erreur={erreur}
        onOui={envoyer} onNon={() => setRelire(null)}>
        {relire && <Apercu canal={canal} mot={relire} />}
        <Text size="small">{t.ou}</Text>
        {gens && !gens.personnes && <Text size="small" tone="ink">Il n’y a encore aucun compte en dehors de l’équipe&nbsp;: elle ne se lira que dans la Communauté.</Text>}
        {!!gens?.suspendus && <Text size="small">{gens.suspendus > 1 ? `Les ${gens.suspendus} comptes suspendus ne la recevront pas.` : "Le compte suspendu ne la recevra pas."}</Text>}
      </Confirmer>

      <Confirmer question={aRetirer && t.retirer} oui="Supprimer" occupe={occupe} erreur={erreur} onNon={() => setARetirer(null)}
        onOui={() => { if (aRetirer) agir(() => (canal === "annonce" ? adminAPI.deleteBroadcast(aRetirer.id) : adminAPI.deleteChangelog(aRetirer.id)), "Supprimée."); }}>
        {aRetirer && <Text size="small" tone="ink">«&nbsp;{aRetirer.titre}&nbsp;» disparaît de la cloche de chacun et de la Communauté.</Text>}
      </Confirmer>
    </Panel>
  );
}
