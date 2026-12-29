// La suite de demandes.js : ce qui se calcule sur les prix eux-mêmes. Les plus fortes hausses d'un marché, un point pivot, un trou à l'ouverture, deux prix qui bougent ensemble ou non, la place d'un stop, le recul du compte.
// Chaque lecteur rend { lire, an, route, dire } ou null, comme dans demandes.js. Ce qui n'est pas mesuré se dit.
import { reel, ACTIFS, prixDe, prixVoulu } from '../mondes.js';
import { titreDe } from '../nord.js';
import { bougeDe, classe, lireBouge, lireTableau, partage, seanceDe, tousLesActifs } from '../donnees/tableau.js';
import { connu, symboleDe, trouverTous } from '../donnees/symboles.js';
import { ouvert } from '../donnees/cours.js';
import { lirePrixDe } from './agir.js';
import { lireCourbe } from '../donnees/valeur.js';
import { nb, pct, euros } from './nombres.js';
import { epure, brut } from './simple.js';
import { sujet, bas, chez } from './reperes.js';
import { duJourMeme, nomDuJour } from './heures.js';
import { suite, ordinaire } from './moteur.js';
import { sortiesDe } from './depart.js';
import { histoire, quand, total } from './compte.js';
import { seulNom } from './tournures.js';
import { enListe } from './strategie.js';

