// Le temps long : ce qui compte sur des années, et la même somme versée chaque mois.
import { $, $$, poser, calme, borne, typo } from './commun.js';
import { icone } from '../cases.js';
import { euros, nb } from './compte.js';
import { chaqueMois } from './moteur.js';
import { reel } from '../mondes.js';
import { longue } from './reperes.js';
import { DEMAIN } from './recit.js';

/* Pour chacun : ce que c'est, ce qui le porte, ce qui peut le freiner. Rien qui change d'une semaine à l'autre. */
const LONG = {
  btc: ['Une monnaie numérique. Il n’y en aura jamais plus de 21 millions.', 'Les grands fonds qui en achètent, et des taux qui baissent.', 'Les lois des États, les pannes de confiance. Il a déjà perdu plus de 75 %, plusieurs fois.'],
  eth: ['Un réseau où tournent des applications. L’ether paie chaque opération.', 'Plus d’applications, plus d’utilisateurs.', 'Des réseaux concurrents, plus rapides ou moins chers.'],
  sol: ['Un réseau rapide, et peu cher à utiliser.', 'Les applications qui s’y installent.', 'Ses pannes passées, et la concurrence.'],
  xrp: ['Une crypto pensée pour les virements entre pays.', 'Les services de paiement qui l’adoptent.', 'Une grande part est encore gardée par une seule entreprise, Ripple.'],
  bnb: ['La crypto de la plateforme Binance.', 'L’activité de cette plateforme.', 'Tout dépend d’une seule entreprise.'],
  al: ['Des gaz pour les usines, les hôpitaux, l’électronique.', 'Des contrats très longs, souvent quinze ans.', 'Le prix de l’énergie, et une industrie qui ralentit.'],
  lvmh: ['Mode, sacs, vins, parfums, montres : environ 75 maisons.', 'Des clients aisés, en Chine, en Europe, aux États-Unis.', 'Un euro fort, des droits de douane, une Chine qui achète moins.'],
  airbus: ['Des avions, des hélicoptères, des satellites.', 'Un carnet de commandes plein pour longtemps.', 'Les retards de livraison, et le dollar : un avion se paie en dollars.'],
  oreal: ['Cosmétiques et parfums, du supermarché au luxe.', 'Des marques vendues partout dans le monde.', 'Un euro fort, et une Chine qui achète moins.'],
  cac: ['Les 40 grandes sociétés de la Bourse de Paris.', 'Leurs bénéfices, gagnés surtout hors de France.', 'Le luxe y pèse lourd : quand il souffre, l’indice aussi.'],
  sap: ['Les logiciels qui font tourner les entreprises.', 'Des clients qui paient chaque année, et changent rarement.', 'Les concurrents américains, et l’intelligence artificielle.'],
  asml: ['Les machines qui gravent les puces électroniques.', 'Elle est la seule à fabriquer les plus fines.', 'Les ventes interdites vers la Chine, et les hauts et bas des puces.'],
  aapl: ['L’iPhone, des ordinateurs, des abonnements.', 'Des clients fidèles, et des services payés tous les mois.', 'L’iPhone pèse environ la moitié des ventes.'],
  nvda: ['Les puces qui font tourner l’intelligence artificielle.', 'Les centres de données des géants du web.', 'Quelques clients pèsent très lourd, et la vente à la Chine change de règles.'],
  msft: ['Windows, Office, et des serveurs loués en ligne.', 'Des abonnements, payés tous les mois.', 'Des centres de données très chers à construire.'],
  tsla: ['Des voitures électriques et des batteries.', 'Les ventes de voitures, et les promesses de conduite automatique.', 'La concurrence chinoise, et un prix qui dépend beaucoup de son patron.'],
  amzn: ['La vente en ligne, et des serveurs loués aux entreprises.', 'Les serveurs : c’est là qu’elle gagne le plus.', 'Les salaires, les livraisons, les droits de douane.'],
  spx: ['500 grandes sociétés américaines, d’un seul coup.', 'Leurs bénéfices.', 'Quelques géants de la technologie pèsent environ un tiers de l’indice.'],
  or: ['Un métal que l’on garde quand on s’inquiète. Il ne verse rien.', 'Les banques centrales qui en achètent, et des taux qui baissent.', 'Des taux élevés, et un dollar fort.'],
  argent: ['Un métal précieux, et un métal d’usine : panneaux solaires, électronique.', 'Les usines qui en consomment.', 'Une industrie qui ralentit.'],
  petrole: ['Le carburant des transports et de la chimie.', 'Les pays producteurs, quand ils pompent moins.', 'Une économie qui ralentit, et les voitures électriques.'],
  gaz: ['Chauffage, électricité, engrais.', 'Les hivers froids, et les ventes par bateau.', 'Des réserves pleines, un hiver doux.'],
  ble: ['Le pain, les pâtes, la nourriture des animaux.', 'Une sécheresse, une guerre près des champs.', 'Une bonne récolte.'],
  cafe: ['Des grains qui viennent d’abord du Brésil.', 'Le gel ou la sécheresse, là-bas.', 'Une récolte abondante.'],
  eurusd: ['Combien de dollars pour un euro.', 'Des taux plus hauts en Europe qu’aux États-Unis.', 'L’inverse. Une monnaie n’a pas de raison de monter toujours.'],
  usdjpy: ['Combien de yens pour un dollar.', 'L’écart entre les taux américains et japonais.', 'La banque centrale du Japon, quand elle défend sa monnaie.'],
  gbpusd: ['Combien de dollars pour une livre.', 'Des taux plus hauts à Londres qu’à New York.', 'Une économie britannique qui ralentit.'],
  usdchf: ['Combien de francs suisses pour un dollar.', 'Des taux américains élevés.', 'Le franc monte souvent quand le monde s’inquiète : la paire baisse.'],
  eurgbp: ['Combien de livres pour un euro.', 'Des taux plus hauts en zone euro qu’à Londres.', 'L’inverse. Une monnaie n’a pas de raison de monter toujours.'],
};
export const porte = (id) => LONG[id]?.[1] || '', cEst = (id) => LONG[id]?.[0] || '';
export const carteLong = (a) => { const l = LONG[a.id]; return l ? `<section class="carte n-long"><h2>Sur des années, on regarde</h2><dl>${[['livre', 'Ce que c’est', l[0]], ['monte', 'Ce qui le porte', l[1]], ['baisse', 'Ce qui peut le freiner', l[2]]].map(([ic, t, d]) => `<div><dt><i>${icone(ic)}</i>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></section>` : ''; };

/* ---------- un peu chaque mois ---------- */
const SOMMES = [50, 100, 200], DUREES = [5, 10], EN = { 5: 'cinq ans', 10: 'dix ans' };
let somme = 100, voulus = 10, ans = 10;
// un actif plus jeune n'a pas dix ans à raconter : on n'en propose que cinq, ou rien
const dureesDe = (a) => DUREES.filter((x) => longue(a, x)), caler = (a) => { const l = dureesDe(a); ans = l.includes(voulus) ? voulus : l[l.length - 1]; return l; };
const lire = (a, r) => { return `${euros(somme, 0)} chaque mois, pendant ${EN[ans]}. ${r.bas < -1 ? `Au pire moment, il y avait ${nb(-r.bas, 0)} % de moins que ce que vous aviez versé.` : 'Vous n’êtes presque jamais passé sous ce que vous aviez versé.'}${r.sousMois > 5 ? ` Et il a fallu tenir ${r.sousMois > 23 ? `${Math.round(r.sousMois / 12)} ans` : `${r.sousMois} mois`} d’affilée en dessous.` : ''}`; };
const chiffres = (r) => `<div><dt>Versé</dt><dd>${euros(r.mis, 0)}</dd></div><div><dt>Au pire moment</dt><dd class="moins">−${nb(-r.bas, 0)} %</dd></div><div><dt>Aujourd’hui</dt><dd class="${r.fin >= r.mis ? 'plus' : 'moins'}">${euros(r.fin, 0)}</dd></div>`;
const rangee = (nom, l, ici, dit) => `<div class="n-choix" role="group" aria-label="${nom}">${l.map((x) => `<button type="button" data-${nom === 'Somme' ? 'somme' : 'ans'}="${x}" aria-pressed="${x === ici}">${dit(x)}</button>`).join('')}</div>`;
export function carteMois(a) {
  const l = caler(a); if (!l.length) return ''; const r = chaqueMois(a.id, somme, ans);
  return `<section class="carte n-mois" data-mois="${a.id}"><h2>Un peu chaque mois</h2><div class="n-vue" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="n-aire"/><path class="n-verse"/><path class="n-vaut"/></svg><i class="n-point"></i><span class="n-a">versé</span></div><dl class="n-chiffres">${chiffres(r)}</dl><p class="n-dit" aria-live="polite">${lire(a, r)}</p><div class="n-reglages">${rangee('Somme', SOMMES, somme, (x) => `${x} €`)}${l.length > 1 ? rangee('Durée', l, ans, (x) => `${x} ans`) : ''}</div><p class="doux">Frais compris, sur ${reel.oui ? 'les vrais prix' : 'des prix d’exemple'}. ${DEMAIN}</p></section>`;
}
// la courbe : ce que l'on a versé monte en escalier, ce que cela vaut ondule autour
export function monterMois(h, a, ctx) {
  const z = $('.n-mois', h); if (!z) return null; caler(a); const vaut = $('.n-vaut', z), verse = $('.n-verse', z), aire = $('.n-aire', z), point = $('.n-point', z), mot = $('.n-a', z), N = 90, f = (x) => x.toFixed(2); let ici = null, va = 0;
  const points = (r) => { const k = r.t.length - 1, l = [...Array(N + 1)].map((_, i) => Math.round(i / N * k)), haut = Math.max(...r.vaut, r.mis) * 1.06; return { v: l.map((i) => 1 - r.vaut[i] / haut), m: l.map((i) => 1 - r.verse[i] / haut) }; };
  const dessiner = (p) => { const t = (l) => l.map((y, i) => `${i ? 'L' : 'M'}${f(i / N * 95)} ${f(4 + y * 94)}`).join(''); vaut.setAttribute('d', t(p.v)); verse.setAttribute('d', t(p.m)); aire.setAttribute('d', `${t(p.v)}V100H0Z`); point.style.top = 4 + p.v[N] * 94 + '%'; const i = Math.round(N * .62), dessus = p.v[i] > p.m[i]; mot.style.top = `calc(${(4 + p.m[i] * 94).toFixed(1)}% ${dessus ? '- 24px' : '+ 5px'})`; };
  const montrer = (duree) => {
    const r = chaqueMois(a.id, somme, ans), vers = points(r), de = ici || { v: vers.m, m: vers.m }; cancelAnimationFrame(va); poser($('.n-chiffres', z), chiffres(r)); poser($('.n-dit', z), lire(a, r)); for (const b of $$('.n-choix button', z)) b.setAttribute('aria-pressed', String(b.dataset.somme ? +b.dataset.somme === somme : +b.dataset.ans === ans));
    if (calme.matches || !duree) { ici = vers; dessiner(ici); return; } const t0 = performance.now(); (function pas(t) { const u = borne((t - t0) / duree), e = 1 - (1 - u) ** 3, m = (x, y) => x.map((q, i) => q + (y[i] - q) * e); ici = { v: m(de.v, vers.v), m: m(de.m, vers.m) }; dessiner(ici); if (u < 1) va = requestAnimationFrame(pas); })(t0);
  };
  z.addEventListener('click', (e) => { const b = e.target.closest('.n-choix button'); if (!b) return; if (b.dataset.somme) somme = +b.dataset.somme; else ans = voulus = +b.dataset.ans; montrer(620); ctx?.humeur('doux', 1, 1.6); });
  const vu = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { vu.disconnect(); montrer(1100); } }, { threshold: .3 }); if (calme.matches) montrer(0); else { const r = chaqueMois(a.id, somme, ans), p = points(r); ici = { v: p.m, m: p.m }; dessiner(ici); poser($('.n-chiffres', z), chiffres(r)); poser($('.n-dit', z), lire(a, r)); vu.observe(z); } // rien n'est vide avant qu'on arrive dessus
  return () => { vu.disconnect(); cancelAnimationFrame(va); };
}
export { typo };
