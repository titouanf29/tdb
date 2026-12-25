// Nord, côté serveur : une question part seulement quand rien, dans la page, n'y répond. Rien n'est gardé ici.
import { appeler } from './reseau.js';

let muet = 0; // il n'a pas répondu : on ne le refait pas attendre à chaque question
/** tours : les échanges d'avant, [{ role : 'moi' | 'nord', texte }]. Rend { texte, liens, source, reste, ecrite }, ou null quand il ne répond pas. */
export async function questionner(question, ecran = 'nord', tours = []) {
  if (Date.now() < muet) return null;
  try {
    const r = await appeler('/api/nord/question', { methode: 'POST', corps: { question: question.slice(0, 400), ecran, historique: tours.slice(-6).map((t) => ({ role: t.role, texte: t.texte.slice(0, 1200) })) }, attente: 30000 });
    if (r.source === 'indisponible' || !r.reponse) { muet = Date.now() + 6e4; return null; }
    return { texte: r.reponse, liens: (r.liens || []).map((l) => [l.libelle, '#/' + l.vers]), source: r.source, reste: r.reste, ecrite: !!r.ecrite };
  } catch (e) { if (e.statut !== 422) muet = Date.now() + (e.statut === 429 ? 3e4 : 6e4); return null; }
}
/** Ce que ses ventes ont donné depuis le début, toutes ou celles d'un actif : { ventes, gagnantes, gain (frais déduits), frais }. Null quand le serveur ne répond pas. */
export const lireBilan = (symbole = '') => appeler('/api/nord/bilan' + (symbole ? '?actif=' + encodeURIComponent(symbole) : ''), { attente: 8000 }).catch(() => null);
/** Ce qu'il reste de questions, dit seulement quand cela compte. */
export const resteDit = (n) => (n > 3 || n === undefined || n === null ? '' : n > 0 ? `Il vous reste ${n} question${n > 1 ? 's' : ''} libre${n > 1 ? 's' : ''} aujourd’hui.` : 'C’était la dernière question libre du jour. Les mots, les prix et vos lignes, je continue d’y répondre.');
