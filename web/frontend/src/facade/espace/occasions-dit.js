// Ce que le scanner dit, aux trois niveaux, et ce qu'il comprend d'une phrase tapée. Comme occasions-tri.js, ce fichier ne touche pas à la page : un essai (essais/occasions.mjs) relit toutes ses phrases.
// Il constate, il ne conseille pas : ni « achetez », ni « la meilleure », ni un prix à atteindre. Chaque actif arrive avec trois raisons, qu'elles aillent dans son sens ou non, et au moins une chose à savoir avant ; la liste, avec ce qu'elle vaut vraiment.
import { nb, pct } from './nombres.js';
import { lireTitre } from './lecteur.js';
import { DUREE, OU, SENS } from './plage.js';
import { compteDit } from './score-dit.js';
import { GRAND, POINTS, dOrdinaire, foisOrdinaire, mouvement } from './occasions-tri.js';

/* ---------- les mots de la phrase : combien de temps, entre quelles heures, où, dans quel sens ---------- */
export { DUREE, OU, SENS };
const grand = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** « Une journée, de 8 h à 19 h, les États-Unis, à la hausse. » heures : ce que dit plage.js, sur une journée. */
export const direChoix = (o, heures = '') => grand(`${DUREE[o.duree]}, ${o.duree === 'jour' && heures ? `${heures}, ` : ''}${OU[o.marche]}, ${SENS[o.sens]}.`);
/** Les deux côtés : au début d'une phrase, dans un tableau, et pour qui débute. « Longue » et « short » s'apprennent plus tard. */
export const POSITION = { 1: ['Position longue possible', 'Long', 'Plutôt vers la hausse'], '-1': ['Position short possible', 'Short', 'Plutôt vers la baisse'] };
export const direCote = (sens, simple) => POSITION[sens][simple ? 2 : 0];
export const LONGUE_COURTE = 'Longue : on gagne si le prix monte, on perd s’il baisse. Short : l’inverse.';

/* ---------- ce que vaut la liste ----------
   La semaine et le mois : backend/scripts/mesurer_occasions.py, 60 actifs, 1 804 jours de janvier 2020 à décembre 2026, les trois premiers de chaque sens, 15 959 choix. N'importe quel actif, dans le même sens, aurait fait pareil : 51 sur 100 aussi.
   La journée : backend/scripts/mesurer_heures.py, les mêmes actifs, 748 jours de décembre 2023 à décembre 2026, cinq plages d'heures, 18 877 choix. À refaire quand la règle change.
   n : sur 100 choix, combien sont allés ensuite dans le même sens. suite : ce qu'a fait le prix après un grand mouvement, à la hausse puis à la baisse. */
export const MESURE = {
  jour: { n: 50, apres: 'dans les heures suivantes', quand: 'Entre deux heures de la même journée', depuis: 'sur trois ans', suite: [49, 48] },
  semaine: { n: 51, apres: 'la semaine suivante', quand: 'La semaine suivante', depuis: 'depuis 2020', suite: [54, 43] },
  mois: { n: 51, apres: 'le mois suivant', quand: 'Le mois suivant', depuis: 'depuis 2020', suite: [56, 43] },
};
export const VAUT = 'Cette liste trouve ce qui sort de l’ordinaire. Elle ne sait pas où ça va.';
export const direMesure = (duree) => { const m = MESURE[duree]; return `Nous l’avons vérifié sur 60 actifs, ${m.depuis}, sans l’actualité. ${m.quand}, les premiers de la liste sont allés dans le même sens ${m.n} fois sur 100. Une pièce lancée en l’air ferait aussi bien, et il reste les frais à payer.`; };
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
  return 'L’actualité en parle.';
}
const BORD = { haut: 'Près du plus haut', bas: 'Près du plus bas' };

/* ---------- les raisons : toujours les trois mêmes, pour que deux actifs se comparent d'un coup d'œil ----------
   Le prix, l'actualité, le score : chacune dit en deux ou trois mots de quel côté elle penche (dit), et rien n'est caché quand l'une d'elles va contre. Ce qui la prouve vient à part (t, puis aussi) : l'écran le déplie.
   Les échanges et le RSI se lisent sur le prix : ils se disent avec lui, et ne font pas une raison de plus. */
