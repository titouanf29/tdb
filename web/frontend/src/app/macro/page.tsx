"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { soigner } from "@/lib/cours/liens";
import { useTeinte } from "@/lib/teinte";
import { heureFr } from "@/lib/quand";
import { chiffresDe, unParNom } from "@/lib/macro";
import { ArrowUpRight, ExternalLink } from "lucide-react";
import {
  macroAPI,
  type AnnonceMacro, type FicheMacro, type ImpactMacro,
} from "@/lib/api";
import { fr } from "@/lib/SettingsContext";
import { Attente, Bande, Lien, Checkbox, Panel, SegmentedControl, Num, Text } from "@/components/design-system";

/**
 * L'agenda macro.
 *
 * Deux questions, deux vues. L'agenda répond à « qu'est-ce qui arrive, et
 * est-ce que ça me concerne ? » ; la fiche d'une annonce à « qu'est-ce qui a
 * été décidé, comment le marché l'a lu, et qu'est-ce que ça change pour
 * chacun de mes actifs ? ». La fiche s'ouvre aussi depuis une notification
 * (/macro?e=46).
 */

export default function MacroPage() {
  return (
    <Suspense fallback={null}>
      <Macro />
    </Suspense>
  );
}

function Macro() {
  const params = useSearchParams();
  const e = Number(params.get("e")) || null;
  return (
    e ? <Fiche id={e} /> : <Agenda />
  );
}

/* ── Petits éléments partagés ──────────────────────────────────────────── */

