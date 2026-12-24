"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { communityAPI, marketAPI, type AssetRequest, type FilEquipe } from "@/lib/api";
import {
  Button, EmptyState, Field, FormError, Heading, Panel, Text, TextInput,
} from "@/components/design-system";

/**
 * Écrire à l'équipe : les échanges entre une personne et l'équipe, dans
 * l'ordre, avec de quoi répondre. `/support?ticket=ID`, l'adresse des
 * notifications, ouvre la bonne conversation.
 */

function quand(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
}

const zone = {
  backgroundColor: "var(--cap-bg)",
  color: "var(--cap-ink)",
  boxShadow: "inset 0 0 0 1px var(--cap-line-strong)",
} as const;

const ETAPE: Record<string, string> = {
  pending: "Reçue, l'équipe va l'étudier",
  info_requested: "L'équipe vous pose une question",
  accepted: "Acceptée, en cours d'ajout",
  added: "Ajoutée au site",
  approved: "Ajoutée au site",
  rejected: "Non retenue",
};

/** Demander un actif absent, et suivre où en est chaque demande. */
function ActifsDemandes({ initial }: { initial: string }) {
  const [liste, setListe] = useState<AssetRequest[] | null>(null);
  const [nom, setNom] = useState(initial);
  const [pourquoi, setPourquoi] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [envoye, setEnvoye] = useState(false);

  const charger = useCallback(async () => {
    try { setListe((await marketAPI.getMyAssetRequests()).requests || []); } catch { setListe([]); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return;
    setOccupe(true); setErreur(""); setEnvoye(false);
    try {
      await marketAPI.requestAsset({ symbol: nom.trim(), asset_name: nom.trim(), reason: pourquoi.trim() || undefined });
      setNom(""); setPourquoi(""); setEnvoye(true);
      await charger();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Envoi impossible.");
    } finally { setOccupe(false); }
  };

  return (
    <Panel
      title="Demander un actif"
      hint="Une action, une crypto, un indice absent du site : donnez son nom ou son symbole, l'équipe l'ajoute et vous prévient."
    >
      <form onSubmit={envoyer} className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-start" noValidate>
        <Field label="Nom ou symbole" htmlFor="a-nom" hint="Ex. Soitec, ou SOI.PA">
          <TextInput id="a-nom" value={nom} onChange={setNom} placeholder="Soitec" required />
        </Field>
        <Field label="Pourquoi (facultatif)" htmlFor="a-pq">
          <TextInput id="a-pq" value={pourquoi} onChange={setPourquoi} placeholder="Je le suis depuis longtemps…" />
        </Field>
        <div className="sm:pt-[1.85rem]"><Button type="submit" size="md" disabled={occupe || !nom.trim()}>{occupe ? "Envoi…" : "Demander"}</Button></div>
      </form>
      {erreur && <div className="mt-3"><FormError>{erreur}</FormError></div>}
      {envoye && <Text size="small" tone="up" className="mt-3">Demande envoyée. Vous serez prévenu dès que l&apos;actif est ajouté.</Text>}

      {liste && liste.length > 0 && (
        <ul className="mt-6 border-t pt-2 [&>*+*]:border-t [&>*+*]:border-[color:var(--cap-line)]" style={{ borderColor: "var(--cap-line)" }}>
          {liste.map((r) => {
            const ajoute = r.status === "added" || r.status === "approved";
            const sym = r.symbole_final || r.symbol;
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <div className="min-w-0">
                  <span className="text-[0.95rem] font-semibold" style={{ color: "var(--cap-ink)", fontFamily: "var(--cap-font-display)" }}>
                    {r.asset_name || r.symbol}
                  </span>
                  <span className="ml-2 text-[0.85rem]" style={{ color: "var(--cap-ink-2)" }}>
                    {ETAPE[r.status] ?? r.status}
                    {r.status === "rejected" && r.admin_notes ? ` : ${r.admin_notes}` : ""}
                  </span>
                </div>
                {ajoute ? (
                  <Button href={`/analysis?symbol=${encodeURIComponent(sym)}`} variant="secondary" size="md">Analyser {sym}</Button>
                ) : r.ticket_id ? (
                  <Button href={`/support?ticket=${r.ticket_id}`} variant="secondary" size="md">Répondre à l&apos;équipe</Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Support() {
  const router = useRouter();
  const params = useSearchParams();
  const choisi = Number(params.get("ticket")) || null;
  const actifDemande = params.get("actif") || "";

  const [fils, setFils] = useState<FilEquipe[] | null>(null);
  const [reponse, setReponse] = useState("");
  // `?nouveau=1` ouvre directement le formulaire : c'est là que la visite
  // « Contacter le support » et l'avis de l'accueil mènent.
  const [nouveau, setNouveau] = useState(params.get("nouveau") === "1");
  const [sujet, setSujet] = useState("");
  const [corps, setCorps] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const boite = useRef<HTMLDivElement | null>(null);

  const charger = useCallback(async () => {
    try { setFils((await communityAPI.messagesEquipe()).conversations); }
    catch (e) { setErreur(e instanceof Error ? e.message : "Vos messages n'ont pas pu être chargés."); setFils((l) => l ?? []); }
  }, []);

  // Les réponses de l'équipe arrivent sans recharger la page.
  useEffect(() => {
    charger();
    const t = setInterval(charger, 20_000);
    return () => clearInterval(t);
  }, [charger]);

  // Une adresse qui change (une notification touchée ici même) quitte le formulaire.
  useEffect(() => { if (choisi) setNouveau(false); }, [choisi]);

  // Sans numéro dans l'adresse, la conversation la plus récente s'ouvre.
  const fil = fils?.find((f) => f.id === choisi) ?? (choisi ? null : fils?.[0] ?? null);
  const formulaire = nouveau || (fils !== null && fils.length === 0);
  const dernier = fil?.messages[fil.messages.length - 1]?.id;

  useEffect(() => { if (boite.current) boite.current.scrollTop = boite.current.scrollHeight; }, [dernier, formulaire]);

  // Lu jusqu'au dernier message AFFICHÉ : une réponse arrivée entre-temps
  // reste nouvelle.
  const aLire = !formulaire && fil && fil.non_lus > 0 ? fil.id : null;
  useEffect(() => {
    if (aLire) communityAPI.messagesEquipeLus(aLire, dernier).then(charger).catch(() => {});
  }, [aLire, dernier, charger]);

  const envoyer = async (m: { texte: string; sujet?: string; id?: number }) => {
    setOccupe(true); setErreur("");
    try {
      const r = await communityAPI.ecrireEquipe(m);
      await charger();
      setNouveau(false);
      router.replace(`/support?ticket=${r.id}`, { scroll: false });
      return true;
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Le message n'est pas parti. Réessayez.");
      return false;
    } finally { setOccupe(false); }
  };
  const repondre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fil && reponse.trim() && !occupe && (await envoyer({ texte: reponse.trim(), id: fil.id }))) setReponse("");
  };
  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (corps.trim() && !occupe && (await envoyer({ texte: corps.trim(), sujet: sujet.trim() || undefined }))) { setSujet(""); setCorps(""); }
  };

  return (
    <div className="relative flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div>
          <Heading level={1}>Écrire à l&apos;équipe</Heading>
          <Text className="mt-2.5 max-w-[36rem]">
            Une question, un problème, une idée : l&apos;équipe lit chaque message et vous répond ici.
          </Text>
        </div>
        {!formulaire && fils && <Button size="md" onClick={() => { setNouveau(true); setErreur(""); }}>Nouveau message</Button>}
      </header>

      {erreur && <FormError>{erreur}</FormError>}

      <div className={fils && fils.length > 1 ? "grid gap-5 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.6fr)] lg:items-start" : ""}>
        {fils && fils.length > 1 && (
          <Panel title="Vos conversations">
            <ul className="-mx-2 flex flex-col">
              {fils.map((f) => {
                const actif = f.id === fil?.id && !formulaire;
                return (
                  <li key={f.id}>
                    <button type="button" onClick={() => { setNouveau(false); router.replace(`/support?ticket=${f.id}`, { scroll: false }); }}
                      aria-current={actif ? "true" : undefined}
                      className="min-h-[44px] w-full rounded-[10px] px-2 py-3 text-left transition-colors hover:bg-[color:var(--cap-surface-2)]"
                      style={{ backgroundColor: actif ? "var(--cap-surface-2)" : undefined }}>
                      <span className="block truncate text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{f.sujet}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[0.88rem]" style={{ color: f.non_lus ? "var(--cap-amber-ink)" : "var(--cap-ink-2)" }}>
                        {f.non_lus > 0 && <span aria-hidden className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: "var(--cap-ambre)" }} />}
                        {f.non_lus ? "Nouvelle réponse" : f.etat === "fermee" ? "Réglée" : quand(f.maj)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}

        {!fils ? <Panel><Text size="small">Chargement…</Text></Panel> : formulaire ? (
          <div data-visite="support-nouvelle">
            <Panel title="Votre message">
              <form onSubmit={creer} className="space-y-4" noValidate>
                <Field label="Sujet (facultatif)" htmlFor="s-sujet">
                  <TextInput id="s-sujet" value={sujet} onChange={setSujet} placeholder="Une question sur une leçon" />
                </Field>
                <Field label="Message" htmlFor="s-corps">
                  <textarea id="s-corps" value={corps} onChange={(e) => setCorps(e.target.value)} rows={6} maxLength={5000}
                    className="w-full resize-y rounded-[12px] px-3.5 py-3 text-[1rem] placeholder:text-[color:var(--cap-ink-2)]"
                    style={zone} placeholder="Dites ce qui se passe, avec vos mots." required />
                </Field>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" size="md" disabled={occupe || !corps.trim()}>{occupe ? "Envoi…" : "Envoyer"}</Button>
                  {fils.length > 0 && <Button variant="secondary" size="md" onClick={() => setNouveau(false)}>Annuler</Button>}
                </div>
              </form>
            </Panel>
          </div>
        ) : !fil ? (
          <Panel>
            <EmptyState title="Conversation introuvable" description="Elle n'est pas dans vos messages."
              action={{ label: "Voir mes messages", onClick: () => router.replace("/support") }} />
          </Panel>
        ) : (
          <Panel title={fil.sujet} hint={fil.etat === "fermee" ? "Réglée. Répondez pour la rouvrir." : undefined}>
            <div ref={boite} role="region" aria-label="Messages" tabIndex={0} className="max-h-[60vh] overflow-y-auto pr-1">
              <ol className="flex flex-col gap-4">
                {fil.messages.map((m) => {
                  const equipe = m.de === "equipe";
                  return (
                    <li key={m.id} className={equipe ? "self-start" : "self-end"} style={{ maxWidth: "min(36rem, 92%)" }}>
                      <p className={`text-[0.85rem] ${equipe ? "" : "text-right"}`} style={{ color: "var(--cap-ink-2)" }}>
                        <span className="font-semibold" style={{ color: equipe ? "var(--cap-amber-ink)" : "var(--cap-ink-2)" }}>{equipe ? "L'équipe" : "Vous"}</span>
                        {", "}{quand(m.le)}
                      </p>
                      <div className="mt-1 whitespace-pre-wrap break-words rounded-[14px] px-4 py-3 text-[1rem] leading-[1.6]"
                        style={equipe
                          ? { backgroundColor: "var(--cap-surface)", color: "var(--cap-ink)", boxShadow: "inset 3px 0 0 var(--cap-ambre), inset 0 0 0 1px var(--cap-line-strong)" }
                          : { backgroundColor: "var(--cap-surface-2)", color: "var(--cap-ink)" }}>
                        {m.texte}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
            <form onSubmit={repondre} className="mt-6 space-y-3" noValidate>
              <Field label="Votre réponse" htmlFor="s-reponse">
                <textarea id="s-reponse" value={reponse} onChange={(e) => setReponse(e.target.value)} rows={3} maxLength={5000}
                  className="w-full resize-y rounded-[12px] px-3.5 py-3 text-[1rem]" style={zone} />
              </Field>
              <Button type="submit" size="md" disabled={occupe || !reponse.trim()}>{occupe ? "Envoi…" : "Envoyer"}</Button>
            </form>
          </Panel>
        )}
      </div>

      <ActifsDemandes initial={actifDemande} />
    </div>
  );
}

export default function SupportPage() {
  return (
    <Suspense fallback={null}>
      <Support />
    </Suspense>
  );
}
