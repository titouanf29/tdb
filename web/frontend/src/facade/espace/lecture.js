// Le dossier d'un actif, dit avec des mots. Le serveur rend des nombres et des codes (services/dossier_actif.py) ; ici, on les lit, autrement à chaque profil.
// On dit ce qui est, ce qui a été, et combien de fois. Jamais ce qu'il faut faire, jamais ce qui va arriver. Ce fichier ne touche pas à la page : un essai le relit dans Node, et l'analyse complète (components/analysis) dit les mêmes phrases.
import { nb, pct } from './nombres.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const le = (iso, an = false) => { const [y, m, j] = iso.split('-').map(Number); return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}${an ? ` ${y}` : ''}`; };
export const sansSigne = (v, d) => `${nb(Math.abs(v), d ?? (Math.abs(v) >= 100 ? 0 : 1))} %`, vraiDe = (v) => v !== null && v !== undefined;
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1), fois = (n) => `${n} fois`;

/* ---------- je débute : trois phrases ---------- */
// a pris, a perdu, ou en est au même point ; puis ce que dit le dernier mois, sans répéter son chiffre
export function ouIlEnEst(d, nom) {
  const an = d.horizons.an, m = d.horizons.mois, l = an || m; if (!l) return null; const q = an ? 'Sur un an' : 'Sur un mois';
  const tete = Math.abs(l.variation) < (an ? 4 : 1) ? `${q}, ${nom} est presque au même prix.` : `${q}, ${nom} a ${l.variation > 0 ? 'pris' : 'perdu'} ${sansSigne(l.variation, Math.abs(l.variation) >= 10 ? 0 : 1)}.`;
  if (!an || !m || !m.sens) return tete; const meme = m.sens === an.sens;
  return `${tete} ${m.sens === 'plat' ? 'Depuis un mois, ça bouge peu.' : `Depuis un mois, ça ${m.sens === 'hausse' ? 'monte' : 'baisse'}${meme ? ' encore' : ''}.`}`;
}
export const agite = (d) => (!d.agitation || !d.agitation.etat ? null : { calme: 'C’est plus calme que d’habitude.', habituel: 'Ça bouge comme d’habitude.', agite: 'Ça bouge plus que d’habitude.' }[d.agitation.etat]);
export const enArgent = (d) => (d.agitation ? `Un jour ordinaire, 100 € y varient d’environ ${nb(d.agitation.ordinaire, d.agitation.ordinaire < 10 ? 2 : 0)} €, entre le plus bas et le plus haut.` : '');
// ce qui touche l'actif lui-même passe avant ce qui touche tout le monde
export function bientot(d) { const l = d.rendez_vous, propre = l.find((x) => (x.genre === 'resultats' || x.genre === 'dividende') && x.jours <= 75); return propre || l.find((x) => x.genre === 'decision') || l[0] || null; }
/** « aujourd'hui », « demain », « vers le 28 janvier » : le jour d'un rendez-vous. */
export const quand = (x) => (x.jours === 0 ? 'aujourd’hui' : x.jours === 1 ? 'demain' : `${x.estime ? 'vers le' : 'le'} ${le(x.quand)}`);
const QUI = [[/ Fed$/, 'La banque centrale américaine'], [/ BCE$/, 'La banque centrale européenne'], [/Banque d.Angleterre$/, 'La banque centrale britannique'], [/Banque du Japon$/, 'La banque centrale japonaise']];
export function direRendezVous(x) {
  if (!x) return { t: 'Aucun rendez-vous connu dans les prochaines semaines.', s: 'Le prix peut quand même bouger sans prévenir.' };
  if (x.genre === 'resultats') return { t: `${maj(quand(x))}, l’entreprise ${x.jours === 0 ? 'dit' : 'dira'} combien elle a gagné.`, s: 'Ce jour-là, le prix peut sauter, dans un sens ou dans l’autre.' };
  if (x.genre === 'dividende') return { t: `Le dividende se détache ${quand(x)}.`, s: 'C’est une part des gains versée aux actionnaires. Ce jour-là, le prix baisse souvent d’autant.' };
  const q = QUI.find(([r]) => r.test(x.titre || '')); if (x.genre === 'decision' && q) return { t: `${q[1]} décide de ses taux ${quand(x)}.`, s: 'Ce jour-là, beaucoup de prix bougent en même temps.' };
  return { t: `Une annonce attendue ${quand(x)}${x.heure ? `, à ${x.heure.replace(':', ' h ').replace(/ 00$/, '')}` : ''}.`, s: x.titre ? `${maj(x.titre)}. Beaucoup de prix peuvent bouger.` : '' };
}

