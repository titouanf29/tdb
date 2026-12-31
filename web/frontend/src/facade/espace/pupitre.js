// Nord, pour qui trade déjà : un champ, des commandes courtes, des chiffres. La dernière réponse est en haut ; flèche haut rappelle ce que l'on a tapé.
// Les commandes ont leur colonne, ou leur tiroir : le fil ne contient que des questions et des réponses.
import { $, $$, esc, poser, typo, calme, survol } from './commun.js';
import { icone } from '../cases.js';
import { actif, dIci } from './compte.js';
import { monde } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { enDanger } from '../nord.js';
import { chercher } from './recherche.js';
import { poserAlerte } from './marches.js';
import { vendreActif } from './vendre.js';
import { changerSorties } from './sorties.js';
import { panneau, ouvrirAide, aCote, pointer } from './aide-nord.js';
import { enUneLigne, entier } from './personnel.js';
import { bas, sur } from './reperes.js';

let recits = [], tapes = [], ou = 0, brouillon = '', tours = [], aQui = '', enCours = null, moi = null; // en mémoire seulement : fermer la page efface tout
const MAX = 24, cle = (c) => (c.vrai ? c.email || c.pseudo : 'exemple');
// le nom le plus court qui désigne un actif : celui que l'on taperait. Deux lettres (« ai », « mc ») ne se reconnaissent pas : son nom entier, alors
const sigle = (a) => symboleDe(a.id).replace(/(-USD|=[FX]|\.[A-Z]+)$/, '').replace(/^\^FCHI$/, 'cac').replace(/^\^GSPC$/, 'sp500').replace(/^\^/, '').toLowerCase();
const court = (a) => ({ or: 'or', argent: 'argent', petrole: 'petrole' })[a.id] || (sigle(a).length > 2 ? sigle(a) : a.n.toLowerCase());
const nombre = (a, v) => String(+v.toFixed(a.dec)).replace('.', ','), pres = (a, k) => { const v = a.prix * (1 + k / 100), p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return nombre(a, v >= 100 ? Math.round(v / p) * p : v); };
const siens = (c) => { const l = [...c.positions.map((p) => actif(p.id)), ...c.suivis.map(actif), ...monde(c.ici).actifs.map(actif)].filter(Boolean); return [...new Set(l)]; };
// à comparer : deux actifs du même marché, sinon les chiffres ne se répondent pas
const deux = (c) => { const [a, ...l] = siens(c), freres = actif(a.id) && monde(a.monde)?.actifs.map(actif) || []; return [a, l.find((x) => x.monde === a.monde) || freres.find((x) => x !== a) || l[0]]; };
// « scan crypto » : son marché, en un mot que le scanner sait lire
const sonMarche = (c) => ({ or: 'matières' })[c.ici] || c.ici;
// à découvert, le stop est au-dessus du prix, l'objectif en dessous
const cote = (p) => (p?.sens === 'SHORT' ? -1 : 1);
/** Des commandes toutes prêtes, avec ses actifs et les prix du moment. fait : se lance d'un toucher ; sinon, elle s'écrit dans le champ, à relire. */
function amorces(c) {
  const [a, b] = deux(c), n = c.positions.find((p) => !p.stop && dIci(p)), s = n && actif(n.id), l = [];
  if (c.positions.length) l.push(['positions', 1]); if (s && s.prix) l.push([`stop ${court(s)} ${pres(s, -5 * cote(n))}`, 0]); l.push([court(a), 1], [`scan ${sonMarche(c)}`, 1]); if (b) l.push([`comparer ${court(a)} ${court(b)}`, 1]); if (a.prix) l.push([`alerte ${court(a)} ${pres(a, -3)}`, 0]); if (c.alertes.length) l.push(['alertes', 1]); return l;
}
/** Tout ce qui se tape, par usage, avec ses actifs à soi. Ce qui se lit part d'un toucher ; ce qui engage s'écrit d'abord dans le champ. */
export const COMMANDES = (c) => {
  const [a, b] = deux(c), p = c.positions.find(dIci), h = p ? actif(p.id) : a, k = cote(p), x = (y, de) => (y.prix ? ' ' + pres(y, de) : '');
  return [
    ['Regarder', [[court(a), 'Sa fiche, ses chiffres, son graphique'], [`comparer ${court(a)} ${court(b)}`, 'Deux à quatre actifs, au même départ'], ['fais le point', 'Votre compte, et ce que coûteraient vos stops'], [`actu ${court(a)}`, 'Ses nouvelles, de la plus récente à la plus ancienne'], [`score ${court(a)}`, 'Sur 100, et les signes qui le font'], ['positions', `Vos lignes, une par une. « pos ${court(h)} » n’en montre qu’une`], ['pnl', 'Latent, réalisé, frais. « pnl du jour » aussi'], ['suivis', 'Votre liste, triable'], [`scan ${sonMarche(c)} 8h-19h`, 'Ce qui sort de l’ordinaire, dans vos heures']]],
    ['Alerte', [[`alerte ${court(a)}`, 'Trois seuils lus sur ses prix, ou le vôtre'], [`alerte ${court(a)}${x(a, -3)}`, 'Posée aussitôt. Un écart passe aussi, « -3 % »', 0], ['alertes', 'De la plus proche à la plus lointaine']]],
    ['Agir, à valider', [[`stop ${court(h)}${x(h, -5 * k)}`, 'Déplace le stop. « aucun » le retire', 0], [`objectif ${court(h)}${x(h, 10 * k)}`, 'De même pour l’objectif', 0], [`achat ${court(b)}`, 'Ouvre l’ordre', 0], [`short ${court(b)}`, 'Le même, à découvert', 0], k < 0 ? [`refermer ${court(h)}`, 'Ouvre le rachat', 0] : [`vendre ${court(h)}`, 'Ouvre la vente', 0], [`suivre ${court(b)}`, 'Ajoute à votre liste', 0]]],
    ['Comprendre', [['facteur de profit', 'Un terme, en deux lignes'], [`${bas(a)} vaut le coup ?`, 'Ce qui penche d’un côté, et de l’autre']]],
  ];
};
/** Avant la première question : son compte en une ligne, et trois choses à essayer, avec ce que chacune montre. */
const vide = (c) => {
  const [a, b] = deux(c), l = [[`comparer ${entier(a)} et ${entier(b)}`, 'Leurs courbes au même départ, leurs chiffres sur la même échelle.'], [`alerte ${sur(a)}`, 'Trois seuils qui veulent dire quelque chose, posés sur le dessin.'], c.positions.length ? ['fais le point', 'Vos lignes, et ce que coûteraient vos stops s’ils étaient touchés.'] : [`${bas(a)} vaut le coup ?`, 'Ce qui penche d’un côté, ce qui penche de l’autre. Jamais un verdict.']];
  return `<section class="pu-vide"><h2>Que regarde-t-on ?</h2><p>${esc(enUneLigne(c))}</p><ol class="n-pas">${l.map(([t, d]) => `<li><button type="button" data-lancer="${esc(t)}"><span><b>${esc(t[0].toUpperCase() + t.slice(1))}</b><small>${d}</small></span>${icone('fleche')}</button></li>`).join('')}</ol><p class="doux">Une phrase marche aussi. Rien ne s’achète ni ne se vend sans votre validation.</p></section>`;
};
/** L'heure d'une question, discrète : « 20 h 25 ». */
export const heure = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(/^0?(\d+):/, '$1 h ');