const PAYS_DRAPEAU: Record<string, string> = { USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz", CNY: "cn" };

/** Un drapeau en SVG (flag-icons), jamais en emoji : rendu identique partout. */
function Drapeau({ pays, nom }: { pays: string; nom?: string }) {
  const code = PAYS_DRAPEAU[pays];
  if (!code) return null;
  return <span className={`fi fi-${code} mr-2 rounded-[3px] align-[-1px]`} role="img" aria-label={nom ?? pays} />;
}


/** Le vert et le rouge disent un sens de prix, et rien d'autre ; l'importance a son fond à elle. */
function Pastille({ children, ton = "neutre" }: { children: React.ReactNode; ton?: "neutre" | "haut" | "bas" | "fort" | "info" }) {
  return (
    <span className="cap-puce" data-sens={ton === "haut" || ton === "bas" ? ton : undefined} data-fort={ton === "fort" || ton === "info" ? "" : undefined}>
      {children}
    </span>
  );
}


function dans(quand: string): string {
  const ms = new Date(quand).getTime() - Date.now();
  if (ms <= 0) return "";
  const h = ms / 3_600_000;
  if (h < 1) return `dans ${Math.max(1, Math.round(ms / 60_000))} min`;
  if (h < 24) return `dans ${Math.round(h)} h`;
  const j = Math.round(h / 24);
  return `dans ${j} jour${j > 1 ? "s" : ""}`;
}

/** Passée, et sans lecture : « si c'est plus ferme que prévu » n'a plus de sens, et l'on dit que le résultat manque. */
const sansResultat = (a: AnnonceMacro) => !dans(a.quand) && a.lecture == null && a.statut !== "publie" && a.statut !== "en_cours";

/** Ce que la fiche dit d'une annonce sans lecture : elle vient, elle sort à l'instant, ou il n'y en aura pas. */
function resultatAttendu(f: FicheMacro): string {
  const avenir = dans(f.quand), affichera = `${f.officiel ? "la décision lue dans le communiqué officiel, " : ""}la réaction des marchés, et l’effet sur chacun des actifs ci-dessous`;
  if (avenir) return `L’annonce est ${avenir}. ${f.suivie ? `Quelques minutes après sa publication, cette page affichera ${affichera}.` : "C’est une annonce secondaire\u00a0: nous n’en suivons pas le résultat."}`;
  const recente = Date.now() - new Date(f.quand).getTime() < 12 * 3_600_000;
  return f.suivie && recente ? `L’annonce vient de sortir. Dans quelques minutes, cette page affichera ${affichera}.` : "L’annonce est passée. Nous n’avons pas son résultat.";
}

function Statut({ a }: { a: AnnonceMacro }) {
  if (a.statut === "publie") return <Pastille ton="info">Publié</Pastille>;
  if (a.statut === "en_cours") return <Pastille ton="fort">En cours de lecture</Pastille>;
  const d = dans(a.quand);
  if (d) return <Pastille>{d}</Pastille>;
  // Un discours, une annonce secondaire, ou douze heures sans lecture : « en attente » serait faux.
  return a.suivie && Date.now() - new Date(a.quand).getTime() < 12 * 3_600_000 ? <Pastille>En attente du résultat</Pastille> : null;
}

/** « mercredi 28 octobre » → « Mercredi 28 octobre » : la majuscule au seul premier mot. */
const phrase = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Les seuls actifs que l'annonce touche. */
const touches = (l: ImpactMacro[]) => l.filter((x) => x.sens_si_restrictive !== 0);

const fleche = (s: number) => (s > 0 ? "↑" : s < 0 ? "↓" : "→");

/* ── L'agenda ──────────────────────────────────────────────────────────── */

function Agenda() {
  const niveau = useTeinte()?.niveau ?? 1, debute = niveau === 0;
  const [importance, setImportance] = useState<"High" | "Medium">("High");
  const [toutes, setToutes] = useState(false);
  const [data, setData] = useState<{ evenements: AnnonceMacro[]; devises: string[] | null; statistiques_jusqu_au: string | null } | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let vivant = true;
    setData(null);
    macroAPI.agenda({ jours: 90, passe: 7, importance, toutes })
      .then((d) => { if (vivant) setData(d); })
      .catch((e) => { if (vivant) setErreur(e instanceof Error ? e.message : "Agenda indisponible."); });
    return () => { vivant = false; };
  }, [importance, toutes]);

  // D'abord ce qui arrive ; ce qui est passé suit, le plus récent en tête.
  const [avenir, passees] = useMemo(() => {
    const ranger = (l: AnnonceMacro[]) => {
      const g: { cle: string; items: AnnonceMacro[] }[] = [];
      for (const e of l) {
        const x = g.find((j) => j.cle === e.date_longue);
        if (x) x.items.push(e); else g.push({ cle: e.date_longue, items: [e] });
      }
      return g;
    };
    const tout = data?.evenements ?? [], limite = Date.now() - 3 * 3_600_000;
    return [ranger(tout.filter((e) => new Date(e.quand).getTime() >= limite)), ranger(tout.filter((e) => new Date(e.quand).getTime() < limite)).reverse()];
  }, [data]);

  // Les chiffres (inflation, emploi…) sont publiés le dimanche, pour une semaine : en fin de semaine, la suite manque.
  const reste = data?.statistiques_jusqu_au ? Math.round((Date.parse(data.statistiques_jusqu_au) - Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }))) / 86_400_000) : 9;
  const suite = reste < 0 ? "Les chiffres de la semaine (inflation, emploi…) arrivent dans la journée."
    : reste < 4 ? "Les chiffres de la semaine prochaine (inflation, emploi…) arrivent dimanche." : null;

  return (
    <>
      <Bande
        titre="Agenda des annonces"
        sous={debute
          ? "Certains jours, une annonce fait bouger les prix d’un coup. Voici quand."
          : "Banques centrales et statistiques\u00a0: ce qui arrive, ce qui a été dit, et l’effet sur vos actifs."}
        nord={debute ? "pointe" : undefined}
      />

      <div className="space-y-6">
        {!debute && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <SegmentedControl
              options={[{ value: "High", label: "Les plus importantes" }, { value: "Medium", label: "Toutes" }]}
              value={importance}
              onChange={(v) => setImportance(v as "High" | "Medium")}
              aria-label="Importance"
            />
            <Checkbox checked={toutes} onChange={setToutes}>
              {data?.devises && !toutes ? <>Toutes les devises (ici&nbsp;: {data.devises.join(", ")})</> : "Toutes les devises"}
            </Checkbox>
          </div>
        )}

        {erreur ? (
          <Panel><Text tone="down">{erreur}</Text></Panel>
        ) : !data ? (
          <Attente label="Lecture des calendriers officiels" />
        ) : (
          <>
            <Panel title="À venir">
              {avenir.length ? <Jours jours={avenir} toutes={importance === "Medium"} niveau={niveau} />
                : <Text>Aucune annonce repérée.</Text>}
              {suite && <Text size="small" className="mt-5">{suite}</Text>}
            </Panel>
            {!debute && passees.length > 0 && (
              <Panel title="Ces sept derniers jours" hint={passees.some((j) => j.items.some(sansResultat)) ? "Sans la mention «\u00a0Publié\u00a0», nous n’avons pas le résultat." : undefined}><Jours jours={passees} toutes={importance === "Medium"} niveau={niveau} /></Panel>
            )}
          </>
        )}

        <Text size="caption" tone="faint">
          Sources&nbsp;: calendriers de la Réserve fédérale et de la BCE, et ForexFactory pour les statistiques (publiées
          semaine par semaine). Heures de Paris.
        </Text>
      </div>
    </>
  );
}