/* ---------- j'ai les bases : le mot juste, son chiffre, et ce qu'il veut dire ---------- */
const SENS = { hausse: 'haussière', baisse: 'baissière', plat: 'sans direction' };
const tendance = (d) => { const { semaine: s, mois: m, an } = d.horizons, x = an || m; if (!x || !m) return null; return {
  id: 'tendance', nom: 'Tendance', chiffre: pct(x.variation, 1), sous: an ? 'en un an' : 'en un mois', teinte: x.sens === 'plat' ? '' : x.sens,
  dit: an ? (an.sens === m.sens ? `${maj(SENS[an.sens])} sur un an, et sur un mois.` : `${maj(SENS[an.sens])} sur un an, ${SENS[m.sens]} sur un mois.`) : `${maj(SENS[m.sens])} sur un mois.`,
  veut: `C’est la direction du prix sur une durée. ${an && s ? `La semaine, le mois et l’année peuvent dire trois choses : ici ${pct(s.variation, 1)}, ${pct(m.variation, 1)} et ${pct(an.variation, 1)}. ` : ''}${vraiDe(x.ecart_moyenne) ? `Autre façon de la lire : le prix est ${sansSigne(x.ecart_moyenne, 1)} ${x.ecart_moyenne >= 0 ? 'au-dessus' : 'en dessous'} de sa moyenne de ${x.moyenne} jours.` : ''}` }; };
const volatilite = (d) => { const x = d.agitation; if (!x || !vraiDe(x.rang)) return null; const r = Math.round(x.rang); return {
  id: 'volatilite', nom: 'Volatilité', chiffre: `${nb(x.ordinaire, x.ordinaire < 1 ? 2 : 1)} %`, sous: 'un jour ordinaire',
  dit: x.etat === 'calme' ? `Basse : plus faible que ${100 - r} % des jours de l’année passée.` : x.etat === 'agite' ? `Haute : plus forte que ${r} % des jours de l’année passée.` : 'Dans sa moyenne de l’année passée.',
  veut: 'C’est ce que le prix parcourt en un jour, du plus bas au plus haut. Son nom technique : l’ATR. Un stop posé plus près que cette distance peut sauter sur le simple va-et-vient de la journée.', rang: x.rang }; };
