// L'ordre fictif, pour qui débute ou a les bases : de quel côté, combien, où je sors si j'ai tort, où je sors si j'ai raison.
// Un achat gagne quand le prix monte ; une vente à découvert (SHORT), quand il baisse : les mêmes deux prix de sortie, chacun de l'autre côté. Qui trade déjà a son ordre à lui, dans pro.js.
import { $, $$, poser, calme, borne, attendre, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, serie } from '../mondes.js';
import { euros, signe, nb, total, laLigne, valeur, poids, quantite, desFrais, taxeDuJour, teint } from './compte.js';
import { acheter, maximum, facture, MINIMUM } from '../donnees/actes.js';
import { symboleDe } from '../donnees/symboles.js';
import { scoreIci } from '../donnees/signes.js';
import { bougies, manque, recue, suite, vite } from './moteur.js';
import { lireBougies } from '../donnees/cours.js';
import { ordreFerme, prixFige } from './ferme.js';
import { sortiesDe } from './depart.js';
import { gout } from './gouts.js';
import { rythmeDe } from './rythme.js';
import { sur } from './reperes.js';
import { epure } from './simple.js';
import { prixRond } from './marches.js';
import { vendreActif } from './vendre.js';
import { scoreEnLigne } from './score.js';
import { vers, penche, choixCote, presserCote, coteDit, dejaEnFace, ouvrirDecouvert } from './decouvert.js';
import { aQuand, accorderFin, caseFin, finDe } from './a-l-heure.js';

// les mots de chaque sens : le bouton, ce que Nord fait à la sortie, et ce qui se lit une fois l'ordre passé
const MOTS = {
  LONG: { ordre: (m) => `Acheter pour ${m} €`, fait: 'Acheté', sort: 'vend', vers: ['descend', 'monte'], vide: 'Vendez d’abord', cout: 'L’achat a coûté', pourquoi: 'Pourquoi cet achat ?', encore: 'Acheter encore', place: (m, a) => `Vous avez placé ${m} fictifs ${sur(a)}.` },
  SHORT: { ordre: (m) => `Vendre à découvert pour ${m} €`, fait: 'Vendu à découvert', sort: 'rachète', vers: ['monte', 'descend'], vide: 'Il ne vous reste rien', cout: 'La vente a coûté', pourquoi: 'Pourquoi cette vente ?', encore: 'Passer un autre ordre', place: (m, a) => `Vous avez vendu à découvert ${m} fictifs ${sur(a)}.` },
};

/** somme : ce que l'on a déjà dit vouloir placer, en euros. cote : LONG, ou SHORT pour commencer du côté de la baisse. plage : les heures choisies dans le scanner, [8, 19] ; la position se referme à la fin. voulu : les sorties déjà dites, { stop, but }, en prix. */
export const ouvrirTicket = (ctx, a, somme, cote, plage, voulu) => ctx.tiroir(`<h2 tabindex="-1" class="invisible">Un ordre ${sur(a)}</h2><div data-ticket></div>`, { classe: 'tiroir-ticket', monter: (d, clore) => ticket($('[data-ticket]', d), ctx, a, clore, somme, cote, plage, voulu) });

