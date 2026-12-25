// Rejouer une séance : les bougies naissent une à une, on achète, on sort. Nord tient debout sur le prix et compte les frais.
import { $, $$, borne, calme, poser, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, varDe } from '../mondes.js';
import { actif, euros, signe, nb } from './compte.js';
import { suite, ordinaire, frais, ind, PARJOUR, exigerPrix } from './moteur.js';
import { CADENCE } from './strategie.js';
import { RYTHMES, rythmeDe, rapide, poidsFrais } from './rythme.js';
import { chandelles, lHeure, leJour } from './bougies.js';
import { epure } from './simple.js';
import { seanceBrut } from './temps-brut.js';
import { chezSoi } from '../adresses.js';

const MISE = 1000, trace = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}"/></svg>`, PAUSE = trace('M9 6v12M15 6v12'), JOUER = trace('M8 5.500l10 6.500-10 6.500z');
const lui = (id) => actif(id) || actif('btc'), rythme = (c) => { const r = rythmeDe(c); return rapide(r) ? r : RYTHMES[1]; }, heure = (S, i) => parseInt(lHeure(S.t[i]), 10), coute = (id) => 2 * MISE * frais(id);
// d'où l'on vient : la croix y ramène. On le lit avant que l'adresse change ; si le navigateur ne garde rien, on regarde l'écran qui s'en va
let dOu = 'jouer'; const venir = (id) => { const e = history.state?.espace || '', part = document.querySelector('.ecran-bande.part'); if (/^seance/.test(e)) return dOu; return dOu = /^(actif|jouer|accueil|marches|apprendre|nord)\b/.test(e) ? e : part?.classList.contains('e-actif') ? `actif/${id}` : 'jouer'; };
let voulue = null; // la séance à rejouer telle quelle ; sinon, on en tire une au hasard

// une séance au hasard, assez longue pour être rejouée : une demi-journée de fête, ou un jour sans échanges, ne se joue pas
export const auHasard = (S) => { const D = S.debuts, l = D.slice(1, -1).map((_, i) => i + 1), long = l.map((j) => D[j + 1] - D[j]).sort((x, y) => y - x)[Math.floor(l.length / 4)], bonnes = l.filter((j) => D[j + 1] - D[j] >= long * .7); return bonnes[Math.floor(Math.random() * bonnes.length)] ?? 1; };
/* Un morceau de séance passée, jamais celle d'aujourd'hui. i0 : la dernière bougie déjà là. i1 : la dernière de toutes. */
export function plan(id, r, j, long) { // long : la séance jusqu'au bout, même en 5 minutes
  const a = lui(id), b = r.bougie, S = suite(a.id, b), D = S.debuts, jour = j ?? auHasard(S), d0 = D[jour], d1 = D[jour + 1] - 1, libre = !['europe', 'usa', 'asie'].includes(a.monde); let i0 = d0 + (b === 'm' ? 5 : 1), i1 = d1;
  if (libre) { const de = b === 'm' ? 14 : 9; for (let i = d0; i < d1; i++) if (heure(S, i) === de) { i0 = i; break; } if (b === 'q' || long) for (let i = i0; i < d1; i++) if (heure(S, i) === 22) { i1 = i; break; } } if (b === 'm' && !long) i1 = Math.min(d1, i0 + 60);
  let h = -Infinity, l = Infinity; for (let i = D[jour - 1]; i < d0; i++) { if (S.h[i] > h) h = S.h[i]; if (S.l[i] < l) l = S.l[i]; } return { S, b, jour, i0, i1, hier: { h, l }, amp: ind.amplitude(a.id, b) };
}
// ce que laisse un achat : le prix d'un côté, les frais de l'autre
const auCentime = (x) => Math.round(x * 100) / 100;
export const compte = (id, px, sortie) => { const f = frais(id), v = MISE * sortie / px; return { prix: auCentime(v - MISE), frais: auCentime(MISE * f + v * f) }; };
const net = (v) => (Math.abs(v) < .005 ? euros(0) : signe(v, 2));
const cadran = (nom, k, avant = '') => `<div><dt>${nom}</dt><dd data-k="${k}">${avant}0 €</dd></div>`;