/** Ce que le prix a fait à ce palier : n'y a-t-il que des sommets, que des creux, ou les deux ? Au-dessus du prix, « la hausse a calé » n'est vrai que si elle y a calé. */
export const demiTour = (x) => (x.hauts === undefined ? 'deux' : x.hauts === x.touches ? 'haut' : x.hauts === 0 ? 'bas' : 'deux');
export const voisins = (d) => { const p = (c) => d.niveaux.filter((x) => x.cote === c).sort((x, y) => x.jours - y.jours)[0] || null; return { haut: p('dessus'), bas: p('dessous') }; };
// rien de net d'un côté : on dit au moins jusqu'où le prix est allé, sinon la page semble en voir moins que le graphique
const extreme = (d, px, haut) => { const a = d.annee, v = a && (haut ? a.haut : a.bas), q = a && a.entiere ? 'de l’année' : 'connu'; if (!a) return haut ? 'Au-dessus, rien de net.' : 'En dessous, rien de net.'; return `${haut ? 'Au-dessus' : 'En dessous'}, rien de net avant ${haut ? `le plus haut ${q}` : `le plus bas ${q}`}, ${px(v)}, le ${le(haut ? a.haut_le : a.bas_le)}.`; };
const niveaux = (d, px) => { const { haut, bas } = voisins(d); if (!haut && !bas) return null; const proche = !haut || (bas && bas.jours <= haut.jours) ? bas : haut, un = (x, nom) => `${nom} à ${px(x.prix)}`; return {
  id: 'niveaux', nom: 'Support et résistance', chiffre: pct(proche.ecart, 1), sous: proche === bas ? 'jusqu’au support' : 'jusqu’à la résistance',
  dit: bas && haut ? `${un(bas, 'Support')}, résistance à ${px(haut.prix)}.` : bas ? `${un(bas, 'Support')}. ${extreme(d, px, true)}` : `${un(haut, 'Résistance')}. ${extreme(d, px, false)}`,
  veut: `Un support : un prix où la baisse s’est déjà arrêtée. Une résistance : un prix où la hausse a calé. Ici, le prix a fait demi-tour ${[bas && `${fois(bas.touches)} près de ${px(bas.prix)}`, haut && `${fois(haut.touches)} près de ${px(haut.prix)}`].filter(Boolean).join(', et ')}, en un an. Rien ne l’oblige à recommencer.` }; };
// ce qui se compare vraiment : une action à sa Bourse, une crypto au bitcoin. Le bitcoin et les matières premières n'ont pas de modèle : on dit pourquoi on les met à côté d'autre chose
const raisons = (d) => (d.force.repere.symbol === 'DX-Y.NYB' ? ['Son prix est en dollars : on le met à côté du dollar lui-même.', ''] : d.symbol === 'BTC-USD' ? ['La plus grosse des cryptos n’a pas de modèle : on la met à côté de la Bourse américaine.', ''] : ['On le compare à ce qui lui ressemble.', ' L’écart, c’est ce qui lui est propre ; le reste vient de tout son marché.']);
const force = (d, nom) => { const f = d.force; if (!f || !f.an && !f.mois) return null; const x = f.an || f.mois, q = f.an ? 'sur un an' : 'sur un mois', r = f.repere.nom.replace(/ /g, '\u00a0'), mieux = (y) => (Math.abs(y.ecart) < 1 ? 'autant que' : y.ecart > 0 ? 'mieux que' : 'moins bien que'); const autre = f.an && f.mois ? f.mois : null; return {
  id: 'force', nom: 'Force relative', chiffre: `${x.ecart >= 0 ? '+' : '−'}${nb(Math.abs(x.ecart), 1)}`, sous: Math.abs(x.ecart) < 2 ? 'point d’écart' : 'points d’écart',
  dit: `${maj(mieux(x))} ${article(r)} ${q}${autre ? (mieux(autre) === mieux(x) ? ', et sur un mois' : `, ${mieux(autre).replace(' que', '')} sur un mois`) : ''}.`,
  veut: `${raisons(d)[0]} ${maj(q)}, ${nom} fait ${pct(x.lui, 1)}, ${article(r)} ${pct(x.autre, 1)}.${raisons(d)[1]}`, barres: [[nom, x.lui], [r, x.autre]] }; };