const lec = (n) => [`Leçon : ${titreDe(n)}`, `#/lecon/${n}`], voir = (a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`], selon = (c, debut, bases, trade = bases) => (brut(c) ? trade : epure(c) ? debut : bases);
const NON_DIT = /^(?!.*\b(?:c'est quoi|veut dire|definition|qu'est-ce qu\w*|a quoi|sert)\b)/, FMT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' }), le = (t) => FMT.format(t).replace(/^1 (?=\D)/, '1er ');
const reste = (q, mots) => seulNom(q.replace(mots, ' ').replace(/\b(?:donne[rz]?|moi|voir|calcul\w*|mon|ma|mes|un|une|le|la|les|l'|de|du|des|d'|sur|pour|a|en|est|quel|quelle|quels|quelles|combien|ou|quand|au|aux|dernier|derniers|aujourd'hui|jour|ce|matin|y|il|t-il)(?![a-z'])/g, ' ').replace(/\b[ld]'/g, ' ').replace(/\s+/g, ' ').trim());
// la dernière séance finie dont on connaît le plus haut et le plus bas : une bougie faite d'un seul prix n'apprend rien
function finie(S) { let k = S.clos === false ? S.n - 2 : S.n - 1; while (k > 0 && !(S.h[k] > S.l[k])) k--; return k; }

/* ---------- les plus fortes hausses, les plus fortes baisses ---------- */
const OU = [
  [/\b(?:cac(?: ?40)?|paris|france|francaise?s?)\b/, ['europe'], 'à Paris', (a) => /\.PA$/i.test(symboleDe(a.id) || '')], [/\b(?:europe|europeenne?s?|eu)\b/, ['europe'], 'en Europe'], [/\b(?:us|usa|etats-unis|americaine?s?|wall street|new york|nasdaq|dow(?: jones)?|s ?& ?p(?: ?500)?|sp ?500)\b/, ['usa'], 'à New York'],
  [/\bcryptos?(?:monnaies?)?\b/, ['crypto'], 'dans la crypto'], [/\b(?:asie|asiatiques?|japon|japonaises?|chine|chinoises?|tokyo)\b/, ['asie'], 'en Asie'], [/\b(?:devises?|forex|monnaies?)\b/, ['devises'], 'sur les devises'], [/\bmatieres? premieres?\b|\bmetaux\b/, ['or'], 'sur les matières premières'], [/\bactions?\b/, ['europe', 'usa'], 'en Europe et aux États-Unis', (a) => a.classe === 'action'],
], NOM_DU = { crypto: 'la crypto', europe: 'l’Europe', usa: 'les États-Unis', or: 'l’or et les matières premières', devises: 'les devises', asie: 'l’Asie' };
const CLASSE = /\b(?:plus (?:fortes?|grosses?|grandes?|belles?) (?:hausses?|baisses?|chutes?|variations?|gains?|pertes?)|top ?\d* ?(?:des )?(?:hausses?|baisses?|gagnants?|perdants?|chutes?|actions?|cryptos?|cac(?: ?40)?|us|usa|nasdaq)|qui (?:monte|baisse|bouge|grimpe|chute|gagne|perd)(?:nt)? le plus|(?:monte|baisse|bouge|grimpe|chute)(?:nt)? le plus|gainers?|losers?|palmares|quelles? (?:actions?|cryptos?|devises?|actifs?) (?:montent?|baissent?|grimpent?|chutent?|bougent?))\b/;
function classement(q, c) {
  if (!CLASSE.test(q) || /\b(?:va|vont|demain|prochaine?s?|bientot|futur|pourquoi|strategie|chez moi|je suis|suivis?|mes|mon|ma|entre|vs|contre|previens|alerte|acheter|conseil\w*)\b/.test(q)) return null;
  const O = OU.find(([r]) => r.test(q)), mondes = O ? O[1] : [...new Set(c.mondes?.length ? c.mondes : [c.ici])], garde = O?.[3], T = /\bsemaine\b/.test(q) ? 'p5' : /\bmois\b/.test(q) ? 'p21' : /\b(?:an|annee)\b/.test(q) ? 'an' : 'jour', duree = { p5: 'en une semaine', p21: 'en un mois', an: 'en un an' }[T];
  const monte = /\b(?:hausses?|monte\w*|montent|grimpe\w*|gagnants?|gagne\w*|gains?|gainers?)\b/.test(q), baisse = /\b(?:baisses?|baissent|chute\w*|chutent|perdants?|perd\w*|pertes?|losers?)\b/.test(q), n = garde ? 20 : 6;
  const siens = () => ACTIFS.filter((a) => mondes.includes(a.monde) && (!garde || garde(a)) && Number.isFinite(a.v)).map((a) => ({ a, v: a.v }));
  return { route: () => (c.vrai ? lireBouge(mondes, n, T).catch(() => {}) : null), dire() {
    const b = c.vrai ? bougeDe(mondes, n, T) : null, v = (x) => (T === 'jour' ? classe(x.a, x.l).jour : x.l[T]), bon = (l) => (l || []).filter((x) => !garde || garde(x.a)).map((x) => ({ a: x.a, l: x.l, v: v(x) })).filter((x) => Number.isFinite(x.v)), M = '#/marches';
    if (c.vrai ? !(b?.hausses?.length || b?.baisses?.length) : T !== 'jour') return [c.vrai ? 'Ces chiffres n’arrivent pas en ce moment. Ils sont aussi sur la page des marchés.' : 'Ici, les prix sont des exemples : je n’ai que ceux du jour. Avec un compte, je vous donne les vrais.', [['Voir les marchés', M]]];
    const H = (c.vrai ? bon(b.hausses) : siens()).filter((x) => x.v > 0).sort((x, y) => y.v - x.v), B = (c.vrai ? bon(b.baisses) : siens()).filter((x) => x.v < 0).sort((x, y) => x.v - y.v), deux = monte === baisse, k = brut(c) ? (deux ? 4 : 5) : deux ? 2 : 3, ou = O ? O[2] : 'sur vos marchés', x0 = (baisse && !monte ? B : H)[0] || B[0];
    // plusieurs marchés, plusieurs jours : New York en est encore à lundi quand la crypto est à mardi. Chacun porte alors le sien
    const jourDe = (x) => (c.vrai && x.l && seanceDe(x.l)) || 'aujourd’hui', J = new Set([...(monte || deux ? H.slice(0, k) : []), ...(baisse || deux ? B.slice(0, k) : [])].map(jourDe)), melange = !duree && J.size > 1;
    const jour = duree || (melange ? 'à leur dernière séance' : [...J][0] || (x0 ? jourDe(x0) : 'aujourd’hui')), dits = (l) => enListe(l.slice(0, k).map((x) => `${bas(x.a)} (${pct(x.v, 1)}${melange ? `, ${jourDe(x)}` : ''})`)), faux = reel.oui ? '' : ', en prix d’exemple', vide = (l, nom, rien) => (garde && l?.length ? `Personne ${ou} parmi les plus fortes ${nom} ${O[1].length > 1 ? 'du jour' : 'd’Europe'}, ${jour}.` : rien);
    const L = [(monte || deux) && (H.length ? `Les plus fortes hausses ${ou}, ${jour}${faux} : ${dits(H)}.` : vide(b?.hausses, 'hausses', `Rien ne monte ${ou}, ${jour}${faux}.`)), (baisse || deux) && (B.length ? `Les plus fortes baisses${deux && H.length ? '' : ` ${ou}, ${jour}${faux}`} : ${dits(B)}.` : vide(b?.baisses, 'baisses', `Rien ne baisse${deux ? '' : ` ${ou}, ${jour}${faux}`}.`))].filter(Boolean);
    const cite = ((monte || deux) && H.length) || ((baisse || deux) && B.length), cac = cite && O && garde && /\bcac\b/.test(q) && !brut(c) ? ' C’est tout Paris, pas le CAC 40 seul.' : '', fin = !cite || brut(c) ? '' : epure(c) ? ` Une forte ${baisse && !monte ? 'baisse' : 'hausse'} ne dit pas la suite : le lendemain, tout peut s’inverser.` : ' Cela dit ce qui a bougé, pas ce qui bougera.', un = mondes.length === 1 ? mondes[0] : 'tout';
    return [`${L.join(' ')}${cac}${O || brut(c) || mondes.length < 2 ? '' : ` Vos marchés, ce sont ${enListe(mondes.flatMap((m) => (m === 'or' ? ['l’or', 'les matières premières'] : [NOM_DU[m]])))}.`}${fin}`, [x0 && voir(x0.a), ['Voir toute la liste', T === 'jour' ? `#/tous/${un}/tri-${baisse && !monte ? 'baisse' : 'monte'}` : `#/tous/${un}`]].filter(Boolean)];
  } };
}

