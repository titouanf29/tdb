"use client";

import { sommeSignee, typo } from "@/lib/typo";
import { heureFr, lHeure, premier, quandVu } from "@/lib/quand";
import { useTeinte } from "@/lib/teinte";
import { chiffresDe, unParNom } from "@/lib/macro";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LienArticle, quiLeDit } from "@/components/analysis/LienArticle";
import { ArrowUpRight, Loader2 } from "lucide-react";
import {
  semaineAPI, APIError,
  type ActifSemaine, type EvenementMacro, type PreparationSemaine,
} from "@/lib/api";
import { frSigned, tonSigne, useSettings, convertCurrency, useFormatAssetPrice } from "@/lib/SettingsContext";
import { Bande, Metric, Panel, Num, Tableau, Text } from "@/components/design-system";

/**
 * La préparation de la semaine.
 *
 * Ouverte du vendredi soir au lundi 9 h, et seulement depuis l'accueil : ce
 * n'est pas une rubrique de plus dans le menu, c'est ce que l'accueil propose
 * quand il n'y a plus de séance à commenter.
 *
 * L'ordre suit la question qu'on se pose le dimanche : qu'est-ce que je dois
 * faire avant lundi (en premier, parce que c'est ce qui peut coûter), comment
 * s'est passée ma semaine, où en sont mes actifs, ce qui arrive, ce qui se dit.
 *
 * Trois versions. Qui débute lit son bilan et ce à quoi penser ; l'agenda et la
 * presse attendent, repliés. Qui trade déjà a deux tableaux et ses chiffres.
 */

const signe = (v: number, d = 2) => `${frSigned(v, d)}\u00a0%`;

function dateLongue(iso: string) {
  const jour = premier(new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }));
  return `${jour} à ${lHeure(iso, "Europe/Paris")}`;
}

/** Le même mot que sur la page d'analyse, pour le même événement. */
function sensDit({ sens, conteste }: { sens: number; conteste: boolean }): string {
  if (conteste) return "effet contesté";
  if (sens === 0) return "ne penche d’aucun côté";
  return sens > 0 ? "plutôt favorable" : "plutôt défavorable";
}

export default function SemainePage() {
  const [data, setData] = useState<PreparationSemaine | null>(null);
  const [ferme, setFerme] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");
  const [synthese, setSynthese] = useState<string | null>(null);
  const [syntheseEnCours, setSyntheseEnCours] = useState(true);

  useEffect(() => {
    let vivant = true;
    // La fenêtre d'abord : en semaine la page est fermée, inutile de faire refuser une demande.
    semaineAPI.fenetre().catch(() => null)
      .then((f) => {
        if (f && !f.ouvert) throw new APIError("fermé", 403);
        return semaineAPI.get();
      })
      .then((d) => {
        if (!vivant) return;
        setData(d);
        semaineAPI.synthese()
          .then((s) => { if (vivant) setSynthese(s.texte); })
          .catch(() => {})
          .finally(() => { if (vivant) setSyntheseEnCours(false); });
      })
      .catch(async (e) => {
        if (!vivant) return;
        if (e instanceof APIError && e.status === 403) {
          const f = await semaineAPI.fenetre().catch(() => null);
          setFerme(f?.prochaine_ouverture ?? "");
        } else {
          setErreur(e instanceof Error ? e.message : "La préparation n’a pas pu être chargée.");
        }
      });
    return () => { vivant = false; };
  }, []);

  return (
    <>
      <div className="relative space-y-6">
        {ferme !== null ? (
          <Ferme prochaine={ferme} />
        ) : erreur ? (
          <Panel><Text tone="down">{erreur}</Text></Panel>
        ) : !data ? (
          <Chargement />
        ) : (
          <Contenu d={data} synthese={synthese} syntheseEnCours={syntheseEnCours} />
        )}
      </div>
    </>
  );
}

function Chargement() {
  return (
    <div className="flex items-center gap-3 py-16">
      <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--cap-ink-3)" }} />
      <Text>On rassemble votre semaine, vos actifs, l’agenda et l’actualité…</Text>
    </div>
  );
}

