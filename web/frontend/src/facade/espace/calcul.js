// Les petits calculs que l'on demande à Nord : « perdu 30 %, combien pour remonter ? », « 1 000 € d'Apple, ça fait combien d'actions ? ».
// Ici, on lit la demande, et rien d'autre : tout doit être écrit. Il manque un nombre, un nom, ou il reste trop de mots inconnus : la phrase suit son chemin habituel (parler.js).
// Les phrases, et les calculs eux-mêmes, sont dans calcul-dit.js. Rien à importer : Node lit ce fichier seul (essais/calculs.mjs).

/* ---------- les nombres d'une phrase déjà mise au clair (minuscules, sans accents) ---------- */
const EN_LETTRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100, mille: 1000 };
const COMPTES = 'pertes?|trades? (?:perdants?|rates?)|perdants?|defaites?|echecs?|fois|ans?|annees?|mois|semaines?|jours?|euros?|dollars?|balles|actions?|titres?|parts?|onces?|barils?|bitcoins?|btc|ethereums?|eth|%|pour ?cents?|mille';
// les noms qui portent un nombre : il ne compte rien. « CAC 40 », « S&P 500 »
const NOMS_CHIFFRES = [[/\bcac ?40\b/g, 'cac'], [/\bs ?(?:&|et|and|n) ?p(?: ?500)?\b|\bsp ?500\b/g, 'sp500'], [/\bnasdaq[ -]?100\b/g, 'nasdaq'], [/\bdax ?40\b/g, 'dax'], [/\bftse ?100\b/g, 'ftse'], [/\b(?:euro ?)?stoxx ?50\b/g, 'eurostoxx'], [/\bnikkei ?225\b/g, 'nikkei'], [/\bdow ?30\b/g, 'dow jones']];
const UNITES = [
  ['%', /^ ?(?:%|pour ?cents?\b|pct\b|p\.c\.)/], ['€', /^ ?(?:€|euros?\b(?! ?\/)|eur\b(?! ?\/)|balles\b|e\b)/], ['$', /^ ?(?:\$|dollars?\b|usd\b)/],
  ['an', /^ ?(?:ans?|annees?)\b/], ['mois', /^ ?mois\b/], ['semaine', /^ ?(?:semaines?|sem)\b/], ['jour', /^ ?(?:jours?|seances?)\b/],
  ['perte', /^ ?(?:pertes?|trades? (?:perdants?|rates?)|perdants?|defaites?|echecs?)\b/], ['fois', /^ ?fois\b/], ['titre', /^ ?(?:actions?|titres?|parts?|onces?|barils?)\b/],
];
const MOIS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';
/** La phrase prête à compter : les noms sans leur nombre, « dix pertes » en chiffres, « 10 mille » en 10000. */
export const preparer = (q) => NOMS_CHIFFRES.reduce((t, [r, x]) => t.replace(r, x), q).replace(/[−–]/g, '-').replace(new RegExp(`\\b(${Object.keys(EN_LETTRES).join('|')})(?= (?:${COMPTES})(?![a-z]))`, 'g'), (m) => EN_LETTRES[m]).replace(/\b(\d+) mille\b/g, '$1000').replace(/\s+/g, ' ').trim();
/** Chaque nombre : { v, u (l'unité, '' s'il n'en a pas, 'date' pour une année), moins, i, fin }. */
export function nombres(q) {
  const l = [];
  for (const m of q.matchAll(/(\d{1,3}(?: \d{3})+(?:,\d+)?|\d{1,3}(?:\.\d{3})+(?= ?(?:€|euros?|eur\b))|\d+(?:[.,]\d+)?)(k\b)?/g)) {
    const avant = q.slice(0, m.index), apres = q.slice(m.index + m[0].length); if (/[a-z]$/.test(avant) && !/(?:^|[^a-z])x$/.test(avant)) continue; // « mm200 », « v2 » : un nom
    let v = /^\d{1,3}(?:\.\d{3})+$/.test(m[1]) && /^ ?(?:€|euros?|eur\b)/.test(apres) ? +m[1].replace(/\./g, '') : +m[1].replace(/ /g, '').replace(',', '.'); if (m[2]) v *= 1000;
    const u = UNITES.find(([, r]) => r.test(apres)), date = !u && /^\d{4}$/.test(m[1]) && v >= 1990 && v <= 2100 && new RegExp(`(?:^| )(?:en|depuis|debut|fin|annee|${MOIS}) $`).test(avant);
    l.push({ v, u: date ? 'date' : /(?:^|[^a-z])x$/.test(avant) ? 'x' : u ? u[0] : '', moins: /(?:^|[\s(:])- ?$/.test(avant), plus: /\+ ?$/.test(avant), i: m.index, fin: m.index + m[0].length + (u ? apres.match(u[1])[0].length : 0) });
  }
  return l;
}

/* ---------- les mots d'un calcul : ce qui reste, une fois ôtés, nomme un actif ---------- */
const BANALS = new Set(`a ai aie ait alors annee annees apres as au aujourd'hui aurai aurais aurait aux avais avait avec avoir bah ben bien bonjour bon c c'est ca calcul calcule calculer capital ce cela cent centimes cette chaque chez combien comment compte coup courtier cours cout coute coutent couter couterait d dans de debut demi demie depuis des detiens deux dire dis disons dois doit donc donne donnent donnerait donneraient du dure en encore engage ensuite entier entiere entree entrer environ est et etais etait etre eu euro euros exactement fait faire faisait faudrait faut ferai ferais ferait feraient ferme font frais hausse hier hypothese il ils investi investir investis investissais investissement invest j j'achete j'acheterais j'ai j'aurais j'avais j'en j'investis j'investissais je jour jours juste justement l la là le les leur lot lots ma maintenant mais max maximum me mes met mets mettre mettais mini minimum mis mise mises mois moins moment mon monnaie montant moyenne n ne net nombre nord on ou oublie par part parts pas passe passer pendant perd perdais perdant perdants perdre perds perdu perte pertes petit petite peu peut peux place placer places plus pour pourcent pourcentage pourrais pourrait prend prendre prends pris prix puis qu qu'est-ce qu'il quand que quel quelle quelles quels qui quoi rapport rapporte rapporter rapporterait ratio reel reste resterait reussite risque risquer risques sa sans sera serai serais serait seraient si soit somme sont sortie sous stop stops suis suite sur svp stp taille taux taxe taxes te tel tiens tot tous tout toute trade trades trouve tu un une unite valait valent valeur vaudrait vaudraient vaut vend vendais vendre vends vendu vente vers veux virgule voudrais vraiment vrai y achat achats acheter achete achetee achetees achetes achetais acheterai acheterais action actions titre titres once onces baril barils objectif objectifs obj tp sl but cible gain gains gagnant gagnante gagnants gagne gagner gagnerai gagnerais gagnerait gagnes monte montait montent monter montera remonte remonter remontait revenir revient reviennent retour retourne retourner regagner recuperer rattraper retrouver compenser baisse baissait baisser baissent baissera descend descendait descendre descendent descendu chute chutait chuter grimpe grimper passait atteint atteindre arrive arriver touche toucher tombe tomber redescend redescendre augmente augmenter aller va vas vont position positions ordre ordres levier marge pip pips lot commission commissions commissionne rentable benefice benefices rentre rentrer rembourser couvrir seuil partir haut hausse plus-value moins-value pru short shorte shorter long longue decouvert dessus dessous niveau dollar dollars usd eur cb nb egal egale vise viser vises risquant acceptant accepte accepter possible obligatoire oblige obligee obliges morceau bout fraction fractions moitie quart tiers affilee consecutives consecutifs consecutive semaine semaines seance seances an ans fois possede posseder possedais deja quoi mensuel mensuellement resultat fin finir final suppose supposons imaginons imagine admettons exemple convertir conversion converti vaudra vaudront bref merci hello salut portefeuille argent`.split(/\s+/));
/** Ce qui reste d'une phrase sans ses nombres ni ses mots de calcul : de quoi chercher un nom. */
export function restes(q) {
  let t = q.replace(/\b(?:au|en) (?:tout|total)\b/g, ' ').replace(/\bil y a\b/g, ' '); for (const n of nombres(t).reverse()) t = `${t.slice(0, n.i)} ${t.slice(n.fin)}`;
  return t.replace(/[?!;:«»"()=%€$]+|[.,](?=\s|$)|(?<=\s)[-+/]+(?=\s|$)|(?<=\s)[-+]/g, ' ').split(/\s+/).map((m) => m.replace(/^(?:[ldjnmtsc]|qu)'(?=.{2})/, '')).filter((m) => m && !BANALS.has(m) && !new RegExp(`^(?:${MOIS})$`).test(m));
}

/* ---------- les calculs, du plus précis au plus général. Chacun rend { cle, … } ou null ---------- */
const NB = '(\\d+(?:[.,]\\d+)?)', num = (t) => +String(t).replace(/ /g, '').replace(',', '.');
const COMBIEN = /\b(?:combien|quel(?:le)?s?|cb|calcul\w*|nb)\b/, DE_SUITE = /\b(?:de suite|d'affil\w*|consecuti\w*|a la suite|l'une apres l'autre|d'un coup)\b/, REUSSITE = /\b(?:gagnants?|gagnantes?|reussite|winrate|win ?-?rate|taux de (?:gain|succes|reussite)|esperance|succes|je gagne|gagnes?|trades? gagnants?|fois sur (?:10|100))\b/;
const seul = (L, u) => { const l = L.filter((x) => x.u === u); return l.length === 1 ? l[0] : null; }, pres = (q, n, r, avant = 22) => r.test(q.slice(Math.max(0, n.i - avant), n.i));
// « ratio 1:3 », « ratio de 2 », « 3 pour 1 », « je gagne 2 fois ce que je risque »
function ratioDe(q) {
  const m = q.match(new RegExp(`\\b(?:ratio|rr|r/r|rapport|gain ?/ ?risque|risque ?/ ?(?:gain|rendement)|rendement ?/ ?risque)(?![a-z])[^0-9%]{0,24}${NB}(?: ?(?::|/|pour|contre|sur|a) ?${NB})?(?! ?%| ?\\d)`)); if (m) { const a = num(m[1]), b = m[2] === undefined ? null : num(m[2]); return b === null ? a : a > 0 && b > 0 ? (a === 1 ? b : b === 1 ? a : b / a) : null; }
  const f = q.match(new RegExp(`${NB} ?fois (?:(?:ce|la somme) que|mon|ma|le|la) ?(?:je |j')?(?:risque|perte|perds|mise)`)); return f ? num(f[1]) : null;
}
// « stop 5% », « stop a 330 », « 4 % de stop » ; « objectif 10% », « tp 380 »
const NIVEAU = (mots) => [new RegExp(`\\b(?:${mots})\\b(?: ?[-:=]| loss| profit| a| de| est| sous| vers| au| dessus| dessous| en| place| mis| pose| fixe)* ?[-+]? ?(\\d{1,3}(?: \\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?) ?(%|pour ?cent)?`), new RegExp(`${NB} ?(%|pour ?cent) (?:de|d'ecart|pour (?:le|mon)|au|en|sous|plus bas (?:pour|au)) ?(?:${mots})\\b`)];
const lireNiveau = (q, rs) => { for (const r of rs) { const m = q.match(r); if (m && num(m[1]) > 0) return { v: num(m[1]), pc: !!m[2], i: m.index, fin: m.index + m[0].length }; } return null; }, STOP = NIVEAU('stops?|stop-loss|sl|invalidation'), VISE = NIVEAU('objectifs?|obj|tp|take profit|but|cible|target');
// le temps d'avant : « il y a 5 ans », « en 2015 », « depuis janvier 2020 »
function autrefois(q, L) {
  const m = q.match(new RegExp(`\\b(?:il y a|y a|depuis|voici)(?: environ| pile| exactement| juste)? ${NB} (ans?|annees?|mois|semaines?|jours?)\\b|\\b${NB} (ans?|annees?|mois|semaines?) (?:plus tot|avant|en arriere)\\b`)); if (m) return { n: num(m[1] ?? m[3]), u: /^an/.test(m[2] ?? m[4]) ? 'an' : /^mois/.test(m[2] ?? m[4]) ? 'mois' : /^sem/.test(m[2] ?? m[4]) ? 'semaine' : 'jour' };
  const d = seul(L, 'date'); if (d) { const x = q.slice(0, d.i).match(new RegExp(`\\b(${MOIS}) $`)), fin = /\bfin (?:de |d')?(?:l'annee )?$/.test(q.slice(0, d.i)); return { an: d.v, mois: x ? MOIS.split('|').indexOf(x[1]) : fin ? 11 : 0, jour: fin && !x ? 31 : 1 }; }
  if (/\b(?:au|depuis le|en) debut (?:de )?(?:l'annee|l'an|cette annee)\b|\b(?:en|depuis|au 1er|au premier) janvier\b/.test(q)) return { debut: true };
  if (/\bl'(?:an|annee) derniere?\b/.test(q)) return { n: 1, u: 'an' }; if (/\ble mois dernier\b/.test(q)) return { n: 1, u: 'mois' }; if (/\bla semaine derniere\b/.test(q)) return { n: 1, u: 'semaine' }; return null;
}
const PERIODES = { jour: 252, seance: 252, semaine: 52, mois: 12, an: 1, annee: 1 }, PERIODE = '(jour|seance|semaine|mois|an|annee)s?';

const CALCULS = [
  // une demi-action : pas de nombre, mais la même famille de questions
  (q) => (/\b(?:demi|demie|moitie|fractions?|bout|morceau|bouts|morceaux|entieres?|entiers?|quart|tiers|virgule|0[.,]\d+)\b/.test(q) && /\b(?:actions?|titres?|parts?|bitcoins?|btc)\b/.test(q) && /\b(?:achet\w*|achat|prendre|avoir|posseder|oblig\w*)\b/.test(q) && /\b(?:peu[tx]|pouvoir|possible|oblig\w*|faut|doi[st]|droit)\b|^(?:acheter|achat)\b/.test(q) && !/\b(?:vend\w*|vente|alerte|combien|cb)\b/.test(q) ? { cle: 'fraction', non: /\b(?:oblig\w*|faut|doi[st])\b/.test(q) } : null),
  // le levier : sa limite, ou ce qu'il fait d'une somme. « Avec un levier de 5, si ça baisse de 2 % » a déjà sa réponse (guide.js)
  (q, L) => {
    if (!/\blevier\b/.test(q)) return null; if (/\blevier (?:max\w*|le plus (?:haut|grand|gros|eleve)|autorise|possible|disponible|permis)\b|\b(?:max\w*|quel|quels|combien de|limite(?: de| du)?) (?:de |d'effet de |effet de )?levier\b(?!.*\d)/.test(q) && !L.length) return { cle: 'levierMax' };
    const l = +(q.match(/\blevier (?:de |par |a |max(?:imum)? )?x? ?(\d{1,3})\b(?! ?(?:%|pour|€|euro))/) || q.match(/\bx ?(\d{1,3})\b/) || q.match(/\b(\d{1,3}) ?(?:de|en) levier\b/) || [])[1], m = L.find((x) => x.u === '€') || L.find((x) => x.u === '' && x.v !== l && x.v >= 10); return l > 1 && l <= 1000 && m && !L.some((x) => x.u === '%') && !/\b(?:perd\w*|risqu\w*)\b/.test(q) ? { cle: 'levier', l, mise: m.v } : null;
  },
  // des pertes à la file
  (q, L) => { const p = seul(L, '%'), n = L.find((x) => x.u === 'perte') || (DE_SUITE.test(q) && /\bper[dt]\w*|\bstops?\b/.test(q) ? L.find((x) => x.u === 'fois' || (x.u === '' && Number.isInteger(x.v))) : null); return p && n && p.v > 0 && p.v <= 60 && Number.isInteger(n.v) && n.v > 1 && n.v <= 200 && (DE_SUITE.test(q) || COMBIEN.test(q) || /\breste\b/.test(q)) ? { cle: 'serie', n: n.v, p: p.v } : null; },
  // ce qu'il faut regagner. « Comment me refaire ? » n'est pas un calcul : la phrase va à qui console
  (q, L) => { const p = seul(L, '%'); return p && p.v > 0 && p.v < 100 && L.length < 3 && !/\b(?:refaire|economies|epargne|livret|en vrai|vrai argent|aide[rz]?|comment)\b/.test(q) && (COMBIEN.test(q) || /\bfaut\b|\bdoi[st]\b|\bpour (?:remonter|revenir|recuperer)\b/.test(q)) && /\b(?:remont|regagn|recuper|reven|retrouv|rattrap|compens)\w*|\b(?:faut|doi[st]|faudrait)\b(?: \w+){0,4} (?:gagner|faire|monter)\b/.test(q) && (/\b(?:per[dt]\w*|baiss\w*|chut\w*|descend\w*|recul\w*|moins|drawdown|dd)\b/.test(q) || p.moins) ? { cle: 'remonter', p: p.v } : null; },
  // le rapport entre ce que l'on vise et ce que l'on risque
  (q, L, X) => {
    if (!/\b(?:ratio|rr|r\/r|rapport|gain ?\/ ?risque|risque ?\/ ?gain)(?![a-z])/.test(q)) return null; const s = lireNiveau(q, STOP), o = lireNiveau(q, VISE); if (!s || !o) return null; if (s.pc && o.pc) return { cle: 'vise', s: s.v, o: o.v, r: o.v / s.v }; if (s.pc !== o.pc) return null;
    const e = q.match(/\b(?:entree|entre|entrer|achat|achete|acheter|prix|long|short|vente|pru)\b(?: a| de| :| est)* ?(\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?! ?%)/), a = X.actif(), px = e ? num(e[1]) : a?.prix || null; if (!(px > 0) || px === s.v || (o.v - px) * (px - s.v) <= 0) return null; return { cle: 'vise', s: Math.abs(px - s.v) / px * 100, o: Math.abs(o.v - px) / px * 100, r: Math.abs(o.v - px) / Math.abs(px - s.v) };
  },
  // taux de réussite et ratio : ce qu'il en reste en moyenne ; ou l'un des deux, quand il manque l'autre
  (q, L) => {
    const r = ratioDe(q), sur = q.match(/\b(\d{1,2}) (?:trades? |fois )?sur (10|100)\b/), p = seul(L, '%'), w = p && REUSSITE.test(q) ? p.v : sur && REUSSITE.test(q) ? sur[1] / sur[2] * 100 : null;
    if (r > 0 && r <= 100 && w > 0 && w < 100) return { cle: 'esperance', r, w }; if (r > 0 && r <= 100 && w === null && !p && (/\b(?:winrate|win ?-?rate|taux|reussite|gagnants?|gagnantes?|combien de (?:trades?|fois|positions?)|point mort|equilibre)\b/.test(q))) return { cle: 'mini', r };
    return r === null && w > 0 && w < 100 && /\b(?:ratio|rr|r\/r)(?![a-z])/.test(q) && (COMBIEN.test(q) || /\bfaut\b|\bmini\w*\b/.test(q)) ? { cle: 'ratioMini', w } : null;
  },
  // la taille : combien placer pour ne perdre que cela
  (q, L, X) => {
    if (!/\b(?:risqu\w*|perdre|perds|perte|risk)\b/.test(q) || !(/\b(?:taille|combien|cb|mise|montant|position|somme|acheter|placer|mettre|size|sizing)\b/.test(q) || /\bstop\b/.test(q)) || /\blevier\b/.test(q)) return null; const s = lireNiveau(q, STOP);
    const hors = L.filter((x) => !s || x.i < s.i || x.i >= s.fin), pc = hors.filter((x) => x.u === '%'), eur = hors.filter((x) => x.u === '€'); if (pc.length + eur.length !== 1 || (hors.length > 1 && !X.actif())) return null; const b = pc[0] || eur[0]; if (pc.length && !(b.v > 0 && b.v <= 20)) return null;
    if (!s && !/\b(?:pas perdre plus|perdre (?:au )?(?:plus|max\w*)|risqu\w* (?:que |au plus |max\w* )?\d|perte max\w*|pour risquer|en risquant)\b/.test(q)) return null; const B = pc.length ? { part: b.v } : { budget: b.v }; if (!s) return COMBIEN.test(q) || /\btaille\b/.test(q) ? { cle: 'taille', ...B, a: X.actif() } : null;
    if (s.pc) return s.v < 100 ? { cle: 'taille', ...B, d: s.v, a: X.actif() } : null; const a = X.actif(); return a?.prix > 0 && Math.abs(s.v / a.prix - 1) < .6 && s.v !== a.prix ? { cle: 'taille', ...B, d: Math.abs(1 - s.v / a.prix) * 100, stop: s.v, a } : null;
  },
  // la même somme, tous les mois
  (q, L) => { const m = L.find((x) => x.u === '€'), n = L.find((x) => x.u === 'an'); return m && n && /\b(?:par|chaque|tous les) mois\b|\bmensuel\w*\b/.test(q) && n.v >= 1 && n.v <= 60 && !L.some((x) => x.u === '%') ? { cle: 'versements', mise: m.v, ans: n.v } : null; },
  // un rythme, tenu longtemps : « 1 % par jour, ça fait combien par an ? », « 1 000 € à 5 % par an pendant 20 ans », « +3 % en un mois, c'est bien ? »
  (q, L) => {
    const p = seul(L, '%'); if (!p || !(p.v > 0 && p.v <= 100)) return null; const m = q.slice(p.fin).match(new RegExp(`^ ?(?:de (?:gain|rendement|benefice)s? )?(?:par|/|chaque|tous les|toutes les|en|sur) ?(?:un |une |1 )?${PERIODE}\\b`)); if (!m) return null; const u = /^an/.test(m[1]) ? 'an' : m[1] === 'seance' ? 'jour' : m[1], par = /^ ?(?:de \w+ )?(?:par|\/|chaque|tou)/.test(q.slice(p.fin)), suite = q.slice(p.fin + m[0].length), mise = L.find((x) => x.u === '€')?.v || null;
    if (/\bdoubl\w*\b/.test(q)) return par ? { cle: 'doubler', p: p.v, u } : null; const n = suite.match(new RegExp(`\\b(?:pendant|sur|en|dans|apres|au bout (?:de|d')|par|durant) ?(?:${NB} )?(ans?|annees?|mois|semaines?)\\b`)) || (mise && q.slice(0, p.i).match(new RegExp(`\\b(?:pendant|sur|en|dans|apres|durant) (?:${NB} )?(ans?|annees?|mois)\\b`)));
    if (n) { const N = n[1] ? num(n[1]) : 1, v = /^an/.test(n[2]) ? 'an' : /^mois/.test(n[2]) ? 'mois' : 'semaine', fois = N * PERIODES[u] / PERIODES[v]; return fois >= 1.5 && fois <= 20000 && N <= 60 ? { cle: 'rythme', p: p.v, u, n: N, v, fois: Math.round(fois), mise } : null; }
    return /\b(?:bien|bon|bonne|beaucoup|normal|pas mal|correct|enorme|peu|nul|realiste|possible|faisable|suffisant)\b/.test(q) ? { cle: 'juger', p: p.moins || /\b(?:per[dt]\w*|baiss\w*)\b/.test(q) ? -p.v : p.v, u, par } : null;
  },
  // ce qu'une somme placée autrefois serait devenue
  (q, L, X) => { const t = autrefois(q, L); if (!t || /\b(?:par|chaque|tous les) mois\b/.test(q) || !/\bsi j'avais\b|\b(?:aurai[st]?|ferai(?:en)?t|vaudrai(?:en)?t|donnerai(?:en)?t|serai(?:en)?t|mis|investi\w*|place|places|placee?s?|achete\w*|devenus?)\b/.test(q)) return null; const m = L.find((x) => x.u === '€') || (/\bsi j'avais\b/.test(q) ? L.find((x) => x.u === '' && x.v >= 10) : null); if (!m && !/\bsi j'avais\b|\baurais\b/.test(q)) return null; const a = X.actif(); return a && X.clair() ? { cle: 'passe', a, mise: m?.v || 1000, dite: !!m, t } : null; },
  // « acheté à 280, je suis à combien ? » : du prix payé au prix d'aujourd'hui
  (q, L, X) => {
    if (!/\b(?:achete\w*|entre|entree|rentre|pris|prise|pru|paye|payee|achat|long|short\w*|vendu a decouvert)\b/.test(q) || !/\b(?:combien|cb|gains?|gagne\w*|perd\w*|pertes?|pourcent\w*|j'en suis|je suis|(?:plus|moins)[ -]value|resultat)\b|%/.test(q) || /\bsi\b/.test(q) || L.some((x) => x.u === '%')) return null;
    const a = X.actif(); if (!(a?.prix > 0) || !X.clair()) return null; const n = L.find((x) => (x.u === '' || x.u === '€' || x.u === '$') && pres(q, x, /(?:\b(?:a|pru|pru de|pru a|vers|autour de)|@) ?$/)); if (!n) return null; const px = n.u === '€' ? X.enDevise(a, n.v) : n.v; if (!(px > 0) || a.prix / px > 30 || a.prix / px < 1 / 30) return null;
    return { cle: 'depuis', a, px, dit: n.u === '€' && px !== n.v ? n.v : null, mise: L.find((x) => x !== n && x.u === '€')?.v || null, titres: L.find((x) => x !== n && (x.u === 'titre' || (x.u === '' && x.i < n.i)))?.v || null, short: /\bshort\w*|\bdecouvert\b/.test(q) };
  },
  // « si Apple monte de 10 %, je gagne combien avec 500 € ? »
  (q, L, X) => {
    if (!/\b(?:si|quand|lorsque)\b/.test(q) || !/\b(?:gagn\w*|perd\w*|fait|ferait|rapport\w*|combien|cb|touche\w*|encaisse)\b/.test(q) || /\blevier|\bstop|\bfrais\b|\bpar (?:jour|mois|an|semaine)\b|\balerte/.test(q)) return null; const mise = L.find((x) => x.u === '€')?.v || null, titres = L.find((x) => x.u === 'titre')?.v || null, p = seul(L, '%'), a = X.actif(), sens = /\b(?:baiss\w*|descend\w*|chut\w*|tomb\w*|recul\w*|plong\w*|perd(?! combien)\w* (?:de )?\d)\b/.test(q) || p?.moins ? -1 : 1, court = /\bshort\w*|\bdecouvert\b/.test(q); if (!COMBIEN.test(q) && !/\?/.test(q)) return null;
    if (p) return (a || mise) && p.v > 0 && p.v <= 1000 && !(sens < 0 && p.v > 100) && X.clair() ? { cle: 'mouvement', a, mise, titres: a ? titres : null, p: sens * p.v, court } : null; if (!(a?.prix > 0) || !X.clair()) return null;
    const m = q.match(/\b(?:retourne\w*|revien\w*|remont\w*|mont\w*|pass\w*|arriv\w*|attein\w*|va|aille|redescend\w*|descend\w*|baiss\w*|tomb\w*|touch\w*|grimp\w*|vaut|valait|valent)(?: jusqu'a| a| vers| sous| au-dessus de| en dessous de| les)? (\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)( ?(?:€|euros?))?/), but = m && (m[2] ? X.enDevise(a, num(m[1])) : num(m[1])); return but > 0 && but / a.prix < 30 && but / a.prix > 1 / 30 ? { cle: 'mouvement', a, mise, titres, p: (but / a.prix - 1) * 100, but, court } : null;
  },
  // un pip
  (q, L, X) => (/\bpips?\b/.test(q) && /\b(?:valeur|vaut|valent|combien|cb|coute|prix|calcul\w*)\b/.test(q) && !/\bstop\b/.test(q) ? { cle: 'pip', a: X.paire(), mise: L.find((x) => x.u === '€')?.v || null } : null),
  // à partir de quand les frais sont remboursés
  (q) => (/\bfrais\b/.test(q) && /\b(?:a partir de|rentable\w*|rembours\w*|couvr\w*|rentr\w* dans|point mort|seuil|breakeven|break[- ]even)\b/.test(q) && !/\bavec\b.*\bcourtier\b/.test(q) ? { cle: 'seuil' } : null),
  // les frais d'une somme
  (q, L, X) => { const m = L.find((x) => x.u === '€') || (/\bfrais\b/.test(q) ? L.find((x) => x.u === '' && x.v >= 10) : null); return m && /\b(?:frais|commissions?|courtage)\b|\b(?:coute\w*|cout|taxe\w*)\b.*\b(?:ordre|achat|acheter|trade|passer)\b|\btaxes?\b.*\b(?:sur|pour)\b/.test(q) && !L.some((x) => x.u === '%') && !/\b(?:binance|revolut|trade republic|bourso\w*|degiro|fortuneo|etoro|coinbase|banque|courtier)\b/.test(q) && X.clair() ? { cle: 'frais', mise: m.v, a: X.actif() } : null; },
  // une somme, en nombre de titres
  (q, L, X) => { const m = L.find((x) => x.u === '€') || L.find((x) => x.u === '$'); if (!m || L.some((x) => x.u === '%') || autrefois(q, L)) return null; const nom = /\bcombien (?:de |d')(?:\w+ ){0,2}?(?:actions?|titres?|parts?|onces?|barils?|unites?)\b|\bnombre d(?:e |')(?:actions?|titres?|parts?)\b|\b(?:j'en|on en|en) (?:ai|a|aurais?|aurait|achete|prends?) (?:combien|cb)\b/.test(q), a = X.actif(); if (!a || !X.clair()) return null; return nom || (a.classe === 'crypto' && /\b(?:combien|cb)\b/.test(q) && !/\b(?:gagn|perd|si|frais|risqu)\w*\b/.test(q)) ? { cle: 'nombre', a, mise: m.v, devise: m.u } : null; },
  // un nombre de titres, en euros
  (q, L, X) => {
    if (!/\b(?:combien|cb|coute\w*|cout|vaut|valent|prix|fait|font|convertir)\b/.test(q) || L.length !== 1 || autrefois(q, L)) return null; const n = L[0], a = X.actif(); if (!a || !X.clair() || !(n.v > 0) || n.v > 1e6 || (n.u !== 'titre' && !(n.u === '' && X.colle(q.slice(n.fin))))) return null; return { cle: 'prixDe', a, n: n.v };
  },
  // une monnaie dans une autre
  (q, L) => { const n = L.length === 1 && L[0]; if (!n || !(n.v > 0) || restes(q).some((m) => !/^(?:livres?|sterling|yens?|francs?|suisses?|gbp|jpy|chf|€|\$)$/.test(m))) return null; const NOMS = [['EUR', 'euros?|eur|€'], ['USD', 'dollars?|usd|\\$'], ['GBP', 'livres?(?: sterling)?|gbp'], ['JPY', 'yens?|jpy'], ['CHF', 'francs? suisses?|chf']], de = NOMS.find(([, r]) => new RegExp(`^ ?(?:${r})(?![a-z])`).test(q.slice(n.i).replace(/^[\d ,.]*\d/, ''))), vers = NOMS.find(([k, r]) => k !== de?.[0] && new RegExp(`(?:\\b(?:en|vers|combien (?:de|d'))) ?(?:${r})(?![a-z])`).test(q)); return de && vers ? { cle: 'change', v: n.v, de: de[0], vers: vers[0] } : null; },
  // tant de % sous un prix
  (q, L, X) => { const p = seul(L, '%'); if (!p || L.length !== 1 || !/\b(?:sous|en dessous|au-dessous|dessous|plus bas|au-dessus|dessus|plus haut|de moins|de plus|stop|objectif)\b/.test(q) || !(COMBIEN.test(q) || /\bprix\b/.test(q)) || /\b(?:alerte|previens|avertis|risqu\w*|perd\w*|gagn\w*|perte)\b/.test(q)) return null; const a = X.actif(); if (!(a?.prix > 0) || !X.clair() || p.v >= 100) return null; return { cle: 'niveau', a, p: /\b(?:au-dessus|dessus|plus haut|de plus|objectif)\b/.test(q) ? p.v : -p.v }; },
  // d'un prix à l'autre
  (q, L) => { const m = q.match(/\b(?:de|entre) (\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?) ?(?:€|\$|euros?|dollars?)? (?:a|et|vers|jusqu'a) (\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?! ?(?:%|h\b|heures?|ans?\b|mois|jours?))/); return m && L.length === 2 && L.every((x) => /^[€$]?$/.test(x.u)) && (/%|\bpourcent\w*|\bvariation\b|\bhausse\b|\bbaisse\b/.test(q)) && num(m[1]) > 0 && restes(q).length < 2 ? { cle: 'ecart', de: num(m[1]), a_: num(m[2]) } : null; },
  // tant de % d'une somme
  (q, L, X) => { const p = seul(L, '%'), m = q.match(/(?:%|pour ?cents?|pct) (?:de|sur) (?:mon |mes |notre |votre )?(\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|compte|capital|portefeuille)(k)?/); if (!p || !m || restes(q).length || /\b(?:gagn|perd|risqu|baiss|mont|per[dt])\w*\b/.test(q)) return null; const v = /^[a-z]/.test(m[1]) ? X.total : num(m[1]) * (m[2] ? 1000 : 1); return L.length === (/^[a-z]/.test(m[1]) ? 1 : 2) && v > 0 ? { cle: 'part', p: p.v, v, euros: /^[a-z]/.test(m[1]) || L.some((x) => x.u === '€') } : null; },
];
/** Le calcul demandé, ou null. aide : { nommer(mots) → { actifs, reste }, total (la valeur du compte), enDevise(a, €) → son prix dans sa monnaie, paires() }. */
export function lireCalcul(clair, aide) {
  const q = preparer(clair); if (q.length > 180 || /\b(?:alertes?|previens|prevenez|avertis|notif\w*)\b/.test(q)) return null; const L = nombres(q), mots = restes(q); let vu;
  const trouver = () => (vu ||= aide.nommer(mots)), X = { total: aide.total, enDevise: aide.enDevise, actif: () => (trouver().actifs.length === 1 ? trouver().actifs[0] : null), clair: () => trouver().reste.length < 3, colle: (t) => { const m = t.replace(/^ ?(?:de |d'|x )?/, '').match(/^[a-z0-9&^.-]+/); return !!m && mots.includes(m[0].replace(/^(?:[ldjnmtsc]|qu)'(?=.{2})/, '')) && !trouver().reste.includes(m[0]); }, paire: () => { const a = aide.nommer(mots.concat(/\b(?:eur|euros?)\b.{0,8}\b(?:usd|dollars?)\b/.test(q) ? ['eurusd'] : [])).actifs.find((x) => x.classe === 'devise' || x.monde === 'devises'); return a || null; } };
  for (const f of CALCULS) { const d = f(q, L, X); if (d) return d; } return null;
}
