// L'accueil, dans le téléphone de la présentation : le même compte, le même ordre et les mêmes montants que derrière « Se connecter ».
import { icone } from './cases.js';
import { horloge } from './moment.js';
import { actif, jeton, onglets, heureParis } from './mondes.js';
import { total, valeur, gain, quantite, route, estLue, histoire, PERIODES, euros, signe, pct } from './espace/compte.js';

// ce que dit une période : la courbe, puis la phrase sous le montant
export function bilan(c, k) {
  const vals = histoire(c, k), d = vals[vals.length - 1] - vals[0];
  return { vals, sens: d < 0 ? 'baisse' : 'hausse', dit: `${icone(d < 0 ? 'baisse' : 'monte')}<b>${signe(d)}</b><span>${pct(d / vals[0] * 100)}, ${PERIODES.find((p) => p[0] === k)[2]}</span>` };
}
export function ecranAccueil(c, periode = 'j') {
  const h = heureParis(), r = route(c), i = r.findIndex((l) => !estLue(c, l.n)), geste = (ic, t, v) => `<span data-vers="${v}"><i>${icone(ic)}</i>${t}</span>`;
  return `<div class="h-bande"><div class="e-tete"><span class="e-avatar">${c.pseudo.charAt(0)}</span><span class="e-bonjour"><small>${horloge.bonjour()}</small><b>${c.pseudo}</b></span><span class="e-rond">${icone('cloche')}</span></div>
<div class="e-solde"><small>Votre portefeuille fictif</small><strong id="e-montant">${euros(total(c))}</strong><span class="e-gain" id="e-gain"></span></div>
<svg class="e-courbe" viewBox="0 0 342 108" aria-hidden="true"><defs><linearGradient id="fond-courbe" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#F5F2EA" stop-opacity=".26"/><stop offset="1" stop-color="#F5F2EA" stop-opacity="0"/></linearGradient></defs><path class="aire" id="e-aire" d="" fill="url(#fond-courbe)"/><path class="trait" id="e-trait" d="" fill="none" stroke="#F5F2EA" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/><circle class="aire" id="e-fin" r="5.500" fill="#FF6B45"/></svg>
<div class="e-periodes" id="e-periodes">${PERIODES.map(([k, t]) => `<button type="button" tabindex="-1" data-k="${k}"${k === periode ? ' class="on"' : ''}>${t}</button>`).join('')}</div>
<div class="e-actions">${geste('achat', 'Acheter', 'jouer') + geste('vente', 'Vendre', 'jouer') + geste('cloche', 'Alerte', 'strategie') + geste('regles', 'Règle', 'strategie')}</div></div>
<div class="h-feuille"><h4>Chez vous</h4>
<div class="h-route" data-vers="apprendre"><p><small>Votre parcours</small><b>Étape ${(i < 0 ? r.length - 1 : i) + 1} sur ${r.length}</b></p><ol>${r.map((l, k) => `<li class="${estLue(c, l.n) ? 'faite' : k === i ? 'ici' : ''}">${estLue(c, l.n) ? icone('coche') : k + 1}</li>`).join('')}</ol></div>
<div class="e-lignes">${c.positions.slice(0, 2).map((p) => { const a = actif(p.id), g = gain(p); return `<div>${jeton(a)}<span><b>${a.n}</b><small>${quantite(p)}</small></span><span class="e-prix"><b>${euros(valeur(p))}</b><small class="${g < 0 ? 'moins' : 'plus'}">${signe(g)}</small></span></div>`; }).join('')}</div></div>${onglets(0)}`;
}
