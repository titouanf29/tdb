import { CaptenLogo } from "@/components/design-system/Logo";
import { Lien } from "./Lien";
import { pagesPour, type Onglet } from "./nav";

const GROUPES: { onglet: Onglet; nom: string }[] = [
  { onglet: "accueil", nom: "Mon argent fictif" },
  { onglet: "marches", nom: "Marchés" },
  { onglet: "apprendre", nom: "Apprendre" },
  { onglet: "moi", nom: "Mon espace" },
];

/** Le pied de la façade. Avec un compte (`niveau`), il liste aussi les pages du site, moins nombreuses pour un débutant. */
export function Pied({ niveau }: { niveau?: number }) {
  return (
    <footer className="pied">
      <Lien href={niveau == null ? "/" : "/espace"} className="logo" aria-label="CaptenTDB, accueil"><CaptenLogo /></Lien>
      {niveau != null && (
        <div className="pied-pages">
          {GROUPES.map((g) => ({ ...g, pages: pagesPour(niveau, g.onglet) })).filter((g) => g.pages.length).map((g) => (
            <div key={g.onglet}>
              <h2 id={`pied-${g.onglet}`}>{g.nom}</h2>
              <nav aria-labelledby={`pied-${g.onglet}`}>
                {g.pages.map((p) => <Lien key={p.href} href={p.href}>{p.nom}</Lien>)}
              </nav>
            </div>
          ))}
        </div>
      )}
      <nav aria-label="Informations">
        {niveau == null && <><Lien href="/cours">Toutes les leçons</Lien><Lien href="/actifs">Les analyses du jour</Lien><Lien href="/login?suite=equipe%2Fnouveau">Écrire à l’équipe</Lien></>}
        <Lien href="/mentions-legales">Mentions légales</Lien>
        <Lien href="/cgu">Conditions d’utilisation</Lien>
        <Lien href="/cgv">Conditions de vente</Lien>
        <Lien href="/politique-de-confidentialite">Confidentialité</Lien>
      </nav>
      <p>Plateforme éducative. Rien ici n’est un conseil en investissement. Trader en vrai comporte un risque de perte en capital.</p>
    </footer>
  );
}
