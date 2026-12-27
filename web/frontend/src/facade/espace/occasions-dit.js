// Ce que la recherche d'occasions dit, aux trois niveaux, et ce qu'elle comprend d'une phrase tapée. Comme occasions-tri.js, ce fichier ne touche pas à la page : un essai (essais/occasions.mjs) relit toutes ses phrases.
// Elle constate, elle ne conseille pas : ni « achetez », ni « la meilleure », ni un prix à atteindre. Chaque actif arrive avec au moins une chose qui va contre lui, et la liste avec ce qu'elle vaut vraiment.
import { nb, pct } from './nombres.js';
import { lireTitre } from './lecteur.js';
import { POINTS, dOrdinaire, foisOrdinaire, mouvement } from './occasions-tri.js';

/* ---------- les trois mots de la phrase : combien de temps, où, dans quel sens ---------- */
export const DUREE = { jour: 'une journée', semaine: 'une semaine', mois: 'un mois' };
export const OU = { tout: 'tous les marchés', crypto: 'les cryptos', europe: 'l’Europe', usa: 'les États-Unis', asie: 'l’Asie', or: 'l’or et les matières', devises: 'les devises' };
export const SENS = { 0: 'dans les deux sens', 1: 'à la hausse', '-1': 'à la baisse' };
/** « Une journée, les États-Unis, à la hausse. » */
export const direChoix = (o) => ((t) => t.charAt(0).toUpperCase() + t.slice(1))(`${DUREE[o.duree]}, ${OU[o.marche]}, ${SENS[o.sens]}.`);

/* ---------- ce que vaut la liste ----------
   Mesuré par backend/scripts/mesurer_occasions.py : 60 actifs, 1 804 jours de janvier 2020 à décembre 2026, les trois premiers de chaque sens. À refaire quand la règle change.
   n : sur 100 choix, combien sont allés ensuite dans le même sens. suite : ce qu'a fait le prix après un grand mouvement, à la hausse puis à la baisse. */
export const MESURE = {
  jour: { n: 47, apres: 'le lendemain', suite: [49, 47] },
  semaine: { n: 50, apres: 'la semaine suivante', suite: [54, 43] },
  mois: { n: 50, apres: 'le mois suivant', suite: [56, 43] },
};
export const VAUT = 'Cette liste trouve ce qui a bougé. Elle ne sait pas où ça va.';
export const direMesure = (duree) => { const m = MESURE[duree]; return `Nous l’avons vérifié sur 60 actifs, depuis 2020, sans la presse. ${m.apres.charAt(0).toUpperCase()}${m.apres.slice(1)}, les premiers de la liste avaient continué dans le même sens ${m.n} fois sur 100. Une pièce lancée en l’air ferait aussi bien, et il reste les frais à payer.`; };
export const AVERTIR = 'Rien ici n’est un conseil d’investissement. Vous vous entraînez avec de l’argent fictif.';

