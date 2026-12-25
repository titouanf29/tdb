import { MOTS, PRECIS, motsPour } from "@/facade/espace/mots.js";
import { fiche } from "@/lib/cours/catalogue";
import { soigner } from "@/lib/cours/liens";

/**
 * Le glossaire est le dictionnaire de Nord (facade/espace/mots.js), rangé pour être consulté : un mot n'a qu'une
 * explication sur tout le site. Un mot nouveau s'ajoute là-bas, et Nord, la recherche et cette page l'apprennent ensemble.
 * Ici, on n'ajoute que ses autres noms, ceux qu'on entend ailleurs, et un exemple chiffré quand il aide.
 */

export interface Terme {
  nom: string;
  /** Ses autres noms, ceux des vidéos et des plateformes. */
  aussi?: string;
  /** Une phrase, pour quelqu'un qui n'y connaît rien. */
  simple?: string;
  /** Comment ça se calcule ou se lit, pour qui trade déjà. */
  precis?: string;
  exemple?: string;
  lecon: number;
  titreLecon: string;
  /** Un des dix mots à connaître en premier. */
  premier: boolean;
}

const AUSSI: Record<string, string> = {
  Stop: "stop loss, SL",
  Objectif: "take profit, TP",
  Bougie: "chandelier japonais",
  "Moyenne mobile": "MM, SMA, EMA",
  "Effet de levier": "leverage",
  "Vente à découvert": "short",
  Drawdown: "perte maximale",
  Slippage: "glissement",
  Swap: "frais de nuit",
  Range: "couloir",
  Cassure: "breakout",
  Courtier: "broker",
  Portefeuille: "wallet",
  Krach: "crash",
  Crypto: "cryptomonnaie",
  Taux: "taux d’intérêt",
  ETF: "tracker, fonds indiciel",
  Fed: "Réserve fédérale",
  "Contrat à terme": "future",
  "Facteur de profit": "profit factor",
  "Ordre au marché": "market order",
  "Ordre à cours limité": "limit order",
  "Ratio gain/risque": "R/R, risk/reward",
  Espérance: "expectancy",
  "Point mort": "break even",
  "Stop suiveur": "trailing stop",
  "Taille de position": "position sizing",
};

const EXEMPLES: Record<string, string> = {
  Stop: "Achat à 100 €, stop à 95 € : si le prix descend jusque-là, la vente part toute seule, et vous perdez environ 5 % de la somme.",
  Objectif: "Achat à 100 €, objectif à 110 € : si le prix monte jusque-là, la vente part toute seule, avec 10 % de gain avant les frais.",
  Volatilité: "L’euro face au dollar bouge souvent de moins de 1 % dans la journée. Un bitcoin peut en faire 5.",
  RSI: "À 25, le prix a beaucoup baissé ces derniers temps. Il peut très bien baisser encore.",
  Indice: "Le CAC 40 gagne 1 % : ses quarante entreprises, prises ensemble, valent 1 % de plus.",
  Support: "Trois fois de suite, le prix tombe vers 50 € et repart : 50 € est un support.",
  Résistance: "Trois fois de suite, le prix monte vers 60 € et redescend : 60 € est une résistance.",
  "Moyenne mobile": "Moyenne de 20 jours : on additionne les 20 derniers prix, puis on divise par 20.",
  "Effet de levier": "Avec 100 € et un levier de 10, vous jouez 1 000 €. Si le prix perd 10 %, vos 100 € ont disparu.",
  Spread: "Acheter à 100,10 € ce que l’on ne peut revendre que 100,00 € : 10 centimes sont déjà perdus.",
  ATR: "Un actif à 100 € qui bouge d’ordinaire de 2 € par jour : un stop placé 1 € plus bas sauterait presque chaque jour.",
  Pip: "L’euro passe de 1,0850 à 1,0851 dollar : c’est un pip.",
  "Facteur de profit": "300 € gagnés en tout, 200 € perdus en tout : 1,5.",
  Drawdown: "Votre compte monte à 11 000 €, puis redescend à 9 900 € : le recul est de 10 %.",
  Backtest: "« Et si j’avais acheté l’or chaque fois qu’il perdait 5 % ? » Un backtest répond à cette question, pour hier. Pas pour demain.",
  "Vente à découvert": "Vendu à 100 €, racheté à 90 € : 10 € de gain. Mais si le prix monte à 130 €, c’est 30 € de perte.",
  Frais: "0,1 % à l’achat et 0,1 % à la vente : sur 1 000 €, un aller-retour coûte environ 2 €.",
  Slippage: "Votre stop est à 95 €, la vente passe à 94,80 €.",
  Scalping: "Dix allers-retours qui gagnent 0,2 % chacun : 2 % de gain, et 2 % de frais à 0,1 % par ordre. Il ne reste rien.",
  Marge: "Pour jouer 1 000 € avec un levier de 10, la plateforme bloque 100 €.",
  Gap: "Fermé à 100 € le vendredi soir, rouvert à 94 € le lundi matin.",
  Inflation: "3 % en un an : ce qui coûtait 100 € en coûte 103.",
  Dividende: "Une action à 100 € verse 3 €. Ce jour-là, son prix baisse à peu près d’autant.",
  "Ordre à cours limité": "Le prix est à 102 €. Vous demandez à acheter à 100 € : l’ordre attend, et ne passe que si le prix y descend.",
  "Bid et ask": "Bid à 1,1000, ask à 1,1001 : vous achetez à 1,1001, et vous ne pourriez revendre qu’à 1,1000.",
};

// Le même mot, sous le nom que lui donne la définition serrée.
const MEME: Record<string, string> = { Levier: "Effet de levier" };

function ranger(): Terme[] {
  const premiers = new Set(motsPour(true).map(([nom]) => nom as string));
  const termes = new Map<string, Terme>();
  const poser = (nom: string, lecon: number, plus: Partial<Terme>) => {
    const deja = termes.get(nom);
    if (deja) Object.assign(deja, plus);
    else
      termes.set(nom, {
        nom,
        lecon,
        titreLecon: soigner(fiche(lecon)?.court ?? ""),
        aussi: AUSSI[nom],
        exemple: EXEMPLES[nom],
        premier: premiers.has(nom),
        ...plus,
      });
  };
  for (const [nom, simple, lecon] of MOTS as unknown as [string, string, number][]) poser(nom, lecon, { simple });
  for (const [, nom, precis, lecon] of PRECIS as unknown as [RegExp, string, string, number][])
    poser(MEME[nom] ?? nom, lecon, { precis });
  return Array.from(termes.values()).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export const TERMES: Terme[] = ranger();
