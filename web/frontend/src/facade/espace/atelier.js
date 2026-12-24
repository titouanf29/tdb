// Tout à la main. Chaque réglage change le graphique et le résultat tout de suite. Nord regarde, prévient, et dit non quand ça ne tient pas debout.
import { $, $$, esc, poser, calme, centrer } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe } from '../mondes.js';
import { MONDES, monde, actif, euros, nb, pct } from './compte.js';
import { suite, rejouer, auHasard, vraie, ordinaire, dixPertes, CINQ_ANS, vite, SANS } from './moteur.js';
import { chandelles, quandEst } from './bougies.js';
import { DEMAIN } from './recit.js';
import { sur as surLe } from './reperes.js';
import { PIECES, SORTIES, copie, cinq, neuve, garder, poses, verdict, aReussir, active, siennes, saine, ajouter, changer, cleDe, pleine, PLEIN, journees, recule, temps, unites, risqueDit, risqueReglable, CADENCE, LIMITE, BOUGIE, libre as sansBut, parJour } from './strategie.js';
import { plein, passage } from './strategies.js';
import { RYTHMES } from './rythme.js';

// Ce que l'on est en train de régler vit dans le compte, pas seulement en mémoire : si l'on va voir ailleurs, ou si la page se recharge, on le retrouve.
// Trois places : { neuve } pour celle que l'on crée à la main, { mots } pour celle que Nord a traduite d'une phrase, { sienne } pour celle que l'on change. L'une n'efface jamais l'autre. Rien n'entre dans la liste avant « Garder ».
let B = null;
const depuisRien = (c) => { const b = BOUGIE[c.rythme] || 'j'; return neuve(c.ici, { bougie: b, ...CADENCE[b], ...(b === 's' ? { sortie: { k: 'tendance', sens: 'sous', n: 50 } } : {}) }); };
function brouillon(c, v) {
  const dite = v === 'mots' && saine(c.brouillon?.mots?.s), neuf = dite || v === 'neuve' || v === 'mots' || !siennes(c).length, place = dite ? 'mots' : neuf ? 'neuve' : 'sienne', base = neuf ? 'neuve' : cleDe(active(c)), g = c.brouillon?.[place], bon = !!g && g.base === base && saine(g.s), depart = bon && neuf && saine(g.depart) ? g.depart : null;
  return { place, base, neuf, s: bon ? copie(g.s) : neuf ? depuisRien(c) : copie(active(c)), s0: depart ? copie(depart) : neuf ? depuisRien(c) : copie(active(c)), depart, de: dite ? 'mots' : '', phrase: bon ? g.phrase : null, rythmes: (bon && g.rythmes) || {}, voir: '', repris: bon && !g.frais, frais: bon && !!g.frais };
}
const jeter = (c, place) => { const { [place]: _, ...reste } = c.brouillon || {}; c.brouillon = Object.keys(reste).length ? reste : null; };
const RIEN = { courbes: [], nappe: null, volume: false, moyenneVolume: null, sous: null, zones: [], position: null, epingles: [] }, tel = () => innerWidth <= 820, pourcent = (r) => nb(r, r % 1 ? (r * 10 % 1 ? 2 : 1) : 0);