export function ticket(el, ctx, a, fermer, somme = 0, cote = 'LONG', plage = null, voulu = null) {
  // chez soi, sans prix du moment, pas d'ordre : on attend qu'il arrive, et on le dit
  if (ctx.c.vrai && (a.prix === null || a.ancien)) {
    let fin = null; const dire = () => poser(el, `<div class="t-boite t-sans"><div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small>${prixDe(a)}</small></p></div><p class="doux" role="status">${a.muet ? 'La source n’a pas de prix en ce moment. Sans prix, pas d’ordre.' : 'Le prix arrive…'}</p></div>`); dire();
    const la = ctx.auCours((ids) => { if (!ids.has(a.id) || fin) return; if (a.prix === null || a.ancien) { dire(); return; } la(); fin = ticket(el, ctx, a, fermer, somme, cote, plage, voulu); }); return () => { la(); fin?.(); };
  }
  const c = ctx.c, sobre = epure(c), r = rythmeDe(c), heure = finDe(a, plage), dansLaJournee = () => heure.jour || vite(r.bougie); // revendu le jour même, un achat ne garde pas de taxe
  const { bougie, brut, pas, rond, ...depart } = sortiesDe(c, a.id, heure.bouge), pc = (v) => nb(v, v % 1 ? (pas < .1 || pas === .25 ? 2 : 1) : 0);

  // ce qui dépend du côté : la ligne déjà tenue, ses sorties, ce que l'on peut mettre, et jusqu'où chaque prix peut aller
  let sens, s, mots, p0, deja, maxi, sien, max; const q = { mise: 0, stop: 0, but: 0 };
  function regler(neuf) {
    sens = neuf; s = vers(sens); mots = MOTS[sens]; p0 = laLigne(c, a.id, sens); deja = p0 ? Math.abs(poids(p0)) : 0; maxi = maximum(c, a, sens);
    const ecart = (v) => +(Math.abs(v / a.prix - 1) * 100).toFixed(2); sien = p0 && p0.stop && p0.but && s * (a.prix - p0.stop) > 0 && s * (p0.but - a.prix) > 0 ? { stop: ecart(p0.stop), but: ecart(p0.but) } : null; // on en a déjà : les sorties choisies restent, et valent pour le tout
    Object.assign(q, depart, sien); if (voulu && neuf === cote) for (const k of ['stop', 'but']) if (voulu[k]) q[k] = ecart(voulu[k]);
    max = { stop: Math.min(95, Math.max(rond(brut * 4), 2, q.stop)), but: Math.max(rond(brut * 8), 4, q.but) }; if (s < 0) max.but = Math.min(95, max.but); // un prix ne descend pas sous zéro ; à découvert, tout est perdu quand il a doublé
  }
  regler(cote); q.mise = somme || Math.min(gout(c, 'mise'), Math.floor(maxi));
  const bouge = (k) => (k === 'but' ? s : -s) * q[k], sortie = (k) => (sien && q[k] === sien[k] ? p0[k] : +(a.prix * (1 + bouge(k) / 100)).toPrecision(6)), PRIX = 'Changer les prix où Nord ferme pour vous';

  // dans la page, le nom et le prix sont déjà en grand à côté : le ticket commence par le choix, et l'argent disponible se lit près du montant
  poser(el, `<div class="t-boite${sobre ? ' t-simple' : ''}">${fermer ? `<div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small data-px="${a.id}">${prixDe(a)}</small></p><small>Il vous reste<b>${euros(c.especes)}</b></small></div>` : ''}<div class="t-dort"></div>
    ${choixCote(c, sens)}<p class="t-dit" aria-live="polite"></p><div class="t-autre"></div>
    <label class="t-mise"><span>Combien ?${fermer ? '' : `<small>sur ${euros(c.especes)}</small>`}</span><span class="t-champ"><input type="text" inputmode="decimal" value="${String(q.mise).replace('.', ',')}" maxlength="7" autocomplete="off" aria-label="Montant en euros fictifs"><i>€</i></span></label><div class="t-puces">${[100, 250, 500, 1000].map((v) => `<button type="button" data-mise="${v}">${nb(v, 0)} €</button>`).join('')}</div>
    ${sobre ? `<div class="t-phrase"><p aria-live="polite"></p><button type="button" class="lien-simple" data-changer aria-expanded="false" aria-label="${PRIX}">Changer</button></div>` : ''}<div class="t-zones"><svg aria-hidden="true"><rect class="z-gain"/><rect class="z-perte"/><path class="z-prix"/><path class="z-ici"/><g class="z-main but"><path/><circle r="13"/><path class="z-fleches" d="M-4 -3l4 -4 4 4M-4 3l4 4 4 -4"/></g><g class="z-main stop"><path/><circle r="13"/><path class="z-fleches" d="M-4 -3l4 -4 4 4M-4 3l4 4 4 -4"/></g></svg><span class="z-nom but"></span><span class="z-nom stop"></span></div>
    <div class="t-sorties">${[['stop', 'Si vous avez tort', 'moins', 'tort'], ['but', 'Si vous avez raison', 'plus', 'raison']].map(([k, t, x, d]) => `<div class="t-sortie ${k}"><p id="pas-${k}">${t}</p><b class="${x}" data-${d}></b><span role="group" aria-labelledby="pas-${k}"><button type="button" data-pas="${k}" data-d="-1" aria-label="${k === 'stop' ? 'Stop' : 'Objectif'} plus près">−</button><output aria-live="polite"></output><button type="button" data-pas="${k}" data-d="1" aria-label="${k === 'stop' ? 'Stop' : 'Objectif'} plus loin">+</button></span></div>`).join('')}</div>${caseFin(c, a, heure, sens)}<p class="t-avis" aria-live="polite"></p>${c.vrai && !sobre ? '<p class="t-frais"></p>' : ''}<button type="button" class="bouton plein-large" data-valider></button><div class="t-score"></div></div>`);
  const champ = $('input', el), zone = $('.t-zones', el), svg = $('svg', zone), ok = $('[data-valider]', el), avis = $('.t-avis', el), lignefrais = $('.t-frais', el), courbe = () => (heure.f ? (!c.vrai || recue(a.id, 'q') ? suite(a.id, 'q').c.slice(-40) : [a.prix, a.prix]) : !c.vrai ? serie(a, 34, 3, 2) : vite(bougie) ? suite(a.id, bougie).c.slice(-40) : bougies(a.id).c.slice(-34)); let vals = courbe();

  /* ---------- le dessin : le prix, puis les deux zones ---------- */
  // jusqu'à ce soir, les zones sont petites : à côté, le prix se lit par quarts d'heure, dès qu'ils arrivent
  const affiner = () => { if (c.vrai && heure.f && manque(a.id, 'q')) lireBougies([[a.id, 'q']]).then(() => { if (!zone.isConnected || !recue(a.id, 'q')) return; vals = courbe(); vals[vals.length - 1] = a.prix; dessiner(); }, () => {}); }; if (!sobre) affiner();
  // ce que l'on montre, en % du prix : jusqu'où vers le haut, jusqu'où vers le bas, l'objectif, le stop
  let vu = null, tient = null, course = 0;
  const cadre = () => { const H = Math.max(60, zone.clientHeight), [haut, bas] = s > 0 ? [q.but, q.stop] : [q.stop, q.but], h = Math.max(haut, bas * .35), b = Math.max(bas, haut * .35), m = 18 * (h + b) / (H - 36); return [h + m, b + m, bouge('but'), bouge('stop')]; }, Y = (pr, H) => H * (vu[0] - (pr / a.prix - 1) * 100) / (vu[0] + vu[1]), A = (x, H) => H * (vu[0] - x) / (vu[0] + vu[1]);
  function dessiner() {
    const W = zone.clientWidth, H = zone.clientHeight; if (!W) return; if (!vu) vu = cadre(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const X = W * .52, y0 = A(0, H), yb = A(vu[2], H), ys = A(vu[3], H);
    for (const [k, y] of [['.z-gain', yb], ['.z-perte', ys]]) { const e = $(k, svg); e.setAttribute('x', X); e.setAttribute('width', W - X); e.setAttribute('y', Math.min(y, y0)); e.setAttribute('height', Math.abs(y - y0)); }
    $('.z-prix', svg).setAttribute('d', vals.map((v, i) => `${i ? 'L' : 'M'}${(i * X / (vals.length - 1)).toFixed(1)} ${borne(Y(v, H), -H, 2 * H).toFixed(1)}`).join('')); $('.z-ici', svg).setAttribute('d', `M${X} ${y0}H${W}`);
    for (const [k, y] of [['but', yb], ['stop', ys]]) { const m = $('.z-main.' + k, svg); m.setAttribute('transform', `translate(0 ${y})`); m.firstElementChild.setAttribute('d', `M${X} 0H${W}`); for (const e of [...m.children].slice(1)) e.setAttribute('transform', `translate(${W - 26} 0)`); const n = $('.z-nom.' + k, zone); n.style.top = y + 'px'; n.innerHTML = `${k === 'but' ? 'Objectif' : 'Stop'} <b>${prixDe(a, a.prix * (1 + bouge(k) / 100))}</b>`; }
  }
  // d'un réglage à l'autre, tout glisse. D'un côté à l'autre aussi : l'objectif passe dessous, le stop passe dessus
  const recadrer = (ms = 320) => { const de = vu, but = cadre(), t0 = performance.now(); cancelAnimationFrame(course); if (calme.matches || !de || !zone.clientWidth) { vu = zone.clientWidth ? but : null; dessiner(); return; } (function va(n) { const u = borne((n - t0) / ms), e = 1 - Math.pow(1 - u, 3); vu = de.map((x, i) => x + (but[i] - x) * e); dessiner(); if (u < 1) course = requestAnimationFrame(va); })(t0); };
  const tout = () => { if (vu) { vu[2] = bouge('but'); vu[3] = bouge('stop'); } dessiner(); dire(); };

  /* ---------- les mots ---------- */
  let humeur = '';
  // ce qui ne change qu'avec le côté
  function situer() {
    const x = scoreIci(a.id), dort = ordreFerme(a, { vente: s < 0 }); poser($('.t-dort', el), dort ? `<p class="t-ferme">${icone('sablier')}<span>${dort}</span></p>` : ''); poser($('.t-dit', el), coteDit(c, sens)); poser($('.t-autre', el), dejaEnFace(c, a, sens)); poser($('.t-score', el), x ? scoreEnLigne(x, penche(sens)) : '');
    for (const b of $$('[data-mise]', el)) b.disabled = +b.dataset.mise > maxi + .005;
  }
  function dire() {
    const rien0 = maxi < MINIMUM, trop = q.mise > maxi + .005, rien = !(q.mise >= MINIMUM), F = facture(c, a, trop || rien ? 0 : q.mise, p0, sens), taxe = dansLaJournee() ? 0 : F.taxe, frais = F.achat + F.vente, couts = frais + taxe;
    // ce que l'on aurait en sortant là, tout payé, la ligne d'avant comprise ; puis ce que l'on risque à partir de maintenant
    const auPrix = (k) => q.mise * s * bouge(k) / 100 - couts + (p0 ? valeur(p0, a.prix * (1 + bouge(k) / 100)) - p0.mise - (p0.frais || 0) + taxeDuJour(p0, c) : 0), tort = auPrix('stop'), raison = auPrix('but'), part = ((q.mise + deja) * q.stop / 100 + couts) / total(c) * 100;
    for (const k of ['but', 'stop']) $(`.t-sortie.${k} output`, el).textContent = `${bouge(k) > 0 ? '+' : '−'}${pc(q[k])}\u202f%`;
    for (const [z, v] of [[$('[data-tort]', el), tort], [$('[data-raison]', el), raison]]) { z.textContent = signe(v); z.className = teint(v); } for (const b of $$('[data-mise]', el)) b.setAttribute('aria-pressed', +b.dataset.mise === q.mise);
    ok.textContent = rien0 ? mots.vide : trop ? 'Il ne vous reste pas assez' : rien ? 'Au moins 10 €' : typo(mots.ordre(nb(q.mise, q.mise % 1 ? 2 : 0))); ok.classList.toggle('pale', trop || rien); accorderFin(el, c, a, heure, sens);
    if (lignefrais) poser(lignefrais, trop || rien ? '' : `<span>Frais, aller et retour : <b>${euros(F.ordre, 2)}</b></span>${F.taxe ? `<span>Taxe à l’achat : <b>${euros(F.taxe, 2)}</b>, rendue ${heure.jour ? 'ce soir : la position se referme' : 'si vous revendez'} aujourd’hui</span>` : ''}`);
    const mange = !p0 && couts >= raison, h = trop || rien ? '' : part > 2 ? 'gros' : mange ? 'frais' : q.but < q.stop ? 'inverse' : 'bon', qui = deja ? 'Avec ce que vous avez déjà, vous risquez encore' : 'Vous risquez', des = deja ? ', à partir de maintenant' : '';
    avis.textContent = typo(rien0 ? 'Il ne vous reste rien à placer.' : h === 'gros' ? `${qui} ${nb(part, 1)} % de votre compte${des || ' sur un seul essai'}. C’est beaucoup.` : h === 'frais' ? (raison <= 0 ? 'L’objectif est trop près : les frais prendraient tout le gain.' : 'L’objectif est tout près : les frais prendraient plus de la moitié du gain.') : h === 'inverse' ? 'Vous risquez plus que vous n’espérez gagner.' : h === 'bon' ? `${qui} ${part < .01 ? 'moins de 0,01' : nb(part, part < .1 ? 2 : 1)} % de votre compte${des}. ${part <= 1 ? 'Raisonnable.' : 'Ça va encore.'}` : ''); avis.className = 't-avis ' + (h === 'frais' ? 'inverse' : h);
    if (sobre) { // une phrase au lieu de deux cases
      const pese = (v) => (v < .995 ? 'moins de 1 €' : `environ ${euros(v, 0)}`), fin = deja ? ' en tout' : '', donne = (v) => `vous ${v < 0 ? 'perdez' : 'gagnez'} <b>${pese(Math.abs(v))}</b>${fin}`, dont = !p0 && couts >= .005 ? `, dont ${desFrais(frais, taxe)}` : '', a1 = `<b>${prixRond(a, sortie('stop'))}</b>`, a2 = `<b>${prixRond(a, sortie('but'))}</b>`, [v1, v2] = mots.vers;
      poser($('.t-phrase p', el), trop || rien ? `Nord ${mots.sort} pour vous si le prix ${v1} à ${a1}, ou s’il ${v2} à ${a2}.` : `Si le prix ${v1} à ${a1}, Nord ${mots.sort} : ${donne(tort)}${tort < 0 ? dont : ''}. S’il ${v2} à ${a2}, il ${mots.sort} aussi : ${raison > 0 || p0 ? donne(raison) : 'les frais prennent tout le gain'}.${heure.f && heure.oui ? ` <span class="t-sinon">Sinon, il ${mots.sort} ${aQuand(heure.f.t)}.</span>` : ''}`);
    }
    if (h !== humeur) { if (humeur !== '' || h !== 'bon') { ctx.humeur(h === 'gros' ? 'surprise' : h === 'bon' ? 'doux' : 'cherche'); ctx.mot(h === 'gros' ? 'Doucement !' : h === 'frais' ? 'Et les frais ?' : h === 'inverse' ? 'Vous êtes sûr ?' : 'Là, d’accord.'); } humeur = h; }
  }

  /* ---------- les gestes ---------- */
  const obs = new ResizeObserver(dessiner), fil = new AbortController(); let encore = null; obs.observe(zone);
  function tourner(neuf) { if (neuf === sens || ok.dataset.va) return; regler(neuf); presserCote(el, sens); situer(); dire(); recadrer(460); ctx.humeur('montre', 1, 1.8); ctx.mot(s > 0 ? 'S’il monte, vous gagnez.' : 'S’il baisse, vous gagnez.'); }
  // ce que l'on lit est ce qui sera placé : 1.000 devient 1000, le reste s'efface
  champ.addEventListener('input', () => { let t = champ.value.replace(/[^\d,.]/g, ''); if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); else if (!/^\d{1,3}\.\d{0,3}$/.test(t)) t = t.replace(/\./g, ',').replace(/,(?=.*,)/g, '').replace(/^(\d*,\d{2}).+$/, '$1'); if (t !== champ.value) champ.value = t; const v = parseFloat(t.replace(',', '.')); q.mise = Number.isFinite(v) ? Math.round(v * 100) / 100 : 0; dire(); }); champ.addEventListener('change', () => { champ.value = champ.value.replace('.', ','); }); champ.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); ok.focus(); }); champ.addEventListener('focus', () => { champ.select(); ctx.viser(champ, 2500); });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.cote) tourner(b.dataset.cote); else if (b.dataset.mise) { q.mise = +b.dataset.mise; champ.value = b.dataset.mise; dire(); }
    else if ('dec' in b.dataset) ouvrirDecouvert(ctx, a);
    else if (b.dataset.fermerFace) { const face = b.dataset.fermerFace; if (!fermer) { vendreActif(ctx, a.id, null, face); return; } fermer(); setTimeout(() => vendreActif(ctx, a.id, null, face), calme.matches ? 0 : 260); }
    else if ('changer' in b.dataset) { const ouvert = $('.t-boite', el).classList.toggle('t-simple') === false; b.setAttribute('aria-expanded', ouvert); b.textContent = ouvert ? 'Refermer' : 'Changer'; b.setAttribute('aria-label', ouvert ? 'Refermer les réglages' : PRIX); vu = null; dessiner(); if (ouvert) affiner(); if (ouvert) $('.t-sorties', el).scrollIntoView({ block: 'nearest', behavior: calme.matches ? 'auto' : 'smooth' }); }
    else if (b.dataset.pas) { const k = b.dataset.pas; q[k] = borne(+(q[k] + pas * +b.dataset.d).toFixed(2), pas, max[k]); dire(); recadrer(); ctx.viser(zone, 1500); }
    else if ('valider' in b.dataset) {
      if (b.classList.contains('pale') || b.dataset.va) { if (!calme.matches && !b.dataset.va) b.animate([0, -7, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 }); champ.focus(); return; } b.dataset.va = 1; const o = { stop: sortie('stop'), but: sortie('but'), fin: heure.t }; if (c.vrai) { b.setAttribute('aria-busy', 'true'); b.textContent = 'Un instant…'; }
      const r2 = await acheter(c, a.id, q.mise, o.stop, o.but, sens, o.fin); b.removeAttribute('aria-busy');
      if (!r2.ok) { delete b.dataset.va; if (!c.vrai) return; if (r2.code === 'heure') heure.lire(); if (!el.isConnected) { ctx.dire(r2.motif); return; } dire(); avis.textContent = typo(r2.motif); avis.className = 't-avis gros'; ctx.humeur('peine', 1, 1.8); ctx.surveiller(); return; }
      ctx.garder(); ctx.racine.dispatchEvent(new CustomEvent('achat')); if (!el.isConnected) { ctx.dire(`C’est fait : ${euros(q.mise)} fictifs ${sur(a)}${s < 0 ? ', à la baisse' : ''}.`); return; }
      b.classList.add('fait'); b.innerHTML = `${icone('coche')}<span class="invisible">${mots.fait}</span>`; ctx.humeur('joie'); ctx.mot('C’est parti !'); await attendre(calme.matches ? 60 : 820); if (el.isConnected) recu(o, r2);
    }
  }, { signal: fil.signal });
  el.addEventListener('change', (e) => { if (!e.target.matches('[data-fin]')) return; heure.oui = e.target.checked; dire(); ctx.mot(heure.oui ? 'Je m’en occupe.' : 'D’accord, on la garde.'); }, { signal: fil.signal });
  // les deux lignes se tirent à la main
  zone.addEventListener('pointerdown', (e) => { const g = zone.getBoundingClientRect(), y = e.clientY - g.top; if (!vu || e.clientX - g.left < g.width * .42) return; tient = Math.abs(y - A(bouge('but'), g.height)) < Math.abs(y - A(bouge('stop'), g.height)) ? 'but' : 'stop'; zone.setPointerCapture(e.pointerId); zone.classList.add('tenue-' + tient); cancelAnimationFrame(course); tirer(e); });
  const tirer = (e) => { if (!tient) return; const g = zone.getBoundingClientRect(), v = vu[0] - borne(e.clientY - g.top, 4, g.height - 4) / g.height * (vu[0] + vu[1]); q[tient] = borne(+(Math.round((tient === 'but' ? s : -s) * v / pas) * pas).toFixed(2), pas, max[tient]); ctx.viser([e.clientX, e.clientY], 900); tout(); }; const lache = () => { if (!tient) return; zone.classList.remove('tenue-but', 'tenue-stop'); tient = null; recadrer(); }; zone.addEventListener('pointermove', tirer); zone.addEventListener('pointerup', lache); zone.addEventListener('pointercancel', lache);

  /* ---------- l'ordre est passé ---------- */
  function recu(o, r2) {
    const m = euros(q.mise), titres = a.monde === 'devises' ? (s < 0 ? ', à découvert' : '') : `, soit ${quantite({ id: a.id, mise: q.mise, px: r2.prix || a.prix, ...(s < 0 ? { decouvert: true, simple: false, sens, levier: 1 } : {}) })}`;
    const apres = [r2.frais + (r2.taxe || 0) > .004 && `${mots.cout} ${desFrais(r2.frais, r2.taxe)} : ${deja ? 'c’est déjà compté' : 'votre ligne commence un peu dans le rouge, c’est normal'}.`, !sobre && r2.taxe > .004 && 'La taxe vous est rendue si vous revendez aujourd’hui.', prixFige(a)].filter(Boolean);
    poser(el, `<div class="recu"><i class="photo" data-humeur="joie" aria-hidden="true"></i><h2 tabindex="-1">C’est fait.</h2><p>${sobre ? `${mots.place(m, a)} Nord ${mots.sort} pour vous si le prix ${mots.vers[0]} à ${prixRond(a, o.stop)}, ou s’il ${mots.vers[1]} à ${prixRond(a, o.but)}.${o.fin ? ` Sinon, il ${mots.sort} ${aQuand(o.fin)}.` : ''}` : `${m} fictifs ${sur(a)}${titres}. Vous sortez à ${prixDe(a, o.stop)} si vous avez tort, à ${prixDe(a, o.but)} si vous avez raison${o.fin ? `, et ${aQuand(o.fin)} au plus tard` : ''}.`}</p>${apres.length ? `<p class="recu-frais">${apres.join(' ')}</p>` : ''}<form class="noter"><input type="text" maxlength="140" aria-label="${mots.pourquoi}" placeholder="${mots.pourquoi}" autocomplete="off"><button type="submit" class="rond-fort" aria-label="Noter dans le journal">${icone('envoyer')}</button></form><p class="doux">Une phrase maintenant, et vous comprendrez vos choix dans un mois.</p><button type="button" class="bouton encre plein-large" data-fini>Voir mon compte</button>${fermer ? '' : `<button type="button" class="lien-simple" data-encore>${mots.encore}</button>`}</div>`);
    ctx.garnir(el); $('h2', el).focus({ preventScroll: true }); if (!calme.matches) el.firstElementChild.animate([{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1,.3,1)' });
    $('form', el).addEventListener('submit', (ev) => { ev.preventDefault(); const i = $('input', ev.target), t = i.value.trim(); if (!t) { i.focus(); return; } c.notes.unshift({ q: a.n, t, j: Date.now(), s: symboleDe(a.id) }); if (!c.blocs.includes('journal')) c.blocs.splice(c.blocs.indexOf('actifs') + 1 || c.blocs.length, 0, 'journal'); ctx.garder(); ev.target.outerHTML = `<p class="note-faite">${icone('coche')}<span>Noté dans ${c.vrai ? '<a href="/journal">votre journal</a>' : 'votre journal'}.</span></p>`; ctx.humeur('fier'); });
    $('[data-fini]', el).addEventListener('click', () => { fermer?.(); ctx.aller(`accueil/actifs/${a.id}`); }); $('[data-encore]', el)?.addEventListener('click', () => { fil.abort(); obs.disconnect(); ctx.racine.removeEventListener('dossier', dossier); encore = ticket(el, ctx, a, undefined, 0, sens, heure.plage); $('input', el).focus({ preventScroll: true }); });
  }

  // chez soi, le prix bouge pendant que l'on règle : les sorties suivent, sauf sous le doigt
  const veille = c.vrai ? ctx.auCours((ids) => { if (!ids.has(a.id) || tient || ok.dataset.va || !zone.isConnected) return; vals[vals.length - 1] = a.prix; tout(); }) : null;
  const dossier = () => { if (zone.isConnected && !ok.dataset.va) situer(); }; ctx.racine.addEventListener('dossier', dossier); // le score arrive un peu après la page
  situer(); tout(); return () => { fil.abort(); obs.disconnect(); cancelAnimationFrame(course); veille?.(); ctx.racine.removeEventListener('dossier', dossier); encore?.(); };
}
