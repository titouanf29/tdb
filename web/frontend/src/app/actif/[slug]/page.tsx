import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AnalysisVisual } from "@/components/actif/CourbeActif";
import { Bande, Button, Lien } from "@/components/design-system";
import { soigner } from "@/lib/cours/liens";
import { AppelActif } from "@/components/actif/AppelActif";
import { Cadran } from "@/components/actif/Cadran";
import { analyseActif, dateAnalyse, etatDuMarche, listeActifs, pourcent, seanceDite, teinteDe, type AnalysePublique } from "@/lib/actifs-serveur";
import { estOuvert, placesDe, retardAnnonce } from "@/lib/seances";

/*
 * « L'ANALYSE DU JOUR » D'UN ACTIF, PUBLIQUE ET RENDUE PAR LE SERVEUR.
 *
 * Ce qu'on tape dans Google, c'est « analyse action Apple », « LVMH bourse
 * aujourd'hui ». Chaque page répond avec la vraie lecture du moteur, mise à
 * jour toutes les dix minutes, en mots simples, et renvoie vers les leçons
 * qui expliquent chaque chiffre. Elle n'est jamais un conseil : elle dit ce
 * que lit le moteur, et invite à s'entraîner en argent fictif.
 */

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://captentdb.fr";
const TITRE = "text-[clamp(1.625rem,2.4vw,2.125rem)]";
type Props = Readonly<{ params: Promise<{ slug: string }> }>;

function description(a: AnalysePublique): string {
  return `${a.name} aujourd’hui\u00a0: ${a.price} (${pourcent(a.change)}), une note de ${a.score} sur 100. `
    + "Tendance, élan, volumes, support et résistance, expliqués simplement.";
}

const majuscule = (s: string) => s[0].toUpperCase() + s.slice(1);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await analyseActif(slug);
  if (a === null) return { title: "Actif introuvable", robots: { index: false } };
  if (a === "indisponible") return { title: "Analyse du jour", robots: { index: false } };
  return {
    title: `${a.name}\u00a0: l’analyse du jour`,
    description: description(a),
    alternates: { canonical: `/actif/${slug}` },
    openGraph: { type: "article", title: `${a.name}\u00a0: l’analyse du jour`, description: description(a), url: `/actif/${slug}`, locale: "fr_FR", siteName: "CaptenTDB" },
    twitter: { card: "summary_large_image", title: `${a.name}\u00a0: l’analyse du jour`, description: description(a) },
  };
}

/** Ce que dit le RSI, en une phrase. */
function lectureRsi(rsi: number | null): string | undefined {
  if (rsi == null) return undefined;
  if (rsi >= 70) return "Au-dessus de 70\u00a0: les hausses ont nettement dominé, le mouvement est tendu.";
  if (rsi <= 30) return "Sous 30\u00a0: les baisses ont nettement dominé, le mouvement est tendu.";
  return "Entre 30 et 70\u00a0: ni excès d’achat, ni excès de vente.";
}

function Chiffre({ titre, valeur, lecon, detail }: Readonly<{ titre: string; valeur: string; lecon?: { n: number; titre: string }; detail?: string }>) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 border-t py-3.5 first:border-t-0" style={{ borderColor: "var(--cap-line)" }}>
      <dt className="font-semibold">{titre}</dt>
      <dd className="cap-num text-[1.25rem] font-extrabold tracking-[-.02em]" style={{ fontFamily: "var(--cap-font-display)" }}>{valeur}</dd>
      {(detail || lecon) && (
        <dd className="col-span-2 mt-0.5" style={{ color: "var(--cap-ink-2)" }}>
          {detail}{" "}{lecon && <Lien href={`/lecon/${lecon.n}`} className="cap-lien">{lecon.titre}</Lien>}
        </dd>
      )}
    </div>
  );
}

function Niveau({ nom, valeur, couleur }: Readonly<{ nom: string; valeur: string; couleur: string }>) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg aria-hidden width="26" height="4"><line x1="0" x2="26" y1="2" y2="2" stroke={couleur} strokeWidth="2.5" strokeDasharray="6 4" /></svg>
      {nom} {valeur}
    </span>
  );
}

