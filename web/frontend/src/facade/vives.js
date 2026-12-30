// Les deux cases vivantes de « Tout est à un clic » : tirer le levier du rythme, et toucher un actif pour lire ses actualités.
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

/* ---------- les actualités : on touche un actif, sa courte liste change ---------- */
// Des titres d'exemple, écrits comme des suppositions : rien n'est inventé sur une vraie entreprise. Chacun dit, en mots simples, ce qu'il peut faire au prix.
const ACTUS = [
  ['Bitcoin', [['Un influenceur le dit : le bitcoin va exploser', 'C’est un avis, pas un fait. Le prix peut bouger une heure, puis oublier.'], ['Un grand pays veut encadrer les cryptos', 'Des règles plus dures font souvent peur : le prix peut baisser.'], ['De grands fonds achètent du bitcoin', 'Plus d’acheteurs, pas plus de bitcoins : le prix a plutôt tendance à monter.']]],
  ['Apple', [['Apple publie ses résultats du trimestre', 'Meilleurs que prévu, le prix monte souvent. Moins bons, il baisse souvent.'], ['L’inflation ralentit plus que prévu', 'Une bonne surprise : beaucoup d’actions ont plutôt tendance à monter.'], ['Les droits de douane augmentent', 'Fabriquer ou vendre peut coûter plus cher : le prix peut baisser.']]],
  ['Or', [['Des banques centrales achètent plus d’or', 'Plus d’acheteurs, pas plus d’or : le prix a plutôt tendance à monter.'], ['Le dollar prend de la valeur', 'L’or se paie en dollars. Il coûte plus cher ailleurs, et peut baisser.'], ['Les placements sûrs rapportent moins', 'L’or ne verse rien, mais il attire quand le reste rapporte peu. Il peut monter.']]],
  ['Pétrole', [['Les pays producteurs vont pomper moins de pétrole', 'Moins de pétrole, autant d’acheteurs : le prix a plutôt tendance à monter.'], ['Un hiver doux s’annonce en Europe', 'On se chauffe moins, on en achète moins : le prix peut baisser.'], ['Les voitures électriques se vendent mieux', 'Moins d’essence à prévoir : le prix peut baisser.']]],
];
const lignes = (k) => ACTUS[k][1].map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join('');
const htmlActus = () => `<h3>Vos actualités</h3><p>Toutes les actualités, choisies selon vos actifs.</p>
  <div class="va-actifs" role="group" aria-label="Choisissez un actif">${ACTUS.map(([n], i) => `<button type="button" data-actu="${i}" aria-pressed="${!i}">${n}</button>`).join('')}</div>
  <ul class="va-liste" aria-live="polite">${lignes(0)}</ul>
  <div class="va-bas"><a class="lien-fort" href="#/presse">Lire les actualités${icone('fleche')}</a><small>Titres d’exemple</small></div>`;

export function creerVives({ z, calme, typoDans, choisir }) {
  z.innerHTML = `<article class="vive v-rythme entre">${htmlRythme(2)}</article><article class="vive v-actus entre" style="--i:1">${htmlActus()}</article>`; typoDans(z); relier(z);
  const [vr, va] = z.children;

  /* le levier : la courbe se transforme pendant qu'on tire */
  const trait = $('.vr-trait', vr), aire = $('.vr-aire', vr), point = $('.vr-point', vr), inp = $('input', vr), bouton = $('.vr-bouton', vr);
  const dessiner = (u) => { const k = Math.min(2, Math.floor(Math.max(0, u))), f = u - k, a = COURBES[k], b = COURBES[k + 1], y = (i) => 33 + (a[i] + (b[i] - a[i]) * f) * .54, l = a.map((_, i) => `${i ? 'L' : 'M'}${(i / 59 * 94).toFixed(2)} ${y(i).toFixed(2)}`).join(''); trait.setAttribute('d', l); aire.setAttribute('d', `${l}V100H0Z`); point.style.top = y(59) + '%'; vr.style.setProperty('--u', u.toFixed(3)); };
  const rail = poserRail($('.vr-rail', vr), { calme, dessiner, choisir: (k) => choisir(RYTHMES[k].id), cran(k) {
    inp.setAttribute('aria-valuetext', RYTHMES[k].nom); $$('.vr-noms button', vr).forEach((b, i) => b.classList.toggle('ici', i === k)); bouton.innerHTML = icone(RYTHMES[k].icone); $('.vr-vue span', vr).textContent = SUR[k]; for (const t of $$('.vr-tas', vr)) [...t.children].forEach((x, i) => x.classList.toggle('ici', i === k));
    if (!calme.matches) for (const x of $$('.vr-tas>.ici', vr)) x.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
  } }); for (const b of $$('[data-cran]', vr)) b.addEventListener('click', () => rail.mettre(+b.dataset.cran));

  /* les actualités : la liste de l'actif touché, tout de suite */
  const liste = $('.va-liste', va); va.addEventListener('click', (e) => {
    const b = e.target.closest('[data-actu]'); if (!b || b.getAttribute('aria-pressed') === 'true') return; for (const x of $$('[data-actu]', va)) x.setAttribute('aria-pressed', x === b);
    liste.innerHTML = lignes(+b.dataset.actu); typoDans(liste); if (!calme.matches) [...liste.children].forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 70 * i, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.25,1)' }));
  });
  return { teindre: (style) => { const u = vr.style.getPropertyValue('--u'); vr.style.cssText = style; vr.style.setProperty('--u', u); } };
}
