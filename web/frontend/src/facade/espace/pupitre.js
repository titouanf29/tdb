// Nord, pour qui trade déjà : un champ, des commandes courtes, des chiffres. La dernière réponse est en haut ; flèche haut rappelle ce que l'on a tapé.
import { $, $$, esc, poser, typo, calme, survol } from './commun.js';
import { icone } from '../cases.js';
import { actif } from './compte.js';
import { monde } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { enDanger } from '../nord.js';
import { chercher } from './recherche.js';
import { poserAlerte } from './marches.js';
import { vendreActif } from './vendre.js';
import { changerSorties } from './sorties.js';

let recits = [], tapes = [], ou = 0, brouillon = '', tours = [], aQui = '', enCours = null, moi = null; // en mémoire seulement : fermer la page efface tout
const MAX = 24, cle = (c) => (c.vrai ? c.email || c.pseudo : 'exemple');
// le nom le plus court qui désigne un actif : celui que l'on taperait
const court = (a) => ({ or: 'or', argent: 'argent', petrole: 'petrole' })[a.id] || symboleDe(a.id).replace(/(-USD|=[FX]|\.[A-Z]+)$/, '').replace(/^\^FCHI$/, 'cac').replace(/^\^GSPC$/, 'sp500').replace(/^\^/, '').toLowerCase();
const nombre = (a, v) => String(+v.toFixed(a.dec)).replace('.', ','), pres = (a, k) => { const v = a.prix * (1 + k / 100), p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return nombre(a, v >= 100 ? Math.round(v / p) * p : v); };
const siens = (c) => { const l = [...c.positions.map((p) => actif(p.id)), ...c.suivis.map(actif), ...monde(c.ici).actifs.map(actif)].filter(Boolean); return [...new Set(l)]; };
// à comparer : deux actifs du même marché, sinon les chiffres ne se répondent pas
const deux = (c) => { const [a, ...l] = siens(c), freres = actif(a.id) && monde(a.monde)?.actifs.map(actif) || []; return [a, l.find((x) => x.monde === a.monde) || freres.find((x) => x !== a) || l[0]]; };
/** Des commandes toutes prêtes, avec ses actifs et les prix du moment. fait : se lance d'un toucher ; sinon, elle s'écrit dans le champ, à relire. */
function amorces(c) {
  const [a, b] = deux(c), n = c.positions.find((p) => !p.stop && p.simple !== false), s = n && actif(n.id), l = [];
  if (c.positions.length) l.push(['positions', 1]); if (s && s.prix) l.push([`stop ${court(s)} ${pres(s, -5)}`, 0]); l.push([court(a), 1]); if (b) l.push([`comparer ${court(a)} ${court(b)}`, 1]); if (a.prix) l.push([`alerte ${court(a)} ${pres(a, -3)}`, 0]); if (c.alertes.length) l.push(['alertes', 1]); l.push(['aide', 1]); return l;
}
const LISTE = (c) => { const [a, b] = deux(c), p = c.positions.find((x) => x.simple !== false), h = p ? actif(p.id) : a, x = (y, k) => (y.prix ? ' ' + pres(y, k) : ''); return [[court(a), 'Fiche : prix, RSI, ATR, moyennes, extrêmes d’un an'], [`comparer ${court(a)} ${court(b)}`, 'Deux à quatre actifs, côte à côte'], [`alerte ${court(a)}${x(a, -3)}`, 'Pose l’alerte ; un écart passe aussi, « -3 % »'], [`stop ${court(h)}${x(h, -5)}`, 'Déplace le stop d’une position ; « aucun » le retire'], [`objectif ${court(h)}${x(h, 10)}`, 'De même pour l’objectif'], [`achat ${court(b)}`, 'Ouvre l’ordre, à valider'], [`vendre ${court(h)}`, 'Ouvre la vente, à valider'], ['positions', 'Vos lignes, avec le résultat au stop'], ['pnl', 'Depuis le début : latent, réalisé, frais ; « pnl du jour » aussi'], ['alertes', 'Vos alertes, de la plus proche à la plus loin'], ['suivis', 'Votre liste, triable'], [`suivre ${court(b)}`, 'Ajoute à la liste'], ['facteur de profit', 'Un terme, en deux lignes']]; };
const memento = (c) => `<table class="pu-cmd"><caption class="invisible">Les commandes de Nord</caption><thead class="invisible"><tr><th scope="col">Commande</th><th scope="col">Effet</th></tr></thead><tbody>${LISTE(c).map(([t, d]) => `<tr><th scope="row"><button type="button" data-ecrire="${esc(t)}">${esc(t)}</button></th><td>${d}</td></tr>`).join('')}</tbody></table>`;
const heure = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');

