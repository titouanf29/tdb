// ranger.js : au téléphone, ranger son accueil tient dans un panneau. Une ligne par bloc : on la monte, on la descend, on l'allume ou on l'éteint.
import { $, $$, esc, poser, calme, glisser } from './commun.js';
import { icone } from '../cases.js';

/** noms : (id) => le nom du bloc ; tous : les blocs de ce profil. L'accueil se redessine quand le panneau se ferme. */
export function rangerAuDoigt(ctx, noms, tous) {
  const c = ctx.c, avant = c.blocs.join(); let ordre = [...c.blocs.filter((id) => tous.includes(id)), ...tous.filter((id) => !c.blocs.includes(id))];
  const allume = (id) => c.blocs.includes(id), ligne = (id) => { const n = esc(noms(id)); return `<li data-rang="${id}"><b>${n}</b><button type="button" class="rond-clair" data-haut aria-label="Monter ${n}">${icone('fleche')}</button><button type="button" class="rond-clair" data-bas aria-label="Descendre ${n}">${icone('fleche')}</button><label class="bascule"><input type="checkbox" role="switch" aria-label="Afficher ${n}"${allume(id) ? ' checked' : ''}><i></i></label></li>`; };
  const garder = () => { c.blocs = ordre.filter((id) => choisis.has(id)); ctx.garder(); }, choisis = new Set(c.blocs), rayon = (z) => $$('li', z).forEach((li, i, l) => { li.classList.toggle('eteint', !choisis.has(li.dataset.rang)); $('[data-haut]', li).disabled = !i; $('[data-bas]', li).disabled = i === l.length - 1; });
  ctx.tiroir(`<h2 tabindex="-1">Personnaliser mon accueil</h2><p>Montez ce qui compte pour vous, éteignez le reste.</p><ul class="rg-blocs"></ul><button type="button" class="bouton plein-large" data-fini>Terminé</button>`, {
    monter(d, clore) {
      const z = $('.rg-blocs', d); poser(z, ordre.map(ligne).join('')); rayon(z);
      z.addEventListener('change', (e) => { const id = e.target.closest('[data-rang]').dataset.rang; if (e.target.checked) choisis.add(id); else choisis.delete(id); garder(); rayon(z); });
      d.addEventListener('click', (e) => {
        if (e.target.closest('[data-fini]')) { clore(); return; } const b = e.target.closest('[data-haut],[data-bas]'); if (!b) return; const li = b.closest('li'), k = 'haut' in b.dataset ? -1 : 1, i = ordre.indexOf(li.dataset.rang), j = i + k; if (j < 0 || j >= ordre.length) return;
        [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; glisser($$('li', z), () => { if (k < 0) li.previousElementSibling.before(li); else li.nextElementSibling.after(li); }, calme.matches ? 0 : 260); garder(); rayon(z); (b.disabled ? $(k < 0 ? '[data-bas]' : '[data-haut]', li) : b).focus({ preventScroll: true }); li.scrollIntoView({ block: 'nearest' }); ctx.annoncer(`${noms(li.dataset.rang)} : place ${j + 1} sur ${ordre.length}.`);
      });
    },
    fermeture: () => { if (c.blocs.join() === avant) return; ctx.rafraichir(); ctx.dire('Votre accueil est rangé. Il vous attendra comme ça.'); },
  });
}
