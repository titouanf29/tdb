"use client";

import { sommeSignee } from "@/lib/typo";
import { ilYA } from "@/lib/quand";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2 } from "lucide-react";
import {
  semaineAPI, APIError,
  type ActifSemaine, type EvenementMacro, type PreparationSemaine,
} from "@/lib/api";
import { fr, useSettings, convertCurrency, useFormatAssetPrice } from "@/lib/SettingsContext";
import { Bande, Metric, Panel, Num, Text } from "@/components/design-system";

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
 */

const signe = (v: number, d = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v), d)}\u00a0%`;
const ton = (v?: number | null) => (v == null ? "muted" : v > 0 ? "up" : v < 0 ? "down" : "muted") as "up" | "down" | "muted";

function dateLongue(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
  }).replace(/(\d{2}):(\d{2})$/, "$1 h $2");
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

  return (
    <>
      <Bande titre="Préparer la semaine" sous={`${d.fenetre.libelle}. Votre semaine, vos actifs, l’agenda, avant lundi 9 h.`} />

      {/* ── Le bilan de la semaine ───────────────────────────────────────
          Ce que la notification du vendredi soir annonce : la phrase qui
          résume, les constats, et un seul conseil pour la semaine suivante. */}
      {d.bilan && (
        <section aria-labelledby="bilan-titre" className="relative z-10 rounded-[26px] bg-[color:var(--cap-surface)] p-5 sm:p-7">
          <p className="font-semibold">Le bilan de la semaine</p>
          <h2 id="bilan-titre" className="mt-2 max-w-[44rem] text-[clamp(1.5rem,2.4vw,1.875rem)]">
            {d.bilan.titre}
          </h2>
          <ul className="mt-4 max-w-[46rem]">
            {d.bilan.constats.map((c, i) => (
              <li key={i} className="flex gap-3 border-t py-2.5 text-[1rem]" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-2)" }}>
                <span aria-hidden className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: c.ton === "bon" ? "var(--cap-up)" : c.ton === "attention" ? "var(--cap-down)" : "var(--cap-ink-4)" }} />
                <span><span className="sr-only">{c.ton === "bon" ? "Bien\u00a0: " : c.ton === "attention" ? "À surveiller\u00a0: " : ""}</span>{c.texte}</span>
              </li>
            ))}
          </ul>
          <p className="cap-encart mt-4 max-w-[46rem]">
            <span className="font-semibold">Pour la semaine prochaine&nbsp;: </span>
            {d.bilan.conseil}
          </p>
        </section>
      )}

      {(synthese || syntheseEnCours) && (
        <Panel title="Le mot du week-end">
          {synthese ? (
            <>
              <p className="max-w-[46rem] text-[1.0625rem] leading-[1.6]">{synthese}</p>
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

      {/* ── Ce qu'il faut penser ─────────────────────────────────────────── */}
      {d.a_penser.length > 0 && (
        <Panel title="À penser avant lundi" hint="Tiré de vos positions, de votre semaine et de votre profil.">
          <ul className="cap-lignes">
            {d.a_penser.map((p, i) => (
              <li
                key={i}
                className="py-4 first:pt-0 last:pb-0"
              >
                <Text size="small" tone="ink" className="font-medium">{p.titre}</Text>
                <Text size="small" className="mt-1">{p.texte}</Text>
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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── Votre semaine ──────────────────────────────────────────────── */}
        <Panel title="Votre semaine" hint="Les trades clôturés depuis lundi dernier, dans le simulateur.">
          {s.trades === 0 ? (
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
            <div className="mt-5">
              <Text size="caption" tone="faint" className="mb-2">Gardées pendant le week-end</Text>
              <ul className="space-y-2">
                {d.positions.map((p, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3">
                    <Text size="small" tone="ink" as="span">
                      {p.nom}
                      <span style={{ color: "var(--cap-ink-3)" }}>, {p.instrument === "turbo" ? "turbo " : ""}{p.sens === "LONG" ? "achat" : "vente"}
                        {p.stop == null && p.instrument !== "turbo" ? ", sans stop" : ""}
                        {p.crypto ? ", cote ce week-end" : ""}
                      </span>
                    </Text>
                    {/* « −8,80 % » posé nu sur la ligne d'une position à zéro se
                        lisait comme son résultat. C'est l'actif, sur la semaine. */}
                    {p.semaine_pct != null && (
                      <Text size="caption" as="span" className="shrink-0 text-right">
                        l’actif <Num tone={ton(p.semaine_pct)} className="text-[0.9375rem]">{signe(p.semaine_pct)}</Num> sur la semaine
                      </Text>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.solde != null && (
            <Text size="caption" className="mt-4">Solde disponible&nbsp;: {money(s.solde)}</Text>
          )}
        </Panel>

        {/* ── Les actifs ─────────────────────────────────────────────────── */}
        <Panel title="Vos actifs sur la semaine" hint="Clôture de vendredi comparée à celle d’avant lundi.">
          {d.actifs.suivis.length === 0 ? (
            <Text size="small">
              Vous ne suivez encore aucun actif. Ajoutez-en en favori&nbsp;: ils apparaîtront ici chaque week-end.
            </Text>
          ) : (
            <TableActifs actifs={d.actifs.suivis} />
          )}
          {d.actifs.reperes.length > 0 && (
            <div className="mt-5">
              <Text size="caption" tone="faint" className="mb-2">Les repères de vos marchés</Text>
              <TableActifs actifs={d.actifs.reperes} compact />
            </div>
          )}
        </Panel>
      </div>

      {/* ── L'agenda ───────────────────────────────────────────────────────── */}
      <Panel
        title="L’agenda macro de la semaine"
        hint={`Les annonces économiques qui concernent vos marchés (${d.agenda.devises.join(", ")}). Heures de Paris.`}
      >
        {d.agenda.a_venir.length > 0 ? (
          <Agenda evenements={d.agenda.a_venir} />
        ) : (
          <>
            {d.agenda.note && <Text size="small">{d.agenda.note}</Text>}
            {d.agenda.semaine_ecoulee.length > 0 && (
              <div className="mt-5">
                <Text size="caption" tone="faint" className="mb-2">Ce qui a été publié cette semaine</Text>
                <Agenda evenements={d.agenda.semaine_ecoulee} />
              </div>
            )}
          </>
        )}
        <Text size="caption" tone="faint" className="mt-4">
          Sources&nbsp;: {d.agenda.source}.{" "}
          <Link href="/macro" className="cap-lien">
            Tout l’agenda macro, et ce que chaque annonce change pour vos actifs
          </Link>
        </Text>
      </Panel>

      {/* ── L'actualité ────────────────────────────────────────────────────── */}
      <Panel
        title="L’actualité de la semaine"
        hint="Les sujets suivis par le moteur de presse, en commençant par ceux qui touchent vos actifs."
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
                <Text size="small" className="mt-1">{a.resume}</Text>
                <Text size="caption" className="mt-2">«&nbsp;{a.titre_fr || a.titre}&nbsp;»</Text>
                {a.a_surveiller && <Text size="caption" className="mt-1">À surveiller&nbsp;: {a.a_surveiller}.</Text>}
                <Link href={`/analysis?symbol=${encodeURIComponent(a.symbole)}`}
                  className="cap-lien mt-1 inline-flex min-h-[44px] items-center gap-1">
                  Voir l’analyse <ArrowUpRight size={18} aria-hidden />
                </Link>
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
                <Text size="small" tone="ink">{n.titre_fr || n.titre}</Text>
                <Text size="caption" className="mt-1">
                  {n.voix} source{n.voix > 1 ? "s" : ""}
                  {n.voix <= 1 ? ", à confirmer" : ""}
                  {/* Sans date, « la Fed relève graduellement » ne se situe pas. */}
                  {n.premiere_vue ? `, vu ${ilYA(n.premiere_vue)}` : ""}
                  {n.vos_actifs.length > 0 && <>, touche {n.vos_actifs.map((a) => a.nom).join(", ")}</>}
                </Text>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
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
              <Num tone={ton(a.semaine_pct)} className="block text-[0.9375rem]">{signe(a.semaine_pct)}</Num>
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

function Agenda({ evenements }: { evenements: EvenementMacro[] }) {
  const jours: { jour: string; items: EvenementMacro[] }[] = [];
  for (const e of evenements) {
    const g = jours.find((j) => j.jour === e.jour);
    if (g) g.items.push(e);
    else jours.push({ jour: e.jour, items: [e] });
  }
  return (
    <div className="space-y-4">
      {jours.map((j) => (
        <div key={j.jour}>
          <Text size="caption" tone="faint" className="mb-1.5 capitalize">{j.jour}</Text>
          <ul className="space-y-2">
            {j.items.map((e, i) => (
              <li key={i} className="flex gap-3">
                <Num tone="muted" className="w-[3.2rem] shrink-0 pt-[1px] text-[0.9375rem]">{e.heure}</Num>
                <div className="min-w-0">
                  <Text size="small" tone="ink">
                    {e.id != null && (
                      <Link href={`/macro?e=${e.id}`} className="-my-2.5 mr-1 inline-flex h-11 w-8 items-center align-middle" aria-label="Voir la fiche">
                        <ArrowUpRight size={18} />
                      </Link>
                    )}
                    {e.importance === "forte" && (
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                        style={{ backgroundColor: "var(--cap-down)" }} aria-label="importance forte" />
                    )}
                    {e.titre}<span style={{ color: "var(--cap-ink-3)" }}>, {e.pays_nom}</span>
                  </Text>
                  {(e.prevision || e.precedent) && (
                    <Text size="caption" className="mt-0.5">
                      {e.prevision && <>attendu {e.prevision}</>}
                      {e.prevision && e.precedent && ", "}
                      {e.precedent && <>précédent {e.precedent}</>}
                    </Text>
                  )}
                  {e.pourquoi && e.importance === "forte" && <Text size="caption" className="mt-0.5">{e.pourquoi}</Text>}
                  {e.resume && <Text size="caption" className="mt-0.5">{e.resume}</Text>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
