// « C'est quoi, BTC ? », « sa veut dire koi le PER », « momentum ça veut dire quoi » : le mot que l'on demande, quelle que soit la tournure, et ce qu'il veut dire.
// On lit la phrase telle qu'elle est écrite, avant toute correction : « vwap » corrigé deviendrait « swap ».
import { lire, saitDeja, debanque } from '../nord.js';
import { actif, trouverActif, LECONS } from './compte.js';
import { prixDe, reel } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { MOTS, presque } from './mots.js';
import { precis } from './precis.js';
import { chercherMot, motDe, sigleDe, clef, nomsConnus } from './noms-courts.js';
import { parLettres } from './ordres.js';
import { duJourMeme, nomDuJour } from './heures.js';
import { bas, chez } from './reperes.js';
import { brut, epure } from './simple.js';

/* ---------- la tournure ---------- */
const QUOI = '(?:quoi|koi|qoi|kwa|coi)', CEST = "(?:c'est|c'et|cest|c est|c'etait|ces|ce|c|ses|s'est|sait|sais|se|ce sont)", CA = '(?:ca|sa|cela)', DIRE = "(?:(?:veut|veu|veux|ve|veulent|voudrait|voulait|vou)(?: bien)? (?:dire|dir|dires)|signifi(?:e|ent|es|er)|represente(?:nt)?|designe|correspond(?:ent)?(?: a)?)", QUEST = "(?:qu'?est[ -]?ce|kes ?ce|qu'? ?es ?ce|qu est[ -]ce)(?: ?(?:que?|qu'))?";
const bout = "(?![a-z0-9'])", ou = (...l) => l.join('|');
// « … ce que ça veut dire », après « explique-moi » ou « je comprends pas »
const SUITE = `(?: (?:ce que|ce qu'|a ${QUOI}))?(?: ?${CEST}(?: ${QUOI})?)?(?: que)?(?: ${CA})?(?: ${DIRE})?`;
// ce qui demande un sens : devant le mot, puis derrière
const DEVANT = new RegExp(`^(?:${ou(`${CEST} ?(?:donc |encore |deja )?${QUOI}`, `${QUOI} c(?:'est)?`, `${QUEST}(?: ?(?:c'est|cest))?(?: que)?(?: ${CA})?(?: ${DIRE})?`, `(?:${CA} )?${DIRE} ?${QUOI}`, `(?:que|ke) (?:${CA} )?${DIRE}`, `(?:a )?${QUOI} (?:${CA} )?(?:correspond(?:ent)?|sert|servent|represente)`, `(?:${CA} )?(?:sert|correspond) a ${QUOI}`, 'kes?ako|kezako|qu?esako|qu?ezako', "(?:(?:quelle est|c'est quoi|donne[rz]?(?:[ -]moi)?) )?(?:la )?(?:definition|signification|explication|traduction)(?: exacte)?(?: de| du| d'| des)?", "(?:(?:quelles? est|quelles? sont|quelle|(?:il )?y ?a|comme) )?(?:quoi comme )?(?:la |les |une )?diff(?:erences?)?(?: exacte)?(?: (?:qu'il )?y ?a(?:[ -]t[ -]il)?)? entre", "(?:quel est )?(?:le )?sens (?:de|du|d'|des)", `(?:(?:tu|vous|on) (?:peux|peut|pouvez|pourrais|pourriez) |peux[ -]tu |pouvez[ -]vous )?(?:m')?(?:explique[rsz]?|definis|definir|traduis|traduire)(?:[ -]moi)?${SUITE}`, `(?:je|j') ?(?:ne |n')?(?:comprend[s]?|connai[st]?|capte|pige|sai[st]?) (?:pas|rien a|toujours pas)${SUITE}`, `(?:j'?ai|g) (?:pas|rien|toujours pas) (?:compris|capte|pige)(?: a)?${SUITE}`)})${bout}[ ,:=]*`);
const DERRIERE = new RegExp(`[ ,:=]*(?<![a-z0-9'])(?:${ou(`${CEST} ?(?:donc |encore |deja )?${QUOI}`, `(?:${CA} )?${DIRE} ?${QUOI}`, `(?:${CA} )?(?:sert|correspond) a ${QUOI}`, `a ${QUOI} ${CA} sert`, `${CEST} (?:l'abreviation|le diminutif|les initiales) de ${QUOI}`, 'kes?ako|kezako|qu?esako', 'definition|signification|explication', QUOI)})$`);
// ce qui n'ajoute rien : une politesse, une hésitation, un geste vers l'écran
const RIEN = "et|mais|alors|donc|du coup|ben|bah|euh|heu|hum|ah|oh|ok|oui|non|dis|dites|dis[ -]moi|dites[ -]moi|bonjour|bonsoir|salut|coucou|hello|hey|yo|nord|stp|svp|s'il (?:te|vous) plait|pardon|desolee?|excuse[zr]?(?:[ -]moi)?|(?:j'ai )?(?:une |petite )?question|merci|sinon|aussi|encore|deja|exactement|au juste|en fait|en gros|en clair|en francais|en trading|en bourse|en crypto|sur (?:le|ce) (?:site|graphique|tableau)|sur (?:l'|un )?(?:ecran|graphique)|a l'ecran|(?:je|j') ?(?:veux|voudrais|voulais|aimerais|souhaite) (?:savoir|comprendre)|(?:tu|vous) (?:peux|pouvez|sais|savez|pourrais) (?:me )?(?:dire|expliquer)|c'est (?:marque|ecrit)|(?:il )?y[' ]?a (?:marque|ecrit)|(?:je|on) (?:vois|voit|lis|lit)(?: marque| ecrit)?(?: partout)?|partout|ici|la|ce truc|le truc|un truc|truc|machin|ce mot|le mot|ce terme|le terme|le sigle|ce sigle|les lettres|ces lettres|l'abreviation|cette abreviation|le nom|ca|sa|cela";
const AVANT = new RegExp(`^(?:${RIEN})${bout}[ ,:.!]*`), APRES = new RegExp(`[ ,:.!]*(?<![a-z0-9'])(?:${RIEN})$`), ARTICLE = /^(?:(?:une?|des|les?|la|du|de|en|ton|son|sa|ses|votre|vos|notre|cet|cette|ces|au|aux) |[ld]')/, A_SOI = /^(mon|ma|mes) /;
const sens1 = new RegExp(DIRE), LETTRES = /\b(sens|signification|traduction|sigle|lettres|abreviation|initiales|diminutif)\b/;
/** Le mot que cette question demande d'expliquer : { mot, nu (sans son article), quoi (on demande un sens), veut (« veut dire » : on demande aussi les lettres), ecart (« la différence entre… » : il y en a deux) }. */
export function demande(question) {
  let q = lire(question).replace(/[?!;«»"()…]+/g, ' ').replace(/\.+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(), quoi = false, ecart = false, veut = LETTRES.test(q);
  for (let i = 0; i < 12; i++) {
    if (quoi && q.includes(' ') && chercherMot(q)) break; // un nom connu ne se rogne pas : « déjà vu », « croissance du CA »
    const avant = q; let m;
    if ((m = q.match(DEVANT)) && m[0].length < q.length) { quoi = true; veut ||= sens1.test(m[0]); ecart ||= /\bentre\b/.test(m[0]); q = q.slice(m[0].length); }
    else if ((m = q.match(DERRIERE)) && m.index > 0) { quoi = true; veut ||= sens1.test(m[0]); q = q.slice(0, m.index); }
    else if ((m = q.match(AVANT)) && m[0].length < q.length) q = q.slice(m[0].length);
    else if ((m = q.match(APRES)) && m.index > 0) q = q.slice(0, m.index);
    q = q.replace(/^[ ,:.=-]+|[ ,:=]+$/g, ''); if (q === avant) break;
  }
  // « ça veut dire quoi ? », « c'est quoi ça » : il montre du doigt, sans dire le mot
  if ((quoi && /^(ca|cela|sa)$/.test(q) && !(/[a-z]/.test(question) && /\bCA\b/.test(question))) || (!quoi && [DEVANT, DERRIERE].some((r) => q.match(r)?.[0] === q))) return { mot: '', nu: '', quoi: true, veut };
  return { mot: q, nu: q.replace(ARTICLE, '').trim(), quoi, veut, ecart };
}

/* ---------- la réponse ---------- */
const net = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), lec = (n) => [`Leçon : ${LECONS[n].t}`, `#/lecon/${n}`], voir = (a) => [[`Voir ${bas(a)}`, `#/actif/${a.id}`], ['Me prévenir d’un prix', `#/accueil/alerte/${a.id}`]];
// son prix, et de quand il date : un jour de fermeture, c'est celui de la dernière séance
const auPrix = (a) => { if (a.prix === null || a.prix === undefined) return ''; const p = prixDe(a); if (a.ancien) return ` Son dernier prix connu : ${p}.`; const jour = !duJourMeme(a) && nomDuJour(a), faux = reel.oui ? '' : ', un prix d’exemple'; return a.unite === ' pts' ? (jour ? ` ${jour[0].toUpperCase()}${jour.slice(1)}, il était à ${p}.` : ` Il est à ${p}${faux}.`) : ` Son prix est de ${p}${faux}${jour ? `, celui de ${jour}` : ''}.`; };
// les définitions écrites d'avance (nord.js) en disent plus que le lexique : elles passent devant, si elles parlent bien de ce mot-là
const RICHES = new Set(['Stop', 'Objectif', 'Volatilité', 'Bougie', 'RSI', 'ATR', 'ETF', 'Spread', 'Effet de levier', 'Support', 'Résistance', 'Volume', 'Backtest', 'Position', 'Indice', 'Swap', 'Slippage', 'Bourse', 'Dividende', 'Tendance', 'Ordre', 'Marge', 'Scalping', 'Day trading', 'Pullback', 'Ordre au marché', 'Ordre à cours limité', 'Long', 'Titre', 'Indicateur', 'Stratégie', 'Actif', 'Devise', 'Matière première', 'Marché']);
const dejaDit = (x, question) => RICHES.has(x[0]) && saitDeja(question) && lire(debanque(question)[0]).includes(lire(x[0]).replace(/^effet de |^ordre /, ''));
// qui trade déjà lit la définition serrée, quand elle existe ; les autres, celle du lexique
const serree = (c, x) => (brut(c) && precis(lire(x[0]).replace(/\u2212/g, '-').replace(/^effet de /, ''))) || null, phrase = (c, x) => serree(c, x)?.[2] || x[1], OUTIL = { Alerte: ['Poser une alerte', '#/accueil/alerte'], Scanner: ['Ouvrir le scanner', '#/occasions'], Occasion: ['Ouvrir le scanner', '#/occasions'] }, SUR_LE_SITE = { 'Scanner à critères': ['Ouvrir le scanner à critères', '/scanner'], 'MSCI World': ['Voir les fonds', '#/tous/tout/famille-fonds'] }, lecon = (c, x) => (c.vrai && SUR_LE_SITE[x[0]]) || OUTIL[x[0]] || lec(serree(c, x)?.[3] || x[2]);
// deux monnaies collées : « EUR/USD », « gbpjpy »
const MONNAIES = { eur: ['l’euro', 'à l’euro', 'd’euros', 'un euro'], usd: ['le dollar', 'au dollar', 'de dollars', 'un dollar'], gbp: ['la livre', 'à la livre', 'de livres', 'une livre'], jpy: ['le yen', 'au yen', 'de yens', 'un yen'], chf: ['le franc suisse', 'au franc suisse', 'de francs suisses', 'un franc suisse'], cad: ['le dollar canadien', 'au dollar canadien', 'de dollars canadiens', 'un dollar canadien'], aud: ['le dollar australien', 'au dollar australien', 'de dollars australiens', 'un dollar australien'], xau: ['l’or', '', '', 'une once d’or'], xag: ['le métal argent', '', '', 'une once d’argent'] }, CRYPTOS = { btc: 'btc', eth: 'eth', sol: 'sol', xrp: 'xrp', bnb: 'bnb' };
function paire(t) {
  const m = t.match(/^([a-z]{3})[ /-]?([a-z]{3,4})$/); if (!m) return null; const y = MONNAIES[m[2].slice(0, 3)], nom = `${m[1].toUpperCase()}/${m[2].toUpperCase()}`; if (!y || !y[2] || m[1] === m[2]) return null;
  if (CRYPTOS[m[1]]) { const a = actif(m[1]); return { dit: `${nom}, c’est le prix ${chez(a)}, compté en ${y[2].replace(/^d[e’] ?/, '')}.${auPrix(a)}`, liens: voir(a), actifs: [a] }; }
  const x = m[2].length === 3 && MONNAIES[m[1]]; if (!x) return null; const a = actif(m[1] === 'xau' ? 'or' : m[1] === 'xag' ? 'argent' : m[1] + m[2]) || parLettres((m[1] + m[2]).toUpperCase() + '=X');
  return { dit: `${nom}, c’est ${x[0]} face ${y[1]} : combien ${y[2]} pour ${x[3]}.${a ? auPrix(a) : ''}`, liens: a ? voir(a) : [lec(17)], actifs: a ? [a] : [] };
}
// les lettres d'un actif, celles de la Bourse : « AAPL », « MC.PA »
const racine = (a) => symboleDe(a.id).replace(/(-USD|=[FX]|\.[A-Z]+)$/, '');
function lettresDe(t) { if (t.length < 2 || /\s/.test(t)) return null; const a = trouverActif(t) || parLettres(t) || parLettres(t.toUpperCase()); return a && [racine(a), symboleDe(a.id)].some((s) => net(s) === net(t)) && net(lire(a.n)) !== net(t) ? a : null; }

function unSens(c, d, t, question, seul = true) {
  if (!t) return null; const i = question.toLowerCase().indexOf(t), ecrit = i < 0 ? '' : question.slice(i, i + t.length), crie = /[A-Z]{2}|^[A-Z]&/.test(ecrit) && (/[a-z]/.test(question) || question.trim().split(/\s+/).length < 3), s = sigleDe(t), a0 = s && s[2] && (actif(s[2]) || (/[\^=.]/.test(s[2]) && parLettres(s[2])));
  if (a0) return d.quoi || epure(c) ? { dit: `${s[0]}, ${s[1]}.${auPrix(a0)}`, liens: voir(a0), actifs: [a0] } : null;
  if (s && (d.quoi || crie || t.length > 2)) { const m = MOTS.find((x) => x[0] === s[2]); if (!m) return { dit: `${s[0]}, ${s[1]}.`, liens: s[3] ? [lec(s[3])] : [], actifs: [] }; if (d.veut || net(lire(m[0])) !== net(s[0])) return { dit: `${s[0]}, ${brut(c) ? s[1].replace(/ : .*$/, '') : s[1]}. ${phrase(c, m)}`, liens: [lecon(c, m)], actifs: [] }; }
  const p = d.quoi && paire(t); if (p) return p; if (!d.quoi && !crie && /^(.|ca)$/.test(t)) return null;
  const [x, autre] = chercherMot(t.replace(/^[+-]?\d+([.,]\d+)? ?(?=r$)/, ''), d.quoi) || []; if (x) return seul && !serree(c, x) && dejaDit(x, question) ? null : { dit: `${serree(c, x)?.[1] || x[0]}${autre && !clef(x[0]).includes(clef(autre)) ? `, ou ${autre}` : ''}. ${phrase(c, x)}`, liens: [lecon(c, x)], actifs: [], terme: true };
  if (!d.quoi || (!crie && (d.mot !== d.nu || saitDeja(question)))) return null; const a = lettresDe(t); return a ? { dit: `${t.toUpperCase()}, c’est le nom court ${chez(a)}${a.monde === 'crypto' ? '' : ' en Bourse'}.${auPrix(a)}`, liens: voir(a), actifs: [a] } : null;
}
const PARTS = { 10: 'un dixième', 20: 'un cinquième', 25: 'un quart', 50: 'la moitié', 75: 'les trois quarts', 100: 'le tout' };
function pourCent(c, [, signe, n]) {
  const v = +n.replace(',', '.'), fr = String(v).replace('.', ','); if (signe && v < 100) { const haut = signe === '+'; return `${haut ? '+' : '−'}${fr} %, c’est une ${haut ? 'hausse' : 'baisse'} : 100 € en deviennent ${String(+(100 + (haut ? v : -v)).toFixed(2)).replace('.', ',')}.`; }
  return brut(c) ? `${fr} pour cent. Tapez le terme écrit à côté : c’est lui qui a un sens.` : `${fr} %, c’est ${fr} sur 100${PARTS[v] ? ` : ${PARTS[v]}` : ''}. Demandez-moi aussi le mot écrit à côté : c’est lui qui dit de quoi l’on parle.`;
}
const QUEL = (c) => ({ dit: brut(c) ? 'Quel terme ? Tapez-le seul : « RSI », « facteur de profit ».' : 'Quel mot ? Écrivez-le comme vous le voyez, même si ce ne sont que des lettres : « c’est quoi, le RSI ? ». Dans mes réponses, les mots soulignés s’expliquent d’un toucher.', liens: [c.vrai ? ['Ouvrir le glossaire', '/learn/glossaire'] : ['Voir les leçons', '#/apprendre']] });
/** Ce que veut dire le mot demandé : { dit, liens, actifs (ceux dont il dit le prix), terme (une définition), quoi (la question demande bien un sens), doute (il manque le mot : une IA, si elle est là, fera mieux) }, ou null si elle demande autre chose. */
export function sens(c, question) {
  const d = demande(question); if (d.quoi && !d.mot) return { ...QUEL(c), actifs: [], quoi: true, doute: true };
  // « ça veut dire quoi, 75 % ? »
  const cent = d.quoi && d.mot.match(/^([-+\u2212]?) ?(\d+(?:[.,]\d+)?) ?(?:%|pour ?cents?)$/); if (cent) return { dit: pourCent(c, cent), liens: [lec(1)], actifs: [], quoi: true };
  if (!d.mot || d.mot.length > 60 || (d.quoi ? A_SOI.test(d.mot) : d.nu.split(' ').length > 3)) return null; // « c'est quoi mes positions » : il parle de son compte
  const un = (t) => unSens(c, d, t, question), r = un(d.mot) || un(d.nu); if (r) return { ...r, quoi: d.quoi };
  // « c'est quoi le stop et l'objectif ? » : les deux, s'il connaît les deux
  const l = d.quoi ? d.mot.split(/ (?:et|ou|puis) |, ?| \/ /).map((t) => t.trim()).filter(Boolean) : []; if (l.length < 2 || l.length > 3) return null; const R = l.map((t) => unSens(c, d, t, question, false) || unSens(c, d, t.replace(ARTICLE, ''), question, false)); if (R.some((x) => !x)) return null;
  // deux actifs se comparent (ordres.js) ; et si une réponse écrite d'avance parle déjà des deux, elle dit mieux ce qui les sépare
  if (d.ecart && (R.every((x) => x.actifs.length) || (saitDeja(question) && l.every((t) => lire(debanque(question)[0]).includes(clef(t).slice(0, 6)))))) return null;
  return { dit: R.map((x) => x.dit).join(' '), liens: R.flatMap((x) => x.liens.slice(0, 1)).filter((x, i, m) => m.findIndex((y) => y[1] === x[1]) === i), actifs: R.flatMap((x) => x.actifs), quoi: true, terme: R.every((x) => x.terme), termes: R.map((x) => x.dit) };
}
/** Une faute dans le mot demandé : un seul mot du lexique est tout proche, ou rien. À n'essayer qu'en dernier. */
export function sensProche(c, question) {
  const d = demande(question), k = clef(d.nu); if (!d.quoi || k.length < 5) return null; const l = [...new Set(nomsConnus().filter((n) => n.length > 4 && presque(k, n)).map((n) => motDe(n)))]; if (l.length !== 1) return null; const [x] = l;
  return { dit: `${x[0]}. ${phrase(c, x)}`, liens: [lecon(c, x)], actifs: [], terme: true, quoi: true };
}
/** « BTC » tout seul, pour qui débute : « BTC, c’est le nom court du bitcoin. » Vide si ce n'est pas un nom court. */
export const nomCourt = (question) => { const d = demande(question), s = !d.quoi && sigleDe(d.nu); return s && actif(s[2]) && /^c’est le nom/.test(s[1]) && net(s[0]) === net(d.nu) ? `${s[0]}, ${s[1]}.` : ''; };
