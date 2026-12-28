// Les dessins des leçons, vivants : chacun se trace une fois, en arrivant sous les yeux ; un graphique se rejoue ; et quelques-uns se manipulent, l'heure d'une journée, une échelle, des questions dans l'ordre.
// Le stop et l'objectif, eux, se déplacent dans espace/figures.js, qui tient le graphique. Rien n'est caché à qui ne bouge pas : animations coupées, impression ou vieux navigateur, chaque dessin est entier d'emblée.
import { $, $$, borne, calme, poser, typo } from './commun.js';
import { icone } from '../cases.js';

const DOUX = 'cubic-bezier(.2,.9,.25,1)', nb = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\s/g, '\u202f');

/* ---------- l'arrivée ---------- */
/** Rend de quoi inscrire un dessin : il attend d'être vu, puis se trace. `ou` : ce que l'on regarde ; `jouer` : ce qui le trace. */
export function arrivees(signal) {
  if (calme.matches || !window.IntersectionObserver) return () => {};
  const quoi = new Map(), voir = new IntersectionObserver((l) => { for (const e of l) if (e.intersectionRatio >= .35 || e.intersectionRect.height > innerHeight * .35) partir(e.target); }, { threshold: [.1, .2, .35] });
  function partir(ou, sans) { const q = quoi.get(ou); if (!q) return; quoi.delete(ou); voir.unobserve(ou); q[0].classList.remove('a-venir'); if (!sans) q[1](); }
  signal.addEventListener('abort', () => voir.disconnect()); addEventListener('beforeprint', () => { for (const ou of [...quoi.keys()]) partir(ou, true); }, { signal });
  return (carte, ou, jouer) => { carte.classList.add('a-venir'); quoi.set(ou, [carte, jouer]); voir.observe(ou); };
}
const venir = (l, de, pas = 80, duree = 460, avant = 0) => l.forEach((x, i) => x.animate([de, {}], { duration: duree, delay: avant + i * pas, easing: DOUX, fill: 'backwards' }));
/** Les figures simples : les barres poussent, la journée s'ouvre, les cases se remplissent une à une. */
export function pousser(el) {
  venir($$('.fl-barre i', el), { transform: 'scaleX(0)' }, 90, 620); venir($$('.fl-barre b', el), { opacity: 0 }, 90, 300, 380);
  venir($$('.fl-frise-zone,.fl-frise-mot', el), { opacity: 0 }, 0, 500, 260); venir($$('.fl-frise-l i', el), { transform: 'scaleX(0)' }, 90, 620); venir($$('.fl-frise-l u', el), { transform: 'scaleY(0)' }, 90, 380, 320);
  venir($$('.fl-echelle-z i', el), { transform: 'scaleX(0)' }, 120, 520); venir($$('.fl-echelle-r', el), { opacity: 0, transform: 'translateY(-10px)' }, 140, 420, 260);
  venir($$('.fl-calcul>*', el), { opacity: 0, transform: 'translateY(12px)' }, 130, 420); venir($$('.fl-tri li,.fl-tri-fin', el), { opacity: 0, transform: 'translateY(12px)' }, 140, 420);
  venir($$('.fl-cases i', el), { opacity: 0, transform: 'scale(.3)' }, 11, 240);
}

/* ---------- rejouer ---------- */
/** Le bouton rond qui retrace un ou plusieurs graphiques, bougie après bougie. Un second appui montre tout, tout de suite. */
export function rejouer(ou, unites, signal) {
  if (calme.matches) return; const b = document.createElement('button'); let reste = 0; b.type = 'button'; b.className = 'fl-rejouer'; b.innerHTML = icone('rejouer');
  const dire = () => { b.classList.toggle('la', !!reste); b.setAttribute('aria-label', reste ? 'Tout montrer' : 'Rejouer le graphique'); }; dire();
  b.addEventListener('click', () => { if (reste) { for (const u of unites) u.finir(); return; } reste = unites.length; dire(); for (const u of unites) u.rejouer(() => { reste--; dire(); }); }, { signal }); ou.after(b); ou.closest('.fl').classList.add('rejouable');
}

