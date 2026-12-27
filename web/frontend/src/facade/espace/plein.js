// Un morceau de l'écran en grand : il prend toute la page, et le navigateur cède sa fenêtre quand il sait le faire. L'iPhone ne sait pas : la page suffit.
// Échap, la touche Retour et le bouton en sortent. Pendant ce temps, le reste ne répond plus, ni au clavier, ni au lecteur d'écran.
import { $ } from './commun.js';

const html = document.documentElement, natif = () => document.fullscreenElement || document.webkitFullscreenElement || null;
// un navigateur peut refuser : la page seule, en grand, montre la même chose
const essayer = (o, ...noms) => { const f = noms.map((n) => o[n]).find(Boolean); try { f?.call(o)?.catch?.(() => {}); } catch { /* tant pis */ } };

/** bloc : ce qui grandit ; change(oui) : après chaque passage. Rend { la, basculer(), sortir(), fermer() }. */
export function enGrand(bloc, ctx, change = () => {}) {
  let la = false, vu = false, tus = [], y = 0; const fil = new AbortController(), S = { signal: fil.signal };
  function entrer() {
    la = true; vu = false; y = scrollY; bloc.classList.add('en-grand'); ctx.racine.classList.add('sous-grand');
    for (let x = bloc; x !== ctx.racine && x.parentNode; x = x.parentNode) for (const v of x.parentNode.children) if (v !== x && !v.inert && !v.matches('dialog,#e-bref,#e-annonce')) { v.inert = true; tus.push(v); }
    ctx.passer(sortir); essayer(html, 'requestFullscreen', 'webkitRequestFullscreen'); change(true);
  }
  function ranger() { la = false; bloc.classList.remove('en-grand'); ctx.racine.classList.remove('sous-grand'); for (const v of tus) v.inert = false; tus = []; if (natif()) essayer(document, 'exitFullscreen', 'webkitExitFullscreen'); }
  function sortir() { if (!la) return; ranger(); ctx.passer(null); scrollTo({ top: y, behavior: 'instant' }); change(false); }
  // le navigateur rend la fenêtre (Échap, un geste) : le graphique reprend sa place
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!la) return; if (natif()) vu = true; else if (vu) sortir(); }, S);
  addEventListener('keydown', (e) => { if (la && e.key === 'Escape' && !e.defaultPrevented && !$('dialog[open]')) { e.preventDefault(); sortir(); } }, S);
  return { get la() { return la; }, basculer: () => (la ? sortir() : entrer()), sortir, fermer() { fil.abort(); if (la) ranger(); } };
}