const SUR = { jour: ['p5', 'Sur une semaine'], semaine: ['p21', 'Sur un mois'], mois: ['an', 'Sur un an'] }, LA = { jour: (q) => q, semaine: () => 'en une semaine', mois: () => 'en un mois' };
function lePrix(r, { duree, simple, quand }) {
  const { l } = r.x, F = [...r.pour, ...r.contre, ...r.sans], p = mouvement(l, duree), bord = F.find((f) => f.cle === 'haut' || f.cle === 'bas'), b = F.find((f) => f.cle === 'bouge'), la = LA[duree](quand), rang = bord ? ` ${direFait(bord, { duree })}` : '', aussi = F.filter((f) => f.cle === 'volume' || f.cle === 'rsi').map((f) => direFait(f, { duree, simple, quand }));
  if (p === null) return { sens: bord?.sens || 0, dit: bord ? BORD[bord.cle] : 'Pas encore arrivé', t: bord ? rang.trim() : `Son mouvement ${la} n’est pas encore arrivé.`, aussi };
  const fois = Math.abs(p) / dOrdinaire(l, duree), sens = fois >= .5 ? Math.sign(p) : bord?.sens || 0, fort = b && b.fois >= 1, loin = l[SUR[duree][0]], plus = !simple && Number.isFinite(loin) && loin !== null ? ` ${SUR[duree][1]} : ${pct(loin, 1)}.` : '';
  const t = b ? direFait(b, { duree, simple, quand }) : simple ? (fois < .5 ? `Le prix n’a presque pas bougé ${la} : ${pct(p, 1)}.` : `A ${p > 0 ? 'monté' : 'baissé'} de ${nb(Math.abs(p), 1)}\u202f% ${la}, comme d’ordinaire.`) : `${pct(p, 1)} ${la}, ${nb(foisOrdinaire({ fois: Math.abs(p) / (l.atr * GRAND[duree]) }, duree), 1)} fois son mouvement ordinaire.`;
  // un prix qui a à peine bougé ne penche que par l'endroit où il est : on dit l'endroit, pas une hausse
  return { sens, dit: fois < .5 && bord ? BORD[bord.cle] : sens ? `${fort ? 'En nette' : 'Plutôt en'} ${sens > 0 ? 'hausse' : 'baisse'}` : 'Sans direction', t: t + (b && rare(b.fois) ? '' : plus) + rang, aussi };
}
function actualite(r, { duree, simple, exemple }) {
  const T = r.x.t || []; if (!T.length && r.x.lue === false) return { sens: 0, dit: 'Pas encore lue', t: 'Ses nouvelles ne sont pas arrivées.', titres: [] };
  if (!T.length) return { sens: 0, dit: 'Rien de neuf', t: exemple ? 'Aucun titre d’exemple ne parle de lui.' : `Rien trouvé sur lui dans les actualités ${duree === 'jour' ? 'du jour' : 'de la semaine'}.`, titres: [] };
  const h = T.some((t) => t.sens > 0), b = T.some((t) => t.sens < 0), sens = h === b ? 0 : h ? 1 : -1, forts = [...T].sort((p, q) => q.force * (q.nomme ? 2 : 1) * Math.abs(q.sens) - p.force * (p.nomme ? 2 : 1) * Math.abs(p.sens));
  const titres = h && b ? [forts.find((t) => t.sens > 0), forts.find((t) => t.sens < 0)] : forts.slice(0, simple ? 1 : 2);
  return { sens, dit: h && b ? 'Partagée' : h ? 'Plutôt bonne' : b ? 'Plutôt mauvaise' : 'On parle de lui', t: h || b ? '' : 'Rien ne dit de quel côté cela peut le pousser.', titres };
}
// il compte des semaines et des mois, quand le scanner regarde une journée : ils peuvent aller chacun de son côté, et cela se dit tout de suite
const REGARDE = { jour: 'la journée', semaine: 'la semaine', mois: 'le dernier mois' };
function score(s, cote, { duree, simple }) {
  if (!s) return { sens: 0, dit: 'Pas encore calculé', t: 'Il me manque des prix pour le calculer.', ecart: '' }; const n = s.sens === 'baisse' ? s.bas : s.haut, sens = s.sens === 'plat' ? 0 : s.sens === 'hausse' ? 1 : -1;
  return { sens, dit: grand(s.court), t: `${s.v} sur 100 : ${s.sens === 'plat' ? 'ses signes se contredisent.' : simple ? `${n} de ses ${s.total} signes vont vers la ${s.sens}.` : compteDit(s)}`, ecart: sens && sens === -cote ? `Le score juge la tendance de fond, sur des semaines et des mois. Le Scanner regarde ${REGARDE[duree]} : les deux peuvent se contredire.` : '' };
}
/** r : ce que rend juger ou peser (occasions-tri.js). s : son score. exemple : en visite, les titres sont écrits à la main.
    Rend { l: [{ cle, nom, sens, dit, t, aussi?, titres?, ecart? }], pour, sur } : pour, combien vont dans le sens de r. ecart : ce qu'il faut dire quand le score va à l'inverse. */
