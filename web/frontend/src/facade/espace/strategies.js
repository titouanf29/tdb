// Ma stratégie : ce qu'elle aurait donné, Nord qui refait le chemin, et ses règles en toutes lettres.
import { $, $$, esc, nomDeLigne, poser, calme } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { MONDES, monde, actif, euros, signe, pct, nb } from './compte.js';
import { rejouer, auHasard, maintenant, vite, recue, SansCours } from './moteur.js';
import { reel } from '../mondes.js';
import { seule } from '../adresses.js';
import { retirerFigee } from '../donnees/compte.js';
import { chandelles } from './bougies.js';
import { promeneur, bas, croix, faits, DEMAIN } from './recit.js';
import { coursDe, presente, parJour, libre as sansBut, siennes, active, surLui, verdict, direConditions, direSorties, simplement, simplesSorties, motsDe, court, enListe, copie, cinq, ajuster, T, journees, temps, unites, recul, risqueVrai, tarifDe, LIMITE, PLEIN, interdit, veille, veiller, choisir, retirer, remettre, changer as garderA } from './strategie.js';
import { RYTHMES } from './rythme.js';
import { epure, brut, repli } from './simple.js';
import { liste } from './choisir.js';
import { banc } from './banc.js';

const memo = { cle: '', r: null }, calcul = (s) => { const k = JSON.stringify([s, coursDe(s).map(([id, b]) => { const S = recue(id, b); return S ? [S.n, S.t[S.n - 1], S.c[S.n - 1]] : 0; })]); if (memo.cle !== k) { memo.cle = k; memo.r = rejouer(s); } return memo.r; };
export const enSerie = (r) => ({ o: r.courbe, h: r.courbe, l: r.courbe, c: r.courbe, v: null, t: r.t, n: r.courbe.length });
export const ans = (s) => recul(s.bougie);
// d'où part le pire creux, et où il finit
function creuxDe(l) { let p = 0, pire = [0, 0, 0]; l.forEach((v, i) => { if (v > l[p]) p = i; const d = v / l[p] - 1; if (d < pire[0]) pire = [d, p, i]; }); return pire; }
const versions = (s) => (s.versions > 1 ? `${s.versions} versions essayées.${s.versions >= 10 ? ' À force de retouches, on recopie le passé : essayez-la plutôt sur d’autres marchés.' : ''}` : '');
// un mot de métier, et sa phrase : un toucher l'ouvre, un autre le referme
const sens = ([mot, dit]) => `<details><summary>${mot}</summary><p>${dit}</p></details>`;
// les trois règles : d'abord comme on les dirait à un ami, puis au réglage près, puis les mots à éclaircir
export const lesRegles = (s) => `<dl class="w-regles"><div><dt>J’achète quand</dt><dd>${simplement(s)}.<small>Précisément, quand ${direConditions(s)}.</small></dd></div><div><dt>Je sors si</dt><dd>${simplesSorties(s)}.<small>Précisément, si ${enListe(direSorties(s), 'ou')}.${parJour(s.bougie) ? ` ${parJour(s.bougie)}` : ''}</small></dd></div><div><dt>Je risque</dt><dd>${vite(s.bougie) ? `<i>environ ${euros(risqueVrai(s) * 100, 0)}</i> par achat, sur 10 000. Le stop est tout près, et l’on n’emprunte rien.` : `<i>${nb(s.risque, s.risque % 1 ? (s.risque * 10 % 1 ? 2 : 1) : 0)} % du compte</i> par achat, soit ${euros(s.risque * 100, 0)} sur 10 000.`} Rejouée sur ${enListe(s.actifs.map((id) => actif(id).n))}.</dd></div></dl><div class="w-sens" role="group" aria-label="Les mots expliqués"><span>Un mot vous échappe ?</span>${motsDe(s).map(sens).join('')}</div>`;
// d'où viennent les prix : on le dit partout où l'on rejoue
export const SOURCE = () => (reel.oui ? 'Rejouée sur les vrais cours du passé.' : seule ? 'Prix inventés pour la maquette, calcul réel.' : 'Prix d’exemple, calcul réel.');
// celles de l'ancien site : gardées telles quelles, on peut seulement les retirer
export const anciennes = (c) => (c.figees?.length ? `<section class="carte w-liste w-figees"><h2>De l’ancien site</h2><p class="doux">Gardées telles quelles. On ne peut pas les modifier ici.</p><ul>${c.figees.map((x) => `<li><span class="figee"><b>${esc(x.nom)}</b><small>${x.active ? 'Nord la surveille.' : 'En pause.'}</small></span><button type="button" class="rond-clair" data-oter-figee="${x.n}" aria-label="Retirer ${esc(x.nom)}">${icone('croix')}</button></li>`).join('')}</ul></section>` : '');
export const monterAnciennes = (z, ctx) => z.addEventListener('click', (e) => { const b = e.target.closest('[data-oter-figee]'); if (!b) return; const x = ctx.c.figees.find((y) => String(y.n) === b.dataset.oterFigee); ctx.dire(`Retirer « ${x.nom} » pour de bon ?`, ['Retirer', () => retirerFigee(x.n).then(() => { ctx.dire('Retirée.'); ctx.rafraichir(); }, (f) => ctx.dire(f.message))]); });
// à dix, aucun chemin ne crée : ils disent pourquoi, et mènent à la liste
export const plein = () => `<div class="w-plein"><h1 tabindex="-1">Votre liste est pleine.</h1><p>${PLEIN}</p><button type="button" class="bouton" data-vers="regles/liste">Voir mes stratégies</button></div>`;
// l'atelier revient parfois ici par la touche Retour : il demande alors que la courbe se trace comme la première fois
export const passage = { premiere: false };
const versListe = (ctx) => { const x = $('.ecran-feuille:not(.part) .w-liste', ctx.racine); if (!x) return; const d = x.closest('details'); if (d) d.open = true; x.scrollIntoView({ block: 'center', behavior: calme.matches ? 'auto' : 'smooth' }); $('[data-active][aria-pressed="true"]', x)?.focus({ preventScroll: true }); };

