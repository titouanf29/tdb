import { MOTS, motsPour, presque } from "@/facade/espace/mots.js";
import { PRECIS } from "@/facade/espace/precis.js";
import { AUSSI, SIGLES, clef, motDe, nomsConnus, sigleDe } from "@/facade/espace/noms-courts.js";
import { fiche } from "@/lib/cours/catalogue";
import { soigner } from "@/lib/cours/liens";

/**
 * Le glossaire est le dictionnaire de Nord (facade/espace/mots.js, precis.js pour qui trade déjà, noms-courts.js pour
 * les autres noms), rangé pour être consulté : un mot n'a qu'une explication sur tout le site. Un mot nouveau s'ajoute
 * là-bas, et Nord, la recherche et cette page l'apprennent ensemble. Ici, on n'ajoute qu'un exemple chiffré quand il aide.
 */

export interface Terme {
  nom: string;
  /** Ses autres noms, ceux des vidéos et des plateformes. */
  aussi?: string;
  /** Deux phrases, pour quelqu'un qui n'y connaît rien. */
  simple?: string;
  /** Comment ça se calcule ou se lit, pour qui trade déjà. */
  precis?: string;
  exemple?: string;
  /** Rien pour « Md » ou « M » : aucune leçon n'a besoin de les expliquer. */
  lecon?: number;
  titreLecon?: string;
  /** Un des dix mots à connaître en premier. */
  premier: boolean;
}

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
  PER: "Une action à 100 €, et 5 € de bénéfice par action en un an : le PER est de 20.",
  Capitalisation: "Un million d’actions à 50 € : l’entreprise vaut 50 millions d’euros en Bourse.",
  R: "Achat à 100 €, stop à 95 € : R vaut 5 €. Vendre à 110 €, c’est gagner 2 R.",
  "Taille de position": "Vous acceptez de perdre 100 €, et le stop est 5 % plus bas : vous mettez 2 000 €.",
  "Point mort": "1 000 € achetés, 1 € de frais à l’achat, 1 € à la vente : il faut une hausse de 0,2 % pour ne rien perdre.",
  Espérance: "Quatre gains de 50 € et six pertes de 25 € : 5 € par essai, en moyenne.",
  Médiane: "Cinq résultats : −8, −1, 2, 3 et 30 %. La médiane est de 2 %, la moyenne de 5,2 %.",
  VWAP: "10 titres échangés à 100 €, puis 30 à 104 € : le VWAP est à 103 €.",
  "Prix de revient": "Une part achetée 100 €, une autre 80 € : le prix de revient est de 90 €.",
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
        aussi: (AUSSI as Record<string, string>)[nom],
        exemple: EXEMPLES[nom],
        premier: premiers.has(nom),
        ...plus,
      });
  };
  for (const [nom, simple, lecon] of MOTS as unknown as [string, string, number][]) poser(nom, lecon, { simple });
  for (const [, nom, precis, lecon] of PRECIS as unknown as [RegExp, string, string, number][])
    poser(MEME[nom] ?? nom, lecon, { precis });
  // les lettres vues à l'écran, quand elles ne sont pas déjà le nom d'un mot : BTC, WTI, pts…
  for (const [lettres, sens, ou, lecon] of SIGLES as unknown as [string, string, string, number?][]) {
    if (termes.has(lettres) || termes.has(ou)) continue;
    const l = lecon ?? (ou ? 2 : undefined);
    termes.set(lettres, {
      nom: lettres,
      simple: `${sens.charAt(0).toUpperCase()}${sens.slice(1)}.`,
      lecon: l,
      titreLecon: l ? soigner(fiche(l)?.court ?? "") : undefined,
      premier: false,
    });
  }
  return Array.from(termes.values()).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export const TERMES: Terme[] = ranger();

/* ---------- la recherche ---------- */

/** Sans accent ni majuscule : « volatilite » trouve « Volatilité ». */
export const plat = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase().replace(/\s+/g, " ").trim();

const enMots = (s: string) => plat(s).split(/[^a-z0-9&+]+/).filter(Boolean);

/** Chaque mot cherché commence un mot de ce texte ; s'il est court, il doit y être en entier. */
const dedans = (cherches: string[], texte: string) => {
  const mots = enMots(texte);
  return cherches.every((c) => mots.some((m) => (c.length < 4 ? m === c : m.startsWith(c))));
};

/**
 * Les mots qui portent ce nom, puis ceux dont l'explication en parle. Le nom exact d'abord (« PER », « Prix / fonds
 * propres »), puis ceux qui commencent ainsi, puis ceux qui le contiennent. Trois lettres ou moins ne se cherchent
 * jamais au milieu d'un mot : « per » trouve le PER, pas « perte ».
 */
export function chercher(recherche: string, avecPrecis = true): { noms: Terme[]; textes: Terme[] } {
  const q = plat(recherche);
  const cherches = enMots(recherche);
  if (!cherches.length) return { noms: [], textes: [] };
  const lettres = sigleDe(recherche);
  const exact = motDe(recherche)?.[0] ?? (lettres && (lettres[2] || lettres[0]));
  const rang = (t: Terme) => {
    const noms = [t.nom, ...(t.aussi ?? "").split(", ")].filter(Boolean);
    if (t.nom === exact || t.nom === lettres?.[0] || noms.some((n) => plat(n) === q)) return 0;
    if (exact && q.length < 4) return 9;
    if (plat(t.nom).startsWith(q)) return 1;
    if (noms.some((n) => cherches.every((c) => enMots(n).some((m) => m.startsWith(c))))) return 2;
    return q.length > 3 && noms.some((n) => plat(n).includes(q)) ? 3 : 9;
  };
  const rangs = new Map(TERMES.map((t) => [t, rang(t)]));
  let noms = TERMES.filter((t) => rangs.get(t)! < 9).sort((a, b) => rangs.get(a)! - rangs.get(b)!);
  const textes = TERMES.filter((t) => !noms.includes(t) && dedans(cherches, `${t.simple ?? ""} ${avecPrecis ? t.precis ?? "" : ""}`));
  // une lettre de travers : « volatilté » trouve « Volatilité »
  const k = clef(recherche);
  if (!noms.length && k.length > 4) {
    const proches = new Set(nomsConnus().filter((n) => n.length > 4 && presque(k, n)).map((n) => motDe(n)?.[0]));
    noms = TERMES.filter((t) => proches.has(t.nom));
  }
  return { noms, textes };
}
