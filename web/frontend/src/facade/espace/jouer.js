// S'entraîner : le jeu d'abord, sa stratégie ensuite. La courbe du haut est une vraie époque, et elle s'arrête juste avant la suite.
import { $, calme, esc, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { actif, euros, signe, nb, pct, teint } from './compte.js';
import { active } from './strategie.js';
import { rythmeDe, rapide } from './rythme.js';
import { chandelles } from './bougies.js';
import { epure, brut, repli } from './simple.js';
import { table, monterTable } from './table.js';
import { seule, chezSoi } from '../adresses.js';
import { passe, debutAn, placeDe } from './passe.js';
import { compteur, epoqueDuJour, laissee, nomDe, MARCHES } from './epoques.js';
import { annonce, reponse } from './rendezvous.js';

const an = (t) => new Date(t).getUTCFullYear(), tuile = (vers, i, t, d) => `<button type="button" class="tr-tuile" data-vers="${vers}">${icone(i)}<span><b>${t}</b><small>${d}</small></span></button>`;
const voyage = (x) => { const a = actif(x.id), de = an(x.de), fin = an(x.a); return `<button type="button" class="ligne-actif" data-vers="temps/${x.id}/${de}">${jeton(a)}<span class="qui"><b>${a.n}, ${de === fin ? de : `${de} à ${fin}`}</b><small>Le dormeur : ${euros(x.lui, 0)}</small></span><span class="combien"><b class="${x.moi >= 10000 ? 'plus' : 'moins'}">${euros(x.moi, 0)}</b><small>${x.qui === 'moi' ? 'vous' : 'votre stratégie'}</small></span></button>`; };

// ce que l'on peut rejouer d'une séance : d'abord ce que la personne suit, puis un actif par marché
const seancesDe = (c) => [...new Set([...c.positions.map((p) => p.id), ...c.suivis, 'btc', 'or', 'eurusd', 'cac', 'aapl'])].map(actif).filter(Boolean).slice(0, 10), enVisite = () => !seule && !chezSoi();
// une question par jour, juste sous le titre ; une fois répondue, elle s'en va, et cinq autres faits attendent plus bas qui en veut encore
const laQuestion = (c) => (reponse(c) === undefined ? tuile('question', 'presse', 'La question du jour', annonce()) : '');
const tuiles = (c) => { const l = `${reponse(c) === undefined ? '' : tuile('question/cinq', 'presse', 'Cinq faits à deviner', 'La question du jour est faite. Encore ?')}${epure(c) ? '' : tuile(`seance/${actif(c.suivis[0] || 'btc').id}`, 'eclair', 'Une séance', 'Une journée en une minute. Vous décidez.')}`; return l && `<section class="tr-tuiles">${l}</section>`; };
const strategieHtml = (c) => { const s = active(c); return s ? `<h2>Ma stratégie</h2><p class="tr-sienne">${icone('regles')}<b>${esc(s.nom)}</b></p><p>Elle suit ses règles toute seule. Regardez ce qu’elle donne sur de vrais prix.</p><div class="tr-gestes"><button type="button" class="bouton encre" data-vers="temps/${epoqueDuJour()[0]}/2020/strategie">La tester</button><button type="button" class="bouton clair" data-vers="regles">Ses règles</button></div>` : `<h2>Ma stratégie</h2><p>Quand acheter, quand sortir : vous le décidez à froid. Nord vous aide : cinq questions, une minute.</p><div class="tr-gestes"><button type="button" class="bouton encre" data-vers="creer">Créer ma stratégie</button></div>`; };

/* --- qui trade déjà : les parties en tableau, les séances en une rangée --- */
const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', MOIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'short', year: 'numeric' }), pour = (v) => (v / 10000 - 1) * 100, teinte = (v, t) => `<span class="${teint(v)}">${t}</span>`, ou = (x, k) => (x.s && x.s[k] !== null && x.s[k] !== undefined ? x.s[k] : null);
const PARTIES = [
  { id: 'nom', nom: 'Marché', sens: 1, v: (x) => actif(x.id).n, html: (x) => `<span><b>${actif(x.id).n}${x.x ? ', mystère' : ''}</b><small>${MOIS.format(x.de)} à ${MOIS.format(x.a)}</small></span>` },
  { id: 'qui', nom: 'Qui', sens: 1, v: (x) => x.qui, html: (x) => (x.qui === 'moi' ? 'Vous' : 'Stratégie') },
  { id: 'moi', nom: 'Résultat', tel: true, v: (x) => x.moi, html: (x) => teinte(x.moi - 10000, pct(pour(x.moi), 1)) }, { id: 'lui', nom: 'Garder', v: (x) => x.lui, html: (x) => pct(pour(x.lui), 1) },
  { id: 'n', nom: 'Essais', v: (x) => ou(x, 'n'), html: (x) => ou(x, 'n') ?? RIEN }, { id: 'g', nom: 'Gagnants', v: (x) => ou(x, 'g'), html: (x) => (ou(x, 'g') === null ? RIEN : `${ou(x, 'g')} %`) },
  { id: 'r', nom: 'R moyen', dit: 'Le résultat moyen d’un essai, en fois ce qui était risqué', v: (x) => ou(x, 'r'), html: (x) => (ou(x, 'r') === null ? RIEN : teinte(ou(x, 'r'), signe(ou(x, 'r'), 2).replace(/\s?€/, ' R'))) }, { id: 'f', nom: 'Facteur', dit: 'Ce qui est gagné, divisé par ce qui est perdu', v: (x) => ou(x, 'f'), html: (x) => (ou(x, 'f') === null ? RIEN : nb(ou(x, 'f'), 2)) }, { id: 'c', nom: 'Creux', dit: 'Le plus grand creux du compte', v: (x) => ou(x, 'c'), html: (x) => (ou(x, 'c') === null ? RIEN : `−${nb(ou(x, 'c'), 1)} %`) },
];
const parties = (c) => ({ id: 'parties', nom: 'Vos dernières parties', colonnes: PARTIES, lignes: (c.temps?.l || []).map((x, i) => ({ ...x, i })), cle: (x) => String(x.i), la: 'lui', vers: (x) => `temps/${x.id}/${an(x.de)}` });
const dense = {
  bande(c) {
    const x = laissee(c), l = c.temps?.l || [], g = l.filter((y) => y.moi > y.lui).length, essais = l.filter((y) => y.s?.n && y.s.r !== null), n = essais.reduce((t, y) => t + y.s.n, 0), s = c.seances || { n: 0, tout: 0, frais: 0 }, un = (t, v, p = '', k = '') => `<div><dt>${t}</dt><dd class="${k}">${v}${p ? ` <small>${p}</small>` : ''}</dd></div>`, R = n ? essais.reduce((t, y) => t + y.s.r * y.s.n, 0) / n : null;
    return `<div class="ap-tete"><h1 tabindex="-1">S’entraîner</h1><button type="button" class="bouton ap-suite" data-vers="${x && !x.elle ? x.vers : 'temps'}"><span><b>${x && !x.elle ? 'Reprendre' : 'Remonter le temps'}</b><small>${x && !x.elle ? `${x.mystere ? 'Marché mystère' : actif(x.id).n}${x.quand ? `, ${x.quand.replace('le ', '')}` : ''}, ${x.moi}` : 'Cinq marchés, depuis 2007'}</small></span>${icone('fleche')}</button></div>${c.temps?.n || s.n ? `<dl class="p-chiffres ap-chiffres">${un('Parties', nb(c.temps?.n || 0, 0))}${l.length ? un('Mieux que garder', g, `sur ${l.length}`) : ''}${R === null ? '' : un('R moyen', `${R < 0 ? '−' : '+'}${nb(Math.abs(R), 2)} R`, `${n} essai${n > 1 ? 's' : ''}`, teint(R))}${un('Séances rejouées', nb(s.n, 0))}${s.n ? un('Séances, en tout', signe(s.tout, 2), `dont ${euros(s.frais, 2)} de frais`, teint(s.tout)) : ''}</dl>` : ''}`; /* le tableau attend la première partie : des cases vides n'apprennent rien */
  },
  feuille(c) {
    const s = active(c), l = c.temps?.l || [], pas = rapide(rythmeDe(c)) && c.rythme === 'minutes' ? '5' : '15';
    return `<section class="carte tj-parties"><h2>${l.length ? 'Vos parties' : 'Choisir un marché'}</h2>${l.length ? table(parties(c)) : ''}<div class="tj-epoques" role="group" aria-label="Partir sur un marché">${MARCHES.map((id) => `<button type="button" data-vers="temps/${id}">${jeton(actif(id))}${id === 'eurusd' ? 'EUR/USD' : actif(id).n}</button>`).join('')}<button type="button" data-vers="temps/mystere"><i class="tp-inconnu">?</i>Mystère</button></div></section>
      <section class="carte tj-question"><div class="tete-bloc"><h2>Question du jour</h2><button type="button" class="lien-simple" data-vers="question/cinq">Cinq faits</button></div><div class="tj-epoques"><button type="button" data-vers="question">${icone(reponse(c) === undefined ? 'presse' : 'coche')}${esc(annonce())}</button></div></section>
      <section class="carte tj-seances"><div class="tete-bloc"><h2>Une séance</h2><span class="doux">Bougies de ${pas} min</span></div><div class="tj-epoques">${seancesDe(c).map((a) => `<button type="button" data-vers="seance/${a.id}">${jeton(a)}${esc(a.n)}</button>`).join('')}</div></section>
      <section class="carte tj-regles"><div class="tete-bloc"><h2>Ma stratégie</h2><button type="button" class="lien-simple" data-vers="${s ? 'regles' : 'creer'}">${s ? 'Ses règles' : 'Créer ma stratégie'}</button></div>${s ? `<div class="tj-sienne"><p>${icone('regles')}<b>${esc(s.nom)}</b></p><button type="button" class="bouton petit encre" data-vers="temps/${epoqueDuJour()[0]}/2020/strategie">La tester depuis 2020</button></div>` : '<p class="doux">Aucune stratégie active.</p>'}</section>`;
  },
};

export const jouer = {
  titre: 'S’entraîner', classe: 'e-jouer', mode: (c) => { const x = laissee(c); return x?.mystere ? c.ici : actif(x ? x.id : epoqueDuJour()[0]).monde; },
  bande(c) {
    if (brut(c) && !enVisite()) return dense.bande(c); const [id, y] = epoqueDuJour(), x = laissee(c);
    return `<div class="tr-tete"><h1 tabindex="-1">S’entraîner</h1>${laQuestion(c)}</div>
    <div class="tr-vue"><div class="tp-an" aria-hidden="true"${x?.mystere ? ' hidden' : ''}></div><div class="tr-graphe"></div><i class="place-nord tr-nord" data-pose="debout"></i><p class="mot-nord">On remonte le temps ?</p></div>
    <section class="tr-dit" aria-labelledby="tr-titre"><h2 id="tr-titre">Remonter le temps</h2><p>${x ? `Votre partie vous attend : ${x.nom}${x.quand ? `, ${x.quand}` : ''}. ${x.elle ? 'Votre stratégie en est' : 'Vous en êtes'} à ${x.moi} fictifs.` : `Voici ${nomDe(id)}, juste avant ${y}. Et après ? Les prix sont vrais, l’argent est fictif.${enVisite() ? ' Pour jouer, il faut un compte. C’est gratuit.' : ''}`}</p><div class="tr-gestes"><button type="button" class="bouton" data-vers="${x ? x.vers : `temps/${id}/${y}/partir`}">${x ? 'Reprendre ma partie' : enVisite() ? 'Voir l’époque' : 'Jouer'}</button>${enVisite() ? '' : '<button type="button" class="bouton ivoire" data-vers="temps">Choisir l’année</button>'}</div></section>`;
  },
  feuille(c) {
    if (brut(c) && !enVisite()) return dense.feuille(c); const l = c.temps?.l || [], voyages = l.length ? `<section class="carte tr-voyages"><h2>Mes parties</h2><div class="lignes">${l.slice(0, 3).map(voyage).join('')}</div></section>` : '';
    // qui débute : la question du jour, ses parties, et les règles plus tard
    if (epure(c)) return `${tuiles(c)}${voyages}${repli(c, 'Plus tard : ma stratégie', `<div class="tr-strategie">${strategieHtml(c)}</div>`, 'regles')}`;
    return `<div class="deux inverse"><aside>${tuiles(c)}${voyages}</aside><section class="carte tr-strategie">${strategieHtml(c)}</section></div>`;
  },
  monterFeuille(f, ctx) { if (!brut(ctx.c) || enVisite() || !ctx.c.temps?.l?.length) return; const T = monterTable(f, parties(ctx.c)); return () => T.fermer(); },
  explique: (c) => (brut(c) ? null : 'De vrais prix, et de l’argent fictif. Ici, se tromper ne coûte rien.'),
  autour: (c) => (brut(c) ? [] : [['.tr-strategie', 'Des règles écrites à froid,\nça aide à chaud.'], ['.tr-voyages', 'Touchez-en une,\non y retourne.'], ['.tr-tuiles', 'Une minute ?\nÇa suffit.']]),
  monter(z, ctx) {
    if (brut(ctx.c) && !enVisite()) return; const x = laissee(ctx.c), [id, y] = x ? [x.id, x.an] : epoqueDuJour(), hote = $('.tr-graphe', z), nord = $('.tr-nord', z), annee = compteur($('.tp-an', z)), large = innerWidth > 820; annee.aller(y, true); let va = 0, g = null, fini = false; if (enVisite()) { nord.classList.add('seul'); ctx.mot('Moi, je connais la suite.'); setTimeout(() => z.isConnected && ctx.humeur('salue', 1, 1.4), 300); return () => { fini = true; annee.fermer(); }; } // en visite, aucun appel au serveur : l'année, et Nord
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
