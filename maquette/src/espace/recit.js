// Nord raconte : il marche sur une courbe, debout sur ce qu'il a sous les pieds, et le panneau dit ce qu'il montre. Partagé par la page d'un actif, la stratégie et les leçons.
import { $, calme, borne } from './commun.js';
import { icone } from '../cases.js';
import { nb, pct } from './compte.js';

export const DEMAIN = 'Résultat simulé sur le passé. Il ne dit pas ce qui se passera.';
export const croix = (dit = 'Fermer') => `<button type="button" class="r-fermer" data-fin aria-label="${dit}">${icone('croix')}</button>`;
export const bas = (n, total, dernier) => `<div class="r-bas"><button type="button" class="rond-clair" data-recule aria-label="Précédent"${n ? '' : ' disabled'}>${icone('retour')}</button><span class="r-rang" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i === n ? 'la' : i < n ? 'vu' : ''}"></i>`).join('')}</span>${dernier || '<button type="button" class="bouton petit" data-avance>Suivant</button>'}</div>`;
// quatre chiffres de même taille : un résultat ne se lit jamais sans le nombre d'achats et le pire creux
export const faits = (r) => { const T = (r.fin / 10000 - 1) * 100; return `<dl class="r-faits"><div><dt>Achats</dt><dd>${r.essais.length}</dd></div><div><dt>Gagnants</dt><dd>${r.gagnes}</dd></div><div><dt>Pire creux</dt><dd>−${nb(r.creux, 1)}\u202f%</dd></div><div><dt>Résultat</dt><dd class="${T >= 0 ? 'plus' : 'moins'}">${pct(T, 1)}</dd></div></dl>`; };

export function promeneur(ctx, hote, g, suivi) {
  hote.insertAdjacentHTML('beforeend', '<i class="place-nord x-pas" data-pose="debout"></i>'); const el = $('.x-pas', hote); let M = null, L = 0, H = 0, W = 0;
  const cadrer = () => { L = el.offsetWidth; H = el.offsetHeight; W = hote.clientWidth; }, ouIl = () => { const u = borne((performance.now() - M.t0) / M.duree); return M.de + (M.vers - M.de) * (M.egal ? u : u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2); };
  // le plus haut de ce que son corps recouvre : il ne cache jamais les bougies dont il parle
  const crete = (x) => { const S = g.S, p = M.trait ? S.c : S.h, e = L * .44 / g.pas(), a = borne(Math.round(x - e), 0, S.n - 1), z = borne(Math.round(x + e), 0, S.n - 1); let v = p[a]; for (let i = a; i <= z; i++) if (p[i] > v) v = p[i]; return v; };
  const marcher = () => { if (!M) return; const x = ouIl(), fin = Math.max(L * .5, Math.min(W - L * .5, (g.bord || W) - L * .4)), vise = g.ou(x, 0)[0], X = borne(vise, L * .5, fin), Y = g.ou(x, crete(x - (vise - X) / g.pas()))[1]; el.style.transform = `translate(${(X - L / 2).toFixed(1)}px,${(Math.max(H * .72, Y - 2) - H).toFixed(1)}px)`; suivi?.(borne(X, 34, W - 34)); };
  ctx.suivre(marcher);
  return {
    el, cadrer, marcher, get ici() { return M ? ouIl() : 0; },
    aller(i, duree = 900, { trait = false, egal = false } = {}) { const de = M && M.S === g.S ? ouIl() : i; M = { de, vers: i, t0: performance.now(), duree: calme.matches ? 1 : Math.max(1, duree), trait, egal, S: g.S }; },
    oublier() { M = null; }, monter() { cadrer(); marcher(); ctx.loger(el); ctx.racine.classList.add('nord-devant'); }, descendre(place) { M = null; ctx.racine.classList.remove('nord-devant'); if (place) ctx.loger(place); },
  };
}