/** Le jour à gauche, ses annonces à droite : une liste qui se lit comme un agenda. */
function Jours({ jours, toutes, niveau }: { jours: { cle: string; items: AnnonceMacro[] }[]; toutes: boolean; niveau: number }) {
  // La même banque revient plusieurs fois : son explication ne se lit qu'une fois.
  const premieres = new Map<string, number>();
  for (const j of jours) for (const a of j.items) if (!premieres.has(a.pourquoi)) premieres.set(a.pourquoi, a.id);
  return (
    <div className="cap-lignes -my-3">
      {jours.map((j) => (
        <section key={j.cle} className="grid gap-x-8 py-3 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <h3 className="pt-3 text-[1.1875rem]">{phrase(j.cle)}</h3>
          <ul className="cap-lignes">{(niveau === 0 ? unParNom(j.items) : j.items).map((a) => <LigneAnnonce key={a.id} a={a} toutes={toutes} niveau={niveau} expliquer={premieres.get(a.pourquoi) === a.id} />)}</ul>
        </section>
      ))}
    </div>
  );
}

function LigneAnnonce({ a, toutes, niveau, expliquer }: { a: AnnonceMacro; toutes: boolean; niveau: number; expliquer: boolean }) {
  const sens = (v: NonNullable<AnnonceMacro["vos_actifs"]>[number]) => v.sens_effectif ?? v.sens_si_restrictive;
  const hauts = (a.vos_actifs ?? []).filter((v) => sens(v) > 0), bas = (a.vos_actifs ?? []).filter((v) => sens(v) < 0);
  const noms = (l: typeof hauts) => l.map((v) => v.nom).join(", ");
  return (
    <li>
      <Lien href={`/macro?e=${a.id}`} className="cap-ligne -mx-3 grid grid-cols-[4.2rem_minmax(0,1fr)] gap-x-3 rounded-[18px] px-3 py-3 sm:grid-cols-[4.2rem_minmax(0,1fr)_auto]">
        <Num className="font-bold">{heureFr(a.heure)}</Num>
        <span className="min-w-0">
          <span className="block text-[1.0625rem] font-bold">
            <Drapeau pays={a.pays} nom={a.pays_nom} />{soigner(a.titre)}
            {toutes && a.importance === "forte" && <> <Pastille ton="fort">Importante</Pastille></>}
          </span>
          {a.resume ? <Text as="span" size="small" className="mt-1 block">{soigner(a.resume)}</Text>
            : niveau < 2 && expliquer ? <Text as="span" size="small" className="mt-1 block">{soigner(a.pourquoi)}</Text> : null}
          {niveau > 0 && (a.prevision || a.precedent) && (
            <Text as="span" size="small" className="cap-num mt-1 block">
              {chiffresDe(a, niveau === 2)}
            </Text>
          )}
          {niveau > 0 && !sansResultat(a) && hauts.length + bas.length > 0 && (
            <Text as="span" size="small" className="mt-1 block">
              {a.lecture ? "Vos actifs\u00a0: " : "Si c’est plus ferme que prévu\u00a0: "}
              {hauts.length > 0 && <><b style={{ color: "var(--cap-up)" }}><span aria-hidden>▲</span> plutôt en hausse</b>&nbsp;: {noms(hauts)}{bas.length > 0 && ". "}</>}
              {bas.length > 0 && <><b style={{ color: "var(--cap-down)" }}><span aria-hidden>▼</span> plutôt en baisse</b>&nbsp;: {noms(bas)}</>}
            </Text>
          )}
        </span>
        <span className="col-start-2 mt-1.5 sm:col-start-3 sm:mt-0"><Statut a={a} /></span>
      </Lien>
    </li>
  );
}

/* ── La fiche d'une annonce ────────────────────────────────────────────── */

