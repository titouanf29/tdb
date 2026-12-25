"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminAPI, type ActifAjoute, type AdminAssetRequest } from "@/lib/api";
import { Lien } from "@/components/app/Lien";
import { Button, Field, FormError, Panel, Text, TextInput } from "@/components/design-system";
import { typo } from "@/lib/typo";
import { Fait } from "./Fait";
import { CLASSE_ZONE, pluriel, zoneTexte } from "./outils";

/**
 * Les actifs à ajouter au site.
 *
 * Aujourd'hui, les gens en demandent un par message (« Un actif qui manque ») : on l'ajoute ici, puis on leur répond.
 * « Actifs demandés » garde les demandes d'avant, qui avaient leur propre liste, et ne se montre que s'il y en a.
 *
 * Une demande se traite sans deviner : « Soitec », c'est SOI.PA à Paris, et dans le doute on le demande à la personne.
 *
 *   · Ajouter au site : le code Yahoo, le nom et le marché. Le serveur vérifie qu'un prix arrive, et prévient la personne.
 *   · Demander une précision : la question part dans « Écrire à l'équipe » ; la réponse se lit ici, dans la ligne.
 *   · Accepter pour plus tard : la demande reste à faire, sans que la personne reçoive rien.
 *   · Refuser : la personne lit la raison.
 */

const ETAT: Record<string, { mot: string; couleur: string }> = {
  pending: { mot: "Nouvelle", couleur: "var(--cap-ambre)" },
  info_requested: { mot: "Précision demandée", couleur: "var(--cap-ocean)" },
  accepted: { mot: "Acceptée, à ajouter", couleur: "var(--cap-ambre)" },
  added: { mot: "Ajouté au site", couleur: "var(--cap-ink-4)" },
  approved: { mot: "Ajouté au site", couleur: "var(--cap-ink-4)" },
  rejected: { mot: "Refusée", couleur: "var(--cap-ink-4)" },
};
const OUVERTS = ["pending", "info_requested", "accepted"];

const MARCHES = [
  { value: "", label: "Trouvé d’après le code" },
  { value: "EUROPE", label: "Europe" },
  { value: "USA", label: "États-Unis" },
  { value: "ASIA", label: "Asie" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "COMMODITIES", label: "Matières premières" },
];

type Saisie = { code: string; nom: string; marche: string };

/** Le code, le nom, le marché : les mêmes trois cases pour une demande et pour un ajout direct. */
function TroisCases({ id, v, onChange }: Readonly<{ id: string; v: Saisie; onChange: (v: Saisie) => void }>) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Son code sur Yahoo Finance" htmlFor={`${id}-code`} hint="Par exemple SOI.PA pour Soitec">
        <TextInput id={`${id}-code`} value={v.code} onChange={(x) => onChange({ ...v, code: x.toUpperCase() })} required autoComplete="off" />
      </Field>
      <Field label="Nom affiché" htmlFor={`${id}-nom`}>
        <TextInput id={`${id}-nom`} value={v.nom} onChange={(x) => onChange({ ...v, nom: x })} placeholder="Soitec" autoComplete="off" />
      </Field>
      <Field label="Marché" htmlFor={`${id}-marche`}>
        <select id={`${id}-marche`} value={v.marche} onChange={(e) => onChange({ ...v, marche: e.target.value })} className="cap-champ">
          {MARCHES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </Field>
    </div>
  );
}