/* ---------- un fait, en une phrase ---------- */
// un mouvement aussi grand arrive une fois sur sept, sur vingt, sur cent : mêmes actifs, mêmes années, et la même part pour un jour, une semaine et un mois
const RARE = [[2.15, 'cent'], [1.42, 'vingt'], [1, 'sept']], UNITE = { jour: 'un jour', semaine: 'une semaine', mois: 'un mois' };
export const rare = (fois) => RARE.find(([s]) => fois >= s)?.[1] || '';
const vers = (s) => (s > 0 ? 'vers la hausse' : 'vers la baisse'), un = (v) => nb(Math.abs(v), Math.abs(v) < 10 ? 1 : 0);
/** o : { duree, simple, quand : « aujourd'hui », « vendredi » }. Rend une ou deux phrases courtes. */
export function direFait(f, { duree, simple, quand = 'aujourd’hui' }) {
  if (f.cle === 'bouge') { const n = rare(f.fois), t = { jour: quand, semaine: 'en une semaine', mois: 'en un mois' }[duree]; return `${simple ? `A ${f.v > 0 ? 'monté' : 'baissé'} de ${nb(Math.abs(f.v), 1)}\u202f% ${t}.` : `${pct(f.v, 1)} ${t}, ${nb(foisOrdinaire(f, duree), 1)} fois son mouvement ordinaire.`}${n ? ` Un mouvement pareil n’arrive qu’${UNITE[duree]} sur ${n}.` : simple ? ' C’est plus que d’ordinaire.' : ''}`; }
  if (f.cle === 'volume') return simple ? `Beaucoup de monde dessus : ${nb(f.v, 1)} fois plus d’échanges que d’habitude.` : `Volume : ${nb(f.v, 1)} fois une séance ordinaire.`;
  if (f.cle === 'haut') return f.v > -.05 ? 'Au plus haut depuis un an.' : `À ${un(f.v)}\u202f% de son plus haut depuis un an.`;
  if (f.cle === 'bas') return f.v < .05 ? 'Au plus bas depuis un an.' : `À ${un(f.v)}\u202f% de son plus bas depuis un an.`;
  if (f.cle === 'score') return simple ? `Ses signes penchent ${f.s.net ? 'nettement ' : ''}${vers(f.sens)} : ${f.v} sur 100.` : `Score ${f.v} sur 100 : ${((n) => `${n} signe${n > 1 ? 's' : ''} sur ${f.s.total} ${n > 1 ? 'vont' : 'va'}`)(f.sens > 0 ? f.s.haut : f.s.bas)} ${vers(f.sens)}.`;
  if (f.cle === 'rsi') return simple ? 'A beaucoup baissé en deux semaines. Le mois d’après a été un peu plus souvent en hausse que d’ordinaire : 59 fois sur 100, au lieu de 55.' : `RSI à ${nb(f.v, 0)}. Sous 30, le mois d’après a fini en hausse 59 fois sur 100, au lieu de 55.`;
  return f.n > 1 ? `${f.n} titres dans la presse.` : 'La presse en parle.';
}
/** Le même fait, en trois mots, pour la ligne fermée. */
export const brefFait = (f, { quand = 'aujourd’hui', duree }) => ({ bouge: `${pct(f.v || 0, 1)} ${{ jour: quand, semaine: 'en une semaine', mois: 'en un mois' }[duree]}`, volume: `${nb(f.v || 0, 1)} fois plus d’échanges`, haut: 'Près de son plus haut', bas: 'Près de son plus bas', score: `Score ${f.v}, ${vers(f.sens)}`, rsi: `RSI à ${nb(f.v || 0, 0)}`, presse: 'La presse en parle' }[f.cle]);