function Fiche({ id }: { id: number }) {
  const niveau = useTeinte()?.niveau ?? 1;
  const [f, setF] = useState<FicheMacro | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let vivant = true;
    macroAPI.evenement(id)
      .then((d) => { if (vivant) setF(d); })
      .catch((e) => { if (vivant) setErreur(e instanceof Error ? e.message : "Annonce introuvable."); });
    return () => { vivant = false; };
  }, [id]);

  const retour = <Lien href="/macro">Agenda des annonces</Lien>;

  if (erreur) return <><Bande fil={retour} titre="Annonce introuvable" /><Panel><Text tone="down">{erreur}</Text></Panel></>;
  if (!f) return <Attente label="Calcul de l’effet sur chaque actif" />;

  const r = f.resultat;
  const dec = r?.officiel?.decision;

  return (
    <>
      <Bande fil={retour} titre={<><Drapeau pays={f.pays} nom={f.pays_nom} />{soigner(f.titre)}</>}>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[1.0625rem]" data-clair>
          <span className="font-semibold">{phrase(f.date_longue)}, {heureFr(f.heure)} à Paris</span>
          {f.importance === "forte" && <Pastille ton="fort">Importante</Pastille>}
          {f.officiel && <Pastille>Date officielle, {f.source}</Pastille>}
          <Statut a={f} />
        </div>
      </Bande>
      <div className="space-y-6">

      <Panel title="Ce que c’est">
        {f.explication && <Text tone="ink">{f.explication}</Text>}
        {f.pourquoi && f.pourquoi !== f.explication && <Text size="small" className="mt-2">{f.pourquoi}</Text>}
        {f.note && <Text size="small" className="mt-2">{f.note}</Text>}
        {f.restrictive && (
          <Text size="small" className="mt-2">
            Surprise <b>ferme</b>&nbsp;: {soigner(f.restrictive)}. L’inverse est une surprise <b>souple</b>.
          </Text>
        )}
        {(f.prevision || f.precedent) && (
          <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
            {f.periode && <Text as="span" className="w-full">{f.periode.replace(/^./, (l) => l.toUpperCase())}&nbsp;:</Text>}
            {f.prevision && <div><Text size="caption" as="span" className="block">Attendu (consensus)</Text><Num className="text-[1.25rem] font-bold">{f.prevision}</Num></div>}
            {f.precedent && <div><Text size="caption" as="span" className="block">Précédent</Text><Num className="text-[1.25rem] font-bold">{f.precedent}</Num></div>}
          </div>
        )}
      </Panel>

      {r ? (
        <Panel
          title={r.definitif ? "Ce qui a été annoncé" : "Ce qui a été annoncé, lecture provisoire"}
          hint={r.definitif ? undefined : "La première heure après l’annonce\u00a0: la lecture se précise toutes les cinq minutes."}
        >
          <Text tone="ink">{r.resume}</Text>

          {dec && (
            <div className="mt-4 flex flex-wrap gap-5">
              <div>
                <Text size="caption" as="span" className="block">Décision</Text>
                <Num className="text-[1.25rem] font-bold">
                  {dec.action === "hausse" ? "Hausse" : dec.action === "baisse" ? "Baisse" : "Maintien"}
                  {dec.ampleur_pb ? ` de ${dec.ampleur_pb} pb` : ""}
                </Num>
              </div>
              {dec.niveau && <div><Text size="caption" as="span" className="block">Nouveau niveau</Text><Num className="text-[1.25rem] font-bold">{dec.niveau}</Num></div>}
              {dec.vote && <div><Text size="caption" as="span" className="block">Vote</Text><Num className="text-[1.25rem] font-bold">{dec.vote}</Num></div>}
            </div>
          )}

          {r.resume_communique && (
            <div className="mt-4 rounded-[18px] p-4" style={{ backgroundColor: "var(--cap-surface-2)" }}>
              <Text size="caption" tone="faint">Le communiqué, résumé en français par l’IA à partir de son seul texte</Text>
              <Text size="small" className="mt-1.5">{r.resume_communique}</Text>
            </div>
          )}
          {r.officiel?.url && (
            <a href={r.officiel.url} target="_blank" rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 cap-lien min-h-[44px]">
              Lire le communiqué officiel <ExternalLink size={18} aria-hidden />
            </a>
          )}

          {r.reaction.length > 0 && (
            <div className="mt-5">
              <Text size="caption" tone="faint" className="mb-2">La réaction des marchés dans l’heure qui a suivi</Text>
              <ul className="cap-lignes">
                {r.reaction.map((x) => (
                  <li key={x.symbole} className="flex items-baseline justify-between gap-3 py-2">
                    <Text size="small" tone="ink" as="span">{x.nom}</Text>
                    <Num tone={x.variation > 0 ? "up" : x.variation < 0 ? "down" : "muted"} className="shrink-0 text-[0.9375rem]">
                      {x.variation > 0 ? "+" : x.variation < 0 ? "−" : ""}{fr(Math.abs(x.variation), x.unite === "pb" ? 0 : 2)} {x.unite === "pb" ? "pb" : "%"}
                    </Num>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {r.presse.length > 0 && (
            <div className="mt-5">
              <Text size="caption" tone="faint" className="mb-2">Dans la presse</Text>
              <ul className="space-y-1.5">
                {r.presse.map((p, i) => (
                  <li key={i}>
                    <a href={p.lien} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
                      {p.titre}
                    </a>
                    <Text size="caption" as="span">, {p.source}</Text>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      ) : (
        <Panel title="Le résultat">
          <Text size="small">{resultatAttendu(f)}</Text>
        </Panel>
      )}

      {f.banque && (
        <>
          {/* Un actif sans effet attendu n'a rien à faire ici : une ligne
              « pas d'effet net » sous un titre « plus ferme qu'attendu » laisse
              croire qu'il se passe quelque chose. On ne montre que ce que
              l'annonce touche. */}
          {f.impacts_vous.length === 0 ? (
            <Panel title="Ce que ça change pour vos actifs">
              <Text size="small">
                Vous n’avez ni position ouverte ni favori. Ajoutez des actifs en favori pour voir ici ce que
                chaque annonce leur fait.
              </Text>
            </Panel>
          ) : touches(f.impacts_vous).length > 0 && (
            <Panel
              title={sansResultat(f) ? "Ce que ce genre d’annonce change" : "Ce que ça change pour vos actifs"}
              hint={f.lecture != null
                ? "Selon la lecture du marché, et ce que l’historique dit de chaque actif."
                : "Le sens dépend de la surprise\u00a0: plus ferme ou plus souple qu’attendu."}
            >
              <ListeImpacts impacts={touches(f.impacts_vous)} lecture={f.lecture} />
            </Panel>
          )}

          {touches(f.impacts_reference).length > 0 && (
            <Panel title="Et pour le reste du marché" hint="Tous les actifs ne réagissent pas dans le même sens.">
              <ListeImpacts impacts={touches(f.impacts_reference)} lecture={f.lecture} />
            </Panel>
          )}

          {niveau > 0 && <Methode thermometre={f.thermometre} />}
        </>
      )}
      </div>
    </>
  );
}

function ListeImpacts({ impacts, lecture }: { impacts: ImpactMacro[]; lecture: number | null }) {
  return (
    <ul className="cap-lignes">
      {impacts.map((x) => <LigneImpact key={x.symbole} x={x} lecture={lecture} />)}
    </ul>
  );
}

function LigneImpact({ x, lecture }: { x: ImpactMacro; lecture: number | null }) {
  const [ouvert, setOuvert] = useState(false);
  const s = x.sens_si_restrictive;
  const m = x.mesure;
  const fiab =
    x.source === "mesure" ? { mot: "Mesuré, fiable", ton: "info" as const }
      : x.conforte ? { mot: "Conforté par l’historique", ton: "neutre" as const }
          : x.source === "mecanisme" ? { mot: "Mécanisme, non vérifié", ton: "neutre" as const }
            : { mot: "Pas d’effet net", ton: "neutre" as const };

  let badge: React.ReactNode;
  if (!s) badge = <Pastille>Pas d’effet net</Pastille>;
  else if (lecture) {
    const e = s * lecture;
    badge = <Pastille ton={e > 0 ? "haut" : "bas"}>{e > 0 ? "Plutôt favorable" : "Plutôt défavorable"} {fleche(e)}</Pastille>;
  } else {
    badge = (
      <span className="flex flex-wrap gap-1">
        <Pastille ton={s > 0 ? "haut" : "bas"}>si ferme {fleche(s)}</Pastille>
        <Pastille ton={s > 0 ? "bas" : "haut"}>si souple {fleche(-s)}</Pastille>
      </span>
    );
  }

  const aDetail = m && (m.fiabilite === "fiable" || m.fiabilite === "indicatif" || m.fiabilite === "non_mesurable") && m.n;

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0">
          <Lien href={`/analysis?symbol=${encodeURIComponent(x.symbole)}`} className="text-[1.0625rem] font-bold hover:underline">
            {x.nom}
          </Lien>
          {x.position && <Text size="caption" as="span">, position {x.position === "LONG" ? "à l’achat" : "à la vente"}</Text>}
        </div>
        {badge}
      </div>
      <Text size="small" className="mt-1">{x.phrase}</Text>
      {s !== 0 && x.pourquoi && x.source !== "mesure" && <Text size="caption" className="mt-1">Pourquoi&nbsp;: {x.pourquoi}</Text>}
      {s !== 0 && x.pourquoi && x.source === "mesure" && x.contredit_mecanisme && <Text size="caption" className="mt-1">Ce que prévoyait le raisonnement&nbsp;: {x.pourquoi}</Text>}
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <Pastille ton={fiab.ton}>{fiab.mot}</Pastille>
        {x.mesure_par_procuration && <Text size="caption" as="span">sensibilité mesurée les jours de décision de la banque centrale</Text>}
        {aDetail && (
          <button onClick={() => setOuvert(!ouvert)} className="cap-lien min-h-[44px]">
            {ouvert ? "Masquer la mesure" : "Voir la mesure"}
          </button>
        )}
      </div>
      {ouvert && m && m.n ? (
        <div className="mt-2 grid grid-cols-2 gap-3 rounded-[18px] p-3 sm:grid-cols-4" style={{ backgroundColor: "var(--cap-surface-2)" }}>
          <Chiffre label="Décisions étudiées" valeur={String(m.n)} />
          {m.moyenne_durs != null && <Chiffre label={`Jours fermes (${m.n_durs})`} valeur={`${m.moyenne_durs > 0 ? "+" : ""}${fr(m.moyenne_durs, 2)}\u00a0%`} ton={m.moyenne_durs} />}
          {m.moyenne_doux != null && <Chiffre label={`Jours souples (${m.n_doux})`} valeur={`${m.moyenne_doux > 0 ? "+" : ""}${fr(m.moyenne_doux, 2)}\u00a0%`} ton={m.moyenne_doux} />}
          {m.amplification != null && <Chiffre label="Mouvement, face à un jour normal" valeur={`×${fr(m.amplification, 2)}`} />}
          {m.t != null && <Chiffre label="Solidité (t)" valeur={fr(m.t, 1)} />}
          {m.regularite != null && <Chiffre label="Régularité" valeur={`${m.regularite}\u00a0%`} />}
          {m.decalage_jours ? <Text size="caption" className="col-span-2 sm:col-span-4">Réagit le jour de Bourse suivant&nbsp;: son marché est fermé au moment de l’annonce.</Text> : null}
        </div>
      ) : null}
    </li>
  );
}

function Chiffre({ label, valeur, ton }: { label: string; valeur: string; ton?: number }) {
  return (
    <div>
      <Text size="caption" as="span" className="block">{label}</Text>
      <Num tone={ton == null ? "ink" : ton > 0 ? "up" : ton < 0 ? "down" : "ink"} className="text-[1rem]">{valeur}</Num>
    </div>
  );
}

function Methode({ thermometre }: { thermometre: string | null }) {
  return (
    <Panel title="Comment c’est calculé">
      <Text size="small">
        Deux couches. Le <b>mécanisme</b> dit comment une surprise se transmet à chaque famille d’actifs
        (taux, devise, secteur). La <b>mesure</b> vérifie, actif par actif, ce qui s’est réellement passé
        lors de chaque décision depuis 2021 pour la Fed et 2022 pour la BCE. Le marché y dit lui-même si une
        décision a surpris&nbsp;: on suit {thermometre ?? "un thermomètre de marché"} le jour de l’annonce,
        s’il monte, la décision a été lue comme plus ferme qu’attendu.
      </Text>
      <Text size="small" className="mt-2">
        Une mesure n’est dite <b>fiable</b> que si elle est statistiquement solide (t ≥ 2 sur au moins vingt
        décisions). Quand elle contredit le mécanisme, c’est elle qui l’emporte, et c’est dit.
        Ce sont des tendances passées, pas une promesse&nbsp;: une décision peut surprendre autrement.
      </Text>
      <Lien href="/analysis" className="mt-3 inline-flex items-center gap-1.5 cap-lien min-h-[44px]">
        Analyser un actif <ArrowUpRight size={18} aria-hidden />
      </Lien>
    </Panel>
  );
}
