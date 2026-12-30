// « Pourquoi le bitcoin monte ? » : ce qu'il a fait aujourd'hui, si c'est beaucoup, et ce que la presse en dit. Jamais une cause devinée.
// La mesure et les titres sont ceux de sa page (le dossier du serveur, surActif), et chaque phrase dit sa durée : « un jour calme » et « des semaines agitées » sont vrais en même temps.
import { citer } from './commun.js';
import { lire, enClair } from '../nord.js';
import { actif, nb, pct, euros, signe, valeur, gain } from './compte.js';
import { dossierDe, lireDossier } from '../donnees/analyse.js';
import { lirePresse } from '../donnees/presse.js';
import { quandDit } from './agir.js';
import { aLEnvers, direEnvers } from './ordres.js';
import { duJourMeme } from './heures.js';
import { surActif, penche } from './journal.js';
import { titreDe } from './lecture.js';
import { ordinaire } from './moteur.js';
import { bas, reperesDe, sujet } from './reperes.js';
import { brut, epure } from './simple.js';

/* ---------- la question ---------- */
const MONTE = /\b(monte|montent|remonte|grimpe|grimpent|augmente|s'envole|explose|flambe|decolle|bondit|gagne autant|en hausse|dans le vert|(est|tout|en) (tout )?vert|pump|pompe)\b/, BAISSE = /\b(baisse|baissent|rebaisse|chute|chutent|descend|descendent|recule|reculent|tombe|tombent|plonge|degringole|devisse|s'effondre|s'ecroule|crash|crashe|krach|perd|en baisse|dans le rouge|(est|tout|en) (tout )?rouge|a (perdu|chute|baisse|plonge|devisse)|se casse la (gueule|figure))\b/;
const CAUSE = /\bpourquoi\b|\bcomment (ca |cela )?se fait\b|\b(quelle est|c'est quoi) la (raison|cause)\b|\bpour quelle raison\b|\b(a cause|en raison) de quoi\b|\bqu'est-ce qui (le |la |les )?fait\b|\bd'ou (ca )?vient\b/, ARRIVE = /\b(il )?se passe(-t-il)? quoi\b|\bqu'est-ce qui? (il )?se passe\b|\bque se passe\b|\bqu'est-ce (qui|qu'il) (lui |leur )?(arrive|a|y a)\b|\bquoi de neuf (sur|avec|pour|du cote)\b|\bqu'est-ce qui (lui )?arrive\b/;
const VRAI = /\best-ce que\b|\b(monte|baisse) ou\b|\bc'est (normal|grave|beaucoup|enorme|inquietant)\b|\bnormal (que|si)\b/, BOUGE = /\bbouge(nt)? (aujourd|ce (matin|soir|mois)|cette semaine|en ce moment|la\b)|\bs'agite\b/;
// « pourquoi nvidia bouge autant ? » : sans dire dans quel sens. Un actif nommé, sinon c'est une question de cours ; comme « pourquoi le bitcoin bouge tout le temps », ou « plus que l'or »
const REMUE = /^(?!.*\b(tout le temps|sans (arret|cesse)|(plus|moins) (\w+ )?que)\b).*\bbouge(nt)?\b/;
// une question de cours, pas de ce qu'il se passe là : « pourquoi l'or monte quand le dollar baisse », « pourquoi le bitcoin a chuté en 2022 »
const COURS = /\bs'(il|elle)s?\b|\b(quand|lorsque|si|toujours|souvent|en general|d'habitude|historiquement|pendant (la|les|une))\b|\b(19|20)\d\d\b|\bdepuis (des|plusieurs|quelques|(les )?(deux|trois|quatre|cinq|dix|vingt|[2-9]|\d\d)( dernieres?)?) (ans|annees)\b|\bapres (le|un) halving\b|\b(alors qu\w*|malgre|pourtant|apres)\b.{0,40}\b(bon(ne)?s?|meilleure?s?|excellente?s?|records?)\b/;
// sans nom d'actif : « pourquoi ça baisse », « pourquoi mes actions chutent » ; ou tout un marché : « pourquoi la crypto baisse »
const FLOU = /\b(ca|ils?|elles?|tout|(le|les|mes) prix|m(on|es) (achats?|actions?|cryptos?|positions?|lignes?|actifs?|portefeuille))\b/, MARCHES = [[/\b(la|les|des) cryptos?\b/, () => ['btc', 'la plus grosse']], [/\b(la bourse|les bourses|les marches|les actions|les indices)\b/, (c) => (c.ici === 'usa' ? ['spx', 'qui résume la Bourse américaine'] : ['cac', 'qui résume la Bourse de Paris'])]];
// « qu'est-ce qui fait bouger l'or ? » : pas ce qu'il se passe là, ce qui compte d'habitude
const MOTEURS = /\b(fait|font|faire) (bouger|monter|baisser|chuter|varier|changer|grimper|descendre)\b|\bde quoi depend\b|\bqu'est-ce qui (influence|dirige|pousse)\b/;
/** Ce que la question demande d'un prix : { sens (1, -1 ou 0 : ce qu'il croit voir), cause (il veut savoir pourquoi), sien (« mon bitcoin »), vague (il bouge, sans dire où), moteurs (ce qui le fait bouger, en général), q }, ou null. */
export function demandeDeCause(question) {
  const q = enClair(lire(question)), arrive = ARRIVE.test(q); if (MOTEURS.test(q) && !COURS.test(q)) return /\b(guerres?|conflits?|invasions?|attentats?|elections?)\b/.test(q) ? null : { sens: 0, moteurs: true, q }; if (COURS.test(q) || !(CAUSE.test(q) || arrive || VRAI.test(q)) || (arrive && /\b(le (week-?end|samedi|dimanche|soir|matin)|la nuit)\b/.test(q))) return null;
  const sens = BAISSE.test(q) ? -1 : MONTE.test(q) ? 1 : 0, vague = !sens && !BOUGE.test(q) && !arrive; if (vague && !(CAUSE.test(q) && REMUE.test(q))) return null;
  return { sens, cause: CAUSE.test(q) || arrive, sien: /\b(mon|ma|mes)\b/.test(q), vague, q };
}
// ce qu'il a, et qui bouge le plus dans ce sens-là
const lesSiens = (c, d) => c.positions.map((p) => actif(p.id)).filter((a) => a && a.v && (!d.sens || Math.sign(a.v) === d.sens)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
/** L'actif dont il parle : celui qu'il nomme, le plus suivi du marché dont il parle (dit : ce qu'il est), ou celui des siens qui bouge le plus (parmi). Null sinon. */
export function deQui(c, d, nomme) {
  if (!d) return null; if (nomme) return { a: nomme }; if (d.vague) return null; const m = MARCHES.find(([r]) => r.test(d.q)); if (m) { const [id, dit] = m[1](c), a = actif(id); return a ? { a, dit } : null; }
  if (d.moteurs || !FLOU.test(d.q)) return null; const [a, autre] = lesSiens(c, d); return a ? { a, parmi: !!autre } : null;
}
/** Ce que montre sa page : son dossier, et les titres du jour. Une panne ou une lenteur n'empêche pas de répondre. */
export const lireCause = (c, a) => (c.vrai && a ? Promise.race([Promise.all([lireDossier(a.id).catch(() => null), lirePresse()?.catch(() => null)]), new Promise((f) => setTimeout(f, 6000))]) : null);

/* ---------- la réponse ---------- */
const h = (t) => t.replace(':', ' h ').replace(/ 00$/, '').replace(/^0/, ''), PALIERS = [['semaine', 'une semaine'], ['mois', 'un mois'], ['an', 'un an']];
// le jour : ce qu'il a parcouru, du plus bas au plus haut, face à un jour ordinaire. Une journée qui n'est pas finie peut encore s'agiter
function leJour(a, g, fini, chiffres) {
  const x = g && g.aujourdhui !== null && g.ordinaire ? g.aujourdhui / g.ordinaire : null; if (x === null) return ['', 0];
  const c = chiffres ? ` (${nb(g.aujourdhui, 1)} % entre le plus bas et le plus haut, contre ${nb(g.ordinaire, 1)} % par jour en ce moment)` : '', est = duJourMeme(a) ? 'C’est' : 'C’était';
  if (x > 1.3) return [`${est} plus qu’un jour ordinaire${c}.`, 1];
  return [`${!fini && x < .7 ? 'Jusqu’ici, c’est' : est} un jour ${x < .7 ? 'plutôt calme' : 'ordinaire'}${c} : un prix bouge aussi sans raison.`, x < .7 ? -1 : 0];
}
// les dernières semaines : les mots de sa page, avec leur durée
const lesSemaines = (g, jour) => { const e = g?.etat; if (e !== 'agite' && e !== 'calme') return ''; const pareil = (e === 'agite') === (jour > 0) && jour, dit = e === 'agite' ? 'ça bouge plus que d’habitude' : 'c’est plus calme que d’habitude'; return pareil ? `Ces dernières semaines aussi, ${dit}.` : e === 'calme' && !jour ? `Ces dernières semaines, ${dit}.` : `Mais ces dernières semaines, ${dit}.`; };
// il croit voir une hausse, et le jour dit le contraire : la durée où il a raison
const ouCestVrai = (d, sens, v) => { if (!d || !sens || Math.sign(v || 0) === sens) return ''; const [k, dit] = PALIERS.find(([k]) => { const x = d.horizons[k]; return x && Math.sign(x.variation) === sens && Math.abs(x.variation) >= .5; }) || []; return k ? `Sur ${dit}, oui : ${pct(d.horizons[k].variation, 1)}.` : ''; };
// un titre qui va dans le sens du jour, ou qui n'en a pas ; ni une rumeur, ni une nouvelle démentie
const leTitre = (c, a) => { const s = Math.sign(a.v || 0), l = surActif(c, a.id).filter((x) => !x.l.doute && !x.l.contredit && !/\b(pourrai|serai|aurai)(t|ent)\b|\brumeurs?\b/i.test(x.t)), e = (x) => penche(x, a.id), x = l.find((x) => s && e(x) === s) || l.find((x) => !e(x)); return x ? [`« ${citer(x.t)} »${x.source ? ` (${[x.source, x.h].filter(Boolean).join(', ')})` : ''}`, x.lien] : ['']; };
const bougePar = (c, a) => (epure(c) ? reperesDe(a).bouge?.replace(/ à \d+ h( \d+)?|, souvent après \d+ h/g, '') : reperesDe(a).bouge)?.replace(' : ', ', car ');
const compte = (c, a) => { const l = c.positions.filter((p) => p.id === a.id); if (!l.length || a.prix === null) return ''; const g = l.reduce((s, p) => s + gain(p), 0), baisse = l.every((p) => p.sens === 'SHORT'); return `${baisse ? 'Vous misez sur sa baisse' : 'Votre ligne'} : ${euros(l.reduce((s, p) => s + valeur(p), 0))}, soit ${signe(g)} depuis l’${baisse ? 'entrée' : 'achat'}.`; };
/** [phrase, liens], ou null si la question parle d'autre chose. fait : « Le bitcoin perd 1,12 % aujourd'hui. » presse : en visite seulement, ce que disent les titres d'exemple. */
export function cause(c, question, nomme, { fait, presse } = {}) {
  const x = demandeDeCause(question), qui = deQui(c, x, nomme); if (!qui) return null; const e = aLEnvers(qui.a, question); if (e) { const r = repondreCause(c, { ...x, sens: -x.sens }, qui, { fait, presse }); return r && [`${direEnvers(e)} ${r[0]}`, r[1]]; } return repondreCause(c, x, qui, { fait, presse });
}
function repondreCause(c, x, qui, { fait, presse }) {
  const { a, dit, parmi } = qui, v = a.v, sans = v === null || v === undefined, quand = quandDit(a), liens = [[`Voir ${bas(a)}`, `#/actif/${a.id}`], ...(c.vrai ? [['Voir la presse', '#/presse']] : [])];
  if (x.moteurs) { const b = bougePar(c, a); return b ? [`Pour ${bas(a)}, ce qui compte souvent : ${b}. Et un prix bouge aussi sans raison.`, liens] : null; }
  const tete = parmi ? `Dans vos achats, c’est ${bas(a)} qui ${!x.sens ? 'bouge' : x.sens < 0 ? 'baisse' : 'monte'} le plus : ${pct(v, 2)} ${quand}.` : dit ? fait(a).replace(sujet(a), `${sujet(a)}, ${dit},`) : fait(a);
  if (!c.vrai) return [`${tete} ${sans ? '' : Math.abs(v) < ordinaire(a.id, 'j') ? `C’est un jour ordinaire${x.cause ? ' : un prix bouge aussi sans raison' : ''}.` : 'C’est plus qu’un jour ordinaire.'} ${x.cause ? presse(a, v || 0) : ''}`.replace(/\s+/g, ' ').trim(), liens];
  const d = dossierDe(a.id), g = d?.agitation, auj = d?.rendez_vous?.find((r) => r.jours === 0), agenda = auj && `${titreDe(auj)}${auj.heure ? `, à ${h(auj.heure)}` : ''}`, [jour, n] = leJour(a, g, d && !d.en_cours, !epure(c)), vrai = ouCestVrai(d, x.sens, v), [titre, article] = x.cause ? leTitre(c, a) : ['']; if (article) liens.splice(1, 0, ['Lire l’article', article]);
  if (brut(c)) { // des chiffres, et chacun dit sa durée
    const mesure = g ? `, ${g.aujourdhui === null ? '' : `${nb(g.aujourdhui, 1)} % d’amplitude pour `}un ATR 14 à ${nb(g.ordinaire, 1)} %${g.rang === null ? '' : `, rang ${nb(g.rang, 0)} sur un an`}` : '', H = d ? [['1 sem.', 'semaine'], ['1 mois', 'mois'], ['1 an', 'an']].filter(([, k]) => d.horizons[k]).map(([t, k]) => `${t} ${pct(d.horizons[k].variation, 1)}`).join(', ') : '';
    return [[`${a.n} : ${sans ? 'pas de variation reçue' : `${pct(v, 2)} ${quand}`}${mesure}.`, H && `${H}.`, agenda && `Au calendrier, aujourd’hui : ${agenda}.`, titre ? `Presse : ${titre}.` : x.cause && !agenda && 'La cause ne se lit pas dans le prix.'].filter(Boolean).join(' '), liens];
  }
  const bouge = bougePar(c, a), sait = agenda ? '' : titre ? 'Est-ce la raison ? Personne n’en est sûr.' : bouge ? `Ce qui compte souvent ici : ${bouge}.` : '';
  return [[
    vrai ? `${vrai} Mais ${bas(a)}${tete.slice(sujet(a).length)}` : tete, x.sien ? compte(c, a) : '', jour, lesSemaines(g, n),
    agenda ? `Au programme aujourd’hui : ${agenda}.` : '', titre ? `La presse en parle : ${titre}.` : x.cause && !agenda && (n > 0 || !g) ? 'La raison, je ne sais pas la lire dans un prix.' : '', x.cause ? sait : '',
  ].filter(Boolean).join(' '), liens];
}