/* ---------- comment vont les marchés, là, maintenant ---------- */
const LES = "(?:(?:la |les )?bourses?(?: (?:de paris|de new york|francaise|americaine|europeennes?|mondiales))?|(?:les |le )?marches?(?: (?:financiers|actions?|mondiaux|americains?|europeens?|francais|us|crypto))?|(?:les )?(?:grands |principaux )?indices(?: boursiers)?|wall street|(?:les |la )?cryptos?(?:monnaies)?)", TOUT_DE_SUITE = "(?:aujourd'hui|ce matin|ce midi|cet apres-midi|ce soir|en ce moment|maintenant|actuellement|du jour|la)";
const ETATS = [
  `^(?:alors |et |dis )?comment (?:va|vont|ca va|se portent?|evoluent?|se comportent?|sont) ${LES}(?: ${TOUT_DE_SUITE})?$`, `^${LES},? (?:ca |elle |ils |elles )?(?:va|vont|se portent?) (?:bien|mal|comment)(?: ${TOUT_DE_SUITE})?$`, `^${LES} ${TOUT_DE_SUITE}$`,
  `^(?:(?:un |le |la |faire )?(?:petit )?(?:point|resume|etat|tendances?|ambiance|humeur|meteo|bilan|tour|situation))(?: rapide| general)? (?:sur |de |des |du |d'|dans )?${LES}(?: ${TOUT_DE_SUITE})?$`,
  `^(?:est-ce que? )?${LES},? (?:elle |ils |ca )?(?:est|sont)(?:-elle|-ils)? (?:plutot )?(?:en |dans le |au )?(?:hausse|baisse|vert|rouge)s?(?: ou (?:plutot )?(?:en |dans le |au )?(?:hausse|baisse|vert|rouge)s?)?(?: ${TOUT_DE_SUITE})?$`,
  `^(?:est-ce que? )?${LES},? (?:elle |ils |ca )?(?:montent?|baissent?|grimpent?|chutent?|descend(?:ent)?)(?: ou (?:elle |ils |ca )?(?:montent?|baissent?|descend(?:ent)?))?(?: ${TOUT_DE_SUITE})?$`,
  `^(?:que |qu'est-ce que |qu'est-ce qu')(?:fait|font) ${LES}(?: ${TOUT_DE_SUITE})?$`, `^${LES},? (?:elle |ils |ca )?(?:fait|font|dit|donne) quoi(?: ${TOUT_DE_SUITE})?$`, `^(?:il se passe quoi|que se passe-t-il|qu'est-ce qui se passe|quoi de neuf) (?:sur|a|en|dans|du cote de) (?:la |les |l')?${LES}(?: ${TOUT_DE_SUITE})?$`,
  `^(?:est-ce que? )?ca (?:monte|baisse|grimpe|descend|chute) ou (?:ca )?(?:monte|baisse|grimpe|descend|chute) ${TOUT_DE_SUITE}$`,
].map((r) => new RegExp(r));
// [la ville, son indice, un second pour qui veut plus, comment nommer ses actifs]
const PLACES = { europe: ['Paris', 'cac', null, 'd’Europe'], usa: ['New York', 'spx', '^IXIC', 'des États-Unis'] };
function etatDuJour(q, c) {
  if (!ETATS.some((r) => r.test(q))) return null; const crypto = /\bcrypto/.test(q), us = /\b(?:new york|americain|wall|us)/.test(q), fr = /\b(?:paris|francais|europeen)/.test(q), eux = crypto ? [] : us ? ['usa'] : fr ? ['europe'] : ['europe', 'usa'], aussi = crypto ? ['btc', 'eth'] : /\bmarches\b/.test(q) && !us && !fr ? [c.mondes?.includes('crypto') && 'btc', c.mondes?.includes('or') && 'or'].filter(Boolean) : [];
  const de = (id) => (id ? ACTIFS.find((a) => a.id === id) || connu(id) : null), voulus = () => [...eux.flatMap((m) => [PLACES[m][1], !epure(c) && PLACES[m][2]]), ...aussi].map(de).filter(Boolean);
  return { prix: true, route: async () => { if (!c.vrai) return; await Promise.all([!epure(c) && eux.includes('usa') ? trouverTous(['^IXIC']).catch(() => {}) : null, ...(epure(c) ? [] : [tousLesActifs(), ...(crypto ? ['crypto'] : eux).map((m) => lireTableau(m))].map((p) => p.catch(() => {})))]); await lirePrixDe(voulus()); }, dire() {
    const la = (a) => a && Number.isFinite(a.v), jourDe = (a) => (duJourMeme(a) ? '' : nomDuJour(a)), plat = (v) => Math.abs(v) < .1, vif = (a) => !c.vrai || (!jourDe(a) && ouvert(a)), fait = (a, v = vif(a)) => (plat(a.v) ? `${v ? 'ne bouge presque pas' : 'n’a presque pas bougé'} (${pct(a.v, 2)})` : `${v ? '' : 'a '}${a.v > 0 ? (v ? 'prend' : 'pris') : v ? 'perd' : 'perdu'} ${nb(Math.abs(a.v), Math.abs(a.v) < 1 ? 2 : 1)}\u202f%`);
    const V = eux.map((m) => ({ m, nom: PLACES[m][0], a: de(PLACES[m][1]), b: epure(c) ? null : de(PLACES[m][2]), dit: PLACES[m][3], s: c.vrai && !epure(c) ? partage(m) : null })).filter((x) => la(x.a)), A = aussi.map(de).filter(la); if (!V.length && !A.length) return ['Les chiffres des marchés n’arrivent pas en ce moment. Réessayez dans un instant.', [['Voir les marchés', '#/marches']]];
    const liens = [['Voir les marchés', '#/marches'], ...[...V.map((x) => x.a), ...A].slice(0, 2).map(voir)], S = (x) => x.s && x.s.seance === x.a.jour && x.s, K = crypto && c.vrai && !epure(c) && partage('crypto');
    if (brut(c)) return [[...V.map((x) => `${sujet(x.a).replace(/^Le /, '')} ${pct(x.a.v, 2)}${la(x.b) ? `, Nasdaq ${pct(x.b.v, 2)}` : ''}${jourDe(x.a) ? ` (${jourDe(x.a)})` : ''}${S(x) ? ` : ${S(x).hausses} hausses, ${S(x).baisses} baisses` : ''}.`), ...(A.length ? [`${A.map((a) => `${sujet(a).replace(/^Le |^L’/, '')} ${pct(a.v, 2)}`).join(', ')}.`.replace(/^./, (t) => t.toUpperCase())] : []), ...(K ? [`Cryptos : ${K.hausses} hausses, ${K.baisses} baisses.`] : [])].join(' '), liens];
    const phrase = (x, i) => { const j = jourDe(x.a), v = vif(x.a), quand = j ? `${j[0].toUpperCase()}${j.slice(1)}, ` : i && V.every((y) => !jourDe(y.a)) ? '' : 'Aujourd’hui, ', bouge = plat(x.a.v) ? (v ? 'ne bouge presque pas' : 'n’a presque pas bougé') : v ? (x.a.v > 0 ? 'monte' : 'baisse') : `a ${x.a.v > 0 ? 'monté' : 'baissé'}`; return `${quand}${x.nom} ${bouge} : ${bas(x.a)} ${plat(x.a.v) ? `est à ${pct(x.a.v, 2)}` : fait(x.a)}${la(x.b) ? `, ${bas(x.b)} ${fait(x.b)}` : ''}.${S(x) ? ` ${nb(S(x).hausses / S(x).n * 100, 0)} % des actifs ${x.dit} ${v ? 'montent' : 'ont monté'}.` : ''}`; };
    const suite2 = A.length ? `${A.map((a, i) => (i ? bas(a) : sujet(a)) + ' ' + fait(a)).join(', ')}.` : '', fin = K ? ` ${K.hausses} cryptos sur ${K.n} montent.` : '';
    return [`${[...V.map(phrase), suite2].filter(Boolean).join(' ')}${fin}${epure(c) ? ' Une journée ne dit pas la suite.' : ''}`, liens];
  } };
}