/* ---------- et si… : une seule chose change, et l'on compare ---------- */
function etSi(s) {
  const U = unites(s.bougie), l = [], v = (k, dit, plus) => l.push({ k, dit, s: { ...copie(s), ...plus } });
  if (vite(s.bougie)) l.push({ k: 'frais', dit: 'il n’y avait aucun frais ?' }); if (s.duree * 2 <= Math.max(60, LIMITE[s.bougie][1])) v('duree', `je gardais deux fois plus longtemps ?`, { duree: s.duree * 2 }); else v('duree', `je gardais deux fois moins longtemps ?`, { duree: Math.round(s.duree / 2) });
  if (s.stop < (vite(s.bougie) ? 5 : 3)) v('stop', `le stop était plus loin, à ${journees(s.stop + 1, s.bougie)} ?`, { stop: s.stop + 1 }); else v('stop', `le stop était plus près, à ${journees(s.stop - 1, s.bougie)} ?`, { stop: s.stop - 1 });
  if (!s.conditions.some((x) => x.k === 'tendance' && x.n >= 100) && s.conditions.length < 3) v('fond', `j’attendais aussi que le prix soit au-dessus de sa moyenne de 200 ${U} ?`, { conditions: [...copie(s.conditions), T(200)] }); else if (s.conditions.length > 1) v('moins', 'je ne gardais que la première condition ?', { conditions: copie(s.conditions).slice(0, 1) });
  if (sansBut(s)) v('but', 'je me donnais un objectif, trois fois mon risque ?', { but: 3 }); else if (s.but < 4) v('but', 'je visais un gain plus grand ?', { but: s.but + 1 }); else v('but', 'je visais un gain plus petit ?', { but: s.but - 2 });
  l.push({ k: 'ailleurs', dit: 'je la rejouais sur les autres marchés ?' }); return l.filter((x) => !x.s || !interdit(x.s)); // jamais proposer ce que Nord refuserait
}
function comparer(a, b) {
  const c = b.creux - a.creux, d = (b.fin - a.fin) / 100; if (!b.essais.length) return 'Plus aucun achat : c’est trop exigeant.';
  if (Math.abs(c) < 2 && Math.abs(d) < 5) return 'Presque pareil. Ce réglage ne compte pas beaucoup ici, et c’est plutôt bon signe.'; if (c <= -2 && d < 0) return 'Un creux plus petit, un résultat plus petit aussi. C’est souvent le prix de la tranquillité.';
  if (c <= -2) return 'Mieux des deux côtés, sur ce passé-là. Une fois ne prouve rien : essayez-la aussi sur les autres marchés.'; if (d >= 5 && c >= 2) return 'Un résultat plus grand, mais un creux plus profond. Auriez-vous tenu jusqu’au bout ?';
  if (d >= 5) return 'Mieux sur ce passé-là. Une fois ne prouve rien : essayez-la aussi sur les autres marchés.'; return 'Moins bien sur ce passé-là. C’est noté, on peut l’oublier.';
}
const casesDe = (r) => `<td>${r.essais.length}</td><td>−${nb(r.creux, 1)}\u202f%</td><td class="${r.fin >= 10000 ? 'plus' : 'moins'}">${pct((r.fin / 10000 - 1) * 100, 1)}</td>`, TETE = '<thead><tr><td></td><th scope="col">Achats</th><th scope="col">Pire creux</th><th scope="col">Résultat</th></tr></thead>';

