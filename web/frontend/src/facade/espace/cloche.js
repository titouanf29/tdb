// La cloche de l'en-tête : une pastille quand il y a du neuf, et un panneau qui le montre. Chez soi seulement.
// Elle porte aussi ce qui se relit en silence pendant que la page vit : les avis toutes les minutes, l'état du site toutes les deux.
import { $, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { avis, courrier } from '../donnees/avis.js';
import { appeler } from '../donnees/reseau.js';
import { epure, brut } from './simple.js';
import { depuis, bref, hrefDe, ouvrirLien, feliciter, relireAdresse, redireAppareil } from './avis.js';

const TOUR = 6e4, MARCHE = ['price_alert', 'position_closed', 'contrat', 'strategie', 'nimbo', 'macro', 'rappel_annonce', 'matin', 'bilan', 'journal'];
// une réponse de l'équipe se dit toujours, même si la personne a coupé cette catégorie d'avis
const reponse = () => (courrier.nonLus && !(avis.liste || []).some((n) => n.type === 'ticket_reply' && !n.lu) ? { id: 'e', ids: [], type: 'courrier', cle: '', titre: 'L’équipe vous a écrit', texte: '', lien: '/espace/equipe', lu: false, t: 0 } : null);
const combien = () => avis.nonLus + (reponse() ? 1 : 0), neuf = (n) => (n.type === 'ticket_reply' && n.neufs > 1 ? `, ${n.neufs} messages` : '');

export function creerCloche(ctx, b) {
  let compteur = 0, dernier = 0, enVol = null, ouverte = null, suivi = 0; const vit = () => !!ctx.c?.vrai && !ctx.racine.hidden;
  const peindre = () => { if (!vit()) return; const n = combien(), p = $('.cl-n', b), t = n > 99 ? '99+' : String(n); b.setAttribute('aria-label', n ? `Vos avis : ${n} non lu${n > 1 ? 's' : ''}` : 'Vos avis'); if (p.textContent !== t) p.textContent = t; p.hidden = !n; };
  avis.ecouter(peindre);

  // Un tour de garde. muet : l'appareil vient de le dire lui-même, on ne le répète pas dans la page.
  function tour(muet) {
    if (!vit() || document.hidden || enVol) return enVol; dernier = Date.now(); const c = ctx.c;
    return enVol = avis.relire().then((neufs) => { if (ctx.c !== c || !vit()) return; peindre(); if (neufs.some((n) => n.type === 'ticket_reply')) courrier.relire().catch(() => {}); if (neufs.some((n) => ['position_closed', 'contrat'].includes(n.type))) ctx.revoir(0); if (!muet) annoncer(neufs.filter((n) => n.type !== 'position_closed')); }, (e) => { if (e.code === 'suspendu') ctx.suspendre(e); }).finally(() => { enVol = null; });
  }
  // une vente faite par un stop a déjà sa phrase (ctx.annoncerVentes) : ici, le reste
  function annoncer(l) {
    if (!l.length || ouverte || document.querySelector('dialog[open]')) return; const [n] = l; if (l.length > 1) { ctx.dire(`${l.length} nouveaux avis.`, ['Voir', ouvrir]); return; }
    if (n.type === 'ticket_reply' && ctx.racine.dataset.ecran === 'equipe') return; ctx.dire(n.titre + '.', n.lien ? ['Voir', () => { avis.lire(n); ouvrirLien(ctx, n.lien, n); }] : undefined);
  }
  const veiller = () => { if (!vit() || document.hidden) return; compteur++; tour(); feliciter(ctx); if (compteur % 2 === 0) appeler('/api/status', { attente: 8000 }).then((s) => { if (s.maintenance && !s.is_admin) location.assign('/maintenance'); }, () => {}); };
  setInterval(veiller, TOUR); document.addEventListener('visibilitychange', () => { if (document.hidden || !vit()) return; if (Date.now() - dernier > 5000) tour(); relireAdresse(ctx).catch(() => {}); });
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'tdb-notification') tour(true); });
  b.addEventListener('click', () => ouvrir());

  /* ---------- le panneau ---------- */
  function ligne(n, c) {
    const h = n.lien && hrefDe(n.lien, n), sorte = h ? 'a' : 'button', quand = n.t ? `<small>${brut(c) ? bref(n.t) : depuis(n.t)}</small>` : '';
    return `<li class="${n.lu ? '' : 'neuf'}"><${sorte} class="av-l" ${h ? `href="${esc(h)}"` : 'type="button"'} data-avis="${n.id}">${n.lu ? '' : '<i class="av-point"></i><span class="invisible">Non lu. </span>'}<span class="av-t"><b>${esc(n.titre)}${neuf(n)}</b>${n.texte ? `<span>${esc(n.texte)}</span>` : ''}</span>${quand}</${sorte}>${epure(c) || !n.ids.length ? '' : `<button type="button" class="av-x" data-oter="${n.id}" aria-label="Effacer : ${esc(n.titre)}">${icone('croix')}</button>`}</li>`;
  }
  const mot = (x) => `<li class="neuf av-mot"><div class="av-l"><i class="av-point"></i><span class="av-t"><b>${esc(x.titre)}</b><span>${esc(x.texte)}</span></span><small>${x.sorte === 'nouveaute' ? 'Du neuf sur le site' : 'Un mot de l’équipe'}</small></div><button type="button" class="av-x" data-mot="${x.cle}" aria-label="C’est lu : ${esc(x.titre)}">${icone('coche')}</button></li>`;
  function corps(c, vue) {
    const l = avis.liste, r = reponse(); if (!l) return avis.rate ? '<p class="av-vide">Vos avis ne sont pas arrivés.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button>' : '<div class="av-attend" aria-hidden="true"><i></i><i></i><i></i></div>';
    const tous = [...(r ? [r] : []), ...l], mots = avis.mots.map(mot).join('');
    if (!tous.length && !mots) return `<p class="av-vide">${brut(c) ? 'Aucun avis.' : 'Rien de neuf. Un prix que vous surveillez, un stop qui vend, une réponse de l’équipe : ce sera ici.'}</p>`;
    if (epure(c)) { const k = vue.tout ? tous.length : Math.max(4, Math.min(6, tous.filter((n) => !n.lu).length)); return `<ul class="av">${mots}${tous.slice(0, k).map((n) => ligne(n, c)).join('')}</ul>${tous.length > k ? '<button type="button" class="lien-simple" data-tout>Voir les plus anciens</button>' : ''}`; }
    if (brut(c)) { const f = tous.filter((n) => !vue.tri || (vue.tri === 'marche') === MARCHE.includes(n.type)), t = [['', 'Tout'], ['marche', 'Marché'], ['compte', 'Compte']]; return `${tous.length > 5 ? `<div class="seg av-tri" role="group" aria-label="Filtrer">${t.map(([k, x]) => `<button type="button" data-tri="${k}" aria-pressed="${vue.tri === k}">${x}</button>`).join('')}</div>` : ''}<ul class="av serre">${vue.tri === 'marche' ? '' : mots}${f.map((n) => ligne(n, c)).join('') || '<li class="av-vide">Rien dans ce filtre.</li>'}</ul>`; }
    const neufs = tous.filter((n) => !n.lu), lus = tous.filter((n) => n.lu); return `${mots || neufs.length ? `<ul class="av">${mots}${neufs.map((n) => ligne(n, c)).join('')}</ul>` : ''}${lus.length ? `${mots || neufs.length ? '<h3>Déjà lus</h3>' : ''}<ul class="av">${lus.map((n) => ligne(n, c)).join('')}</ul>` : ''}`;
  }
  const gestes = (c) => { const n = combien(), lus = (avis.liste || []).some((x) => x.lu); return `${n && avis.liste ? '<button type="button" class="lien-simple" data-lire>Tout marquer comme lu</button>' : ''}${!epure(c) && lus ? '<button type="button" class="lien-simple" data-vider>Effacer les lus</button>' : ''}`; };
  function ouvrir() {
    if (ouverte || !vit()) return; const c = ctx.c, vue = { tout: false, tri: '' }; let fini = null;
    ctx.tiroir(`<h2 tabindex="-1">${epure(c) ? 'Quoi de neuf ?' : 'Vos avis'}</h2><div class="av-gestes"></div><div class="av-zone" aria-live="polite"></div><div class="av-pied"><button type="button" class="bouton encre petit" data-va="equipe">${icone('bulle')}<span>Écrire à l’équipe</span></button><button type="button" class="lien-simple" data-va="moi/avis">${brut(c) ? 'Réglages' : 'Choisir ce que je reçois'}</button></div>`, {
      classe: 'tiroir-avis', monter(d) {
        ouverte = d; const zone = $('.av-zone', d), g = $('.av-gestes', d); let vieux = '';
        const montrer = () => { const h = corps(c, vue); if (h === vieux) { return; } vieux = h; const a = document.activeElement, k = zone.contains(a) && (a.dataset.avis || a.dataset.oter), v = $('.tiroir-dedans', d), y = v.scrollTop; poser(zone, h); poser(g, gestes(c)); v.scrollTop = y; if (k) ($(`[data-avis="${k}"]`, zone) || $('.av-l', zone) || $('h2', d)).focus({ preventScroll: true }); else if (a && !a.isConnected) $('h2', d).focus({ preventScroll: true }); };
        const cesser = avis.ecouter(montrer), heures = setInterval(() => { vieux = ''; if (!zone.contains(document.activeElement)) montrer(); }, 6e4); montrer(); poser(g, gestes(c)); tour(true); if (courrier.nonLus && !courrier.fils) courrier.relire().catch(() => {});
        const celui = (id) => (id === 'e' ? reponse() : (avis.liste || []).find((n) => String(n.id) === id));
        d.addEventListener('click', (e) => {
          const l = e.target.closest('[data-avis]'), x = e.target.closest('button'); if (l) { const n = celui(l.dataset.avis); if (!n) return; if (n.ids.length) avis.lire(n); if (e.metaKey || e.ctrlKey || e.shiftKey || !n.lien) return; e.preventDefault(); e.stopPropagation(); ouvrirLien(ctx, n.lien, n); return; } if (!x) return; const v = x.dataset;
          if (v.oter) { const n = celui(v.oter); if (n) avis.effacer(n); } else if (v.mot) { const m = avis.mots.find((y) => y.cle === v.mot); if (m) avis.masquer(m); } else if ('lire' in v) { avis.toutLire(); for (const f of courrier.fils || []) courrier.lire(f); $('h2', d).focus({ preventScroll: true }); } else if ('vider' in v) avis.effacerLus(); else if ('tout' in v) { vue.tout = true; montrer(); } else if ('tri' in v) { vue.tri = v.tri; montrer(); $(`[data-tri="${v.tri}"]`, d)?.focus({ preventScroll: true }); } else if ('encore' in v) tour(true); else if (v.va) ctx.aller(v.va);
        });
        fini = () => { cesser(); clearInterval(heures); ouverte = null; peindre(); }; return fini;
      },
    });
  }
  return {
    ouvrir, peindre,
    /** Un compte vient d'entrer : la pastille tout de suite, le détail quand la page a fini de s'installer. */
    suivre() { peindre(); if (!ctx.c?.vrai || Date.now() - dernier < 5000) return; clearTimeout(suivi); suivi = setTimeout(() => { tour(true); feliciter(ctx); redireAppareil(); relireAdresse(ctx).catch(() => {}); }, 1800); },
  };
}
