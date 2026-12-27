// Une stratégie : ce qui fait acheter, ce qui fait sortir, ce que l'on risque. Ici, les mots pour la dire, les limites que Nord fait respecter,
// ses questions, et de quoi comprendre une phrase écrite librement. Aucun écran dans ce fichier.
import { MONDES, monde, actif, nb, euros } from './compte.js';
import { reel } from '../mondes.js';
import { bas as leNom } from './reperes.js';
import { aVolume, ordinaire, dixPertes, frais, taxe, ind, vite, VITE, SANS, recue } from './moteur.js';

/* ---------- les pièces ---------- */
export const T = (n, sens = 'sur') => ({ k: 'tendance', sens, n }), X = (a, b, sens = 'sur') => ({ k: 'croisement', sens, a, b }), R = (sens, v) => ({ k: 'rsi', sens, v }), C = (n, sens = 'haut') => ({ k: 'cassure', sens, n }), M = (sens) => ({ k: 'macd', sens }), V = (x) => ({ k: 'volume', x });
export const copie = (x) => JSON.parse(JSON.stringify(x));
const BASE = { sens: 'achat', lien: 'toutes', bougie: 'j', stop: 2, suit: false, but: 2, duree: 40, sortie: null, risque: 1, versions: 1 };
// À chaque rythme sa bougie et ses sorties. Plus la bougie est petite, plus il faut de place : un stop à 4 bougies de cinq minutes reste tout près du prix.
export const BOUGIE = { minutes: 'm', jour: 'q', semaines: 'j', annees: 's' }, RYTHME = { m: 'minutes', q: 'jour', j: 'semaines', s: 'annees' };
export const CADENCE = { m: { stop: 4, but: 1.5, duree: 24 }, q: { stop: 4, but: 1.5, duree: 34 }, j: { stop: 2, but: 2, duree: 40 }, s: { stop: 4, but: SANS, duree: 260 } }, LIMITE = { m: [3, 48, 1], q: [2, 34, 1], j: [2, 60, 1], s: [4, 260, 4] };
export const libre = (s) => s.but >= SANS; // sans objectif : on laisse courir
export const cinq = (m, conditions = []) => { const l = monde(m).actifs, v = l.filter((id) => aVolume(actif(id))); return (v.length && conditions.some((x) => x.k === 'volume') ? v : l).slice(0, 5); }; // une condition de volume : on laisse de côté les indices, qui n'en ont pas
// les cours dont une stratégie a besoin ; et la même, sans les actifs dont la source n'a rien
export const coursDe = (s, plus = []) => [...new Set([...plus, ...s.actifs])].map((id) => [id, vite(s.bougie) ? s.bougie : 'j']);
export const presente = (s) => { const l = coursDe(s).filter(([id, b]) => recue(id, b) !== null).map(([id]) => id); return l.length && l.length < s.actifs.length ? { ...s, actifs: l } : s; };
export const neuve = (m, plus = {}) => ({ ...BASE, monde: m, actifs: cinq(m, plus.conditions), nom: 'Ma stratégie', conditions: [], ...copie(plus) });
// Les trois idées du vrai site, avec leurs réglages.
export const IDEES = [
  { id: 'hausse', nom: 'Suivre ce qui monte', dit: 'On monte dans le train en marche.', icone: 'monte', s: { conditions: [T(200), X(20, 50)], stop: 2.5, but: 2.5, duree: 40 } },
  { id: 'creux', nom: 'Acheter un creux', dit: 'Ça montait, ça souffle, ça repart : on y va.', icone: 'rejouer', s: { conditions: [T(200), R('remonte', 40)], stop: 2, but: 2, duree: 20 } },
  { id: 'sommet', nom: 'Acheter un sommet', dit: 'Son plus haut est dépassé : on suit l’élan.', icone: 'etoile', s: { conditions: [C(20), V(1.5)], stop: 2, but: 3, duree: 30 } },
];
// Le réglage de départ de chaque marché : l'exercice qui apprend le plus de choses sur lui. Un point de départ, jamais « la meilleure ».
export const DEPART = {
  crypto: { nom: 'Stratégie de départ, crypto', conditions: [T(50), R('sur', 50)], stop: 2, but: 3, duree: 40, pourquoi: 'La crypto part vite et loin. Une moyenne de 50 jours suit le mouvement de plus près que celle de 200.' },
  europe: { nom: 'Stratégie de départ, Europe', conditions: [X(20, 50), T(200)], stop: 2, but: 2, duree: 40, pourquoi: 'Une action européenne bouge peu en un jour. On regarde donc le mois et le trimestre, pas la minute.' },
  usa: { nom: 'Stratégie de départ, États-Unis', conditions: [T(200), R('remonte', 40)], stop: 2, but: 2, duree: 20, pourquoi: 'Au-dessus de la moyenne de 200 jours, on attend un creux, puis le moment où ça repart.' },
  or: { nom: 'Stratégie de départ, or', conditions: [C(20)], stop: 2, but: 3, duree: 40, pourquoi: 'L’or avance souvent par longues poussées. On guette le jour où il dépasse son plus haut du mois.' },
  devises: { nom: 'Stratégie de départ, devises', conditions: [X(20, 50)], stop: 2, but: 2, duree: 40, pourquoi: 'Deux moyennes, rien d’autre. Sur les devises, ces règles simples ont beaucoup perdu de leur force : c’est justement ce que l’exercice montre.' },
  asie: { nom: 'Stratégie de départ, Asie', conditions: [X(20, 50), T(200)], stop: 2, but: 2, duree: 40, pourquoi: 'Le marché vit pendant votre nuit. On regarde donc le mois et le trimestre, pas la minute.' },
};
// aux autres rythmes : l'à-coup en quelques minutes, le rebond dans la journée, la tendance générale sur des années
export const TYPE = { minutes: 'sommet', jour: 'creux', semaines: 'creux', annees: 'hausse' };
export const depart = (m, r = 'semaines') => { if (r !== 'semaines' && BOUGIE[r]) return { ...composer({ terrain: m, idee: TYPE[r], rythme: r, risque: 1, gains: CADENCE[BOUGIE[r]].but }), nom: { minutes: 'Départ, quelques minutes', jour: 'Départ, dans la journée', annees: 'Départ, sur des années' }[r] }; const { pourquoi: _, ...s } = DEPART[m]; return neuve(m, s); };
// la condition a-t-elle un sens sur ces actifs ? Sans volume publié, on l'enlève
export const ajuster = (s) => { const sans = s.actifs.filter((id) => !aVolume(actif(id))); if (sans.length) { const l = s.conditions.filter((x) => x.k !== 'volume'); if (l.length) s.conditions = l; } return s; };