function Ligne({ r, onDebut, onFait }: Readonly<{ r: AdminAssetRequest; onDebut: () => void; onFait: (dit: string) => Promise<void> }>) {
  const [mode, setMode] = useState<"question" | "ajout" | "refus" | null>(null);
  const [texte, setTexte] = useState("");
  const [saisie, setSaisie] = useState<Saisie>({ code: r.symbol, nom: r.asset_name || "", marche: "" });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const forme = useRef<HTMLFormElement>(null), bouton = useRef<HTMLElement | null>(null);
  useEffect(() => { if (mode) forme.current?.querySelector<HTMLElement>("input, textarea")?.focus(); }, [mode]);

  const ouvert = OUVERTS.includes(r.status);
  const etat = ETAT[r.status] ?? { mot: r.status, couleur: "var(--cap-ink-4)" };
  const nom = r.asset_name || r.symbol, code = r.symbole_final || r.symbol, qui = r.first_name || r.username || r.email;

  const ouvrir = (m: "question" | "ajout" | "refus") => { bouton.current = document.activeElement as HTMLElement | null; setErreur(""); setMode(mode === m ? null : m); };
  const annuler = () => { setErreur(""); setMode(null); bouton.current?.focus(); };
  const faire = async (f: () => Promise<unknown>, dit: string) => {
    setOccupe(true); setErreur(""); onDebut();
    try { await f(); setMode(null); setTexte(""); await onFait(dit); }
    catch (e) { setErreur(e instanceof Error ? e.message : "Cela n’a pas marché. Réessayez dans un instant."); }
    finally { setOccupe(false); }
  };
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    const dit = texte.trim();
    if (mode === "ajout") faire(() => adminAPI.assetRequestAdded(r.id, saisie.code.trim(), saisie.nom.trim() || undefined, saisie.marche || undefined),
      `${saisie.nom.trim() || saisie.code.trim()} est sur le site, et ${qui || "la personne"} est au courant.`);
    else if (dit && mode === "question") faire(() => adminAPI.assetRequestQuestion(r.id, dit), "votre question est partie.");
    else if (dit) faire(() => adminAPI.assetRequestAction(r.id, "reject", dit), `la demande est refusée, et ${qui || "la personne"} lira pourquoi.`);
  };

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
        <strong className="break-words font-semibold" style={{ color: "var(--cap-ink)" }}>{nom}</strong>
        {code !== nom && <span className="cap-num">{code}</span>}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: etat.couleur }} />{etat.mot}
        </span>
      </p>
      {r.reason && <p className="mt-1 max-w-[44rem] break-words text-[1rem]" style={{ color: "var(--cap-ink)" }}>«&nbsp;{r.reason}&nbsp;»</p>}
      <p className="mt-0.5 break-words text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
        {qui ? <>Demandé par <Lien href={`/admin?section=users&compte=${r.user_id}`} className="cap-lien py-1">{qui}</Lien></> : "Demandé par quelqu’un dont le compte a été supprimé"}
        {r.admin_notes ? `. Votre note\u00a0: ${r.admin_notes}` : ""}
      </p>
      {/* L'échange de précisions, tant que la demande est en cours. */}
      {r.dernier_message && ouvert && (
        <div className="mt-2.5 max-w-[44rem] rounded-[18px] px-4 py-3" style={{ backgroundColor: r.dernier_de_admin ? "#E4ECE8" : "var(--ivoire)" }}>
          <Text size="small">{r.dernier_de_admin ? "Vous avez demandé\u00a0:" : `${qui || "La personne"} a répondu\u00a0:`}</Text>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[1rem]" style={{ color: "var(--cap-ink)" }}>{r.dernier_message}</p>
        </div>
      )}

      {ouvert && (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" disabled={occupe} onClick={() => ouvrir("ajout")}>Ajouter au site</Button>
          <Button variant="secondary" disabled={occupe} onClick={() => ouvrir("refus")}>Refuser</Button>
          <Button variant="secondary" disabled={occupe} onClick={() => ouvrir("question")}>Demander une précision</Button>
          {r.status !== "accepted" && (
            <Button variant="secondary" disabled={occupe} onClick={() => faire(() => adminAPI.assetRequestAction(r.id, "approve"), "la demande est acceptée. Il reste à ajouter l’actif.")}>
              Accepter pour plus tard
            </Button>
          )}
        </div>
      )}
      {erreur && !mode && <div className="mt-4"><FormError>{typo(erreur)}</FormError></div>}

      {mode && (
        <form ref={forme} className="mt-5 space-y-4" onSubmit={envoyer} noValidate>
          {mode === "ajout" ? <TroisCases id={`demande-${r.id}`} v={saisie} onChange={setSaisie} /> : (
            <Field label={mode === "question" ? "Votre question" : `La raison du refus, que ${qui || "la personne"} lira`} htmlFor={`demande-${r.id}-mot`}>
              <textarea id={`demande-${r.id}-mot`} rows={3} maxLength={2000} value={texte} onChange={(e) => setTexte(e.target.value)} className={CLASSE_ZONE} style={zoneTexte}
                placeholder={mode === "question" ? "Bonjour, s’agit-il bien de Soitec, à la Bourse de Paris\u00a0?" : "Cet actif s’échange trop peu pour être suivi ici."} />
            </Field>
          )}
          {mode === "ajout" && !erreur && <Text size="small">Si aucun prix n’arrive avec ce code, rien n’est ajouté.</Text>}
          {erreur && <FormError>{typo(erreur)}</FormError>}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" disabled={occupe || !(mode === "ajout" ? saisie.code : texte).trim()}>
              {occupe ? "Un instant…" : mode === "ajout" ? `Ajouter et prévenir ${qui || "la personne"}` : mode === "question" ? "Envoyer la question" : "Refuser la demande"}
            </Button>
            <Button variant="secondary" disabled={occupe} onClick={annuler}>Annuler</Button>
          </div>
        </form>
      )}
    </li>
  );
}

