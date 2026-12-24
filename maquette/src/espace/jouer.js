// S'entraîner : le jeu d'abord, sa stratégie ensuite. La courbe du haut est une vraie époque, et elle s'arrête juste avant la suite.
import { $, calme, esc, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { actif, euros } from './compte.js';
import { active } from './strategie.js';
import { rythmeDe, rapide } from './rythme.js';
import { chandelles } from './bougies.js';
import { epure } from './simple.js';
import { passe, debutAn, placeDe } from './passe.js';
import { compteur, epoqueDuJour, laissee, nomDe } from './temps.js';

const an = (t) => new Date(t).getUTCFullYear(), tuile = (vers, i, t, d) => `<button type="button" class="tr-tuile" data-vers="${vers}">${icone(i)}<span><b>${t}</b><small>${d}</small></span></button>`;
const voyage = (x) => { const a = actif(x.id), de = an(x.de), fin = an(x.a); return `<button type="button" class="ligne-actif" data-vers="temps/${x.id}/${de}">${jeton(a)}<span class="qui"><b>${a.n}, ${de === fin ? de : `${de} à ${fin}`}</b><small>Le dormeur : ${euros(x.lui, 0)}</small></span><span class="combien"><b class="${x.moi >= 10000 ? 'plus' : 'moins'}">${euros(x.moi, 0)}</b><small>${x.qui === 'moi' ? 'vous' : 'votre stratégie'}</small></span></button>`; };

export const jouer = {
  titre: 'S’entraîner', classe: 'e-jouer', mode: (c) => { const x = laissee(c); return x?.mystere ? c.ici : actif(x ? x.id : epoqueDuJour()[0]).monde; },
  bande(c) {
    const [id, y] = epoqueDuJour(), x = laissee(c);
    return `<h1 tabindex="-1">S’entraîner</h1>
    <div class="tr-vue"><div class="tp-an" aria-hidden="true"${x?.mystere ? ' hidden' : ''}></div><div class="tr-graphe"></div><i class="place-nord tr-nord" data-pose="debout"></i><p class="mot-nord">On remonte le temps ?</p></div>
    <section class="tr-dit" aria-labelledby="tr-titre"><h2 id="tr-titre">Remonter le temps</h2><p>${x ? `Votre partie vous attend : ${x.nom}${x.quand ? `, ${x.quand}` : ''}. ${x.elle ? 'Votre stratégie en est' : 'Vous en êtes'} à ${x.moi} fictifs.` : `Voici ${nomDe(id)}, juste avant ${y}. Et après ? Les prix sont vrais, l’argent est fictif.`}</p><div class="tr-gestes"><button type="button" class="bouton" data-vers="${x ? x.vers : `temps/${id}/${y}/partir`}">${x ? 'Reprendre ma partie' : 'Jouer la suite'}</button><button type="button" class="bouton ivoire" data-vers="temps">Choisir une époque</button></div></section>`;
  },
  feuille(c) {
    const s = active(c), l = c.temps?.l || [], lent = !rapide(rythmeDe(c));
    return `<div class="deux inverse${!l.length && epure(c) && lent ? ' tr-seule' : ''}"><section class="carte tr-strategie">${s ? `<h2>Votre stratégie</h2><p class="tr-sienne">${icone('regles')}<b>${esc(s.nom)}</b></p><p>Elle suit ses règles toute seule. Regardez-la jouer sur de vrais prix.</p><div class="tr-gestes"><button type="button" class="bouton encre" data-vers="temps/${epoqueDuJour()[0]}/2020/strategie">La faire jouer</button><button type="button" class="bouton clair" data-vers="regles">Ses règles</button></div>` : `<h2>Et avec des règles ?</h2><p>Vous les écrivez à froid, elles jouent pour vous. Nord vous aide : cinq questions, une minute.</p><div class="tr-gestes"><button type="button" class="bouton encre" data-vers="creer">Créer ma stratégie</button></div>`}</section>
      <aside>${l.length ? `<section class="carte tr-voyages"><h2>Vos voyages</h2><div class="lignes">${l.slice(0, 3).map(voyage).join('')}</div></section>` : ''}${epure(c) && lent ? '' : `<section class="tr-tuiles">${tuile(`seance/${actif(c.suivis[0] || 'btc').id}`, 'eclair', 'Une séance en une minute', 'Les bougies arrivent, vous décidez.')}${tuile('presse/jeu', 'presse', 'Et le prix, après ?', 'Un titre tombe. Ça monte ou ça baisse ?')}</section>`}</aside></div>`;
  },
  explique: () => 'De vrais prix, et de l’argent fictif. Ici, se tromper ne coûte rien.',
  autour: () => [['.tr-strategie', 'Des règles écrites à froid,\nça aide à chaud.'], ['.tr-voyages', 'Touchez-en un,\non y retourne.'], ['.tr-tuiles', 'Une minute ?\nÇa suffit.']],
  monter(z, ctx) {
    const x = laissee(ctx.c), [id, y] = x ? [x.id, x.an] : epoqueDuJour(), hote = $('.tr-graphe', z), nord = $('.tr-nord', z), annee = compteur($('.tp-an', z)), large = innerWidth > 820; annee.aller(y, true); let va = 0, g = null, fini = false;
    passe(id).then((S) => {
      if (!z.isConnected || fini) return; const i1 = x ? placeDe(S, x.jour) : debutAn(S, y), n = large ? 200 : 110, air = Math.round(n * .3), de = Math.max(1, i1 - 110); let p = calme.matches ? i1 : de, t0 = 0, dit = false;
      g = chandelles(hote, { S, b: 'j', trait: true, axes: false, muet: true, sansPrix: true, nom: x?.mystere ? 'Un marché mystère' : `${actif(id).n}, avant ${y}`, de: p - n, a: p + air, vu: p, vif: .3, marge: large ? 34 : 74 });
      const poserNord = () => { const [X, Y] = g.ou(p - 1, g.prix), L = nord.offsetWidth, H = nord.offsetHeight; nord.style.transform = `translate(${(X - L / 2).toFixed(1)}px,${(Math.max(H * .9, Y) - H).toFixed(1)}px)`; z.style.setProperty('--trx', X.toFixed(0) + 'px'); z.style.setProperty('--try', (Math.max(H * .9, Y) - H).toFixed(0) + 'px'); };
      const pas = (t) => { if (!z.isConnected) return; const dt = Math.min(.064, (t - (t0 || t)) / 1000); t0 = t; p = Math.min(i1, p + dt * (p > i1 - 26 ? 10 : 26)); const k = Math.floor(p); g.jouer(Math.min(i1, k + 1), p >= i1 ? 1 : p - k || .001, { de: p - n, a: p + air }); poserNord(); if (p < i1) va = requestAnimationFrame(pas); else if (!dit) { dit = true; ctx.mot('Et là, vous faites quoi ?'); ctx.humeur('montre', 1, 2); } };
      ctx.suivre(poserNord); if (calme.matches) { g.jouer(i1, 1, { de: i1 - n, a: i1 + air }); poserNord(); ctx.mot('Et là, vous faites quoi ?'); } else setTimeout(() => { if (z.isConnected && !fini) va = requestAnimationFrame(pas); }, 420);
    }).catch(() => { if (z.isConnected) ctx.mot(typo('Pas de réseau ? Le jeu attendra. Votre stratégie, elle, est là.')); });
    ctx.racine.classList.add('nord-devant'); setTimeout(() => z.isConnected && ctx.humeur('salue', 1, 1.4), 300);
    return () => { fini = true; cancelAnimationFrame(va); annee.fermer(); g?.fermer(); ctx.racine.classList.remove('nord-devant'); };
  },
};