/* ---------- ce qu'il faut savoir avant : toujours au moins une chose ---------- */
// ce que vaut la raison qui l'a mis dans la liste. Les deux chiffres du score viennent de backend/scripts/mesurer_signes.py
const RESERVE = {
  score: (sens) => `Un score ne dit pas la suite. Après un score de 80 ou plus vers la ${sens > 0 ? 'hausse, le prix a monté 55' : 'baisse, le prix a quand même monté 54'} fois sur 100 en un mois.`,
  presse: () => 'Quand vous lisez un titre, tout le monde l’a déjà lu. Le prix en tient peut-être déjà compte.',
};
const COMBIEN = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze'];
/** r : ce que rend juger (occasions-tri.js). s : son score. cout : entrer puis sortir, en % du montant ; taxe : si une taxe y est comptée. deja : ce qui a déjà été dit dans la même liste et vaut pour tous, pour ne pas le répéter. deux : la personne l'a demandé elle-même, et choisira son côté ; rien n'est alors « contre ». n choses au plus, la plus utile d'abord : [{ t, sens }]. */
export function aSavoir(r, { duree, simple, quand, s = null, cout = .2, taxe = false, deja = new Set(), deux = false, n = 2 }) {
  const { l } = r.x, t = [], m = MESURE[duree], F = deux ? [...r.pour, ...r.contre].sort((a, b) => b.points - a.points) : r.pour, b = F.find((f) => f.cle === 'bouge' && f.fois >= 1), contre = deux ? [] : r.contre.filter((f) => f.cle !== 'presse'), autre = contre.find((f) => f.cle === 'bouge') || contre[0], raison = F[0]?.cle, p = mouvement(l, duree) || 0, haut = r.sens > 0, dire = (x, sens = 0) => t.length < n && t.push({ t: x, sens });
  // ce qui ne vaut que pour lui
  if (!deux && autre?.cle !== 'bouge' && p * r.sens < -.04) dire(`Le prix, lui, a ${p > 0 ? 'monté' : 'baissé'} de ${nb(Math.abs(p), 1)}\u202f% ${{ jour: quand, semaine: 'en une semaine', mois: 'en un mois' }[duree]}.`, -r.sens); // il se voit sur la courbe : c'est la première chose à dire
  if (autre) dire(direFait(autre, { duree, simple, quand }), autre.sens);
  if (b) dire(`Après ${UNITE[duree]} ${duree === 'semaine' ? 'pareille' : 'pareil'}, la ${b.sens > 0 ? 'hausse' : 'baisse'} n’a continué ${m.apres} que ${m.suite[b.sens > 0 ? 0 : 1]} fois sur 100.`);
  const loin = l.rsi >= 70 ? 1 : l.rsi !== null && l.rsi <= 30 ? -1 : 0; if (loin && autre?.cle !== 'rsi' && (deux || loin === r.sens)) dire(`${simple ? 'A déjà' : `RSI à ${nb(l.rsi, 0)} : déjà`} beaucoup ${loin > 0 ? 'monté' : 'baissé'} en deux semaines.`);
  if (l.atr >= 5) dire(`Très nerveux : ${nb(l.atr, 0)}\u202f% entre le plus bas et le plus haut d’une journée. Une petite mise suffit pour s’exercer.`);
  const o = dOrdinaire(l, duree), prix = `Entrer puis sortir coûte environ ${nb(cout, 2)}\u202f%${taxe ? ', taxe comprise' : ' de frais'}.`; if (cout > o * .2) dire(`${prix} ${{ jour: 'D’un jour à l’autre', semaine: 'En une semaine', mois: 'En un mois' }[duree]}, il ne bouge d’ordinaire que de ${nb(o, 1)}\u202f%.`);
  if (!deux && autre?.cle !== 'score' && s) { const c = haut ? s.bas : s.haut; if (c > 2) dire(`${COMBIEN[c]} de ses ${s.total === 12 ? 'douze' : s.total} signes disent le contraire.`, -r.sens); }
  if (!deux && l.an * r.sens < -5) dire(`Sur un an, il va dans l’autre sens : ${pct(l.an, 0)}.`, -r.sens);
  if (l.vol > 0 && l.vol < .6) dire(`Peu de monde dessus : ${nb(l.vol, 1)} fois une séance ordinaire.`);
  // ce qui vaut pour tous : une fois par liste
  if (RESERVE[raison] && t.length < n && !deja.has(raison)) { deja.add(raison); dire(RESERVE[raison](F[0].sens)); }
  if (!t.length) dire(`${prix} Le prix doit d’abord rattraper cela.`);
  return t;
}