export function raisons(r, { duree, simple, quand = 'aujourd’hui', s = null, exemple = false }) {
  const k = { duree, simple, quand, exemple }, l = [{ cle: 'prix', nom: 'Le prix', ...lePrix(r, k) }, { cle: 'presse', nom: 'L’actualité', ...actualite(r, k) }, { cle: 'score', nom: 'Le score', ...score(s, r.sens, k) }];
  return { l, pour: l.filter((x) => x.sens === r.sens).length, sur: l.length };
}
/** On n'appelle « occasion » que ce qui a au moins deux raisons sur trois. Le reste se montre à part, sous un titre plus simple. */
export const OCCASION = 2;
const EN_LETTRES = ['Aucune', 'Une', 'Deux', 'Trois'];
/** « 2 raisons sur 3 », au bout d'une ligne. */
export const brefRaisons = ({ pour, sur }) => `${pour} raison${pour > 1 ? 's' : ''} sur ${sur}`;
/** « Deux raisons sur trois vont dans ce sens. » */
export const direRaisons = ({ pour, sur }) => `${EN_LETTRES[pour]} raison${pour > 1 ? 's' : ''} sur ${EN_LETTRES[sur].toLowerCase()} ${pour > 1 ? 'vont' : pour ? 'va' : 'ne va'} dans ce sens`;

/* ---------- l'actualité d'un seul actif ---------- */
const RACONTE = / (?:monte|baisse)\.$/; // « Tesla baisse. » : le titre raconte un prix, que l'on a déjà
const LUS = new WeakMap(), lireUn = (d) => { let L = LUS.get(d); if (!L) LUS.set(d, L = lireTitre(d.t, d.source)); return L; }; // lire un titre prend du temps : une fois suffit, tant que la page le garde
/** Le même titre, à la ponctuation et aux majuscules près ; celui que l'on a tapé peut être coupé, ou porter le nom du journal à la fin. */
export function memeTitre(a, b) { const [x, y] = [a, b].map((t) => net(t).replace(/[^a-z0-9]+/g, ' ').trim()); return x === y || (Math.min(x.length, y.length) > 24 && (x.includes(y) || y.includes(x))); }
/** Les titres qui parlent de lui : ceux de la page Actualités (l), puis les dépêches demandées pour lui (donnees/presse.js), sans dire deux fois la même nouvelle.
    Une dépêche garde son journal, son heure et son lien, mais elle se dit avec nos mots : ce que le lecteur de titres en a compris, ou seulement qu'elle existe. qui : « de Tesla », « de l'or ». penche : de quel côté va un titre (journal.js). */
