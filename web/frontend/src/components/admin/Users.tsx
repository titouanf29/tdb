"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { adminAPI, type ActiviteCompte, type AdminUser, type AdminUserDetails } from "@/lib/api";
import { GOALS, MARKETS } from "@/lib/profileQuestions";
import { Button, Drawer, EmptyState, Field, FormError, Heading, Panel, Text, TextInput } from "@/components/design-system";
import { Choix } from "./Choix";
import { useFenetre } from "./Confirmer";
import { Repli } from "./Repli";
import { depuis, leJour, pluriel, quand } from "./outils";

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

export function Users({ money, voir, ouvrirId, onOuvrir, onEcrire }: Readonly<{
  money: (v: number) => string;
  /** « nouveaux » : la liste commence par les derniers inscrits. */
  voir: string | null;
  /** La fiche ouverte vient de l'adresse : une notification y mène, et la touche Retour la referme. */
  ouvrirId: number | null;
  onOuvrir: (id: number | null) => void;
  onEcrire: (id: number) => void;
}>) {
  const [q, setQ] = useState("");
  const [vue, setVue] = useState<Vue>(voir === "nouveaux" ? "inscription" : "venue");
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [etat, setEtat] = useState<"charge" | "pret" | "erreur">("charge");
  const [fait, setFait] = useState("");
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
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: "var(--cap-ink-2)" }} />
          <input type="search" aria-label="Chercher un compte" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Prénom, pseudo ou e-mail"
            className="cap-champ !pl-11" />
        </div>
        <Choix className="mt-3" aria-label="Qui voir d’abord" value={vue} onChange={setVue} options={[
          { value: "venue", label: "Derniers vus" }, { value: "inscription", label: "Nouveaux" }, { value: "suspendus", label: "Suspendus" },
        ]} />
        <div role="status">{fait && <Text size="small" tone="ink" className="mt-4 font-semibold">{fait}</Text>}</div>

        <div className="mt-4" aria-live="polite">
          {etat === "charge" ? <Text size="small">Chargement…</Text>
            : etat === "erreur" ? <FormError>La liste n’a pas pu être chargée. Réessayez dans un instant.</FormError>
            : rows.length === 0 ? (
              <EmptyState title={vue === "suspendus" ? "Aucun compte suspendu" : "Aucun compte trouvé"}
                description={q ? "Essayez une autre orthographe, ou une partie de l’adresse." : ""} />
            ) : (
              <>
                <div className="flex justify-between gap-4 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
                  <span>{pluriel(total, "compte")}</span><span>{vue === "inscription" ? "Inscription" : "Dernière venue"}</span>
                </div>
                <ul className="mt-1 cap-lignes">
                  {rows.map((u) => (
                    <li key={u.id}>
                      <button type="button" onClick={() => onOuvrir(u.id)}
                        className="grid min-h-[44px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-left transition-colors hover:bg-[color:var(--cap-surface-2)]">
                        <span className="min-w-0">
                          <span className="block truncate text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{nom(u)}</span>
                          <span className="block truncate text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{u.email}</span>
                        </span>
                        <span className="text-right text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>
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
            <Fiche key={ouvrirId} id={ouvrirId} money={money} onFermer={fermer} onChange={(dit) => { charger(1); setFait(dit ?? ""); }} onEcrire={onEcrire} />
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

function Lignes({ lignes }: Readonly<{ lignes: [string, React.ReactNode][] }>) {
  return (
    <dl>
      {lignes.map(([t, v]) => (
        <div key={t} className="flex items-baseline justify-between gap-4 py-1.5 text-[1rem]">
          <dt style={{ color: "var(--cap-ink-2)" }}>{t}</dt>
          <dd className="cap-num text-right" style={{ color: "var(--cap-ink)" }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** « 1 jour depuis son inscription », « 12 jours depuis son inscription, dont 4 ces 30 derniers jours ». */
const enTout = (n: number, recent: number, mot: string, suite = "") =>
  `${pluriel(n, mot, mot === "fois" ? "fois" : undefined)}${suite}${recent < n ? `, dont ${recent.toLocaleString("fr-FR")} ces 30 derniers jours` : ""}`;

function Fiche({ id, money, onFermer, onChange, onEcrire }: Readonly<{
  id: number; money: (v: number) => string; onFermer: () => void;
  /** `dit` : ce qui vient d'être fait, quand la fiche se ferme avec. */
  onChange: (dit?: string) => void; onEcrire: (id: number) => void;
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
  const [fait, setFait] = useState("");
  const fiche = useFenetre<HTMLDivElement>();
  const question = useRef<HTMLHeadingElement>(null);
  // D'où l'on est parti vers une question : « Annuler » y ramène, sans perdre sa place dans la fiche.
  const depart = useRef<{ haut: number; bouton: Element | null } | null>(null);

  /* La question d'un geste prend toute la fiche, en haut, le curseur dans la case à remplir. Elle s'ouvrait au milieu, hors
     de l'écran : on ne voyait qu'un bouton pâle, sans savoir ce qu'il attendait. */
  useEffect(() => {
    const boite = fiche.current?.closest<HTMLElement>('[role="dialog"]');
    if (!boite) return;
    if (geste) {
      boite.scrollTop = 0;
      (boite.querySelector<HTMLElement>("#f-motif, #f-solde, #f-supprimer") ?? question.current)?.focus({ preventScroll: true });
    } else if (depart.current) {
      boite.scrollTop = depart.current.haut;
      (depart.current.bouton as HTMLElement | null)?.focus?.({ preventScroll: true });
      depart.current = null;
    }
  }, [geste, fiche]);

  const charger = useCallback(async () => {
    try { setD(await adminAPI.getUserDetails(id)); }
    catch (e) { setAbsent(e instanceof Error ? e.message : "Fiche introuvable."); }
  }, [id]);
  useEffect(() => {
    charger();
    adminAPI.getUserActivity(id).then(setA).catch(() => setA(null));
  }, [id, charger]);

  if (absent || !d) return (
    <div ref={fiche} tabIndex={-1} className="!outline-none">
      {absent ? <><div className="pr-12"><FormError>{absent}</FormError></div><Button variant="secondary" className="mt-5" onClick={onFermer}>Fermer</Button></>
        : <Text size="small">Chargement…</Text>}
    </div>
  );

  const u = d.user, qui = nom(u);
  const choisir = (g: Geste) => {
    depart.current = { haut: fiche.current?.closest('[role="dialog"]')?.scrollTop ?? 0, bouton: document.activeElement };
    setGeste(g); setErreur(""); setSaisie(""); setFait("");
  };
  // La suppression se confirme en recopiant l'adresse : un clic de trop ne
  // doit pas pouvoir effacer quelqu'un.
  const recopie = saisie.trim().toLowerCase() === u.email.toLowerCase();
  const pret = geste === "suspendre" ? motif.trim().length >= 3 : geste === "supprimer" ? recopie : geste === "solde" ? saisie.trim() !== "" : true;

  const agir = async () => {
    if (!geste) return;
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
        onChange(`Le compte de ${qui} est supprimé.`); onFermer();
        return;
      }
      onChange();
      await charger();
      // C'est fait : la fiche se relit du début, avec ce qui vient de changer.
      depart.current = { haut: 0, bouton: fiche.current };
      setFait(FAIT[geste]); setGeste(null); setMotif("");
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le geste n’a pas abouti.");
    } finally { setOccupe(false); }
  };

  const EXPLICATION: Record<Geste, string> = {
    suspendre: `${qui} n’aura plus accès au site, tout de suite et sur tous ses appareils, sauf pour vous écrire et lire vos réponses.${u.abonne ? " Son abonnement Premium, lui, continue\u00a0: arrêtez-le dans Stripe, et remboursez le mois en cours au prorata." : ""}`,
    rouvrir: `${qui} pourra revenir tout de suite.`,
    solde: `L’argent fictif de ${qui} change du montant écrit ici.`,
    zero: `L’argent fictif de ${qui} revient à 10\u00a0000\u00a0€, et ses achats en cours sont fermés. Ce n’est pas réversible.`,
    equipe: u.is_admin ? `${qui} n’aura plus accès à cet espace.` : `${qui} aura accès à tout cet espace\u00a0: les comptes, les messages, les réglages.`,
    supprimer: `Le compte de ${qui} et toutes ses données seront effacés. Un abonnement en cours est d’abord arrêté. C’est définitif.`,
  };
  const QUESTION: Record<Geste, string> = {
    suspendre: `Suspendre ${qui}\u00a0?`, rouvrir: `Rouvrir le compte de ${qui}\u00a0?`, solde: `Changer l’argent fictif de ${qui}`,
    zero: `Remettre ${qui} à 10\u00a0000\u00a0€\u00a0?`, equipe: u.is_admin ? `Retirer ${qui} de l’équipe\u00a0?` : `Ajouter ${qui} à l’équipe\u00a0?`,
    supprimer: `Supprimer le compte de ${qui}\u00a0?`,
  };
  const FAIT: Record<Geste, string> = {
    suspendre: "C’est fait\u00a0: ce compte est suspendu.", rouvrir: "C’est fait\u00a0: ce compte est rouvert.", solde: "C’est fait\u00a0: son argent fictif a changé.",
    zero: "C’est fait\u00a0: son argent fictif est revenu à 10\u00a0000\u00a0€.", equipe: u.is_admin ? "C’est fait\u00a0: plus d’accès à cet espace." : "C’est fait\u00a0: ce compte fait partie de l’équipe.",
    supprimer: "",
  };
  const VALIDER: Record<Geste, string> = {
    suspendre: "Suspendre ce compte", rouvrir: "Rouvrir ce compte", solde: "Changer le montant", zero: "Remettre à 10\u00a0000\u00a0€",
    equipe: u.is_admin ? "Retirer de l’équipe" : "Ajouter à l’équipe", supprimer: "Supprimer définitivement",
  };
  const marches = d.profil.marches.map((m) => MARKETS.find((x) => x.value === m)?.label).filter(Boolean).join(", ");
  const faits = (a?.usages ?? []).filter((x) => x.fois > 0);

  return (
    <div ref={fiche} tabIndex={-1} className="!outline-none">
      <div className="pr-12">
        <Heading level={3} as="h2" className="break-words">{qui}</Heading>
        <Text size="small" className="mt-1 break-words">{u.email}</Text>
      </div>

      {geste && (
        <form className="mt-5 rounded-[18px] p-4" style={{ backgroundColor: "var(--cap-surface-2)" }}
          onSubmit={(e) => { e.preventDefault(); if (pret && !occupe) agir(); }} noValidate>
          <h3 ref={question} tabIndex={-1} className="break-words text-[1.3125rem]" style={{ color: "var(--cap-ink)" }}>{QUESTION[geste]}</h3>
          <Text size="small" tone="ink" className="mt-2">{EXPLICATION[geste]}</Text>
          {geste === "suspendre" && (
            <>
              <Field label={`Motif, que ${qui} lira`} htmlFor="f-motif" className="mt-4">
                <textarea id="f-motif" rows={3} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)}
                  className="cap-champ" style={{ backgroundColor: "var(--craie)" }} placeholder="Des insultes dans la communauté" />
              </Field>
              <fieldset className="mt-4">
                <legend className="text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>Pendant combien de temps</legend>
                {DUREES.map(([v, t]) => (
                  <label key={v} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[1rem]" style={{ color: "var(--cap-ink)" }}>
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
              <TextInput id="f-solde" value={saisie} onChange={setSaisie} placeholder="500 ou -250" className="!bg-[color:var(--craie)]" />
            </Field>
          )}
          {geste === "supprimer" && (
            <Field label={`Pour confirmer, recopiez ${u.email}`} htmlFor="f-supprimer" className="mt-4">
              <TextInput id="f-supprimer" value={saisie} onChange={setSaisie} autoComplete="off" className="!bg-[color:var(--craie)]" />
            </Field>
          )}
          {erreur && <div className="mt-3"><FormError>{erreur}</FormError></div>}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button type="submit" disabled={occupe || !pret}>{occupe ? "Un instant…" : VALIDER[geste]}</Button>
            <Button variant="secondary" onClick={() => { setGeste(null); setErreur(""); }} disabled={occupe}>Annuler</Button>
          </div>
        </form>
      )}

      {/* Le reste de la fiche attend derrière la question. */}
      <div hidden={!!geste}>
      <div role="status">{fait && <Text size="small" tone="ink" className="mt-4 font-semibold">{fait}</Text>}</div>
      {u.suspension && (
        <div className="mt-4 rounded-[18px] p-4 text-[1rem]" style={{ backgroundColor: "var(--cap-surface-2)", color: "var(--cap-ink)" }}>
          <strong style={{ color: "var(--cap-down)" }}>
            {u.suspension.jusqu_au ? `Suspendu jusqu’au ${quand(u.suspension.jusqu_au)}` : "Suspendu, sans date de fin"}
          </strong>
          <p className="mt-1 break-words">Motif montré&nbsp;: {u.suspension.motif}</p>
        </div>
      )}

      <div className="mt-4">
        <Lignes lignes={[
          ["Dernière venue", <>{depuis(u.vu_le)}{u.vu_le && <span className="block text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{quand(u.vu_le)}</span>}</>],
          ["Inscription", leJour(u.created_at)],
          ...(u.abonne ? [["Abonnement", "Premium, en cours"]] as [string, string][] : []),
          ...(a ? [["Venues", enTout(a.jours_venus, a.jours_venus_30j, "jour", " depuis son inscription")] as [string, string]] : []),
        ]} />
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        <Button onClick={() => onEcrire(id)}>Écrire un message</Button>
        {u.suspendu ? <Button variant="secondary" onClick={() => choisir("rouvrir")}>Rouvrir le compte</Button>
          : !u.is_admin && <Button variant="secondary" onClick={() => choisir("suspendre")}>Suspendre</Button>}
      </div>

      <Bloc titre="À quoi lui sert le site">
        {!a ? <Text size="small">Indisponible pour le moment.</Text>
          : faits.length ? <Lignes lignes={faits.map((x) => [x.libelle, enTout(x.fois, x.fois_30j, "fois")])} />
          : <Text size="small">Rien de compté pour l’instant.</Text>}
      </Bloc>

      <Bloc titre="Le profil choisi">
        <Lignes lignes={[
          ["Niveau", NIVEAUX[d.profil.niveau ?? ""] ?? "Pas de réponse"],
          ["Rythme", RYTHMES[d.profil.rythme ?? ""] ?? "Pas de réponse"],
          ["Envie", GOALS.find((g) => g.value === d.profil.but)?.label ?? "Pas de réponse"],
          ["Marchés suivis", marches || "Pas de réponse"],
        ]} />
      </Bloc>

      <Bloc titre="L’argent fictif">
        <Lignes lignes={[
          ["Disponible", d.wallet ? money(d.wallet.balance) : "Pas encore ouvert"],
          ["Achats en cours", String(d.totaux.positions_ouvertes)],
          ["Achats terminés", d.totaux.positions_fermees ? `${d.totaux.positions_fermees}, dont ${d.totaux.gagnantes} en gain` : "0"],
        ]} />
      </Bloc>

      <Repli titre="Autres gestes" className="mt-7">
        <div className="mt-2 flex flex-col items-start gap-2.5">
          {d.wallet && <Button variant="secondary" onClick={() => choisir("solde")}>Changer son argent fictif</Button>}
          {d.wallet && <Button variant="secondary" onClick={() => choisir("zero")}>Remettre à 10&nbsp;000&nbsp;€</Button>}
          {!u.suspendu && <Button variant="secondary" onClick={() => choisir("equipe")}>{u.is_admin ? "Retirer de l’équipe" : "Ajouter à l’équipe"}</Button>}
          {!u.is_admin && (
            <button type="button" onClick={() => choisir("supprimer")} className="min-h-[44px] px-1 font-bold underline underline-offset-[6px]" style={{ color: "var(--cap-down)" }}>
              Supprimer le compte
            </button>
          )}
        </div>
      </Repli>

      <Button variant="secondary" className="mt-7 w-full" onClick={onFermer}>Fermer la fiche</Button>
      </div>
    </div>
  );
}