/* ---------- une nouvelle que la personne a lue ---------- */
const FAIT = (v) => (v > 0 ? 'monté' : 'baissé'), PEUT_ETRE = /\bpourrai|\baurai(?:t|ent)\b|\brumeurs?\b|\bselon (?:des|plusieurs) sources\b/i;
/** Ce que Nord en comprend, et ce que le prix a déjà fait : { quoi, effet, prix, sens }. L : ce que rend le lecteur de titres. qui : « Tesla », « l'or ». suppose : la personne l'imagine ; il n'y a alors rien à constater. */
export function direNouvelle(L, id, qui, l, { quand = 'aujourd’hui', suppose = false } = {}) {
  const sens = L.contredit ? 0 : L.touche[id]?.[0] || 0, p = l ? mouvement(l, 'jour') : null, fois = p === null ? 0 : Math.abs(p) / l.atr, va = Math.sign(p || 0);
  if (suppose) return { quoi: '', effet: sens ? `Une nouvelle pareille pourrait faire ${sens > 0 ? 'monter' : 'baisser'} ${qui}. Rien ne l’obligerait.` : `De quel côté irait ${qui} ? Je ne sais pas le dire.`, prix: L.parce || '', sens };
  const doute = L.doute || PEUT_ETRE.test(L.t || ''), effet = L.contredit ? 'Je ne la retrouve pas dans les chiffres officiels. Mieux vaut attendre.' : doute ? `Le titre dit « pourrait », ou cite des sources : ce n’est pas encore fait.${sens ? ` Si cela se confirme, ce peut être ${sens > 0 ? 'bon' : 'mauvais'} pour ${qui}.` : ''}`
    : L.prevu && !L.surprise ? 'Tout le monde s’y attendait : le prix a sans doute bougé avant.' : sens ? `Une nouvelle pareille peut faire ${sens > 0 ? 'monter' : 'baisser'} ${qui}. Rien ne l’oblige.` : `De quel côté ira ${qui} ? Le titre ne le dit pas.`;
  const prix = p === null ? '' : fois < .43 ? `Le prix, lui, n’a pas bougé plus que d’ordinaire : ${pct(p, 1)} ${quand}. Soit c’était déjà connu, soit cela compte peu.` : sens && va !== sens ? `Pourtant, le prix a ${FAIT(p)} de ${nb(Math.abs(p), 1)}\u202f% ${quand}. D’autres raisons pèsent plus.`
    : `Le prix a déjà ${FAIT(p)} de ${nb(Math.abs(p), 1)}\u202f% ${quand}. ${sens ? 'La nouvelle y est peut-être déjà.' : 'Est-ce à cause d’elle ? Personne n’en est sûr.'}`;
  return { quoi: doute ? '' : L.quoi || '', effet, prix, sens }; // « Apple achète une entreprise » serait faux tant que le titre dit « pourrait »
}

/* ---------- comment Nord trie, avec les vrais points de la règle ---------- */
export const RAISONS = [['bouge', 'Le prix a bougé', 'face à son mouvement ordinaire'], ['presse', 'La presse en parle', 'surtout si un titre le nomme et dit un fait'], ['volume', 'On l’échange plus', 'à partir de 1,5 fois une séance ordinaire'], ['score', 'Son score penche', 'plus il penche, plus il compte'], ['bord', 'Un sommet ou un creux', 'à moins de 1,5 % du plus haut ou du plus bas d’un an'], ['rsi', 'RSI sous 30', 'le seul petit penchant que nous ayons mesuré']];
export const pointsDe = (duree) => RAISONS.map(([k, nom, dit]) => [k, nom, dit, POINTS[duree][k]]).filter((x) => x[3]).sort((a, b) => b[3] - a[3]);