/* ---------- le point pivot, le trou à l'ouverture ---------- */
const PIVOT = /\b(?:points? )?pivots?\b/, GAP = /\bgaps?\b|\btrous? (?:de prix|d'ouverture|a l'ouverture)\b/;
function pivot(q, c) {
  if (!PIVOT.test(q) || !NON_DIT.test(q)) return null; const a = reste(q, new RegExp(PIVOT.source, 'g')); if (!a) return null;
  return { lire: [a], an: true, dire() {
    const S = suite(a.id, 'j'), k = finie(S); if (k < 1) return [`Il me manque la dernière séance ${chez(a)}.`, [voir(a)]]; const h = S.h[k], l = S.l[k], P = (h + l + S.c[k]) / 3, px = (v) => prixDe(a, v), d = le(S.t[k]);
    return [selon(c, `Le point pivot, c’est un repère de qui trade dans la journée : la moyenne du plus haut, du plus bas et de la clôture de la veille. Pour ${bas(a)}, il est à ${px(P)}. Pour commencer, ses niveaux de l’année en disent plus.`,
      `Le point pivot ${chez(a)} est à ${px(P)} : la moyenne du plus haut, du plus bas et de la clôture, à sa séance du ${d}. Au-dessus, on regarde ${px(2 * P - l)} ; en dessous, ${px(2 * P - h)}. C’est un repère pour la journée : je n’ai pas mesuré s’il sert vraiment.`,
      `Pivots ${chez(a)}, séance du ${d} : P ${px(P)}. R1 ${px(2 * P - l)}, R2 ${px(P + h - l)}. S1 ${px(2 * P - h)}, S2 ${px(P - h + l)}.`), [voir(a), lec(33)]];
  } };
}
function trou(q, c) {
  if (!GAP.test(q) || !NON_DIT.test(q)) return null; const a = reste(q, new RegExp(GAP.source, 'g')); if (!a) return null;
  return { lire: [a], an: true, dire() {
    if (a.classe === 'crypto') return [`${sujet(a)} ne ferme jamais : entre deux de ses bougies, il n’y a pas de trou.`, [voir(a), lec(22)]];
    const S = suite(a.id, 'j'), vraie = (i) => i > 0 && S.h[i] > S.l[i]; let k = S.n - 1; while (k > 0 && !vraie(k)) k--; if (k < 1) return [`Il me manque les ouvertures ${chez(a)}.`, [voir(a)]]; const g = (i) => (S.o[i] / S.c[i - 1] - 1) * 100, px = (v) => prixDe(a, v); let m = k; for (let i = Math.max(1, S.n - 63); i < S.n; i++) if (vraie(i) && Math.abs(g(i)) > Math.abs(g(m))) m = i;
    const grand = m === k ? ' C’est son plus grand depuis trois mois.' : ` Le plus grand depuis trois mois : ${pct(g(m), 1)}, le ${le(S.t[m])}.`;
    return [selon(c, `Un gap, c’est un trou : le prix rouvre plus haut, ou plus bas, qu’il n’avait fini. Le ${le(S.t[k])}, ${bas(a)} a ouvert à ${px(S.o[k])}, contre ${px(S.c[k - 1])} la veille au soir : ${pct(g(k), 1)}.${grand} En vrai, un stop peut alors partir plus bas que prévu.`, `Le ${le(S.t[k])}, ${bas(a)} a ouvert à ${px(S.o[k])}, contre ${px(S.c[k - 1])} à la clôture d’avant : un trou de ${pct(g(k), 1)}.${grand} En réel, par-dessus un trou, un stop part au premier prix, pas au vôtre.`,
      `Gap ${chez(a)}, séance du ${le(S.t[k])} : ${pct(g(k), 1)} (${px(S.c[k - 1])}, puis ${px(S.o[k])} à l’ouverture).${grand}`), [voir(a), lec(22)]];
  } };
}

