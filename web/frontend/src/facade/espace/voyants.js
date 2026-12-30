// Trois voyants sur l'accueil, comme sur un tableau de bord : le marché, la presse, la stratégie. On touche, Nord dit en une phrase ce qui se passe et ce que l'on peut faire.
import { icone } from '../cases.js';
import { actif, monde } from './compte.js';
import { ordinaire, maintenant, vite, SansCours } from './moteur.js';
import { active, surLui } from './strategie.js';
import { duJour, pourMoi, meilleurs, pressee, sujet, bas } from './journal.js';
import { presseAttendue } from '../donnees/presse.js';

// chaque voyant : le mot, la couleur, et ce que dit la bulle [phrase, bouton, route, mots forts, phrase courte, mots forts courts]
const LETTRES = ['Rien', 'Un titre', 'Deux titres', 'Trois titres', 'Quatre titres', 'Cinq titres'], fort = (id) => Math.abs(actif(id).v) / ordinaire(id, 'j');
function marche(c, ouverture) {
  const m = monde(c.ici), o = ouverture(m), voir = ['Voir les marchés', 'marches'], ici = `Côté ${m.cote} :`;
  if (!o.oui) return ['Fermé', '', [`Côté ${m.cote}, c’est fermé. Rien ne presse.`, ...voir, o.dit.replace(/^Fermé, /, '').replace(/^./, (x) => x.toUpperCase()), ici, 'C’est fermé']];
  const l = m.actifs.filter((id) => actif(id).v !== null).sort((x, y) => fort(y) - fort(x)), a = actif(l[0]); if (!a) return PATIENCE;
  if (l.slice(0, 3).reduce((s, id) => s + fort(id), 0) / Math.min(3, l.length) > 1.15) return ['Agité', 'voir', [`Côté ${m.cote}, ça bouge plus que d’habitude.`, 'Voir pourquoi', `actif/${a.id}`, `Surtout ${bas(a)}`, 'Ça bouge plus :', sujet(a)]];
  return ['Calme', 'calme', [`Côté ${m.cote}, les prix bougent comme d’habitude.`, ...voir, 'Tout est calme', ici]];
}
const court = (t) => (t.length > 84 ? t.slice(0, 82).replace(/\s+\S*$/, '') + '…' : t);
function presse(c) {
  if (c.vrai && presseAttendue()) return ['Un instant', '', ['Je lis les titres du jour, et je vous dis.', 'Voir la presse', 'presse', '', 'Je lis les titres du jour.']]; if (c.vrai && !duJour(c).length) return ['Pas reçue', '', ['Les journaux ne répondent pas. Je n’invente rien.', 'Réessayer', 'presse', '', 'Les journaux ne répondent pas.']];
  const l = pourMoi(c), n = l.length, ex = c.vrai ? '' : ' (exemple)'; if (!n) return ['Rien', 'calme', ['Aucun titre ne vous concerne aujourd’hui.', 'Voir les écartés', 'presse', 'On peut souffler', 'Rien pour vous.']];
  const p = c.positions.find((x) => (x.sens === 'SHORT' ? -1 : 1) * pressee(l, x.id) <= -2); if (p) return ['Prudence', 'prudence', [p.sens === 'SHORT' ? 'Une bonne nouvelle joue contre votre vente à découvert.' : 'Une nouvelle pèse sur ce que vous avez.', 'Comprendre', 'presse', sujet(actif(p.id)), p.sens === 'SHORT' ? 'Une bonne nouvelle, contre vous :' : 'Une nouvelle pèse :']];
  const tete = meilleurs(c, 1)[0], un = court(tete.t) + (tete.source ? ` (${tete.source})` : ''); return [`${n} à lire`, 'voir', [n > 1 ? `${LETTRES[n] || `${n} titres`} pour vous, dont celui-ci${ex} :` : `Un titre pour vous${ex} :`, 'Lire avec Nord', 'presse', un, c.vrai ? 'À lire :' : 'Titres d’exemple :', `${n} pour vous`]];
}
function strategie(c) {
  const s = active(c); if (!s) return ['À créer', 'voir', ['Pas encore de stratégie. Cinq questions, et elle existe.', 'On y va', 'regles', '', 'Cinq questions, et elle existe.']];
  if (vite(s.bougie)) return ['S’exercer', 'voir', ['À ce rythme, vos règles servent à s’entraîner.', 'Rejouer une séance', `seance/${s.actifs[0]}`, 'Une séance passée ?', 'Pour s’entraîner :', 'Une séance ?']];
  if (!c.regleOn) return ['En pause', '', ['Votre stratégie est en pause. Je ne surveille rien.', 'La voir', 'regles', '', 'Votre stratégie est en pause.']];
  const id = s.actifs.find((x) => maintenant(surLui(s, x), x).ok); if (id) return ['À regarder', 'voir', ['Vos règles sont réunies. C’est un constat, pas une consigne.', 'Regarder', `actif/${id}`, sujet(actif(id)), 'Règles réunies :']];
  return ['En veille', 'calme', ['Vos règles ne sont pas réunies.', 'La voir', 'regles', 'Rien à faire, on attend', 'Règles pas réunies :', 'On attend']];
}
// Chez soi, un voyant qui n'a pas encore ses cours le dit, et se tait. Il lui faut un an de bougies pour savoir ce qui est ordinaire.
const PATIENCE = ['Un instant', '', ['Je regarde les derniers cours, et je vous dis.', 'Voir les marchés', 'marches', '', 'Je regarde les derniers cours.']], sur = (f) => { try { return f(); } catch (e) { if (e instanceof SansCours) return PATIENCE; throw e; } };
export const besoinsDes = (c) => { const s = active(c); return [...monde(c.ici).actifs.map((id) => [id, 'a']), ...(s && c.regleOn && !vite(s.bougie) ? s.actifs.map((id) => [id, 'j']) : [])]; };
/** [{ id, nom, etat, classe, icone, dit }] */
export const voyants = (c, ouverture) => [['marche', 'Marché', 'courbe', sur(() => marche(c, ouverture))], ['presse', 'Presse', 'presse', sur(() => presse(c))], ['strategie', 'Stratégie', 'regles', sur(() => strategie(c))]].map(([id, nom, i, [etat, classe, dit]]) => ({ id, nom, etat, classe, icone: i, dit }));
export const tableau = (l) => l.map((v) => `<button type="button" data-voyant="${v.id}" class="${v.classe ? 'v-' + v.classe : ''}" aria-pressed="false" aria-label="${v.nom} : ${v.etat.toLowerCase()}. Nord explique"><i>${icone(v.icone)}</i><small>${v.nom}</small><b>${v.etat}</b></button>`).join('');