// une règle refusée garde la page qui l'explique, même pour qui trade déjà
const auBanc = (c) => brut(c) && !interdit(active(c));
export const regles = {
  titre: 'Votre stratégie', classe: 'e-strategie', besoins: (c) => (active(c) ? coursDe(active(c)) : []), mode: (c) => active(c)?.monde || c.ici,
  bande(c) {
    if (auBanc(c)) return banc.bande(c);
    const l = siennes(c), s = active(c), m = monde(s.monde);
    return `<div class="w-tete"><span class="w-nom"><h1 tabindex="-1">${esc(s.nom)}</h1>${l.length > 1 ? `${icone('bas')}${liste('data-laquelle', 'laquelle', 'Stratégie', l.map((x, i) => [i, x.nom, { i: 'boussole', d: `${monde(x.monde).nom}, ${vite(x.bougie) ? `bougies de ${temps(x.bougie, 1)}` : ans(x)}` }]), l.indexOf(s))}` : ''}</span><small>${m.nom}, ${s.actifs.length} actif${s.actifs.length > 1 ? 's' : ''}, ${vite(s.bougie) ? `${ans(s)}, bougies de ${temps(s.bougie, 1)}` : `${ans(s)} de prix passés`}</small><button type="button" class="rond-clair" ${l.length >= 10 ? 'data-plein' : 'data-vers="creer"'} aria-label="Nouvelle stratégie">${icone('plus')}</button></div>
    <div class="w-courbe" id="w-courbe"></div><section class="x-recit w-recit" aria-label="Ce qu’elle aurait donné"></section>`;
  },
  feuille(c) {
    if (auBanc(c)) return banc.feuille(c);
    const s = active(c), refus = interdit(s), l = siennes(c), oui = veille(c, s);
    const mesRegles = `<section class="carte"><div class="liste-tete"><h2>Vos règles</h2><button type="button" class="bouton encre petit" data-vers="atelier">Changer</button></div>${lesRegles(s)}<p class="doux w-versions">${versions(s)}</p></section>`;
    const liste = `<section class="carte w-liste"><h2>Mes stratégies</h2><ul>${l.map((x, i) => `<li><button type="button" data-active="${i}" aria-pressed="${x === s}"><i>${icone(x === s ? 'coche' : x.monde)}</i><span><b>${esc(x.nom)}</b><small>${monde(x.monde).court}, ${RYTHMES.find((y) => y.bougie === x.bougie).nom.toLowerCase()}${veille(c, x) ? '. Nord surveille' : ''}</small><small>${epure(c) ? `Quand ${simplement(x)}` : x.conditions.map(court).join(', ')}</small></span></button><button type="button" class="rond-clair" data-oter="${i}" aria-label="Retirer ${esc(x.nom)}">${icone('croix')}</button></li>`).join('')}</ul>${l.length < 10 ? '<button type="button" class="bouton petit" data-vers="creer">Nouvelle stratégie</button>' : `<p class="doux">${PLEIN}</p>`}</section>`;
    const pied = `<p class="pied-e">${SOURCE()} ${DEMAIN} Rien ici n’est un conseil d’investissement.</p>`;
    if (refus) return `<div class="deux inverse"><div>${mesRegles}</div><aside>${liste}</aside></div>${pied}`; // une règle refusée n'est ni rejouée, ni surveillée
    const la = presente(s), absents = s.actifs.filter((id) => !la.actifs.includes(id)), sans = absents.length ? `<p class="doux">Sans ${enListe(absents.map((id) => actif(id).n), 'ni')} : ces cours ne sont pas arrivés.</p>` : ''; // un actif sans cours ne bloque pas les autres
    const r = calcul(s), lignes = la.actifs.map((id) => { const e = r.essais.filter((x) => x.id === id), finis = e.filter((x) => x.issue !== 'cours'); return { a: actif(id), n: e.length, ouvert: e.length - finis.length, g: finis.filter((x) => x.euros > 0).length, somme: e.reduce((t, x) => t + x.euros, 0) }; }).sort((x, y) => x.a.n.localeCompare(y.a.n));
    const si = r.essais.length ? `<section class="carte w-si"><h2>Et si…</h2><p class="doux">Une seule chose change à la fois. Touchez, Nord compare.</p><div class="w-si-l">${etSi(s).map((x) => `<button type="button" data-si="${x.k}" aria-pressed="false">${x.dit}</button>`).join('')}</div><div class="w-si-r" aria-live="polite" hidden></div></section>` : '';
    const parActif = `<section class="carte"><h2>Actif par actif</h2>${s.actifs.length > 1 ? '<p class="doux">Ici, ils se partagent 10 000 €. Sur son graphique, chacun est rejoué seul, avec toute la somme.</p>' : ''}${sans}<div class="lignes par-actif">${lignes.map((x) => `<button type="button" class="ligne-actif" data-vers="actif/${x.a.id}/strategie">${jeton(x.a)}<span class="qui">${nomDeLigne(x.a.n)}<small>${x.n ? `${x.n} achat${x.n > 1 ? 's' : ''}, ${x.g} gagnant${x.g > 1 ? 's' : ''}${x.ouvert ? `, ${x.ouvert} en cours` : ''}` : 'Aucun achat'}</small></span><span class="combien"><b class="${x.somme >= 0 ? 'plus' : 'moins'}">${signe(x.somme, 0)}</b><small>Voir sur le graphique</small></span></button>`).join('')}</div></section>`;
    const surveille = vite(s.bougie) ? `<section class="carte garde-regle"><h2>Nord surveille ?</h2><p>Pas à ce rythme : le temps de vous prévenir, le prix serait déjà parti. Ces règles servent à vous entraîner, sur des séances passées.</p><button type="button" class="bouton encre petit" data-vers="seance/${s.actifs[0]}">Rejouer une séance</button></section>` : `<section class="carte garde-regle"><h2>Nord surveille ?</h2><p>Quand les conditions de cette stratégie sont réunies, il vous prévient. Il n’achète jamais à votre place.</p>${s.sourde !== undefined ? `<p class="w-note">${icone('attention')}<span>Pas celle-ci. ${esc(s.sourde)}</span></p>` : `<label class="bascule"><input type="checkbox" data-veille${oui ? ' checked' : ''}><i></i><span>${oui ? 'Oui, il veille' : 'Non, en pause'}</span></label>`}<ul class="veilles">${la.actifs.map((id) => { const t = surLui(s, id), m = maintenant(t, id); return `<li class="${m.ok ? 'ok' : ''}">${jeton(actif(id))}<span><b>${actif(id).n}</b><small>${m.ok ? 'Tout est réuni' : `Il manque ${m.manque === 1 ? 'une condition' : `${m.manque} conditions`}`}</small></span></li>`; }).join('')}</ul>${la.actifs.some((id) => maintenant(surLui(s, id), id).ok) ? '<p class="doux">Un constat, pas une consigne : c’est vous qui décidez.</p>' : ''}</section>`;
    // pour qui débute : les règles, la surveillance, et le reste sous un seul bouton. La liste reste dehors dès qu'elle sert à choisir
    if (epure(c)) return `<div class="deux inverse"><div>${mesRegles}</div><aside>${surveille}${l.length > 1 ? liste : ''}${anciennes(c)}</aside></div>${repli(c, 'Aller plus loin', `<div class="deux inverse"><div>${si}${parActif}</div>${l.length > 1 ? '' : `<aside>${liste}</aside>`}</div>`, 'strategie')}${pied}`;
    return `<div class="deux inverse"><div>${si}${mesRegles}
      ${parActif}</div>
      <aside>${surveille}
      ${liste}${anciennes(c)}</aside></div>${pied}`;
  },
  geste(ctx, g) { if (auBanc(ctx.c)) banc.geste(ctx, g); else if (g === 'liste') versListe(ctx); else scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); },
  autour: (c) => auBanc(c) ? [] : [['.w-si', 'Une seule chose à la fois.\nSinon, on s’y perd.'], ['.carte:has(.w-versions)', 'Ce sont vos règles.\nJe n’y touche pas.'], ['.carte:has(.ligne-actif)', 'Si un seul actif fait tout,\nc’est souvent la chance.'], ['.garde-regle', 'Je veille.\nVous, vous décidez.'], ['.w-liste', 'Gardez celles\nque vous comprenez.']],
  touche(ctx) { if (!regles.raconter || ctx.racine.classList.contains('raconte')) return false; regles.raconter(); return true; },
  monter(z, ctx, geste) {
    if (auBanc(ctx.c)) { regles.raconter = null; passage.premiere = false; ctx.racine.classList.remove('raconte'); return banc.monter(z, ctx, geste); }
    const c = ctx.c, s = active(c), non = interdit(s); if (geste === 'liste') setTimeout(() => z.isConnected && versListe(ctx), calme.matches ? 60 : 620); if (passage.premiere) { passage.premiere = false; geste = 'premiere'; }
    z.addEventListener('click', (e) => { if (!e.target.closest('[data-plein]')) return; ctx.dire(PLEIN); versListe(ctx); });
    z.addEventListener('change', (e) => { if (e.target.matches('[data-laquelle]')) { choisir(c, +e.target.value); ctx.garder(); ctx.rafraichir(); ctx.accorder(active(c).monde, $('h1', $('.e-strategie:not(.part)', ctx.racine))); } });
    if (non) { // gardée du temps où c'était possible : pas de résultat, et de quoi la remettre d'aplomb
      $('#w-courbe', z).innerHTML = '<i class="place-nord w-refusee" data-pose="debout"></i>'; ctx.loger($('.w-refusee', z)); poser($('.w-recit', z), `<h2>Nord dit non.</h2><p class="r-dit">${non.texte} Je ne la rejoue pas ainsi.</p><div class="r-bas">${non.corrige ? '<button type="button" class="bouton petit" data-corrige>Corriger</button>' : ''}<button type="button" class="lien-simple" data-vers="atelier">Mes règles</button></div>`); regles.raconter = null;
      $('[data-corrige]', z)?.addEventListener('click', () => { garderA(c, { ...copie(s), ...copie(non.corrige) }); ctx.garder(); ctx.rafraichir(); ctx.dire('C’est corrigé.'); }); return () => {};
    }
    const r = calcul(s), S = enSerie(r), n = S.n, h = auHasard(s, r), v = verdict(r, h, s.bougie), l = r.essais, libre = vite(s.bougie) && r.essais.length ? rejouer(s, { gratuit: true }) : null, hote = $('#w-courbe', z), recit = $('.w-recit', z), K = (r.finGarde / 10000 - 1) * 100; let minute = 0, k = -1; const plusTard = (f, ms) => { clearTimeout(minute); minute = setTimeout(() => z.isConnected && f(), calme.matches ? 0 : ms); };
    const BASE = { courbes: [], zones: [], lignes: [{ v: 10000, nom: '', doux: true }], marge: innerWidth > 820 ? 88 : 62 }, g = chandelles(hote, { S, b: s.bougie, de: 0, a: n, trait: true, axes: true, air: Math.round(n * .02), nom: `Votre compte avec « ${s.nom} », sur ${ans(s)}`, fmt: (x) => euros(x, 0), muet: true, ...BASE }), P = promeneur(ctx, hote, g, (x) => { recit.style.setProperty('--x', x.toFixed(1) + 'px'); if (compte) compte(Math.max(0, Math.min(n - 1, Math.round(P.ici)))); }), OU = { trait: true }; let compte = null;
    const changer = (html) => { poser(recit, html); if (!calme.matches) recit.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }); }, note = `${libre ? `Frais compris${epure(c) ? '' : `, ${tarifDe(s)}`} : ils ont pris ${euros(r.couts, 0)}.` : epure(c) ? 'Frais compris.' : `Frais compris : ${tarifDe(s)}.`} ${DEMAIN}`;
    const resume = (bouge = true) => { if (k >= 0) ctx.passer(null); k = -1; clearTimeout(minute); ctx.racine.classList.remove('raconte'); changer(`<h2>${v[1]}</h2>${l.length ? faits(r) : `<p class="r-dit">${v[2]}</p>`}<p class="r-note">${note}</p>${l.length ? `<div class="w-sens">${sens(['Pire creux', 'La plus forte baisse de votre compte, depuis son plus haut : ce qu’il aurait fallu supporter.'])}</div>` : ''}<div class="r-bas">${l.length ? '<button type="button" class="bouton petit" data-visite>Expliquez-moi</button><button type="button" class="lien-simple" data-vers="atelier">Mes règles</button>' : '<button type="button" class="bouton petit" data-vers="atelier">Mes règles</button>'}</div>`); if (bouge) { g.changer(BASE, 600); P.aller(n - 1, 900, OU); } };

    /* ---------- le chemin, expliqué ---------- */
    const [baisse, pic, fond] = creuxDe(r.courbe), sorti = r.courbe.findIndex((x, i) => i > fond && x >= r.courbe[pic]), mois = (a, b) => { const m = Math.round((r.t[b] - r.t[a]) / 2.63e9); return m < 1 ? 'quelques semaines' : m === 1 ? 'un mois' : `${m} mois`; };
    const pas = [
      { va: [0, n - 1, 3400], texte: `On part de 10 000 € fictifs, il y a ${ans(s)}. Je refais le chemin avec vous : ${l.length} achat${l.length > 1 ? 's' : ''}, dont ${r.gagnes} gagnant${r.gagnes > 1 ? 's' : ''}.` },
      ...(baisse < -.005 ? [{ va: [pic, fond, 1700], sens: 'baisse', texte: `Ici, le pire creux : ${pct(baisse * 100, 1)}. ${sorti < 0 ? 'Le compte n’en est pas encore sorti.' : `Il a fallu ${mois(fond, sorti)} pour remonter.`} C’est là que beaucoup abandonnent.` }] : []),
      ...(libre ? [{ gratuit: 1, ici: Math.round(n * .7), humeur: 'surprise', texte: `Et les frais ? ${l.length} achat${l.length > 1 ? 's' : ''}, donc ${l.length * 2} ordres : ${euros(r.couts, 0)}. La ligne dorée, c’est la même chose sans frais : ${pct((libre.fin / 10000 - 1) * 100, 1)}, au lieu de ${pct((r.fin / 10000 - 1) * 100, 1)}.` }] : []),
      { garde: 1, ici: Math.round(n * .15), texte: `Et sans règles ? Acheter au début et garder, c’est la ligne dorée : ${pct(K, 0)}, mais avec un creux de −${nb(r.creuxGarde, 0)} %.` },
      { ici: Math.round(n * .55), humeur: 'cherche', texte: `Et la chance ? ${v[2]}` },
      { ici: n - 1, humeur: 'doux', texte: 'Et demain ? Personne ne le sait. Si vous changez quelque chose, changez une seule règle à la fois : vous saurez d’où vient la différence.', fin: 1 },
    ];
    function etape(i) {
      const x = pas[i]; if (k < 0) ctx.passer(() => { if (z.isConnected && k >= 0) resume(); }); /* la touche Retour referme l'explication */ k = i; ctx.racine.classList.add('raconte'); changer(`${croix('Revenir au résultat')}<p class="r-dit" aria-live="polite">${x.texte}</p>${bas(i, pas.length, x.fin ? '<button type="button" class="bouton petit" data-vers="atelier">Changer une règle</button>' : '')}`);
      g.changer({ ...BASE, courbes: x.garde ? [{ vals: r.garde, classe: 'deux', nom: 'Acheter et garder' }] : x.gratuit ? [{ vals: libre.courbe, classe: 'deux', nom: 'Sans les frais' }] : [], zones: x.sens ? [{ i0: x.va[0], i1: x.va[1], classe: x.sens }] : [] }, 620);
      if (x.va) { P.aller(x.va[0], i ? 620 : 420, OU); plusTard(() => { if (k !== i) return; if (x.sens) ctx.humeur('glisse', 1, 1.7); P.aller(x.va[1], x.va[2], OU); plusTard(() => k === i && ctx.humeur(x.sens ? 'surprise' : r.fin >= 10000 ? 'joie' : 'doux', 1), x.va[2] + 60); }, i ? 760 : 480); if (calme.matches) P.aller(x.va[1], 1, OU); } else { P.aller(x.ici, 900, OU); ctx.humeur(x.humeur || 'montre', -1, 2.8); }
      $('.r-bas .bouton', recit)?.focus({ preventScroll: true });
    }
    regles.raconter = () => { if (!l.length) return; if (scrollY > 24) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); etape(0); };

    /* ---------- la première fois : la courbe se trace sous ses pieds ---------- */
    P.aller(n - 1, 1, OU); P.monter();
    if (geste === 'premiere' && l.length && !calme.matches) {
      const DUREE = 4600; changer(`<h2>Je rejoue vos règles, ${vite(s.bougie) ? 'bougie après bougie' : s.bougie === 's' ? 'semaine après semaine' : 'jour après jour'}.</h2>${faits(r)}<p class="r-note w-date"></p><div class="r-bas"><button type="button" class="lien-simple" data-passer>Voir tout de suite</button></div>`); const dd = $$('.r-faits dd', recit), date = $('.w-date', recit); dd[3].className = '';
      // où en était le compte ce jour-là : les achats, les gagnants, le pire creux, le résultat
      const A = new Int32Array(n), G = new Int32Array(n), C = new Float32Array(n); for (const e of l) { A[e.k0 - r.debut]++; if (e.issue !== 'cours' && e.euros > 0) G[e.k1 - r.debut]++; } let haut = 0, vu = -1; for (let i = 0; i < n; i++) { if (i) { A[i] += A[i - 1]; G[i] += G[i - 1]; C[i] = C[i - 1]; } haut = Math.max(haut, r.courbe[i]); C[i] = Math.max(C[i], (1 - r.courbe[i] / haut) * 100); }
      compte = (i) => { if (i === vu) return; vu = i; dd[0].textContent = A[i]; dd[1].textContent = G[i]; dd[2].textContent = `−${nb(C[i], 1)}\u202f%`; dd[3].textContent = pct((r.courbe[i] / 10000 - 1) * 100, 1); date.textContent = vite(s.bougie) ? `Nous sommes le ${new Date(r.t[i]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}.` : `Nous sommes en ${new Date(r.t[i]).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}.`; };
      P.aller(0, 1, OU); setTimeout(() => { if (!z.isConnected) return; P.oublier(); P.aller(0, 1, OU); P.aller(n - 1, DUREE, { trait: true, egal: true }); g.tracer(DUREE, true); }, 500);
      plusTard(() => { compte = null; resume(false); ctx.humeur(v[0] === 'tient' ? 'joie' : v[0] === 'perd' ? 'peine' : r.fin >= 10000 ? 'fier' : 'doux', 1, 2.2); }, DUREE + 700);
    } else { resume(false); setTimeout(() => g.tracer(1000), 120); setTimeout(() => ctx.humeur(r.fin >= 10000 ? 'joie' : 'salue', 1, 1.6), 900); }

    z.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if ('visite' in d) regles.raconter(); else if ('avance' in d) etape(k + 1); else if ('recule' in d) etape(k - 1); else if ('fin' in d || 'passer' in d) { compte = null; resume(); $('.r-bas .bouton', recit)?.focus({ preventScroll: true }); } });
    z.addEventListener('keydown', (e) => { if (e.key === 'Escape' && k >= 0) { e.preventDefault(); resume(); $('.r-bas .bouton', recit)?.focus({ preventScroll: true }); } });
    const cadre = () => P.cadrer(); addEventListener('resize', cadre);
    return () => { clearTimeout(minute); g.fermer(); removeEventListener('resize', cadre); ctx.racine.classList.remove('raconte', 'nord-devant'); regles.raconter = null; };
  },
  monterFeuille(f, ctx) {
    if (auBanc(ctx.c)) return banc.monterFeuille(f, ctx);
    const c = ctx.c;
    f.addEventListener('change', (e) => { if (!e.target.matches('[data-veille]')) return; const oui = e.target.checked; veiller(c, active(c), oui); ctx.garder(); $('.garde-regle .bascule span', f).textContent = oui ? 'Oui, il veille' : 'Non, en pause'; ctx.humeur(oui ? 'guette' : 'calme', 1, 2); }); monterAnciennes(f, ctx);
    if (interdit(active(c))) { monterListe(f, ctx); return; } const lu = $('.w-si-r', f), essais = etSi(active(c)); let choisi = null;
    f.addEventListener('click', (e) => {
      const q = e.target.closest('[data-si],[data-adopte],[data-laisse]'); if (!q) return; const s = active(c), r = calcul(s), clore = () => { lu.hidden = true; for (const x of $$('[data-si]', f)) x.setAttribute('aria-pressed', 'false'); };
      if ('laisse' in q.dataset) { clore(); choisi = null; $('[data-si]', f).focus({ preventScroll: true }); return; }
      if ('adopte' in q.dataset) { if (!choisi) return; garderA(c, choisi); ctx.garder(); const replie = q.closest('.repli'); if (!replie) scrollTo({ top: 0, behavior: 'instant' }); ctx.rafraichir();
        // pour qui débute, on reste dans « Aller plus loin », ouvert, là où l'on essayait
        if (replie) { const d = $('.ecran-feuille:not(.part) .repli', ctx.racine), si = d && $('.w-si', d); if (d) d.open = true; if (si) { si.scrollIntoView({ block: 'start', behavior: 'instant' }); $('[data-si]', si)?.focus({ preventScroll: true }); } }
        ctx.dire(replie ? 'C’est changé. Le nouveau résultat est en haut de la page.' : 'C’est changé. Une règle à la fois, c’est la bonne méthode.'); return; }
      const x = essais.find((y) => y.k === q.dataset.si), ferme = q.getAttribute('aria-pressed') === 'true'; clore(); if (ferme) return; q.setAttribute('aria-pressed', 'true'); choisi = null;
      // les autres marchés demandent leurs cours : on le dit, et l'on compare quand ils sont là
      const partout = x.k === 'ailleurs' ? MONDES.map((m) => ({ m, s: m.id === s.monde ? s : ajuster({ ...copie(s), monde: m.id, actifs: cinq(m.id, s.conditions) }) })) : []; if (partout.length) { lu.hidden = false; poser(lu, '<p>Je vais chercher les cours des cinq marchés…</p>'); }
      ctx.avec(partout.flatMap((y) => coursDe(y.s)), () => { if (!q.isConnected || q.getAttribute('aria-pressed') !== 'true') return; let html; if (x.k === 'ailleurs') { const l = partout.map((y) => { try { return { m: y.m, r: rejouer(y.s) }; } catch (z) { if (z instanceof SansCours) return null; throw z; } }).filter(Boolean), n = l.filter((y) => y.r.fin > 10000).length; html = `<table>${TETE}<tbody>${l.map((y) => `<tr${y.m.id === s.monde ? ' class="ici"' : ''}><th scope="row">${y.m.court}</th>${casesDe(y.r)}</tr>`).join('')}</tbody></table><p>${n === 0 ? 'Elle ne gagne nulle part, sur ce passé-là.' : `Elle gagne sur ${n} marché${n > 1 ? 's' : ''} sur ${l.length}.`} Une règle solide tient à peu près partout, même là où on ne l’a pas réglée.</p>`; }
      else if (x.k === 'frais') { const b = rejouer(s, { gratuit: true }); html = `<table>${TETE}<tbody><tr><th scope="row">Avec les frais</th>${casesDe(r)}</tr><tr class="ici"><th scope="row">Sans les frais</th>${casesDe(b)}</tr></tbody></table><p>Les frais ont pris ${euros(r.couts, 0)}. ${r.fin < 10000 && b.fin > 10000 ? 'À eux seuls, ils changent un gain en perte.' : 'Plus on achète souvent, plus ils pèsent.'}</p>`; }
      else { const b = rejouer(x.s); choisi = x.s; html = `<table>${TETE}<tbody><tr><th scope="row">Maintenant</th>${casesDe(r)}</tr><tr class="ici"><th scope="row">Avec ça</th>${casesDe(b)}</tr></tbody></table><p>${comparer(r, b)}</p><div class="w-si-b"><button type="button" class="bouton encre petit" data-adopte>Garder ce changement</button><button type="button" class="lien-simple" data-laisse>Laisser comme avant</button></div>`; }
      lu.hidden = false; poser(lu, html); if (!calme.matches) lu.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1.2,.36,1)' }); const z = lu.getBoundingClientRect(); if (z.bottom > innerHeight - 90) scrollBy({ top: Math.min(z.bottom - innerHeight + 110, z.top - 120), behavior: calme.matches ? 'auto' : 'smooth' }); });
    });
    monterListe(f, ctx);
  },
};
// la liste : en choisir une, en retirer une. Même la dernière, et l'on peut toujours revenir en arrière
export function monterListe(f, ctx) {
  const c = ctx.c; f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-active],[data-oter]'); if (!b) return;
    if (b.dataset.active !== undefined) { if (+b.dataset.active === c.active) return; choisir(c, +b.dataset.active); ctx.garder(); scrollTo({ top: 0, behavior: 'instant' }); ctx.rafraichir(); ctx.accorder(active(c).monde, $('.e-strategie:not(.part) h1', ctx.racine)); return; }
    const i = +b.dataset.oter, etait = siennes(c)[i] === active(c), x = retirer(c, i); ctx.garder(); if (siennes(c).length) { ctx.rafraichir(); ctx.accorder(active(c).monde); } else ctx.aller('creer', { remplace: true });
    ctx.dire('Retirée.', ['Annuler', () => { if (!remettre(c, i, x, etait)) { ctx.dire(PLEIN); return; } ctx.garder(); if (ctx.racine.dataset.ecran === 'regles') { ctx.rafraichir(); ctx.accorder(active(c).monde); } else ctx.aller('regles', { remplace: ctx.racine.dataset.ecran === 'creer' }); }]);
  });
}