const dessiner = (ctx) => { const f = $('.ecran-feuille:not(.part) .pu-fil', ctx.racine); if (!f) return; if (!recits.length) { poser(f, `<section class="pu-vide"><h2>Commandes</h2>${memento(ctx.c)}<p class="doux">Une phrase marche aussi. Rien ne s’achète ni ne se vend sans votre validation.</p></section>`); return; } f.replaceChildren(...recits.map((r) => r.el)); };
const ICI = { '#monde': 'moi', '#strategie': 'regles', '#jouer': 'jouer', '#/connexion': 'accueil', '#/inscription': 'inscription' };
function bouton(nom, lien, ctx) { const f = typeof lien === 'function', e = document.createElement(f ? 'button' : 'a'); e.textContent = typo(nom); if (f) { e.type = 'button'; e.addEventListener('click', () => lien(e)); } else if (lien[0] === '#') { e.href = '#'; e.addEventListener('click', (v) => { v.preventDefault(); v.stopPropagation(); if (lien === '#/chercher') chercher(ctx); else ctx.aller(ICI[lien] || lien.replace(/^#\/?/, '')); }); } else e.href = lien; return e; }

export const pupitre = {
  bande: (c) => `<div class="pu-haut"><h1 tabindex="-1">Nord</h1><div class="causer-e pu-boite"><form class="demande"><input type="text" name="question" maxlength="400" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" aria-label="Commande ou question" aria-describedby="pu-aide" placeholder="or, alerte btc 50000, RSI"><button type="submit" class="envoi" aria-label="Exécuter">${icone('envoyer')}</button></form><p class="invisible" id="pu-aide">Un actif, une commande ou une question. Flèche haut rappelle la précédente.</p><div class="idees pu-amorces" role="group" aria-label="Commandes prêtes">${amorces(c).map(([t, fait]) => `<button type="button" data-${fait ? 'lancer' : 'ecrire'}="${esc(t)}">${esc(t)}</button>`).join('')}</div><p class="invisible" role="status" aria-live="polite"></p></div></div><i class="place-nord" data-pose="derriere" data-ry="-.14"></i>`,
  feuille: () => '<div class="pu-fil"></div>',
  executer(ctx, t) { return moi?.(t); },
  monter(z, ctx, question, repondre, liensIci) {
    const c = ctx.c, champ = $('.demande input', z), form = $('form', z), dit = $('[role="status"]', z); if (aQui !== cle(c)) { recits = []; tapes = []; tours = []; aQui = cle(c); } ou = tapes.length; let vivant = true;
    const ecrire = (t) => { champ.value = t; champ.focus({ preventScroll: true }); champ.setSelectionRange(t.length, t.length); if (scrollY > z.offsetHeight * .6) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); };
    async function lancer(t) {
      t = (t || '').trim().slice(0, 400); if (!t || enCours) return; if (tapes[tapes.length - 1] !== t) tapes.push(t); if (tapes.length > 60) tapes.shift(); ou = tapes.length; brouillon = ''; champ.value = ''; const premier = !recits.length;
      const el = document.createElement('article'); el.className = 'pu-rep pu-attend'; poser(el, `<header><h2>${esc(t)}</h2><time>${heure()}</time></header><p class="lui" role="presentation">…</p>`); const r = { el, t }; enCours = r; form.classList.add('occupe'); recits.unshift(r); recits.length = Math.min(recits.length, MAX); dessiner(ctx); dit.textContent = 'Un instant…'; ctx.humeur('cherche', 1, 1.6); if (premier) ctx.signaler?.('nord');
      const p = $('.lui', el), grave = enDanger(t); let rep; try { rep = grave ? { dit: grave, liens: [] } : await repondre(t, tours.slice(-6)); } catch { rep = { dit: 'La réponse n’est pas arrivée. Réessayez.', liens: [['Réessayer', () => lancer(t)]] }; }
      enCours = null; form.classList.remove('occupe'); el.classList.remove('pu-attend'); if (grave) { el.classList.add('grave'); ctx.humeur('doux'); }
      if (rep.geste === 'effacer') { recits = []; tours = []; dessiner(ctx); dit.textContent = 'Effacé.'; return; }
      if (rep.geste === 'aide') { p.remove(); const d = document.createElement('div'); poser(d, memento(ctx.c)); el.append(d); dit.textContent = 'Les commandes.'; return; }
      p.textContent = typo(rep.dit); if (rep.nu) p.classList.add('invisible'); if (rep.terme) poser(p, (rep.termes || [rep.dit]).map((t) => { const [n, ...s] = t.split('. '); return `<b>${esc(n)}.</b> ${esc(s.join('. '))}`; }).join('<br>')); if (rep.apres) { const d = document.createElement('div'); d.className = 'pu-corps'; el.append(d); rep.apres(d); if (vivant) ctx.surveiller?.(); }
      const l = (rep.liens || []).slice(0, 3); if (l.length) { const s = document.createElement('div'); s.className = 'pu-suites'; for (const x of l) { const [nom, lien] = typeof x[1] === 'function' ? x : liensIci(x); s.append(bouton(nom, lien, ctx)); } el.append(s); } if (rep.ia || rep.reste) el.insertAdjacentHTML('beforeend', `<p class="pu-note">${typo([rep.ia ? 'Réponse d’une IA, à vérifier.' : '', rep.reste].filter(Boolean).join(' '))}</p>`);
      if (!grave && rep.part !== false) tours.push({ role: 'moi', texte: t }, { role: 'nord', texte: rep.dit }); dit.textContent = typo(rep.dit); if (!grave) ctx.humeur(rep.humeur || 'calme');
      if (vivant && !survol.matches && document.activeElement === champ) champ.blur(); if (vivant) requestAnimationFrame(() => { const b = el.getBoundingClientRect(); if (b.top > innerHeight - 180) scrollBy({ top: b.top - innerHeight * .35, behavior: calme.matches ? 'auto' : 'smooth' }); });
    }
    moi = lancer; form.addEventListener('submit', (e) => { e.preventDefault(); lancer(champ.value); });
    champ.addEventListener('keydown', (e) => { if (e.key === 'Escape' && champ.value) { champ.value = ''; ou = tapes.length; e.stopPropagation(); return; } if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !tapes.length) return; const n = ou + (e.key === 'ArrowUp' ? -1 : 1); if (n < 0 || n > tapes.length) return; e.preventDefault(); if (ou === tapes.length) brouillon = champ.value; ou = n; const t = n === tapes.length ? brouillon : tapes[n]; champ.value = t; champ.setSelectionRange(t.length, t.length); });
    const f = $('.ecran-feuille:not(.part) .pu-fil', ctx.racine), clic = (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.lancer) lancer(d.lancer); else if (d.ecrire) ecrire(d.ecrire); else if (d.vendre && !e.defaultPrevented && b.closest('.pu-pk')) vendreActif(ctx, d.vendre); else if (d.sorties && b.closest('.pu-pk')) changerSorties(ctx, d.sorties); else if (d.alerter && b.closest('.pu-pk')) poserAlerte(ctx, d.alerter); };
    z.addEventListener('click', clic); f?.addEventListener('click', clic); dessiner(ctx); if (question) setTimeout(() => lancer(question), 60); else if (survol.matches) setTimeout(() => { if (vivant && !$('dialog[open]')) champ.focus({ preventScroll: true }); }, calme.matches ? 0 : 480);
    if (c.vrai) ctx.auCours?.(() => { if (!vivant || amorces(ctx.c).length === $$('.pu-amorces button', z).length || $('.pu-amorces', z).contains(document.activeElement)) return; poser($('.pu-amorces', z), amorces(ctx.c).map(([t, fait]) => `<button type="button" data-${fait ? 'lancer' : 'ecrire'}="${esc(t)}">${esc(t)}</button>`).join('')); if (!recits.length) dessiner(ctx); });
    return () => { vivant = false; moi = null; };
  },
};