function Ferme({ prochaine }: { prochaine: string }) {
  return (
    <header>
      <Bande titre="Préparer la semaine" sous="Cet espace ouvre le week-end." nord="dort" />
      <Text className="max-w-[36rem]" tone="ink">
        Il est là quand les Bourses sont fermées, du vendredi soir après la clôture de Wall Street
        jusqu’au lundi 9 h.
      </Text>
      {prochaine && (
        <Text size="small" className="mt-3">Prochaine ouverture&nbsp;: {dateLongue(prochaine)}.</Text>
      )}
    </header>
  );
}

function Contenu({ d, synthese, syntheseEnCours }: {
  d: PreparationSemaine; synthese: string | null; syntheseEnCours: boolean;
}) {
  const { settings, eurUsd } = useSettings();
  const money = (v: number) =>
    convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
      style: "currency", currency: settings.currency, maximumFractionDigits: 2,
    });
  const s = d.semaine;
  const niveau = useTeinte()?.niveau ?? 1, debute = niveau === 0, brut = niveau === 2;
  const libelle = d.fenetre.libelle.replace(/^./, (l) => l.toUpperCase());

  const bilan = (
    <>
      {/* ── Le bilan de la semaine ───────────────────────────────────────
          Ce que la notification du vendredi soir annonce : la phrase qui
          résume, les constats, et un seul conseil pour la semaine suivante. */}
      {d.bilan && (
        <section aria-labelledby="bilan-titre" className="relative z-10 rounded-[26px] bg-[color:var(--cap-surface)] p-5 sm:p-7">
          <p className="font-semibold">Le bilan de la semaine</p>
          <h2 id="bilan-titre" className="mt-2 max-w-[44rem] text-[clamp(1.5rem,2.4vw,1.875rem)]">
            {typo(d.bilan.titre)}
          </h2>
          <ul className="mt-4 max-w-[46rem]">
            {d.bilan.constats.map((c, i) => (
              <li key={i} className="flex gap-3 border-t py-2.5 text-[1rem]" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-2)" }}>
                <span aria-hidden className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: c.ton === "bon" ? "var(--cap-up)" : c.ton === "attention" ? "var(--cap-down)" : "var(--cap-ink-4)" }} />
                <span><span className="sr-only">{c.ton === "bon" ? "Bien\u00a0: " : c.ton === "attention" ? "À surveiller\u00a0: " : ""}</span>{typo(c.texte)}</span>
              </li>
            ))}
          </ul>
          <p className="cap-encart mt-4 max-w-[46rem]">
            <span className="font-semibold">Pour la semaine prochaine&nbsp;: </span>
            {typo(d.bilan.conseil)}
          </p>
        </section>
      )}
    </>
  );

  const mot = (
    <>
      {(synthese || syntheseEnCours) && (
        <Panel title="Le mot du week-end">
          {synthese ? (
            <>
              <p className="max-w-[46rem] text-[1.0625rem] leading-[1.6]">{typo(synthese)}</p>
              <p className="mt-3 text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
                Rédigé par l’IA à partir des seuls éléments de cette page, aucun chiffre ajouté.
              </p>
            </>
          ) : (
            <p className="flex items-center gap-2" style={{ color: "var(--cap-ink-3)" }}>
              <Loader2 className="h-5 w-5 animate-spin" /> Rédaction en cours…
            </p>
          )}
        </Panel>
      )}

    </>
  );

  const points = brut ? d.a_penser.filter((p) => p.niveau === "important") : d.a_penser;
  const penser = (
    <>
      {/* ── Ce qu'il faut penser ─────────────────────────────────────────── */}
      {points.length > 0 && (
        <Panel title="À penser avant lundi" hint={debute || brut ? undefined : "Tiré de vos positions, de votre semaine et de votre profil."}>
          <ul className="cap-lignes">
            {points.map((p, i) => (
              <li
                key={i}
                className="py-4 first:pt-0 last:pb-0"
              >
                <h3 className="text-[1.125rem]">{typo(p.titre)}</h3>
                <Text className="mt-1 max-w-[46rem]">{typo(p.texte)}</Text>
                {p.lien && (
                  <Link href={p.lien} className="cap-lien mt-1 inline-flex min-h-[44px] items-center gap-1">
                    {p.lien === "/wallet" ? "Ouvrir mon compte" : p.lien === "/journal" ? "Ouvrir le journal"
                      : p.lien === "/espace/apprendre" ? "Ouvrir le parcours" : "Préparer une analyse"}
                    <ArrowUpRight size={18} aria-hidden />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );

  const chiffres = (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── Votre semaine ──────────────────────────────────────────────── */}
        {!(debute && d.positions.length === 0) && <Panel title={debute ? "Gardé pendant le week-end" : "Votre semaine"} hint={debute || brut ? undefined : "Les trades clôturés depuis lundi dernier, dans le simulateur."}>
          {debute ? null : s.trades === 0 ? (
            <Text size="small">Aucun trade clôturé cette semaine.</Text>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Metric size="sm" label="Trades clôturés" value={s.trades} />
                <Metric size="sm" label="Résultat net" value={`${sommeSignee(s.resultat, money)}`}
                  tone={s.resultat > 0 ? "up" : s.resultat < 0 ? "down" : "ink"} />
                <Metric size="sm" label="Gagnants" value={s.taux_reussite != null ? `${s.gagnants} (${s.taux_reussite} %)` : s.gagnants} />
              </div>
              <div className="mt-4 space-y-1.5">
                {s.meilleur && <Text size="small">Meilleur trade&nbsp;: {s.meilleur.nom}, <Num tone="up">+{money(s.meilleur.resultat)}</Num></Text>}
                {s.pire && <Text size="small">Pire trade&nbsp;: {s.pire.nom}, <Num tone="down">{money(s.pire.resultat)}</Num></Text>}
                {s.frais > 0 && <Text size="small">Frais payés&nbsp;: {money(s.frais)}</Text>}
                <Text size="small">Notes au journal cette semaine&nbsp;: {s.journal}</Text>
              </div>
            </>
          )}

          {d.positions.length > 0 && (
            <div className={debute ? "" : "mt-5"}>
              {!debute && <h3 className="mb-2 text-[1.0625rem]">Gardées pendant le week-end</h3>}
              <ul className="space-y-2">
                {d.positions.map((p, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3">
                    <Text size="small" tone="ink" as="span">
                      {p.nom}
                      <span style={{ color: "var(--cap-ink-3)" }}>{debute && p.sens === "LONG" && p.instrument !== "turbo" ? "" : <>, {p.instrument === "turbo" ? "turbo " : ""}{p.sens === "LONG" ? "achat" : "vente"}</>}
                        {p.stop == null && p.instrument !== "turbo" ? ", sans stop" : ""}
                        {p.crypto ? ", cote ce week-end" : ""}
                      </span>
                    </Text>
                    {/* « −8,80 % » posé nu sur la ligne d'une position à zéro se
                        lisait comme son résultat. C'est l'actif, sur la semaine. */}
                    {p.semaine_pct != null && (
                      <Text size="caption" as="span" className="shrink-0 text-right">
                        l’actif <Num tone={tonSigne(p.semaine_pct)} className="text-[0.9375rem]">{signe(p.semaine_pct)}</Num> sur la semaine
                      </Text>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.solde != null && !debute && (
            <Text size="caption" className="mt-4">Solde disponible&nbsp;: {money(s.solde)}</Text>
          )}
        </Panel>}

        {/* ── Les actifs ─────────────────────────────────────────────────── */}
        <Panel title="Vos actifs sur la semaine" hint={debute || brut ? undefined : "Clôture de vendredi comparée à celle d’avant lundi."}>
          {d.actifs.suivis.length === 0 ? (
            <Text size="small">
              Vous ne suivez encore aucun actif. Touchez l’étoile d’un actif&nbsp;: il apparaîtra ici chaque week-end.
            </Text>
          ) : (
            <TableActifs actifs={debute ? d.actifs.suivis.slice(0, 5) : d.actifs.suivis} compact={debute} />
          )}
          {d.actifs.reperes.length > 0 && !debute && (
            <div className="mt-5">
              <h3 className="mb-2 text-[1.0625rem]">Les repères de vos marchés</h3>
              <TableActifs actifs={d.actifs.reperes} compact />
            </div>
          )}
        </Panel>
      </div>
  );

  const agenda = (
      <Panel
        title={debute ? "Les annonces de la semaine" : "L’agenda macro de la semaine"}
        repliable={debute ? "semaine-agenda" : undefined}
        hint={debute ? "Ce qui peut faire bouger les prix, jour par jour." : brut ? undefined : `Les annonces économiques qui concernent vos marchés (${d.agenda.devises.join(", ")}). Heures de Paris.`}
      >
        {d.agenda.a_venir.length > 0 ? (
          <Agenda evenements={d.agenda.a_venir} niveau={niveau} />
        ) : (
          <>
            {d.agenda.note && <Text>{typo(d.agenda.note)}</Text>}
            {d.agenda.semaine_ecoulee.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 text-[1.0625rem]">Ce qui a été publié cette semaine</h3>
                <Agenda evenements={d.agenda.semaine_ecoulee} niveau={niveau} />
              </div>
            )}
          </>
        )}
        <Text size="caption" tone="faint" className="mt-4">
          Sources&nbsp;: {typo(d.agenda.source)}.{" "}
          <Link href="/macro" className="cap-lien">
            {debute ? "Toutes les annonces" : "Tout l’agenda macro, et ce que chaque annonce change pour vos actifs"}
          </Link>
        </Text>
      </Panel>
  );

  const actualite = (
      <Panel
        title="L’actualité de la semaine"
        repliable={debute ? "semaine-presse" : undefined}
        hint={debute || brut ? undefined : "Les sujets suivis par le moteur de presse, en commençant par ceux qui touchent vos actifs."}
      >
        {d.actualite.vos_actifs.length > 0 && (
          <ul className="mb-5 space-y-3">
            {d.actualite.vos_actifs.map((a) => (
              <li key={a.symbole} className="rounded-[18px] p-4" style={{ backgroundColor: "var(--cap-surface-2)" }}>
                <div className="flex items-baseline justify-between gap-3">
                  <Text size="small" tone="ink" className="font-medium">{a.nom}</Text>
                  <Text size="caption" as="span" tone={a.sens > 0 ? "up" : a.sens < 0 ? "down" : "faint"}>
                    {sensDit(a)}
                  </Text>
                </div>
                <Text size="small" className="mt-1">{typo(a.resume)}</Text>
                <Text size="caption" className="mt-2">«&nbsp;<Titre x={a} />&nbsp;»{a.article?.journal ? `, ${a.article.journal}` : ""}{a.premiere_vue ? `, vu ${quandVu(a.premiere_vue)}` : ""}</Text>
                {a.a_surveiller && <Text size="caption" className="mt-1">À surveiller&nbsp;: {typo(a.a_surveiller)}.</Text>}
                <div className="mt-1 flex flex-wrap gap-x-5">
                  <Link href={`/analysis?symbol=${encodeURIComponent(a.symbole)}`}
                    className="cap-lien inline-flex min-h-[44px] items-center gap-1">
                    Voir l’analyse <ArrowUpRight size={18} aria-hidden />
                  </Link>
                  <LienArticle article={a.article} />
                </div>
              </li>
            ))}
          </ul>
        )}

        {d.actualite.sujets.length === 0 ? (
          <Text size="small">Le moteur n’a relevé aucun sujet de marché cette semaine.</Text>
        ) : (
          <ul className="cap-lignes">
            {d.actualite.sujets.map((n, i) => (
              <li key={i} className="py-3 first:pt-0 last:pb-0">
                <Text size="small" tone="ink"><Titre x={n} /></Text>
                <Text size="caption" className="mt-1">
                  {quiLeDit(n.article, n.voix)}
                  {n.voix <= 1 ? ", à confirmer" : ""}
                  {/* Sans date, « la Fed relève graduellement » ne se situe pas. */}
                  {n.premiere_vue ? `, vu ${quandVu(n.premiere_vue)}` : ""}
                  {n.vos_actifs.length > 0 && <>, touche {n.vos_actifs.map((a) => a.nom).join(", ")}</>}
                </Text>
                <LienArticle article={n.article} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
  );

  return (
    <>
      <Bande titre="Préparer la semaine" sous={brut ? libelle : `${libelle}, avant l’ouverture de lundi.`} />
      {brut ? <><Chiffres d={d} money={money} />{penser}{agenda}{actualite}{mot}</> : <>{bilan}{mot}{penser}{chiffres}{agenda}{actualite}</>}
    </>
  );
}

/** « Je trade déjà » : la semaine en chiffres, ce qui reste ouvert, puis les actifs, dans deux tableaux qui se trient. */
function Chiffres({ d, money }: { d: PreparationSemaine; money: (v: number) => string }) {
  const prix = useFormatAssetPrice(), s = d.semaine, rien = <span style={{ color: "var(--cap-ink-3)" }}>n.d.</span>;
  const pct = (v?: number | null, k = 2) => (v == null ? rien : <Num tone={tonSigne(v, k)}>{signe(v, k)}</Num>);
  const actifs = [...d.actifs.suivis, ...d.actifs.reperes.filter((r) => !d.actifs.suivis.some((a) => a.symbole === r.symbole))];
  const lien = (x: { symbole: string; nom: string }) => (
    <Link href={`/analysis?symbol=${encodeURIComponent(x.symbole)}`} className="inline-flex min-h-[44px] items-center hover:underline">{x.nom}</Link>
  );
  const meilleur = s.meilleur && s.meilleur.resultat > 0 ? s.meilleur : null, pire = s.pire && s.pire.resultat < 0 ? s.pire : null;
  return (
    <>
      <Panel title="Votre semaine">
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Metric size="sm" label="Trades clôturés" value={s.trades} />
          <Metric size="sm" label="Résultat net" value={sommeSignee(s.resultat, money)} tone={s.resultat > 0 ? "up" : s.resultat < 0 ? "down" : "ink"} />
          <Metric size="sm" label="Réussite" value={s.trades && s.taux_reussite != null ? `${s.taux_reussite}\u00a0%` : "n.d."} />
          <Metric size="sm" label="Frais payés" value={money(s.frais)} />
          <Metric size="sm" label={meilleur ? `Meilleur, ${meilleur.nom}` : "Meilleur"} value={meilleur ? sommeSignee(meilleur.resultat, money) : "n.d."} tone={meilleur ? "up" : "ink"} />
          <Metric size="sm" label={pire ? `Pire, ${pire.nom}` : "Pire"} value={pire ? sommeSignee(pire.resultat, money) : "n.d."} tone={pire ? "down" : "ink"} />
          <Metric size="sm" label="Sans stop" value={s.sans_stop} />
          <Metric size="sm" label="Disponible" value={s.solde == null ? "n.d." : money(s.solde)} />
        </div>
      </Panel>
      {d.positions.length > 0 && (
        <Panel title="Positions gardées">
          <Tableau legende="Positions gardées pendant le week-end" lignes={d.positions.map((p, i) => ({ ...p, i }))} cleLigne={(p) => p.i} colonnes={[
            { cle: "nom", titre: "Actif", rendu: lien, valeur: (p) => p.nom },
            { cle: "sens", titre: "Sens", rendu: (p) => `${p.instrument === "turbo" ? "Turbo " : ""}${p.sens === "LONG" ? "Achat" : "Vente"}` },
            { cle: "montant", titre: "Montant", droite: true, rendu: (p) => money(p.montant), valeur: (p) => p.montant },
            { cle: "stop", titre: "Stop", droite: true, rendu: (p) => { const v = p.stop ?? p.barriere; return v == null ? rien : prix(v, p.symbole); } },
            { cle: "objectif", titre: "Objectif", droite: true, rendu: (p) => (p.objectif == null ? rien : prix(p.objectif, p.symbole)) },
            { cle: "semaine", titre: "Cours, semaine", droite: true, rendu: (p) => pct(p.semaine_pct), valeur: (p) => p.semaine_pct },
          ]} />
        </Panel>
      )}
      {actifs.length > 0 && (
        <Panel title="Actifs suivis">
          <Tableau legende="Actifs suivis et indices de référence, sur la semaine" lignes={actifs} cleLigne={(a) => a.symbole} colonnes={[
            { cle: "nom", titre: "Actif", rendu: lien, valeur: (a) => a.nom },
            { cle: "dernier", titre: "Clôture", droite: true, rendu: (a) => (a.dernier == null ? rien : prix(a.dernier, a.symbole)) },
            { cle: "semaine", titre: "Semaine", droite: true, rendu: (a) => pct(a.semaine_pct), valeur: (a) => a.semaine_pct },
            { cle: "mois", titre: "1 mois", droite: true, rendu: (a) => pct(a.mois_pct, 1), valeur: (a) => a.mois_pct },
            { cle: "bas", titre: "Plus bas", droite: true, rendu: (a) => (a.bas == null ? rien : prix(a.bas, a.symbole)) },
            { cle: "haut", titre: "Plus haut", droite: true, rendu: (a) => (a.haut == null ? rien : prix(a.haut, a.symbole)) },
          ]} />
        </Panel>
      )}
    </>
  );
}

/** Le titre d'un journal : tel quel, « traduit » (ce ne sont plus tout à fait ses mots), ou « en anglais » quand la traduction a manqué. */
function Titre({ x }: { x: { titre: string; titre_fr?: string; traduit?: boolean } }) {
  if (x.traduit === false) return <><span lang="en">{x.titre}</span> <span style={{ color: "var(--cap-ink-3)" }}>(en anglais)</span></>;
  if (x.titre_fr && x.titre_fr !== x.titre) return <>{typo(x.titre_fr)} <span style={{ color: "var(--cap-ink-3)" }}>(traduit)</span></>;
  return <>{typo(x.titre)}</>;
}

function TableActifs({ actifs, compact }: { actifs: ActifSemaine[]; compact?: boolean }) {
  const assetPrice = useFormatAssetPrice();
  return (
    <ul className="cap-lignes">
      {actifs.map((a) => (
        <li key={a.symbole} className={`flex items-center justify-between gap-3 ${compact ? "py-2" : "py-2.5"}`}>
          <div className="min-w-0">
            <Link href={`/analysis?symbol=${encodeURIComponent(a.symbole)}`}
              className="flex min-h-[44px] items-center font-semibold hover:underline">
              {a.nom}
            </Link>
            {!compact && a.disponible && a.bas != null && a.haut != null && (
              <Text size="caption" as="span" className="block">
                semaine entre {assetPrice(a.bas, a.symbole)} et {assetPrice(a.haut, a.symbole)}
              </Text>
            )}
          </div>
          {a.disponible && a.semaine_pct != null ? (
            <div className="shrink-0 text-right">
              <Num tone={tonSigne(a.semaine_pct)} className="block text-[0.9375rem]">{signe(a.semaine_pct)}</Num>
              {!compact && a.mois_pct != null && (
                <Text size="caption" as="span" className="block">sur un mois {signe(a.mois_pct, 1)}</Text>
              )}
            </div>
          ) : (
            <Text size="caption" as="span">cours indisponible</Text>
          )}
        </li>
      ))}
    </ul>
  );
}

function Agenda({ evenements, niveau }: { evenements: EvenementMacro[]; niveau: number }) {
  const jours: { jour: string; items: EvenementMacro[] }[] = [], dites = new Set<string>();
  for (const e of niveau === 0 ? unParNom(evenements) : evenements) {
    const g = jours.find((j) => j.jour === e.jour);
    if (g) g.items.push(e);
    else jours.push({ jour: e.jour, items: [e] });
  }
  return (
    <div className="space-y-4">
      {jours.map((j) => (
        <div key={j.jour}>
          <h4 className="mb-1 text-[1rem] font-bold">{j.jour.replace(/^./, (l) => l.toUpperCase())}</h4>
          <ul>
            {j.items.map((e, i) => (
              <li key={i} className="grid grid-cols-[4.2rem_minmax(0,1fr)] gap-x-3">
                <Num className="pt-2.5 text-[1rem] font-bold">{heureFr(e.heure)}</Num>
                <div className="min-w-0 pb-1">
                  {e.id != null
                    ? <Link href={`/macro?e=${e.id}`} className="block min-h-[44px] py-2.5 text-[1.0625rem] font-bold leading-snug hover:underline">{typo(e.titre)}</Link>
                    : <span className="block py-2.5 text-[1.0625rem] font-bold leading-snug">{typo(e.titre)}</span>}
                  <Text size="caption" as="span" className="-mt-2 block">{e.pays_nom}{e.importance === "forte" ? ", annonce importante" : ""}</Text>
                  {niveau > 0 && (e.prevision || e.precedent) && <Text size="caption" className="cap-num mt-0.5">{chiffresDe(e, niveau === 2)}</Text>}
                  {niveau < 2 && e.pourquoi && e.importance === "forte" && !dites.has(e.pourquoi) && dites.add(e.pourquoi) && <Text size="caption" className="mt-0.5">{typo(e.pourquoi)}</Text>}
                  {e.resume && <Text size="caption" className="mt-0.5">{typo(e.resume)}</Text>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
