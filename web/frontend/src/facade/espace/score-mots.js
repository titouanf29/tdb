// Les douze signes du score, dits avec des mots : une phrase simple pour qui débute, le mot du métier pour qui a les bases, une étiquette et un chiffre pour qui trade déjà.
// Chaque phrase dit ce qui est, à partir de la valeur mesurée ; aucune ne dit ce qui va suivre. Ce fichier ne touche pas à la page : un essai le relit dans Node.
import { nb, pct } from './nombres.js';
import { CLES } from './signes.js';

/** Les quatre familles, dans l'ordre où l'on lit un actif : son prix, sa direction, son élan, puis ce qu'il y a autour. */
export const FAMILLES = [['prix', 'Le prix', ['m20', 'm50', 'm200']], ['tendance', 'La tendance', ['croise', 'semaines', 'sommets']], ['elan', 'L’élan', ['rsi', 'macd', 'mois']], ['contexte', 'Autour de lui', ['volume', 'force', 'annee']]];
const DUREES = { crypto: ['de trois semaines', 'de sept semaines', 'de six mois et demi'], autre: ['d’un mois', 'de deux mois et demi', 'de dix mois'] }, SEMAINES = '20 et de 50 semaines';
const net = (v, d = 1) => `${nb(Math.abs(v), d)} %`, points = (v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 1)}`, maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const choix = (m, plus, moins, zero) => (m === '+' ? plus : m === '-' ? moins : zero);

/* un signe : son nom court, sa valeur écrite, et ses deux phrases. m : « + », « - » ou « 0 » ; v : la valeur mesurée ; o : { duree, repere } */
const MM = (n, k) => ({ nom: `Prix, MM${n}`, valeur: (v) => pct(v, 1), simple: (m, v, o) => choix(m, `Le prix est plus haut que sa moyenne ${o.duree[k]}.`, `Le prix est plus bas que sa moyenne ${o.duree[k]}.`, `Le prix est au niveau de sa moyenne ${o.duree[k]}.`), base: (m, v, o) => `${m === '0' ? `Le prix colle à la MM${n}` : `Le prix est ${net(v)} ${v >= 0 ? 'au-dessus' : 'en dessous'} de la MM${n}`}, sa moyenne ${o.duree[k]}.` });
const SIGNES = {
  m20: MM(20, 0), m50: MM(50, 1), m200: MM(200, 2),
  croise: { nom: 'MM50, MM200', valeur: (v) => pct(v, 1), simple: (m) => choix(m, 'Sa moyenne récente dépasse sa moyenne longue : la hausse dure.', 'Sa moyenne récente est sous sa moyenne longue : la baisse dure.', 'Ses moyennes, la récente et la longue, sont au même niveau.'), base: (m, v) => choix(m, `La MM50 est ${net(v)} au-dessus de la MM200 : le fond est haussier.`, `La MM50 est ${net(v)} sous la MM200 : le fond est baissier.`, 'La MM50 et la MM200 se touchent : pas de fond net.') },
  semaines: { nom: 'En semaines', valeur: (v) => pct(v, 1), simple: (m) => choix(m, 'Semaine après semaine, ça monte.', 'Semaine après semaine, ça baisse.', 'Semaine après semaine, pas de direction nette.'), base: (m) => choix(m, `En bougies d’une semaine, le prix est au-dessus de ses moyennes de ${SEMAINES}, bien rangées.`, `En bougies d’une semaine, le prix est sous ses moyennes de ${SEMAINES}, rangées vers le bas.`, `En bougies d’une semaine, le prix et ses moyennes de ${SEMAINES} sont en désordre.`) },
  sommets: { nom: 'Sommets, creux', valeur: null, dit: (m) => choix(m, 'montants', 'descendants', 'mêlés'), simple: (m) => choix(m, 'Ses derniers sommets et ses derniers creux montent.', 'Ses derniers sommets et ses derniers creux descendent.', 'Ses sommets et ses creux ne vont pas dans le même sens.'), base: (m) => choix(m, 'Les deux derniers sommets montent, les deux derniers creux aussi.', 'Les deux derniers sommets descendent, les deux derniers creux aussi.', 'Les derniers sommets et les derniers creux ne s’accordent pas.') },
  rsi: { nom: 'RSI 14', valeur: (v) => nb(v, 0), simple: (m) => choix(m, 'Depuis deux semaines, les hausses pèsent plus que les baisses.', 'Depuis deux semaines, les baisses pèsent plus que les hausses.', 'Depuis deux semaines, hausses et baisses se valent.'), base: (m, v) => `RSI 14 à ${nb(v, 0)} : ${choix(m, 'les hausses dominent.', 'les baisses dominent.', 'hausses et baisses s’équilibrent.')}` },
  macd: { nom: 'MACD, hist.', valeur: (v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 2)} ATR`, simple: (m) => choix(m, 'Ces derniers jours, l’élan va vers le haut.', 'Ces derniers jours, l’élan va vers le bas.', 'Ces derniers jours, l’élan hésite.'), base: (m) => choix(m, 'Le MACD est au-dessus de son signal : l’élan va vers le haut.', 'Le MACD est sous son signal : l’élan va vers le bas.', 'Le MACD et son signal se touchent : l’élan hésite.') },
  mois: { nom: '1 mois', valeur: (v) => pct(v, 1), simple: (m, v) => choix(m, `Le prix a pris ${net(v)} en un mois.`, `Le prix a perdu ${net(v)} en un mois.`, 'En un mois, le prix n’a presque pas bougé.'), base: (m, v) => `${pct(v, 1)} en un mois${m === '0' ? ' : moins que ce qu’il parcourt en un jour ordinaire' : ''}.` },
  volume: { nom: 'Volume en hausse', valeur: (v) => `${nb(v, 0)} %`, simple: (m) => choix(m, 'Depuis un mois, on échange plus les jours où ça monte.', 'Depuis un mois, on échange plus les jours où ça baisse.', 'On échange autant les jours de hausse que les jours de baisse.'), base: (m, v) => `${nb(v, 0)} % du volume des vingt dernières séances s’est fait un jour de hausse.` },
  force: { nom: 'Force, 3 mois', valeur: (v) => `${points(v)} pts`, simple: (m, v, o) => `En trois mois, il a fait ${choix(m, 'mieux que', 'moins bien que', 'à peu près comme')} ${o.repere}.`, base: (m, v, o) => `${points(v)} points d’écart avec ${o.repere}, en trois mois.` },
  annee: { nom: 'Place dans l’année', valeur: (v) => `${nb(v, 0)}/100`, simple: (m) => choix(m, 'Le prix est dans le haut de son année.', 'Le prix est dans le bas de son année.', 'Le prix est au milieu de son année.'), base: (m, v) => `À ${nb(v, 0)} sur 100, entre son plus bas (0) et son plus haut (100) d’un an.` },
};
const ABSENT = { volume: 'Pas de volume qui compte pour cet actif.', force: 'Rien à quoi le comparer honnêtement.' };

