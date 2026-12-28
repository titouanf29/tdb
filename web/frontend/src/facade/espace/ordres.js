// Ce que l'on demande à Nord de faire : montrer un actif, poser une alerte, changer un stop, comparer. Tout se lit ici ; parler.js et console.js montrent le résultat.
import { trouverActif as parNom } from './compte.js';
import { lignesDuCatalogue, ranger } from '../donnees/symboles.js';
import { reel } from '../mondes.js';
import { lire, enClair } from '../nord.js';
import { duMetal } from './guide.js';

/* ---------- reconnaître un actif, dans tout le catalogue ---------- */
const net = (t) => String(t).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]/g, '');
// des noms d'actifs qui sont aussi des mots de tous les jours : dans une phrase, il leur faut « action » devant, ou une majuscule
const COMMUNS = new Set('total or argent ai air euro dollar mc cac orange target next block visa snap unity match flow render compound maker graph sonic stellar quant dash neo near cosmos optimism continental progressive elastic affirm mosaic dover puma legal global premiers general american united southern western texas first public china japan international digital realty capital crown charter union applied royal standard british imperial associated national bureau saint credit deutsche societe banco bank financial health consumer real materials industrial energy technology booking home walt groupe group carnival compass essence sucre cafe coton ble mais soja cuivre porc boeuf bois livre jus gaz petrole linde leonardo indra enel terna signify shell delta duke plug five parker simon edwards martin micron trimble dutch shake southwest take live rubis atos solana amadeus polygon curve balancer internet lucid prudential monolithic analog cirrus array clearway ball stag agree equity sun camden regency invesco vanguard'.split(' '));
const DE_LA_TABLE = new Set('or argent ai air euro dollar mc cac'.split(' ')), DOUBLES = { total: 'TTE.PA', google: 'GOOGL', alphabet: 'GOOGL', facebook: 'META', bmw: 'BMW.DE', berkshire: 'BRK-B', ripple: 'XRP-USD', nasdaq: '^IXIC', dowjones: '^DJI', dow: '^DJI', dax: '^GDAXI', ftse: '^FTSE', nikkei: '^N225', sandp500: '^GSPC', brent: 'BZ=F', stellantis: 'STLAM.MI', schneider: 'SU.PA', socgen: 'GLE.PA', bnp: 'BNP.PA', saintgobain: 'SGO.PA', mcdo: 'MCD', disney: 'DIS', eurostoxx: '^STOXX50E', renault: 'RNO.PA', platine: 'PL=F', cuivre: 'HG=F', gazoil: 'HO=F', boeuf: 'LE=F', betail: 'LE=F', dollarcanadien: 'USDCAD=X', dollaraustralien: 'AUDUSD=X', dollarneozelandais: 'NZDUSD=X',
  instagram: 'META', whatsapp: 'META', youtube: 'GOOGL', dior: 'MC.PA', sephora: 'MC.PA', vuitton: 'MC.PA', louisvuitton: 'MC.PA', dacia: 'RNO.PA', peugeot: 'STLAM.MI', citroen: 'STLAM.MI', fiat: 'STLAM.MI', opel: 'STLAM.MI', jeep: 'STLAM.MI', adp: 'ADP.PA', eurotunnel: 'GET.PA', temu: 'PDD', orpea: 'EMEIS.PA', korian: 'CLARI.PA', faurecia: 'FRVIA.PA', microstrategy: 'MSTR', supermicro: 'SMCI', nubank: 'NU', paloalto: 'PANW', tradedesk: 'TTD', christiandior: 'MC.PA', maureletprom: 'MAU.PA', m6: 'MMT.PA', ovh: 'OVH.PA', fdj: 'FDJU.PA', cw8: 'CW8.PA', wpea: 'WPEA.PA' };