/* ---------- une phrase tapée : « un trade sur une journée aux États-Unis », « Tesla a des records de vente » ---------- */
const net = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
const ANNEES = /\blong terme\b|\bannees?\b|\b(?:un|deux|trois|quatre|cinq|dix|vingt|\d+) ans\b|\bretraite\b/, MOIS = /\bmois\b|\btrimestres?\b|\bmoyen terme\b/, SEMAINE = /\bsemaines?\b|\b(?:quelques|plusieurs|deux|trois|2|3|4|5) (?:ou \w+ )?jours\b|\bswing\b/, JOUR = /\bjournees?\b|\bjour\b|\baujourd'hui\b|\bajd\b|\bauj\b|\bday ?trad\w*|\bscalp\w*|\bintraday\b|\bminutes?\b|\bheures?\b|\bce (?:matin|soir|midi)\b|\bcet? apres-midi\b|\bdemain\b|\bcourt terme\b|\bmaintenant\b|\btout de suite\b/;
const LIEUX = [['usa', /\betats[- ]unis\b|\busa?\b|\bamericaine?s?\b|\bamerique\b|\bwall ?street\b|\bnew[- ]york\b/], ['europe', /\beurope(?:enne?s?)?\b|\beuropeens?\b|\bfrancaise?s?\b|\bfrance\b|\bparis\b|\ballemagne\b|\ballemande?s?\b/], ['crypto', /\bcryptos?\b|\bcrypto-?monnaies?\b|\baltcoins?\b/], ['asie', /\basie\b|\basiatiques?\b|\bjapon\w*|\btokyo\b|\bhong[- ]kong\b|\bchine\b|\bchinoise?s?\b|\bcoree\w*|\binde\b|\bindienne?s?\b/], ['or', /\bmatieres?(?: premieres?)?\b|\bmetaux\b|\benergies?\b|\bcereales?\b/], ['devises', /\bdevises?\b|\bforex\b|\bmonnaies?\b|\bfx\b/], ['tout', /\bpartout\b|\btous les marches\b|\bn'importe\b|\bpeu importe\b/]];
const BAISSE = /\bbaisses?\b|\bbaissier\w*|\bbaisser\b|\bshort\w*|\ba decouvert\b|\bchuter?\b|\bdescend\w*/, HAUSSE = /\bhausses?\b|\bhaussier\w*|\bacheter\b|\bachats?\b|\bmonter?\b|\bgrimper?\b|\blong\b(?! terme)/;
const DEMANDE = /\?$|^(?:que|quoi|quel\w*|comment|est-ce|pourquoi|quand|combien|parle\w*|dis|dites|et si on|si je)\b|\b(?:je (?:veux|cherche|voudrais|souhaite)|j'aimerais|j'ai envie|trouve\w*|cherche\w*|regarde[rz]?|montre\w*|voir|trades?|trader|occasions?|opportunites?|idees?|quoi acheter|que faire|conseill\w+|recommand\w+|position)\b/, CONSEIL = /\bconseill\w+|\brecommand\w+|\bquoi acheter\b|\bqu'est-ce qu(?:e j|'il faut)|\bque dois-je\b|\bfaut-il\b/;
/** Ce que l'on a compris : { duree, marche, sens, ids, titre, suppose, conseil, annees, rien }. suppose : « et si Tesla vendait… ? », une nouvelle que l'on imagine. Ce qui n'est pas dit reste à null : la phrase d'en haut garde alors son mot. */
export function comprendre(texte) {
  const suppose = /^\s*(?:et\s+)?si\s+(?!on\b|je\b)/i.test(texte); if (suppose) texte = texte.replace(/^\s*(?:et\s+)?si\s+/i, '').replace(/[\s?]+$/, '');
  const s = net(texte), r = { duree: null, marche: null, sens: null, ids: [], titre: null, suppose, conseil: CONSEIL.test(s), annees: false, rien: false }; if (s.length < 2) return { ...r, rien: true };
  const veut = DEMANDE.test(s) || r.conseil, L = lireTitre(texte), fait = !veut && !L.ecarte && !L.inconnu && !L.constat; r.ids = [...L.actifs];
  if (fait) { r.titre = L; r.ids = [...new Set([...L.actifs, ...Object.keys(L.touche)])]; return r; } // une nouvelle : ses « hausse des ventes » et ses « mois » ne sont pas des réglages
  r.annees = ANNEES.test(s); r.duree = r.annees || MOIS.test(s) ? 'mois' : SEMAINE.test(s) ? 'semaine' : JOUR.test(s) ? 'jour' : null;
  r.marche = LIEUX.find(([, x]) => x.test(s))?.[0] || null; const b = BAISSE.test(s), h = HAUSSE.test(s); r.sens = b && h ? 0 : b ? -1 : h ? 1 : null;
  const mots = s.split(' ').length, regles = [r.duree, r.marche, r.sens].filter((x) => x !== null).length; // « Tesla à la baisse sur une semaine » est une envie ; « Tesla pourrait ouvrir une usine en Inde » parle de Tesla, pas d'un marché à regarder
  if (!veut && L.actifs.length && (regles ? regles === 1 && mots > 6 : mots > 3)) { r.titre = L; r.duree = r.marche = r.sens = null; } // elle nomme un actif, sans dire un fait que l'on sache lire
  r.rien = !r.duree && !r.marche && r.sens === null && !r.ids.length; return r;
}