/** Les douze signes, prêts à écrire : [{ cle, nom, marque, valeur, simple, base }]. d : { signes, valeurs } ; o : { monde, repere } (« le S&P 500 », avec son article). */
export function direSignes(d, { monde, repere }) {
  const o = { duree: DUREES[monde] || DUREES.autre, repere: repere || 'son marché' };
  return CLES.map((cle, i) => { const m = d.signes[i], x = SIGNES[cle], v = d.valeurs[cle]; if (m === '.') return { cle, nom: x.nom, marque: m, valeur: '', simple: ABSENT[cle] || 'Pas assez de jours connus.', base: ABSENT[cle] || 'Pas assez de jours connus.' }; return { cle, nom: x.nom, marque: m, valeur: x.dit ? x.dit(m) : v === undefined ? '' : x.valeur(v), simple: x.simple(m, v, o), base: x.base(m, v, o) }; });
}

/* une famille, en une phrase : ce que disent ses trois signes, sans rien cacher quand ils se contredisent */
const enListe = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0]);
const RESUME = {
  prix(l, o) { const de = (m) => l.filter((x) => x.marque === m).map((x) => o.duree[['m20', 'm50', 'm200'].indexOf(x.cle)]), h = de('+'), b = de('-'); if (h.length === 3) return 'Plus haut que ses trois moyennes.'; if (b.length === 3) return 'Plus bas que ses trois moyennes.'; if (!h.length && !b.length) return 'Au niveau de ses moyennes.'; return `${maj([h.length && `plus haut que sa moyenne ${enListe(h)}`, b.length && `plus bas que sa moyenne ${enListe(b)}`].filter(Boolean).join(', '))}.`; },
  tendance: (l, o, s) => (s >= 2 ? 'Elle monte.' : s === 1 ? 'Elle monte, sans que tout s’accorde.' : s <= -2 ? 'Elle baisse.' : s === -1 ? 'Elle baisse, sans que tout s’accorde.' : 'Pas de direction nette.'),
  elan: (l, o, s) => (s >= 2 ? 'Il va vers le haut.' : s === 1 ? 'Il va plutôt vers le haut.' : s <= -2 ? 'Il va vers le bas.' : s === -1 ? 'Il va plutôt vers le bas.' : 'Il hésite.'),
  contexte(l, o) { const de = Object.fromEntries(l.map((x) => [x.cle, x.marque])), h = [de.force === '+' && `il fait mieux que ${o.repere}`, de.annee === '+' && 'le prix est dans le haut de son année', de.volume === '+' && 'on échange plus quand ça monte'].filter(Boolean), b = [de.force === '-' && `il fait moins bien que ${o.repere}`, de.annee === '-' && 'le prix est dans le bas de son année', de.volume === '-' && 'on échange plus quand ça baisse'].filter(Boolean); if (!h.length && !b.length) return 'Rien de marquant.'; return h.length && b.length ? `${maj(enListe(h))}. Mais ${enListe(b)}.` : `${maj(enListe(h.length ? h : b))}.`; },
};
/** Les quatre familles avec leur phrase, leur sens et leurs signes. */
export function direFamilles(d, ou) {
  const o = { duree: DUREES[ou.monde] || DUREES.autre, repere: ou.repere || 'son marché' }, tous = direSignes(d, ou);
  return FAMILLES.map(([id, nom, cles]) => { const l = tous.filter((x) => cles.includes(x.cle)), connus = l.filter((x) => x.marque !== '.'), s = connus.reduce((a, x) => a + (x.marque === '+' ? 1 : x.marque === '-' ? -1 : 0), 0); return { id, nom, sens: s > 0 ? 'hausse' : s < 0 ? 'baisse' : 'plat', dit: connus.length ? RESUME[id](connus, o, s) : 'Pas assez de jours connus.', signes: l }; });
}
