// La journée du scanner, dessinée : une barre par heure, haute comme ce que le prix y bouge d'ordinaire, et les heures choisies en couleur. Leurs deux bords se tirent, au doigt ou à la souris.
// Au clavier et à l'oreille, les heures se choisissent dans la phrase (scan.js) : ce dessin ne dit rien de plus, il est donc muet pour un lecteur d'écran. Les phrases, elles, viennent de plage.js.
import { $, $$, borne, esc, poser, typo } from './commun.js';
import { heureParis, monde } from '../mondes.js';
import { minuit, plagesDes } from './heures.js';
import { MARCHES } from '../donnees/tableau.js';
import { barres, direLaJournee, heure, placesDuMarche } from './plage.js';

const HEURE = 36e5, MIDI = 12 * HEURE, pc = (x) => `${(x / 24 * 100).toFixed(3)}%`, AXE = [0, 6, 12, 18, 24];
const libelle = ([de, a]) => (a - de === 24 ? 'Toute la journée' : `${heure(de).replace(/^m/, 'M')} à ${heure(a)}`);
// un marché : ses vingt-quatre heures. Tous : une bande par marché, posée sur ses heures d'ouverture
// le nom se pose au début de la bande, ou juste après l'heure qu'il est quand elle passerait dessus ; il s'écrit devant la bande quand elle est trop courte pour lui
const enHeures = (nom) => (nom.length * 6.9 * (.8 + parseFloat(getComputedStyle(document.documentElement).fontSize) / 80) + 12) / (innerWidth < 821 ? innerWidth - 80 : innerWidth * .5) * 24;
const rang = (m, t0, ici) => {
  const nom = monde(m).court, n = enHeures(nom), L = plagesDes(placesDuMarche(m), t0 + MIDI); if (!L.length) return ''; const [x, y] = L[0], dessus = ici > x - .3 && ici < x + n, dehors = x > n && (dessus ? ici : x) + n > y;
  return (dehors ? `<b style="right:${pc(24 - x)}">${esc(nom)}</b>` : '') + L.map(([x, y], i) => `<i style="left:${pc(x)};width:${pc(y - x)}">${i || dehors ? '' : `<span${dessus && ici + n < y ? ` style="margin-left:${((ici - x) / (y - x) * 100).toFixed(1)}%"` : ''}>${esc(nom)}</span>`}</i>`).join('');
};
const couche = (c, o, t0, ici) => { if (o.marche === 'tout') return [...MARCHES].filter((m) => c.vrai || m !== 'asie').map((m) => `<div class="of-rang">${rang(m, t0, ici)}</div>`).join(''); const b = barres(o.marche, placesDuMarche(o.marche), t0), max = Math.max(...b) || 1; return b.map((v) => `<i${v ? '' : ' class="ferme"'} style="--h:${(v / max).toFixed(3)}"></i>`).join(''); };
// ce qui change quand on tire un bord : la fenêtre, et la part du jour déjà passée
const place = (D, [de, a], t) => `--de:${pc(de)};--a:${pc(a)};--deb:${pc(D.J ? borne(D.J.debut, de, a) : a)};--mil:${pc((de + a) / 2)};--une:${a - de < 2 ? 1 : 0};${D.t0 === minuit(t) ? `--ici:${pc(heureParis(t))};--vue:1` : '--ici:0%;--vue:0'}`;
// muet : les résultats sont sous les yeux et proposent déjà ces heures-là
const motsDe = (D, { simple, sec, muet }) => { const l = simple ? D.l.slice(0, 2) : D.l; return `<h2>${D.titre}</h2>${l.length ? `<p>${l.join(sec ? ' ' : '</p><p>')}</p>` : ''}${D.prendre && (D.J || !muet) ? `<button type="button" class="${D.J ? 'lien-simple' : 'bouton encre petit'}" data-of-prendre="${D.prendre.join('-')}">Prendre ${heure(D.prendre[0])} à ${heure(D.prendre[1])}</button>` : ''}`; };
const annoncer = (l) => (l.length ? `<ul class="of-annonces">${l.map((x) => `<li><b>${esc(x.h)}</b> ${esc(x.t)}</li>`).join('')}</ul>` : '');