/* ---------- des phrases dont on change les mots ---------- */
const CHAMP = { sens: 'Comment', n: 'Sur combien de temps', a: 'La moyenne courte', b: 'La moyenne longue', v: 'À quel niveau', x: 'Combien de fois' };
const PHRASE = { tendance: (m) => `le prix est ${m('sens')} de sa moyenne de ${m('n')}`, croisement: (m) => `la moyenne de ${m('a')} est ${m('sens')} de celle de ${m('b')}`, rsi: (m) => `le RSI ${m('sens')} ${m('v')}`, cassure: (m) => `le prix ${m('sens')} de ${m('n')}`, macd: (m) => `le MACD ${m('sens')}`, volume: (m) => `le volume dépasse ${m('x')} sa moyenne` };
const liste = (x, k) => PIECES[x.k].champs.find((f) => f[0] === k)[1];
const phrase = (x, ou, b) => PHRASE[x.k]((k) => { const l = liste(x, k), dit = ([v, t]) => ('nab'.includes(k) ? `${t}\u00a0${unites(b)}` : String(t)), ici = l.find(([v]) => v === x[k]) || [x[k], x[k]]; return `<span class="w-mot"><b>${dit(ici)}</b><select data-ou="${ou}" data-champ="${k}" aria-label="${CHAMP[k]}">${l.map((o) => `<option value="${o[0]}"${o[0] === x[k] ? ' selected' : ''}>${dit(o)}</option>`).join('')}</select></span>`; });
// combien de jours sur cent la condition est vraie : on voit tout de suite ce qu'elle laisse passer
function souvent(x, id, b) { const S = suite(id, b), f = vraie(id, b, x), d = Math.max(1, S.n - (b === 's' ? 520 : vite(b) ? S.n : CINQ_ANS(id))), u = unites(b).slice(0, -1); let k = 0; for (let i = d; i < S.n; i++) if (f(i)) k++; const p = k / (S.n - d) * 100, q = Math.round(p); return `${p ? (p < 1 ? `Vraie moins d’${b === 'j' ? 'un jour' : 'une ' + u} sur 100` : `Vraie ${q} ${u}${q > 1 ? 's' : ''} sur 100`) : 'Jamais vraie'}, ${surLe(actif(id))}.`; }
const tuiles = (pieces = PIECES) => `<div class="w-pieces">${Object.entries(pieces).map(([k, p]) => `<button type="button" data-piece="${k}"><i>${icone(PIECES[k].icone)}</i><span><b>${p.nom}</b><small>${p.aide}</small></span></button>`).join('')}</div>`;
const rangee = (x, i, s, id, mot) => `<li class="w-cond"><i>${icone(PIECES[x.k].icone)}</i><div><p>${mot ? `<em>${mot}</em> ` : ''}${phrase(x, i, s.bougie)}</p><small>${souvent(x, id, s.bougie)}</small></div><button type="button" class="rond-clair" data-enleve="${i}" aria-label="Enlever cette condition">${icone('croix')}</button></li>`;
const notes = (ou) => `<div class="w-notes" data-ici="${ou}"></div>`, duo = (nom, l, v) => `<div class="w-duo" role="group" aria-label="${nom}">${l.map(([k, t, d]) => `<button type="button" data-${d}="${k}" aria-pressed="${k === v}">${t}</button>`).join('')}</div>`;
const reglage = (k, nom, min, max, pas, v) => `<div class="w-reglage"><p data-dit="${k}"></p><input type="range" data-regle="${k}" min="${min}" max="${max}" step="${pas}" value="${v}" aria-label="${nom}"><small data-aide="${k}"></small>${notes(k)}</div>`;
function cartes(s, id, courant, accueil) {
  const n = s.conditions.length, m = monde(s.monde);
  return `${notes('versions')}<section class="w-carte">${accueil ? `<p class="w-note w-accueil">${icone('boussole')}<span>${accueil}</span></p>` : ''}<h2>J’achète quand</h2>${n > 1 ? duo('Combien de conditions', [['toutes', 'Toutes à la fois', 'lien'], ['une', 'Une seule suffit', 'lien']], s.lien) : ''}${n ? `<ul class="w-conds">${s.conditions.map((x, i) => rangee(x, i, s, id, i ? (s.lien === 'une' ? 'ou' : 'et') : '')).join('')}</ul>${n < 5 ? `<button type="button" class="w-ajoute" data-ajoute>${icone('plus')}Ajouter une condition</button>` : ''}` : `<p class="doux">Choisissez une première pièce. Une seule suffit pour commencer.</p>${tuiles()}`}${n ? notes('conditions') : ''}</section>
  <section class="w-carte"><h2>Je sors si</h2>${reglage('stop', 'Le stop : jusqu’où le prix peut reculer', .25, 6, .25, s.stop)}${reglage('but', 'L’objectif, en fois ce que je risque. Au bout, pas d’objectif', .25, 6.25, .25, Math.min(6.25, s.but))}${reglage('duree', 'Le temps laissé', ...LIMITE[s.bougie], Math.min(LIMITE[s.bougie][1], s.duree))}
    <details class="w-plus"${s.suit || s.sortie ? ' open' : ''}><summary>D’autres façons de sortir</summary><label class="bascule"><input type="checkbox" data-suit${s.suit ? ' checked' : ''}><i></i><span>Le stop suit le prix quand il monte</span></label>${s.sortie ? `<ul class="w-conds">${rangee(s.sortie, 'sortie', s, id, 'ou si')}</ul>` : `<button type="button" class="w-ajoute" data-ajoute="sortie">${icone('plus')}Sortir aussi sur une condition</button>`}</details></section>
  <section class="w-carte"><h2>Je risque</h2><p class="w-combien" data-dit="risque"></p><input type="range" data-regle="risque" min=".25" max="20" step=".25" value="${s.risque}" aria-label="Ce que j’accepte de perdre par achat"><p class="doux w-fixe" hidden>Pas de curseur ici : le stop est si près que, sans emprunter, on ne peut guère risquer plus.</p><div class="w-pertes" aria-hidden="true">${'<i><em></em></i>'.repeat(11)}</div><p class="w-legende"><span>10 000 €</span><span>Après dix pertes de suite : <b></b></span></p>${notes('risque')}</section>
  <section class="w-carte"><h2>Je la rejoue sur</h2><div class="w-mondes" role="group" aria-label="Le marché">${MONDES.map((x) => `<button type="button" data-monde="${x.id}" aria-pressed="${x.id === s.monde}" aria-label="${x.nom}" style="--c:${x.couleur};--d:${x.clair}">${icone(x.id)}<span>${x.court}</span></button>`).join('')}</div><div class="w-actifs" role="group" aria-label="Les actifs">${m.actifs.map((k) => `<button type="button" data-actif="${k}" aria-pressed="${s.actifs.includes(k)}">${jeton(actif(k))}${actif(k).n}</button>`).join('')}</div>${notes('actifs')}
    <h3>À ce rythme</h3><div class="w-rythmes" role="group" aria-label="Le rythme">${RYTHMES.map((x) => `<button type="button" data-bougie="${x.bougie}" aria-pressed="${x.bougie === s.bougie}">${icone(x.icone)}<span>${x.nom}</span></button>`).join('')}</div><p class="doux">${{ s: 'Une bougie par semaine, sur dix ans de prix.', q: 'Une bougie toutes les 15 minutes, sur soixante séances.', m: 'Une bougie toutes les 5 minutes, sur vingt séances.' }[s.bougie] || 'Une bougie par jour, sur cinq ans de prix.'}${parJour(s.bougie) ? ` ${parJour(s.bougie)}` : ''}</p>${courant === s.bougie ? `<p class="w-note w-courant">${icone('boussole')}<span>J’ai mis des réglages courants pour ce rythme : le stop, l’objectif et le temps laissé. À vous de les ajuster.</span></p>` : ''}${notes('bougie')}</section><p class="w-fin">Prix inventés pour la maquette, calcul réel. ${DEMAIN}</p>`;
}
const apercus = (s, voir) => s.actifs.map((k) => `<button type="button" data-voir="${k}" aria-pressed="${k === voir}">${jeton(actif(k))}<span>${actif(k).n}</span></button>`).join('');