/* ---------- deux prix qui bougent ensemble, ou non ---------- */
const CORREL = /\b(?:correl\w*|decorrel\w*|bougent ensemble|evoluent ensemble|suit le meme chemin)\b/, JOURS = 90;
/** De combien deux prix bougent ensemble, d'un jour commun à l'autre : { r de −1 à +1, n }, ou null. */
export function correlation(A, B, jours = JOURS) {
  const de = (S) => { const m = new Map(), fin = S.clos === false ? S.n - 1 : S.n; for (let i = Math.max(0, S.n - 3 * jours); i < fin; i++) m.set(new Date(S.t[i]).toISOString().slice(0, 10), S.c[i]); return m; }, a = de(A), b = de(B), L = [...a.keys()].filter((j) => b.has(j)).sort().slice(-jours - 1); if (L.length < 41) return null;
  const x = [], y = []; for (let i = 1; i < L.length; i++) { x.push(a.get(L[i]) / a.get(L[i - 1]) - 1); y.push(b.get(L[i]) / b.get(L[i - 1]) - 1); } const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n; let xy = 0, xx = 0, yy = 0; for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; } return xx && yy ? { r: xy / Math.sqrt(xx * yy), n } : null;
}
const ensemble = (r) => { const f = Math.abs(r); return f < .2 ? 'chacun va de son côté' : r > 0 ? (f >= .7 ? 'ils bougent presque toujours ensemble' : f >= .4 ? 'ils bougent souvent ensemble' : 'ils bougent un peu ensemble') : f >= .7 ? 'ils bougent presque toujours à l’inverse' : f >= .4 ? 'ils bougent souvent à l’inverse' : 'ils bougent un peu à l’inverse'; };
function deuxPrix(q, c) {
  if (!CORREL.test(q) || !NON_DIT.test(q)) return null; const t = q.replace(new RegExp(CORREL.source, 'g'), ' ').replace(/\b(?:entre|quelle|est|la|le|les|l'|du|de|des|d'|a|ont|ils|sont|une|avec|sur|donne[rz]?|moi|calcul\w*|forte?)(?![a-z'])/g, ' ').replace(/\s+/g, ' ').trim(), EUR = ACTIFS.find((x) => x.id === 'eurusd');
  let l = null, dollar = -1; const M = t.split(/\s*(?:,|\/|\bet\b|\bou\b|\bvs\b|\bcontre\b)\s*|\s+/).filter(Boolean); for (let i = 1; i < M.length && !l; i++) { const de = [M.slice(0, i).join(' '), M.slice(i).join(' ')], r = de.map((x) => (/^(?:dollar|usd|dxy)$/.test(x) ? EUR : seulNom(x))); if (r[0] && r[1] && r[0] !== r[1]) { l = r; dollar = de.findIndex((x) => /^(?:dollar|usd|dxy)$/.test(x)); } } if (!l) return null;
  return { lire: l, an: true, dire() {
    const R = correlation(suite(l[0].id, 'j'), suite(l[1].id, 'j')); if (!R) return [`Je n’ai pas assez de jours communs entre ${bas(l[0])} et ${bas(l[1])} pour le calculer.`, l.map(voir)]; const r = dollar >= 0 ? -R.r : R.r, noms = l.map((a, i) => (i === dollar ? 'le dollar' : bas(a))), v = `${r < 0 ? '−' : '+'}${nb(Math.abs(r), 2)}`, ainsi = ensemble(r);
    const parLui = dollar >= 0 ? (brut(c) ? ' Dollar mesuré par l’euro/dollar, à l’envers.' : ' Pour le dollar, je lis l’euro face au dollar, à l’envers.') : '';
    return [selon(c, `Ces derniers mois, ${ainsi}, ${noms[0]} et ${noms[1]} : ${v}, sur une échelle qui va de −1, toujours à l’inverse, à +1, toujours ensemble.${parLui} Cela change avec le temps.`, `Corrélation entre ${noms[0]} et ${noms[1]} : ${v} sur ${R.n} séances communes. À +1, ils bougent toujours ensemble ; à −1, toujours à l’inverse. Ici, ${ainsi}.${parLui} Cela change avec le temps.`,
      `Corrélation ${noms[0]} / ${noms[1]}, variations quotidiennes, ${R.n} séances : ${v}. ${ainsi[0].toUpperCase()}${ainsi.slice(1)}.${parLui}`), l.map(voir)];
  } };
}

/* ---------- où poser son stop ---------- */
function monStop(q, c) {
  if (!/\bstops?(?: loss)?\b/.test(q) || /\b(?:suiveurs?|trailing|garanti|c'est quoi|veut dire|bouge\w*|deplac\w*|enleve\w*|retire\w*|parti|saute|touche|declench\w*|definition|sert|short|\d)/.test(q) || !/\b(?:ou|combien|quel|quelle|comment|mets?|mettre|placer?|poser?|niveau|distance|bon|ideal)\b/.test(q)) return null;
  const a = reste(q, /\b(?:stops?(?: loss)?|je|j'|on|mets?|mettre|place|placer|pose|poser|niveau|distance|bon|ideal|quel|comment|dois|doit|faut|choisir|calculer|fixer|si|achete)(?![a-z])/g); if (!a || c.positions.some((p) => p.id === a.id)) return null;
  return { lire: [a], an: true, dire() {
    const o = ordinaire(a.id), d = sortiesDe(c, a.id), p = a.prix, bas2 = p * (1 - d.stop / 100), fois = d.stop / o, exemple = reel.oui ? '' : ' (prix d’exemple)';
    return [selon(c, `C’est à vous de choisir la perte que vous acceptez. Un repère : ces dernières semaines, ${bas(a)} bouge d’environ ${nb(o, 1)} % par jour. Un stop plus près partirait pour un rien. Dans l’ordre, je vous en propose un à ${nb(d.stop, d.stop % 1 ? 1 : 0)} %, soit ${prixVoulu(a, bas2)}${exemple}. Les boutons − et + le déplacent.`,
      `Il part de la perte que vous acceptez, puis de l’actif. Ces dernières semaines, ${bas(a)} parcourt ${nb(o, 1)} % par jour : plus près, le stop saute sur le bruit. Dans l’ordre, le site vous en propose un à ${nb(d.stop, d.stop % 1 ? 1 : 0)} %, soit ${prixVoulu(a, bas2)}${exemple}. Plus il est loin, plus la somme doit être petite.`,
      `ATR 14 ${chez(a)} : ${nb(o, 1)} %. Stop proposé dans l’ordre : ${nb(d.stop, d.stop % 1 ? 1 : 0)} %, soit ${prixVoulu(a, bas2)}${exemple}, ${nb(fois, 1)} ATR. La taille suit la distance.`), [['Préparer l’ordre', `#/actif/${a.id}/ordre`], lec(7)]];
  } };
}

/* ---------- le recul de son compte ---------- */
function recul(q, c) {
  if (!/\b(?:mon|ma|mes)\b.{0,16}\b(?:drawdowns?|dd|pire (?:recul|baisse|perte)|plus (?:gros|grosse|grand|grande|forte?) (?:recul|baisse|chute))\b|\b(?:drawdown|recul)\b.{0,12}\b(?:de mon|du|mon) (?:compte|portefeuille|capital)\b/.test(q) || /\d/.test(q)) return null;
  return { route: () => (c.vrai && (c.positions.length || c.fermees.length) ? lireCourbe(c, 't').catch(() => {}) : null), dire() {
    if (!c.positions.length && !c.fermees.length) return [selon(c, `Aucun recul : vous n’avez encore rien acheté, vos ${euros(total(c))} sont entiers.`, `Aucun recul pour l’instant : ni achat en cours, ni vente. Vos ${euros(total(c))} sont entiers.`, 'Aucun trade : pas encore de drawdown.'), [lec(26)]];
    const V = histoire(c, 't'), n = V.length; if (n < 3) return ['Il me faut quelques soirs de plus pour le mesurer : votre compte est encore tout neuf.', [['Voir mon compte', '#/accueil'], lec(26)]];
    let haut = 0, pire = 0, de = 0, a = 0; for (let i = 1; i < n; i++) { if (V[i] > V[haut]) haut = i; const r = (V[i] / V[haut] - 1) * 100; if (r < pire) { pire = r; de = haut; a = i; } } const max = Math.max(...V), ici = (V[n - 1] / max - 1) * 100, q2 = (i) => quand('t', i, n, c).replace(/^à /, ''), entre = (x, y) => { const p = x.match(/^(le \S+) (\S+)$/), z = y.match(/^le \S+ (\S+)$/); return p && z && p[2] === z[1] ? `entre ${p[1]} et ${y}` : `entre ${x} et ${y}`; }, fin = ici < -.05 ? ` En ce moment, il est ${nb(Math.abs(ici), 1)} % sous son plus haut, ${euros(max)}.` : ' En ce moment, il est à son plus haut.';
    if (pire > -.05) return [selon(c, 'Aucun recul qui compte : depuis le départ, votre compte n’est jamais descendu nettement sous son plus haut.', 'Aucun recul qui compte depuis le départ.', 'Drawdown max. : moins de 0,1 %.'), [['Voir mon compte', '#/accueil'], lec(26)]];
    return [selon(c, `La plus grosse baisse de votre compte, depuis le départ : ${pct(pire, 1)}, ${entre(q2(de), q2(a))}.${fin} Pour revenir, il faut toujours monter un peu plus que ce que l’on a perdu.`, `Votre plus gros recul depuis le départ : ${pct(pire, 1)}, ${entre(q2(de), q2(a))}, sur les valeurs de fin de journée.${fin}`, `Drawdown max. : ${pct(pire, 1)}, ${entre(q2(de), q2(a))} (fins de journée).${fin}`), [['Voir mon compte', '#/accueil'], lec(26)]];
  } };
}

/** Le premier qui sait lire cette phrase, ou null. q : la phrase au clair, sans sa ponctuation finale. */
export const demandeDePrix = (q, question, c) => classement(q, c) || etatDuJour(q, c) || pivot(q, c) || trou(q, c) || deuxPrix(q, c) || monStop(q, c) || recul(q, c);
