// Le cadran de Nord : trois zones, une aiguille. Un repère pâle dit où elle était sans la presse, l'aiguille va où elle est avec.
import { $, calme } from './commun.js';
import { CRANS } from './lecteur.js';

const P = (d, r = 88) => { const a = Math.PI * (1 - d / 180); return `${(110 + r * Math.cos(a)).toFixed(1)} ${(106 - r * Math.sin(a)).toFixed(1)}`; }, arc = (x, y) => `M${P(x)}A88 88 0 0 1 ${P(y)}`;
const ZONES = [[3, 52.5], [66, 114], [127.5, 177]].map(([x, y], i) => `<path class="z z${i}" d="${arc(x, y)}"/>`).join('');
/** de : le cran sans la presse. a : le cran avec. dit : la phrase, dessous. */
export const cadran = (de, a, dit = '') => `<figure class="pr-cadran" data-de="${de}" data-a="${a}" data-ou="${de}" style="--k:${de};--de:${de}"><svg viewBox="0 0 220 120" aria-hidden="true">${ZONES}<path class="avant" d="M110 60V34"/><g class="aiguille"><path class="n" d="M110 26L119 106H101z"/></g><circle class="moyeu" cx="110" cy="106" r="11"/></svg><figcaption aria-live="polite"><b>${CRANS[a][0]}</b>${dit ? `<span>${dit}</span>` : ''}</figcaption></figure>`;
/** L'aiguille part d'où elle était et va où elle est. */
export function animer(el, ms = 420) { const f = el?.matches?.('.pr-cadran') ? el : el && $('.pr-cadran', el); if (!f) return; const aller = () => { f.style.setProperty('--k', f.dataset.a); f.dataset.ou = f.dataset.a; f.classList.toggle('change', f.dataset.a !== f.dataset.de); }; if (calme.matches) aller(); else setTimeout(() => f.isConnected && aller(), ms); }
