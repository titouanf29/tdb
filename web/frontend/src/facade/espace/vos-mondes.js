// Vos mondes : une ligne chacun, un interrupteur. Le même geste sur l'accueil et dans « Mon espace ».
import { $, esc, typo } from './commun.js';
import { icone } from '../cases.js';
import { MONDES, monde } from './compte.js';
import { horaireDe } from './heures.js';

const dit = (c, m) => (c.mondes.length === 1 && c.mondes[0] === m.id ? 'Gardez-en au moins un.' : c.ici === m.id ? 'Votre accueil s’ouvre ici.' : c.mondes.includes(m.id) ? 'Dans vos marchés.' : horaireDe(m) + '.');
export const lignesMondes = (c, aller) => MONDES.map((m) => { const oui = c.mondes.includes(m.id); return `<li class="${oui ? 'oui' : ''}" style="--c:${m.couleur};--cc:${m.clair}"><i>${icone(m.id)}</i><span><b>${m.nom}</b><small>${dit(c, m)}</small></span>${aller ? `<button type="button" class="lien-simple" data-ici="${m.id}"${oui && c.ici !== m.id ? '' : ' hidden'}>Ouvrir ici</button>` : ''}<label class="bascule"><input type="checkbox" data-monde-oui="${m.id}"${oui ? ' checked' : ''}${oui && c.mondes.length === 1 ? ' disabled' : ''} aria-label="${esc(m.nom)}"><i></i></label></li>`; }).join('');
// on retouche les lignes sans les refaire : l'interrupteur glisse jusqu'au bout
export const majMondes = (ul, c) => [...ul.children].forEach((li, i) => { const m = MONDES[i], oui = c.mondes.includes(m.id), x = $('input', li), b = $('[data-ici]', li); li.classList.toggle('oui', oui); $('small', li).textContent = typo(dit(c, m)); x.checked = oui; x.disabled = oui && c.mondes.length === 1; if (b) b.hidden = !oui || c.ici === m.id; });
// allumer ou éteindre un monde ; si l'on éteint celui où l'on est, l'accueil passe au premier qui reste
export function basculerMonde(ctx, id, oui, el) {
  const c = ctx.c; if (oui) { if (!c.mondes.includes(id)) c.mondes.push(id); ctx.mot(monde(id).mot); } else { if (c.mondes.length < 2) return; c.mondes = c.mondes.filter((x) => x !== id); if (c.ici === id) ctx.changerMonde(c.mondes[0], el); } ctx.garder(); ctx.humeur(oui ? 'joie' : 'calme');
}
export function ouvrirMondes(ctx) {
  const c = ctx.c, avant = c.mondes.join() + c.ici; let neuf = null;
  ctx.tiroir(`<h2 tabindex="-1">Vos marchés</h2><p>Allumez ceux qui vous parlent : vos leçons suivent. Vos actualités, elles, suivent vos actifs.</p><ul class="mes-mondes">${lignesMondes(c)}</ul><button type="button" class="bouton plein-large" data-ok><span>C’est bon</span></button>`, {
    monter: (d, clore) => {
      const l = $('.mes-mondes', d), ok = $('[data-ok]', d);
      l.addEventListener('change', (e) => { const i = e.target, id = i.dataset.mondeOui; if (!id) return; basculerMonde(ctx, id, i.checked, i.closest('label')); neuf = i.checked ? id : neuf === id ? null : neuf; majMondes(l, c); $('span', ok).textContent = neuf ? `Ouvrir ${monde(neuf).nom}` : 'C’est bon'; });
      ok.addEventListener('click', () => { if (neuf) ctx.changerMonde(neuf, ok); clore(); });
    },
    fermeture: () => { if (c.mondes.join() + c.ici !== avant && $('.fe-accueil:not(.part)', ctx.racine)) ctx.rafraichir(); },
  });
}