/* ---------- un curseur : l'heure d'une journée, un point sur une échelle ---------- */
// Un trait et sa pastille. On le tire de côté, on touche l'endroit voulu, ou l'on se sert des flèches ; faire défiler la page en partant d'ici ne le déplace pas.
function curseur(zone, { nom, de, a, pas, depart, aimants = [], dire, bouge }, signal) {
  const c = document.createElement('div'); let v = depart, x0 = null, tenu = false; c.className = 'fl-curseur'; c.innerHTML = '<i></i><b></b>'; for (const [k, x] of [['role', 'slider'], ['tabindex', 0], ['aria-label', nom], ['aria-valuemin', de], ['aria-valuemax', a]]) c.setAttribute(k, x);
  const mettre = (x, force) => { const n = borne(+(Math.round(x / pas) * pas).toFixed(6), de, a); if (n === v && !force) return; v = n; const [court, long] = dire(v, !force); zone.style.setProperty('--c', ((v - de) / (a - de)).toFixed(4)); $('b', c).textContent = typo(court); c.setAttribute('aria-valuenow', v); c.setAttribute('aria-valuetext', typo(long)); bouge(v); couvrir(); };
  // la pastille passe sur l'axe : ce qu'elle couvre à moitié s'efface
  const couvrir = () => { const r = $('b', c).getBoundingClientRect(); for (const x of $$('.fl-frise-h span', zone)) { const q = x.getBoundingClientRect(); x.style.opacity = r.width && q.right > r.left - 4 && q.left < r.right + 4 ? 0 : ''; } };
  const lire = (e) => { const r = zone.getBoundingClientRect(), x = de + (e.clientX - r.left) / r.width * (a - de), m = aimants.find((t) => Math.abs(t - x) < (a - de) * 8 / r.width); if (m === undefined) mettre(x); else { v = m + pas; mettre(m); } };
  const prendre = (e) => { tenu = true; zone.setPointerCapture?.(e.pointerId); lire(e); };
  zone.classList.add('fl-tirable'); zone.append(c); mettre(v, true); const ro = new ResizeObserver(couvrir); ro.observe(zone); signal.addEventListener('abort', () => ro.disconnect());
  zone.addEventListener('pointerdown', (e) => { if (e.button) return; if (e.pointerType === 'touch') x0 = e.clientX; else prendre(e); }, { signal });
  zone.addEventListener('pointermove', (e) => { if (tenu) lire(e); else if (x0 !== null && Math.abs(e.clientX - x0) > 7) prendre(e); }, { signal });
  for (const q of ['pointerup', 'pointercancel']) zone.addEventListener(q, (e) => { if (q === 'pointerup' && x0 !== null && !tenu) lire(e); tenu = false; x0 = null; }, { signal });
  c.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key], n = d ? v + d * pas * (a - de > 12 && pas < .2 ? 3 : 1) : e.key === 'Home' ? de : e.key === 'End' ? a : null; if (n === null) return; e.preventDefault(); mettre(n); }, { signal });
}
const hh = (t) => { const m = Math.round(t * 60); return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`; };
const aParis = () => { const [h, m] = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(/\D+/).map(Number); return (h % 24) + m / 60; };
/** Une journée à l'heure de Paris : le trait part de maintenant, et ce qui n'est pas ouvert à cette heure-là s'efface. */
export function heures(el, v, signal) {
  const zone = $('.fl-frise', el), L = $$('.fl-frise-l', zone), { de, a } = v; if (a - de > 24) return; const ici = aParis(), direct = ici >= de && ici <= a, marques = [...new Set(v.lignes.flatMap((l) => (l.m || []).map(([t]) => t)))];
  const la = (l, t) => (l.p || []).some(([b, c]) => t >= b && t < c) || (l.m || []).some(([x]) => Math.abs(x - t) < .05), noms = (t) => [...new Set(v.lignes.filter((l) => la(l, t)).map((l) => l.n))].join(', ');
  curseur(zone, { nom: 'L’heure, à Paris', de, a, pas: 1 / 12, depart: direct ? ici : v.zone ? (v.zone[0] + v.zone[1]) / 2 : marques[0] ?? (de + a) / 2, aimants: marques, dire: (t, bouge) => { const h = `${direct && !bouge ? 'Maintenant, ' : ''}${hh(t)}`; return [h, `${h} : ${noms(t) || 'rien d’ouvert'}`]; }, bouge: (t) => v.lignes.forEach((l, i) => { L[i].classList.toggle('hors', !!l.p && !la(l, t)); L[i].classList.toggle('la', la(l, t)); }) }, signal);
}
/** Une échelle : le point se promène, sa zone s'allume. `curseur` : { nom, avant, apres, pas, d, depart, fois, u }, ce que vaut le point s'écrit entre `avant` et `apres`, puis ce que cela fait, multiplié par `fois`. */
export function echelle(el, v, signal) {
  const { de = 0, a = 100, curseur: q } = v, Z = $$('.fl-echelle-z i', el); if (!q) return; const zone = (x) => Math.max(0, v.zones.findIndex((z) => x >= z.de && x < z.a) + 1 || v.zones.length) - 1;
  curseur($('.fl-echelle', el), { nom: q.nom, de, a, pas: q.pas, depart: q.depart ?? (de + a) / 2, aimants: v.reperes.map((r) => r.v), dire: (x) => { const t = `${q.avant || ''}${nb(x, q.d || 0)}${q.apres || ''}${q.fois ? ` : ${nb(x * q.fois, 2)} ${q.u}` : ''}`; return [t, `${t}, ${v.zones[zone(x)].n}`]; }, bouge: (x) => Z.forEach((z, i) => z.classList.toggle('la', i === zone(x))) }, signal);
}

/* ---------- des questions dans l'ordre ---------- */
/** On répond, et l'on voit où l'on s'arrête. Ce que dit la leçon reste écrit : les boutons ne font que l'éclairer. */
export function trier(el, v, signal) {
  const li = $$('.fl-tri li', el), fin = $('.fl-tri-fin', el), rep = [];
  li.forEach((x, i) => { const g = document.createElement('div'); g.className = 'fl-ouinon'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', $('b', x).textContent); g.innerHTML = ['Oui', 'Non'].map((t) => `<button type="button" data-n="${i}" data-dit="${t}" aria-pressed="false">${t}</button>`).join(''); $('b', x).after(g); });
  const montrer = () => { const arret = rep.indexOf(false); li.forEach((x, i) => { x.classList.toggle('bon', rep[i] === true); x.classList.toggle('mal', rep[i] === false); x.classList.toggle('apres', arret >= 0 && i > arret); }); fin.classList.toggle('la', arret < 0 && li.every((_, i) => rep[i])); fin.classList.toggle('apres', arret >= 0); for (const b of $$('.fl-ouinon button', el)) b.setAttribute('aria-pressed', String(rep[b.dataset.n] !== undefined && (b.dataset.dit === v.tri[b.dataset.n][1]) === !rep[b.dataset.n])); };
  el.addEventListener('click', (e) => { const b = e.target.closest('.fl-ouinon button'); if (!b) return; const i = +b.dataset.n, bon = b.dataset.dit !== v.tri[i][1]; rep[i] = rep[i] === bon ? undefined : bon; montrer(); }, { signal });
}

/* ---------- déplacer le stop et l'objectif : ce que cela change, en nombres et en une phrase ---------- */
export function panneau(P) {
  const el = document.createElement('div'); el.className = 'fl-essai'; const deux = P.but !== undefined;
  poser(el, `<p class="fl-essai-dit"></p><dl><div><dt>Risque</dt><dd></dd></div>${deux ? '<div><dt>Gain visé</dt><dd></dd></div><div><dt>Rapport</dt><dd></dd></div>' : ''}</dl><button type="button" class="lien-simple" data-remettre hidden>Remettre</button><button type="button" class="lien-simple" data-entier hidden>Revenir au dessin entier</button>`);
  return { el, dire(b, bouge, loin) {
    poser($('.fl-essai-dit', el), loin ? `<b>À vous.</b> ${deux ? 'Le stop et l’objectif se déplacent' : 'Le stop se déplace'} sur le dessin entier.` : bouge ? b.dit : `<b>À vous.</b> ${deux ? 'Déplacez le stop ou l’objectif : tirez les ronds orange' : 'Déplacez le stop : tirez le rond orange'}.`);
    $$('dd', el).forEach((x, i) => { x.textContent = [b.risque, b.gain, b.rapport][i]; }); el.classList.toggle('bouge', bouge && !loin); $('[data-remettre]', el).hidden = loin || !bouge; $('[data-entier]', el).hidden = !loin;
  } };
}