const PERIODES = [["1w", "Une semaine"], ["1m", "Un mois"], ["3m", "Trois mois"], ["ytd", "Depuis janvier"]] as const;

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const [a, liste] = await Promise.all([analyseActif(slug), listeActifs()]);
  if (a === null) notFound();

  if (a === "indisponible") {
    return (
      <Bande titre="L’analyse du jour" sous="Le moteur ne répond pas pour le moment. Revenez dans quelques minutes, ou lisez une leçon en attendant." nord="triste">
        <div className="mt-6"><Button href="/cours">Voir les leçons</Button></div>
      </Bande>
    );
  }

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const quand = dateAnalyse(a.analyse_a), dit = soigner(a.dit), ouvert = estOuvert(placesDe(a.ticker));
  const retard = retardAnnonce(a.ticker);
  const autres = liste.filter((x) => x.id !== slug);
  const memes = autres.filter((x) => x.categorie === a.categorie).slice(0, 6);
  const ailleurs = autres.filter((x) => x.categorie !== a.categorie).slice(0, 6 - Math.min(memes.length, 3));
  // \s couvre déjà les espaces insécables du séparateur de milliers.
  const unite = a.price.replace(/^[\d\s,.\-−]+/, "").trim();
  const decimales = a.ticker.endsWith("=X") ? 4 : 2;
  const suffixe = unite ? ` ${unite}` : "";
  const prixNombre = (v: number | null) => {
    if (v == null) return "n.d.";
    const d = v >= 10000 ? 0 : decimales;
    return v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }) + suffixe;
  };
  const rsiLecture = lectureRsi(a.rsi);
  const dernier = a.series[a.series.length - 1];
  const cote = a.moyennes.ema200 != null && dernier >= a.moyennes.ema200 ? "au-dessus" : "en dessous";
  const positionMoyenne = a.moyennes.ema200 == null ? undefined
    : `Le cours est ${cote} de sa tendance de long terme.`;

  const donnees = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${a.name}\u00a0: l’analyse du jour`,
    description: description(a),
    url: `${SITE}/actif/${slug}`,
    inLanguage: "fr",
    dateModified: a.analyse_a,
    about: { "@type": "Thing", name: a.name, alternateName: a.ticker },
    publisher: { "@type": "Organization", name: "CaptenTDB", url: SITE },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Analyses du jour", item: `${SITE}/actifs` },
        { "@type": "ListItem", position: 2, name: a.name, item: `${SITE}/actif/${slug}` },
      ],
    },
  };

  return (
    <article>
      <script type="application/ld+json" nonce={nonce} suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(donnees).replace(/</g, "\\u003c") }} />

      <Bande
        fil={<><Lien href="/actifs">Analyses du jour</Lien><span>{a.categorie}</span></>}
        titre={`${a.name}\u00a0: l’analyse du jour`}
        sous={`Analyse du ${quand}, heure de Paris`}
        nord={a.direction === "Neutre" ? "reflechit" : "pointe"}
      >
        <p className="mt-5 flex flex-wrap items-baseline gap-x-4">
          <span className="cap-num text-[clamp(2.25rem,5vw,3.25rem)]">{a.price}</span>
          <span className="text-[1.125rem] font-semibold"><span className="tabular-nums">{pourcent(a.change)}</span> {seanceDite(a.jours.at(-1), a.ticker)}</span>
        </p>
        <p className="mt-2 text-[1.0625rem]">{etatDuMarche(a.ticker, quand.split(", ")[1])}</p>
      </Bande>

      <figure className="rounded-[26px] bg-[color:var(--craie)] p-4 sm:p-7">
        <div className="h-[250px] w-full sm:h-[360px]">
          <AnalysisVisual nom={a.name} prix={a.price} decimales={decimales} jours={a.jours} direct={ouvert}
            series={{ points: a.series, support: a.support, resistance: a.resistance }} className="h-full w-full" />
        </div>
        <figcaption className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
          <span style={{ color: "var(--cap-ink-2)" }}>Les {a.series.length} dernières séances, et leur tendance.</span>
          {/* Les deux niveaux se lisent sous le graphique : posés dessus, ils cachaient le prix sur un téléphone. */}
          <span className="flex flex-wrap gap-x-7 gap-y-1 font-semibold tabular-nums">
            <Niveau nom="Résistance" valeur={prixNombre(a.resistance)} couleur="var(--cap-down)" />
            <Niveau nom="Support" valeur={prixNombre(a.support)} couleur="var(--cap-up)" />
          </span>
        </figcaption>
      </figure>

      <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="lecture">
          <h2 id="lecture" className={TITRE}>Ce que lit le moteur</h2>
          <p className="mt-4 text-[1.125rem] leading-relaxed">{majuscule(dit)} est {soigner(a.presentation)}.</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Cadran note={a.score} />
            <p className="min-w-[15rem] flex-1 text-[1.125rem] leading-relaxed">
              Le moteur de CaptenTDB lui donne <strong className="whitespace-nowrap tabular-nums">{a.score} sur 100</strong> aujourd’hui, {soigner(a.lecture)}.
            </p>
          </div>
          <ul className="mt-5 list-disc space-y-2.5 pl-5 text-[1.125rem] leading-normal marker:text-[color:var(--corail)]">
            {a.reasons.map((r) => <li key={r}>{soigner(r)}</li>)}
          </ul>
          <h3 className="mt-10 text-[1.25rem]">Le chemin parcouru</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {PERIODES.map(([k, nom]) => {
              const v = a.performance[k];
              return (
                <div key={k}>
                  <dt>{nom}</dt>
                  <dd className="cap-num text-[1.25rem] font-extrabold tracking-[-.02em]" style={{ fontFamily: "var(--cap-font-display)", color: teinteDe(v) }}>{pourcent(v)}</dd>
                </div>
              );
            })}
          </dl>
        </section>

        <section aria-labelledby="chiffres">
          <h2 id="chiffres" className={TITRE}>Les chiffres du jour</h2>
          <dl className="mt-2">
            <Chiffre titre="RSI sur 14 séances" valeur={a.rsi == null ? "n.d." : a.rsi.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
              detail={rsiLecture} lecon={{ n: 4, titre: "Comprendre le RSI" }} />
            <Chiffre titre="Moyenne mobile 200 séances" valeur={prixNombre(a.moyennes.ema200)}
              detail={positionMoyenne} lecon={{ n: 6, titre: "Comprendre les moyennes mobiles" }} />
            <Chiffre titre="Support" valeur={prixNombre(a.support)} detail="Le niveau où le prix a récemment cessé de baisser."
              lecon={{ n: 33, titre: "Comprendre supports et résistances" }} />
            <Chiffre titre="Résistance" valeur={prixNombre(a.resistance)} detail="Le niveau où le prix a récemment cessé de monter." />
            <Chiffre titre="Tendance hebdomadaire" valeur={a.tendance_hebdo} detail="La même lecture, sur des bougies d’une semaine." />
            <Chiffre titre="Agitation du marché" valeur={a.risk} detail="Ses mouvements du jour, comparés à ceux de l’année." />
          </dl>
        </section>
      </div>

      <AppelActif symbole={a.ticker} nom={a.name} dit={dit} />

      <div className="mt-16 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="questions">
          <h2 id="questions" className={TITRE}>Questions fréquentes</h2>
          <dl className="cap-qr mt-4">
            <div className="cap-qr-item">
              <dt>Faut-il {soigner(a.question)} aujourd’hui&nbsp;?</dt>
              <dd>
                CaptenTDB ne dit à personne quoi acheter ou vendre&nbsp;: cette page décrit ce que lit un moteur d’analyse
                technique, sans tenir compte de votre situation. Aujourd’hui, il lit {soigner(a.lecture)}.
                Pour vous faire votre avis sans rien risquer, entraînez-vous avec de l’argent fictif.
              </dd>
            </div>
            <div className="cap-qr-item">
              <dt>Comment cette analyse est-elle faite&nbsp;?</dt>
              <dd>
                Le moteur lit les séances passées&nbsp;: la tendance (la position du cours face à ses moyennes),
                l’élan (la vitesse du mouvement), les volumes et l’agitation du marché, et en tire un score sur 100.
                Un plan n’est montré que si la note est nette et que le plan tient&nbsp;: un stop raisonnable, un
                objectif qui vaut le risque, une tendance de fond qui ne s’y oppose pas.
              </dd>
            </div>
            <div className="cap-qr-item">
              <dt>À quelle fréquence la page est-elle mise à jour&nbsp;?</dt>
              <dd>
                Toutes les dix minutes environ, sur les cours du marché ({a.ticker}){retard > 0 && `, qui nous arrivent avec jusqu’à ${retard} minutes de retard`}.
                {placesDe(a.ticker).length > 0 && " Hors séance, la page montre la dernière clôture."}
              </dd>
            </div>
            <div className="cap-qr-item">
              <dt>Puis-je m’entraîner sur {dit} sans risquer d’argent&nbsp;?</dt>
              <dd>
                Oui&nbsp;: avec un compte gratuit, vous recevez 10&nbsp;000&nbsp;€ fictifs, vous achetez et vendez aux vrais
                cours, et Nord vous explique chaque décision, y compris quand il vaut mieux attendre.
              </dd>
            </div>
          </dl>
        </section>

        {(memes.length > 0 || ailleurs.length > 0) && (
          <nav aria-labelledby="autres">
            <h2 id="autres" className={TITRE}>D’autres analyses</h2>
            <ul className="mt-2">
              {[...memes, ...ailleurs].map((x) => (
                <li key={x.id} className="border-b" style={{ borderColor: "var(--cap-line)" }}>
                  <Lien href={`/actif/${x.id}`} className="cap-ligne -mx-3 flex min-h-[48px] items-center justify-between gap-3 rounded-[14px] px-3">
                    <span className="font-semibold">{x.nom}</span>
                    <span style={{ color: "var(--cap-ink-3)" }}>{x.categorie}</span>
                  </Lien>
                </li>
              ))}
            </ul>
            <div className="mt-5"><Button href="/actifs" variant="secondary">Toutes les analyses du jour</Button></div>
          </nav>
        )}
      </div>

      <p className="mt-14 max-w-[46rem]" style={{ color: "var(--cap-ink-2)" }}>
        Contenu pédagogique, pas un conseil en investissement. Les performances passées ne préjugent pas des performances
        futures. Investir comporte un risque de perte en capital.
      </p>
    </article>
  );
}