const dessiner = (ctx) => { const f = $('.ecran-feuille:not(.part) .pu-fil', ctx.racine); if (!f) return; if (!recits.length) { poser(f, vide(ctx.c)); return; } f.replaceChildren(...recits.map((r) => r.el)); };
const deLAide = (c) => `<h2 tabindex="-1">Ce que vous pouvez taper</h2>${panneau(COMMANDES(c))}`;
const ICI = { '#monde': 'moi', '#strategie': 'regles', '#jouer': 'jouer', '#/connexion': 'accueil', '#/inscription': 'inscription' };
function bouton(nom, lien, ctx) { const f = typeof lien === 'function', e = document.createElement(f ? 'button' : 'a'); e.textContent = typo(nom); if (f) { e.type = 'button'; e.addEventListener('click', () => lien(e)); } else if (lien[0] === '#') { e.href = '#'; e.addEventListener('click', (v) => { v.preventDefault(); v.stopPropagation(); if (lien === '#/chercher') chercher(ctx); else ctx.aller(ICI[lien] || lien.replace(/^#\/?/, '')); }); } else { e.href = lien; if (/^https:/.test(lien)) { e.target = '_blank'; e.rel = 'noopener'; } } return e; }

export const pupitre = {
  bande: (c) => `<div class="pu-haut"><h1 tabindex="-1">Nord</h1><div class="causer-e pu-boite"><form class="demande"><input type="text" name="question" maxlength="400" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" aria-label="Commande ou question" aria-describedby="pu-aide" placeholder="or, alerte btc 50000, RSI"><button type="submit" class="envoi" aria-label="Exécuter">${icone('envoyer')}</button></form><p class="invisible" id="pu-aide">Un actif, une commande ou une question. Flèche haut rappelle la précédente.</p><div class="pu-pret"><button type="button" class="pu-toutes" data-aide aria-haspopup="dialog">Commandes</button><div class="idees pu-amorces" role="group" aria-label="Commandes prêtes">${amorces(c).map(([t, fait]) => `<button type="button" data-${fait ? 'lancer' : 'ecrire'}="${esc(t)}">${esc(t)}</button>`).join('')}</div></div><p class="invisible" role="status" aria-live="polite"></p></div></div><i class="place-nord" data-pose="derriere" data-ry="-.14"></i>`,
  feuille: (c) => `<div class="pu-page"><section class="pu-col" aria-label="Vos questions, et les réponses de Nord"><div class="pu-fil"></div></section><aside class="pu-aide" aria-label="Ce que vous pouvez taper">${deLAide(c)}</aside></div>`,
  executer(ctx, t) { return moi?.(t); },
  monter(z, ctx, question, repondre, liensIci) {
    const c = ctx.c, champ = $('.demande input', z), form = $('form', z), dit = $('[role="status"]', z); if (aQui !== cle(c)) { recits = []; tapes = []; tours = []; aQui = cle(c); } ou = tapes.length; let vivant = true;
    const ecrire = (t) => { champ.value = t; champ.focus({ preventScroll: true }); champ.setSelectionRange(t.length, t.length); if (scrollY > z.offsetHeight * .6) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); };
    const cote = () => $('.ecran-feuille:not(.part) .pu-aide', ctx.racine), aide = () => { const a = cote(); if (aCote(a)) pointer(a); else ouvrirAide(ctx, 'Ce que vous pouvez taper', panneau(COMMANDES(ctx.c)), (t, vite) => (vite ? lancer(t) : ecrire(t))); };
    async function lancer(t) {
      t = (t || '').trim().slice(0, 400); if (!t || enCours) return; if (tapes[tapes.length - 1] !== t) tapes.push(t); if (tapes.length > 60) tapes.shift(); ou = tapes.length; brouillon = ''; champ.value = ''; const premier = !recits.length;
      const el = document.createElement('article'); el.className = 'pu-rep pu-attend'; poser(el, `<header><h2>${esc(t)}</h2><time>${heure()}</time></header><div class="pu-papier"><p class="lui" role="presentation">…</p></div>`); const r = { el, t }; enCours = r; form.classList.add('occupe'); recits.unshift(r); recits.length = Math.min(recits.length, MAX); dessiner(ctx); dit.textContent = 'Un instant…'; ctx.humeur('cherche', 1, 1.6); if (premier) ctx.signaler?.('nord');
      const papier = $('.pu-papier', el), p = $('.lui', el), grave = enDanger(t); let rep; try { rep = grave ? { dit: grave, liens: [] } : await repondre(t, tours.slice(-6)); } catch { rep = { dit: 'La réponse n’est pas arrivée. Réessayez.', liens: [['Réessayer', () => lancer(t)]] }; }
      enCours = null; form.classList.remove('occupe'); el.classList.remove('pu-attend'); if (grave) { el.classList.add('grave'); ctx.humeur('doux'); }
      if (rep.geste === 'effacer') { recits = []; tours = []; dessiner(ctx); dit.textContent = 'Effacé.'; return; }
      if (rep.geste === 'aide') { recits = recits.filter((x) => x !== r); if (vivant) { dessiner(ctx); aide(); } dit.textContent = 'Les commandes.'; return; } // elle a sa place : rien ne s'ajoute au fil
      p.textContent = typo(rep.dit); if (rep.nu) p.classList.add('invisible'); if (rep.terme) poser(p, (rep.termes || [rep.dit]).map((t) => { const [n, ...s] = t.split('. '); return `<b>${esc(n)}.</b> ${esc(s.join('. '))}`; }).join('<br>')); if (rep.apres) { const d = document.createElement('div'); d.className = 'pu-corps'; papier.append(d); rep.apres(d); if (vivant) ctx.surveiller?.(); }
      const l = (rep.liens || []).slice(0, 3); if (l.length) { const s = document.createElement('div'); s.className = 'pu-suites'; for (const x of l) { const [nom, lien] = typeof x[1] === 'function' ? x : liensIci(x); s.append(bouton(nom, lien, ctx)); } papier.append(s); } if (rep.ia || rep.reste) papier.insertAdjacentHTML('beforeend', `<p class="pu-note">${typo([rep.ia ? 'Réponse d’une IA, à vérifier.' : '', rep.reste].filter(Boolean).join(' '))}</p>`);
      if (!grave && rep.part !== false) tours.push({ role: 'moi', texte: t }, { role: 'nord', texte: rep.dit }); dit.textContent = typo(rep.dit); if (!grave) ctx.humeur(rep.humeur || 'calme');
      if (vivant && !survol.matches && document.activeElement === champ) champ.blur(); if (vivant) requestAnimationFrame(() => { const b = el.getBoundingClientRect(); if (b.top < 70 || b.top > innerHeight - 180) scrollBy({ top: b.top - (b.top < 70 ? 84 : innerHeight * .35), behavior: calme.matches ? 'auto' : 'smooth' }); });
    }
    moi = lancer; form.addEventListener('submit', (e) => { e.preventDefault(); lancer(champ.value); });
    champ.addEventListener('keydown', (e) => { if (e.key === 'Escape' && champ.value) { champ.value = ''; ou = tapes.length; e.stopPropagation(); return; } if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !tapes.length) return; const n = ou + (e.key === 'ArrowUp' ? -1 : 1); if (n < 0 || n > tapes.length) return; e.preventDefault(); if (ou === tapes.length) brouillon = champ.value; ou = n; const t = n === tapes.length ? brouillon : tapes[n]; champ.value = t; champ.setSelectionRange(t.length, t.length); });
    const f = $('.ecran-feuille:not(.part) .pu-fil', ctx.racine), clic = (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if ('aide' in d) aide(); else if (d.lancer) lancer(d.lancer); else if (d.ecrire) ecrire(d.ecrire); else if (d.vendre && !e.defaultPrevented && b.closest('.pu-pk')) vendreActif(ctx, d.vendre); else if (d.sorties && b.closest('.pu-pk')) changerSorties(ctx, d.sorties); else if (d.alerter && b.closest('.pu-pk')) poserAlerte(ctx, d.alerter); };
    z.addEventListener('click', clic); f?.addEventListener('click', clic); cote()?.addEventListener('click', clic); dessiner(ctx); if (question) setTimeout(() => lancer(question), 60); else if (survol.matches) setTimeout(() => { if (vivant && !$('dialog[open]')) champ.focus({ preventScroll: true }); }, calme.matches ? 0 : 480);
    if (c.vrai) ctx.auCours?.(() => { if (!vivant || amorces(ctx.c).length === $$('.pu-amorces button', z).length || $('.pu-amorces', z).contains(document.activeElement)) return; poser($('.pu-amorces', z), amorces(ctx.c).map(([t, fait]) => `<button type="button" data-${fait ? 'lancer' : 'ecrire'}="${esc(t)}">${esc(t)}</button>`).join('')); if (!recits.length) dessiner(ctx); const a = cote(); if (a && !a.contains(document.activeElement)) poser(a, deLAide(ctx.c)); });
    return () => { vivant = false; moi = null; };
  },
};