export function aLui(l, depeches, id, qui, penche) {
  const vus = new Set(l.map((x) => x.l.quoi).filter(Boolean)), textes = new Set(l.map((x) => net(x.t))), r = [...l]; let muette = false;
  for (const d of depeches) {
    const L = lireUn(d), nomme = L.actifs.includes(id), lui = L.touche[id], cle = net(d.t); if (L.ecarte || (L.constat && !L.cause) || !(nomme || lui) || textes.has(cle)) continue; textes.add(cle);
    const sur = !!lui && !!L.quoi && !L.doute && !L.contredit && !RACONTE.test(L.quoi); if (sur ? vus.has(L.quoi) : muette) continue; if (sur) vus.add(L.quoi); else muette = true; // un article que l'on ne sait pas résumer : un seul suffit
    r.push({ ...d, l: L, sens: sur ? penche({ l: L }, id) : 0, force: lui?.[1] || 1, nomme, depeche: true, vague: !sur, quoi: sur ? L.quoi : L.doute ? `Un article parle ${qui}, sans rien de confirmé.` : L.constat ? 'Un article raconte ce que son prix vient de faire.' : `Un article parle ${qui}.` });
  }
  return r;
}

/* ---------- ce qu'il faut savoir avant : toujours au moins une chose ---------- */
// ce que vaut la raison qui l'a mis dans la liste. Les deux chiffres du score viennent de backend/scripts/mesurer_signes.py
const RESERVE = {
  score: (sens) => `Un score ne dit pas la suite. Même après un score de 80 ou plus vers la ${sens > 0 ? 'hausse, le prix n’a monté que 55' : 'baisse, le prix a monté 54'} fois sur 100 en un mois.`,
  presse: () => 'Quand vous lisez un titre, tout le monde l’a déjà lu. Le prix en tient peut-être déjà compte.',
};
/** r : ce que rend juger (occasions-tri.js). Les trois raisons sont déjà à l'écran, qu'elles aillent dans son sens ou contre : ici, rien ne les répète.
    s : son score. cout : entrer puis sortir, en % du montant ; taxe : si une taxe y est comptée. plage : { dit : « De 8 h à 19 h », o : ce qu'il y bouge d'ordinaire, en % }, sur une journée. place : sa Bourse, quand elle n'est pas ouverte tout du long. retard : celui de ses prix, en minutes.
    deux : la personne l'a demandé elle-même, et choisira son côté. n choses au plus, la plus utile d'abord : [{ t, sens }]. Un seul actif s'ouvre à la fois : chacun dit donc tout ce qu'il a à dire, même ce qui vaut pour les autres. */
