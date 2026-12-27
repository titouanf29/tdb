// La roue du score : elle se remplit jusqu'à la force du penchant, dans le sens des aiguilles d'une montre quand ça monte, dans l'autre quand ça baisse. Un mot et une flèche disent le côté : jamais la couleur seule.
// Le calcul est ailleurs (signes.js, et le serveur chez soi), les règles aussi (score-dit.js). Ici, on dessine.
import { $, $$, calme, compter, esc } from './commun.js';
import { icone } from '../cases.js';
import { scoreDe, direSens, AVERTIR, AVERTIR_COURT, MESURE } from './score-dit.js';
import { direFamilles, FAMILLES } from './score-mots.js';

const FLECHE = { hausse: 'monte', baisse: 'baisse', plat: 'egal' }, MARQUE = { '+': 'hausse', '-': 'baisse', 0: 'plat', '.': 'rien' }, VERS = { hausse: 'vers la hausse', baisse: 'vers la baisse', plat: 'entre les deux', rien: 'inconnu' };
/** Ce que la roue dit à qui ne la voit pas. */
export const direRoue = (s) => `Score de Nord : ${s.v} sur 100, ${s.sens === 'plat' ? 'ne penche d’aucun côté' : s.court}`;
const anneau = (v, sens) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="fond" cx="50" cy="50" r="42"/><circle class="plein" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="${v} 100" transform="${sens === 'baisse' ? 'matrix(-1 0 0 1 100 0) ' : ''}rotate(-90 50 50)"/></svg>`;
/** La roue. taille : « sc-g » (la carte), « sc-m » (à côté d'un ticket). */
export const roue = (s, taille = 'sc-g') => `<span class="sc-roue ${taille}" data-sens="${s.sens}" data-v="${s.v}" role="img" aria-label="${direRoue(s)}">${anneau(s.v, s.sens)}<span class="sc-chiffre" aria-hidden="true"><b>${s.v}</b><small>sur 100</small></span></span>`;
/** Le petit anneau des listes : le chiffre dedans, la flèche à côté. */
export const mini = (s) => (s ? `<span class="sc-mini" data-sens="${s.sens}" role="img" aria-label="${direRoue(s)}"><span class="sc-rond">${anneau(s.v, s.sens)}<b aria-hidden="true">${s.v}</b></span>${icone(FLECHE[s.sens])}</span>` : '<span class="sc-mini rien" role="img" aria-label="Pas de score">·</span>');
/** Dans une liste simple : l'anneau entoure le logo de l'actif, et une petite ligne dit le chiffre et le sens. */
export const tour = (s, logo) => (s ? `<span class="sc-tour" data-sens="${s.sens}">${logo}${anneau(s.v, s.sens)}</span>` : logo);
export const ligneScore = (s) => `<span class="sc-ligne" data-sens="${s.sens}">${icone(FLECHE[s.sens])}<span class="invisible">${direRoue(s)}</span><span aria-hidden="true">${s.v}${s.sens === 'plat' ? ', partagé' : ` <span class="sc-vers">vers la </span>${s.sens}`}</span></span>`;
/** Sous toute liste qui montre des scores. */
export const piedScore = (simple) => `<p class="sc-pied">${simple ? 'Le chiffre, c’est le score de Nord, sur 100 : u' : 'Score de Nord : u'}n calcul du site sur des prix passés. Pas un conseil. <button type="button" class="lien-simple" data-sc-comment aria-haspopup="dialog">Comment il se calcule</button></p>`;
/** La pastille, près du prix : la toucher mène à l'explication. */
export const puce = (s) => `<button type="button" class="sc-puce" data-sens="${s.sens}" data-sc-voir aria-label="${direRoue(s)}. Voir pourquoi"><span class="sc-rond">${anneau(s.v, s.sens)}<b>${s.v}</b></span><span class="sc-dit"><small>Score de Nord</small><span>${s.sens === 'plat' ? 'Partagé' : `Vers la ${s.sens}`}</span></span></button>`;
/** Les douze signes, un trait chacun : ceux qui montent, ceux qui hésitent, ceux qui baissent. */
export const douze = (s) => `<span class="sc-douze" aria-hidden="true">${['+', '0', '-'].map((m) => `<i data-sens="${MARQUE[m]}"></i>`.repeat(s.signes.split(m).length - 1)).join('')}</span>`;
/** « 9 signes sur 12 vont vers la hausse, 2 vers la baisse, 1 entre les deux. » Le côté qui l'emporte se dit d'abord. */
export function compteDit(s) {
  const bas = s.sens === 'baisse', un = bas ? s.bas : s.haut, autre = bas ? s.haut : s.bas, de = ['vers la hausse', 'vers la baisse']; if (bas) de.reverse();
  return `${un || 'Aucun'} signe${un > 1 ? 's' : ''} sur ${s.total} ${un > 1 ? 'vont' : 'va'} ${de[0]}, ${autre || 'aucun'} ${de[1]}${s.neutre ? `, ${s.neutre} entre les deux` : ''}.`;
}
export const marque = (sens) => `<i class="sc-marque" data-sens="${sens}" role="img" aria-label="${VERS[sens]}">${sens === 'rien' ? '' : icone(FLECHE[sens])}</i>`, marqueDe = (m) => marque(MARQUE[m]);

/** La carte du score, pour qui débute et pour qui a les bases : la roue, ce qu'elle dit, et les quatre familles, qui s'ouvrent sur leurs trois signes. */
export const scoreAttendu = `<section class="carte sc-carte seule" data-score tabindex="-1" aria-label="Le score de Nord"><div class="sc-tete"><span class="sc-roue sc-g" data-vu="1"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="fond" cx="50" cy="50" r="42"/></svg></span><div class="sc-mots"><h2>Le score de Nord</h2><p class="sc-compte">Un instant, je lis ses prix.</p></div></div></section>`;
export function carteScore(d, { monde, repere, simple, exemple }) {
  const s = d.score && scoreDe(d.score.signes); if (!s) return ''; const F = direFamilles(d.score, { monde, repere });
  return `<section class="carte sc-carte" data-score tabindex="-1" aria-label="Le score de Nord"><div class="sc-tete">${roue(s)}<div class="sc-mots"><h2>Le score de Nord${exemple ? ', sur un prix d’exemple' : ''}</h2><p class="sc-grand" data-sens="${s.sens}">${s.mot}</p>${douze(s)}<p class="sc-compte">${compteDit(s)}</p></div></div><div class="sc-familles">${F.map((f) => `<details data-pt="sc-${f.id}"><summary>${marque(f.sens)}<span><b>${f.nom}</b>${esc(f.dit)}</span>${icone('bas')}</summary><ul>${f.signes.map((x) => `<li>${marqueDe(x.marque)}<span>${esc(simple ? x.simple : x.base)}</span></li>`).join('')}</ul></details>`).join('')}</div><p class="sc-avis">${AVERTIR} <button type="button" class="lien-simple" data-sc-comment aria-haspopup="dialog">Comment il se calcule</button></p></section>`;
}
/** Le score à côté d'un ticket, vu depuis le sens que l'on prépare. */
export const scoreTicket = (s, sens = 'hausse') => `<div class="sc-ticket">${roue(s, 'sc-m')}<p><b>${s.mot}</b><span>${direSens(s, sens)}</span><small>${AVERTIR_COURT} <button type="button" class="lien-simple" data-sc-voir>Pourquoi ce score</button></small></p></div>`;

/** Le même, sur une ligne, sous le bouton d'un ordre : le chiffre, et ce qu'il dit du côté choisi. */
export const scoreEnLigne = (s, sens = 'hausse') => `<p class="sc-fil">${mini(s)}<span><b>${direSens(s, sens)}</b> <small>Le score de Nord, pas un conseil.</small></span></p>`;

/** Les roues qui arrivent se remplissent, une seule fois, quand on les voit. L'état final est déjà dans la page : sans animation, rien ne manque. */
export function remplir(racine) {
  const L = $$('.sc-roue:not([data-vu])', racine); for (const r of L) r.dataset.vu = 1; if (!L.length || calme.matches) return;
  const jouer = (r) => { const v = +r.dataset.v, b = $('.sc-chiffre b', r); $('.plein', r).animate([{ strokeDasharray: '0 100' }, { strokeDasharray: `${v} 100` }], { duration: 1100, easing: 'cubic-bezier(.3,.9,.25,1)' }); compter(b, 0, v, (x) => String(Math.round(x)), 1100); };
  const o = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { o.unobserve(e.target); jouer(e.target); } }, { threshold: .35 }); for (const r of L) o.observe(r);
}

/** « Comment il se calcule » : les douze questions, ce que valent les réponses, et ce que ça ne dit pas. */
const QUESTIONS = { prix: 'Est-il plus haut que sa moyenne d’un mois ? Et que ses deux moyennes plus longues ?', tendance: 'Ses moyennes montent-elles ? Et ses semaines ? Et ses sommets ?', elan: 'Depuis deux semaines, qui l’emporte ? Et depuis un mois ?', contexte: 'Échange-t-on plus quand ça monte ? Fait-il mieux que son marché ? Où est-il dans son année ?' };
export const ouvrirComment = (ctx, s) => ctx.tiroir(`<div class="sc-comment"><h2 tabindex="-1">Comment se calcule ce score</h2><p>Je pose douze questions à ses prix passés. Chaque réponse penche vers la hausse, vers la baisse, ou ne penche pas.</p>${s ? `${douze(s)}<p class="sc-compte">Ici : ${compteDit(s)}</p>` : ''}<ul>${FAMILLES.map(([id, nom]) => `<li><b>${nom}</b><span>${QUESTIONS[id]}</span></li>`).join('')}</ul><p><b>50 :</b> autant de signes d’un côté que de l’autre. <b>100 :</b> tous du même côté. La roue se remplit par la droite quand ça penche vers la hausse, par la gauche quand ça penche vers la baisse.</p><h3>Ce que ça vaut</h3><p>${MESURE}</p><p class="sc-avis">${AVERTIR}</p></div>`, { classe: 'tiroir-score' });