const situation = (p) => `${p.moyenne === 'dessus' ? 'au-dessus' : 'en dessous'} de sa moyenne de 200 jours, et ${{ hausse: 'en hausse', baisse: 'en baisse', plat: 'sans direction' }[p.mois]} sur un mois`;
const passe = (d) => { const p = d.passe; if (p.raison) return null; if (!p.assez) return {
  id: 'passe', nom: 'Déjà vu', chiffre: String(p.cas), sous: p.cas > 1 ? 'cas semblables' : 'cas semblable', dit: 'Trop peu de cas pour en tirer un chiffre.',
  veut: `On cherche les autres fois où le prix était dans la même situation : ${situation(p)}. Il en faut au moins 30 pour qu’un pourcentage veuille dire quelque chose.` }; return {
  id: 'passe', nom: 'Déjà vu', chiffre: p.differe ? `${nb(p.hausse, 0)} %` : 'Rien de net', sous: p.differe ? 'en hausse un mois après' : `${p.cas} cas semblables`,
  dit: p.differe ? `${p.cas} cas semblables depuis ${p.depuis.slice(0, 4)}. D’ordinaire, c’est ${nb(p.ordinaire, 0)} %.` : `Un mois après, en hausse ${nb(p.hausse, 0)} fois sur 100. D’ordinaire : ${nb(p.ordinaire, 0)}.`,
  veut: `Même situation : ${situation(p)}. Marge d’erreur : ${nb(p.marge, 0)} points, dans un sens ou dans l’autre. Au milieu, le mois suivant a fait ${pct(p.milieu, 1)}. C’est ce qui a été, pas ce qui sera.`, part: [p.hausse, p.ordinaire, p.marge] }; };
const valeur = (d, argent) => { const e = d.entreprise; if (!e || (!e.per && !vraiDe(e.benefice))) return null; const perte = vraiDe(e.benefice) && e.benefice < 0, comptes = `${vraiDe(e.ventes) ? `Sur douze mois, elle a vendu pour ${argent(e.ventes, e.devise_comptes)} et ${perte ? 'perdu' : 'gagné'} ${argent(Math.abs(e.benefice), e.devise_comptes)}. ` : ''}${e.arretes_au ? `Comptes arrêtés au ${le(e.arretes_au, true)}.` : ''}`; if (!e.per && !perte) return null; return {
  id: 'valeur', nom: 'Valorisation', chiffre: perte || !e.per ? 'Pertes' : nb(e.per, 1), sous: perte || !e.per ? 'sur douze mois' : 'fois le bénéfice',
  dit: perte ? 'L’entreprise perd de l’argent : le PER ne se calcule pas.' : `Le prix de l’action vaut ${nb(e.per, e.per < 100 ? 1 : 0)} années de bénéfice.`,
  veut: `C’est le PER : le prix divisé par le bénéfice d’une année. Haut, les acheteurs paient d’avance une croissance qu’ils espèrent ; bas, ils en doutent. Il se compare entre entreprises du même métier. ${comptes}` }; };
const article = (r0, r = r0.replace(/\u00a0/g, ' ')) => ((/^(CAC|DAX|FTSE|S&P|Dow|NASDAQ|Nikkei|Hang|SMI|KOSPI|BSE|Shanghai|BEL|Bitcoin|Russell)/.test(r) ? 'le ' + (r === 'Bitcoin' ? 'bitcoin' : r) : /^(AEX|IBEX|Euro Stoxx|Indice|Or$)/.test(r) ? 'l’' + (r === 'Or' ? 'or' : r === 'Indice dollar' ? 'indice du dollar' : r) : r)).replace(/ (?=\d)/g, '\u00a0');
/** « le S&P 500 », « l’or », « Apple » : un repère, avec l'article qui lui va. */
export const avecArticle = (nom) => article(nom);
/** Quatre à six points : ce qui ne se sait pas n'y est pas. px : écrire un prix de cet actif ; argent : écrire une grosse somme. */
/** @type {(d: any, o: { nom: string, px: (v: number) => string, argent: (v: number) => string }) => { id: string, nom: string, chiffre: string, sous: string, teinte?: string, dit: string, veut: string, part?: number, rang?: number }[]} */
export const points = (d, { nom, px, argent }) => [tendance(d), volatilite(d), niveaux(d, px), force(d, nom), passe(d), valeur(d, argent)].filter(Boolean);
export const titreDe = (x) => (x.genre === 'resultats' ? 'Résultats de l’entreprise' : x.genre === 'dividende' ? 'Détachement du dividende' : x.titre || 'Annonce');
