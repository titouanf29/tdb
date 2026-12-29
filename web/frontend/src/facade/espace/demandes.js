// Des demandes qui vont chercher quelque chose avant de répondre : la prochaine date de la Fed, ce qui fait un score, le même chiffre pour plusieurs actifs, lequel a fait mieux, une bougie de quatre heures.
// demande() lit la phrase et dit ce qu'il faut avoir lu ; dire() répond ensuite. parler.js fait le lien. Ce fichier ne touche pas à la page.
import { reel } from '../mondes.js';
import { lire, enClair, titreDe } from '../nord.js';
import { scoreIci } from '../donnees/signes.js';
import { CLES, compteDit } from './score-dit.js';
import { nb, pct } from './nombres.js';
import { epure, brut } from './simple.js';
import { bas, chez } from './reperes.js';
import { actifsNommes } from './ordres.js';
import { suite, ordinaire } from './moteur.js';
import { depart, DUREE } from './chiffre-dit.js';
import { mesures } from './poste.js';
import { agendaDe, lireAgenda, grandesDates, lireGrandesDates, dateDite, heureDite } from './agenda.js';
import { seulNom, INDICATEUR } from './tournures.js';
import { enListe } from './strategie.js';
import { demandeDePrix } from './demandes-prix.js';

const lec = (n) => [`Leçon : ${titreDe(n)}`, `#/lecon/${n}`], voir = (a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`], maj = (t) => t[0].toUpperCase() + t.slice(1);
const selon = (c, debut, bases, trade = bases) => (brut(c) ? trade : epure(c) ? debut : bases);

/* ---------- la prochaine date d'une banque centrale, ou d'un chiffre américain ---------- */
const BANQUES = [
  [/\b(?:fed|fomc|powell|reserve federale)\b/, 'FED_DECISION', 'la Fed', 'la banque centrale américaine', /\bfed\b/i, 'huit fois par an, le plus souvent à 20 h, heure de Paris'],
  [/\b(?:bce|ecb|lagarde|banque centrale europeenne)\b/, 'BCE_DECISION', 'la BCE', 'la banque centrale européenne', /\bbce\b/i, 'huit fois par an, à 14 h 15'],
];
// [les mots, le nom, ce que dit son titre dans l'agenda, quand il tombe d'ordinaire]
const STATS = [
  [/\b(?:nfp|non[ -]?farm\w*|payrolls?)\b|\b(?:emploi|chomage) (?:us|usa|americain)\b/, 'l’emploi américain', /non-?farm|emploi/i, 'le plus souvent le premier vendredi du mois, à 14 h 30'],
  [/\b(?:cpi|ipc)\b|\binflation (?:us|usa|americaine)\b/, 'l’inflation américaine', /\bCPI\b|inflation|prix à la consommation/i, 'd’ordinaire vers le milieu du mois, à 14 h 30'],
  [/\bpce\b/, 'l’indice de prix que suit la Fed, le PCE', /\bPCE\b/i, 'd’ordinaire en fin de mois, à 14 h 30'],
];
const QUAND = /\b(?:agenda|calendrier|prochaine?s?|quand|dates?|reunions?|decisions?|heure|programme)\b/, DE_DATE = /^(?:la|le|les|l'|de|du|des|d'|a|est|c'est|sont|prochaine?s?|quand|dates?|agenda|calendrier|programme|reunions?|decisions?|annonces?|sur|taux|minutes|heure|quelle?|quels?|quelles|se|reunit|reunissent|fed|fomc|powell|bce|ecb|lagarde|banques?|centrales?|americaine?s?|europeenne|reserve|federale|economiques?|parle|nfp|cpi|ipc|pce|non-?|farm|payrolls?|us|usa|emploi|chomage|inflation|chiffres?|rapport|publication|publie|sort|sortent|tombe|tombent|ce|cette|semaine|mois|et|ou|donne[rz]?|moi|donne-moi|dis|dis-moi|voir|montre|prevue?s?|aura|lieu|y|il|ils|elle|elles|t-il|t-elle|y'a|ya|en|jour|jours|venir|avenir|prochainement)$/;
function rendezVous(q, c) {
  if (!QUAND.test(q) || q.split(' ').some((m) => !DE_DATE.test(m.replace(/^(?:l|d|qu)'/, '')))) return null; const B = BANQUES.find(([r]) => r.test(q)), S = !B && STATS.find(([r]) => r.test(q)), tout = !B && !S && /\b(?:agenda|calendrier|programme)\b/.test(q) && /\b(?:economiques?|annonces?|semaine|jour|jours)\b/.test(q); if (!B && !S && !tout) return null;
  const quand = (x) => `${dateDite(x, true).toLowerCase()}, à ${heureDite(x)}`, AGENDA = c.vrai && ['Voir l’agenda', '/macro'], liens = [AGENDA, lec(13)].filter(Boolean);
  return { route: () => (c.vrai ? Promise.all([lireGrandesDates(), (S || tout) && lireAgenda(c)]) : null), dire() {
    if (B) {
      const [, famille, nom, qui, titre, dite] = B, l = grandesDates() || [], d = l.find((x) => x.famille === famille), avant = l.find((x) => x.famille !== famille && titre.test(x.titre) && (!d || x.quand < d.quand)); if (!d && !avant) return [`${maj(nom)}, ${qui}, décide de ses taux ${dite}.${c.vrai ? ' Je n’arrive pas à lire la prochaine date en ce moment.' : ' Avec un compte, je vous donne la prochaine date.'}`, liens];
      const autre = avant ? (brut(c) ? ` ${avant.titre} : ${quand(avant)}.` : ` ${d ? 'Avant cela, le' : 'Le'} ${avant.titre[0].toLowerCase()}${avant.titre.slice(1)} sort ${quand(avant)}.`) : ''; if (!d) return [autre.trim(), liens];
      return [selon(c, `${maj(nom)}, c’est ${qui}. Sa prochaine décision tombe ${quand(d)}, heure de Paris.${autre} Dans ces minutes-là, tous les prix peuvent bouger vite.`, `Prochaine décision de ${nom} : ${quand(d)}, heure de Paris.${autre}`, `${maj(nom)} : ${quand(d)}, heure de Paris.${autre}`), liens];
    }
    const l = agendaDe(c).l || [];
    if (S) { const [, nom, titre, dite] = S, x = l.find((y) => y.pays === 'USD' && (titre.test(y.titre) || titre.test(y.titre_origine || ''))); return [x ? `${maj(nom)} : ${quand(x)}, heure de Paris.` : `${maj(nom)} sort ${dite}.${c.vrai ? ' Rien au programme des prochains jours ; celui de la semaine suivante arrive ici le dimanche.' : ''}`, liens]; }
    const dates = (l.length ? l : grandesDates() || []).slice(0, 3); return [dates.length ? `${l.length ? 'Les grandes annonces des prochains jours' : 'Rien d’important cette semaine. Ensuite'} : ${dates.map((x) => `${x.titre}, ${quand(x)}`).join(' ; ')}. Heure de Paris.` : c.vrai ? 'Je n’arrive pas à lire l’agenda en ce moment. Il est aussi sur sa page.' : 'Avec un compte, je vous donne les grandes annonces à venir, avec leur heure.', liens];
  } };
}

/* ---------- ce qui fait un score ---------- */
// ce que dit chaque signe, quand il monte et quand il baisse. Les trois moyennes se disent ensemble
const DITS = {
  croise: ['sa moyenne de 50 jours est au-dessus de celle de 200 jours', 'sa moyenne de 50 jours est sous celle de 200 jours'], semaines: ['ses bougies d’une semaine montent', 'ses bougies d’une semaine descendent'],
  sommets: ['ses sommets et ses creux montent', 'ses sommets et ses creux descendent'], rsi: ['son RSI est au-dessus de 55', 'son RSI est sous 45'], macd: ['son MACD penche vers le haut', 'son MACD penche vers le bas'], mois: ['il a nettement monté en un mois', 'il a nettement baissé en un mois'],
  volume: ['on l’échange plus les jours de hausse', 'on l’échange plus les jours de baisse'], force: ['il fait mieux que son marché depuis trois mois', 'il fait moins bien que son marché depuis trois mois'], annee: ['il est dans le haut de son année', 'il est dans le bas de son année'],
}, NOMS = { croise: 'le croisement de ses moyennes', semaines: 'ses semaines', sommets: 'ses sommets et ses creux', rsi: 'son RSI', macd: 'son MACD', mois: 'son mois', volume: 'son volume', force: 'sa force face au marché', annee: 'sa place dans l’année' };
function phrasesDe(cles, haut) { const m = cles.filter((k) => /^m\d+$/.test(k)).map((k) => k.slice(1)), l = cles.filter((k) => DITS[k]).map((k) => DITS[k][haut ? 0 : 1]); return [...(m.length ? [`il est ${haut ? 'au-dessus' : 'sous'} ${haut ? (m.length > 1 ? 'de ses moyennes' : 'de sa moyenne') : m.length > 1 ? 'ses moyennes' : 'sa moyenne'} de ${enListe(m)} jours`] : []), ...l]; }
// une liste trop longue se lit mal : les premiers, puis combien il en reste
const COMBIEN = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'], abreger = (l, c, n) => enListe(brut(c) || l.length < n + 2 ? l : [...l.slice(0, n), `${COMBIEN[l.length - n]} autres signes`]);
const RAISONS = /\b(?:pourquoi|pk|raisons?|mauvais|nul|si (?:bas|haut|faible|eleve|bon|fort)|expliqu\w*|vient|justifi\w*|baisse|chute|monte|compose|fait|quoi)\b/;
function raisons(q, question, c) {
  if (!/\bscore\b/.test(q) || !RAISONS.test(q)) return null; const a = seulNom(q.replace(/\b(?:score|nord|pourquoi|pk|raisons?|mauvais|nul|bon|si|bas|haut|faible|eleve|fort|expliqu\w*|vient|justifi\w*|baisse|chute|monte|a|est|un|une|et|ou|moi|le|la|les|son|sa|de|du|des|d'ou|ca|il|elle|aussi|tellement|aujourd'hui|hier|compose|fait|quoi|qu'est-ce|qui|ce|c'est)\b/g, ' ').replace(/\s+/g, ' ').replace(/\b[ld]' /g, '').trim()); if (!a) return null;
  return { lire: [a], scores: [a.id], dire() {
    const s = scoreIci(a.id); if (!s) return [`Le score ${chez(a)} n’arrive pas en ce moment. Sa page le montre dès qu’il est là.`, [voir(a)]];
    const de = (m) => CLES.filter((_, i) => s.signes[i] === m), haut = phrasesDe(de('+'), true), basse = phrasesDe(de('-'), false), entre = de('0'), hier = /\b(?:baisse|chute|monte)\b/.test(q) && /\ba (?:baisse|chute|monte)\b/.test(q) ? 'Je ne garde pas les scores d’hier, mais voici ce qui fait celui d’aujourd’hui. ' : '', grand = s.sens === 'baisse' ? basse : haut, petit = s.sens === 'baisse' ? haut : basse, sens = s.sens === 'baisse' ? 'la baisse' : 'la hausse', contraire = s.sens === 'baisse' ? 'la hausse' : 'la baisse';
    const tete = `${hier}Le score ${chez(a)} : ${s.dit}.${/\b(?:mauvais|nul|bas|faible)\b/.test(q) && s.neutre > 4 ? ` S’il paraît faible, c’est que ${s.neutre} signes sur ${s.total} ne penchent d’aucun côté.` : ''}`, neutres = entre.length ? ` Entre les deux : ${abreger([...(entre.some((k) => /^m\d/.test(k)) ? [`${entre.filter((k) => /^m\d/.test(k)).length > 1 ? 'ses moyennes' : 'sa moyenne'} de ${enListe(entre.filter((k) => /^m\d/.test(k)).map((k) => k.slice(1)))} jours`] : []), ...entre.filter((k) => NOMS[k]).map((k) => NOMS[k])], c, 3)}.` : '';
    if (epure(c)) return [`${tete} ${compteDit(s)} ${grand.length ? `Les plus parlants : ${enListe(grand.slice(0, 3))}.` : ''} Cela décrit le passé, pas la suite.`.replace(/ {2,}/g, ' '), [voir(a), lec(1)]];
    const dite = /vers la (?:hausse|baisse)/.test(s.dit), A = dite ? 'Dans ce sens' : `Vers ${sens}`, Z = dite ? 'Dans l’autre' : `Vers ${contraire}`; return [`${tete} ${A} : ${grand.length ? abreger(grand, c, 5) : 'rien'}.${petit.length ? ` ${Z} : ${enListe(petit)}.` : ''}${neutres}${brut(c) ? '' : ' C’est un constat sur des prix passés.'}`, [voir(a), lec(6)]];
  } };
}

/* ---------- le même chiffre, pour plusieurs actifs ---------- */
const CHIFFRES = [
  [/\brsi\b/, 'Le RSI', (a) => mesures(a.id)?.rsi, (v) => nb(v, 0), 'le plus haut', 'le plus bas', 'Il dit si un prix a surtout monté, ou surtout baissé, ces 14 derniers jours.', 4],
  [/\bscores?\b/, 'Le score', (a) => scoreIci(a.id)?.n ?? null, (v, a) => scoreIci(a.id).dit, 'le plus haut', 'le plus bas', 'Il compte des signes passés, il ne prédit rien.', 1],
  [/\b(?:volatil\w*|agite\w*|atr|(?:bouge|bougent) le plus|remuante?s?|calmes?|stables?)\b/, 'Le mouvement d’un jour ordinaire', (a) => ordinaire(a.id), (v) => `${nb(v, 1)} %`, 'le plus grand', 'le plus petit', 'Plus un prix bouge, plus on peut gagner ou perdre vite.', 19],
  [/\bvolumes?\b/, 'Le volume face à son habitude', (a) => mesures(a.id)?.vol, (v) => `${nb(v, 1)} fois`, 'le plus fort', 'le plus faible', 'Il dit combien de monde participe, pas où ira le prix.', 37],
];
const plusieurs = (t) => { const l = []; for (const p of t.replace(/[?!;:«»"()]+/g, ' ').split(/\s*,\s*|\s+(?:et|ou|vs\.?|contre|que|entre)\s+/i)) { const r = actifsNommes(p, false, true).actifs, s = r.length ? r : [seulNom(p.replace(/^(?:le |la |les |l'|du |de |des |d'|celui |celle )+/i, ''))].filter(Boolean); for (const a of s) if (!l.includes(a)) l.push(a); } return l.slice(0, 4); };
function memeChiffre(q, question, c) {
  const K = CHIFFRES.find(([r]) => r.test(q)); if (!K || /\b(?:pourquoi|c'est quoi|veut dire|quand|achete\w*|alerte)\b/.test(q)) return null; const l = plusieurs(question); if (l.length < 2) return null; const [, nom, mesure, dit, plusHaut, plusBas, sens, n] = K, petit = /\b(?:plus (?:bas|faible|petit|calme)|moins|calmes?|stables?)\b/.test(q);
  return { lire: l, an: true, scores: nom === 'Le score' ? l.map((a) => a.id) : null, dire() {
    const X = l.map((a) => ({ a, v: mesure(a) })).filter((x) => x.v !== null && x.v !== undefined && Number.isFinite(x.v)).sort((x, y) => (petit ? x.v - y.v : y.v - x.v)); if (X.length < 2) return ['Il me manque des prix passés pour les mettre côte à côte.', l.map(voir).slice(0, 3)];
    const [x, ...R] = X, fin = X.length < l.length ? ` Il me manque ${enListe(l.filter((a) => !X.some((y) => y.a === a)).map(bas))}.` : ''; if (R.every((y) => dit(y.v, y.a) === dit(x.v, x.a))) return [`${nom} est le même pour ${enListe(X.map((y) => bas(y.a)))} : ${dit(x.v, x.a)}.${fin}${brut(c) ? '' : ` ${sens}`}`, [voir(x.a), voir(R[0].a)]]; return [`${nom} ${petit ? plusBas : plusHaut} : ${bas(x.a)}, ${dit(x.v, x.a)}. Puis ${enListe(R.map((y) => `${bas(y.a)} (${dit(y.v, y.a)})`))}.${fin}${brut(c) ? '' : ` ${sens}`}`, [voir(x.a), ...(brut(c) ? [voir(R[0].a)] : [lec(n)])]];
  } };
}

/* ---------- lequel a fait mieux, sur une durée ---------- */
const TEMPS = [['jan', /\bcette annee\b|\bdepuis (?:janvier|le (?:debut|1er janvier))|\bytd\b|\bannee en cours\b/], ['s', /\b(?:cette|une|1|la) semaine\b|\b7 jours\b/], ['t', /\b(?:3|trois) (?:derniers )?mois\b|\btrimestre\b/], ['e', /\b(?:6|six) (?:derniers )?mois\b|\bsemestre\b/], ['m', /\b(?:un|1|ce|le) mois\b|\b30 jours\b/], ['r', /\b(?:3|trois) ans\b/], ['c', /\b(?:5|cinq) ans\b/], ['d', /\b(?:10|dix) ans\b/], ['a', /\b(?:un|1) an\b|\b12 mois\b|\bannee derniere\b/], ['jour', /\baujourd'hui\b|\bdu jour\b|\bce (?:matin|soir)\b/]];
function lequelMieux(q, question, c) {
  const T = TEMPS.find(([, r]) => r.test(q)); if (!T || !/\b(?:mieux|plus|moins|vs|contre|ou|compar\w*|battu|bat|battre|entre)\b/.test(q) || /\b(?:pourquoi|achete\w*|acheter|vendre|vends|va|vont|demain|prochaine?|strategie)\b/.test(q)) return null; const l = plusieurs(question.replace(/[’ʼ]/g, "'").replace(/\bs ?& ?p\b(?! ?500)/gi, 'S&P 500').replace(/\b(contre|vs|et|ou|que|entre) (or|argent)\b/gi, "$1 l'$2")); if (l.length < 2 || l.length > 4) return null; const k = T[0];
  return { lire: l, an: /^[rcd]$/.test(k) ? 'dix' : true, dire() {
    const X = l.map((a) => { if (k === 'jour') return { a, v: a.v }; const S = suite(a.id, 'j'), i = depart(S, k); return { a, v: i < 0 ? null : ((a.prix ?? S.c[S.n - 1]) / S.c[i] - 1) * 100 }; }), R = X.filter((x) => x.v !== null && x.v !== undefined).sort((x, y) => y.v - x.v), manquent = X.filter((x) => !R.includes(x)), quand = k === 'jour' ? 'Aujourd’hui' : DUREE[k][0]; if (R.length < 2) return [`Je n’ai pas assez de prix passés ${manquent.length ? `sur ${enListe(manquent.map((x) => bas(x.a)))} ` : ''}pour les comparer sur cette durée.`, l.slice(0, 3).map(voir)];
    const P = (v) => pct(v, Math.abs(v) >= 200 ? 0 : 1), [x, ...autres] = R, egal = pct(x.v, 1) === pct(autres[0].v, 1), oui = /\bfait mieux que\b|\bbat\b|\ba battu\b/.test(q) ? (x.a === l[0] ? 'Oui. ' : 'Non. ') : '', fin = brut(c) ? '' : ` ${epure(c) ? 'Ce qu’ils ont fait ne dit pas ce qu’ils feront.' : 'Cela ne dit rien de la suite.'}`, trou = manquent.length ? ` Je n’ai pas d’aussi vieux prix pour ${enListe(manquent.map((y) => bas(y.a)))}.` : '';
    return [`${oui}${egal ? `${quand}, ils font jeu égal : ${pct(x.v, 1)}.` : `${quand}, c’est ${bas(x.a)} qui a ${x.v < 0 ? 'le moins baissé' : 'le plus monté'} : ${P(x.v)}, contre ${enListe(autres.map((y) => `${P(y.v)} pour ${bas(y.a)}`))}.`}${trou}${fin}`, R.slice(0, 2).map((y) => voir(y.a))];
  } };
}

/* ---------- « rsi nvda h4 », « graph cac 15 min » : une bougie plus courte que le jour ---------- */
const COURTE = /\b(?:en |sur |ut ?)?(?:h ?(1|2|4|8)|(1|2|4|8) ?h(?:eures?)?|m ?(1|5|15|30)|(1|5|15|30) ?(?:min|mn|minutes?))\b/, SUR = { h1: '1 h', h4: '4 h', m5: '5 min', m15: '15 min' };
/** { reste : la même demande sans l'unité, dit : où la lire }, ou null. */
export function enPetit(question, c) {
  const q = enClair(lire(question)).replace(/[?!.\s]+$/, ''), m = q.match(COURTE); if (!m || q.split(' ').length > 7 || !(INDICATEUR.test(q) || /\b(?:graph\w*|chart|tendance|bougies?|ut)\b/.test(q)) || /\b(?:dans|depuis|il y a|pendant|ouvre|ferme|a)\b/.test(q.slice(0, m.index).split(' ').slice(-2).join(' '))) return null;
  const h = m[1] || m[2], cle = h ? `h${h}` : `m${m[3] || m[4]}`, u = SUR[cle], nom = h ? `${h} h` : `${m[3] || m[4]} min`, T = new Map(question.split(/\s+/).map((x) => [lire(x), x])), reste = q.replace(COURTE, ' ').replace(/\s+/g, ' ').trim().split(' ').map((x) => T.get(x) || x).join(' ').replace(/\b(?:ut|chart|graph)\b/gi, 'graphique');
  return { reste, dit: brut(c) ? (u ? `C’est en jours. En ${u} : sur son graphique, unité « ${u} ».` : `C’est en jours. Le graphique a 5 min, 15 min, 1 h et 4 h, pas ${nom}.`) : `Je le lis jour par jour. ${u ? `Les bougies de ${u} sont sur le graphique du profil « Je trade déjà ».` : `Le site n’a pas de bougies de ${nom}.`}` };
}

/** Ce qu'une phrase demande d'aller lire : { lire (des actifs), an, scores, route, dire }, ou null. */
export function demande(question, c) {
  const q = enClair(lire(question)).replace(/[?!.\s]+$/, ''); if (q.length > 150) return null;
  const d = rendezVous(q, c) || raisons(q, question, c) || memeChiffre(q, question, c) || lequelMieux(q, question, c) || demandeDePrix(q, question, c); if (!(d?.lire || d?.prix) || reel.oui) return d;
  return { ...d, dire() { const [t, l] = d.dire(); return [/exemple/.test(t) || !/\d/.test(t) ? t : `${t} Ce sont des prix d’exemple.`, l]; } }; // en visite, on le dit
}