const BOND = 5; // cinq fois son mouvement ordinaire : il s'est passé quelque chose
export function aSavoir(r, { duree, simple, cout = .2, taxe = false, plage = null, place = '', retard = 0, deux = false, n = 2 }) {
  const { l } = r.x, t = [], m = MESURE[duree], F = [...r.pour, ...r.contre].sort((a, b) => b.points - a.points), b = F.find((f) => f.cle === 'bouge' && f.fois >= 1), tete = (deux ? F : r.pour)[0], dire = (x, sens = 0) => t.length < n && t.push({ t: x, sens });
  // ce qui ne vaut que pour lui
  if (place) dire(place);
  const o = plage ? plage.o : dOrdinaire(l, duree), prix = `Entrer puis sortir coûte environ ${nb(cout, 2)}\u202f%${taxe ? ', taxe comprise' : ' de frais'}.`, frais = () => dire(`${prix} ${plage ? plage.dit : { jour: 'D’un jour à l’autre', semaine: 'En une semaine', mois: 'En un mois' }[duree]}, il ne bouge d’ordinaire que de ${nb(o, o < 1 ? 2 : 1)}\u202f%.`);
  if (cout >= o) frais(); // les frais mangent tout le mouvement attendu : c'est la première chose à savoir
  if (b && b.fois >= BOND && r.x.lue !== false && !r.x.t?.length) dire(`${b.sens > 0 ? 'Un bond pareil' : 'Une chute pareille'} a souvent une cause précise. Je ne l’ai pas trouvée dans l’actualité : cherchez-la avant.`);
  if (b) dire(`Après ${UNITE[duree]} ${duree === 'semaine' ? 'pareille' : 'pareil'}, la ${b.sens > 0 ? 'hausse' : 'baisse'} n’a continué ${m.apres} que ${m.suite[b.sens > 0 ? 0 : 1]} fois sur 100.`);
  if (cout > o * .5 && cout < o) frais();
  const loin = l.rsi >= 70 ? 1 : l.rsi !== null && l.rsi <= 30 ? -1 : 0; if (loin && !F.some((f) => f.cle === 'rsi') && (deux || loin === r.sens)) dire(`${simple ? 'A déjà' : `RSI à ${nb(l.rsi, 0)} : déjà`} beaucoup ${loin > 0 ? 'monté' : 'baissé'} en deux semaines.`);
  if (l.atr >= 5) dire(`Très nerveux : ${nb(l.atr, 0)}\u202f% entre le plus bas et le plus haut d’une journée. Une petite mise suffit pour s’exercer.`);
  if (cout > o * .2 && cout <= o * .5) frais();
  if (!deux && l.an * r.sens < -5 && (duree !== 'mois' || simple || b)) dire(`Sur un an, il va dans l’autre sens : ${pct(l.an, 0)}.`, -r.sens); // sur un mois, le prix vient de le dire
  if (l.vol > 0 && l.vol < .6) dire(`Peu de monde dessus : ${nb(l.vol, 1)} fois une séance ordinaire.`);
  // ce qui vaut pour tous, s'il reste de la place
  if (retard) dire(`Ses prix arrivent ici avec ${retard} minutes de retard.`);
  if (tete && RESERVE[tete.cle]) dire(RESERVE[tete.cle](tete.sens));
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
    : L.prevu && !L.surprise ? 'Tout le monde s’y attendait : le prix a sans doute bougé avant.' : sens ? `Une nouvelle pareille peut faire ${sens > 0 ? 'monter' : 'baisser'} ${qui}. Rien ne l’oblige.` : `De quel côté ira ${qui} ? Je ne sais pas le lire dans ce titre.`;
  const prix = p === null ? '' : fois < .43 ? `Le prix, lui, n’a pas bougé plus que d’ordinaire : ${pct(p, 1)} ${quand}. Soit c’était déjà connu, soit cela compte peu.` : sens && va !== sens ? `Pourtant, le prix a ${FAIT(p)} de ${nb(Math.abs(p), 1)}\u202f% ${quand}. D’autres raisons pèsent plus.`
    : `Le prix a déjà ${FAIT(p)} de ${nb(Math.abs(p), 1)}\u202f% ${quand}. ${sens ? 'La nouvelle y est peut-être déjà.' : 'Est-ce à cause d’elle ? Personne n’en est sûr.'}`;
  return { quoi: doute ? '' : L.quoi || '', effet, prix, sens }; // « Apple achète une entreprise » serait faux tant que le titre dit « pourrait »
}

/* ---------- comment Nord compare, avec les vrais points de la règle ---------- */
export const RAISONS = [['bouge', 'Le prix a bougé', 'face à son mouvement ordinaire'], ['presse', 'L’actualité en parle', 'surtout si un article le nomme et dit un fait'], ['volume', 'On l’échange davantage', 'à partir de 1,5 fois une séance ordinaire'], ['score', 'Son score penche', 'plus il penche, plus il compte'], ['bord', 'Un sommet ou un creux', 'à moins de 1,5 % du plus haut ou du plus bas d’un an'], ['rsi', 'RSI sous 30', 'le seul petit penchant que nous ayons mesuré']];
export const pointsDe = (duree) => RAISONS.map(([k, nom, dit]) => [k, nom, dit, POINTS[duree][k]]).filter((x) => x[3]).sort((a, b) => b[3] - a[3]);

