// Les phrases des petits calculs de Nord (calcul.js lit la demande). Trois façons de les dire : l'idée et un exemple pour qui débute, le calcul pour qui a les bases, le résultat seul pour qui trade déjà.
// Un calcul n'est ni une prévision, ni un conseil : quand il parle de demain, ou d'un gain, on le dit.
import { actif, euros, signe, total, enEuros, monnaie, position, valeur, TAUX } from './compte.js';
import { prixDe } from '../mondes.js';
import { nb } from './nombres.js';
import { titreDe } from '../nord.js';
import { epure, brut } from './simple.js';
import { sujet, bas, chez } from './reperes.js';
import { suite } from './moteur.js';
import { mouvement, quandDit } from './agir.js';
import { facture, sansFrais, maximum } from '../donnees/actes.js';
import { symboleDe } from '../donnees/symboles.js';
import { tauxMoyen, tauxTaxe } from '../couts.js';

const pc = (v) => { const a = Math.abs(v), d = a >= 100 ? 0 : Number.isInteger(+a.toFixed(1)) ? 0 : a < 1 && +a.toFixed(1) !== +a.toFixed(2) ? 2 : 1; return `${nb(a, d)} %`; }, sg = (v) => (Math.abs(v) < .005 ? '0 %' : `${v < 0 ? '−' : '+'}${pc(v)}`);
/** Une somme se lit sans ses centimes dès qu'elle est grande ; Q : un nombre de titres, avec ce qu'il faut de chiffres. */
const E = (v) => (Math.abs(v) >= 100 ? euros(Math.round(v)) : euros(+v.toFixed(2))), Q = (n) => (n >= 1 ? n.toLocaleString('fr-FR', { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 }) : n.toLocaleString('fr-FR', { maximumSignificantDigits: 3 })).replace(/\s/g, '\u202f');
const R2 = (r) => r.toLocaleString('fr-FR', { maximumFractionDigits: r >= 10 ? 0 : 2 }), EU = (v) => (v >= 1000 ? E(v) : euros(+v.toFixed(2))), GROS = (a, v) => (v >= 1000 ? prixDe(a, Math.round(v)).replace(/,0+(?=\D|$)/, '') : prixDe(a, v)); // un ratio, le prix d'un titre en euros, une grosse somme dans la monnaie de l'actif
const lec = (n) => [`Leçon : ${titreDe(n)}`, `#/lecon/${n}`], voir = (a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`], etranger = (a) => monnaie(a) !== 'EUR';
const ONCES = new Set(['or', 'argent', 'PL=F', 'PA=F']), BARILS = new Set(['petrole', 'BZ=F']);
// ce que l'on compte : des actions, des parts, des onces ; ou rien, quand cela ne s'achète pas à l'unité
function unites(a, n) {
  const s = n >= 2 ? 's' : ''; if (a.classe === 'action') return `action${s} ${a.n}`; if (a.classe === 'fonds') return `part${s} ${chez(a)}`; if (a.classe === 'crypto') return a.id === 'btc' ? `bitcoin${s}` : symboleDe(a.id).split('-')[0];
  return ONCES.has(a.id) ? `once${s} ${chez(a)}`.replace(/de l’/, 'd’') : BARILS.has(a.id) ? `baril${s} ${chez(a)}`.replace(/ du /, ' de ') : null;
}
const UNE = (a) => (a.classe === 'action' ? 'Une action' : a.classe === 'fonds' ? 'Une part' : a.id === 'btc' ? 'Un bitcoin' : ONCES.has(a.id) ? 'Une once' : BARILS.has(a.id) ? 'Un baril' : 'Un seul');
const PAS_A_L_UNITE = (a) => `${sujet(a)} ne s’achète pas à l’unité : ici, vous placez une somme, et elle suit son prix, ${prixDe(a)} en ce moment.`;
/** Ce que coûtent l'achat, la taxe et la vente d'une somme. Sans actif nommé : comme une action étrangère. La visite n'en compte pas : on dit ceux d'un compte. */
export function couts(c, mise, a = null, sens = 'LONG') {
  if (c.vrai) return facture(c, a || actif('aapl'), mise, null, sens); const s = symboleDe((a || actif('aapl')).id), t = mise * tauxMoyen(s); return { achat: t, vente: t, taxe: sens === 'SHORT' ? 0 : mise * tauxTaxe(s) };
}
const JOUR = 864e5, dateDite = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er '), moisDit = (t) => new Date(t).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Le jour d'où part un « il y a 5 ans », un « en 2020 » ou un « depuis janvier ». */
export function depart(t, der) {
  const d = new Date(der); if (t.debut) return Date.UTC(d.getUTCFullYear(), 0, 1); if (t.an) return Date.UTC(t.an, t.mois, t.jour); if (t.u === 'jour') return der - t.n * JOUR; if (t.u === 'semaine') return der - t.n * 7 * JOUR;
  const mois = Math.round(t.u === 'an' ? t.n * 12 : t.n), an = d.getUTCFullYear(), m = d.getUTCMonth() - mois; return Date.UTC(an, m, Math.min(d.getUTCDate(), new Date(Date.UTC(an, m + 1, 0)).getUTCDate()));
}
const DUREE = { an: ['un an', (n) => `${Q(n)} ans`], mois: ['un mois', (n) => `${Q(n)} mois`], semaine: ['une semaine', (n) => `${Q(n)} semaines`] }, dure = (n, u) => (n === 1 ? DUREE[u][0] : DUREE[u][1](n));
const CHAQUE = { jour: 'chaque jour de Bourse', semaine: 'chaque semaine', mois: 'chaque mois', an: 'chaque année' }, PAR_AN = { jour: 252, semaine: 52, mois: 12, an: 1 };
const JEU = new Set(['btc', 'or', 'cac', 'aapl', 'eurusd']); // « Remonter le temps » : ses vrais prix partent de plus loin

/* Chaque calcul rend [pour qui débute, pour qui a les bases, pour qui trade déjà], puis ses liens. */
const DIRE = {
  remonter(c, { p }) {
    const r = 100 - p, g = p / r * 100; return [[
      `Il faut ${sg(g)}. 100 € qui perdent ${pc(p)} deviennent ${E(r)}. Pour revenir à 100 €, il faut gagner ${E(p)} avec ${E(r)}${Math.abs(g - 100) < .5 ? ' : il faut doubler' : ''}. Plus la perte est grande, plus le retour est long.`,
      `Il faut ${sg(g)}. Après ${pc(p)} de perte, 100 € deviennent ${E(r)}, et c’est cette somme plus petite qui doit tout regagner. À −10 %, ${sg(100 / 9)} suffisent ; à −50 %, il faut doubler.`,
      `${sg(g)} : 1 / (1 − ${nb(p / 100, 2)}) − 1.`], [lec(7)]];
  },
  serie(c, { n, p }) {
    const k = (1 - p / 100) ** n * 100, retour = (100 / k - 1) * 100; return [[
      `Il resterait ${pc(k)} de l’argent : 10 000 € deviennent ${E(k * 100)}. ${p <= 2 ? 'Une petite perte à chaque fois laisse le temps d’apprendre.' : 'Plus chaque perte est grosse, plus la chute va vite.'}`,
      `${n} pertes de suite à ${pc(p)}, chacune calculée sur ce qui reste : il reste ${pc(k)} du capital. Pour revenir, il faut ensuite ${sg(retour)}.`,
      `${pc(k)} du capital (${sg(k - 100)}). Pour revenir : ${sg(retour)}.`], [lec(19), lec(7)]];
  },
  esperance(c, { r, w }) {
    const p = w / 100, e = p * r - (1 - p), s = 100 / (1 + r), R = `${e < 0 ? '−' : '+'}${nb(Math.abs(e), 2)}`; return [[
      `En moyenne, vous ${Math.abs(e) < .005 ? 'ne gagnez ni ne perdez' : e > 0 ? 'gagnez' : 'perdez'}. Sur 100 essais où vous risquez 10 €, ${Q(w)} rapportent ${E(10 * r)} et ${Q(100 - w)} coûtent 10 € : au bout, ${signe(+(e * 1000).toFixed(0), 0)}. C’est avant les frais, et sur peu d’essais, la chance décide encore.`,
      `${Math.abs(e) < .005 ? 'Ni gain ni perte en moyenne' : `Espérance : ${R} fois votre risque par trade`}, avant les frais. Avec un ratio de ${Q(r)}, il faut au moins ${pc(s)} de trades gagnants pour ne pas perdre ; vous en comptez ${pc(w)}.`,
      `${Math.abs(e) < .005 ? '0' : R} R par trade, avant frais. Seuil : ${pc(s)} de gagnants.`], [lec(26), lec(7)]];
  },
  mini(c, { r }) {
    const s = 100 / (1 + r), n = r + 1, un = Number.isInteger(n) && n <= 12 ? `, soit un essai sur ${n === 2 ? 'deux' : n}` : ''; return [[
      `Au moins ${pc(s)} de réussite${un}. ${r > 1 ? `Un essai gagnant rapporte ${Q(r)} fois ce que coûte un perdant : il en rembourse ${Q(r)}.` : r === 1 ? 'Un gagnant rembourse tout juste un perdant.' : 'Un gagnant rapporte moins que ce que coûte un perdant : il en faut donc davantage.'} Avec les frais, il en faut un peu plus.`,
      `${pc(s)} de trades gagnants au moins, avant les frais : 1 / (1 + ${Q(r)}). En dessous, on perd en moyenne, même avec quelques beaux gains.`,
      `${pc(s)}, avant frais : 1 / (1 + ${Q(r)}).`], [lec(7), lec(26)]];
  },
  ratioMini(c, { w }) {
    const r = (100 - w) / w; return [[
      `Avec ${Q(w)} essais gagnants sur 100, chaque gain doit rapporter au moins ${R2(r)} fois ce que coûte une perte. Avec les frais, un peu plus.`,
      `Un ratio de ${R2(r)} au moins, avant les frais : avec ${pc(w)} de trades gagnants, chaque gain doit valoir ${R2(r)} fois une perte.`, `${R2(r)} au moins, avant frais.`], [lec(7)]];
  },
  vise(c, { s, o, r }) {
    const m = pc(100 / (1 + r)); return [[
      `Vous visez ${R2(r)} fois ce que vous risquez. Il faut alors réussir au moins ${m} de ces essais pour ne pas perdre, avant les frais.`,
      `Un ratio de ${R2(r)} : ${pc(o)} visés pour ${pc(s)} risqués. Il faut au moins ${m} de trades gagnants pour ne pas perdre, avant les frais.`, `Ratio ${R2(r)}. Seuil : ${m} de gagnants, avant frais.`], [lec(7)]];
  },
  taille(c, { part, budget, d: loin, a: dite, stop, entree, eur, pips, sans, r }) {
    const a = pips ? dite || actif('eurusd') : dite, T = total(c), B = budget ?? T * part / 100, d = pips ? pips * (a.prix > 20 ? .01 : .0001) / a.prix * 100 : loin, de = part ? `, soit ${pc(part)} de votre compte` : '', max = a ? maximum(c, a) : c.especes, P = (v) => (a ? prixDe(a, v) : eur ? euros(v) : Q(v));
    // un prix d'entrée dit passe avant celui du moment ; un lot, c'est 100 000 de la première monnaie
    const un = (v) => {
      if (pips) { const t = TAUX[symboleDe(a.id).slice(0, 3)], l = t && v * t / 1e5; return !l ? '' : l < .01 ? ', soit moins de 0,01 lot' : `, soit ${nb(l, 2)} lot${l >= 2 ? 's' : ''}`; }
      if (!a) return entree && eur ? `, soit ${Q(v / entree)} titre${v / entree >= 2 ? 's' : ''} à ${P(entree)}` : ''; const px = enEuros(a) * (entree ? entree / a.prix : 1), u = unites(a, v / px); return u ? `, soit environ ${Q(v / px)} ${u}${entree ? ` à ${P(entree)}` : ''}` : '';
    };
    if (sans) { const ex = `« risque ${part ? pc(part) : E(B)}, entrée ${Q(sans > 20 ? Math.round(sans / .95) : sans / .95)}, stop ${Q(sans)} »`; return [[
      `Il me manque votre prix d’achat. Dites-moi par exemple ${ex} : je vous donne la somme à placer.`, `Il me manque le prix d’entrée. Par exemple : ${ex}. La taille, c’est le risque divisé par la distance entre les deux.`,
      `Il manque le prix d’entrée. Exemple : ${ex}.`], [lec(19)]]; }
    if (!d) { const l = [5, 10].map((x) => B / x * 100); return [[
      `Cela dépend de votre stop. S’il est 5 % sous le prix d’achat : ${E(l[0])} à placer${un(l[0])}. S’il est 10 % plus bas : ${E(l[1])}${un(l[1])}. Dans les deux cas, vous perdez ${E(B)}${de} s’il est touché.`,
      `Cela dépend du stop : ${E(B)} de risque${de}, divisés par sa distance. À 5 % : ${E(l[0])}${un(l[0])}. À 10 % : ${E(l[1])}${un(l[1])}.`,
      `Stop à 2 % : ${E(B / .02)}. À 5 % : ${E(l[0])}${un(l[0])}. À 10 % : ${E(l[1])}${un(l[1])}.`], [lec(19)]]; }
    const v = B / d * 100, trop = v > max + .5 ? ` C’est plus que ce que vous avez : sans levier, au plus ${E(max)}, et ${E(max * d / 100)} de risque.` : '', la = pips ? '' : stop ? ` (${P(stop)})` : '', ou = pips ? `${Q(pips)} pip${pips >= 2 ? 's' : ''} plus loin (${pc(d)})` : `${pc(d)} plus loin${la}`, titres = !a && entree && !eur ? ` Soit ${Q(v / entree)} titre${v / entree >= 2 ? 's' : ''} à ${P(entree)}, si ces prix sont en euros.` : '';
    const but = !r ? ['', '', ''] : trop ? Array(3).fill(` Ratio : ${R2(r)}.`) : [` Si votre objectif est touché, vous gagnez ${E(B * r)}, avant les frais : ${R2(r)} fois ce que vous risquez.`, ` Objectif touché : +${E(B * r)} avant les frais, un ratio de ${R2(r)}.`, ` Ratio ${R2(r)} : +${E(B * r)} à l’objectif.`]; return [[
      `Environ ${E(v)}${un(v)}. Si le prix va jusqu’à votre stop, ${ou}, vous perdez ${E(B)}${de}.${but[0] || ' Le calcul : la perte que vous acceptez, divisée par la distance du stop.'}${titres}${trop}`,
      `${E(v)} à placer${un(v)} : ${E(B)} de risque${de}, divisés par un stop à ${pips ? `${Q(pips)} pip${pips >= 2 ? 's' : ''} (${pc(d)})` : `${pc(d)}${la}`}.${but[1]}${titres}${trop}`, `${E(v)}${un(v)} : ${E(B)} / ${pc(d)}.${but[2]}${titres}${trop}`], [lec(19)]];
  },
  versements(c, { mise, ans }) {
    const v = mise * 12 * ans; return [[
      `Vous aurez versé ${E(v)}. Ce que cela vaudra dépend des marchés, et personne ne le sait d’avance. « Le temps long » vous montre ce que cela aurait donné ${c.vrai ? 'sur de vrais prix passés' : 'sur des prix passés'}.`,
      `${E(v)} versés en ${dure(ans, 'an')}. Le résultat dépend des marchés : « Le temps long » rejoue le même versement ${c.vrai ? 'sur de vrais prix passés' : 'sur des prix passés'}, bonnes et mauvaises années comprises.`, `${E(v)} versés. Le reste se rejoue dans « Le temps long ».`], [['Ouvrir « Le temps long »', '#/temps']]];
  },
  rythme(c, { p, u, n, v, fois, mise }) {
    const m = (1 + p / 100) ** fois, an = ((1 + p / 100) ** PAR_AN[u] - 1) * 100, fou = an > 30, ce = m >= 3 ? `l’argent serait multiplié par ${m > 1e6 ? 'plus d’un million' : nb(m, m >= 100 ? 0 : 1)}` : `cela ferait ${sg((m - 1) * 100)}`, avec = mise ? ` : ${E(mise)} deviendraient ${m > 1e6 ? 'une somme absurde' : E(mise * m)}` : '';
    const dit = `${pc(p)} ${CHAQUE[u]}, pendant ${dure(n, v)}, sans jamais perdre : ${ce}${avec}.`, garde = fou ? 'Personne ne tient ce rythme. Quand on vous le promet, c’est le signe d’une arnaque.' : 'Dans la vraie vie, certaines années perdent : rien ne garantit ce rythme.'; return [[`${dit} ${garde}`, `${dit} ${garde}`, `${m >= 3 ? `× ${m > 1e6 ? 'plus d’un million' : nb(m, m >= 100 ? 0 : 1)}` : sg((m - 1) * 100)}${mise && m <= 1e6 ? `, soit ${E(mise * m)}` : ''}, sans une seule perte.${fou ? ' Personne ne le tient.' : ''}`], fou ? [lec(27)] : [['Ouvrir « Le temps long »', '#/temps']]];
  },
  doubler(c, { p, u }) {
    const n = Math.log(2) / Math.log(1 + p / 100), an = ((1 + p / 100) ** PAR_AN[u] - 1) * 100, N = Math.ceil(n), dit = u === 'jour' ? `${N} jours de Bourse` : dure(N, u); return [[`Environ ${dit}, à condition de ne jamais perdre en route. ${an > 30 ? 'Personne ne tient ce rythme : si on vous le promet, méfiez-vous.' : 'Aucun placement en Bourse ne le garantit.'}`, `Environ ${dit}, sans une seule perte en route. ${an > 30 ? 'Personne ne tient ce rythme : si on vous le promet, méfiez-vous.' : 'Aucun placement en Bourse ne le garantit.'}`, `Environ ${dit}, sans une seule perte.`], an > 30 ? [lec(27)] : []];
  },
  // « +3 % en un mois, c'est bien ? » : ce que ferait ce rythme sur un an, et ce qu'a fait un indice sur la même durée
  juger(c, { p, u }) {
    const an = ((1 + p / 100) ** PAR_AN[u] - 1) * 100, nom = { jour: 'un jour', semaine: 'une semaine', mois: 'un mois', an: 'un an' }[u], S = suite('cac', 'j'), i = u === 'jour' ? S.n - 2 : rang(S, depart({ n: 1, u }, S.t[S.n - 1])), k = i >= 0 ? ((actif('cac').prix ?? S.c[S.n - 1]) / S.c[i] - 1) * 100 : null, face = k === null ? '' : `À côté, le CAC 40 a fait ${sg(k)} en ${nom}.`;
    if (p < 0) { const t = [`Une perte de ${pc(p)} en ${nom}, cela arrive à tout le monde.`, face, 'Le plus utile : regardez si chaque perte est restée proche de ce que vous aviez prévu.'].filter(Boolean).join(' '); return [[t, t, `${sg(p)} en ${nom}. ${face}`], [lec(7)]]; }
    if (u === 'an') { const t = `${face ? `Comparez-le à un marché entier. ${face}` : 'Comparez-le à un marché entier sur la même année.'} Une bonne année ne dit pas que la suivante le sera.`; return [[t, t, face || t], [lec(26)]]; }
    const t = `C’est bien, et cela ne dit presque rien encore : sur ${nom}, la chance compte beaucoup. Tenu toute une année, ce rythme ferait ${sg(an)}${an > 30 ? ' : presque personne n’y arrive' : ''}. ${face}`.trim(); return [[t, t, `Tenu un an : ${sg(an)}${an > 30 ? ', presque personne n’y arrive' : ''}. ${face}`.trim()], [lec(26)]];
  },
  passe(c, { a, mise, dite, t }) {
    const S = suite(a.id, 'j'), der = S.t[S.n - 1], but = depart(t, der), p = a.prix ?? S.c[S.n - 1], vieux = S.t[0] > but + 10 * JOUR, i = vieux ? 0 : rang(S, but) + ((t.an || t.debut) && S.t[Math.max(0, rang(S, but))] < but ? 1 : 0); if (!(i >= 0) || i >= S.n - 1) return [Array(3).fill(`Ce jour-là, je n’ai pas de prix ${chez(a)}. Essayez une date passée.`), [voir(a)]]; const x = p / S.c[i], v = (x - 1) * 100;
    const debut = vieux ? `Je ne connais ses prix que depuis ${moisDit(S.t[0])}. ` : '', le = vieux ? 'placés à ce moment-là' : `placés le ${dateDite(S.t[i])}`, tait = `hors frais${/action|fonds|indice/.test(a.classe) ? ', dividendes' : ''}${etranger(a) ? ' et change' : ''}`.replace('frais, dividendes et', 'frais, dividendes et').replace(/^hors frais, dividendes$/, 'hors frais et dividendes');
    const loin = vieux && JEU.has(a.id) && t.an ? [['Remonter le temps', '#/jouer']] : [], somme = dite ? E(mise) : `${E(mise)}, par exemple,`; return [[
      `${debut}${somme} ${le} sur ${bas(a)} vaudraient environ ${E(mise * x)} aujourd’hui. Son prix est passé de ${prixDe(a, S.c[i])} à ${prixDe(a, p)} : ${sg(v)}. C’est le passé : il ne dit rien de la suite.`,
      `${debut}${somme} ${le} sur ${bas(a)} vaudraient environ ${E(mise * x)}, ${tait}. Son prix est passé de ${prixDe(a, S.c[i])} à ${prixDe(a, p)} : ${sg(v)}. Cela ne dit rien de la suite.`,
      `${debut}${E(mise)} donnent ${E(mise * x)} (${sg(v)}) depuis le ${dateDite(S.t[i])}, ${tait}.`], [voir(a), ...loin]];
  },
  depuis(c, { a, px, dit, mise, titres, short }) {
    const v = (a.prix / px - 1) * 100 * (short ? -1 : 1), M = mise || (titres ? titres * px * enEuros(a) / a.prix : null), g = M ? M * v / 100 : null, tait = `hors frais${etranger(a) ? ' et change' : ''}`, plat = Math.abs(v) < .05, de = `de ${dit ? euros(dit) : prixDe(a, px)} à ${dit ? euros(enEuros(a)) : prixDe(a)}`;
    const somme = plat ? '' : M ? ` Avec ${E(M)}, cela fait ${E(Math.abs(g))} de ${v > 0 ? 'gagnés' : 'perdus'}.` : ` Pour 1 000 € placés, cela fait ${E(Math.abs(v) * 10)} de ${v > 0 ? 'gagnés' : 'perdus'}.`; return [[
      `${plat ? 'Vous êtes au même point' : `Vous ${v > 0 ? 'gagnez' : 'perdez'} ${pc(v)}`}, ${tait} : ${short ? 'le prix est passé' : 'son prix est passé'} ${de}.${somme}${v < 0 ? ' Tant que rien n’est vendu, ce chiffre peut encore changer, dans les deux sens.' : ''}`,
      `${plat ? 'Au même point' : sg(v)}, ${tait} : ${short ? 'vendu à découvert, ' : ''}le prix ${chez(a)} est passé ${de}.${somme}`, `${sg(v)}, ${tait} : ${de}.${M ? ` Soit ${signe(g)}.` : ''}`], [voir(a)]];
  },
  mouvement(c, { a, mise, titres, p, but, court }) {
    const M = mise || (titres && a ? titres * enEuros(a) : 1000), v = court ? -p : p, g = M * v / 100, f = couts(c, M, a, court ? 'SHORT' : 'LONG'), F = f.achat + f.vente + f.taxe, sens = `${bas(a || actif('aapl'))}`, si = but ? `De ${prixDe(a)} à ${prixDe(a, but)}, il y a ${sg(p)}. ` : '', ex = !mise && !titres ? 'Pour 1 000 € placés, vous' : 'Vous', net = F >= .01 ? ` Retirez environ ${E(F)} de frais.` : '';
    const dit = `${si}${ex} ${v >= 0 ? 'gagneriez' : 'perdriez'} ${E(Math.abs(g))} : ${E(M)} deviendraient ${E(M + g)}.${net}`; return [[`${dit} C’est un calcul, pas une prévision.`, `${dit} C’est un calcul, pas une prévision.`, `${si ? `${sg(p)} : ` : ''}${signe(g)}, avant ${F >= .01 ? `${E(F)} de frais` : 'frais'}.`], a && sens ? [voir(a)] : []];
  },
  // un mouvement : combien de fois ce prix en a fait autant, dans un sens ou dans l'autre. La moitié des jours reste sous la médiane
  ampleur(c, { a, p, u }) {
    const compter = (x) => { const K = x.classe === 'crypto', S = suite(x.id, 'j'), pas = { jour: 1, semaine: K ? 7 : 5, mois: K ? 30 : 21 }[u], max = { jour: K ? 365 : 252, semaine: 104, mois: 120 }[u], V = []; for (let i = S.n - 1; i >= pas && V.length < max; i -= pas) V.push(Math.abs(S.c[i] / S.c[i - pas] - 1) * 100); V.sort((y, z) => y - z); return { n: V.length, k: V.filter((v) => v >= p - 1e-9).length, m: V[V.length >> 1] }; };
    const en = u === 'mois' ? 'en un mois' : u === 'semaine' ? 'en une semaine' : 'en une journée', fois = (k) => (k > 1 ? `${nb(k, 0)} fois` : k ? 'une fois' : 'jamais'), sur = (n) => (u === 'jour' ? 'En un an' : u === 'semaine' ? 'En deux ans' : `En ${['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'][Math.min(8, Math.max(0, Math.round(n / 12) - 2))]} ans`), unite = { jour: 'jours', semaine: 'semaines', mois: 'mois' }[u];
    if (!a) {
      const R = ['cac', 'aapl', 'btc'].map((id) => [actif(id), compter(actif(id))]), l = R.map(([x, r]) => `${fois(r.k)} pour ${bas(x)}`), dit = `${sur(R[0][1].n)}, un prix a bougé de ${pc(p)} ou plus ${en} : ${l.join(', ')}.`; if (R.some(([, r]) => r.n < 20)) return null;
      return [[`Cela dépend de ce que vous regardez. ${dit}`, `Cela dépend du marché. ${dit}`, `${unite[0].toUpperCase() + unite.slice(1)} à ${pc(p)} ou plus, ${sur(R[0][1].n).toLowerCase()} : ${R.map(([x, r]) => `${x.court || x.n}, ${r.k}`).join(' ; ')}.`], [lec(19), voir(R[1][0])]];
    }
    const { n, k, m } = compter(a), f = k / n; if (n < 20) return [Array(3).fill(`Je n’ai pas assez de prix passés ${chez(a)} pour le dire.`), [voir(a)]];
    const juge = f >= .5 ? { jour: 'C’est un jour ordinaire.', semaine: 'C’est une semaine ordinaire.', mois: 'C’est un mois ordinaire.' }[u] : f >= .2 ? 'Cela arrive souvent.' : f >= .05 ? 'C’est plus que d’habitude.' : k ? 'C’est beaucoup.' : 'C’est très rare.', ailleurs = u === 'jour' && a.v !== null && a.v !== undefined && Math.abs(Math.abs(a.v) - p) > Math.max(.5, p * .3);
    return [[
      `${juge} ${sur(n)}, le prix ${chez(a)} ${k ? `a bougé de ${pc(p)} ou plus ${en} ${fois(k)}, sur ${n} ${unite}` : `n’a jamais bougé de ${pc(p)} ${en}`}. D’ordinaire, c’est plutôt ${pc(m)}.${ailleurs ? ` Son prix ${mouvement(a)}.` : ''}`,
      `${juge} ${sur(n)}, le prix ${chez(a)} ${k ? `a bougé de ${pc(p)} ou plus ${en} ${fois(k)}, sur ${n} ${unite}` : `n’a jamais bougé de ${pc(p)} ${en}`}, dans un sens ou dans l’autre. La moitié des ${unite} restent sous ${pc(m)}.${ailleurs ? ` Son prix ${mouvement(a)}.` : ''}`,
      `${pc(p)} ou plus ${en}, ${sur(n).toLowerCase()} : ${k} ${unite} sur ${n}. Médiane : ${pc(m)}.${ailleurs ? ` ${sg(a.v)} ${quandDit(a)}.` : ''}`], [voir(a), lec(19)]];
  },
  // une perte acceptée, si elle revenait dix fois de suite
  essai(c, { part, budget, si }) {
    const T = total(c), p = part ?? budget / T * 100, dix = (x) => (1 - (1 - x / 100) ** 10) * 100, d = dix(p), dit = part ? '' : `${E(budget)}, c’est ${pc(p)} de votre compte. `, net = part ? '' : `${E(budget)} = ${pc(p)} du compte. `; if (p >= 100) return [[`${dit}Une seule perte, et il ne reste rien.`, `${dit}Une seule perte, et il ne reste rien.`, `${net}Une seule perte : zéro.`], [lec(7), lec(19)]];
    const debut = si ? `Si c’est la part du compte que vous risquez, ${p > 2 ? 'c’est beaucoup pour un seul essai' : 'cela reste mesuré'}.` : p > 2 ? 'C’est beaucoup pour un seul essai.' : 'Cela reste mesuré.', un = p > 1 ? pc(dix(1)) : '', perdu = E(T * d / 100), retour = d < 95 ? pc((100 / (100 - d) - 1) * 100) : '';
    return [[
      `${dit}${debut} À ${pc(p)} par essai, dix pertes de suite vous coûteraient ${pc(d)} du compte, soit ${perdu} sur vos ${E(T)} fictifs.${un ? ` À 1 %, ce serait ${un}.` : ''}`,
      `${dit}${debut} Dix pertes de suite à ${pc(p)} : −${pc(d)} sur le compte, soit −${perdu}${retour ? `, et il faudrait ensuite +${retour} pour revenir` : ''}.${un ? ` À 1 %, ce serait −${un}.` : ''}`,
      `${net}Dix pertes de suite à ${pc(p)} : −${pc(d)} (−${perdu})${retour ? `, puis +${retour} pour revenir` : ''}.${un ? ` À 1 % : −${un}.` : ''}`], [lec(19), lec(7)]];
  },
  // un seul nom dans le compte : ce qu'il ferait au tout s'il perdait 20 %. Ce que l'on en a déjà compte aussi
  poids(c, { part, mise, a }) {
    const T = total(c), v = mise ?? T * part / 100; if (mise > c.especes + .005) { const dit = `${E(mise)}, c’est plus que ce que vous avez à placer : ${E(c.especes)}.`; return [[dit, dit, `À placer : ${E(c.especes)}.`], [lec(19), ...(a ? [voir(a)] : [])]]; }
    const ligne = mise && a ? position(c, a.id) : null, P = part ?? (v + (ligne ? valeur(ligne) : 0)) / T * 100, plusieurs = a?.classe === 'fonds' ? 'Un fonds réunit souvent beaucoup d’entreprises : c’est moins concentré qu’une seule action.' : a?.classe === 'indice' ? 'Un indice réunit beaucoup d’entreprises : c’est moins concentré qu’une seule action.' : '', J = (nom) => plusieurs || (P >= 20 ? `C’est beaucoup sur un seul ${nom}.` : P > 10 ? 'C’est déjà une grosse part.' : 'Cela reste mesuré.');
    const debut = mise ? `${E(mise)}, c’est ${pc(mise / T * 100)} de votre compte${ligne ? `, et ${pc(P)} avec ce que vous avez déjà` : ''}. ` : '', nom = a ? bas(a) : 'cet actif', tout = pc(P * .2), soit = E(T * P / 500); return [[
      `${debut}${J('actif')} Si ${nom} perdait 20 %, votre compte entier perdrait ${tout}, soit ${soit}. On fait souvent l’inverse : on choisit d’abord la perte que l’on accepte, puis la somme.`,
      `${debut}${J('nom')} Si ${nom} perdait 20 %, le compte perdrait ${tout}, soit ${soit}. Le calcul se fait plutôt à l’envers : la perte acceptée d’abord, 1 % du compte par exemple, puis la distance du stop, et la somme en découle.`,
      `${mise ? `${pc(P)} du compte${ligne ? ' avec la position ouverte' : ''}. ` : ''}−20 % sur ${nom} : −${tout} sur le compte, soit −${soit}. La taille se déduit du risque et du stop, pas l’inverse.`], [lec(19), ...(a ? [voir(a)] : [])]];
  },
  coutStop(c, { mise, d, stop, a }) {
    const v = mise * d / 100, la = stop ? ` (${a ? prixDe(a, stop) : Q(stop)})` : ''; return [[
      `Environ ${E(v)}, avant les frais. Vous placez ${E(mise)}, et votre stop est ${pc(d)} plus loin${la}. Si le prix ouvre d’un coup plus bas, la perte peut être plus grande.`,
      `${E(v)} avant les frais : ${E(mise)} × ${pc(d)}${la}, soit ${pc(v / total(c) * 100)} de votre compte. En vrai, par-dessus un trou, un stop part au premier prix : la perte peut être plus grande.`,
      `${E(v)} hors frais : ${E(mise)} × ${pc(d)}, ${pc(v / total(c) * 100)} du compte.`], [lec(7), lec(22)]];
  },
  // hors des monnaies, un pip n'a pas de taille fixe : on demande une distance en prix ou en %
  pipAilleurs(c, { a }) {
    const or = a.id === 'or' || a.id === 'argent', M = { EUR: 'en euros', USD: 'en dollars' }[monnaie(a)] || 'en prix'; return [[
      or ? `Sur ${bas(a)}, un pip n’a pas la même taille chez tous les courtiers. Donnez-moi plutôt la distance ${M}, ou en %.` : `Le pip se compte sur les monnaies. Pour ${bas(a)}, donnez-moi la distance ${M}, ou en %.`,
      or ? `Sur ${bas(a)}, la taille d’un pip change d’un courtier à l’autre. Donnez-moi la distance ${M}, ou en %.` : `Le pip se compte sur les monnaies. Pour ${bas(a)}, donnez-moi la distance ${M}, ou en %.`,
      `Pas de pip commun sur ${bas(a)} : distance ${M}, ou en %.`], [lec(17), voir(a)]];
  },
  pip(c, { a, mise, n = 1 }) {
    if (n !== 1) {
      const z = a?.prix ? a : actif('eurusd'), u = z.prix > 20 ? .01 : .0001, M = mise || 1000, k = n * u / z.prix, nom = z.court || z.n, ici = `Avec ${E(M)} placés ici : ${euros(+(M * k).toFixed(2))} gagnés ou perdus.`; return [[
        `${Q(n)} pips sur ${bas(z)}, c’est ${nb(n * u, u < .01 ? 4 : 2)}, soit ${pc(k * 100)}. ${ici} Un pip, c’est le plus petit mouvement que l’on compte sur une monnaie.`,
        `${Q(n)} pips sur ${bas(z)} : ${nb(n * u, u < .01 ? 4 : 2)}, soit ${pc(k * 100)}. ${ici}`, `${nom}, ${Q(n)} pips : ${nb(n * u, u < .01 ? 4 : 2)}, ${pc(k * 100)}. ${euros(+(M * k).toFixed(2))} pour ${E(M)}.`], [lec(17)]];
    }
    const z = a?.prix ? a : actif('eurusd'), yen = z.prix > 20, u = yen ? .01 : .0001, M = mise || 1000, v = M * u / z.prix, nom = (z.court || z.n), lot = z.id === 'eurusd' || z.id === 'gbpusd' ? ' Chez un courtier, sur un lot de 100 000, il vaut 10 $.' : z.id === 'usdjpy' ? ' Chez un courtier, sur un lot de 100 000 $, il vaut 1 000 yens.' : ''; return [[
      `Un pip, c’est le plus petit mouvement que l’on compte sur une monnaie : ${yen ? '0,01' : '0,0001'} sur ${bas(z)}. Avec ${E(M)} placés ici, il fait gagner ou perdre ${v < .01 ? 'moins d’un centime' : `environ ${nb(v, 2)} €`}.`,
      `Sur ${bas(z)}, un pip vaut ${yen ? '0,01' : '0,0001'}. Avec ${E(M)} placés ici, il fait gagner ou perdre environ ${nb(v, 2)} €.${lot}`, `${nom} : 1 pip = ${yen ? '0,01' : '0,0001'}, soit ${nb(v, 2)} € pour ${E(M)}.${lot}`], [lec(17)]];
  },
  seuil(c) {
    const f = couts(c, 1000), t = (f.achat + f.vente) / 10; if (sansFrais(c)) return [Array(3).fill('Ici, un ordre ne vous coûte rien : c’est le tarif choisi dans vos réglages. Reste la taxe de 0,4 % à l’achat d’une grande action française.'), [lec(21)]]; const fixe = c.vrai && Math.abs(couts(c, 2000).achat - f.achat) < .001; return [[
      `Pour 1 000 € placés, il faut que le prix monte de ${pc(t)} : c’est ce que coûtent l’achat et la vente. Sur une grande action française, ${pc(t + .4)}, à cause de la taxe à l’achat.`,
      `À ${pc(t)} de hausse${fixe ? ' pour 1 000 € placés' : ''} : les frais de l’achat et de la vente sont couverts. Sur une grande action française, il faut ${pc(t + .4)}, avec la taxe de 0,4 %.`, `${pc(t)} aller-retour${fixe ? ' sur 1 000 €' : ''}, ${pc(t + .4)} sur une grande action française.`], [lec(21)]];
  },
  frais(c, { mise, a }) {
    const f = couts(c, mise, a), rien = f.achat < .005, T = a ? f.taxe : mise * .004, tout = f.achat + f.vente + (a ? f.taxe : 0), z = a ? `${E(mise)} ${chez(a)}` : E(mise);
    if (rien) { const t = `Ici, un ordre ne vous coûte rien : c’est le tarif choisi dans vos réglages.${a ? T >= .005 ? ` Il reste la taxe à l’achat : ${E(T)}.` : '' : ` Une grande action française garde sa taxe de 0,4 % à l’achat : ${E(T)}.`}`; return [[t, t, `Aucuns frais, au tarif choisi.${a ? T >= .005 ? ` Taxe à l’achat : ${E(T)}.` : ' Pas de taxe.' : ` Taxe sur une grande action française : ${E(T)}.`}`], [lec(21), ...reglages(c)]]; }
    return [[
      `Pour ${z}, comptez ${E(f.achat)} de frais à l’achat, puis ${E(f.vente)} à la vente. ${a ? (T >= .005 ? `L’achat paie aussi ${E(T)} de taxe : en tout, ${E(tout)}.` : '') : `Une grande action française paie aussi ${E(T)} de taxe à l’achat.`}`.trim(),
      `${z} : ${E(f.achat)} de frais à l’achat, ${E(f.vente)} à la vente. ${a ? (T >= .005 ? `Et ${E(T)} de taxe à l’achat : en tout, ${pc(tout / mise * 100)} de la somme.` : `En tout, ${pc(tout / mise * 100)} de la somme.`) : `Une grande action française ajoute 0,4 % de taxe à l’achat, soit ${E(T)} ; l’or, les indices et les devises coûtent moins.`}`,
      `${z} : ${E(f.achat)} + ${E(f.vente)}${a ? (T >= .005 ? ` + ${E(T)} de taxe` : '') : `, plus ${E(T)} de taxe sur une grande action française`}.${a ? ` Total ${E(tout)}, ${pc(tout / mise * 100)}.` : ''}`], [lec(21), ...reglages(c)]];
  },
  nombre(c, { a, mise, devise }) {
    const px = enEuros(a), M = devise === '$' ? mise / TAUX.USD : mise; if (!px) return null; if (!unites(a, 1)) return [Array(3).fill(PAS_A_L_UNITE(a)), [voir(a)]]; const n = M / px, dit = `${UNE(a)} vaut ${prixDe(a)}${etranger(a) ? `, soit ${EU(px)}` : ''}.`; return [[
      `Environ ${Q(n)} ${unites(a, n)}. ${dit} Ici, vous tapez une somme, et le nombre se calcule tout seul.`, `Environ ${Q(n)} ${unites(a, n)}. ${dit} Ici, vous tapez une somme, et le nombre se calcule tout seul.`, `${Q(n)} ${unites(a, n)}, à ${EU(px)} l’unité.`], [voir(a), ['Acheter, en fictif', `#/actif/${a.id}/ordre`]]];
  },
  prixDe(c, { a, n }) {
    const px = enEuros(a); if (!px) return null; if (!unites(a, 1)) return [Array(3).fill(PAS_A_L_UNITE(a)), [voir(a)]]; const v = n * px, f = couts(c, v, a), F = f.achat + f.taxe, frais = F >= .01 ? ` Avec ${E(F)} de frais${f.taxe >= .005 ? ' et de taxe' : ''} à l’achat, comptez ${E(v + F)}.` : ''; return [[
      `${Q(n)} ${unites(a, n)}, cela fait environ ${E(v)}${etranger(a) ? `, soit ${GROS(a, n * a.prix)}` : ''}.${frais}`, `${Q(n)} ${unites(a, n)} : environ ${E(v)}${etranger(a) ? `, soit ${GROS(a, n * a.prix)}` : ''}.${frais}`, `${E(v)}${etranger(a) ? ` (${GROS(a, n * a.prix)})` : ''}${F >= .01 ? `, ${E(v + F)} frais compris` : ''}.`], [voir(a), ['Acheter, en fictif', `#/actif/${a.id}/ordre`]]];
  },
  fraction: (c, { non }) => [[
    `${non ? 'Non' : 'Oui'}. Ici, vous choisissez une somme, pas un nombre d’actions : avec 50 €, vous avez un sixième d’une action qui en vaut 300. En vrai, cela dépend du courtier.`, `${non ? 'Non' : 'Oui'} : vous choisissez une somme, et la quantité se calcule, même si cela fait une fraction d’action. En vrai, cela dépend du courtier.`, `${non ? 'Non' : 'Oui'} : l’ordre se passe en euros, la quantité se calcule. En réel, selon le courtier.`], [['Choisir quoi acheter', '#/accueil/acheter']]],
  change(c, { v, de, vers }) {
    if (!taux(de) || !taux(vers)) return { manque: true }; const SG = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', CHF: 'francs suisses' }, x = v / taux(de) * taux(vers), ecrire = (y, k) => `${nb(y, k === 'JPY' || Number.isInteger(+y.toFixed(2)) ? 0 : 2)} ${SG[k]}`, base = de === 'EUR' ? [de, vers] : [vers, de], cours = taux(base[1]) / taux(base[0]), dit = `${ecrire(v, de)} font environ ${ecrire(x, vers)}, ${c.vrai ? 'au cours du moment' : 'avec un cours d’exemple'} : ${base[0] === 'EUR' ? 'un euro' : `1 ${SG[base[0]]}`} pour ${nb(cours, cours > 20 ? 1 : 4)} ${SG[base[1]]}. Une banque ou un bureau de change prend sa marge en plus.`; return [[dit, dit, `${ecrire(x, vers)}.`], de === 'JPY' || vers === 'JPY' || de === 'CHF' || vers === 'CHF' ? [] : [[de === 'GBP' || vers === 'GBP' ? 'Voir la livre' : 'Voir l’euro', `#/actif/${de === 'GBP' || vers === 'GBP' ? 'gbpusd' : 'eurusd'}`]]];
  },
  niveau(c, { a, p }) { const v = a.prix * (1 + p / 100), dit = `${pc(p)} ${p < 0 ? 'sous' : 'au-dessus de'} ${prixDe(a)}, cela fait ${prixDe(a, v)}.`; return [[dit, dit, `${prixDe(a, v)}.`], [voir(a), ['Me prévenir à un prix', `#/accueil/alerte/${a.id}`]]]; },
  ecart(c, { de, a_: vers }) { const v = (vers / de - 1) * 100, dit = `De ${Q(de)} à ${Q(vers)}, cela fait ${sg(v)}.`, retour = (de / vers - 1) * 100; return [[`${dit} Le calcul : la différence, divisée par le prix de départ.`, `${dit} Dans l’autre sens, ce serait ${sg(retour)} : on divise toujours par le prix de départ.`, `${sg(v)}. Dans l’autre sens : ${sg(retour)}.`], []]; },
  part(c, { p, v, euros: e }) { const x = p * v / 100, d = (y) => (e ? E(y) : nb(y, Number.isInteger(+y.toFixed(2)) ? 0 : 2)), dit = `${pc(p)} de ${d(v)}, cela fait ${d(x)}.`; return [[dit, dit, `${d(x)}.`], []]; },
  levier(c, { l, mise }) { const dit = `Avec un levier de ${l}, ${E(mise)} pilotent ${E(mise * l)}. Une baisse de 1 % coûte ${E(mise * l / 100)}, soit ${pc(l)} de la mise. À ${pc(100 / l)} de baisse, tout est perdu.`; return [[dit, dit, `${E(mise * l)} engagés. 1 % de baisse : ${signe(-mise * l / 100)}. Mise perdue à ${sg(-100 / l)}.`], [lec(18), lec(36)]]; },
  // les limites d'Europe sont celles de la leçon 18
  levierMax: (c) => [[
    'Quand vous achetez ici, aucun : 100 € placés valent 100 €. En vrai, en Europe, la loi le limite pour un particulier : 30 au plus sur les grandes monnaies, 5 sur une action, 2 sur une crypto. Plus il est grand, plus on perd vite.',
    `Sur un achat simple, aucun : 100 € placés valent 100 €. ${c.vrai ? 'Les ordres avancés vont jusqu’à 100, et 50 pour un turbo, toujours en fictif. ' : ''}En vrai, en Europe, un particulier est limité à 30 sur les grandes devises, 5 sur une action, 2 sur une crypto.`,
    `Ordre simple : aucun.${c.vrai ? ' Ordres avancés : ×100, turbo ×50.' : ''} En réel, particulier en Europe : ×30 sur les grandes devises, ×5 sur une action, ×2 sur une crypto.`], [lec(18), ...(c.vrai && !epure(c) ? [['Ouvrir les ordres avancés', '/trading']] : [])]],
};
// le cours d'une monnaie, pour un euro : celui du compte, ou, à défaut, celui que donnent les paires de l'écran des devises
const taux = (k) => { const p = (id) => actif(id)?.prix || null, e = p('eurusd'); return TAUX[k] || (k === 'GBP' ? e / p('gbpusd') : k === 'JPY' ? e * p('usdjpy') : k === 'CHF' ? e * p('usdchf') : 0) || null; };
const PAIRES = { GBP: ['eurusd', 'gbpusd'], JPY: ['eurusd', 'usdjpy'], CHF: ['eurusd', 'usdchf'] };
const reglages = (c) => (c.vrai && !epure(c) ? [['Courtier et frais', '/settings?section=trading']] : []);
// la dernière bougie finie ce jour-là, ou avant
function rang(S, t) { let g = 0, h = S.n; while (g < h) { const m = (g + h) >> 1; if (S.t[m] <= t) g = m + 1; else h = m; } return g - 1; }
/** Les actifs dont ce calcul lit le prix, et ceux dont il lit l'histoire. */
export const aLire = (d) => [...new Set([d.a, d.cle === 'juger' && actif('cac'), ...(d.cle === 'ampleur' && !d.a ? ['cac', 'aapl', 'btc'].map(actif) : []), (d.cle === 'pip' || d.pips) && !d.a && actif('eurusd'), ...(d.cle === 'change' ? [d.de, d.vers].flatMap((k) => (TAUX[k] ? [] : (PAIRES[k] || []).map(actif))) : [])].filter(Boolean))], AVEC_HISTOIRE = new Set(['passe', 'juger', 'ampleur']), UN_AN = (d) => d.cle === 'ampleur' && d.u === 'jour';
/** { dit, liens } : la réponse à ce calcul, dans les mots de cette personne ; null s'il manque un prix. */
export function direCalcul(c, d) {
  if (d.a && d.a.prix === null && d.cle !== 'poids') return { dit: `Le prix ${chez(d.a)} n’arrive pas en ce moment : je ne peux pas faire ce calcul. Réessayez dans un instant.`, liens: [voir(d.a)] };
  const r = DIRE[d.cle]?.(c, d); if (!r) return null; if (r.manque) return { dit: 'Je n’ai pas le cours de cette monnaie en ce moment. Celui de l’euro et du dollar, oui.', liens: [['Voir l’euro', '#/actif/eurusd']] }; const [dits, liens] = r, exemple = !c.vrai && (d.a || d.pips || d.cle === 'ampleur') && !/^(?:poids|pipAilleurs)$/.test(d.cle) && !/exemple/.test(dits[0]) ? ' Ce sont des prix d’exemple.' : ''; return { dit: (dits[brut(c) ? 2 : epure(c) ? 0 : 1] + exemple).replace(/ {2,}/g, ' '), liens };
}