const animee = {
  titre: (c, id) => `Une séance à rejouer, ${lui(id).n}`, plein: true, nu: true, nuit: true, classe: 'e-seance', mode: (c, id) => lui(id).monde,
  besoins: (c, id) => [[lui(id).id, rythme(c).bougie], [lui(id).id, 'j']],
  bande(c, id) {
    const a = lui(id), r = rythme(c), s = epure(c); let dit = 'Séance d’exemple'; if (c.vrai) { exigerPrix(a.id); ordinaire(a.id); const S = suite(a.id, r.bougie); voulue ??= auHasard(S); dit = `Vraie séance du ${leJour(S.jours[voulue])}`; } // tirée tout de suite, pour en dire la date
    return `<div class="vo-haut"><button type="button" class="rond-clair" data-vers="${venir(a.id)}" aria-label="Quitter la séance">${icone('croix')}</button>${jeton(a)}<div><h1 tabindex="-1">${a.n}</h1><small>${dit}${s ? '' : `<span class="long">, une bougie toutes les ${r.id === 'minutes' ? '5' : '15'} minutes</span>`}</small></div><b class="vo-heure chiffres"></b><i class="vo-temps" aria-hidden="true"><i></i></i></div>
    <div class="vo-prix"><b class="chiffres"></b><span class="a-gain"></span></div>
    <div class="vo-vue"><div class="vo-graphe"></div><i class="place-nord vo-nord" data-pose="debout"></i></div>
    <section class="vo-bord" aria-label="Vos commandes"><p class="mot-nord" aria-live="polite">${typo(s ? 'Vous achetez, vous revendez plus haut si vous pouvez. Les frais partent à chaque achat.' : r.id === 'minutes' ? 'Les bougies arrivent une par une. Achetez, vendez, ou ne faites rien.' : 'Une journée en une minute. Acheter, vendre ou ne rien faire : à vous de voir.')}</p>
      <dl class="vo-cadrans"><div><dt>Par achat</dt><dd>${euros(MISE)}</dd></div><div><dt>Frais, aller-retour</dt><dd>${euros(coute(a.id))}</dd></div></dl>
      <div class="vo-gestes"><button type="button" class="bouton plein-large" data-partir>C’est parti</button></div></section>`;
  },
  monter(z, ctx, id) {
    const a = lui(id), c = ctx.c, sobre = epure(c), r = rythme(c), { S, b, jour, i0, i1, hier, amp } = plan(a.id, r, voulue), fmt = (v) => prixDe(a, v), hote = $('.vo-graphe', z), bord = $('.vo-bord', z), nord = $('.vo-nord', z), px = $('.vo-prix .chiffres', z), vr = $('.vo-prix .a-gain', z), hr = $('.vo-heure', z), temps = $('.vo-temps i', z), ouvre = S.o[S.debuts[jour]], ms = borne(48000 / (i1 - i0), 450, 1400), grand = matchMedia('(min-width:1000px)'), vue = () => (grand.matches ? 46 : 27); voulue = null;
    let p = i0 + 1, vitesse = 0, double = 1, va = 0, t0 = 0, repos = 0, etat = 'pret', pos = null, ditA = -1e9, rien = 0, explique = false, paye = false, passe = 0; const faits = [], dejaDit = new Set();
    const veille = sobre ? [] : [{ v: hier.h, classe: 'hier', nom: `Haut d’hier, ${prixDe(a, hier.h)}`, doux: true }, { v: hier.l, classe: 'hier', nom: `Bas d’hier, ${prixDe(a, hier.l)}`, doux: true }];
    const g = chandelles(hote, { S, b, trait: sobre, de: i0 + 1 - vue(), a: i0 + 1, vu: i0 + 1, axes: true, air: grand.matches ? 7 : 8, marge: 48, muet: true, fmt, nom: `Prix, ${a.n}`, lignes: veille });
    // Nord, debout sur le prix : il monte et descend avec lui
    const rouler = () => { const [X, Y] = g.ou(Math.min(p, i1 + 1) - .5, g.prix), L = nord.offsetWidth, H = nord.offsetHeight; nord.style.transform = `translate(${(X + g.pas() * .9 + 2).toFixed(1)}px,${(borne(Y, H * .8, hote.clientHeight - 6) - H).toFixed(1)}px)`; bord.style.setProperty('--x', (X + g.pas() * .9 + 2 + L / 2).toFixed(0) + 'px'); };
    const ecrire = (el, t, cl) => { if (el.textContent !== t) el.textContent = t; if (cl !== undefined && el.className !== cl) el.className = cl; };
    // 2 : un geste de la personne ; 1 : un fait ; 0 : pour meubler
    const dire = (t, rang = 1, h, d) => { const n = performance.now(); if (rang < 2 && n - ditA < (rang ? 2400 : 7000)) return false; ditA = n; rien = 0; ctx.mot(t); if (h) ctx.humeur(h, 1, d); return true; }, une = (k, ...x) => { if (!dejaDit.has(k) && dire(...x)) dejaDit.add(k); };

    const total = () => { const s = { prix: 0, frais: 0 }; for (const f of pos ? [...faits, compte(a.id, pos.px, g.prix)] : faits) { s.prix += f.prix; s.frais += f.frais; } return s; };
    function peindre() {
      const pret = etat === 'pret', k = Math.min(i1, Math.floor(p) - (pret ? 1 : 0)), e = pret || p >= i1 + 1 || calme.matches ? 1 : borne((p - k) * 1.1); g.jouer(k + 1, e, { de: p - vue(), a: p }); rouler(); const v = g.prix, d = (v / ouvre - 1) * 100; ecrire(px, fmt(v)); const m = d >= 0 ? 'plus' : 'moins'; if (vr.dataset.s !== m) { vr.dataset.s = m; vr.className = 'a-gain ' + m; vr.innerHTML = icone(d >= 0 ? 'monte' : 'baisse') + '<b></b>'; } ecrire(vr.lastElementChild, varDe(d)); ecrire(hr, lHeure(S.t[k])); temps.style.transform = `scaleX(${borne((p - i0 - 1) / (i1 - i0)).toFixed(4)})`;
      if (etat !== 'joue') return; const s = total(), T = s.prix - s.frais, q = (n) => $(`[data-k="${n}"]`, bord); ecrire(q('prix'), net(s.prix)); ecrire(q('frais'), net(-s.frais)); ecrire(q('tout'), net(T), T > .004 ? 'plus' : T < -.004 ? 'moins' : ''); if (pos) { const x = compte(a.id, pos.px, v), n = x.prix - x.frais; ecrire($('.vo-net', bord), net(n)); }
    }
    const tour = (t) => { if (!z.isConnected) { va = 0; return; } const dt = Math.min(64, t - t0); t0 = t; if (vitesse) { const k = Math.floor(p); p = Math.min(i1 + 1, p + dt / ms * vitesse * double); if (Math.floor(p) !== k) finie(k); } peindre(); if (etat === 'joue') { surveiller(); if (p >= i1 + 1) { finir(); return; } } va = vitesse || repos-- > 0 ? requestAnimationFrame(tour) : 0; };
    const lancer = () => { if (!va) { t0 = performance.now(); va = requestAnimationFrame(tour); } };
    const allure = (v) => { vitesse = v; repos = 40; const b = $('[data-pause]', bord); if (b) { b.innerHTML = v ? PAUSE : JOUER; b.setAttribute('aria-label', v ? 'Pause' : 'Reprendre'); } lancer(); };

    /* ---------- ce que Nord remarque ---------- */
    function surveiller() { // à chaque image : le stop, et les frais enfin payés
      if (!pos) return; const v = g.prix; if (v <= pos.stop) { vendre('stop'); return; } if (!paye && v >= pos.net) { paye = true; dire('Les frais sont payés. Maintenant, vous gagnez.', 2, 'applaudit', 1.6); } else if (paye && v < pos.px) { paye = false; dire('Et voilà, il est redescendu.', 1, 'surprise'); }
    }
    function finie(k) { // une bougie vient de se terminer
      const f = S.c[k], o = S.o[k], A = amp[k], saut = (f - o) / A, reste = i1 - k, h = heure(S, k + 1 > i1 ? i1 : k + 1); rien++;
      if (reste === 5) { dire(pos ? `${sobre ? 'C’est bientôt fini' : 'Plus que cinq bougies'}. À la fin, je vends tout.` : `${sobre ? 'C’est bientôt fini' : 'Plus que cinq bougies'}. Acheter maintenant, c’est trop court.`, 1, 'guette', 2); return; }
      if (a.monde !== 'usa' && h === 15 && /15.h.30/.test(lHeure(S.t[Math.min(i1, k + 1)]))) { une('ny', 'New York ouvre. Ça bouge souvent plus fort.', 1, 'surprise'); return; }
      const cote = f > hier.h ? 1 : f < hier.l ? -1 : 0; if (!sobre && cote !== passe) { passe = cote; if (cote > 0) une('haut', 'Il dépasse son plus haut d’hier. Tout le monde regarde ce prix.', 1, 'grimpe', 1.6); else if (cote < 0) une('bas', 'Il passe sous son plus bas d’hier. Ça peut aller vite.', 1, 'glisse', 1.6); return; }
      if (Math.abs(saut) > 1.9) { ctx.humeur(saut > 0 ? 'grimpe' : 'glisse', 1, 1.3); if (!pos) dire(saut > 0 ? `${sobre ? 'Ça monte d’un coup' : 'Grosse bougie verte'}. Courir derrière coûte cher.` : `${sobre ? 'Ça baisse d’un coup' : 'Grosse bougie rouge'}. On respire.`, 1); else if (saut > 0 && !paye) dire('Ça monte. Mais les frais ne sont pas encore payés.', 1); return; }
      if (rien > 7) { const l = pos ? [sobre ? 'Je surveille le prix pour vous.' : 'On laisse le stop travailler.', 'Rien à faire. C’est le plus dur.'] : faits.length ? ['Vous n’êtes pas obligé de recommencer.', 'Rien ne presse.'] : ['Rien ne presse. Attendre, c’est aussi jouer.', 'Toujours zéro frais. Ce n’est pas rien.', sobre ? 'Souvent, le prix ne dit rien.' : 'Beaucoup de bougies ne disent rien.']; dire(l[Math.floor(k / 8) % l.length], 0); }
    }

    /* ---------- acheter, vendre ---------- */
    const bouton = () => { const n = faits.length, assez = n >= PARJOUR[b]; return pos ? `<button type="button" class="bouton ivoire vo-vendre" data-ordre aria-label="Vendre"><span>Vendre</span><b class="vo-net"></b></button>` : `<button type="button" class="bouton${assez ? ' clair' : ''}" data-ordre>${assez ? 'Acheter encore' : `Acheter ${euros(MISE)}`}</button>`; };
    const commandes = () => { const la = document.activeElement?.closest?.('[data-ordre]'), h = $('.vo-gestes', bord); poser(h, `<button type="button" class="rond-fort" data-pause aria-label="${vitesse ? 'Pause' : 'Reprendre'}">${vitesse ? PAUSE : JOUER}</button>${bouton()}<button type="button" class="rond-fort" data-vite aria-pressed="${double > 1}" aria-label="Deux fois plus vite">×2</button>`); if (la) $('[data-ordre]', h).focus({ preventScroll: true }); };
    function lignes() { const l = pos && sobre ? [{ v: pos.px, classe: 'achat', nom: 'Votre achat' }, { v: pos.stop, classe: 'stop', nom: 'Nord vend ici' }] : pos ? [{ v: pos.net, classe: 'net', nom: 'Frais payés' }, { v: pos.px, classe: 'achat', nom: 'Votre achat' }, { v: pos.stop, classe: 'stop', nom: 'Stop' }] : veille; g.jouer(g.vu, 1, { lignes: l, essais: faits.map((x) => x.e) }); }
    function acheter() {
      const v = g.prix, k = Math.min(i1, Math.floor(p)), f = frais(a.id); pos = { px: v, i: k, stop: v - CADENCE[b].stop * amp[k], net: v * (1 + f) / (1 - f) }; paye = false; navigator.vibrate?.(12); lignes(); commandes(); if (!vitesse) allure(1);
      if (sobre && !explique) { explique = true; dire('« Votre achat », c’est votre prix. S’il descend à « Nord vend ici », je vends pour vous.', 2, 'montre', 2.4); ditA += 3200; return; } // deux lignes, une phrase, et le temps de la lire
      dire(faits.length >= PARJOUR[b] ? `Encore ${euros(coute(a.id))} de frais. Vous partez de plus loin.` : `C’est acheté. Vous partez de −${euros(coute(a.id))} : les frais d’abord.`, 2, 'guette', 1.8);
    }
    function vendre(pourquoi) {
      const v = pourquoi === 'stop' ? pos.stop : g.prix, x = compte(a.id, pos.px, v), n = x.prix - x.frais, k = Math.min(i1, Math.floor(p)); faits.push({ ...x, e: { i0: pos.i, i1: Math.max(pos.i, k), px: pos.px, sortie: v, r: n } }); pos = null; navigator.vibrate?.(pourquoi === 'stop' ? [18, 40, 18] : 12); if (pourquoi === 'fin') return; lignes(); commandes(); const assez = faits.length === PARJOUR[b];
      if (pourquoi === 'stop') dire(`${sobre ? 'J’ai vendu pour vous' : 'Le stop a vendu pour vous'} : ${signe(n, 2)}.${assez ? ' On s’arrête là ?' : ' C’était prévu.'}`, 2, 'tombe', 1.8);
      else if (n > .004) dire(`Vendu : ${signe(n, 2)}, frais payés.${assez ? ' On garde, et on s’arrête ?' : ''}`, 2, 'joie', 1.8); else if (x.prix > 0) dire(`Le prix a monté. Les frais ont tout pris : ${signe(n, 2)}.`, 2, 'peine', 1.8); else dire(`Vendu : ${signe(n, 2)}.${assez ? ' C’est assez pour aujourd’hui.' : ' Petite perte, vite coupée.'}`, 2, 'doux', 1.8);
    }

    /* ---------- la fin : le prix, les frais, ce qu'il reste ---------- */
    function finir() {
      if (pos) vendre('fin'); etat = 'fin'; vitesse = 0; cancelAnimationFrame(va); va = 0; const s = total(), T = s.prix - s.frais, n = faits.length, M = Math.max(Math.abs(s.prix), s.frais, Math.abs(T), 1), k = Math.round(poidsFrais(a.id, r) / poidsFrais(a.id, RYTHMES[2])); // de combien les frais pèsent moins, en semaines
      if (n) { const m = c.seances || { n: 0, tout: 0, frais: 0 }; c.seances = { n: m.n + 1, tout: +(m.tout + T).toFixed(2), frais: +(m.frais + s.frais).toFixed(2) }; ctx.garder(); } const m = c.seances;
      const h = !n ? 'Vous n’avez rien acheté.' : T > .004 ? `Il vous reste ${euros(T, 2)}.` : s.prix > .004 ? 'Vous aviez raison. Les frais ont tout pris.' : 'Le prix a baissé, et les frais s’ajoutent.', d = !n ? 'Zéro frais, zéro perte. Attendre est une vraie décision.' : T > .004 ? 'Bien joué. Mais une séance ne prouve rien.' : n > 2 ? `${n} achats, ${n} fois les frais. C’est le prix de la vitesse.` : 'La vitesse a un prix, et il se paie à chaque achat.';
      const barre = (nom, v, cl) => `<div class="${cl}"><dt>${nom}</dt><dd><i style="--k:${(Math.abs(v) / M).toFixed(3)}"></i><b>${net(v)}</b></dd></div>`;
      g.changer({ vu: i1 + 1, eclot: 1, de: i0 - 3, a: i1 + 1, air: 1, marge: 20, lignes: [], essais: faits.map((x) => x.e) }, 900); z.classList.add('fini'); ecrire(hr, 'Terminé');
      poser(bord, `<div class="vo-dit"><div><h2 tabindex="-1">${h}</h2><p>${d}</p></div><i class="place-nord" data-pose="debout"></i></div>${n ? `<dl class="vo-barres">${barre('Le prix', s.prix, s.prix < 0 ? 'vo-perd' : 'vo-gagne')}${barre('Les frais', -s.frais, 'vo-cout')}${barre('En tout', T, 'vo-total')}</dl>` : ''}${m && m.n > 1 ? `<p class="vo-carnet">Vos ${m.n} séances : <b>${signe(m.tout, 2)}</b><span class="long">, dont ${euros(m.frais, 2)} de frais</span>.</p>` : ''}
        <div class="vo-suite"><button type="button" class="bouton" data-autre>Une autre séance</button><button type="button" class="bouton clair" data-meme>La même</button></div>${k > 1 ? `<button type="button" class="vo-semaines" data-semaines>${icone('calendrier')}<span>En semaines<span class="long">, les frais pèsent</span><span class="court"> :</span> <b>${nb(k, 0)} fois moins</b><span class="court"> de frais</span>.</span>${icone('fleche')}</button>` : ''}`);
      if (!calme.matches) { bord.animate([{ transform: 'translateY(26px)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.2,1,.3,1)' }); $$('.vo-barres i', bord).forEach((x, i) => x.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 620, delay: 260 + i * 220, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' })); }
      ctx.loger($('.vo-dit .place-nord', bord)); setTimeout(() => z.isConnected && ctx.humeur(!n ? 'fier' : T > .004 ? 'danse' : 'doux', 1, 2.4), 700); $('h2', bord).focus({ preventScroll: true });
    }

    z.addEventListener('click', (e) => {
      const d = e.target.closest('button')?.dataset; if (!d) return;
      if ('partir' in d) { etat = 'joue'; ctx.signaler('jeu'); poser($('.vo-cadrans', bord), cadran('Le prix', 'prix') + cadran('Les frais', 'frais') + cadran('En tout', 'tout')); $('.vo-cadrans', bord).classList.add('trois-c'); vitesse = 1; commandes(); $('[data-ordre]', bord).focus({ preventScroll: true }); lancer(); dire('Regardez d’abord. Rien ne presse.', 2, 'guette', 2); }
      else if ('ordre' in d) { if (etat === 'joue') { if (pos) vendre(); else acheter(); } } else if ('pause' in d) allure(vitesse ? 0 : 1); else if ('vite' in d) { double = double > 1 ? 1 : 2; e.target.closest('button').setAttribute('aria-pressed', double > 1); if (!vitesse) allure(1); }
      else if ('autre' in d) ctx.aller(`seance/${a.id}`, { encore: true, remplace: true }); else if ('meme' in d) { voulue = jour; ctx.aller(`seance/${a.id}`, { encore: true, remplace: true }); } else if ('semaines' in d) { c.rythme = 'semaines'; ctx.garder(); ctx.aller(`actif/${a.id}`); }
    });
    const clavier = (e) => { if (e.key !== ' ' || etat !== 'joue' || e.target.closest?.('button,input')) return; e.preventDefault(); allure(vitesse ? 0 : 1); }, cache = () => { if (document.hidden && vitesse) allure(0); }, change = () => { if (etat !== 'fin') { repos = 20; lancer(); } }; addEventListener('keydown', clavier); document.addEventListener('visibilitychange', cache); addEventListener('resize', change);
    ctx.racine.classList.add('nord-devant'); repos = 30; lancer(); setTimeout(() => z.isConnected && ctx.humeur('salue', 1, 1.8), 600);
    return () => { cancelAnimationFrame(va); g.fermer(); removeEventListener('keydown', clavier); document.removeEventListener('visibilitychange', cache); removeEventListener('resize', change); ctx.racine.classList.remove('nord-devant'); };
  },
};
// Pour qui trade déjà : la même séance, sans mise en scène, avec les commandes et le tableau de « Remonter le temps ».
const enBrut = () => chezSoi() && !!document.querySelector('#espace.brut');
export const seance = {
  titre: animee.titre, mode: animee.mode, besoins: animee.besoins, get plein() { return !enBrut(); }, get nu() { return !enBrut(); }, get nuit() { return !enBrut(); }, get classe() { return enBrut() ? 'e-tq' : 'e-seance'; },
  bande(c, id) { if (!enBrut()) return animee.bande(c, id); const a = lui(id), b = rythme(c).bougie; exigerPrix(a.id); suite(a.id, b); ordinaire(a.id); return seanceBrut.bande(c, a, venir(a.id)); },
  feuille: (c, id) => (enBrut() ? seanceBrut.feuille(c, lui(id)) : ''), monter: (z, ctx, id) => (enBrut() ? undefined : animee.monter(z, ctx, id)),
  monterFeuille: (f, ctx, id) => (enBrut() ? seanceBrut.monterFeuille(f, ctx, lui(id), rythme(ctx.c).bougie) : undefined),
};
