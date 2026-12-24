// Les deux cases vivantes de « Tout est à un clic » : tirer le levier du rythme, et trier la presse avec Nord.
import { icone } from './cases.js';
import { RYTHMES } from './rythmes.js';
import { poserRail } from './rail.js';
import { relier } from './adresses.js';

const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];

/* ---------- le rythme : quatre fois le même prix d'exemple, de deux heures à dix ans ---------- */
const COURBES = ['989994888689928782797877787884919595959187817467656356464041414039445462626154453524131415140904020102061016223345504540', '588691868390979083727373767981858077726768746771728075717475767665657173676055544952575650454036364335271924240603021418', '211402010306131925223140403036373940496365626366666364646457666361666971706667758180817364666360656776788292989485806966', '827265636349424441383432404137383136383441495250525346443838434534506371757782899680788287767671686655494220090805000816'].map((s) => s.match(/../g).map(Number));
const SUR = ['Sur deux heures, il monte.', 'Sur une journée, il monte.', 'Sur trois mois, il baisse.', 'Sur dix ans, il a monté.'];
const PIEGES = ['Le piège : les frais. 108 réglages rejoués, 108 perdants.', 'Le piège : les frais, encore. 108 réglages rejoués, 108 perdants.', 'Le piège : changer d’avis chaque soir.', 'Le piège : vendre en pleine chute. De 2000 à 2003, le CAC 40 a perdu plus de 60 %.'];
const empiler = (k, f) => RYTHMES.map((x, i) => `<div${i === k ? ' class="ici"' : ''}>${f(x, i)}</div>`).join('');
const htmlRythme = (k) => `<h3>Quelques minutes, ou dix ans ?</h3>
  <div class="vr-vue"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="vr-aire"/><path class="vr-trait"/></svg><i class="vr-point"></i><p><b>Le même prix.</b> <span>${SUR[k]}</span></p><small>Exemple</small></div>
  <div class="vr-dit vr-tas" aria-live="polite">${empiler(k, (x) => `<b>${x.nom}</b> <small>${x.jargon}</small><p>${x.dit}</p>`)}</div>
  <div class="vr-rail"><input type="range" min="0" max="3" step="1" value="${k}" aria-label="À quel rythme ?" aria-valuetext="${RYTHMES[k].nom}"><i class="vr-fil"></i>${RYTHMES.map((_, i) => `<i class="vr-cran" style="--i:${i}"></i>`).join('')}<span class="vr-bouton">${icone(RYTHMES[k].icone)}</span></div>
  <div class="vr-noms" aria-hidden="true">${RYTHMES.map((x, i) => `<button type="button" tabindex="-1" data-cran="${i}" class="${i === k ? 'ici' : ''}">${x.court}</button>`).join('')}</div>
  <div class="vr-piege">${icone('attention')}<div class="vr-tas">${empiler(k, (_, i) => PIEGES[i])}</div></div>
  <a class="lien-fort" href="#/inscription">Garder ce rythme${icone('fleche')}</a>`;

/* ---------- la presse : cinq titres d'exemple, deux piles ---------- */
const TITRES = [
  { h: '7 h 10', t: 'L’Opep [réduit sa production] de pétrole', r: 1, d: 'Moins de pétrole, autant d’acheteurs : le prix a plutôt tendance à monter.' },
  { h: '7 h 42', t: 'Une marque ouvre 50 magasins de [chaussures]', r: 0, d: 'Tant mieux pour elle. Mais aucun prix que vous suivez n’en dépend.' },
  { h: '8 h 05', t: '<span>Les États-Unis</span> [achètent beaucoup d’or]', r: 0, d: 'J’ai vérifié : leur stock n’a pas bougé depuis 2022.', s: ['Trésor américain', 'https://home.treasury.gov/resource-center/data-chart-center/us-international-reserve-position'] },
  { h: '8 h 33', t: 'Le bitcoin [va exploser], selon un influenceur', r: 0, d: 'Un avis n’est pas un fait.' },
  { h: '9 h 00', t: 'L’inflation ralentit [bien plus que prévu]', r: 1, d: 'Une surprise ! C’est elle qui fait bouger les prix.' },
];
const pile = (r, mot) => `<button type="button" class="vp-pile ${r ? 'oui' : 'non'}" data-tri="${r}"><span class="vp-tas" aria-hidden="true"><i></i><i></i><i></i></span><b>${mot}</b></button>`;
const htmlPresse = () => `<h3>Elle compte, cette nouvelle ?</h3><div class="vp-table"><div class="vp-dos" aria-hidden="true"><i></i><i></i></div><div class="vp-papier" aria-live="polite"></div></div>
  <p class="vp-dit" aria-live="polite"></p><div class="vp-bas">${pile(0, 'Non')}<span class="vp-siege"><i class="vp-nord" data-humeur="guette" aria-hidden="true"></i></span>${pile(1, 'Oui')}</div>`;

