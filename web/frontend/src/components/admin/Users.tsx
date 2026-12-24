"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { adminAPI, type ActiviteCompte, type AdminUser, type AdminUserDetails } from "@/lib/api";
import { GOALS, MARKETS } from "@/lib/profileQuestions";
import {
  Button, Drawer, EmptyState, Field, FormError, Heading, Panel, SegmentedControl, Text, TextInput,
} from "@/components/design-system";
import { CLASSE_ZONE, depuis, leJour, pluriel, quand, zoneTexte } from "./outils";

/**
 * Les comptes, et ce qu'on peut leur faire.
 *
 * La liste se PARCOURT : une ligne par personne, la dernière venue en vue. Le
 * détail et les gestes vivent dans la fiche. Aucun geste sérieux n'est à un
 * seul clic : chacun dit d'abord, en nommant la personne, ce qui va se passer.
 */

const PAR_PAGE = 50;
type Vue = "venue" | "inscription" | "suspendus";
const nom = (u: AdminUser) => u.first_name || u.username || u.email;

export function Users({ money, ouvrirId, onOuvrir, onEcrire }: Readonly<{
  money: (v: number) => string;
  /** La fiche ouverte vient de l'adresse : une notification y mène, et la touche Retour la referme. */
  ouvrirId: number | null;
  onOuvrir: (id: number | null) => void;
  onEcrire: (id: number) => void;
}>) {
  const [q, setQ] = useState("");
  const [vue, setVue] = useState<Vue>("venue");
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [etat, setEtat] = useState<"charge" | "pret" | "erreur">("charge");
  const demande = useRef(0);
  const [monte, setMonte] = useState(false);
  useEffect(() => setMonte(true), []);

  const charger = useCallback(async (page: number) => {
    const moi = ++demande.current;
    try {
      const d = await adminAPI.getUsers(page, PAR_PAGE, q.trim(), vue === "inscription" ? "inscription" : "venue", vue === "suspendus");
      // Une réponse en retard n'écrase pas la recherche d'après.
      if (moi !== demande.current) return;
      setRows((l) => (page === 1 ? d.users : [...l, ...d.users.filter((u) => !l.some((x) => x.id === u.id))]));
      setTotal(d.total);
      setEtat("pret");
    } catch {
      if (moi === demande.current) setEtat("erreur");
    }
  }, [q, vue]);

  useEffect(() => {
    // La recherche part après une pause : une requête par mot, pas par lettre.
    const t = setTimeout(() => charger(1), 300);
    return () => clearTimeout(t);
  }, [charger]);

  const fermer = useCallback(() => onOuvrir(null), [onOuvrir]);

  return (
    <>
      <Panel title="Les comptes" hint="Touchez une personne pour ouvrir sa fiche.">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: "var(--cap-ink-2)" }} />
          <input type="search" aria-label="Chercher un compte" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Prénom, pseudo ou e-mail"
            className="h-12 w-full rounded-[10px] pl-10 pr-3.5 text-[1rem] placeholder:text-[color:var(--cap-ink-2)]" style={zoneTexte} />
        </div>
        <SegmentedControl className="mt-3 gap-x-0" aria-label="Ordre de la liste" value={vue} onChange={setVue} options={[
          { value: "venue", label: "Derniers vus" }, { value: "inscription", label: "Nouveaux" }, { value: "suspendus", label: "Suspendus" },
        ]} />

        <div className="mt-4" aria-live="polite">
          {etat === "charge" ? <Text size="small">Chargement…</Text>
            : etat === "erreur" ? <FormError>La liste n&apos;a pas pu être chargée. Réessayez dans un instant.</FormError>
            : rows.length === 0 ? (
              <EmptyState title={vue === "suspendus" ? "Aucun compte suspendu" : "Aucun compte trouvé"}
                description={q ? "Essayez une autre orthographe, ou une partie de l'adresse." : ""} />
            ) : (
              <>
                <Text size="small">{pluriel(total, "compte")}</Text>
                <ul className="mt-1 [&>*+*]:border-t [&>*+*]:border-[color:var(--cap-line)]">
                  {rows.map((u) => (
                    <li key={u.id}>
                      <button type="button" onClick={() => onOuvrir(u.id)}
                        className="grid min-h-[44px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-left transition-colors hover:bg-[color:var(--cap-surface-2)]">
                        <span className="min-w-0">
                          <span className="block truncate text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{nom(u)}</span>
                          <span className="block truncate text-[0.88rem]" style={{ color: "var(--cap-ink-2)" }}>{u.email}</span>
                        </span>
                        <span className="text-right text-[0.88rem]" style={{ color: "var(--cap-ink-2)" }}>
                          {vue === "inscription" ? leJour(u.created_at) : depuis(u.vu_le)}
                          {u.suspendu && <span className="block font-semibold" style={{ color: "var(--cap-down)" }}>Suspendu</span>}
                          {u.is_admin ? <span className="block font-semibold" style={{ color: "var(--cap-amber-ink)" }}>Équipe</span> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {rows.length < total && (
                  <Button variant="secondary" className="mt-4 w-full" onClick={() => charger(Math.floor(rows.length / PAR_PAGE) + 1)}>Voir la suite</Button>
                )}
              </>
            )}
        </div>
      </Panel>

      {/* Posée à la racine du site : dans la page, l'en-tête et le menu du
          téléphone passaient devant, et cachaient le nom et le bouton Fermer. */}
      {monte && createPortal(
        <Drawer open={ouvrirId != null} onClose={fermer} title="Fiche du compte">
          {ouvrirId != null && (
            <Fiche key={ouvrirId} id={ouvrirId} money={money} onFermer={fermer} onChange={() => charger(1)} onEcrire={onEcrire} />
          )}
        </Drawer>, document.querySelector(".cap") ?? document.body)}
    </>
  );
}

/* ── La fiche d'une personne ───────────────────────────────────────────── */

type Geste = "suspendre" | "rouvrir" | "solde" | "zero" | "equipe" | "supprimer";
const DUREES = [["7j", "7 jours"], ["30j", "30 jours"], ["sans_fin", "Sans date de fin"]] as const;
const NIVEAUX: Record<string, string> = { beginner: "Débute", intermediate: "Connaît les bases", expert: "Trade déjà" };
const RYTHMES: Record<string, string> = { scalp: "Quelques minutes", day: "La journée", swing: "Quelques semaines", long: "Des années" };

function Bloc({ titre, children }: Readonly<{ titre: string; children: React.ReactNode }>) {
  return (
    <section className="mt-7 border-t pt-5" style={{ borderColor: "var(--cap-line)" }}>
      <h3 className="mb-2 text-[1.05rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{titre}</h3>
      {children}
    </section>
  );
}

function Lignes({ lignes }: Readonly<{ lignes: [string, string][] }>) {
  return (
    <dl>
      {lignes.map(([t, v]) => (
        <div key={t} className="flex items-baseline justify-between gap-4 py-1.5 text-[0.95rem]">
          <dt style={{ color: "var(--cap-ink-2)" }}>{t}</dt>
          <dd className="cap-num text-right" style={{ color: "var(--cap-ink)" }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Fiche({ id, money, onFermer, onChange, onEcrire }: Readonly<{
  id: number; money: (v: number) => string; onFermer: () => void; onChange: () => void; onEcrire: (id: number) => void;
}>) {
  const [d, setD] = useState<AdminUserDetails | null>(null);
  const [a, setA] = useState<ActiviteCompte | null>(null);
  const [absent, setAbsent] = useState("");
  const [geste, setGeste] = useState<Geste | null>(null);
  const [motif, setMotif] = useState("");
  const [duree, setDuree] = useState<(typeof DUREES)[number][0]>("7j");
  const [saisie, setSaisie] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    try { setD(await adminAPI.getUserDetails(id)); }
    catch (e) { setAbsent(e instanceof Error ? e.message : "Fiche introuvable."); }
  }, [id]);
  useEffect(() => {
    charger();
    adminAPI.getUserActivity(id).then(setA).catch(() => setA(null));
  }, [id, charger]);

  if (absent) return <><FormError>{absent}</FormError><Button variant="secondary" className="mt-5" onClick={onFermer}>Fermer</Button></>;
  if (!d) return <Text size="small">Chargement…</Text>;

  const u = d.user, qui = nom(u);
  const choisir = (g: Geste | null) => { setGeste(g); setErreur(""); setSaisie(""); };
  // La suppression se confirme en recopiant l'adresse : un clic de trop ne
  // doit pas pouvoir effacer quelqu'un.
  const recopie = saisie.trim().toLowerCase() === u.email.toLowerCase();
  const pret = geste === "suspendre" ? motif.trim().length >= 3 : geste === "supprimer" ? recopie : geste === "solde" ? saisie.trim() !== "" : true;

  const agir = async () => {
    setOccupe(true); setErreur("");
    try {
      if (geste === "suspendre") await adminAPI.suspendre(id, motif.trim(), duree);
      else if (geste === "rouvrir") await adminAPI.rouvrir(id);
      else if (geste === "equipe") await adminAPI.promote(id, !u.is_admin);
      else if (geste === "zero") await adminAPI.performUserAction(id, "reset_wallet");
      else if (geste === "solde") {
        const v = Number(saisie.replace(",", ".").replace(/\s/g, ""));
        if (!Number.isFinite(v) || v === 0) throw new Error("Écrivez un montant, par exemple 500 ou -250.");
        await adminAPI.adjustWallet(id, v, "Depuis la fiche");
      } else if (geste === "supprimer") {
        await adminAPI.performUserAction(id, "delete");
        onChange(); onFermer();
        return;
      }
      choisir(null); setMotif("");
      onChange();
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le geste n'a pas abouti.");
    } finally { setOccupe(false); }
  };

  const EXPLICATION: Record<Geste, string> = {
    suspendre: `${qui} n'aura plus accès au site, tout de suite et sur tous ses appareils, sauf pour vous écrire et lire vos réponses.`,
    rouvrir: `${qui} pourra revenir tout de suite.`,
    solde: `L'argent fictif de ${qui} change du montant écrit ici.`,
    zero: `L'argent fictif de ${qui} revient à 10 000 €, et ses achats en cours sont fermés. Ce n'est pas réversible.`,
    equipe: u.is_admin ? `${qui} n'aura plus accès à cet espace.` : `${qui} aura accès à tout cet espace : les comptes, les messages, les réglages.`,
    supprimer: `Le compte de ${qui} et toutes ses données seront effacés. Un abonnement en cours est d'abord arrêté. C'est définitif.`,
  };
  const VALIDER: Record<Geste, string> = {
    suspendre: "Suspendre ce compte", rouvrir: "Rouvrir ce compte", solde: "Changer le montant", zero: "Remettre à 10 000 €",
    equipe: u.is_admin ? "Retirer de l'équipe" : "Ajouter à l'équipe", supprimer: "Supprimer définitivement",
  };
  const marches = d.profil.marches.map((m) => MARKETS.find((x) => x.value === m)?.label).filter(Boolean).join(", ");
  const faits = (a?.usages ?? []).filter((x) => x.fois > 0);

  return (
    <>
      <div className="pr-10">
        <Heading level={3} as="h2">{qui}</Heading>
        <Text size="small" className="mt-1 break-words">{u.email}</Text>
      </div>

      {u.suspension && (
        <div className="mt-4 rounded-[12px] p-4 text-[0.95rem]" style={{ backgroundColor: "var(--cap-surface-2)", color: "var(--cap-ink)" }}>
          <strong style={{ color: "var(--cap-down)" }}>
            {u.suspension.jusqu_au ? `Suspendu jusqu'au ${quand(u.suspension.jusqu_au)}` : "Suspendu, sans date de fin"}
          </strong>
          <p className="mt-1">Motif montré : {u.suspension.motif}</p>
        </div>
      )}

      <div className="mt-4">
        <Lignes lignes={[
          ["Inscription", leJour(u.created_at)],
          ["Dernière venue", depuis(u.vu_le)],
          ...(a ? [["Jours venus", `${a.jours_venus}, dont ${a.jours_venus_30j} en 30 jours`] as [string, string]] : []),
        ]} />
      </div>

      {geste ? (
        <form className="mt-5 rounded-[12px] p-4" style={{ backgroundColor: "var(--cap-surface-2)" }}
          onSubmit={(e) => { e.preventDefault(); if (pret && !occupe) agir(); }} noValidate>
          <Text size="small" tone="ink">{EXPLICATION[geste]}</Text>
          {geste === "suspendre" && (
            <>
              <Field label={`Motif, que ${qui} lira`} htmlFor="f-motif" className="mt-4">
                <textarea id="f-motif" rows={3} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)}
                  className={CLASSE_ZONE} style={zoneTexte} placeholder="Des insultes dans la communauté" />
              </Field>
              <fieldset className="mt-4">
                <legend className="text-[0.85rem] font-medium" style={{ color: "var(--cap-ink)" }}>Pendant combien de temps</legend>
                {DUREES.map(([v, t]) => (
                  <label key={v} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[0.95rem]" style={{ color: "var(--cap-ink)" }}>
                    <input type="radio" name="duree" value={v} checked={duree === v} onChange={() => setDuree(v)}
                      className="h-5 w-5" style={{ accentColor: "var(--cap-ocean)" }} />
                    {t}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {geste === "solde" && (
            <Field label="Montant en euros, avec un moins pour retirer" htmlFor="f-solde" className="mt-4">
              <TextInput id="f-solde" value={saisie} onChange={setSaisie} placeholder="500 ou -250" />
            </Field>
          )}
          {geste === "supprimer" && (
            <Field label={`Pour confirmer, recopiez ${u.email}`} htmlFor="f-supprimer" className="mt-4">
              <TextInput id="f-supprimer" value={saisie} onChange={setSaisie} autoComplete="off" />
            </Field>
          )}
          {erreur && <div className="mt-3"><FormError>{erreur}</FormError></div>}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button type="submit" disabled={occupe || !pret}>{occupe ? "Un instant…" : VALIDER[geste]}</Button>
            <Button variant="secondary" onClick={() => choisir(null)} disabled={occupe}>Annuler</Button>
          </div>
        </form>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Button onClick={() => onEcrire(id)}>Écrire un message</Button>
          {u.suspendu ? <Button variant="secondary" onClick={() => choisir("rouvrir")}>Rouvrir le compte</Button>
            : !u.is_admin && <Button variant="secondary" onClick={() => choisir("suspendre")}>Suspendre</Button>}
        </div>
      )}

      <Bloc titre="À quoi lui sert le site">
        {!a ? <Text size="small">Indisponible pour le moment.</Text>
          : faits.length ? <Lignes lignes={faits.map((x) => [x.libelle, `${x.fois} fois, dont ${x.fois_30j} en 30 jours`])} />
          : <Text size="small">Rien de compté pour l&apos;instant.</Text>}
      </Bloc>

      <Bloc titre="Le profil choisi">
        <Lignes lignes={[
          ["Niveau", NIVEAUX[d.profil.niveau ?? ""] ?? "Pas de réponse"],
          ["Rythme", RYTHMES[d.profil.rythme ?? ""] ?? "Pas de réponse"],
          ["Envie", GOALS.find((g) => g.value === d.profil.but)?.label ?? "Pas de réponse"],
          ["Marchés suivis", marches || "Pas de réponse"],
        ]} />
      </Bloc>

      <Bloc titre="L'argent fictif">
        <Lignes lignes={[
          ["Disponible", d.wallet ? money(d.wallet.balance) : "Pas encore ouvert"],
          ["Achats en cours", String(d.totaux.positions_ouvertes)],
          ["Achats terminés", d.totaux.positions_fermees ? `${d.totaux.positions_fermees}, dont ${d.totaux.gagnantes} en gain` : "0"],
        ]} />
      </Bloc>

      {!geste && (
        <details className="mt-7 border-t pt-2" style={{ borderColor: "var(--cap-line)" }}>
          <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.95rem] font-semibold" style={{ color: "var(--cap-ink)" }}>Autres gestes</summary>
          <div className="mt-2 flex flex-col items-start gap-2.5">
            {d.wallet && <Button variant="secondary" onClick={() => choisir("solde")}>Changer son argent fictif</Button>}
            {d.wallet && <Button variant="secondary" onClick={() => choisir("zero")}>Remettre à 10 000 €</Button>}
            {!u.suspendu && <Button variant="secondary" onClick={() => choisir("equipe")}>{u.is_admin ? "Retirer de l'équipe" : "Ajouter à l'équipe"}</Button>}
            {!u.is_admin && (
              <button type="button" onClick={() => choisir("supprimer")} className="min-h-[44px] px-1 text-[0.95rem] font-medium underline underline-offset-[6px]" style={{ color: "var(--cap-down)" }}>
                Supprimer le compte
              </button>
            )}
          </div>
        </details>
      )}

      <Button variant="secondary" className="mt-7 w-full" onClick={onFermer}>Fermer la fiche</Button>
    </>
  );
}