// des sigles qui veulent dire autre chose au milieu d'une phrase : « j'ai vu », un prof de SES, le prix spot, les BB de Bollinger… Seuls, ou derrière « action », ce sont des actifs. FAUX : le premier mot d'un nom, que l'on dit pour tout autre chose (« super ! »)
const MUETS = new Set('vu ses bb tri fr ac get dim mf nok spot shop app nu bol'.split(' ')), FAUX = new Set(['super', 'hugo', 'strategy']);
let index = null;
function indexer() {
  const l = lignesDuCatalogue(); if (!reel.oui || !l) return null; if (index?.l === l) return index;
  const noms = new Map(), sigles = new Map(), premiers = new Map(), parSymbole = new Map();
  for (const x of l) { const s = x.symbol; parSymbole.set(s, x); if (!noms.has(net(x.nom))) noms.set(net(x.nom), x); for (const k of [net(s), net(s.replace(/(-USD|=[FX]|\.[A-Z]+)$/, ''))]) if (!sigles.has(k) || (x.classe !== 'crypto' && !/\./.test(s) && /\./.test(sigles.get(k).symbol))) sigles.set(k, x); const m = net(x.nom.split(/[\s/(&-]+/)[0]); if (m.length > 3 && !FAUX.has(m)) premiers.set(m, premiers.has(m) ? null : x);
    const p = /^([A-Z]{3}[A-Z]{3})=X$/.exec(s)?.[1] || (x.classe === 'crypto' && s.replace(/-USD$/, '')); if (p) for (const k of x.classe === 'crypto' ? ['usd', 'usdt', 'eur'] : ['']) if (!noms.has(net(p + k))) noms.set(net(p + k), x); } // « audusd », « ethusdt » : la paire écrite en entier
  sigles.delete('cac'); // un fonds porte ce code ; « CAC », c'est l'indice
  index = { l, noms, sigles, premiers, parSymbole }; return index;
}
const viaIndex = (I, t, sigle) => { const n = net(t); if (!n) return null; const d = DOUBLES[n] && I.parSymbole.get(DOUBLES[n]); return d || I.noms.get(n) || I.premiers.get(n) || (sigle && (n.length > 5 || !/\s/.test(t)) && I.sigles.get(n)) || null; };
/** L'actif que désignent ces lettres, telles qu'on les voit à l'écran (« aapl », « googl », « ^GDAXI »), ou null. */
export const parLettres = (t) => { const I = indexer(), x = I && (I.parSymbole.get(t) || I.sigles.get(net(t))); return x ? ranger(x) : null; };
// des mots de tous les jours qui sont aussi des sigles (« le », le bœuf ; « ma », Mastercard ; « en », Bouygues ; « bas », BASF) : au milieu d'une phrase, en minuscules, ce sont des mots
const OUTILS = new Set('le la les un une du de des en au aux et ou a sur sous ma mon mes ta ton tes sa son ses ce ces cet cette ca me te se si ne pas par pour avec chez dans est sont il elle ils elles y qui que quoi bas haut net'.split(' '));
// la seconde monnaie d'une paire s'y lit à l'envers : quand dollar/yen monte, le yen baisse. [ses mots, ceux de la première, son nom, face à quoi]
const DOLLAR = /\bdollars?\b(?! canadiens?)|\busd\b/, SECONDES = { eurusd: [/\bdollars?\b|\busd\b|\bbillet vert\b/, /\beuros?\b|\beur\b/, 'le dollar', 'à l’euro'], usdjpy: [/\byens?\b|\bjpy\b/, DOLLAR, 'le yen', 'au dollar'], usdchf: [/\bfrancs?\b|\bchf\b/, DOLLAR, 'le franc suisse', 'au dollar'], 'USDCAD=X': [/\bcanadiens?\b|\bcad\b/, DOLLAR, 'le dollar canadien', 'au dollar américain'] };
/** La monnaie que l'on a nommée, si elle se lit à l'envers dans le prix de cet actif : { nom : « le yen », face : « au dollar » }, ou null. */
export function aLEnvers(a, question) { const s = SECONDES[a?.id], t = s && lire(question).replace(/\d[\d\s.,]*(?:dollars?|usd)\b/g, ' '); return s && s[0].test(t) && !s[1].test(t) ? { nom: s[2], face: s[3] } : null; }
export const direEnvers = (e) => `${e.nom[0].toUpperCase()}${e.nom.slice(1)} se lit face ${e.face}, à l’envers : quand l’un monte, l’autre baisse.`;
const PAIRE = /\b(euro|dollar|livre|yen|franc)s? (?:face (?:au |[àa] la |[àa] l')|contre (?:le |la |l')?|vs\.? )(euro|dollar|livre|yen|franc)/gi; // « le dollar face au yen » : une seule paire
const BARRE = /\b([a-z]{3,4}) ?\/ ?(usdt?|eur|gbp|jpy|chf|cad|aud|nzd)\b/gi; // « EUR/USD », « btc/usd » : un seul nom
/** Les actifs nommés, dans l'ordre, et les mots qui restent. sec : une commande de qui trade déjà ; « on », « now » ou « or » y sont des sigles. */
export function actifsNommes(question, sec = false, apres = false) {
  const brut = question.replace(/[’ʼ‘`´]/g, "'").replace(PAIRE, '$1 $2').replace(BARRE, '$1$2').replace(/[?!;:«»"()]/g, ' ').replace(/[.,](?=\s|$)/g, ' ').split(/\s+/).filter(Boolean), mots = brut.map(lire), I = indexer(), actifs = [], reste = [], seul = mots.filter((m) => !/^(?:[-+]?[\d.,]+[k%]?|a|de|du|des|d'|le|la|les|sur|mon|ma|mes|moi|action|actions|aucun|sans|svp|stp|sous|en)$/.test(m)).length === 1; // un mot seul derrière un ordre (« stop or 3000 », « montre-moi orange ») est forcément l'actif
  for (let i = 0; i < mots.length;) {
    let pris = 0; for (let n = Math.min(4, mots.length - i); n && !pris; n--) {
      const nu = mots.slice(i, i + n).join(' '), t = nu.replace(/^(?:[dl]|qu)'/, ''), vrai = brut.slice(i, i + n).join(' ').replace(/^(?:[dlDL]|qu)['’]/, ''), article = nu !== t || /^(du|de|des|la|le|les|en|sur|action|actions|mon|mes|ma)$/.test(mots[i - 1] || ''); if (t.length < (sec ? 1 : 2) || /^\d+$/.test(net(t))) continue;
      const commun = n === 1 && COMMUNS.has(t), crie = /^[A-Z][A-Z0-9.=^-]+$/.test(vrai) && question !== question.toUpperCase(); let a = null; if (n === 1 && mots.length > 1 && !crie && OUTILS.has(t)) continue; if (n === 1 && I && MUETS.has(t) && mots.length > 1 && !(apres && seul) && !/^(action|actions|titre|valeur)$/.test(mots[i - 1] || '')) continue;
      const table = parNom(n === 1 && !sec && crie ? vrai : t) || parNom(t); if (table && (sec || !DE_LA_TABLE.has(t) || article || mots.length === 1 || (apres && seul)) && (table.id !== 'argent' || sec || (mots.length > 1 && duMetal(lire(question))))) a = table;
      if (!a && I && (sec || !commun || crie || /^(action|actions|titre|valeur)$/.test(mots[i - 1] || '') || ((i || apres) && /^[A-Z]/.test(vrai)) || (apres && seul))) { const x = viaIndex(I, t, sec || crie); if (x) a = ranger(x); }
      if (!a && I && commun && !DE_LA_TABLE.has(t) && (article || mots.length === 1)) { const x = viaIndex(I, t); if (x && (x.classe === 'matiere' || (mots.length === 1 && (DOUBLES[net(t)] || I.noms.has(net(t)))))) a = ranger(x); } // une matière première porte le nom de la chose même : « cuivre », « le prix du sucre » ; et un mot seul, écrit comme le nom, c'est lui : « orange »
      if (a) { if (!actifs.includes(a)) actifs.push(a); pris = n; }
    }
    if (pris) i += pris; else { reste.push(mots[i]); i++; }
  }
  return { actifs, reste: reste.join(' ') };
}

/** Les mots l sans ceux que r reconnaît, à leur place dans la phrase ; null s'il n'y en a pas. r se lit sur les mots mis au clair, une espace entre eux : ( |^)(...). */
export function sansMots(l, r) { const q = l.map(auClair).join(' '), m = q.match(r); if (!m) return null; const i = q.slice(0, m.index + m[1].length).split(' ').length - 1; return [...l.slice(0, i), ...l.slice(i + m[0].trim().split(' ').length)]; }
/** Un mot sans accent, sans faute de frappe : il reste un seul mot. */
export const auClair = (m) => { const q = lire(m), x = enClair(q); return x.includes(' ') ? q : x; };
/** « tesla va agrandir son usine » : [le même texte, où l'actif retrouve son nom ; combien de mots le précèdent], ou null. Un nom qui est aussi un mot de tous les jours (« l'or », « total ») reste tel quel. */
export function enNomPropre(t) {
  const l = t.split(/\s+/).filter(Boolean);
  for (let i = 0; i < l.length; i++) for (let n = Math.min(4, l.length - i); n; n--) {
    const [, de = '', nu, fin] = l.slice(i, i + n).join(' ').replace(/[’ʼ‘`´]/g, "'").match(/^([ld]')?(.*?)([,.;:!?»"]*)$/i); if (!nu || (n === 1 && COMMUNS.has(lire(nu)) && !/^[A-Z]/.test(nu))) continue;
    const { actifs, reste } = actifsNommes(nu, false, true); if (actifs.length === 1 && !reste) return [[...l.slice(0, i), de + actifs[0].n + fin, ...l.slice(i + n)].join(' '), i];
  }
  return null;
}

/* ---------- hésiter entre deux ---------- */
const PETITS = /^(?:(?:le|la|les|l'|du|de|des|d'|une?|actions?)\s*)*$/, AUTRE_LIEN = /\b(?:liens?|rapports?|relations?|correl\w*|convert\w*|conversion|echang\w*)\b/, PAS_UN_CHOIX = /^(?:pourquoi|pk|quand|a quelle heure|combien)\b/;
// le nom qui commence ces mots, ou qui les finit
function unNom(mots, fin) { for (let n = Math.min(4, mots.length); n; n--) { const t = (fin ? mots.slice(-n) : mots.slice(0, n)).join(' '), r = actifsNommes(t, /^(?:de )?(?:l')?argent$/i.test(t), true); if (r.actifs.length === 1 && PETITS.test(r.reste)) return r.actifs[0]; } return null; }
/** « or ou btc ? », « le mieux entre Apple et Nvidia », « la différence entre l'or et le bitcoin » : les actifs entre lesquels on hésite, ou null. */
export function hesite(question) {
  const t = question.replace(/[’ʼ‘`´]/g, "'").replace(/[?!;:«»"()]+|\.(?=\s|$)/g, ' ').trim(), q = lire(t), e = t.search(/\bentre\s/i); if (AUTRE_LIEN.test(q) || PAS_UN_CHOIX.test(q) || (e < 0 && !/\sou\s/i.test(t))) return null;
  const l = []; for (const p of t.slice(e < 0 ? 0 : e + 6).split(e < 0 ? /\s*,\s*(?:ou\s+)?|\s+ou\s+/i : /\s*,\s*(?:(?:et|ou)\s+)?|\s+(?:et|ou)\s+/i)) { const a = unNom(p.split(/\s+/).filter(Boolean), !l.length); if (a) { if (!l.includes(a)) l.push(a); } else if (l.length > 1) break; else l.length = 0; }
  // « gagner plus ou de l'argent » : l'argent n'est le métal qu'à côté d'un autre
  return l.length > 1 && !(l.some((a) => a.id === 'argent') && !l.some((a) => a.id !== 'argent' && a.monde === 'or')) ? l.slice(0, 4) : null;
}

/* ---------- reconnaître un prix ---------- */
/** « 3 700 », « 1,085 », « 62k », « -5 % » : { v } ou { pour } en %, ou null */
export function prixEcrit(t) {
  const m = t.replace(/[\u202f\u00a0]/g, ' ').match(/([-−+]?)\s?(\d{1,3}(?: \d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s?(k\b|%|pour cent)?/); if (!m) return null; const v = +m[2].replace(/ /g, '').replace(',', '.'); if (!(v > 0)) return null;
  return m[3] && m[3] !== 'k' ? { pour: (m[1] && m[1] !== '+' ? -1 : 1) * v, signe: !!m[1] } : { v: m[3] === 'k' ? v * 1000 : v };
}
// « 3,700 » pour un actif à 3 512 : la virgule y sépare les milliers, à l'américaine
export const enPrix = (a, x, sens) => { if (!x || !a.prix) return x?.v || null; const p = x.v ?? a.prix * (1 + (x.signe || !sens ? x.pour : sens * x.pour) / 100), k = p < a.prix / 200 ? p * 1000 : p; return +k.toFixed(Math.max(a.dec, 2)); };

/* ---------- comprendre le geste ---------- */
const VOULOIR = "(?:s'il (?:te|vous) plait,? )?(?:nord,? )?(?:(?:est-ce que )?(?:je (?:veux|voudrais|souhaite|peux)|j'aimerais|tu peux|vous pouvez|peux-tu|pouvez-vous|on peut|pourrais-tu|pourriez-vous)(?: bien)? )?(?:me |m')?", R = (s) => new RegExp('^' + VOULOIR + s);
const G = {
  alerte: R("(?:(?:cree[rz]?|creer|mets?|mettre|mettez|pose[rz]?|ajoute[rz]?|fais|faire|faites|programme[rz]?|place[rz]?|avoir|nouvelle|regle[rz]?)(?:[ -]moi)? )?(?:une? |mon |ma |des )?(?:nouvelle )?alertes?\\b(?! (?:c'est|ca|marche|fonctionne|sert))"), previens: R("(?:previens|prevenez|avertis|avertissez|alerte[zr]?|prevenir|avertir|etre (?:prevenue?|alertee?|averti))(?:[ -](?:moi|nous))?\\b"),
  stop: R("(?:(?:mets?|mettre|mettez|pose[rz]?|place[rz]?|change[rz]?|deplace[rz]?|modifie[rz]?|remonte[rz]?|baisse[rz]?|descends?|ajoute[rz]?|regle[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?)(?:[ -]moi)? )?(?:le |un |mon |mes |son )?(stops?|stop-loss|sl|objectifs?|obj|but|tp|cible)\\b"),
  comparer: R('(?:comparer?z?|comparez|compare|vs)(?:[ -]moi)?\\b'), positions: /^(?:(?:montre[rz]?|affiche[rz]?|voir|ouvre|donne[rz]?|liste[rz]?|je veux voir|ou (?:en )?(?:est|sont)|comment (?:va|vont)|ou j'en suis|quelles sont|quelle est)(?:[ -]moi)? )?(?:mes |les |mon |ma |vos )?(?:positions?|lignes?|actifs?|achats|portefeuille|pos|ptf)$/,
  alertes: /^(?:(?:montre[rz]?|affiche[rz]?|voir|donne[rz]?|liste[rz]?|je veux voir|ou sont|quelles sont)(?:[ -]moi)? )?(?:mes |les )?alertes$/, suivre: R("(?:suivre|suis|suivez|surveille[rz]?|ajoute[rz]? (?=.*\\b(?:suivis?|favoris?|liste)\\b))\\b"), lacher: R("(?:ne plus suivre|arrete[rz]? de suivre|ne suis plus|(?:retire|enleve|ote)[rz]? (?=.*\\b(?:suivis?|favoris?|liste)\\b))"),
  // « j'achète apple », « je prends 100 € de bitcoin », « mets 50 euros sur l'or », « je veux miser sur Apple » : ce sont des achats
  acheter: R("(?:(?:j'|je )?(?:achete[rz]?|acheter|achat|prends|prendre|buy|long)(?:[ -]moi)?\\b|(?:j'|je )?(?:mets?|mettre|mettez|investis|investir|place[rz]?|mise[rz]?)(?:[ -]moi)? \\d[\\d ]*(?:[€$]|euros?|dollars?|balles)? ?(?:sur|dans|en|de)\\b|(?:(?:j'|je )(?:investis|mise|parie)|(?<=(?:veux|voudrais|souhaite|aimerais)(?: bien)? )(?:investir|miser|parier)) (?:sur|dans|en)\\b)"), vendre: R("(?:je )?(?:vends?|vendre|vendez|revends?|revendre|vente|ferme[rz]?|cloture[rz]?|solde[rz]?|sell)(?:[ -]moi)?\\b"), ouvrir: R("(?:ouvre|ouvrir|ouvrez|va sur|aller sur|allez sur)\\b"),
  montrer: R("(?:montre[rz]?|affiche[rz]?|voir|donne[rz]?|regarde[rz]?|dis|c'est (?:combien|quoi le prix)|combien (?:vaut|coute|ca vaut|ca coute|est|cote)|(?:quel|quelle) (?:est|et|sont) (?:le|la|les)?|ou en est|comment (?:va|vont|se porte(?:nt)?)|prix|cours|cotation|cote|graphique|courbe|valeur|chiffres?|fiche|infos?|rsi|atr|mm ?50|mm ?200|volume|volatilite|plus (?:haut|bas))(?:[ -]moi)?\\b"),
};
const DOUTE = /^(pourquoi|comment|quand|c'est quoi|qu'est-ce|a quoi|faut-il|dois-je|est-ce (?:que je dois|le moment|bien|risque)|explique|que se passe|qui)\b/, VIDE = /^(?:(?:le|la|les|l'|du|de|d'|des|un|une|en|au|aux|a|et|sur|pour|mon|mes|ma|vs|contre|avec|ou|moi|prix|cours|valeur|cotation|cote|graphique|courbe|page|fiche|chiffres?|action|actions|actif|maintenant|aujourd'hui|s'il|te|vous|plait|svp|stp|suivis?|favoris?|liste|euros?|dollars?|usd|eur|pts|points?|vaut|coute|combien|est|si|passe|depasse|descend|monte|sous|dessous|dessus|au-dessus|en-dessous|rsi|atr|mm|mm50|mm200|volume|quel|quelle|il|elle|ca)\s?)*$/;
// la part que l'on veut vendre, telle qu'on la dit : [nombre, bouton, ce qui est dit après] ; 0 : une partie, sans dire laquelle
const PARTS = [[/\b(?:trois|3) quarts?\b|\b3\/4\b/, .75, '75\u202f%', '75\u202f% vendus'], [/\bmoitie\b|\b1\/2\b/, .5, 'La moitié', 'La moitié est vendue'], [/\bquart\b|\b1\/4\b/, .25, 'Un quart', 'Un quart est vendu'], [/\btiers\b|\b1\/3\b/, 1 / 3, 'Un tiers', 'Un tiers est vendu']], MORCEAU = /\b(?:partie|bout|morceau|peu|partiel\w*)\b/;
function partDite(t, x, enEuros) {
  const p = PARTS.find(([r]) => r.test(t)); if (p) return p.slice(1); const n = x?.pour && Math.abs(x.pour);
  if (n > 0 && n < 100) return [n / 100, `${String(+n.toFixed(2)).replace('.', ',')}\u202f%`, `${String(+n.toFixed(2)).replace('.', ',')}\u202f% vendus`];
  return x?.v && enEuros ? { euros: x.v } : MORCEAU.test(t) ? [0] : null;
}
// la somme d'un achat, telle qu'on l'écrit : des euros (« 100 € », « 50 balles », « 250 »), des dollars, ou un nombre de titres (« 2 actions », « 0,01 bitcoin »)
function sommeDite(t, x) {
  if (!x?.v) return null; const milliers = t.match(/\b\d{1,3}(?:\.\d{3})+\b/), v = milliers ? +milliers[0].replace(/\./g, '') : x.v;
  if (/\d\s?k?\s?(?:€|euros?\b|eur\b|balles\b)/i.test(t)) return { euros: v }; if (/\$|\bdollars?\b|\busd\b/i.test(t)) return { dollars: v }; return v < 10 || /\b(?:actions?|titres?|parts?)\b/i.test(t) ? { titres: x.v } : { euros: v };
}
// ce qui s'est passé se raconte, cela ne se commande pas : « mon stop a sauté », « l'alerte n'a pas sonné »
const RECIT = /\b(a|ont|est|sont|etait|s'est|n'a|n'ont) (\w+ ){0,2}(saute\w*|touche\w*|declenche\w*|partie?s?|repartie?s?|sonne\w*|marche\w*|ete|perdue?s?|disparu\w*)\b|\b(pourquoi|expres|chaque fois|sert|servent)\b/;
// sans actif nommé, il ne reste que des mots d'appoint : « change mon stop », « une alerte sur ma ligne »
const sansPlus = (mots) => VIDE.test(mots.replace(/\b(lignes?|positions?|achats?|toutes?|tous|actifs?|ici|la|dernier|derniere|d'hier|hier|nouvelle|autre|cette|ce|ces|loss|profit)\b/g, ' ').replace(/\s+/g, ' ').trim());
const nue = (t) => t.replace(/[-+−]?\d[\d ]*(?:[.,]\d+)?\s?(?:k\b|%|€|\$|£)?/g, ' ').replace(/[€$£]/g, ' ').replace(/\s+/g, ' ').trim();
// « apple ce matin », « le bitcoin en ce moment », « ça donne quoi, tesla » : le moment où l'on demande n'ajoute rien au nom. « hier », « cette semaine » : on dira aussi ce que le prix a fait depuis
const M = (s) => new RegExp(`(^| )(?:${s})(?= |$)`), MOMENTS = M("ce (?:matin|midi|soir)|cet apres-midi|cette nuit|en ce moment|en direct|en bourse|tout de suite|actuellement|du (?:jour|moment)|(?:ca|il|elle) (?:donne|dit|fait) quoi|(?:que|qu'est-ce que) fait|(?:(?:ca|il|elle) )?(?:baisse|monte|grimpe|chute|descend|bouge|recule|plonge)");
const DEPUIS = [['hier', M('(?:depuis )?hier(?: soir)?')], ['s', M('(?:sur|en|depuis) (?:une|1|la) semaine|cette semaine|(?:sur|en|ces) (?:7|sept) (?:derniers )?jours')], ['m', M('(?:sur|en|depuis) (?:un|1|le) mois|ce mois(?:-ci| ci)?|(?:sur|en|ces) (?:30|trente) (?:derniers )?jours')], ['t', M('(?:sur|en|depuis|ces) (?:trois|3) (?:derniers )?mois|ce trimestre')], ['a', M("(?:sur|en|depuis) (?:un|1) an|sur l'annee|cette annee")]];
/** { texte, depuis } : la phrase sans le moment ni la durée ; null si elle n'en dit rien. */
function sansMoment(texte) {
  let l = texte.replace(/[?!;:«»"(),…]+|\.(?=\s|$)/g, ' ').split(/\s+/).filter(Boolean), depuis = null; const n = l.length; for (const [d, r] of DEPUIS) { const m = sansMots(l, r); if (m) { l = m; depuis = d; break; } }
  for (let m; (m = sansMots(l, MOMENTS));) l = m; return l.length < n ? { texte: l.join(' '), depuis } : null;
}
// « ma position Apple », « combien j'ai sur l'or ? », « est-ce que j'ai du Tesla ? » : ce que l'on a, sur un seul actif
const SIENNE = [
  /^(?:(?:montre|affiche|voir|donne|dis|ou en (?:est|sont)|comment (?:va|vont)|quel(?:le)? est|combien vaut|et)(?:[ -]moi)? )?(?:(?:le |la |l')?(?:etat|valeur|resultat|bilan|point) (?:de |sur )?)?(?:(?:ma|mon|mes) (?:positions?|lignes?|mises?|placements?|investissements?|parts?|titres?|actions?|achats?|shorts?|longs?|ventes?(?: a decouvert)?)|(?:la )?(?:position|ligne|pos)) (?:(?:sur|de|du|des|en|dans) )?/,
  /^(?:est-ce que )?(?:combien |qu'est-ce que )(?:est-ce que )?(?:j'ai|ai-je|je possede|je detiens)(?: deja| encore)?(?: place| mis| investi| achete)? (?:(?:sur|de|du|des|en|dans) )?/,
  /^(?:est-ce que )?(?:j'ai|ai-je|je possede|je detiens)(?: deja| encore)?(?: combien| quoi| une position| une ligne| achete| investi)? (?:(?:sur|de|du|des|en|dans) )?/,
];
function sienne(question, clair) {
  const l = question.replace(/[?!.\s]+$/, '').trim().split(/\s+/), L = clair.split(' '), mots = l.length === L.length ? l : L;
  for (const r of SIENNE) { const m = clair.match(r); if (!m) continue; const { actifs, reste } = actifsNommes(mots.slice(m[0].trim().split(' ').length).join(' '), false, true); if (actifs.length === 1 && PETITS.test(reste)) return actifs; } return null;
}
// « long btc 1000 stop 3 % », « achète nvda, stop 130 et objectif 160 » : les sorties dites avec l'ordre partent dans le ticket
const DITES = /(?:^|[\s,])(?:(?:et|avec|puis|un|une|mon|le)\s+)*(stop(?:[- ]loss)?|sl|objectif|obj|tp|but|cible)\s*(?:(?:a|à|de|=|:)\s*)?([-−]?\d[\d\u202f\u00a0 ]*(?:[.,]\d+)?\s?(?:k\b|%|pour cent|€|\$|euros?\b|dollars?\b)?)/gi;
// un indicateur n'est pas un prix : « alerte rsi btc 30 ». Son seuil est le nombre écrit après son nom
const INDICE = /\b(rsi|macd|stoch\w*|adx|atr|bollinger|bandes|mm ?\d{2,3}|moyennes? (?:mobiles? )?(?:de |a |des )?\d+(?: jours?)?|moyennes? mobiles?|volumes?|volatilite|scores?|croisements?|croix|fibo\w*|divergences?)\b/;
// « acheter lvmh si ça descend à 350 », « acheter 500 nvda limite 140 », « acheter nvda à 140 » : un prix que l'on attend. Un seul « à », sans condition, peut aussi annoncer une somme (« acheter du bitcoin à 100 € ») : nu
const CONDITION = /\b(?:si|quand|des que|lorsqu?e?|une fois|limite|limit|seulement|cassure|casse|franchi\w*|touche\w*|atteint|revient|redescend\w*|repasse\w*|retombe\w*)\b/;
function attendu(reste, question, sens) {
  if (INDICE.test(reste)) return null; const c = reste.search(CONDITION), m = c < 0 && reste.match(/(?:^| )a (\d[^a-z%]*(?:euros?|dollars?|k)?)$/), apres = c < 0 ? m && m[1] : reste.slice(c), x = apres && !/\d ?h\b/.test(apres) && prixEcrit(apres); if (!x || (c < 0 && !x.v)) return null;
  const debut = reste.slice(0, c < 0 ? m.index : c), y = prixEcrit(debut), casse = /\b(?:cass\w*|franchi\w*)\b/.test(apres);
  return { x, nu: c < 0, casse, sens: sens || (/\b(?:revient|re(?:descend|tombe)\w*|limite?)\b/.test(apres) ? -1 : 0), somme: y?.v ? (y.v < 100 && !/\d\s?(?:€|euros?\b)[^\d]*\d/i.test(question) ? { titres: y.v } : sommeDite(debut, y)) : null, siSomme: c < 0 ? sommeDite(question, x) : null };
}
/** { geste, actifs, depuis (« hier », « cette semaine »), x (le prix écrit), quoi ('stop' | 'but'), sens, oter, part (de ce que l'on vend), somme (de ce que l'on achète) } ou null. sec : qui trade déjà ; un nom suffit. */
export function entendre(question, sec = false) {
  const dites = {}, nette = question.replace(DITES, (_, quoi, n) => { dites[/^s/i.test(quoi) ? 'stop' : 'but'] = prixEcrit(n); return ' '; }).trim(); if ((dites.stop || dites.but) && G.acheter.test(enClair(lire(nette)))) { const o = entendre(nette, sec); return o?.geste === 'acheter' ? { ...o, ...dites } : o; }
  const q = lire(question).replace(/[?!.\s]+$/, ''), clair = enClair(q); if (!q) return null; if (G.positions.test(clair)) return { geste: 'positions' }; if (G.alertes.test(clair)) return { geste: 'alertes' };
  if (sec) { if (/^(aide|help|\?|commandes?)$/.test(q)) return { geste: 'aide' }; if (/^(efface[rz]?|clear|vider?|nettoie)$/.test(q)) return { geste: 'effacer' }; if (/^(?:(?:ma|mes|la|voir|montre[rz]?(?:[ -]moi)?) )*(?:suivis?|liste(?: de suivis?)?|watch ?-?list|favoris)$/.test(q)) return { geste: 'suivis' }; }
  const les = sienne(question, clair); if (les) return { geste: 'ligne', actifs: les };
  const choix = !G.alerte.test(clair) && !G.previens.test(clair) && !G.stop.test(clair) && hesite(question); if (choix) return { geste: 'comparer', actifs: choix, lequel: !/\bdiff/.test(q) };
  if (DOUTE.test(clair) && !/^comment (?:va|vont|se porte(?:nt)?) /.test(clair)) return null;
  const k = ['alerte', 'previens', 'stop', 'comparer', 'lacher', 'suivre', 'acheter', 'vendre', 'ouvrir', 'montrer'].find((x) => G[x].test(clair)), sansVerbe = k ? question.replace(/[’ʼ‘`´]/g, "'").replace(/[?!.\s]+$/, '') : question, court = q.split(' ').length;
  // le verbe s'enlève du texte d'origine, pour garder ses majuscules
  let texte = sansVerbe; if (k) { const n = clair.match(G[k])[0].split(' ').filter(Boolean).length; texte = sansVerbe.trim().split(/\s+/).slice(n).join(' '); }
  const la = !k || k === 'montrer' ? sansMoment(texte) : null; if (la) texte = la.texte; const depuis = la?.depuis ? { depuis: la.depuis } : {};
  const { actifs, reste } = actifsNommes(texte.replace(/(\d)\s?[€$£]/g, '$1'), sec && court < 9, !!(k || la)), x = prixEcrit(reste), mots = nue(reste);
  const sens = /\b(sous|dessous|en-dessous|descend\w*|baisse\w*|passe sous|tombe\w*|moins de|<|perd\w*)\b/.test(mots) || /</.test(reste) ? -1 : /\b(au-dessus|dessus|depasse\w*|monte\w*|atteint|plus de|gagne\w*)\b/.test(mots) || />/.test(reste) ? 1 : 0, a = actifs[0];
  if (!k) { if (!a) return null; if (actifs.length > 1 && (/\bvs\b|\bcontre\b/.test(q) || (/\bet\b/.test(mots) && PETITS.test(mots.replace(/\bet\b/g, ' ').trim())) || (sec && PETITS.test(mots)))) return { geste: 'comparer', actifs: actifs.slice(0, 4) }; return VIDE.test(mots) && actifs.length === 1 && !x ? { geste: 'montrer', actifs, ...depuis } : null; }
  if (['alerte', 'previens', 'stop'].includes(k) && (RECIT.test(clair) || (!a && !sansPlus(mots)))) return null;
  if (k === 'alerte' || k === 'previens') return a ? INDICE.test(mots + ' ' + reste) ? { geste: 'indicateur', actifs, sens, de: reste.match(INDICE)?.[1] || mots.match(INDICE)[1], seuil: prixEcrit(reste.replace(INDICE, ' ').replace(/\b14\b/, ' '))?.v || null } : { geste: 'alerte', actifs, x, sens } : sec ? { geste: 'usage', de: 'alerte' } : null;
  if (k === 'stop') { const quoi = /^s/.test(clair.match(G.stop)[1]) ? 'stop' : 'but', oter = /\b(enleve|retire|supprime)[rz]?\b/.test(clair) || /\b(aucun|sans|rien|0)\b/.test(reste); return a ? { geste: 'sorties', actifs, x, quoi, oter } : sec ? { geste: 'usage', de: quoi } : /\b(change|deplace|modifie|remonte|descend|regle|mon|mes)/.test(clair) ? { geste: 'sorties', actifs: [], quoi } : null; }
  if (k === 'comparer') return actifs.length > 1 ? { geste: 'comparer', actifs: actifs.slice(0, 4) } : sec ? { geste: 'usage', de: 'comparer' } : null;
  if (a && (k === 'acheter' || k === 'vendre')) { const w = attendu(reste, question, sens); if (w) return { geste: 'attendre', actifs, vend: k === 'vendre', ...w }; }
  const part = k === 'vendre' ? partDite(reste, x, /\d\s?(?:€|euros?\b|balles\b)/i.test(question)) : null, sansPart = mots.replace(/\b(tout|toute|ma|ligne|position|moitie|trois|quarts?|tiers|parties?|bout|morceau|peu|partiel\w*|que|seulement|juste|balles)\b|\//g, ' ').replace(/\s+/g, ' ').trim();
  if (!a) return k === 'vendre' && VIDE.test(sansPart) && court < (part ? 7 : 4) ? { geste: 'vendre', actifs: [], part, tout: /\btout/.test(reste) } : null;
  if (k === 'montrer' && !(VIDE.test(mots) && !x)) return null; if (k === 'acheter' && !VIDE.test(mots.replace(/\b(fictifs?|virtuels?|pour|une?|peu|titres?|parts?|balles|hausse)\b/g, '').replace(/\s+/g, ' ').trim())) return null; if (k === 'vendre') return VIDE.test(sansPart) ? { geste: k, actifs, x, part } : null; if (k === 'suivre' && !VIDE.test(mots.replace(/\b(prix|a|mes)\b/g, '').trim())) return null;
  // « mets 50 € sur l'or » : la somme est prise dans le geste lui-même
  return k === 'acheter' ? { geste: k, actifs, x, somme: sommeDite(question, x || prixEcrit(clair.match(G.acheter)[0])) } : { geste: k, actifs, x, ...depuis };
}
