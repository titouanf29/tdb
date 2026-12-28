// Les goûts de chacun : ce qui met l'espace à son image, et dont le site se passe très bien tant que l'on n'a rien choisi.
// Un compte entre, une réponse sort : rien ici ne touche à la page. Le serveur ne garde que ces valeurs-là (api/routes/espace.py, _GOUTS).
import { brut } from './simple.js';

export const PERMIS = { page: ['marches', 'nord', 'apprendre', 'jouer'], lecons: [1, 3, 5], mise: [100, 250, 500, 1000], stop: [1, 2, 3], but: [1, 2, 3], nord: ['parle', 'calme'] };
const SANS = { page: '', lecons: 0, mise: 250, stop: 2, but: 2, nord: '' };
export const gout = (c, k) => { const v = c?.gouts?.[k]; return PERMIS[k].includes(v) ? v : SANS[k]; };
/** Ce qui revient à l'habitude ne se garde pas. */
export function gouter(c, k, v) { const g = { ...c.gouts }; if (PERMIS[k].includes(v) && v !== SANS[k]) g[k] = v; else delete g[k]; c.gouts = g; }

/* ---------- Nord ---------- */
/** Parle-t-il de lui-même ? Tant qu'on n'a rien dit : oui, sauf chez qui trade déjà. */
export const nordParle = (c) => ({ parle: true, calme: false })[gout(c, 'nord')] ?? !brut(c);

/* ---------- l'ordre proposé ---------- */
/** Le stop, plus serré ou plus large que d'habitude. En mouvements ordinaires, comme partout sur le site. */
export const stopDe = (c, base) => base * [.5, 1, 1.5][gout(c, 'stop') - 1];
/** L'objectif, en nombre de fois ce que l'on risque : autant, comme d'habitude, une fois de plus. */
export const butDe = (c, base) => [Math.min(1, base), base, base + 1][gout(c, 'but') - 1];

/* ---------- les leçons de la semaine ---------- */
const CLE = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' });
/** Le lundi de cette semaine, au jour de Paris : « 2026-12-28 ». */
export function lundi(t = Date.now()) { const d = new Date(CLE.format(t) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); }
/** Quand la leçon a été lue, si on le sait : le serveur le dit ; à défaut, la page qui vient de la voir finir (compte.luesLe). */
export const lueLe = (c, n) => { const t = c.cles?.[`serie/lecon-${n}`]?.completed_at ?? c.luesLe?.[n], d = t ? new Date(typeof t === 'number' || /Z|[+-]\d\d:?\d\d$/.test(t) ? t : t.replace(' ', 'T') + 'Z') : null; return d && !isNaN(d) ? d : null; };
/** Ce que l'on s'est promis, et ce qui est fait depuis lundi. Rien si l'on n'a rien promis. */
export function semaineDe(c, t = Date.now()) { const but = gout(c, 'lecons'), l = lundi(t); return but ? { but, faites: c.lues.filter((n) => { const d = lueLe(c, n); return d && CLE.format(d) >= l; }).length } : null; }
export const direSemaine = ({ but, faites }) => (faites >= but ? 'C’est fait pour cette semaine. Le reste est en plus.' : but - faites === 1 && faites ? 'Encore une, et c’est bon pour cette semaine.' : faites ? `${faites} leçons sur ${but} cette semaine.`.replace(/^1 leçons/, '1 leçon') : `${but} leçon${but > 1 ? 's' : ''} cette semaine, quand vous voulez.`);
/** La même chose, avec un point par leçon. Rien si l'on n'a rien promis : personne ne compte à votre place. */
export function pointsSemaine(c, t) { const s = semaineDe(c, t); return s ? `<p class="sm"><span class="sm-points" aria-hidden="true">${Array.from({ length: s.but }, (_, i) => `<i${i < s.faites ? ' class="oui"' : ''}></i>`).join('')}</span><span>${direSemaine(s)}</span></p>` : ''; }