export const atelier = {
  explique: () => 'Touchez une phrase pour la changer. Je recalcule à chaque fois.',
  titre: 'Tout à la main', classe: 'e-atelier', plein: true, mode: (c, v) => brouillon(c, v).s.monde,
  bande(c, v) {
    B = brouillon(c, v); const { s, neuf, de } = B; if (neuf && pleine(c)) return plein(); const retour = neuf ? (de === 'mots' ? 'creer/mots' : 'creer') : 'regles';
    return `<div class="w-gauche"><div class="w-nomme"><button type="button" class="rond-clair" data-vers="${retour}" aria-label="Retour">${icone('retour')}</button><h1 tabindex="-1" class="invisible">Tout à la main</h1><input type="text" maxlength="34" value="${esc(neuf && s.nom === 'Ma stratégie' ? '' : s.nom)}" placeholder="Ma stratégie" aria-label="Le nom de ma stratégie" autocomplete="off" enterkeyhint="done"></div><div class="w-cartes"></div></div>
    <div class="w-droite"><div class="w-apercu"><div class="w-voir" role="group" aria-label="L’actif à l’écran"></div><div class="w-graphe" id="w-graphe"></div><p class="w-vu"></p></div>
    <section class="w-bilan" aria-label="Le résultat"><div class="w-dessus"><p class="mot-nord">Changez une règle,<br>je regarde.</p><i class="place-nord" data-pose="${tel() ? 'debout' : 'derriere'}" data-ry="${tel() ? .16 : -.14}"></i></div><div class="w-bilan-c"><h2></h2><dl class="r-faits"></dl><p class="w-resume"></p><p class="r-note">Frais compris. ${DEMAIN}</p><div class="r-bas"><button type="button" class="bouton petit" data-garde></button><button type="button" class="lien-simple" data-remet>Tout remettre</button><button type="button" class="lien-simple w-sortir" data-vers="${retour}">Sortir</button></div></div></section></div>`;
  },
  monter(z, ctx) {
    const c = ctx.c, D = B; if (D.neuf && pleine(c)) return () => {};
    const s0 = D.s0, partie = ctx.revient ? null : $('.ecran-bande.part', ctx.racine), venu = !!partie?.matches('.e-strategie'), dOu = venu ? 'regles' : partie?.matches('.e-creer') ? { mots: 'creer/mots', portes: 'creer' }[partie.dataset.vue] : ''; let s = D.s, r = null, valide = null, avant = null, l = [], attend = 0, lent = false, tire = false, bulle = 0, annonces = new Set();
    const zone = $('.w-cartes', z), nom = $('.w-nomme input', z), hote = $('#w-graphe', z), voir = () => { if (!s.actifs.includes(D.voir)) D.voir = s.actifs[0] || monde(s.monde).actifs[0]; return D.voir; };
    const rienFait = () => cleDe(s) === cleDe(s0), noter = () => { D.frais = false; if (rienFait() && !D.depart) jeter(c, D.place); else c.brouillon = { ...c.brouillon, [D.place]: { base: D.base, s: copie(s), ...(D.depart ? { depart: D.depart, phrase: D.phrase } : {}), rythmes: D.rythmes } }; ctx.garder(); };
    // sur téléphone, la bulle passe au-dessus de la barre : si le réglage que l'on bouge est dessous, Nord se tait, son avis est déjà écrit dans la carte
    // de même si elle doit se poser sur un bouton, un curseur ou un avis
    let bouge = null, accueil = D.frais ? 'À vous d’ajuster. Rien n’est encore gardé.' : D.repris ? `On reprend où vous étiez. ${D.neuf ? 'Rien n’est encore gardé.' : 'Vos changements ne sont pas encore gardés.'}` : ''; const cache = () => { if (!tel()) return false; const haut = $('.w-bilan', z).getBoundingClientRect().top, r = bouge?.isConnected && bouge.getBoundingClientRect(); if (r && r.bottom > haut - 118 && r.top < innerHeight) return true; const m = $('.w-bilan .mot-nord', z), bas = haut - 24, L = m.offsetLeft + m.offsetWidth + 6; return $$('button,select,input,summary,label,.w-note', zone).some((x) => { const q = x.getBoundingClientRect(); return q.height && q.bottom > bas - m.offsetHeight - 8 && q.top < bas && q.left < L; }); };
    const dire = (mot, h, seul = false) => { ctx.mot(mot); if (h) ctx.humeur(h, 1, 1.6); const b = $('.w-bilan', z); clearTimeout(bulle); b.classList.remove('parle'); bulle = setTimeout(() => { if (!z.isConnected || (!seul && cache())) return; b.classList.add('parle'); bulle = setTimeout(() => b.classList.remove('parle'), 3400); }, 200); }; // le temps que la bulle change de texte, donc de taille. seul : rien d'autre à l'écran ne le dit, on parle quand même

    /* ---------- le graphique : ce que la stratégie regarde, et où elle aurait acheté ---------- */
    const vue = () => { const id = voir(), S = suite(id, s.bougie), N = tel() ? 64 : 120, e = r ? r.essais.filter((x) => x.id === id) : [], der = e[e.length - 1]; let a = S.n; if (der && der.i1 < S.n - N) a = Math.min(S.n, der.i1 + Math.round(N * .3)); return { ...RIEN, S, b: s.bougie, de: a - N, a, trait: false, axes: true, air: a === S.n ? 2 : 0, ...poses(s, id), essais: e.map((x) => ({ i0: x.i0, i1: x.i1, px: x.px, sortie: x.sortie, r: x.r })) }; };
    const g = chandelles(hote, { ...vue(), nom: 'Le graphique de votre stratégie', fmt: (v) => prixDe(actif(voir()), v) }), vuDit = () => { const o = vue(), k = o.essais.filter((x) => x.i1 >= o.de && x.i0 < o.a).length, a = actif(voir()); $('.w-vu', z).textContent = !r ? a.n : o.a < o.S.n ? `${a.n} : le dernier achat, ${quandEst(o.S, o.essais[o.essais.length - 1].i0, s.bougie)}.` : `${a.n} : ${k ? `${k} achat${k > 1 ? 's' : ''}` : 'aucun achat'} sur ces ${o.a - o.de} ${unites(s.bougie)}.`; };

    /* ---------- ce que disent les curseurs ---------- */
    const mots = () => {
      const id = voir(), a = actif(id), q = (k) => $(`[data-dit="${k}"]`, z), aide = (k, t) => poser($(`[data-aide="${k}"]`, z), t);
      poser(q('stop'), `le prix recule ${recule({ ...s, actifs: ['', ''] }, (t) => `<b>${t}</b>`)}`); aide('stop', `S${surLe(a).slice(1)}, c’est ${nb(s.stop * ordinaire(id, s.bougie), vite(s.bougie) ? 2 : 1)} % sous votre prix d’achat.`);
      if (sansBut(s)) { poser(q('but'), 'je n’ai <b>pas d’objectif</b>, je laisse courir'); aide('but', 'Un gain peut aller loin. Une autre règle me fera sortir.'); }
      else { poser(q('but'), `je gagne <b>${nb(s.but, s.but % 1 ? (s.but * 10 % 1 ? 2 : 1) : 0)} fois</b> ce que je risque`); aide('but', `Pour ne rien perdre, il faut en réussir ${Math.round(aReussir(s.but, id, s.bougie, s.stop))} sur 100.`); }
      const T = temps(s.bougie, s.duree); poser(q('duree'), `<b>${T}</b> ${/^1\D/.test(T) ? 'a' : 'ont'} passé`); aide('duree', vite(s.bougie) ? 'Et de toute façon, tout est refermé avant le soir.' : 'Passé ce délai, on referme, gagnant ou pas.');
      // un seul nombre pour le montant, les barres, la légende et les avis ; et pas de curseur s'il ne change rien
      const vrai = risqueDit(s), sert = risqueReglable(s); poser(q('risque'), `<b>${euros(vrai * 100, 0)}</b><span>${vite(s.bougie) ? `par achat${sert && vrai < s.risque * .9 ? ' : c’est le plus possible, sans emprunter' : ''}` : `${pourcent(s.risque)} % du compte, par achat`}</span>`); $('[data-regle="risque"]', z).hidden = !sert; $('.w-fixe', z).hidden = sert; const p = dixPertes(vrai); $$('.w-pertes em', z).forEach((m, i) => { m.style.transform = `scaleY(${(p[i] / 10000).toFixed(3)})`; }); $('.w-legende b', z).textContent = euros(p[10], 0);
      for (const x of $$('[data-regle]', z)) { x.style.setProperty('--k', (x.value - x.min) / (x.max - x.min) * 100 + '%'); x.setAttribute('aria-valuetext', { stop: journees(s.stop, s.bougie), but: sansBut(s) ? 'pas d’objectif' : `${nb(s.but, 2)} fois`, duree: temps(s.bougie, s.duree), risque: `${euros(vrai * 100, 0)} par achat` }[x.dataset.regle]); }
    };
    const remarques = () => { for (const b of $$('.w-notes', z)) { const k = b.dataset.ici, html = l.map((x, i) => (x.ou === k ? `<p class="w-note ${x.niveau}">${icone(x.niveau === 'non' ? 'croix' : 'boussole')}<span>${x.texte}${x.corrige ? ` <button type="button" class="lien-simple" data-corrige="${i}">Corriger</button>` : ''}</span></p>` : '')).join(''); if (b._html !== html) { b._html = html; poser(b, html); } b.closest('.w-carte')?.classList.toggle('non', $$('.w-carte', z).length > 0 && !!$('.w-note.non', b.closest('.w-carte'))); } };

    /* ---------- le résultat ---------- */
    const bilan = (vif) => {
      const non = l.find((x) => x.niveau === 'non'), T = r && (r.fin / 10000 - 1) * 100, A = avant && (avant.fin / 10000 - 1) * 100, av = (t) => (avant && !vif ? `<small>avant ${t}</small>` : ''), cas = (dt, dd, t, cl = '') => `<div><dt>${dt}</dt><dd class="${cl}">${dd}</dd>${av(t)}</div>`;
      poser($('.w-bilan .r-faits', z), r ? cas('Achats', r.essais.length, avant?.essais.length) + cas('Gagnants', r.gagnes, avant?.gagnes) + cas('Pire creux', `−${nb(r.creux, 1)}\u202f%`, avant && `−${nb(avant.creux, 1)}\u202f%`) + cas('Résultat', pct(T, 1), avant && pct(A, 1), T >= 0 ? 'plus' : 'moins') : ['Achats', 'Gagnants', 'Pire creux', 'Résultat'].map((t) => `<div><dt>${t}</dt><dd>…</dd></div>`).join(''));
      poser($('.w-resume', z), r ? `<b><span class="w-n">${r.essais.length} achat${r.essais.length > 1 ? 's' : ''}, </span>${pct(T, 1)}</b><small>Pire creux −${nb(r.creux, 1)}\u202f%</small>` : `<b>${non && s.conditions.length ? 'Nord dit non' : 'Rien à rejouer'}</b><small>${s.conditions.length ? 'Pas de résultat ainsi' : 'Ajoutez une condition'}</small>`);
      if (!vif) poser($('.w-bilan h2', z), !r ? (s.conditions.length ? non.mot : 'Tout commence par une condition.') : verdict(r, auHasard(s, r), s.bougie)[1]);
      const b = $('[data-garde]', z), pareil = !D.neuf && cleDe({ ...s, nom: nom.value.trim() || 'Ma stratégie' }) === cleDe(s0); b.disabled = !r; poser(b, r ? (tel() ? 'Garder' : pareil ? 'Revoir le résultat' : 'Garder ces règles') : tel() ? 'Garder' : s.conditions.length ? 'Nord dit non' : 'Garder ces règles'); $('[data-remet]', z).hidden = rienFait(); if (!r) b.classList.add('pas'); else b.classList.remove('pas');
    };
    const montrer = (vif) => { l = garder(s); const t0 = performance.now(); r = l.some((x) => x.niveau === 'non') ? null : rejouer(s); lent = performance.now() - t0 > 45; mots(); remarques(); bilan(vif); g.changer(vue(), vif || calme.matches ? 0 : 480); vuDit(); };
    const dessiner = () => { // les cartes sont refaites ; on remet le doigt où il était
      const e = document.activeElement, cle = e && zone.contains(e) ? ['ou', 'champ', 'lien', 'bougie', 'monde', 'actif', 'piece'].filter((k) => e.dataset[k] !== undefined).map((k) => `[data-${k}="${e.dataset[k]}"]`).join('') : ''; const ouverts = $('.w-plus', zone)?.open; poser(zone, cartes(s, voir(), D.courant, tel() ? accueil : '')); accueil = ''; if (ouverts) $('.w-plus', zone).open = true; if (cle) $(cle, zone)?.focus({ preventScroll: true }); const v = $('.w-voir', z); poser(v, apercus(s, voir())); ctx.garnir(z);
    };
    // après chaque changement, Nord compare avec le réglage d'avant. Une version ne compte que si on la garde
    const reagir = () => {
      const neuf = l.find((x) => !annonces.has(x.mot) && x.ou !== 'versions') || l.find((x) => x.niveau === 'non') || l.find((x) => !annonces.has(x.mot)); annonces = new Set(l.map((x) => x.mot)); if (neuf) { dire(neuf.mot, neuf.niveau === 'non' ? 'peine' : 'surprise'); return; } if (!r) { dire('On commence par\nune condition.', 'montre'); return; } if (!r.essais.length) { dire('Elle n’achète\njamais, comme ça.', 'cherche'); return; } if (!avant) { dire('Voilà un début.\nÇa se précise.', 'joie'); return; }
      const n0 = avant.essais.length, n1 = r.essais.length, d = r.creux - avant.creux; if (d <= -4) dire('Un creux plus petit.\nÇa compte.', 'joie'); else if (d >= 4) dire('Attention, le creux\nse creuse.', 'surprise'); else if (n1 < n0 * .7) dire('Moins d’achats,\nmoins de frais.', 'doux'); else if (n1 > n0 * 1.4) dire('Plus d’achats,\nplus de frais.', 'cherche'); else if (Math.abs(r.fin - avant.fin) < 300) dire('Presque pareil.\nBon à savoir.', 'clin'); else dire('Noté. Une règle\nà la fois.', 'clin');
    };
    const valider = (refaire = true) => { avant = valide; noter(); if (refaire) dessiner(); montrer(false); valide = r; reagir(); };

    // Gardée : l'atelier ne reste pas dans l'historique, Retour ramène à la page d'avant.
    const finir = () => {
      const h = history.state, va = () => ctx.aller('regles/premiere', { remplace: true }); if (venu && h?.espace === 'atelier') { passage.premiere = true; history.back(); return; } // on venait de « Ma stratégie » : on y retourne, sans la mettre deux fois
      if (!h?.double) { va(); return; }
      // un panneau refermé a laissé une entrée de plus : on la défait d'abord. L'index ferme ce qui est ouvert quand on recule ; ce panneau vide n'est là que pour l'entendre
      const d = document.createElement('dialog'); let fait = false; d.clore = () => { if (fait) return; fait = true; d.remove(); va(); }; ctx.racine.append(d); history.back(); setTimeout(d.clore, 900);
    };

    /* ---------- les gestes ---------- */
    z.addEventListener('input', (e) => { const k = e.target.dataset.regle; if (!k) return; tire = true; bouge = e.target.closest('.w-reglage,.w-carte'); s[k] = +e.target.value; if (k === 'but' && s.but > 6) s.but = SANS; if (lent) { l = garder(s); mots(); remarques(); return; } cancelAnimationFrame(attend); attend = requestAnimationFrame(() => z.isConnected && montrer(true)); });
    z.addEventListener('change', (e) => {
      const t = e.target, d = t.dataset; if (!d.regle) bouge = t.closest('.w-cond,.bascule'); if (d.regle) { if (!tire) return; tire = false; cancelAnimationFrame(attend); valider(false); } else if (d.champ) { const x = d.ou === 'sortie' ? s.sortie : s.conditions[+d.ou]; x[d.champ] = liste(x, d.champ).find(([v]) => String(v) === t.value)[0]; valider(); } else if ('suit' in d) { s.suit = t.checked; valider(false); }
    });
    // chaque rythme garde ses réglages : on y revient, on les retrouve. La première fois, Nord met des réglages courants, et il le dit
    const rythmer = (b) => {
      const avantB = s.bougie, la = D.rythmes[b], auto = (x) => x?.k === 'tendance' && x.sens === 'sous' && x.n === 50; D.rythmes[avantB] = { stop: s.stop, but: s.but, duree: s.duree, suit: s.suit, sortie: s.sortie && copie(s.sortie) }; s.bougie = b;
      if (la) Object.assign(s, copie(la)); else { Object.assign(s, CADENCE[b]); if (b === 's' && !s.sortie) s.sortie = { k: 'tendance', sens: 'sous', n: 50 }; else if (avantB === 's' && auto(s.sortie)) s.sortie = null; }
      D.courant = la ? '' : b; valider(); const mot = $('.w-courant', zone); if (mot) { mot.scrollIntoView({ block: 'nearest', behavior: calme.matches ? 'auto' : 'smooth' }); bouge = mot; } else bouge = $('.w-rythmes', zone); if (r) dire(la ? 'Vos réglages\nà ce rythme.' : 'J’ai mis des réglages\ncourants à ce rythme.', la ? 'clin' : 'montre');
    };
    const mettre = (k, sortie) => { const x = copie((sortie ? SORTIES : PIECES)[k].neuf); if (sortie) s.sortie = x; else s.conditions.push(x); valider(); const li = $(sortie ? '.w-plus .w-cond' : '.w-conds .w-cond:last-child', zone); if (li && !calme.matches) li.animate([{ opacity: 0, transform: 'translateY(14px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1.2,.36,1)' }); };
    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset; bouge = null;
      if (d.vers && d.vers === dOu && /^atelier/.test(history.state?.espace || '')) { e.stopPropagation(); history.back(); return; } // on repart par où l'on est venu : l'atelier ne reste pas derrière
      if ('ajoute' in d) { const sortie = d.ajoute === 'sortie'; ctx.tiroir(`<h2 tabindex="-1">${sortie ? 'Je sors aussi quand…' : 'J’achète quand…'}</h2>${tuiles(sortie ? SORTIES : PIECES)}`, { classe: 't-pieces', monter: (t, clore) => t.addEventListener('click', (f) => { const p = f.target.closest('[data-piece]'); if (!p) return; clore(); mettre(p.dataset.piece, sortie); }) }); }
      else if (d.piece) mettre(d.piece); else if (d.enleve !== undefined) { if (d.enleve === 'sortie') s.sortie = null; else s.conditions.splice(+d.enleve, 1); valider(); $('[data-ajoute],[data-piece]', zone)?.focus({ preventScroll: true }); }
      else if (d.lien) { if (s.lien === d.lien) return; s.lien = d.lien; valider(); } else if (d.bougie) { if (s.bougie === d.bougie) return; rythmer(d.bougie); }
      else if (d.monde) { if (s.monde === d.monde) return; s.monde = d.monde; s.actifs = cinq(d.monde, s.conditions); D.voir = ''; ctx.accorder(d.monde, b); valider(); }
      else if (d.actif) { const i = s.actifs.indexOf(d.actif); if (i >= 0) { if (s.actifs.length === 1) { dire('Il en faut\nau moins un.', 'clin', true); return; } s.actifs.splice(i, 1); } else { if (s.actifs.length >= 5) { dire('Cinq au plus.\nEnlevez-en un.', 'clin', true); return; } s.actifs.push(d.actif); D.voir = d.actif; } valider(); }
      else if (d.voir) { D.voir = d.voir; for (const x of $$('[data-voir]', z)) x.setAttribute('aria-pressed', x === b); centrer(b.parentElement, b, true); g.changer(vue(), calme.matches ? 0 : 520); mots(); vuDit(); s.conditions.forEach((x, i) => { const m = $(`[data-enleve="${i}"]`, zone)?.parentElement.querySelector('small'); if (m) poser(m, souvent(x, D.voir, s.bougie)); }); }
      else if (d.corrige !== undefined) { Object.assign(s, copie(l[+d.corrige].corrige)); valider(); dire('Voilà,\nc’est mieux.', 'joie'); }
      else if ('remet' in d) { const etait = [copie(s), D.rythmes, nom.value], poserLa = (x, y, n, mot) => { D.s = s = x; D.rythmes = y; D.courant = ''; D.voir = ''; nom.value = n; avant = null; noter(); ctx.accorder(s.monde); dessiner(); montrer(false); valide = r; annonces = new Set(l.map((q) => q.mot)); ctx.humeur('clin', 1, 1.6); if (!tel()) ctx.mot(mot); }; poserLa(copie(s0), {}, D.neuf && s0.nom === 'Ma stratégie' ? '' : s0.nom, 'Comme au départ.'); ctx.dire('Tout est remis.', ['Annuler', () => { if (z.isConnected && !z.classList.contains('part')) poserLa(...etait, 'Comme avant.'); }]); }
      else if ('garde' in d) { if (!r) return; s.nom = nom.value.trim() || 'Ma stratégie'; if (!(D.neuf ? ajouter(c, s) : changer(c, s))) { ctx.dire(PLEIN); ctx.aller('regles/liste'); return; } jeter(c, D.place); if (D.de === 'mots') c.phrase = null; ctx.garder(); finir(); }
    });
    nom.addEventListener('input', () => { s.nom = nom.value.trim() || 'Ma stratégie'; noter(); bilan(false); }); nom.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nom.blur(); } });

    dessiner(); montrer(false); valide = r; annonces = new Set(l.map((x) => x.mot)); const place = $('.w-bilan .place-nord', z), poseNord = () => { place.dataset.pose = tel() ? 'debout' : 'derriere'; ctx.racine.classList.toggle('nord-devant', tel()); }; poseNord(); addEventListener('resize', poseNord); setTimeout(() => g.tracer(900), 120);
    setTimeout(() => { if (z.isConnected && !tel()) dire(D.frais ? 'À vous d’ajuster.\nRien n’est encore gardé.' : D.repris ? 'On reprend\noù vous étiez.' : D.neuf ? 'Par quoi\non commence ?' : 'Changez une règle,\nje regarde.', 'montre'); }, 900);
    return () => { clearTimeout(bulle); cancelAnimationFrame(attend); g.fermer(); removeEventListener('resize', poseNord); ctx.racine.classList.remove('nord-devant'); };
  },
};