/* ---------- une phrase tapée : « un trade sur une journée aux États-Unis », « Tesla a des records de vente » ---------- */
export const net = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
const ANNEES = /\blong terme\b|\bannees?\b|\b(?:un|deux|trois|quatre|cinq|dix|vingt|\d+) ans\b|\bretraite\b/, MOIS = /\bmois\b|\btrimestres?\b|\bmoyen terme\b/, SEMAINE = /\bsemaines?\b|\b(?:quelques|plusieurs|deux|trois|2|3|4|5) (?:ou \w+ )?jours\b|\bswing\b/, JOUR = /\bjournees?\b|\bjour\b|\baujourd'hui\b|\bajd\b|\bauj\b|\bday ?trad\w*|\bscalp\w*|\bintraday\b|\bminutes?\b|\bheures?\b|\bce (?:matin|soir|midi)\b|\bcet? apres-midi\b|\bdemain\b|\bcourt terme\b|\bmaintenant\b|\btout de suite\b/;
// « entre 8 h et 19 h », « de 9h30 à 17h », « 8h-19h », « de 9 h du matin à 7 h du soir », « jusqu'à 18 h », « ce matin » : deux heures rondes, au plus large
const UNE = '(\\d{1,2})(?:\\s?(?:h|heures?|:)\\s?(\\d{2})?)', PLAGES = [new RegExp(`\\b(?:entre|de|des)\\s+(\\d{1,2})(?:\\s?(?:h|heures?|:)\\s?(\\d{2})?)?\\s+(?:et|a|jusqu'a)\\s+${UNE}\\b`), new RegExp(`\\b${UNE}\\s?(?:-|a|et|/)?\\s?${UNE}\\b`)], JUSQUA = new RegExp(`\\b(?:jusqu'a|avant|d'ici)\\s+${UNE}\\b`), DES = new RegExp(`\\b(?:a partir de|des)\\s+${UNE}\\b`);
const MOMENTS = [[/\b(?:ce|le|demain) matin\b|\bmatinee\b/, [8, 12]], [/\bapres-midi\b/, [13, 18]], [/\b(?:ce|le|demain) soir\b|\bsoiree\b/, [18, 23]], [/\b(?:cette|la) nuit\b/, [0, 8]]];
const MIDI = (s) => s.replace(/\b(\d{1,2})\s?(?:h|heures?)\s?(\d{2})? (du matin|du soir|de l'apres-midi)\b/g, (_, x, m, quand) => `${+x + (quand === 'du matin' || x > 11 ? 0 : 12)}h${m || ''}`).replace(/\b(a|et) minuit\b/g, '$1 24h').replace(/\bminuit\b/g, '0h').replace(/(?<!apres[- ])\bmidi\b/g, '12h');
// une journée s'arrête à minuit : « de 22 h à 2 h » garde ses deux premières heures, et r.nuit le fait dire
function heuresDites(s, r) {
  s = MIDI(s); const juste = (de, a) => { if (de > 11 && de < 24 && a < 12 && a < de) { r.nuit = a > 0; a = 24; } return de >= 0 && de < a && a <= 24 ? [de, a] : null; }, haut = (h, m) => +h + (+m ? 1 : 0);
  for (const x of PLAGES) { const m = x.exec(s); if (m) return juste(+m[1], haut(m[3], m[4])); } let m = JUSQUA.exec(s); if (m) { const a = haut(m[1], m[2]); return juste(Math.min(8, a - 1), a); }
  m = DES.exec(s); if (m) return juste(+m[1], Math.min(24, Math.max(+m[1] + 3, 19))); return MOMENTS.find(([x]) => x.test(s))?.[1].slice() || null;
}
const LIEUX = [['usa', /\betats[- ]unis\b|\busa?\b|\bamericaine?s?\b|\bamerique\b|\bwall ?street\b|\bnew[- ]york\b|\b(?:sur|du|au) (?:le )?(?:nasdaq|dow jones)\b/], ['europe', /\beurope(?:enne?s?)?\b|\beuropeens?\b|\bfrancaise?s?\b|\bfrance\b|\bparis\b|\ballemagne\b|\ballemande?s?\b/], ['crypto', /\bcryptos?\b|\bcrypto-?monnaies?\b|\baltcoins?\b/], ['asie', /\basie\b|\basiatiques?\b|\bjapon\w*|\btokyo\b|\bhong[- ]kong\b|\bchine\b|\bchinoise?s?\b|\bcoree\w*|\binde\b|\bindienne?s?\b/], ['or', /\bmatieres?(?: premieres?)?\b|\bmetaux\b|\benergies?\b|\bcereales?\b/], ['devises', /\bdevises?\b|\bforex\b|\bmonnaies?\b|\bfx\b/], ['tout', /\bpartout\b|\btous les marches\b|\bn'importe\b|\bpeu importe\b/]];
const BAISSE = /\bbaisses?\b|\bbaissier\w*|\bbaisser\b|\bshort\w*|\ba decouvert\b|\bchuter?\b|\bdescend\w*|\bpositions? courtes?\b/, HAUSSE = /\bhausses?\b|\bhaussier\w*|\bacheter\b|\bachats?\b|\bmonter?\b|\bgrimper?\b|\blong\b(?! terme)|\bpositions? longues?\b/;
const DEMANDE = /\?$|^(?:que|quoi|quel\w*|comment|est-ce|pourquoi|quand|combien|parle\w*|dis|dites|et si on|si je)\b|\b(?:je (?:veux|cherche|voudrais|souhaite)|j'aimerais|j'ai envie|trouve\w*|cherche\w*|regarde[rz]?|montre\w*|voir|trades?|trader|occasions?|opportunites?|idees?|quoi acheter|que faire|conseill\w+|recommand\w+|position)\b/, CONSEIL = /\bconseill\w+|\brecommand\w+|\bquoi acheter\b|\bqu'est-ce qu(?:e j|'il faut)|\bque dois-je\b|\bfaut-il\b/;
// « quelle action acheter », « sur quoi miser », « la meilleure crypto », « une crypto qui va monter », « doubler mon argent » : on demande quoi acheter, ou un gain. Se lit après les titres : « Apple publie ses meilleurs résultats » reste une nouvelle
const ACHETER = '(?:achet(?:er|e|es|ez|ons)|vendre|vends?|prendre|prends?|choisir|choisis?|miser?|investir|investis|placer|trader)', QUOI_ACHETER = new RegExp(`\\b(?:quoi|quel\\w*|qu)\\b.{0,30}\\b${ACHETER}\\b|\\b${ACHETER}\\b.{0,6}\\b(?:quoi|quel\\w*)\\b|^(?:et )?(?:que|ou) ${ACHETER}\\b|\\b(?:dois|faut|devrais) (?:en )?${ACHETER}\\b|\\bmeilleure?s?\\b|\\bbon(?:ne)?s? (?:petite?s? )?(?:trades?|plans?|coups?|affaires?|actions?|cryptos?|placements?|investissements?)\\b|\\b(?:gagner|doubler|tripler|multiplier)\\b|\\b(?:va|vont) (?:monter|exploser|grimper|decoller|s'envoler)\\b|\\brentables?\\b|\\b(?:sans risque|a coup sur)\\b`);
// ce que ses réglages laissent d'une phrase : « hsbc ce matin » laisse « hsbc »
const PETITS = new Set("le la les un une des de du au aux en et ou sur dans pour par avec sans vers ce cet cette ces mon ma mes je on me moi tu te vous nous il elle y est es qu que qui quoi ca cela veux voudrais aimerais souhaite cherche chercher trouve trouver montre montrer regarde regarder voir faire fais ferais pense dit donne envie trade trades trader trading position positions idee idees occasion occasions opportunite opportunites investir investissement acheter achat vendre vente prendre miser placer jouer stp svp merci bien bon bonne plait possible truc quelque chose action actions actif actifs titre titres valeur valeurs cours prix marche marches bourse euros euro eur petit petite plutot seulement juste entre jusqu heure heures demi matin soir midi minuit prochain prochaine prochains prochaines venir ici ci la est-ce quel quelle quels quelles comment pourquoi quand combien peux peut dois doit faut suis sont ai jai plus moins avant apres encore propose proposer conseille conseilles conseiller scan scanne scanner lance lancer dis dire parle parler moi-meme trouve-moi montre-moi donne-moi dis-moi ouvre ouvrir ouverture ferme fermer fermeture".split(' '));
const OTER = [...PLAGES, JUSQUA, DES, ANNEES, MOIS, SEMAINE, JOUR, ...MOMENTS.map(([x]) => x), ...LIEUX.map(([, x]) => x), BAISSE, HAUSSE].map((x) => new RegExp(x.source, `${x.flags.replace('g', '')}g`));
const reste = (s) => { const l = OTER.reduce((t, x) => t.replace(x, ' '), MIDI(s)).split(/[^a-z0-9&.-]+/).filter((m) => m.length > 1 && !/^[\d.-]+$/.test(m) && !PETITS.has(m)); return l.length < 4 ? l.join(' ') : ''; };
/** Ce que l'on a compris : { duree, plage, marche, sens, ids, titre, suppose, conseil, annees, nuit, demain, reste, rien }. plage : [8, 19]. suppose : « et si Tesla vendait… ? », une nouvelle que l'on imagine. nuit : elle voulait passer minuit. reste : le mot que l'on n'a pas su placer, un nom peut-être. Ce qui n'est pas dit reste à null : la phrase d'en haut garde alors son mot. */
export function comprendre(texte) {
  const suppose = /^\s*(?:et\s+)?si\s+(?!on\b|je\b)/i.test(texte); if (suppose) texte = texte.replace(/^\s*(?:et\s+)?si\s+/i, '').replace(/[\s?]+$/, '');
  const s = net(texte), r = { duree: null, plage: null, marche: null, sens: null, ids: [], titre: null, suppose, conseil: CONSEIL.test(s), annees: false, nuit: false, demain: false, reste: '', rien: false }; if (s.length < 2) return { ...r, rien: true };
  const veut = DEMANDE.test(s) || r.conseil, L = lireTitre(texte), fait = !veut && !L.ecarte && !L.inconnu && !L.constat; r.ids = [...L.actifs];
  if (fait) { r.titre = L; r.ids = [...new Set([...L.actifs, ...Object.keys(L.touche)])]; return r; } // une nouvelle : ses « hausse des ventes » et ses « mois » ne sont pas des réglages
  r.annees = ANNEES.test(s); r.duree = r.annees || MOIS.test(s) ? 'mois' : SEMAINE.test(s) ? 'semaine' : JOUR.test(s) ? 'jour' : null; if (!r.duree || r.duree === 'jour') { r.plage = heuresDites(s, r); if (r.plage) r.duree = 'jour'; }
  r.marche = LIEUX.find(([, x]) => x.test(s))?.[0] || null; const b = BAISSE.test(s), h = HAUSSE.test(s); r.sens = b && h ? 0 : b ? -1 : h ? 1 : null;
  const mots = PLAGES.reduce((t, x) => t.replace(x, ' '), s).trim().split(/\s+/).length, regles = [r.duree, r.marche, r.sens].filter((x) => x !== null).length; // « Tesla à la baisse sur une semaine » est une envie ; « Tesla pourrait ouvrir une usine en Inde » parle de Tesla, pas d'un marché à regarder
  if (!veut && L.actifs.length && (regles ? regles === 1 && mots > 6 : mots > 3)) { r.titre = L; r.duree = r.plage = r.marche = r.sens = null; } // elle nomme un actif, sans dire un fait que l'on sache lire
  if (!r.titre) { r.conseil ||= QUOI_ACHETER.test(s); r.demain = r.duree === 'jour' && /\bdemain\b/.test(s); }
  // « nvidia de 8h à 12h » : sans majuscule, le lecteur de titres ne voit pas le nom
  if ((r.duree || r.sens !== null) && !r.ids.length && !r.marche && !r.titre && (r.reste = reste(s))) { r.ids = [...lireTitre(r.reste.replace(/(^|[\s-])\p{Ll}/gu, (x) => x.toUpperCase())).actifs]; if (r.ids.length) r.reste = ''; }
  r.rien = !r.duree && !r.marche && r.sens === null && !r.ids.length; return r;
}