export function creerVives({ z, calme, garnir, typoDans, choisir }) {
  z.innerHTML = `<article class="vive v-rythme entre" data-guide="Vite, ou lentement ?\nÀ vous de voir.">${htmlRythme(2)}</article><article class="vive v-presse entre" style="--i:1" data-guide="Un indice :\ncherchez la surprise.">${htmlPresse()}</article>`; typoDans(z); relier(z);
  const [vr, vp] = z.children, poser = (el, html) => { el.innerHTML = html; typoDans(el); relier(el); };

  /* le levier : la courbe se transforme pendant qu'on tire */
  const trait = $('.vr-trait', vr), aire = $('.vr-aire', vr), point = $('.vr-point', vr), inp = $('input', vr), bouton = $('.vr-bouton', vr);
  const dessiner = (u) => { const k = Math.min(2, Math.floor(Math.max(0, u))), f = u - k, a = COURBES[k], b = COURBES[k + 1], y = (i) => 33 + (a[i] + (b[i] - a[i]) * f) * .54, l = a.map((_, i) => `${i ? 'L' : 'M'}${(i / 59 * 94).toFixed(2)} ${y(i).toFixed(2)}`).join(''); trait.setAttribute('d', l); aire.setAttribute('d', `${l}V100H0Z`); point.style.top = y(59) + '%'; vr.style.setProperty('--u', u.toFixed(3)); };
  const rail = poserRail($('.vr-rail', vr), { calme, dessiner, choisir: (k) => choisir(RYTHMES[k].id), cran(k) {
    inp.setAttribute('aria-valuetext', RYTHMES[k].nom); $$('.vr-noms button', vr).forEach((b, i) => b.classList.toggle('ici', i === k)); bouton.innerHTML = icone(RYTHMES[k].icone); $('.vr-vue span', vr).textContent = SUR[k]; for (const t of $$('.vr-tas', vr)) [...t.children].forEach((x, i) => x.classList.toggle('ici', i === k));
    if (!calme.matches) for (const x of $$('.vr-tas>.ici', vr)) x.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
  } }); for (const b of $$('[data-cran]', vr)) b.addEventListener('click', () => rail.mettre(+b.dataset.cran));

  /* le tri : on glisse le titre, ou on touche une pile. Nord dit pourquoi, puis le titre part sur la bonne pile */
  const papier = $('.vp-papier', vp), dit = $('.vp-dit', vp), nord = $('.vp-nord', vp), piles = $$('.vp-pile', vp); let k = 0, juste = 0, fait = false, doigt = null, combien = [0, 0];
  const humeur = (h) => { nord.dataset.humeur = h; nord.replaceChildren(); garnir(vp); }, ouvrir = (oui) => piles.forEach((b) => { b.disabled = !oui; });
  const arriver = () => { if (!calme.matches) papier.animate([{ opacity: 0, transform: 'translateY(34px) rotate(3deg) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.1,.35,1)' }); };
  const titre = () => { const x = TITRES[k]; fait = false; vp.classList.remove('su'); poser(papier, `<header><span>Titre d’exemple</span><span>${k + 1} sur 5</span></header><strong tabindex="-1">${x.t.replace('[', '<mark>').replace(']', '</mark>')}</strong>`); poser(dit, k ? 'Et celle-ci ?' : 'Elle compte si elle peut faire bouger un prix que vous suivez.'); ouvrir(true); arriver(); };
  const repondre = (r) => {
    if (fait || k >= 5) return; fait = true; const x = TITRES[k], ok = r === x.r; if (ok) juste++; ouvrir(false); vp.classList.add('su'); navigator.vibrate?.(ok ? 14 : [10, 40, 10]);
    papier.insertAdjacentHTML('beforeend', `<span class="vp-tampon ${x.r ? 'oui' : 'non'}">${x.r ? 'Elle compte' : 'Écartée'}</span><button type="button" class="bouton petit" data-suite aria-label="${k < 4 ? 'Nouvelle suivante' : 'Voir mon score'}"><span>${k < 4 ? 'Suivante' : 'Mon score'}</span>${icone('fleche')}</button>`); if (!calme.matches) $('.vp-tampon', papier).animate([{ transform: 'rotate(-20deg) scale(2)', opacity: 0 }, { transform: 'rotate(-6deg) scale(1)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    poser(dit, `<b>${ok ? 'Bien vu.' : 'Eh non.'}</b> ${x.d}${x.s ? ` <a href="${x.s[1]}" target="_blank" rel="noopener">${x.s[0]}</a>` : ''}`); humeur(ok ? 'joie' : 'doux'); $('[data-suite]', papier).focus({ preventScroll: true });
  };
  const fin = () => { vp.classList.remove('su'); vp.classList.add('fini'); poser(papier, `<header><span>Votre tri</span><span>${juste} sur 5</span></header><strong tabindex="-1">${juste >= 4 ? 'Vous avez l’œil.' : 'Pas si simple.'}</strong><p class="vp-fin"><a class="bouton petit" href="#/presse">Voir la presse triée</a><button type="button" class="lien-fort" data-encore>Rejouer</button></p>`); poser(dit, 'Je fais ce tri pour vous, tous les matins.'); humeur('fier'); arriver(); $('strong', papier).focus({ preventScroll: true }); };
  const suivante = async () => {
    const x = TITRES[k], b = piles[x.r], p = papier.getBoundingClientRect(), q = b.getBoundingClientRect(); if (!calme.matches) await Promise.race([papier.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${q.left + q.width / 2 - p.left - p.width / 2}px,${q.top + 24 - p.top - p.height / 2}px) rotate(${x.r ? 9 : -9}deg) scale(.14)`, opacity: .5 }], { duration: 340, easing: 'cubic-bezier(.5,0,.75,.4)' }).finished.catch(() => {}), new Promise((f) => setTimeout(f, 600))]);
    combien[x.r]++; b.style.setProperty('--n', Math.min(3, combien[x.r])); b.dataset.n = Math.min(3, combien[x.r]); if (!calme.matches) b.animate([{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,1.6,.5,1)' }); k++; if (k < 5) { titre(); humeur('guette'); $('strong', papier).focus({ preventScroll: true }); } else fin();
  };
  vp.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tri) repondre(+b.dataset.tri); else if ('suite' in b.dataset) { b.disabled = true; suivante(); } else if ('encore' in b.dataset) { k = juste = 0; combien = [0, 0]; for (const x of piles) delete x.dataset.n; vp.classList.remove('fini'); titre(); humeur('guette'); $('strong', papier).focus({ preventScroll: true }); } });
  papier.addEventListener('pointerdown', (e) => { if (!fait && k < 5 && !e.button) doigt = { x: e.clientX, y: e.clientY, dx: 0, va: false }; });
  papier.addEventListener('pointermove', (e) => { if (!doigt) return; const dx = e.clientX - doigt.x; if (!doigt.va) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - doigt.y)) return; doigt.va = true; papier.setPointerCapture(e.pointerId); papier.classList.add('tenu'); } doigt.dx = dx; papier.style.transform = `translateX(${dx}px) rotate(${(dx / 24).toFixed(2)}deg)`; vp.dataset.vers = Math.abs(dx) < 56 ? '' : dx > 0 ? '1' : '0'; });
  const lacher = () => { if (!doigt) return; const { va, dx } = doigt; doigt = null; papier.classList.remove('tenu'); papier.style.transform = ''; vp.dataset.vers = ''; if (va && Math.abs(dx) >= 56) repondre(dx > 0 ? 1 : 0); }; papier.addEventListener('pointerup', lacher); papier.addEventListener('pointercancel', lacher);
  let la = false, ici = false; new IntersectionObserver(([e]) => { ici = e.isIntersecting; }, { rootMargin: '-24% 0px -44% 0px' }).observe(vp);
  const oeil = new IntersectionObserver(([e]) => { la = e.isIntersecting; if (la && !nord.firstChild) garnir(vp); nord.classList.toggle('la', la); }, { rootMargin: '-60px 0px -88px 0px', threshold: .55 }); oeil.observe($('.vp-siege', vp));
  titre(); return { get nordLa() { return la || ici; }, teindre: (style) => { const u = vr.style.getPropertyValue('--u'); vr.style.cssText = style; vr.style.setProperty('--u', u); } };
}