const VIDE: Saisie = { code: "", nom: "", marche: "" };

function AjoutDirect({ onFait }: Readonly<{ onFait: () => Promise<void> }>) {
  const [saisie, setSaisie] = useState(VIDE);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState("");
  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    setOccupe(true); setErreur(""); setFait("");
    try {
      const r = await adminAPI.addAssetDirect(saisie.code.trim(), saisie.nom.trim() || undefined, saisie.marche || undefined);
      setFait(`C’est fait\u00a0: ${saisie.nom.trim() || r.symbol} est sur le site. Dernier prix lu\u00a0: ${r.prix.toLocaleString("fr-FR", r.prix < 1 ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`);
      setSaisie(VIDE);
      await onFait();
    } catch (err) { setErreur(err instanceof Error ? err.message : "Cela n’a pas marché. Réessayez dans un instant."); }
    finally { setOccupe(false); }
  };
  return (
    <form className="space-y-4" onSubmit={ajouter} noValidate>
      <TroisCases id="ajout" v={saisie} onChange={(v) => { setSaisie(v); setErreur(""); setFait(""); }} />
      {erreur && <FormError>{typo(erreur)}</FormError>}
      <Button type="submit" variant="secondary" disabled={occupe || !saisie.code.trim()}>{occupe ? "Un instant…" : "Ajouter au site"}</Button>
      <Fait>{fait}</Fait>
    </form>
  );
}

export function AssetRequests() {
  const [demandes, setDemandes] = useState<AdminAssetRequest[]>([]);
  const [ajoutes, setAjoutes] = useState<ActifAjoute[]>([]);
  const [rate, setRate] = useState(false);
  const [fait, setFait] = useState("");

  const charger = useCallback(async () => {
    try { setDemandes((await adminAPI.getAssetRequests()).requests || []); setRate(false); } catch { setRate(true); }
    try { setAjoutes((await adminAPI.getAddedAssets()).actifs || []); } catch { setAjoutes([]); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  // Ce qui attend une action d'abord ; le reste, du plus récent au plus ancien.
  const triees = [...demandes].sort((a, b) => {
    const oa = OUVERTS.includes(a.status), ob = OUVERTS.includes(b.status);
    if (oa !== ob) return oa ? -1 : 1;
    return (b.created_at || "").localeCompare(a.created_at || "");
  });
  const enCours = demandes.filter((r) => OUVERTS.includes(r.status)).length;

  return (
    <div className="space-y-6">
      {(rate || demandes.length > 0) && (
        <Panel title="Actifs demandés" hint={`Des actions, des cryptos ou des matières premières que des gens n’ont pas trouvées sur le site. ${enCours ? `${pluriel(enCours, "demande")} en cours.` : "Tout est traité."}`}>
          <Fait className="mb-3">{fait && `C’est fait\u00a0: ${fait}`}</Fait>
          {rate ? <Text size="small" tone="ink">Les demandes n’ont pas pu être lues. Réessayez dans un instant.</Text> : (
            <ul className="cap-lignes">
              {triees.map((r) => <Ligne key={r.id} r={r} onDebut={() => setFait("")} onFait={async (dit) => { await charger(); setFait(dit); }} />)}
            </ul>
          )}
        </Panel>
      )}

      <Panel title="Ajouter un actif" hint="Quand quelqu’un vous en demande un, par message ou de vive voix. Pensez à lui répondre ensuite.">
        <AjoutDirect onFait={charger} />
        {ajoutes.length > 0 && (
          <div className="mt-6 border-t pt-5" style={{ borderColor: "var(--cap-line)" }}>
            <h3 className="text-[1.05rem]">Déjà ajoutés</h3>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
              {ajoutes.map((a) => (
                <li key={a.symbol} className="text-[1rem]" style={{ color: "var(--cap-ink)" }}>
                  {a.nom || a.symbol}{a.nom && a.nom !== a.symbol && <span className="cap-num" style={{ color: "var(--cap-ink-2)" }}> ({a.symbol})</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </div>
  );
}