/** L'intérieur de la carte. o : la demande (scan.js). annonces : [{ x : 14.5, h : « 14 h 30 », t : « Emploi américain » }], ce jour-là. */
export function journee(c, o, k, t = Date.now()) {
  const { annonces = [] } = k, D = direLaJournee(o.marche, o.plage, t), tous = o.marche === 'tout' ? ' of-tous' : '', dedans = couche(c, o, D.t0, D.t0 === minuit(t) ? heureParis(t) : -9);
  return `<div class="of-mots">${motsDe(D, k)}${annoncer(annonces)}</div><div class="of-frise${tous}" data-of="${o.marche} ${D.t0}" aria-hidden="true" style="${place(D, o.plage, t)}"><b class="of-dit"><span>${typo(libelle(o.plage))}</span></b><div class="of-cadre"><div class="of-fenetre"></div><div class="of-couche">${dedans}</div><div class="of-couche of-vif">${dedans}</div>${annonces.map((x) => `<s style="left:${pc(x.x)}"></s>`).join('')}<u></u><b class="of-bord" data-bord="0"></b><b class="of-bord" data-bord="1"></b></div><div class="of-axe">${AXE.map((x) => `<span style="left:${pc(x)}">${x}\u202fh</span>`).join('')}</div></div>`;
}
/** Remettre la carte d'accord avec la demande. Les barres restent les mêmes : seules leurs hauteurs changent, et le regard les suit. */
export function accorderJournee(z, c, o, k, t = Date.now()) {
  const f = $('.of-frise', z), D = direLaJournee(o.marche, o.plage, t), cle = `${o.marche} ${D.t0}`, tous = o.marche === 'tout'; if (!f || tous !== f.classList.contains('of-tous') || (tous && f.dataset.of !== cle)) { poser(z, journee(c, o, k, t)); return; }
  f.style.cssText = place(D, o.plage, t); $('.of-dit span', f).textContent = typo(libelle(o.plage)); const mots = $('.of-mots', z), neuf = document.createElement('div'); poser(neuf, motsDe(D, k) + annoncer(k.annonces || [])); if (neuf.innerHTML !== mots.innerHTML) mots.replaceChildren(...neuf.childNodes);
  if (f.dataset.of === cle) return; f.dataset.of = cle; const b = barres(o.marche, placesDuMarche(o.marche), D.t0), max = Math.max(...b) || 1; for (const l of $$('.of-couche', f)) [...l.children].forEach((x, i) => { x.style.setProperty('--h', (b[i] / max).toFixed(3)); x.classList.toggle('ferme', !b[i]); });
}
/** Les deux bords se tirent : le plus proche suit le doigt, heure par heure. bouger(plage, fini). Rend le ménage. */
export function vivreJournee(z, lire, bouger) {
  let quel = -1, avant = '', depart = '';
  const a = (e) => { const r = $('.of-cadre', z).getBoundingClientRect(); return borne((e.clientX - r.left) / r.width * 24, 0, 24); };
  const suivre = (e) => { const p = [...lire()], x = Math.round(a(e)); p[quel] = quel ? Math.max(p[0] + 1, x) : Math.min(p[1] - 1, x); if (p.join() === avant) return; avant = p.join(); bouger(p, false); $('.of-frise', z)?.classList.add('tire'); }; // la frise a pu être redessinée : c'est la carte qui tient le doigt
  const poserDoigt = (e) => {
    const f = e.target.closest?.('.of-frise'); if (!f || e.button > 0) return; const p = lire(), x = a(e), bord = e.target.closest('[data-bord]'); quel = bord ? +bord.dataset.bord : x <= p[0] ? 0 : x >= p[1] ? 1 : x - p[0] < p[1] - x ? 0 : 1;
    depart = avant = p.join(); f.classList.add('tire'); z.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') { e.preventDefault(); suivre(e); }
  };
  const lever = (e) => { if (quel < 0) return; if (e.type === 'pointerup' && e.pointerType !== 'mouse' && avant === depart) suivre(e); quel = -1; $('.of-frise', z)?.classList.remove('tire'); if (avant !== depart) bouger(avant.split(',').map(Number), true); };
  const glisse = (e) => { if (quel >= 0) suivre(e); }; const E = [['pointerdown', poserDoigt], ['pointermove', glisse], ['pointerup', lever], ['pointercancel', lever]];
  for (const [n, f] of E) z.addEventListener(n, f); return () => { for (const [n, f] of E) z.removeEventListener(n, f); };
}
