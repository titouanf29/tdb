"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { adminAPI, type FilPersonne, type LigneBoite } from "@/lib/api";
import { Button, EmptyState, Field, FormError, Panel, SegmentedControl, Text, TextInput } from "@/components/design-system";
import { typo } from "@/lib/typo";
import { CLASSE_ZONE, depuis, quand, zoneTexte } from "./outils";

/** Les teintes que les gens voient de leur côté (src/facade/espace.css) : sans fond, leurs mots flottaient dans la carte. */
const BULLES = { vous: "#E4ECE8", eux: "var(--ivoire)" };

/**
 * Les messages : une ligne par personne, celles qui attendent d'abord.
 *
 * Sur un téléphone, on voit la liste OU la conversation : les deux l'une sous
 * l'autre obligeaient à descendre toute la liste pour lire la réponse.
 */
export function Messages({ avec, onOuvrir, onFiche, onChange }: Readonly<{
  avec: number | null;
  onOuvrir: (id: number | null) => void;
  onFiche: (id: number) => void;
  /** Quelque chose a changé : le compteur du menu se relit. */
  onChange: () => void;
}>) {
  const [filtre, setFiltre] = useState<"toutes" | "sans_reponse">("toutes");
  const [q, setQ] = useState("");
  const [lignes, setLignes] = useState<LigneBoite[] | null>(null);
  const [erreur, setErreur] = useState("");
  const demande = useRef(0);

  const charger = useCallback(async () => {
    const moi = ++demande.current;
    try {
      const d = await adminAPI.boite(filtre, q.trim());
      if (moi === demande.current) { setLignes(d.conversations); setErreur(""); }
    } catch (e) {
      if (moi === demande.current) setErreur(e instanceof Error ? e.message : "Les messages n’ont pas pu être chargés.");
    }
  }, [filtre, q]);

  useEffect(() => {
    const t = setTimeout(charger, 300);
    const i = setInterval(charger, 30_000);
    return () => { clearTimeout(t); clearInterval(i); };
  }, [charger]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] xl:items-start">
      <div className={avec ? "hidden xl:block" : ""}>
        <Panel title="Messages">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: "var(--cap-ink-2)" }} />
            <input type="search" aria-label="Chercher dans les messages" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Un nom ou un mot"
              className="h-12 w-full rounded-[18px] pl-10 pr-3.5 text-[1rem] placeholder:text-[color:var(--cap-ink-2)]" style={zoneTexte} />
          </div>
          <SegmentedControl className="mt-3" aria-label="Quels messages" value={filtre} onChange={setFiltre}
            options={[{ value: "toutes", label: "Tous" }, { value: "sans_reponse", label: "Sans réponse" }]} />
          <div className="mt-3" aria-live="polite">
            {erreur ? <FormError>{erreur}</FormError>
              : !lignes ? <Text size="small">Chargement…</Text>
              : lignes.length === 0 ? (
                <Text size="small">{q ? "Rien trouvé. Essayez un autre mot." : filtre === "sans_reponse" ? "Personne n’attend de réponse." : "Personne ne vous a encore écrit."}</Text>
              ) : (
                <ul className="cap-lignes">
                  {lignes.map((c) => (
                    <li key={c.user_id}>
                      <button type="button" onClick={() => onOuvrir(c.user_id)} aria-current={c.user_id === avec ? "true" : undefined}
                        className="block w-full rounded-[18px] px-3 py-3 text-left transition-colors hover:bg-[color:var(--cap-surface-2)]"
                        style={{ backgroundColor: c.user_id === avec ? "var(--cap-surface-2)" : undefined }}>
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{c.prenom || c.email}</span>
                          <span className="shrink-0 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{depuis(c.dernier.le)}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
                          {c.dernier.de === "equipe" ? "Vous\u00a0: " : ""}{c.dernier.texte}
                        </span>
                        {(c.attend || c.suspendu) && (
                          <span className="mt-1 flex items-center gap-2 text-[0.9375rem] font-semibold" style={{ color: "var(--cap-amber-ink)" }}>
                            {c.attend && <><span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: "var(--cap-ambre)" }} />Attend votre réponse</>}
                            {c.suspendu && <span style={{ color: "var(--cap-down)" }}>Compte suspendu</span>}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </div>
          <Button href="/admin?section=users" variant="secondary" className="mt-4">Écrire à quelqu’un d’autre</Button>
          <Text size="small" className="mt-2">Choisissez la personne dans «&nbsp;Comptes&nbsp;», puis «&nbsp;Écrire un message&nbsp;».</Text>
        </Panel>
      </div>

      {avec ? (
        <Fil key={avec} id={avec} onRetour={() => onOuvrir(null)} onFiche={onFiche} onChange={() => { charger(); onChange(); }} />
      ) : (
        <div className="hidden xl:block"><Panel><EmptyState title="Choisissez une personne" description="Votre conversation s’affichera ici." /></Panel></div>
      )}
    </div>
  );
}

function Fil({ id, onRetour, onFiche, onChange }: Readonly<{ id: number; onRetour: () => void; onFiche: (id: number) => void; onChange: () => void }>) {
  const [fil, setFil] = useState<FilPersonne | null>(null);
  const [texte, setTexte] = useState("");
  const [sujet, setSujet] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const boite = useRef<HTMLDivElement | null>(null);

  const charger = useCallback(async () => {
    try { setFil(await adminAPI.messagesDe(id)); }
    catch (e) { setErreur(e instanceof Error ? e.message : "Conversation introuvable."); }
  }, [id]);
  useEffect(() => {
    charger();
    const t = setInterval(charger, 20_000);
    return () => clearInterval(t);
  }, [charger]);

  // La plus ancienne d'abord : on lit de haut en bas, la réponse est en bas.
  const conversations = [...(fil?.conversations ?? [])].reverse();
  const nb = conversations.reduce((t, c) => t + c.messages.length, 0);
  useEffect(() => { if (boite.current) boite.current.scrollTop = boite.current.scrollHeight; }, [nb]);

  const ouverte = conversations.some((c) => c.etat === "ouverte");
  const faire = async (geste: () => Promise<unknown>) => {
    setOccupe(true); setErreur("");
    try { await geste(); await charger(); onChange(); return true; }
    catch (e) { setErreur(e instanceof Error ? e.message : "Cela n’a pas abouti. Réessayez."); return false; }
    finally { setOccupe(false); }
  };
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texte.trim() || occupe) return;
    if (await faire(() => adminAPI.ecrireA(id, texte.trim(), ouverte ? undefined : sujet.trim() || undefined))) { setTexte(""); setSujet(""); }
  };

  const p = fil?.personne, qui = p?.prenom || p?.email || "";
  return (
    <div>
      <button type="button" onClick={onRetour} className="mb-2 flex min-h-[44px] items-center gap-2 text-[1rem] font-semibold xl:hidden" style={{ color: "var(--cap-ink)" }}>
        <ArrowLeft aria-hidden className="h-5 w-5" />Tous les messages
      </button>
      <Panel title={qui || "Conversation"} hint={p ? `${p.email}. Dernière venue\u00a0: ${depuis(p.vu_le)}.${p.suspendu ? " Compte suspendu." : ""}` : undefined}>
        {!fil ? (erreur ? <FormError>{erreur}</FormError> : <Text size="small">Chargement…</Text>) : (
          <>
            {nb === 0 ? <Text size="small">Vous ne vous êtes encore rien écrit.</Text> : (
              <div ref={boite} role="region" aria-label={`Messages avec ${qui}`} tabIndex={0} className="max-h-[55vh] space-y-6 overflow-y-auto pr-1">
                {conversations.map((c) => (
                  <section key={c.id}>
                    <h3 className="text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>
                      {typo(c.sujet)}{c.etat === "fermee" && <span className="font-normal" style={{ color: "var(--cap-ink-2)" }}>, réglé</span>}
                    </h3>
                    <ol className="mt-3 flex flex-col gap-4">
                      {c.messages.map((m) => (
                        <li key={m.id} className={m.de === "equipe" ? "self-end" : "self-start"} style={{ maxWidth: "min(34rem, 90%)" }}>
                          <p className={`text-[0.9375rem] ${m.de === "equipe" ? "text-right" : ""}`} style={{ color: "var(--cap-ink-2)" }}>
                            {m.de === "equipe" ? "Vous" : qui}, {quand(m.le)}
                          </p>
                          <div className="mt-1 whitespace-pre-wrap break-words rounded-[18px] px-4 py-3 text-[1rem] leading-[1.55]"
                            style={{ color: "var(--cap-ink)", backgroundColor: m.de === "equipe" ? BULLES.vous : BULLES.eux }}>
                            {m.texte}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            )}

            <form onSubmit={envoyer} className="mt-6 space-y-4" noValidate>
              {!ouverte && (
                <Field label="Sujet (facultatif)" htmlFor="m-sujet"><TextInput id="m-sujet" value={sujet} onChange={setSujet} /></Field>
              )}
              <Field label={`Votre message à ${qui}`} htmlFor="m-texte">
                <textarea id="m-texte" rows={4} maxLength={5000} value={texte} onChange={(e) => setTexte(e.target.value)} className={CLASSE_ZONE} style={zoneTexte} />
              </Field>
              {erreur && <FormError>{erreur}</FormError>}
              <div className="flex flex-wrap gap-2.5">
                <Button type="submit" disabled={occupe || !texte.trim()}>{occupe ? "Un instant…" : "Envoyer"}</Button>
                {ouverte && <Button variant="secondary" disabled={occupe} onClick={() => faire(() => adminAPI.regler(id))}>C’est réglé</Button>}
                <Button variant="secondary" onClick={() => onFiche(id)}>Voir sa fiche</Button>
                {/* « Un actif qui manque » : l'endroit où l'ajouter est au bout de la liste des messages. */}
                {conversations.some((c) => c.etat === "ouverte" && /\bactif\b/i.test(c.sujet)) && <Button variant="secondary" href="/admin?section=support&voir=actifs">Ajouter un actif</Button>}
              </div>
            </form>
          </>
        )}
      </Panel>
    </div>
  );
}