/* ---------- les mots ---------- */
export const unites = (b) => ({ s: 'semaines', q: 'bougies', m: 'bougies' }[b] || 'jours'), recul = (b) => ({ s: 'dix ans', q: 'soixante séances', m: 'vingt séances' }[b] || 'cinq ans');
// sur combien de temps on a vraiment rejoué : « sur cinq ans », ou « depuis 2023 » pour un actif plus jeune
export const surCombien = (b, t) => (reel.oui && !vite(b) && t[t.length - 1] - t[0] < (b === 's' ? 10 : 5) * .94 * 365.25 * 864e5 ? `depuis ${new Date(t[0]).getUTCFullYear()}` : `sur ${recul(b)}`);
const un = (b, n) => `${n}\u00a0${n > 1 ? unites(b) : unites(b).slice(0, -1)}`, heures = (m) => { const h = Math.floor(m / 60), r = m % 60; return !h ? `${r}\u00a0minutes` : r ? `${h}\u00a0h\u00a0${String(r).padStart(2, '0')}` : `${h}\u00a0heure${h > 1 ? 's' : ''}`; };
export const temps = (b, n) => (vite(b) ? heures(n * VITE[b].pas) : b === 's' && n && n % 52 === 0 ? `${n / 52}\u00a0an${n > 52 ? 's' : ''}` : un(b, n)); // une durée, dans la langue de la bougie
const passes = (b, n) => { const x = temps(b, n); return `${i(x)} ${/^1\D/.test(x) ? 'a' : 'ont'} passé`; }, fois = (v) => nb(v, v % 1 ? (v * 10 % 1 ? 2 : 1) : 0), i = (t) => `<i>${t}</i>`;
export const PIECES = {
  tendance: { nom: 'La tendance', icone: 'monte', aide: 'Le prix, comparé à sa moyenne. Au-dessus, il monte plutôt.', neuf: T(50), lecon: 6, champs: [['sens', [['sur', 'au-dessus'], ['sous', 'en dessous']]], ['n', [[20, 20], [50, 50], [100, 100], [200, 200]]]] },
  croisement: { nom: 'Deux moyennes', icone: 'courbe', aide: 'Une moyenne courte et une longue. Quand la courte passe au-dessus, le mouvement accélère.', neuf: X(20, 50), lecon: 6, champs: [['a', [[10, 10], [20, 20], [50, 50]]], ['sens', [['sur', 'au-dessus'], ['sous', 'en dessous']]], ['b', [[50, 50], [100, 100], [200, 200]]]] },
  rsi: { nom: 'Le RSI', icone: 'rejouer', aide: 'Une note de 0 à 100. Bas, le prix a beaucoup baissé en peu de temps. Haut, il a beaucoup monté.', neuf: R('remonte', 40), lecon: 4, champs: [['sens', [['sous', 'est sous'], ['sur', 'est au-dessus de'], ['remonte', 'repasse au-dessus de'], ['retombe', 'repasse sous']]], ['v', [20, 25, 30, 35, 40, 50, 60, 65, 70, 75, 80].map((v) => [v, v])]] },
  cassure: { nom: 'Un nouveau sommet', icone: 'etoile', aide: 'Le prix sort de la zone où il est resté. Vers le haut, on dit qu’il « casse » son plus haut.', neuf: C(20), lecon: 30, champs: [['sens', [['haut', 'dépasse son plus haut'], ['bas', 'passe sous son plus bas']]], ['n', [[10, 10], [20, 20], [50, 50], [100, 100]]]] },
  macd: { nom: 'Le MACD', icone: 'regles', aide: 'Deux moyennes rapides qui se courent après. Leur croisement montre un changement de rythme.', neuf: M('monte'), lecon: 8, champs: [['sens', [['monte', 'croise vers le haut'], ['baisse', 'croise vers le bas'], ['sur', 'est au-dessus de sa ligne'], ['sous', 'est sous sa ligne']]]] },
  volume: { nom: 'Le volume', icone: 'grille', aide: 'Combien on échange. Un mouvement avec beaucoup de volume pèse plus lourd qu’un autre.', neuf: V(1.5), lecon: 37, champs: [['x', [[1.2, '1,2 fois'], [1.5, '1,5 fois'], [2, '2 fois'], [3, '3 fois']]]] },
};
// les mêmes pièces, dites pour vendre : le nom touché est la condition obtenue
export const SORTIES = {
  tendance: { nom: 'La tendance se retourne', aide: 'Le prix repasse sous sa moyenne.', neuf: T(50, 'sous') },
  croisement: { nom: 'Deux moyennes se croisent', aide: 'La moyenne courte passe sous la longue : la baisse prend de la vitesse.', neuf: X(20, 50, 'sous') },
  rsi: { nom: 'Le prix a beaucoup monté', aide: 'Le RSI, une note de 0 à 100, dépasse 70.', neuf: R('sur', 70) },
  cassure: { nom: 'Un nouveau plus bas', aide: 'Le prix passe sous le plus bas de ces derniers temps.', neuf: C(20, 'bas') },
  macd: { nom: 'Le MACD se retourne', aide: 'Ses deux moyennes rapides se croisent vers le bas.', neuf: M('baisse') },
};
export function direCondition(x, b = 'j') {
  const n = (v) => i(un(b, v));
  switch (x.k) {
    case 'tendance': return `le prix est ${i(x.sens === 'sous' ? 'en dessous' : 'au-dessus')} de sa moyenne de ${n(x.n)}`;
    case 'croisement': return `la moyenne de ${n(x.a)} est ${i(x.sens === 'sous' ? 'en dessous' : 'au-dessus')} de celle de ${n(x.b)}`;
    case 'rsi': return `le RSI ${{ sous: `est sous ${i(x.v)}`, sur: `est au-dessus de ${i(x.v)}`, remonte: `repasse au-dessus de ${i(x.v)}`, retombe: `repasse sous ${i(x.v)}` }[x.sens]}`;
    case 'cassure': return x.sens === 'bas' ? `le prix passe sous son plus bas de ${n(x.n)}` : `le prix dépasse son plus haut de ${n(x.n)}`;
    case 'macd': return `le MACD ${{ monte: i('croise') + ' sa ligne vers le haut', baisse: i('croise') + ' sa ligne vers le bas', sur: 'est ' + i('au-dessus') + ' de sa ligne', sous: 'est ' + i('sous') + ' sa ligne' }[x.sens]}`;
    default: return `le volume dépasse ${i(fois(x.x) + ' fois')} sa moyenne`;
  }
}
export const sansTrou = (t) => t.replace(/<\/?i>/g, '');
export const enListe = (l, et = 'et') => (l.length > 1 ? `${l.slice(0, -1).join(', ')} ${et} ${l[l.length - 1]}` : l[0] || '');
// une distance, jamais une durée : « 2 journées ordinaires » se lisait comme deux jours d'attente
const ORDINAIRE = { s: 'une semaine ordinaire', q: 'un quart d’heure ordinaire', m: 'cinq minutes ordinaires' }, unOrdinaire = (b) => ORDINAIRE[b] || 'une journée ordinaire', FOIS = { 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' }, enFois = (n) => `${FOIS[n] || fois(n)}\u00a0fois`;
export const journees = (n, b = 'j') => (n === 1 ? `le mouvement d’${unOrdinaire(b)}` : `${enFois(n)} le mouvement d’${unOrdinaire(b)}`).replace('d’cinq', 'de cinq');
// un seul actif : le pourcentage se calcule, on le dit. Plusieurs : chacun a le sien
export const recule = (s, balise = i) => (s.actifs.length === 1 ? `d’${balise(`environ ${nb(s.stop * ordinaire(s.actifs[0], s.bougie), vite(s.bougie) ? 2 : 1)}\u202f%`)}` : `de ${s.stop === 1 ? '' : balise(enFois(s.stop)) + ' '}ce qu’il parcourt en ${unOrdinaire(s.bougie)}`);
export const direSorties = (s) => [`le prix ${s.sens === 'vente' ? 'monte' : 'recule'} ${recule(s)}${s.suit ? ', depuis son meilleur prix' : ''}`, ...(libre(s) ? [] : [`je gagne ${i(fois(s.but) + ' fois')} ce que je risque`]), ...(s.sortie ? [direCondition(s.sortie, s.bougie)] : []), passes(s.bougie, s.duree), ...(vite(s.bougie) ? [i('la journée se termine')] : [])];
export const direConditions = (s) => { const l = s.conditions.map((x) => direCondition(x, s.bougie)), et = s.lien === 'une' ? 'ou quand' : 'et que'; return l.length > 1 ? `${l.slice(0, -1).join(', ')}, ${et} ${l[l.length - 1]}` : l[0] || i('…'); };
export const parJour = (b) => ({ m: 'Trois achats par jour au plus. Après, on s’arrête.', q: 'Un seul achat par jour.' })[b] || '';
// la même règle, sans un seul mot de métier : c'est elle que l'on lit d'abord
export function simple(x, b = 'j') {
  switch (x.k) {
    case 'tendance': return x.sens === 'sous' ? 'le prix est plutôt en baisse' : 'le prix est plutôt en hausse';
    case 'croisement': return x.sens === 'sous' ? 'la baisse prend de la vitesse' : 'la hausse prend de la vitesse';
    case 'rsi': return { sous: x.v <= 35 ? 'il vient de beaucoup baisser' : x.v <= 50 ? 'il a plutôt baissé ces derniers temps' : 'il n’a pas trop monté ces derniers temps', sur: x.v >= 60 ? 'il vient de beaucoup monter' : 'il a plutôt monté ces derniers temps', remonte: x.v <= 50 ? 'il a baissé puis repart' : 'il accélère vers le haut', retombe: x.v >= 60 ? 'il avait beaucoup monté et s’essouffle' : 'il perd son élan' }[x.sens];
    case 'cassure': return `${x.sens === 'bas' ? 'il passe sous son plus bas' : 'il dépasse son plus haut'} des ${x.n} ${b === 'j' ? 'derniers jours' : `dernières ${unites(b)}`}`;
    case 'macd': return ['monte', 'sur'].includes(x.sens) ? 'le mouvement se tourne vers le haut' : 'le mouvement se tourne vers le bas';
    default: return 'on en échange bien plus que d’habitude';
  }
}
// se lit après « quand » : « quand le prix monte, et qu'il a baissé puis repart »
export const simplement = (s) => { const [un, ...l] = new Set(s.conditions.map((x) => simple(x, s.bougie))), que = (t) => (/^(il|on)\b/.test(t) ? `qu’${t}` : `que ${t}`); return !un ? '…' : [un, ...l.map((t, i) => (s.lien === 'une' ? `ou bien quand ${t}` : `${i === l.length - 1 ? 'et ' : ''}${que(t)}`))].join(', '); };
// la même condition, dite au moment de vendre
const enSortie = (x, b) => (x.k === 'tendance' ? `il se met à ${x.sens === 'sous' ? 'baisser' : 'monter'}` : x.k === 'rsi' && x.sens === 'remonte' ? 'il est remonté' : x.k === 'rsi' && x.sens === 'sur' && x.v >= 60 ? 'il a beaucoup monté' : simple(x, b));
export const simplesSorties = (s) => enListe([`le prix ${s.sens === 'vente' ? 'monte' : 'baisse'} trop`, ...(libre(s) ? [] : ['j’ai assez gagné']), ...(s.sortie ? [enSortie(s.sortie, s.bougie)] : []), 'le temps est écoulé'], 'ou');
// les mots de métier que cette stratégie emploie, chacun en une phrase
export function motsDe(s) {
  const l = [], tout = [...s.conditions, ...(s.sortie ? [s.sortie] : [])], a = (...k) => tout.some((x) => k.includes(x.k)), id = s.actifs[0], b = s.bougie;
  if (a('rsi')) l.push(['RSI', 'Une note de 0 à 100. Sous 30, le prix a beaucoup baissé en peu de temps ; au-dessus de 70, il a beaucoup monté.']);
  if (a('tendance', 'croisement')) l.push(['Moyenne', `Le prix moyen des derniers temps, recalculé chaque ${{ s: 'semaine', q: 'bougie', m: 'bougie' }[b] || 'jour'} : si le prix est au-dessus, il monte plutôt.`]);
  if (a('cassure')) l.push(['Plus haut, plus bas', 'Le prix le plus élevé, ou le plus faible, atteint pendant la période donnée.']);
  if (a('macd')) l.push(['MACD', 'Deux moyennes rapides qui se suivent : quand elles se croisent, le mouvement change souvent de rythme.']);
  if (a('volume')) l.push(['Volume', 'La quantité échangée : un mouvement avec beaucoup de volume pèse plus lourd qu’un autre.']);
  if (vite(b)) l.push(['Bougie', `Un petit dessin qui résume ${VITE[b].pas} minutes de prix.`]);
  if (id && s.actifs.length > 1) l.push([{ s: 'Semaine ordinaire', q: 'Quart d’heure ordinaire', m: 'Cinq minutes ordinaires' }[b] || 'Journée ordinaire', `Ce n’est pas une durée, c’est une distance : ce que le prix parcourt d’habitude, par exemple ${nb(ordinaire(id, b), vite(b) ? 2 : 1)}\u202f% pour ${leNom(actif(id))}.`]);
  l.push(['Stop', 'Le prix où l’on sort si l’on s’est trompé, choisi avant d’acheter : c’est lui qui limite la perte.']); return l;
}
/** La même, sans un mot de métier : pour qui débute. */
export const phraseSimple = (s) => `J’achète quand ${simplement(s)}. Je vends si ${simplesSorties(s)}.`;
export const phraseRegle = (s) => `J’achète quand ${direConditions(s)}. Je sors si ${enListe(direSorties(s), 'ou')}.`;
// en trois mots, pour une étiquette
export const court = (x) => ({ tendance: () => `Prix ${x.sens === 'sous' ? '<' : '>'} moyenne ${x.n}`, croisement: () => `Moyenne ${x.a} ${x.sens === 'sous' ? '<' : '>'} ${x.b}`, rsi: () => `RSI ${{ sous: '<', sur: '>', remonte: 'repasse', retombe: 'retombe à' }[x.sens]} ${x.v}`, cassure: () => `Plus ${x.sens === 'bas' ? 'bas' : 'haut'} de ${x.n}`, macd: () => 'MACD', volume: () => `Volume x${fois(x.x)}` })[x.k]();

// la même, en abrégé, pour qui trade déjà : « Clôture > MM50 », « 2 ATR », « 1,5 R »
export const TAILLE = { j: '1 jour', s: '1 semaine', q: '15 min', m: '5 min' };
export const abreger = (x) => ({ tendance: () => `Clôture ${x.sens === 'sous' ? '&lt;' : '&gt;'} MM${x.n}`, croisement: () => `MM${x.a} ${x.sens === 'sous' ? '&lt;' : '&gt;'} MM${x.b}`, rsi: () => `RSI 14 ${{ sous: '&lt;', sur: '&gt;', remonte: 'repasse &gt;', retombe: 'repasse &lt;' }[x.sens]} ${x.v}`, cassure: () => (x.sens === 'bas' ? `Plus bas de ${x.n} cassé` : `Plus haut de ${x.n} cassé`), macd: () => ({ monte: 'MACD croise à la hausse', baisse: 'MACD croise à la baisse', sur: 'MACD &gt; signal', sous: 'MACD &lt; signal' })[x.sens], volume: () => `Volume &gt; ${fois(x.x)} × moyenne 20` })[x.k]();
// la même condition, pour parier sur la baisse
export const envers = (x) => ({ ...x, ...(x.k === 'rsi' ? { v: 100 - x.v } : {}), ...(x.sens ? { sens: { sur: 'sous', sous: 'sur', haut: 'bas', bas: 'haut', monte: 'baisse', baisse: 'monte', remonte: 'retombe', retombe: 'remonte' }[x.sens] } : {}) });
export function enBref(s) {
  const pese = (f) => { try { return f(); } catch (e) { if (e.id === undefined) throw e; return ''; } }, petit = (t) => (t ? `<small>${t}</small>` : ''), une = (t, v, seul) => `<div${seul ? ' class="regle-de"' : ''}><dt>${t}</dt><dd>${v}</dd></div>`; // ses cours arrivent : le reste se lit déjà
  return `<dl class="bref">${une(s.sens === 'vente' ? 'Vente à découvert' : 'Achat', s.conditions.map(abreger).join(s.lien === 'une' ? ' <i>ou</i> ' : ' <i>et</i> ') || '·', true)}${s.sortie ? une('Sortie sur signal', abreger(s.sortie), true) : ''}${une(s.suit ? 'Stop suiveur' : 'Stop', `${fois(s.stop)} ATR${petit(s.actifs.length === 1 ? pese(() => `${nb(s.stop * ordinaire(s.actifs[0], s.bougie), vite(s.bougie) ? 2 : 1)}\u202f%`) : '')}`)}${une('Objectif', libre(s) ? 'sans' : `${fois(s.but)} R`)}${une('Durée max', `${temps(s.bougie, s.duree)}${petit(vite(s.bougie) ? 'ou fin de séance' : '')}`)}${une('Risque', pese(() => `${fois(Math.round(risqueDit(s) * 100) / 100)}\u202f%`) || '…')}${vite(s.bougie) ? une('Par jour', s.bougie === 'm' ? '3 essais max' : '1 essai max') : ''}</dl>`;
}

/* ---------- ce qu'elle dessine sur un graphique ---------- */
export function poses(s, id) {
  const b = s.bougie || 'j', o = { courbes: [], nappe: null, volume: false, moyenneVolume: null, sous: null }, moy = (n) => { if (!o.courbes.some((c) => c.n === n) && o.courbes.length < 3) o.courbes.push({ n, vals: ind.moyenne(id, n, b), nom: un(b, n) }); };
  for (const x of [...s.conditions, ...(s.sortie ? [s.sortie] : [])]) { if (x.k === 'tendance') moy(x.n); else if (x.k === 'croisement') { moy(x.a); moy(x.b); } else if (x.k === 'cassure' && !o.nappe) { const k = ind.canal(id, x.n, b); o.nappe = { h: k.h, b: k.b, classe: 'canal' }; } else if (x.k === 'rsi' && !o.sous) o.sous = { k: 'rsi', vals: ind.rsi(id, b), seuils: [x.v], nom: 'RSI 14' }; else if (x.k === 'macd' && !o.sous) o.sous = { k: 'macd', ...ind.macd(id, b), nom: 'MACD' }; else if (x.k === 'volume' && aVolume(actif(id))) { o.volume = true; o.moyenneVolume = ind.volume(id, b); } }
  o.courbes.sort((x, y) => x.n - y.n).forEach((c, k) => { c.classe = ['un', 'deux', 'trois'][k]; }); return o;
}

/* ---------- ce que Nord n'accepte pas, et ce qu'il fait remarquer ---------- */
// chaque remarque : { niveau: 'non' | 'attention', ou, texte, mot (pour sa bulle), corrige (ce que « Corriger » change) }
export function garder(s) {
  const l = [], c = s.conditions, non = (ou, mot, texte, corrige) => l.push({ niveau: 'non', ou, mot, texte, corrige }), hum = (ou, mot, texte, corrige) => l.push({ niveau: 'attention', ou, mot, texte, corrige }), sans = (f) => ({ conditions: c.filter((x) => !f(x)) }), b = s.bougie || 'j', cinqB = { s: 'cinq semaines', q: 'cinq bougies', m: 'cinq bougies' }[b] || 'cinq jours';
  if (!c.length) non('conditions', 'Il en faut une.', 'Il manque ce qui vous fait acheter. Une condition suffit pour commencer.');
  if (c.length > 5) non('conditions', 'C’est trop.', 'Cinq conditions au maximum. Au-delà, elles ne sont plus jamais vraies ensemble.', { conditions: c.slice(0, 3) }); else if (c.length > 3 && s.lien !== 'une') hum('conditions', 'Beaucoup, non ?', `${c.length === 4 ? 'Quatre' : 'Cinq'} conditions à la fois, c’est une poignée d’achats en ${recul(b)}. Trois suffisent souvent.`);
  const de = (k) => c.filter((x) => x.k === k); if (s.lien !== 'une') {
    for (const x of de('tendance')) if (x.sens === 'sur' && de('tendance').some((y) => y.sens === 'sous' && y.n === x.n)) non('conditions', 'Impossible.', `Le prix ne peut pas être au-dessus et en dessous de la même moyenne. Il faut choisir.`, sans((y) => y.k === 'tendance' && y.sens === 'sous' && y.n === x.n));
    const bas = de('rsi').filter((x) => x.sens === 'sous').map((x) => x.v), sur = de('rsi').filter((x) => x.sens !== 'sous').map((x) => x.v); if (bas.length && sur.length && Math.max(...sur) >= Math.min(...bas)) non('conditions', 'Impossible.', `Un RSI sous ${Math.min(...bas)} et au-dessus de ${Math.max(...sur)} en même temps, ça n’existe pas.`, sans((y) => y.k === 'rsi' && y.sens === 'sous'));
    if (de('cassure').some((x) => x.sens === 'haut') && de('cassure').some((x) => x.sens === 'bas')) non('conditions', 'Impossible.', 'Un plus haut et un plus bas le même jour : le prix ne sait pas faire les deux.', sans((y) => y.k === 'cassure' && y.sens === 'bas'));
    if (de('cassure').some((x) => x.sens === 'haut') && bas.some((v) => v <= 40)) hum('conditions', 'Ça se contredit.', 'Un nouveau sommet avec un RSI très bas, c’est presque impossible : l’un monte quand l’autre baisse.');
    if (new Set(c.map((x) => JSON.stringify(x))).size < c.length) hum('conditions', 'Deux fois ?', 'Deux conditions identiques n’en font qu’une.', { conditions: c.filter((x, k) => c.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === k) });
  }
  for (const x of de('croisement')) if (x.a >= x.b) non('conditions', 'À l’envers.', `La moyenne courte doit être plus courte que la longue : ${x.a} et ${x.b}, ça ne marche pas.`, { conditions: c.map((y) => (y === x ? X(20, 50, x.sens) : y)) });
  const muets = s.actifs.map(actif).filter((a) => !aVolume(a)); if (de('volume').length && muets.length) non('conditions', 'Pas de volume ici.', muets.length === s.actifs.length && muets[0].monde === 'devises' ? 'Personne ne compte tous les échanges sur les devises. Une condition de volume ne serait jamais vraie.' : `${enListe(muets.map((a) => a.n))} : un indice ne s’échange pas, donc pas de volume. La condition ne serait jamais vraie.`, sans((y) => y.k === 'volume'));
  if (!s.actifs.length) non('actifs', 'Sur quoi ?', 'Choisissez au moins un actif où la rejouer.'); if (s.actifs.length > 5) non('actifs', 'C’est trop.', 'Cinq actifs au maximum par stratégie.', { actifs: s.actifs.slice(0, 5) });
  if (s.stop < .5) non('stop', 'Bien trop près.', `Un stop aussi près saute environ 7 fois sur 10 en ${cinqB}, même si vous aviez raison. Donnez-lui de l’air.`, { stop: CADENCE[b].stop }); else if (s.stop < 1) hum('stop', 'C’est très près.', `Si près du prix, votre stop saute environ une fois sur deux en ${cinqB}, même si vous aviez raison.`, { stop: CADENCE[b].stop }); else if (s.stop > 5) hum('stop', 'C’est très loin.', 'Un stop très loin vous laisse longtemps dans un achat raté.', { stop: vite(b) ? 4 : 3 });
  if (s.but < .5) non('but', 'Trop court.', 'Viser moins de la moitié de votre risque oblige à réussir plus de 7 fois sur 10. Visons plutôt le double.', { but: 2 }); else if (s.but < 1) hum('but', 'Moins que le risque ?', 'Vous risquez plus que vous n’espérez gagner. Il faudra avoir raison très souvent.', { but: 2 }); else if (libre(s)) { if (!s.sortie && !s.suit) hum('but', 'Et on sort quand ?', 'Sans objectif, il faut une autre façon de sortir avec un gain : un stop qui suit le prix, ou une condition.', { suit: true }); } else if (s.but > 5) hum('but', 'C’est ambitieux.', 'Un objectif si loin est rarement touché. La plupart des achats finiront avant.', { but: 3 });
  const court2 = (s.stop * s.but) ** 2 / 2; if (!libre(s) && s.duree < court2) { const max = LIMITE[b][1], ideal = Math.ceil(court2 * 2 / 5) * 5; hum('duree', 'C’est court.', `En ${temps(b, s.duree)}, le prix a rarement le temps d’aller jusqu’à votre objectif.`, ideal <= max ? { duree: ideal } : { duree: max, but: Math.max(.5, Math.min(s.but, Math.floor(Math.sqrt(max * 1.5) / s.stop * 4) / 4)) }); }
  // aux rythmes rapides, les frais d'un aller-retour pèsent autant que le risque lui-même : c'est la première chose à savoir
  if (vite(b) && s.actifs.length && s.stop >= .5) { const [p, a] = presente(s).actifs.map((id) => [2 * frais(id) * 100 / (s.stop * ordinaire(id, b)), actif(id)]).sort((x, y) => y[0] - x[0])[0]; if (p > .15) hum('bougie', 'Et les frais ?', `Sur ${leNom(a)}, les frais prennent ${p > .9 ? 'autant que ce que vous risquez' : `${nb(p * 100, 0)} % de ce que vous risquez`}, à chaque achat. Il faut gagner bien plus souvent pour s’en sortir.`); }
  // aux rythmes rapides, on parle du risque vrai, pas de celui du curseur : c'est le même nombre partout à l'écran
  const rq = risqueDit(s), rqDit = nb(rq, rq % 1 ? 1 : 0), reste = () => euros(dixPertes(rq)[10], 0); if (rq > 5) non('risque', 'Non, c’est trop.', `À ${rqDit} % par achat, dix pertes de suite ne laissent que ${reste()} sur 10 000. Restons à 1 %.`, { risque: 1 }); else if (rq > 2) hum('risque', 'Doucement.', `Dix pertes de suite, ça arrive. À ${rqDit} %, il vous resterait ${reste()} sur 10 000.`, { risque: 1 });
  // ce que pèse un achat dans le compte : risquer 2 % avec un stop tout près, c'est acheter très gros
  if (!vite(b) && s.risque <= 5 && s.stop >= .5 && s.actifs.length) { const vus = presente(s).actifs, gros = vus.map((id) => [part(s, id), actif(id)]).filter(([, a]) => a.unite.trim() !== 'pts' && !['devises', 'or'].includes(a.monde)).sort((x, y) => y[0] - x[0])[0], places = Math.floor(100 / (vus.reduce((t, id) => t + part(s, id), 0) / vus.length)); if (gros && gros[0] > 50) hum('risque', 'C’est un gros achat.', `Avec ce stop, un seul achat ${/^[AEIOUY]/.test(gros[1].n) ? 'd’' : 'de '}${gros[1].n} prendrait ${nb(gros[0], 0)} % du compte. Une action a déjà perdu plus de la moitié de sa valeur en une séance.`, { risque: 1 }); else if (s.risque > 1 && s.actifs.length > 2 && places < 3) hum('risque', 'Vite plein.', `À ${nb(s.risque, s.risque % 1 ? 1 : 0)} % par achat, ${places <= 1 ? 'un seul achat suffit' : 'deux achats suffisent'} à remplir le compte. Et ces actifs baissent souvent ensemble.`, { risque: 1 }); }
  if (b === 's' && s.actifs.length === 1 && ['europe', 'usa'].includes(actif(s.actifs[0]).monde) && aVolume(actif(s.actifs[0]))) hum('actifs', 'Une seule entreprise ?', `Sur des années, une entreprise peut décrocher et ne jamais revenir. Un indice comme le ${actif(s.actifs[0]).monde === 'usa' ? 'S&P 500' : 'CAC 40'} en regroupe des dizaines.`);
  if (s.sens === 'vente') hum('sens', 'Parier sur une baisse ?', 'Vendre pour racheter plus bas : la perte n’a pas de plafond, et les marchés montent plus souvent qu’ils ne baissent.', { sens: 'achat' });
  if (s.versions > 45) hum('versions', 'Stop, on respire.', 'À force de retouches, vous recopiez le passé. Gardez une version, et essayez-la sur d’autres actifs.'); else if (s.versions >= 10) hum('versions', 'Combien d’essais ?', `${s.versions} versions déjà. Plus on en essaie, plus la meilleure doit à la chance.`);
  return l.sort((x, y) => (x.niveau === 'non' ? 0 : 1) - (y.niveau === 'non' ? 0 : 1));
}
// la part du compte que prend un achat, en %
export const part = (s, id) => s.risque / (s.stop * ordinaire(id, s.bougie)) * 100;
// sans emprunter, un achat ne pèse jamais plus que sa part du compte : avec un stop tout près, on risque donc bien moins que 1 %
export const risqueVrai = (s0) => { const s = presente(s0), L = s.actifs.length || 1, place = vite(s.bougie) ? 100 / L : 100; return s.actifs.reduce((x, id) => x + Math.min(s.risque, place * s.stop * ordinaire(id, s.bougie) / 100), 0) / L; };
export const risqueDit = (s) => (vite(s.bougie) ? risqueVrai(s) : s.risque);
// le curseur du risque sert-il à quelque chose ? Avec un stop si près, la place dans le compte décide avant lui
export const risqueReglable = (s) => !vite(s.bougie) || risqueVrai({ ...s, risque: 20 }) > risqueVrai({ ...s, risque: .25 }) * 1.5;
export const interdit = (s) => garder(s).find((x) => x.niveau === 'non');
// combien de fois il faut avoir raison pour ne rien perdre, frais compris
/** Ce que la reprise compte à chaque ordre : « 0,1 % par ordre », « de 0,02 à 0,1 % par ordre, et 0,4 % de taxe à l'achat ». */
export function tarifDe(s) {
  const l = s.actifs.map((id) => frais(id) * 100), t = s.sens === 'vente' ? 0 : Math.max(0, ...s.actifs.map((id) => taxe(id, s.bougie))) * 100, a = Math.min(...l), b = Math.max(...l), n = (v) => nb(v, v < .1 ? 2 : 1);
  return `${a === b ? n(a) : `de ${n(a)} à ${n(b)}`} % par ordre${t ? `, et ${n(t)} % de taxe à l’achat` : ''}`;
}
export const aReussir = (but, id = 'or', b = 'j', stop = 2) => { const x = 2 * frais(id) * 100 / (ordinaire(id, b) * stop); return Math.min(100, (1 + x) / (1 + but) * 100); };

/* ---------- ce que l'on peut en dire, honnêtement ---------- */
export function verdict(r, h, b = 'j') {
  if (!r.faits) return ['jamais', 'Elle n’achète jamais.', `Vos conditions ne sont jamais vraies ensemble sur ces ${recul(b)}. Enlevez-en une, ou desserrez un réglage.`, 'Elle ne se\ndéclenche jamais.'];
  if (r.faits < 30) return ['peu', 'Trop peu d’achats pour conclure.', `${r.faits === 1 ? 'Un seul achat' : `${r.faits} achats`}, c’est peu : la chance suffit à faire un beau résultat, ou un mauvais.`, 'Trop peu\npour conclure.'];
  const rang = h ? h.rang : 50; if (r.haut < 0) return ['perd', 'Elle perd, et ce n’est pas la malchance.', 'Sur ces prix-là, elle perd assez souvent pour que le hasard ne l’explique plus.', 'Celle-là perd.\nÇa s’apprend aussi.'];
  if (r.bas > 0 && rang >= 90) return ['tient', 'Elle tient, sur ce passé-là.', `Elle fait mieux que ${Math.round(rang)} tirages au sort sur 100. Reste à voir si elle tient encore demain : ça, personne ne le sait.`, 'Elle tient,\nsur ce passé-là.'];
  const T = (r.fin / 10000 - 1) * 100; // la phrase se lit juste au-dessus de ce chiffre : elle doit aller avec lui
  return ['flou', T >= 15 ? 'Elle gagne sur ce passé-là, mais la chance suffirait.' : T >= 2 ? 'Elle gagne un peu, mais la chance suffirait.' : T > -2 ? 'Presque rien gagné, presque rien perdu.' : T > -15 ? 'Elle perd un peu, et la malchance suffirait.' : 'Elle perd sur ce passé-là, mais la malchance suffirait.', `Avec des achats tirés au sort, on aurait fait ${rang >= 50 ? 'moins bien' : 'mieux'} ${Math.round(rang >= 50 ? rang : 100 - rang)} fois sur 100. ${rang >= 90 ? 'C’est encourageant, pas une preuve.' : 'Ce n’est pas assez pour conclure.'}`, 'Difficile de\ntrancher.'];
}

/* ---------- les questions de Nord ---------- */
export const QUESTIONS = [
  { id: 'terrain', q: 'Sur quel marché ?', mot: 'On commence\npar le décor.' },
  { id: 'rythme', q: 'À quel rythme ?', mot: 'Tirez le levier.\nTout le reste suit.' },
  { id: 'idee', q: 'Quelle idée tester ?', mot: { minutes: 'En quelques minutes,\non suit un à-coup.', jour: 'Dans la journée,\non guette le rebond.', semaines: 'Trois idées,\nvieilles comme\nla Bourse.', annees: 'Sur des années,\nc’est la grande\ntendance qui compte.' }, l: IDEES.map((x) => [x.id, x.nom, x.dit]), dit: { hausse: 'Monter dans\nle train.', creux: 'Attendre qu’il\nsouffle.', sommet: 'Suivre l’élan.' } },
  { id: 'risque', q: 'Combien risquer ?', aide: 'La perte prévue si un achat se passe mal, sur 10 000 € fictifs.', mot: 'La question la\nplus importante.', l: [[.5, 'Environ 50 €', '0,5 % du compte'], [1, 'Environ 100 €', '1 % du compte, pour commencer'], [2, 'Environ 200 €', '2 % du compte']], libre: true, dit: { .5: 'Prudent.\nJ’aime bien.', 1: 'C’est le mien\naussi.', 2: 'D’accord, mais\npas plus.' } },
  { id: 'gains', q: 'Que préférez-vous ?', mot: 'L’un ne va pas\nsans l’autre.', l: [[1, 'Des petits gains, plus souvent'], [2, 'Un équilibre'], [3, 'De grands gains, plus rares']], dit: { 1: 'Il faudra viser\njuste.', 2: 'Le milieu,\nça se défend.', 3: 'Il faudra tenir\npendant les creux.' } },
];
export const REPONSES = { terrain: null, rythme: 'semaines', idee: 'creux', risque: 1, gains: 2 };
export const questionsDe = (r) => QUESTIONS.filter((q) => (q.id !== 'risque' || !vite(BOUGIE[r?.rythme])) && (q.id !== 'gains' || r?.rythme !== 'annees')), // sur des années, pas d’objectif : on suit la tendance
  motDe = (q, r) => (typeof q.mot === 'string' ? q.mot : q.mot[r.rythme]);
// l'idée qui va avec ce rythme passe devant ; et pour chaque gain visé, combien de fois il faut avoir raison, frais compris
export const ideesDe = (rythme) => [...IDEES].sort((x, y) => (y.id === TYPE[rythme]) - (x.id === TYPE[rythme]));
const VISE = (b, g) => (b === 's' ? SANS : vite(b) ? { 1: 1, 2: 1.5, 3: 2.5 }[g] || g : g);
export const reussirDe = (r, g) => { const b = BOUGIE[r.rythme] || 'j', l = presente({ bougie: b, actifs: cinq(r.terrain) }).actifs; return Math.round(l.reduce((x, id) => x + aReussir(VISE(b, g), id, b, CADENCE[b].stop), 0) / l.length); };
// les réponses remplissent les réglages. « Partir d'une idée » passe aussi par ici : la même idée donne les mêmes règles
export function composer(r) {
  const b = BOUGIE[r.rythme] || 'j', x = IDEES.find((y) => y.id === r.idee) || IDEES[1], k = CADENCE[b];
  const conditions = b === 's' ? { hausse: [T(50)], creux: [T(50), R('remonte', 50)], sommet: [C(50)] }[x.id] : vite(b) ? { hausse: [T(50), X(10, 50)], creux: [T(b === 'q' ? 200 : 50), R('remonte', 40)], sommet: [C(20), V(1.5)] }[x.id] : copie(x.s.conditions);
  return ajuster(neuve(r.terrain, { nom: x.nom, conditions, bougie: b, stop: b === 'j' ? x.s.stop : k.stop, but: VISE(b, r.gains), duree: b === 'j' ? x.s.duree : k.duree, sortie: b === 's' ? T(50, 'sous') : null, risque: vite(b) ? 1 : r.risque, actifs: r.actifs?.length ? r.actifs : cinq(r.terrain, conditions) }));
}
export const remarques = (r) => [...(vite(BOUGIE[r.rythme]) ? ['À ce rythme, les frais comptent autant que l’idée. Je vous les montrerai à part.'] : []), ...(r.rythme === 'annees' ? ['Pas d’objectif de gain : on garde tant que la tendance tient. Entre deux achats, ne rien faire, c’est normal.'] : [])];

/* ---------- les siennes ---------- */
// ce qui n'est pas une règle : le numéro donné par le serveur (n), et pourquoi il ne la surveille pas (sourde)
export const nette = ({ n, sourde, ...s }) => s;
export const saine = (s) => !!s && Array.isArray(s.conditions) && s.conditions.length <= 5 && s.conditions.every((x) => x && PIECES[x.k]) && Array.isArray(s.actifs) && s.actifs.length > 0 && s.actifs.length <= 5 && s.actifs.every((id) => actif(id)) && MONDES.some((m) => m.id === s.monde) && (!s.bougie || !!RYTHME[s.bougie]) && [s.stop, s.but, s.duree, s.risque].every((v) => Number.isFinite(v) && v > 0);
const vues = new WeakSet(); export const MAX = 10, PLEIN = 'Dix stratégies au maximum. Retirez-en une pour en créer une autre.', pleine = (c) => siennes(c).length >= MAX;
// deux stratégies ne portent jamais le même nom : la seconde devient « … 2 »
const autreNom = (pris, nom) => { if (!pris.includes(nom)) return nom; const base = nom.replace(/ \d{1,2}$/, ''); for (let k = 2; ; k++) { const x = `${base.slice(0, 33 - String(k).length)} ${k}`; if (!pris.includes(x)) return x; } };
export const nomLibre = (c, nom, sauf) => autreNom(siennes(c).filter((x) => x !== sauf).map((x) => x.nom), nom);
// Le compte d'exemple arrive avec une stratégie ; un compte neuf, sans aucune. Dix au plus, comme sur le site.
export function siennes(c) {
  if (!Array.isArray(c.strategies)) c.strategies = c.neuf ? [] : [{ ...depart(c.ici), nom: 'Ma première stratégie' }];
  if (!vues.has(c.strategies)) {
    const pris = [], l = c.strategies, bonnes = l.filter(saine), la = l[Math.min(c.active || 0, l.length - 1)];
    // un compte d'avant n'avait qu'un interrupteur pour toutes, et comptait chaque geste comme une version : la surveillance reste à sa stratégie active, le compte des versions repart de un
    c.strategies = bonnes.map((s) => { const nom = autreNom(pris, String(s.nom || 'Ma stratégie').slice(0, 34)); pris.push(nom); return { ...BASE, ...s, nom, ...(s.veille === undefined ? { veille: !!c.regleOn && s === la, versions: 1 } : {}) }; }).slice(0, MAX); vues.add(c.strategies);
    c.active = Math.max(0, Math.min(bonnes.indexOf(la), c.strategies.length - 1)); c.regleOn = !!c.strategies[c.active]?.veille;
  }
  return c.strategies;
}
// une de plus : elle devient celle que l'on regarde, et Nord ne la surveille pas encore. À dix, on rend null : rien n'est jamais effacé pour faire de la place.
export const ajouter = (c, s) => { const l = siennes(c); if (l.length >= MAX) return null; const x = { ...nette(copie(s)), nom: nomLibre(c, s.nom || 'Ma stratégie'), versions: 1, veille: false }; l.push(x); choisir(c, l.length - 1); return x; };
export const active = (c) => { const l = siennes(c); return l[Math.min(c.active || 0, l.length - 1)] || null; };
// Chaque stratégie a son interrupteur, s.veille. c.regleOn en est le reflet pour la stratégie active : c'est lui que lisent, et parfois changent, les autres écrans.
export const veille = (c, s) => !!s && (s === active(c) ? !!c.regleOn : !!s.veille);
// Nord n'en surveille qu'une à la fois, comme sur le serveur
export const veiller = (c, s, oui) => { if (!s) return; if (oui) for (const x of siennes(c)) if (x !== s) x.veille = false; if (oui && s !== active(c)) c.regleOn = false; s.veille = !!oui; if (s === active(c)) c.regleOn = s.veille; };
export const choisir = (c, i) => { const l = siennes(c), avant = active(c); if (avant && l.indexOf(avant) !== i) avant.veille = !!c.regleOn; c.active = Math.max(0, Math.min(i, l.length - 1)); c.regleOn = !!l[c.active]?.veille; };
export const retirer = (c, i) => { const l = siennes(c), s = active(c); if (s) s.veille = !!c.regleOn; const [x] = l.splice(i, 1), k = l.indexOf(s); c.active = k >= 0 ? k : Math.max(0, Math.min(i, l.length - 1)); c.regleOn = !!l[c.active]?.veille; return x; };
export const remettre = (c, i, x, etait) => { const l = siennes(c), s = active(c); if (l.length >= MAX) return false; if (s) s.veille = !!c.regleOn; x.nom = nomLibre(c, x.nom); l.splice(i, 0, x); c.active = l.indexOf(etait ? x : s || x); c.regleOn = !!l[c.active].veille; return true; };
// des règles changées et gardées : une version de plus. Un nouveau nom seul n'en est pas une
const reglesDe = (s) => JSON.stringify({ ...nette(s), nom: '', versions: 0, veille: 0 });
export const cleDe = (s) => JSON.stringify({ ...nette(s), versions: 0, veille: 0 });
export const changer = (c, neuf) => { const l = siennes(c), s = active(c), x = { ...nette(copie(neuf)), nom: nomLibre(c, neuf.nom, s), veille: veille(c, s) && !vite(neuf.bougie), versions: (s.versions || 1) + (reglesDe(neuf) === reglesDe(s) ? 0 : 1), ...(s.n ? { n: s.n } : {}) }; l[l.indexOf(s)] = x; c.regleOn = x.veille; return x; };
// celle que l'on rejoue sur un actif : la sienne si elle est de ce marché, sinon une autre de ce marché, sinon la sienne quand même, sinon le réglage de départ
export const pour = (c, a) => { const s = active(c); return (s && s.monde === a.monde && s) || siennes(c).find((x) => x.monde === a.monde) || s || depart(a.monde, c.rythme); };
// la même, sur un seul actif ; le volume est mis de côté là où il n'existe pas
export const surLui = (s, id) => ajuster({ ...copie(s), actifs: [id] });

/* ---------- comprendre une phrase ---------- */
const SENS = { sur: /au.?dessus|superieur|depasse|plus haut que|>/, sous: /en.?dessous|\bsous\b|inferieur|passe sous|</, remonte: /re(passe|monte|part)|rebond/ };
const plat = (t) => ' ' + String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'/&]/g, ' ').replace(/(\d)[\u00a0\u202f ](?=\d{3}\b)/g, '$1').replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ') + ' ';
const LETTRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10, quinze: 15, vingt: 20, trente: 30, cinquante: 50, cent: 100 }, proche = (v, l) => l.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const REFUS = [
  [/doubl\w*.{0,40}(perd|perte|baiss|chaque|coup)|(perd|perte|baiss|chaque).{0,40}doubl|martingale|moyenner? a la baisse|renforc\w* a la baisse/, 'Doubler après une perte ? Au septième achat, votre compte ne suit plus. Je dis non.', 'On garde la même mise à chaque fois.'],
  [/\btout (miser|mettre|mon|le compte|l argent|sur)|all.?in|\b(mis\w*|mets?|mettre|plac\w*|investi\w*) tout|toutes mes economies/, 'Tout sur un seul achat ? Une action du CAC 40 a déjà perdu plus de la moitié de sa valeur en une séance. Je dis non.', 'On risque 1 % du compte par achat.'],
  [/sans stop|pas de stop|jamais de stop|jamais vendre a perte|ne vend\w* (jamais|pas) a perte/, 'Sans stop, un seul mauvais achat peut tout emporter. Il en faut un.', 'Le stop est à deux fois le mouvement d’une journée ordinaire.'],
  [/(\d+) ?(?:%|pour ?cent) (?:par|chaque) (?:jour|semaine|mois)|a coup sur|garanti|sans (aucun )?risque|devenir riche|gagner a tous les coups|toujours gagn/, 'Ça, personne ne peut le promettre. Ni moi, ni un site, ni un ami bien informé.', 'On regarde ce que vos règles auraient donné, en bien comme en mal.'],
  [/haute frequence|(chaque|en une|par|une) seconde|quelques secondes/, 'Là, vous seriez face à des machines qui décident en un millième de seconde. Je dis non.', 'Au plus court, on lit des bougies de 5 minutes.'],
  [/emprunt|a credit|pret bancaire/, 'Jamais avec de l’argent emprunté. Même pour s’entraîner à y penser.', 'On reste sur vos 10 000 € fictifs.'],
];
const VIFS = [['m', /scalp|toutes les (\d+ )?minutes|chaque minute|(en|garde\w*|pendant|apres|au bout d\w*) (une|quelques|\d+) minutes?|bougies? (de|en) (1|5) ?min/], ['q', /day.?trad|intraday|dans la journee|avant (le|ce) soir|dans la seance|avant la (cloture|fermeture)|bougies? (de|en) (15|30) ?min|(en|garde\w*|pendant|apres|au bout d\w*) (une|quelques|\d+) heures?/], ['s', /long terme|des annees|plusieurs annees|pendant (\d+|quelques) ans|garde\w* (\d+|quelques) ans|retraite|bougies? (par|de) semaine|chaque semaine|hebdo|une fois par (semaine|mois)/], ['j', /moyen terme|quelques semaines|chaque soir|une fois par jour|bougies? (par|de) jour/]];
// les fautes les plus courantes, et l'écriture des messages
const HAUSSE = '(?:re)?mont\\w*|grimp\\w*|augment\\w*|progress\\w*|hauss\\w*|decoll\\w*|envol\\w*', BAISSE = '(?:re)?baiss\\w*|(?:re)?descen\\w*|(?:re)?chut\\w*|(?:re)?tomb\\w*|recul\\w*|per(?:d|t)\\w*|plong\\w*|dimin\\w*|degringol\\w*|effondr\\w*';
const FAUTES = [[/\bpour ?cents?\b/g, '%'], [/\bj ?ach\w*/g, 'j achete'], [/\b(ache?te?s?|achett\w*|achtes?|ajetes?)\b/g, 'achete'], [/\b(kan|kand|qan|quan|qand|cand|qd|qnd|quant)\b/g, 'quand'], [/\b(ke|k|q)\b/g, 'que'], [/\b(des?cend?|des?ss?end|desent|descent|descant)\b/g, 'descend'], [/\b(bess?e?|baise)\b/g, 'baisse'], [/\b(re)?mont\b/g, '$1monte'], [/\b(re)?v[ae]n[dt]?s?\b(?! d ouest)/g, '$1vend'], [/\b(re)?vandre\b/g, '$1vendre'], [/\bpri\b/g, 'prix'], [/\bpa\b/g, 'pas'], [/\b(au|en).?(dessu)s?\b/g, '$1 $2s'], [/\ben.?dessous?\b/g, 'en dessous'], [/\bcherr?e?s?\b/g, 'cher'], [new RegExp(`\\bsa (?=(?:(?:ne|n|se|s|a|va|commence a|recommence a|redevient|devient|fait que) )*(?:${HAUSSE}|${BAISSE}|repart|rebond|remont|souffl|cass|bouge))`, 'g'), 'ca ']];
const corriger = (t) => FAUTES.reduce((x, [re, par]) => x.replace(re, par), t);
// « ne monte pas » n'est pas « monte » : on retourne ce que l'on sait retourner, et l'on retire le reste plutôt que de le lire à l'envers
function sansNe(t) {
  const dit = []; let flou = false, jamais = false; const note = (a, b) => { dit.push(`« ${a} » : j’ai lu « ${b} ».`); }, H = `(?:${HAUSSE})`, B = `(?:${BAISSE})`, r = (s) => new RegExp(s, 'g');
  t = t.replace(/\b(?:je )?ne (?:re)?(?:vends?|sors) (?:pas|jamais) tant que/g, 'je garde tant que').replace(/\bne ((?:re)?vends?) (?:pas|jamais|plus)\b/g, '$1');
  t = t.replace(/\b(?:je )?(?:n achete\w*|ne (?:veux|vais|dois|faut) pas acheter|jamais acheter) ?(?:pas|plus|jamais)?(?! que)[^.,;]*?(?= et j|[.,;] | mais |\s*$)/g, (x) => { if (!/pas|plus|jamais/.test(x)) return x; jamais = true; return ' '; });
  t = t.replace(r(`(?:\\b(?:ne|n) )?(?:\\b(?:a|est|s est) )?(?:${H}|${B}) pas (?:beaucoup|trop|assez|fort|vite|encore|tellement)\\b`), () => { flou = true; return ' '; }).replace(r(`\\b(?:(?:n|ne) )?(?:(?:a|est|s est) )?pas (?:beaucoup|trop|assez|encore|tellement) (?:${H}|${B})`), () => { flou = true; return ' '; });
  const sens = (x, H1) => { const plus = / plus\b/.test(x); if (H1) { note(plus ? 'ne monte plus' : 'ne monte pas', 'baisse'); return ' xbas '; } note(plus ? 'ne baisse plus' : 'ne baisse pas', plus ? 'repart' : 'monte'); return plus ? ' repart ' : ' xhaut '; };
  for (const [M1, h] of [[H, true], [B, false]]) t = t.replace(r(`\\b(?:ne|n) (?:se |s |a |est |s est )?${M1} (?:pas|plus|jamais)\\b(?! de| que|[^a-z]*\\d)`), (x) => sens(x, h)).replace(r(`\\b(?:ne|n) (?:s )?(?:a|est|fait|va|cesse) (?:pas |plus |jamais )(?:que )?(?:de )?${M1}`), (x) => sens(x, h)).replace(r(`(?<=\\b(?:ca|il|elle|prix|cours) )${M1} (?:pas|plus(?= *$| *[.,;]| et ))\\b(?! de| que|[^a-z]*\\d)`), (x) => sens(x, h));
  t = t.replace(r(`\\b(?:arrete\\w*|cesse\\w*|fini\\w*) de ${B}`), ' repart ').replace(r(`\\b(?:arrete\\w*|cesse\\w*|fini\\w*) de ${H}`), ' xbas ');
  t = t.replace(/\b(?:n est |est |c est )?(?:pas|plus) (au dessus|en dessous|sous)\b/g, (x, s) => (s === 'au dessus' ? 'en dessous' : 'au dessus')).replace(/\bne (?:depasse|passe|repasse|franchit|casse) (?:pas|plus) (au dessus|en dessous|sous)?(?=[^.,;]{0,12}moyenne)/g, (x, s) => (s && s !== 'au dessus' ? ' au dessus ' : ' en dessous ')).replace(/\b(?:n est |c est )?pas (?:tres |trop |si )?(cher|haut|eleve)\b/g, ' pas cher ').replace(/\b(?:n est |c est )pas (?:tres |trop |si )?bas\b/g, ' prix haut ');
  t = t.replace(/\b(?:ne|n) [^.,;]{1,24}? (?:pas|plus|jamais|aucune?)\b[^.,;]*?(?=[,;.] | et | mais | puis | quand |\s*$)/g, (x) => { if (!/risqu|sais|suis|connai|veu|peu|perd|ai /.test(x)) flou = true; return ' '; });
  return { t, dit, flou, jamais };
}
const VENTE = /\b(?:je )?(?:(?:l |les? |la )?(?:re)?(?:vends?|vendre)|sors|sortir)\b|\bje m en vais|\bje coupe|\b(?:je )?(?:prends?|prendre|encaisse\w*) (?:mes|les) (?:gains?|benefices?|profits?)/, NOMBRES = new RegExp(`(?:\\b(?:${HAUSSE}|${BAISSE}|gagn\\w*|pris|prend\\w*|fait|objectif|stop)[^.,;\\d]{0,14}|[+-] ?|\\ba )[+-]?\\d+(?:\\.\\d+)?(?: ?%)?|\\b(?:au bout d[eu]|apres|pendant|garde\\w*|dans)[^.,;\\d]{0,12}\\d+ ?[a-z]+|\\d+(?:\\.\\d+)? ?(?:%|fois)[^.,;]*`, 'g');
// la phrase se coupe en deux : ce qui fait acheter, ce qui fait vendre
function couper(t) {
  const coupe = t.search(VENTE), ach = t.search(/\bachet|\bj entre/); if (coupe < 0) return { A: t, B: ' ' + (t.match(/(stop|objectif|je garde|au bout|apres \d|je risque|perdre (?:plus de |de )?\d).*/)?.[0] || '') + ' ', vend: false };
  if (ach > coupe) { const av = t.slice(0, coupe); return { A: t.slice(ach), B: (/\b(si|quand|des que|lorsque)\b/.test(av) ? av : ' ') + t.slice(coupe, ach), vend: true }; }
  let A = t.slice(0, coupe), B = t.slice(coupe); // « …, si ça perd 5 % je vends » : la condition est avant le verbe
  if (!/\b(si|quand|des que|lorsque|apres|au bout|a|\d+)\b/.test(B.replace(VENTE, ''))) { const l = [...A.matchAll(/\b(si|quand|des que|lorsque)\b/g)]; if (l.length > 1) { const k = l[l.length - 1].index; B = ' ' + A.slice(k) + B; A = A.slice(0, k); } }
  return { A, B, vend: true };
}
// ce que « vendre quand… » veut dire pour le moteur. Rend une condition, ou null : on ne devine pas
function lireVente(brut, conditions) {
  let x; const v = brut.replace(VENTE, ' '), n = (d) => proche((x = v.match(/(\d{2,3}) ?(?:jours|seances|semaines|bougies|dernier)/)) ? +x[1] : d, [10, 20, 50, 100]);
  if (/moyenne/.test(v)) return T(proche((x = v.match(/moyenne[^.\d]{0,22}(\d{2,3})/)) ? +x[1] : 50, [20, 50, 100, 200]), /dessus|depasse|superieur/.test(v) ? 'sur' : 'sous');
  if (/\brsi\b/.test(v) || (conditions.some((y) => y.k === 'rsi') && /(dessus|depasse|sous|atteint|arrive|passe)( de| a)? ([2-8]\d)\b(?! ?(%|euro|dollar|jour|seance|semaine))/.test(v))) { const w = proche((x = v.match(/\b(\d{2})\b/)) ? +x[1] : 70, [20, 25, 30, 35, 40, 50, 60, 65, 70, 75, 80]); return R(/repasse (sous|en dessous)|retombe/.test(v) ? 'retombe' : SENS.sous.test(v) || /descend|baisse/.test(v) ? 'sous' : 'sur', w); }
  if (/macd/.test(v)) return M(/monte|haut/.test(v) ? 'monte' : 'baisse');
  if (/plus bas (de|depuis|des|sur)|nouveau (plus )?(bas|creux)/.test(v)) return C(n(20), 'bas'); if (/plus haut (de|depuis|des|sur)|record|nouveau sommet/.test(v)) return C(n(20), 'haut');
  const w = v.replace(NOMBRES, ' '), ou = (re) => { const k = w.search(re); return k < 0 ? 1e9 : k; };
  if (/\b(haut|cher|eleve|trop monte|beaucoup monte)\b/.test(w) && !/pas cher/.test(w) || new RegExp(`(?:${HAUSSE}) (?:trop|beaucoup|fort)`).test(w)) return R('sur', 70);
  const b = ou(new RegExp(`\\b(?:${BAISSE})|\\bxbas\\b|retourn|essouffl|faibli|ralenti|souffle`)), h = ou(new RegExp(`\\b(?:${HAUSSE})|\\bxhaut\\b|repart|rebond`)); if (b === h) return null;
  const creux = conditions.some((y) => (y.k === 'rsi' && y.v <= 40) || (y.sens === 'sous' && y.k !== 'rsi')); // acheté en baisse, le prix est déjà sous sa moyenne : on attend alors un vrai retournement
  return b < h ? (creux ? M('baisse') : T(20, 'sous')) : creux ? R('remonte', 50) : R('sur', 70);
}
export function comprendre(brut, m0, r0) {
  const t = corriger(plat(brut)).replace(/\b(un|une|deux|trois|quatre|cinq|six|sept|huit|dix|quinze|vingt|trente|cinquante|cent)\b(?= ?(jour|semaine|mois|seance|fois|%|pour|ans?\b|heure|minute))/g, (x) => LETTRES[x]), s = { conditions: [] }, refus = [], pose = (x) => { if (!s.conditions.some((y) => JSON.stringify(y) === JSON.stringify(x))) s.conditions.push(x); };
  if (t.trim().length < 3) return { s: null, refus, vu: false, dits: [] };
  // les demandes que Nord refuse
  for (const [re, texte, remede] of REFUS) { const x = t.match(re); if (x && !(x[1] && +x[1] <= 1)) refus.push({ texte, remede }); }
  const lev = t.match(/levier (?:de |x ?)?(\d+)|(\d+) ?(?:de|x) levier|\bx ?(\d+)\b(?=.{0,14}levier)/); if (lev) { const v = +(lev[1] || lev[2] || lev[3]); if (v > 1) refus.push({ texte: v >= 5 ? `Avec un levier de ${v}, un recul de ${nb(100 / v / 2, 100 / v / 2 % 1 ? 1 : 0)} % peut suffire à fermer votre position. Je dis non.` : `Un levier de ${v} multiplie aussi les pertes par ${v}. On apprend d’abord sans.`, remede: 'On joue sans levier.' }); }
  // le marché, l'actif
  const MOTS_MONDE = [['crypto', /crypto|bitcoin|\bbtc\b|ethereum|\bether\b|solana|\bxrp\b|\bbnb\b/], ['usa', /americain|etats unis|wall street|\bus\b|\busa\b|nasdaq|\bs p\b|apple|nvidia|tesla|microsoft|amazon/], ['europe', /europe|francais|cac ?40|\bparis\b|lvmh|airbus|air liquide|l oreal|\bsap\b|asml/], ['or', /\b(l|d|sur l|de l) or\b|\bgold\b|matiere|petrole|\bargent metal\b|\bble\b|cafe|\bgaz\b/], ['devises', /devise|forex|monnaie|euro.?(dollar|livre)|dollar.?(yen|franc)|\byen\b|livre.?dollar/]];
  const mms = MOTS_MONDE.filter(([, re]) => re.test(t)), m = mms.length ? mms[0][0] : m0; s.monde = m; const cites = monde(m).actifs.filter((id) => { const a = actif(id), n = plat(a.n).trim(); return n.length > 2 ? t.includes(n) : false; }); if (m === 'or' && /\b(l|d) or\b|\bgold\b/.test(t)) cites.unshift('or'); s.actifs = [...new Set(cites)].slice(0, 5); const tous = !s.actifs.length;
  const dite = VIFS.find(([, re]) => re.test(t)), B0 = (s.bougie = r0?.b || (dite ? dite[0] : BOUGIE[r0] || 'j')), k0 = CADENCE[B0];
  // l'achat se lit sans les « ne… pas » ; les chiffres de sortie, eux, se lisent dans la phrase d'origine (« je ne veux pas perdre plus de 5 % »)
  const net = sansNe(t), coupe = couper(net.t), B = couper(t).B.replace(/apres \d+ [a-z]+ d(?:e|es) (?:hausses?|baisses?)/g, ' '); let { A } = coupe, sort = coupe.B, x;
  const garde = A.match(/\b(?:je )?(?:le |la |les )?(?:garde\w*|reste\w*|conserve\w*) (tant que|jusqu a ce que)([^.,;]*?)(?=(?: et| puis)? je |[.,;] | et\s*$|\s*$)/) || sort.match(/\b(?:je )?(?:le |la |les )?(?:garde\w*|reste\w*|conserve\w*) (tant que|jusqu a ce que)([^.,;]*)/); if (garde) A = A.replace(garde[0], ' ');
  const deux = A.match(/moyenne\w*(?: mobile\w*)?(?: de| a| des)? ?(\d{1,3})(?:(?!rsi|\bet\b)[^.]){0,46}?(au.?dessus|croise|depasse|sous|en.?dessous)(?:(?!rsi|\bet\b)[^.\d]){0,24}?\b(?:moyenne|celle|la|mm)\b[^.\d]{0,20}?(\d{2,3})/); if (deux) { const a = proche(+deux[1], [10, 20, 50]), b = proche(+deux[3], [50, 100, 200]); if (a < b) pose(X(a, b, /sous/.test(deux[2]) ? 'sous' : 'sur')); }
  else for (const y of A.matchAll(/(au.?dessus|en.?dessous|sous|depasse|repasse|superieur|inferieur)[^.\d]{0,26}moyenne[^.\d]{0,22}(\d{2,3})(?!\d| ?(?:ans?|mois|minutes?|heures?|%)\b| ?%)|moyenne[^.\d]{0,22}(\d{2,3})(?!\d| ?(?:ans?|mois|minutes?|heures?|%)\b| ?%)/g)) pose(T(proche(+(y[2] || y[3]), [20, 50, 100, 200]), /dessous|sous|inferieur/.test(y[1] || '') ? 'sous' : 'sur'));
  if (!deux && !s.conditions.length && /moyenne/.test(A)) pose(T(50, /dessous|\bsous\b/.test(A) ? 'sous' : 'sur'));
  if ((x = A.match(/rsi[^.\d]{0,34}(\d{1,2})\b/))) { const z = x[0]; pose(R(SENS.remonte.test(z) ? 'remonte' : SENS.sous.test(z) ? 'sous' : SENS.sur.test(z) ? 'sur' : +x[1] <= 45 ? 'sous' : 'sur', proche(+x[1], [20, 25, 30, 35, 40, 50, 60, 65, 70, 75, 80]))); } else if (/\brsi\b/.test(A)) pose(R('remonte', 40));
  if ((x = A.match(/plus haut(?: depuis| de| des| sur| du| en)*(?: les| l)?(?: derniers?)? ?(\d+)? ?(jour|semaine|mois|an)?/)) || /record|nouveau sommet|\bsommet|cass(e|er|ure)\b|sort par le haut/.test(A)) { const an = { s: 50, j: 100 }[B0] || 100, n = x && x[1] ? +x[1] * (B0 === 's' ? { jour: 1, semaine: 1, mois: 4, an } : { jour: 1, semaine: 5, mois: 21, an })[x[2] || 'jour'] : /annee|historique/.test(A) ? an : 20; pose(C(proche(n, [10, 20, 50, 100]))); }
  if (/plus bas (de|depuis|des|sur)|nouveau creux/.test(A)) pose(C(20, 'bas')); if (/macd/.test(A)) pose(M(/baisse|vers le bas/.test(A.slice(A.indexOf('macd'))) ? 'baisse' : 'monte'));
  if (/volume|beaucoup d echanges/.test(A)) pose(V((x = A.match(/(\d(?:\.\d)?) ?(?:fois|x)[^.]{0,20}volume|volume[^.\d]{0,24}(\d(?:\.\d)?) ?(?:fois|x)/)) ? proche(+(x[1] || x[2]), [1.2, 1.5, 2, 3]) : 1.5));
  const chute = /(gros|fort|grand|beaucoup|bien)\w* (baiss|chut|recul|descend|tomb|perdu)|(baiss|chut|recul|descend|tomb)\w*[^.]{0,12}(beaucoup|fort|trop|d un coup)|effondr|survend|krach|chute\b/.test(A), repart = /remont|repart|rebond/.test(A) || new RegExp(`(?:${BAISSE})[^.]{0,20}(?:puis|et|avant)[^.]{0,12}\\bmont`).test(A), pente = /(deja|depuis (longtemps|des mois)|en|qui|ca|prix|il|elle|cours|tendance)[^.]{0,14}(\bhaussi|\bhausse|\bmont(e|ent|er)\b|\bgrimp)/.test(A), bas = /pas cher|bon marche|\bsold|\b(prix|c est|cours|achete\w*|acheter|est|sont|tres|vraiment|assez|trop|au plus|plutot|en|quand) bas\b(?! (de|des|depuis))|\bbas prix\b|plus bas que/.test(A);
  if (!s.conditions.some((y) => y.k === 'rsi')) { if (/creux|souffle|petite baisse|replie|pullback/.test(A) || (pente && repart && !chute)) { if (!s.conditions.some((y) => y.k === 'tendance')) pose(T(200)); pose(R('remonte', 40)); } else if (chute && repart) pose(R('remonte', 30)); else if (chute || bas) pose(R('sous', 30)); else if (repart) pose(R('remonte', 40)); }
  if (s.conditions.length === 1 && s.conditions[0].k === 'volume' && /\b(mont\w*|grimp\w*|hauss\w*|decoll\w*|accelere\w*)/.test(A)) s.conditions.unshift(C(20));
  if (pente && !s.conditions.length) { pose(T(/longtemps|mois|annee/.test(A) ? 200 : 50)); pose(X(20, 50)); }
  if (!s.conditions.length && /tendance[^.]{0,14}\b(bonne|belle|positive|favorable|solide|porteuse)|\b(bonne|belle) tendance|(suivre|suis|sens de|avec) la( grande)? tendance/.test(A)) pose(T(B0 === 'j' ? 200 : 50));
  if (/\bxbas\b/.test(A) && !s.conditions.length) pose(T(50, 'sous')); if (/\bxhaut\b/.test(A) && !s.conditions.length) pose(T(50));
  if (!s.conditions.length && new RegExp(`\\b(?:${BAISSE})`).test(A)) pose(R('sous', 30)); if (!s.conditions.length && /\b(prix|c est|cours|est|tres|trop|achete\w*|acheter|quand) (haut|cher|eleve)\b/.test(A)) pose(R('sur', 70));
  if (!s.conditions.length && new RegExp(`\\b(?:${HAUSSE})`).test(A)) { pose(T(50)); pose(X(20, 50)); }
  // « quand ça monte ou quand ça baisse » : chaque moitié se lit à part, et une seule suffit. Un seul signal par moitié : le moteur ne mélange pas les « et » et les « ou »
  const manqueA = []; s.lien = 'toutes'; const moities = A.split(new RegExp(`\\bou (?:bien |alors |encore )?(?=(?:quand|si|des que|lorsque|qu il|qu elle|que|ca|il|elle|le prix|l or|${HAUSSE}|${BAISSE}|repart|rebond\\w*|xhaut|xbas)\\b)`)); if (moities.length > 1 && !r0?.seule) {
    const lus = moities.map((y) => comprendre(`j achete quand ${y.replace(/^.*\bachet\w*/, ' ')}`, m, { seule: true, b: B0 }).s?.conditions || []), un = lus.filter((l) => l.length).map((l) => (l[1]?.k === 'croisement' ? l[0] : l[l.length - 1])); s.conditions = []; un.slice(0, 5).forEach(pose); if (s.conditions.length > 1) s.lien = 'une';
    if (un.length < lus.length) manqueA.push('Je n’ai compris qu’une partie de votre « ou ». Le reste n’est pas dans ces règles.'); else if (lus.some((l) => l.length > 1)) manqueA.push('Vous avez dit « ou » : un seul des signaux suffit. J’ai gardé le plus simple pour chacun.'); else manqueA.push('Vous avez dit « ou » : un seul des signaux suffit.');
  } else if (s.conditions.length && !s.conditions.some((y) => y.sens === 'remonte' || y.k === 'cassure' || y.k === 'macd' || y.k === 'volume')) { // une hausse et une baisse dans la même phrase, et une seule dans les règles
    const H = new RegExp(`\\b(?:${HAUSSE})|\\bxhaut\\b`).test(A), D = new RegExp(`\\b(?:${BAISSE})|\\bxbas\\b`).test(A), haut = s.conditions.some((y) => y.sens === 'sur'), bas2 = s.conditions.some((y) => y.sens === 'sous'); if (H && D && haut !== bas2) manqueA.push(`Vous parlez d’une hausse et d’une baisse. Je n’ai gardé que la ${haut ? 'hausse' : 'baisse'}.`);
  }
  // « depuis 3 jours » : le moteur ne compte pas les jours de suite, on le dit
  const suite = coupe.vend ? A : A.replace(/\b(?:et |puis )?(?:je )?(?:garde|stop|objectif|au bout|apres (?!\d+ [a-z]+ de (?:hausse|baisse))).*/, ' '), dep = suite.match(/(?<!plus (?:haut|bas) )\b(?:depuis|pendant) (?:les |environ |plus de |au moins )?(\d+|quelques|plusieurs|longtemps|un moment)(?: derniers?| dernieres?)? ?(jour|seance|semaine|mois|an|heure|minute|bougie)?|\b(\d+) (jour|seance|semaine|mois|heure|minute|bougie)s? (?:de suite|d affilee|consecuti\w*|de (?:hausse|baisse))/);
  if (dep && s.conditions.length && !(/longtemps|moment/.test(dep[1] || '') && s.conditions.some((y) => y.n === 200))) { const q = dep[1] || dep[3], u = dep[2] || dep[4], N = { seance: 'séance', an: 'an' }[u] || u; manqueA.push(`Je ne sais pas compter « ${dep[1] ? 'depuis ' : ''}${q}${u ? ` ${N}${q !== '1' && N !== 'mois' ? 's' : ''}` : ''}${dep[3] ? (/de (hausse|baisse)$/.exec(dep[0])?.[0] || 'de suite').replace(/^/, ' ') : ''} ». J’ai pris le signal le plus proche, sans cette durée.`); }
  // les sorties : en % du prix, en fois le risque, ou au bout d'un certain temps
  if (tous) s.actifs = cinq(m, s.conditions); const idee = B0 === 'j' && IDEES.find((y) => JSON.stringify(y.s.conditions) === JSON.stringify(s.conditions)), jr = ordinaire(s.actifs[0], B0), quart = (v) => Math.round(v * 4) / 4, dits = []; Object.assign(s, k0, idee ? { stop: idee.s.stop, duree: idee.s.duree } : {}); s.risque = 1; const mis = { stop: false, but: false, duree: false };
  if (mms.length > 1) dits.push(['marche', `Une stratégie reste sur un seul marché. J’ai gardé celui-ci : ${monde(m).nom}.`]);
  for (const y of manqueA) dits.push(['achat', y]); for (const y of net.dit) dits.push(['ne', y]); if (net.flou && s.conditions.length) dits.push(['ne', 'Il y a un « ne… pas » que je n’ai pas su traduire. Vérifiez ces règles.']);
  if ((x = A.match(new RegExp(`\\b(${HAUSSE}|${BAISSE})(?: de| d environ| d au moins| plus de| au moins| a)* ?[+-]?(\\d+(?:\\.\\d+)?) ?%`))) && s.conditions.length) dits.push(['seuil', `Je ne sais pas attendre ${new RegExp(`^(?:${HAUSSE})`).test(x[1]) ? 'une hausse' : 'une baisse'} de ${x[2].replace('.', ',')} % pile. J’ai pris le signal le plus proche.`]);
  if (B0 === 'j' && s.conditions.some((y) => y.k === 'cassure' && y.n === 100) && /annee|historique|jamais|tous les temps|\ban\b|\b(6|7|8|9|1\d) mois/.test(A)) dits.push(['cassure', 'Je ne remonte pas plus loin que 100 jours : j’ai pris ce plus haut-là.']); if (dite && B0 !== 'j') dits.push(['bougie', { m: 'Vous allez très vite : je lis des bougies de 5 minutes, et je compte les frais à chaque fois.', q: 'Tout dans la journée : je lis des bougies de 15 minutes, et je referme avant le soir.', s: 'Vous voyez loin : je lis une bougie par semaine.' }[B0]]);
  if ((x = B.match(/(?:perd\w*|recul\w*|baiss\w*|tomb\w*|chut\w*|stop[^.\d-]{0,12}|-) ?(?:de |a |plus de )?-?(\d+(?:\.\d+)?) ?(?:%|pour ?cent)/))) { mis.stop = true; s.stop = Math.min(8, Math.max(.25, quart(+x[1] / jr))); dits.push(['stop', `Un recul de ${nb(+x[1], +x[1] % 1 ? 1 : 0)} %, c’est ${journees(s.stop, B0)} pour ${leNom(actif(s.actifs[0]))}.`]); }
  if ((x = B.match(/(?:gagn\w*|mont\w*|augment\w*|hauss\w*|pris|prend\w*|objectif[^.\d+]{0,12}|\+|fait|vend\w* a|sor\w* a) ?(?:de |a |plus de )?\+?(\d+(?:\.\d+)?) ?%/) || B.match(/\+ ?(\d+(?:\.\d+)?)(?! ?(?:jour|semaine|mois|an|heure|minute))\b/))) { mis.but = true; if (!/%/.test(x[0])) dits.push(['but', `« +${x[1].replace('.', ',')} » : j’ai lu ${x[1].replace('.', ',')} % de gain.`]); s.but = Math.min(10, Math.max(.25, quart(+x[1] / jr / s.stop))); dits.push(['but', `Un gain de ${nb(+x[1], +x[1] % 1 ? 1 : 0)} %, c’est ${fois(s.but)} fois ce que vous risquez.`]); } else if ((x = B.match(/(\d(?:\.\d)?) fois|(double|triple)/)) && (mis.but = true)) s.but = x[2] ? { double: 2, triple: 3 }[x[2]] : Math.min(10, +x[1]);
  if ((x = B.match(/(?:au bout d[eu]|apres|pendant|garde\w*|max\w*|dans) (?:les |environ |plus de )?(\d+) ?(minute|heure|jour|seance|semaine|mois|an)/))) { const v = +x[1] * { minute: 1, heure: 60, jour: 1440, seance: 1440, semaine: 7200, mois: 30240, an: 374400 }[x[2]] / { m: 5, q: 15, j: 1440, s: 7200 }[B0], plus = B0 === 'j' ? 200 : LIMITE[B0][1]; mis.duree = true; s.duree = Math.min(plus, Math.max(2, Math.round(v))); if (v > plus * 1.05) dits.push(['duree', `Je garde ${sansTrou(temps(B0, plus))} au plus, pas davantage : j’ai mis cette limite.`]); } else if (B0 === 'j' && /apres (une|1) semaine/.test(B)) { mis.duree = true; s.duree = 5; }
  // vendre sur un signal : le moteur sait le rejouer. Sinon, on le dit en toutes lettres
  const contre = garde && garde[1] === 'tant que' ? (/dessus|xhaut/.test(garde[2]) || (new RegExp(HAUSSE).test(garde[2]) && !/moyenne/.test(garde[2])) ? (/moyenne/.test(garde[2]) ? garde[2].replace(/dessus/, 'dessous') : ' baisse ') : '') : garde ? garde[2] : ''; sort = sort.replace(garde?.[0] || '\u0000', ' ');
  s.sortie = (coupe.vend && lireVente(sort, s.conditions)) || (contre && lireVente(contre, s.conditions)) || null; if (s.sortie) { dits.push(['sortie', `Pour vendre, j’ai compris : ${enSortie(s.sortie, B0)}. Dans vos règles : ${sansTrou(direCondition(s.sortie, B0))}.`]); if (!mis.but) s.but = SANS; }
  if (/stop (suiveur|qui suit)|suit le prix|trailing/.test(t)) s.suit = true; if (B0 === 's' && libre(s) && !s.suit && !s.sortie) { if (s.conditions.some((y) => y.k === 'tendance' && y.sens === 'sur')) s.sortie = T(50, 'sous'); else s.suit = true; } if ((x = t.match(/risqu\w*[^.\d]{0,18}(\d+(?:\.\d+)?) ?%/))) { s.risque = +x[1]; if (vite(B0) && risqueVrai(s) < s.risque * .9) dits.push(['risque', `Vous avez dit ${nb(s.risque, s.risque % 1 ? 1 : 0)} % : à ce rythme, sans emprunter, un achat ne risque qu’environ ${euros(risqueVrai(s) * 100, 0)} sur 10 000.`]); }
  const reste = /\b(si|quand|des que|lorsque)\b[^.,;]*\b(?!plus\b)[a-z]{4,}/.test(sort.replace(VENTE, ' ').replace(NOMBRES, ' ')), rien = !mis.stop && !mis.but && !mis.duree && !s.sortie && !s.suit, vendu = coupe.vend || !!garde;
  // ce que la personne n'a pas dit, et que l'on a mis quand même : toujours annoncé
  const signaux = sort.split(/\bou\b/).filter((y) => !/\d/.test(y) && new RegExp(`\\b(?:${HAUSSE}|${BAISSE}|xhaut|xbas|repart|rebond\\w*|macd|rsi|moyenne|record)\\b`).test(y)); if (s.sortie && signaux.length > 1) dits.push(['sortie2', 'Je ne sais suivre qu’un seul signal de vente. L’autre n’est pas dans ces règles.']);
  const manque = [...(mis.stop ? [] : ['le stop']), ...(mis.but || s.sortie || libre(s) ? [] : ['l’objectif']), ...(mis.duree ? [] : ['le délai'])];
  if (vendu && (rien || (reste && !s.sortie && !mis.but))) dits.push(['vente', 'Je n’ai pas su traduire votre vente. J’ai mis des sorties simples, à vous de les ajuster.']); else if (rien) dits.push(['vente', 'Vous n’avez pas dit quand vendre. J’ai mis des sorties simples, à vous de les ajuster.']); else if (manque.length) dits.push(['vente', `J’ai ajouté ${enListe(manque)}, à vous de l${manque.length > 1 ? 'es' : 'e'} ajuster.`.replace('de le ajuster', 'de l’ajuster')]);
  const vu = s.conditions.length > 0, avantV = s.conditions.length; ajuster(s); if (s.conditions.length < avantV) dits.push(['volume', m === 'devises' ? 'Personne ne compte tous les échanges sur les devises : j’ai laissé le volume de côté.' : 'Un indice n’a pas de volume : je l’ai laissé de côté.']);
  // rien pour acheter : on dit ce que l'on a compris, et ce qu'il manque
  const aide = vu ? '' : net.jamais ? 'Vous dites quand ne pas acheter. Dites-moi aussi quand acheter : « j’achète quand ça baisse », par exemple.' : net.flou ? 'Il y a un « ne… pas » que je n’ai pas su lire. Dites plutôt ce que fait le prix : « ça baisse », « ça monte ».' : s.sortie || mis.but || mis.stop ? 'J’ai compris quand vous vendez, pas quand vous achetez. Dites ce que fait le prix ce jour-là : « j’achète quand ça baisse », par exemple.' : '';
  return { s: vu ? neuve(m, { ...s, nom: 'Avec mes mots' }) : null, refus, vu, dits, monde: m, aide };
}
const REPART = 'J’achète quand ça repart après une grosse baisse, et je vends à +10 %';
export const EXEMPLES = { semaines: [REPART, 'J’achète quand le prix dépasse son plus haut de 50 jours, stop à 5 %', 'J’achète si le prix est au-dessus de sa moyenne de 200 jours et que le RSI repasse au-dessus de 40'], minutes: ['En quelques minutes : j’achète quand le prix dépasse son plus haut de 20 bougies', 'J’achète quand ça repart après un creux, et je garde 30 minutes', 'J’achète quand ça grimpe avec beaucoup de volume, stop à 0,5 %'], jour: ['Dans la journée, j’achète quand ça repart après un creux, stop à 1 %', 'J’achète quand le prix dépasse son plus haut de 20 bougies, et je garde 2 heures', 'J’achète si le prix est au-dessus de sa moyenne de 200 bougies et que le RSI repasse au-dessus de 40'], annees: ['J’achète quand le prix est au-dessus de sa moyenne de 50 semaines, et je garde 2 ans', 'Sur le long terme, j’achète quand ça repart après une grosse baisse', 'J’achète quand le prix dépasse son plus haut de l’année, et je garde 3 ans'] };
export { MONDES };
