// L'espace : la connexion, puis le site une fois entré. Un bandeau de couleur, une feuille claire posée dessus, et Nord debout au bord.
import { $, $$, borne, calme, esc, poser, typo, typoDans, centrer, relayer } from './commun.js';
import { icone } from '../cases.js';
import { MONDES, monde, teintes } from '../mondes.js';
import { garder, relire, ancien, oublier, palette, trouverActif, LECONS, refermerALHeure } from './compte.js';
import { direFermee } from './a-l-heure.js';
import { connexion, inscription, connaissance, dejaDit } from './entree.js';
import { logout } from '../../lib/auth.ts';
import { accueil } from './accueil.js';
import { marches, filtrer } from './marches.js';
import { siennes } from './strategie.js';
import { SansCours, manque, dehors } from './moteur.js';
import { creerCloche } from './cloche.js';
import { epure, brut } from './simple.js';
import { gout, nordParle } from './gouts.js';
import { aSuivre } from './poste.js';
import { seule, chezSoi, connecte, adresseDe, cheminDe, adresseVitrine, choisirBase } from '../adresses.js';
import { compte, signaler } from '../donnees/compte.js';
import { siPerdue } from '../donnees/reseau.js';
import { ouvrirComment } from './score.js';
import { scoreIci } from '../donnees/signes.js';
import { entrerVrai, sortirVrai, lireBougies, lirePrix, lireActif, redemander, regarder, auCours, neRienDire } from '../donnees/cours.js';
import { idDe, catalogue, ranger } from '../donnees/symboles.js';
import { jeton, prixDe, varDe, actif } from '../mondes.js';
import { touches, ligneTenue } from './touches.js';
import { ouvrirListe, toucheListe } from './choisir.js';
import { enPhrase, remonter } from '../imprevu.js';

// Les écrans de l'arrivée sont là d'emblée. Les autres viennent quand on les ouvre, ou un peu avant : quand rien ne presse, ou dès qu'un doigt approche de leur porte.
const ECRANS = { connexion, inscription, connaissance, accueil, marches }, tard = (venir, donner) => { const t = () => (t.va ||= venir().then((m) => { if (donner) Object.assign(ECRANS, donner(m)); return (t.la = m); }, (e) => { t.va = null; t.rates = (t.rates || 0) + 1; throw e; })); return t; };
const TARD = {
  actif: tard(() => import('./fiche.js'), (m) => ({ actif: m.fiche })), nord: tard(() => import('./parler.js'), (m) => ({ nord: m.nordEcran })), apprendre: tard(() => import('./apprendre.js'), (m) => ({ apprendre: m.apprendre, lecon: m.leconEcran })), jouer: tard(() => import('./jouer.js'), (m) => ({ jouer: m.jouer })), question: tard(() => import('./question.js'), (m) => ({ question: m.question })),
  presse: tard(() => import('./presse.js'), (m) => ({ presse: m.presse })), tous: tard(() => import('./tous.js'), (m) => ({ tous: m.tous })), occasions: tard(() => import('./occasions.js'), (m) => ({ occasions: m.occasions })), moi: tard(() => import('./moi.js'), (m) => ({ moi: m.moi })), temps: tard(() => import('./temps.js'), (m) => ({ temps: m.temps })), seance: tard(() => import('./seance.js'), (m) => ({ seance: m.seance })),
  regles: tard(() => import('./strategies.js'), (m) => ({ regles: m.regles })), creer: tard(() => import('./creer.js'), (m) => ({ creer: m.creer })), atelier: tard(() => import('./atelier.js'), (m) => ({ atelier: m.atelier })), equipe: tard(() => import('./equipe.js'), (m) => ({ equipe: m.equipe })),
}, RECHERCHE = tard(() => import('./recherche.js')), VISITE = tard(() => import('./visite.js')); TARD.lecon = TARD.apprendre;
const premierMot = (chemin) => String(chemin).split('/')[0], COUPE = 'La connexion a coupé.';
/** L'écran de ce chemin est-il là ? */
export const pret = (chemin) => { const t = TARD[premierMot(chemin)]; return !t || !!t.la; };
/** Le faire venir. À la deuxième coupure, la vraie adresse prend le relais : le site a peut-être changé de version pendant la visite. */
export const preparer = (chemin) => { const t = TARD[premierMot(chemin)]; return t ? t().catch(() => { if (t.rates > 1 && !seule && navigator.onLine) { location.assign(adresseDe(chemin)); return new Promise(() => {}); } throw new Error(COUPE); }) : Promise.resolve(); };
/** Tout faire venir, d'un coup : pour les essais. */
export const toutPreparer = () => Promise.all([...Object.values(TARD), RECHERCHE, VISITE].map((t) => t()));
const ONGLETS = [['accueil', 'accueil', 'Accueil'], ['marches', 'courbe', 'Marchés'], ['nord', null, 'Nord'], ['apprendre', 'livre', 'Apprendre'], ['jouer', 'rejouer', 'S’entraîner']];
const PARENT = { actif: 'marches', tous: 'marches', occasions: 'marches', presse: 'marches', lecon: 'apprendre', temps: 'jouer', question: 'jouer', seance: 'jouer', regles: 'jouer', creer: 'jouer', atelier: 'jouer', moi: '', equipe: 'moi' }, TENU = { accueil: 1, nord: 1, presse: 1, marches: 1, actif: 2, regles: 1, creer: 2, jouer: 1, question: 1, temps: 3, moi: 2 }; // ce qui dépasse ce rang dans l'adresse est un geste, pas un écran
// Marchés, ce sont trois pages côte à côte : elles gardent la même rangée en haut, et l'on passe de l'une à l'autre d'un toucher
const RUBRIQUES = [['marches', 'Actifs'], ['occasions', 'Scanner', 'radar'], ['presse', 'Actualités']], RANG = { occasions: 1.2, presse: 1.4 }, estRubrique = (nom) => RUBRIQUES.some((x) => x[0] === nom);
// un compte effacé ne revient pas : ni par la touche Retour, ni après un rechargement
const VIERGE = 'captentdb-vierge', vierge = (oui) => { try { if (oui === undefined) return !!sessionStorage.getItem(VIERGE); if (oui) sessionStorage.setItem(VIERGE, '1'); else sessionStorage.removeItem(VIERGE); } catch { /* tant pis */ } return false; };
const SORTIE = ['Quitter la maquette', 'Quitter']; // sur le site, ce bouton ne sert qu'à la connexion et à l'inscription : en visite, le ruban le remplace
// en visite, un ruban dit franchement que tout est un exemple, et mène à un vrai compte
const RUBAN = () => `<p><span class="long">Vous visitez le site : ce compte et ces prix sont des exemples.</span><span class="court">Visite d’exemple</span></p>${connecte() ? '<a href="/espace">Mon espace</a>' : '<button type="button" data-vers="inscription">Créer mon compte</button>'}<button type="button" class="ruban-x" data-quitter aria-label="Quitter la visite">${icone('croix')}</button>`;
const decoder = (t) => { try { return decodeURIComponent(t); } catch { return t; } };
// l'actif d'une adresse : son nom d'ici (« or »), ou son symbole (« GC=F », « AIR.PA »)
const deLAdresse = (t) => { const x = decoder(t || ''); return trouverActif(chezSoi() ? idDe(x) : x) || trouverActif(x) || (chezSoi() ? trouverActif(idDe(x.toUpperCase())) : null); };
const chercherAilleurs = (s) => catalogue().then((l) => { const v = decoder(s).toUpperCase(), x = l.find((y) => y.symbol === v); if (x) ranger(x); return !!x; }, () => false);
// en attendant les cours : le même en-tête, et la place de ce qui arrive
const ossature = (a, titre) => `<div class="attend"><div class="att-tete">${a ? jeton(a, 'grand') : ''}<div><h1 tabindex="-1">${esc(a ? a.n : titre)}</h1><p>${a && a.prix !== null ? `<b data-px="${a.id}">${prixDe(a)}</b> <span data-vr="${a.id}">${varDe(a.v)}</span>` : ''}</p></div></div><p class="mot-nord" aria-live="polite">Je vais chercher les cours…</p><i class="place-nord"></i></div>`, ossatureBas = '<div class="att-bas" aria-hidden="true"><i></i><i></i><i></i></div>';

export function creerEspace({ racine, scene, garnir, photographier, veiller, animations, toucher, tenir, dort, mondeVitrine, rythmeVitrine, petiteLigne = () => false, sortir }) {
  const lien = ([id, ic, t]) => `<button type="button" class="o-${id}" data-vers="${id}">${ic ? icone(ic) : '<span class="mini" data-mini aria-hidden="true"></span>'}<span>${t}</span></button>`;
  racine.innerHTML = `<div class="ruban" id="e-ruban" hidden></div><header class="tete" id="e-tete"><button type="button" class="rond-clair retour-b" data-retour aria-label="Retour">${icone('retour')}</button><button type="button" class="logo" data-logo aria-label="CaptenTDB, accueil"><svg class="logo-nom" aria-hidden="true"><use href="#marque"/></svg><svg class="logo-signe" aria-hidden="true"><use href="#signe"/></svg></button>
    <nav class="onglets" aria-label="Mon espace"><i class="onglets-marque" aria-hidden="true"></i>${ONGLETS.map(lien).join('')}</nav>
    <button type="button" class="chercher" data-chercher aria-label="Chercher un actif, une leçon, un mot"><svg width="22" height="22" aria-hidden="true"><use href="#i-loupe"/></svg><span>Un actif, une leçon, un mot</span></button>
    <button type="button" class="cloche-b" data-cloche aria-haspopup="dialog" aria-label="Vos avis">${icone('cloche')}<i class="cl-n" aria-hidden="true" hidden></i></button><a class="admin-b" href="/admin" aria-label="Administration" hidden>${icone('bouclier')}</a><button type="button" class="avatar" data-vers="moi" aria-label="Mon espace"></button><button type="button" class="quitter" data-quitter><span>${SORTIE[0]}</span></button>
    <nav class="rubriques" aria-label="Marchés">${RUBRIQUES.map(([id, t, ic]) => `<button type="button" data-vers="${id}">${ic ? icone(ic) : ''}<span>${t}</span></button>`).join('')}</nav></header>
  <main class="page-e"><div class="bande" id="e-bande"><div class="bande-fond" id="e-fond"></div><div class="nappe-e" id="e-nappe" aria-hidden="true"></div><div class="bande-zone" id="e-zone"></div></div>
  <div class="hote-3d hote-espace" id="e-hote" aria-hidden="true"></div>
  <div class="feuille-e" id="e-feuille"></div></main>
  <div class="barre-ordre" id="e-basse"></div>
  <div class="hote-3d hote-marche" id="e-marche" aria-hidden="true"><p class="parole sur-clair" id="e-parole"></p></div>
  <p class="invisible" role="status" aria-live="polite" id="e-annonce"></p>
  <div class="mot-bref" id="e-bref" role="status" aria-live="polite" hidden></div>`;
  const tete = $('#e-tete'), ruban = $('#e-ruban'), bande = $('#e-bande'), fond = $('#e-fond'), nappe = $('#e-nappe'), zone = $('#e-zone'), hote = $('#e-hote'), feuille = $('#e-feuille'), annonce = $('#e-annonce'), bref = $('#e-bref'), marque = $('.onglets-marque', racine), basse = $('#e-basse'), sol = $('#e-marche'), TITRE = document.documentElement.dataset.titre || document.title, parole = $('#e-parole'), onglets = $('.onglets', racine); garnir(racine);
  let c = null, ouvert = false, ici = '', args = [], ecran = null, fermer = null, place = null, vise = null, viseA = 0, neuve = true, porte = false, enRoute = null, nappeVa = null, suiveur = null, couleurs = null, mode = null, revient = false, visite = null; const t = () => performance.now() / 1000;

  // « si je l'appelle » : il ne commente plus. Là où sa bulle fait avancer (une leçon, une stratégie, le jeu), il parle toujours
  const MUETS = new Set(['accueil', 'marches', 'tous', 'occasions', 'moi', 'actif', 'regles']), discret = () => !!c && gout(c, 'nord') === 'calme';
  const bulle = () => { const b = $('.mot-nord', zone.lastElementChild || zone); return b && ($(':scope>p', b) || b); }, aBouton = (b) => b.matches('.a-nord .mot-nord>p');
  const ecrireBulle = (b, texte, html) => { b.dataset.dit = texte; const mettre = () => { if (html) poser(b, html); else b.textContent = typo(texte); b.classList.remove('change'); }; if (calme.matches) { mettre(); return; } b.classList.add('change'); setTimeout(() => b.dataset.dit === texte && mettre(), 170); };
  // moins de vingt lettres de large : le texte est très grand pour cet écran, on empile (espace-serre.css)
  const serrer = () => { const lettre = parseFloat(getComputedStyle(document.documentElement).fontSize); racine.classList.toggle('serre', innerWidth < 19.95 * lettre); racine.classList.toggle('etroit', innerWidth < 70 * lettre); };
  const ctx = {
    get c() { return c; }, get porte() { return porte; }, scene, garnir, animations, mondeChoisi: mondeVitrine, rythmeChoisi: rythmeVitrine || (() => null), racine,
    ouvrir(neuf) { c = neuf; vierge(false); habiller(); }, garder: () => garder(c),
    // chez soi : ce qui attend part d'abord, puis la session se ferme et l'on revient à la présentation
    async deconnecter(el) { await compte.vider().catch(() => {}); await logout(); compte.oublier(); choisirBase(false); quitter({ el }); },
    // le compte vient d'être suspendu : il ne reste qu'une porte, écrire à l'équipe (entree.js)
    suspendre(refus) { if (!c || !c.vrai) return; ctx.ferme = refus; compte.oublier(); c = null; ctx.voir(); aller('connexion', { remplace: true }); },
    effacer() { oublier(); vierge(true); aller('inscription', { sens: -1 }); c = null; ctx.voir(); }, // tout recommencer : on repart de la première question
    humeur(h, sens = 1, duree) { tenir(); scene.humeur(h, t(), sens, duree); },
    // la bulle de Nord, sur l'écran en cours
    mot(texte, html) { if (discret() && MUETS.has(racine.dataset.ecran)) return; const b = bulle(); if (!b || b.dataset.dit === texte) return; if (!html && aBouton(b)) chuchoter(texte, 5200); else ecrireBulle(b, texte, html); },
    viser(p, ms = 1e9) { vise = p; viseA = performance.now() + ms; },
    loger(el) { if (!el) return; place = el; neuve = true; }, // une autre place, sur le même écran : il y court
    suivre(f) { suiveur = f; },
    // un petit message, dit par Nord : au téléphone, juste au-dessus des onglets ; sur ordinateur, en haut. Il reste le temps d'être lu, et ne suit pas d'un écran à l'autre
    taire() { clearTimeout(ctx.dire.t); bref.hidden = true; }, // ce que Nord vient d'annoncer n'est plus vrai
    dire(texte, action) { const bas = matchMedia('(max-width:820px)').matches; ctx.dire.a = performance.now(); bref.hidden = false; bref.innerHTML = `<span class="mini" data-mini aria-hidden="true"></span><span>${esc(typo(texte))}</span>${action ? `<button type="button">${esc(action[0])}</button>` : ''}`; bref.classList.toggle('bref-haut', !!action && texte.length > 3 * (27 - action[0].length)); /* trop de lignes à côté du bouton : sur un téléphone, il passe dessous */ garnir(bref); if (action) $('button', bref).addEventListener('click', () => { bref.hidden = true; action[1](); }); if (!calme.matches) bref.animate([{ transform: `translate(-50%,${bas ? 40 : -120}%)`, opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: bas ? 300 : 480, easing: 'cubic-bezier(.22,1.2,.36,1)' }); clearTimeout(ctx.dire.t); ctx.dire.t = setTimeout(() => { bref.hidden = true; }, action ? 7000 : Math.max(3200, texte.length * 60)); },
    barrer() { if (!ecran?.barre) return; for (const [o, dedans] of [[$('.ecran-bande:not(.part) .x-gestes', zone), ecran.barre], [basse, ecran.entete]]) if (o) { poser(o, dedans.call(ecran, c, args[0])); garnir(o); } }, // acheter, vendre : quand ce que l'on possède a changé
    voir() { racine.dataset.vue = (c && c.vue) || ''; racine.classList.toggle('simple', !!c && epure(c)); racine.classList.toggle('brut', !!c && brut(c)); racine.classList.toggle('discret', discret()); document.documentElement.style.fontSize = ouvert && c && c.taille ? c.taille + '%' : ''; serrer(); }, // des couleurs faciles à distinguer, l'allure de son profil, un texte plus grand
    // un état passager de l'écran (ranger ses blocs, un récit sur la courbe) : la touche Retour en sort, sans quitter la page
    passer(fin) { passager = fin; if (fin) doubler(); },
    // chez soi : des bougies qui manquent se demandent avant le geste ; quand tout est là, le geste part tout de suite
    avec(liste, f) { const l = liste.filter(([id, b]) => manque(id, b)); if (!l.length) return f(); ctx.humeur('cherche', 1, 2.4); const ou = ici; return lireBougies(l).then(() => (ouvert && ou === ici ? f() : undefined), (e) => { ctx.dire(enPhrase(e)); }); },
    auCours, signaler, surveiller: () => surveiller(), revoir: (ms) => revoir(ms),
    teindre, aller, reculer: () => reculer(), sortir: quitter, tiroir, annoncer: (t) => { annonce.textContent = typo(t); }, chercher: () => rechercher(), get revient() { return revient; },
    // l'inscription avance d'une question : une entrée de plus dans l'historique
    etape(question, neuve) { const s = history.state || {}; return ecrire({ question, tour, rang: (s.rang || 0) + (neuve ? 1 : 0), pousse: !!neuve || !!s.pousse }, neuve); },
    // la même page, autrement filtrée : l'adresse le dit, sans redessiner l'écran
    situer(chemin) { const neuve = chemin !== ici; ici = chemin; args = chemin.split('/').slice(1); const { espace, ...reste } = history.state || {}; ecrire({ ...reste, ...(double && neuve ? { choisi: true } : {}) }); },
    auRetour(f) { auRetour = f; }, inscrit() { faits.add(tour); }, tenir: () => tenir(60),
    // Nord fait visiter : quand le compte vient d'être créé, ou plus tard si on le lui demande. Si l'on touche autre chose avant qu'il commence, il n'insiste pas. Qui trade déjà n'est pas visité d'office : le menu suffit.
    visiter(ms) { if (ms === undefined && c && brut(c)) return; racine.classList.add('en-visite'); clearTimeout(ctx.visiter.t); const guide = VISITE(), non = () => racine.classList.remove('en-visite'), commencer = (m) => { if (ouvert && $('dialog.ferme[open]', racine)) { ctx.visiter(120); return; } if (!ouvert || visite || ici !== 'accueil' || $('dialog[open]', racine)) { non(); return; } commencerVisite(m.creerVisite); }; guide.catch(() => {}); ctx.visiter.t = setTimeout(() => (VISITE.la ? commencer(VISITE.la) : guide.then(commencer, non)), calme.matches ? 40 : ms ?? 1250); },
    // changer de monde : la couleur part du bouton, le petit monde de Nord se transforme
    changerMonde(id, el) { if (!c.mondes.includes(id)) c.mondes.push(id); c.ici = mode = id; delete c.marche; filtrer(null); garder(c); teindre(monde(id), el); ctx.humeur('joie'); },
    // regarder un autre marché, sans changer de monde : l'écran en prend la couleur
    accorder(id, el) { if (!id || id === mode) return false; mode = id; teindre(monde(id), el); return true; },
    rafraichir() { if (!ecran) return; const y = scrollY, ligne = ligneTenue(racine), [z, f] = [zone, feuille].map((h) => { const v = h.lastElementChild, n = v.cloneNode(false); v.replaceWith(n); return n; }); rendre(z, f); scrollTo({ top: y, behavior: 'instant' }); if (document.activeElement === document.body) (ligne() || $('h1', z))?.focus({ preventScroll: true }); },
    foulard() { scene.nouer(c.foulard || palette(c).couleur, .35, t()); photographier('p' + (c.foulard || palette(c).couleur), c.foulard || palette(c).couleur, 900); },
  };

  const cloche = creerCloche(ctx, $('[data-cloche]', tete));
  function habiller() { cloche.suivre(); const p = palette(c); ctx.voir(); mode = c.ici; racine.style.cssText = teintes(p); couleurs = p; scene.monde({ ...monde(c.ici), couleur: c.foulard || p.couleur, clair: p.clair }, t(), true); document.documentElement.style.setProperty('--foulard', c.foulard || p.couleur); $('.avatar', tete).textContent = c.pseudo.charAt(0).toUpperCase(); $('.admin-b', tete).hidden = !c.admin; photographier('p' + (c.foulard || p.couleur), c.foulard || p.couleur, 1200); }
  function teindre(m, el) {
    const p = c && c.couleur ? palette(c) : c ? palette({ ...c, ici: m.id && MONDES.some((x) => x.id === m.id) ? m.id : c.ici, couleur: c.couleur }) : m, avant = couleurs || p; couleurs = p; scene.monde({ ...(MONDES.find((x) => x.id === m.id) || monde(c ? c.ici : 'europe')), couleur: (c && c.foulard) || p.couleur, clair: p.clair }, t());
    document.documentElement.style.setProperty('--foulard', (c && c.foulard) || p.couleur); photographier('p' + ((c && c.foulard) || p.couleur), (c && c.foulard) || p.couleur, 1500);
    if (nappeVa) { nappeVa.cancel(); nappeVa = null; } fond.style.cssText = teintes(avant); racine.style.cssText = teintes(p); const fin = () => { fond.style.cssText = ''; nappe.style.visibility = ''; nappeVa = null; };
    if (calme.matches || !el || avant === p) { fin(); return; }
    const z = nappe.getBoundingClientRect(), b = el.getBoundingClientRect(), x = b.left + b.width / 2 - z.left, y = b.top + b.height / 2 - z.top, R = Math.hypot(Math.max(x, z.width - x), Math.max(y, z.height - y)); nappe.style.cssText = teintes(p) + ';visibility:visible';
    const a = nappeVa = nappe.animate([{ clipPath: `circle(18px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], { duration: 760, easing: 'cubic-bezier(.45,0,.2,1)' }); a.onfinish = () => { if (nappeVa === a) fin(); };
  }

  /* ---------- d'un écran à l'autre ---------- */
  function rendre(z, f) {
    if (fermer) { fermer(); fermer = null; } suiveur = null; auRetour = null; passager = null; neRienDire(); ctx.voir(); const l = []; fermer = () => l.forEach((x) => x());
    try {
      const haut = ecran.bande(c, ...args), bas = ecran.feuille ? ecran.feuille(c, ...args) : '', id = args[0];
      poser(z, haut); poser(f, bas); basse.inert = true; if (ecran.barre) l.push(monterGestes(z, id)); garnir(z); garnir(f); for (const p of $$('.pastilles', z)) centrer(p, $('[aria-pressed="true"]', p)); place = $('.place-nord', z) || $('.place-nord', f);
      for (const [r, m] of [[z, ecran.monter], [f, ecran.monterFeuille]]) { let x = null; try { x = m && m.call(ecran, r, ctx, ...args); } catch (e) { if (e instanceof SansCours) throw e; remonter(e); } if (typeof x === 'function') l.push(x); } // une partie qui ne s'anime pas ne vide pas l'écran
    } catch (e) { fermer(); fermer = null; if (e instanceof SansCours) suivreCours(...patience(z, f, e)); else casser(z, f, e); return; }
    surveiller();
  }
  // Acheter et vendre sont sous le prix. Quand on a lu plus bas, l'en-tête les reprend, avec le nom et le prix : jamais loin du pouce, et les cinq onglets restent là.
  function monterGestes(z, id) {
    ctx.barrer(); const g = $('.x-gestes', z), agir = (e) => ecran.presser(ctx, e, id); if (!g) return () => {}; g.onclick = (e) => { e.stopPropagation(); agir(e); }; basse.onclick = agir;
    const poserLa = (la) => { racine.classList.toggle('barre-la', la); basse.inert = !la; }, o = new IntersectionObserver(([x]) => poserLa(!x.isIntersecting && x.boundingClientRect.height > 0 && x.boundingClientRect.top < 90), { rootMargin: '-60px 0px 0px' }); o.observe(g); return () => { o.disconnect(); poserLa(false); };
  }
  const titreDe = () => { try { return typeof ecran.titre === 'function' ? ecran.titre(c, ...args) : ecran.titre; } catch { return 'CaptenTDB'; } };
  // L'écran n'a pas pu se dessiner : on le dit, on propose de recommencer, et l'erreur remonte à l'équipe.
  function casser(z0, f0, e) { remonter(e); const [z, f] = z0.childElementCount || f0.childElementCount ? neufs(z0, f0) : [z0, f0]; poser(z, ossature(null, titreDe())); basse.inert = true; basse.replaceChildren(); garnir(z); place = $('.place-nord', z); const equipe = c?.vrai && racine.dataset.ecran !== 'equipe'; rater(z, f, 'Cette page ne répond plus.', null, `Votre compte n’a pas changé.${equipe ? ' Si cela recommence, dites-le-nous.' : ''}`, equipe ? '<button type="button" class="lien-simple" data-vers="equipe/nouveau">Écrire à l’équipe</button>' : ''); }
  // Les cours qu'il faut ne sont pas encore là : l'écran prend sa forme, vide, et se remplit dès qu'ils arrivent.
  const neufs = (z, f) => [z, f].map((v) => { const n = v.cloneNode(false); v.replaceWith(n); return n; });
  function patience(z0, f0, e) {
    const [z, f] = z0.childElementCount ? neufs(z0, f0) : [z0, f0], a = /^(actif|seance)$/.test(racine.dataset.ecran) ? actif(args[0]) : null; poser(z, ossature(a, titreDe())); poser(f, ossatureBas); basse.inert = true; basse.replaceChildren(); garnir(z); place = $('.place-nord', z); if (!e.absent) { ctx.humeur('cherche', 1, 6); return [z, f, e]; } rater(z, f, `Les cours de ${actif(e.id)?.n || 'cet actif'} ne sont pas arrivés.`, [e.id, e.b]); return [z, f, null];
  }
  function rater(z, f, dit, quoi, pourquoi = 'Cela arrive quand la source est surchargée. Votre compte, lui, n’a pas bougé.', plus = '') { const m = $('.mot-nord', z); if (!m) return; m.textContent = typo(dit); ctx.humeur('peine', 1, 2); poser(f, `<div class="att-rate"><p>${pourquoi}</p><button type="button" class="bouton encre" data-encore>Réessayer</button>${plus}</div>`); $('[data-encore]', f).addEventListener('click', () => { if (quoi) redemander(...quoi); rendre(...neufs(z, f)); }); }
  // le geste demandé avec l'écran (« actif/or/ordre ») attend les cours lui aussi : il se fait quand la page est là
  async function suivreCours(z, f, e) {
    if (!e) { surveiller(); return; } surveiller(); const ou = ici, demande = args, un = /^(actif|seance)$/.test(racine.dataset.ecran) ? args[0] : null, [lu] = await Promise.allSettled([Promise.all([lireBougies([[e.id, e.b]]), un ? lirePrix([un], 8000) : null]).then(() => (un ? lireActif(un) : null)), lireBougies(ecran.besoins?.(c, ...args) || [])]);
    if (lu.status === 'rejected') { if (z.isConnected && ouvert && ou === ici) rater(z, f, enPhrase(lu.reason), [e.id, e.b]); return; }
    if (!z.isConnected || !ouvert || ou !== ici || z.classList.contains('part')) return; const avait = z.contains(document.activeElement), y = scrollY, fixe = args; args = demande; rendre(z, f); args = fixe; if (!z.isConnected) return; if (avait) $('h1', z)?.focus({ preventScroll: true }); scrollTo({ top: y, behavior: 'instant' }); if (!calme.matches) for (const v of [z, f]) v.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  }
  // chez soi, les prix affichés se mettent à jour tout seuls : vite sur un actif, tranquillement ailleurs
  const surveiller = () => { if (c && c.vrai) regarder(racine, { rythme: racine.dataset.ecran === 'actif' ? (c.rythme === 'minutes' ? 6e3 : 15e3) : brut(c) && racine.dataset.ecran === 'accueil' ? 2e4 : 6e4, aussi: () => ({ accueil: () => [...c.positions.map((p) => p.id), ...monde(c.ici).actifs, ...(brut(c) ? aSuivre(c) : []), ...(c.regleOn ? siennes(c)[c.active]?.actifs || [] : [])], jouer: () => c.positions.map((p) => p.id), tous: () => TARD.tous.la?.enVue() || [], actif: () => [args[0]], seance: () => [args[0]] }[racine.dataset.ecran]?.() || []) }); };
  const poserRuban = (oui) => { if (oui === !ruban.hidden) return; ruban.hidden = !oui; racine.classList.toggle('en-exemple', oui); if (oui) { ruban.innerHTML = RUBAN(); typoDans(ruban); } }, enHaut = () => (ruban.hidden ? 0 : ruban.offsetHeight);
  const rang = (n) => { const p = PARENT[n] ?? n, i = ONGLETS.findIndex((o) => o[0] === p); return n === 'moi' ? 9 : RANG[n] || (i < 0 ? -1 : i + (p !== n ? .5 : 0)); };
  // L'écran demandé n'est pas encore arrivé : son onglet s'allume, on reste où l'on est, et l'on y va dès qu'il est là. Un autre choix entre-temps l'emporte.
  let demande = 0, attendu = false;
  function attendre(nom, chemin, o) {
    const moi = ++demande, encore = () => moi === demande && ouvert, dire = (html) => { zone.innerHTML = `<p class="attente">${html}</p>`; typoDans(zone); garnir(zone); }; attendu = true; onglet(nom); let long = 0, dit = false;
    if (ecran) long = setTimeout(() => { if (encore()) { dit = true; ctx.dire('J’arrive, une seconde.'); } }, 700); else dire('<span class="mini" data-mini aria-hidden="true"></span>J’ouvre la page…');
    preparer(nom === premierMot(chemin) ? chemin : nom).then(() => { if (!encore()) return; if (dit) ctx.taire(); if (!ecran) zone.replaceChildren(); aller(chemin, o); }, (e) => {
      if (!encore()) return; attendu = false; const refaire = () => aller(chemin, o); if (ecran) { onglet(ici.split('/')[0]); ctx.dire(enPhrase(e), ['Réessayer', refaire]); return; } dire(`<span class="mini" data-mini aria-hidden="true"></span><span>${esc(enPhrase(e))}</span><button type="button" class="bouton">Réessayer</button>`); $('button', zone).addEventListener('click', refaire);
    }).finally(() => clearTimeout(long));
  }
  const rechercher = () => { if (RECHERCHE.la) { RECHERCHE.la.chercher(ctx); return; } const ou = ici; RECHERCHE().then((m) => { if (ouvert && ou === ici && !$('dialog[open]', racine)) m.chercher(ctx); }, () => ctx.dire(COUPE, ['Réessayer', rechercher])); };
  // Le reste vient pendant que rien ne presse : ensuite, chaque écran s'ouvre sans attendre. Sur une petite connexion, seulement quand un doigt approche.
  let prevu = false; const tranquille = () => new Promise((f) => { if (window.requestIdleCallback) requestIdleCallback(() => f(), { timeout: 3000 }); else setTimeout(f, 200); });
  async function prevoir() { if (prevu || !ouvert || petiteLigne()) return; prevu = true; for (const t of new Set([RECHERCHE, ...Object.values(TARD), VISITE])) { await tranquille(); await t().catch(() => {}); } }
  for (const n of ['pointerover', 'touchstart', 'focusin']) racine.addEventListener(n, (e) => { const b = e.target.closest?.('[data-vers],[data-chercher]'); if (b) (b.dataset.vers ? TARD[premierMot(b.dataset.vers)] : RECHERCHE)?.().catch(() => {}); }, { passive: true });

  function aller(chemin, o = {}) {
    let [nom, ...reste] = String(chemin).split('/'); if (chezSoi() && compte.la()) entrerVrai(compte.c.connus); // tout le catalogue, avant de chercher l'actif d'une adresse
    if (nom === 'marche') nom = 'marches'; if (nom === 'presse' && reste[0] === 'jeu') [nom, reste] = ['question', []]; if (!ECRANS[nom] && !TARD[nom]) [nom, reste] = ['accueil', []]; if (nom === 'actif' || nom === 'seance') { const a = deLAdresse(reste[0]); if (a) reste[0] = a.id; else { if (chezSoi() && compte.la() && !o.cherche) { chercherAilleurs(reste[0]).then((oui) => { if (ouvert) { aller(oui ? chemin : 'marches', { ...o, cherche: true }); if (!oui) { ecrire(); ctx.dire('Cet actif n’est pas sur le site.'); } } }); return; } [nom, reste] = ['marches', []]; } } else if (nom === 'lecon' && !LECONS[reste[0]]) [nom, reste] = ['apprendre', []]; 
    // le compte affiché suit l'adresse : chez soi, le vrai, venu du serveur ; en visite, celui de Camille
    if (nom === 'connexion' || nom === 'inscription') { /* on n'est encore personne */ } else if (chezSoi()) { if (!compte.la()) [nom, reste] = ['connexion', [[nom, ...reste].join('/')]]; else { if (c !== compte.c) ctx.ouvrir(compte.c); if (c.inconnu && nom !== 'connaissance' && !dejaDit(c)) [nom, reste] = ['connaissance', [[nom, ...reste].join('/')]]; } } else if (!c || c === compte.c || c.vrai) { sortirVrai(); const r = relire(); if (!r && vierge()) [nom, reste] = ['inscription', []]; else ctx.ouvrir(r || ancien(mondeVitrine() || 'crypto')); }
    // « la page qui s'ouvre » : en arrivant seulement. Le logo, l'onglet et un rechargement mènent toujours à l'accueil
    if (nom === 'accueil' && !reste.length && c && (o.arrivee || (!ecran && !history.state?.espace))) nom = gout(c, 'page') || nom;
    if (nom === 'regles' && !siennes(c).length) [nom, reste] = ['creer', []]; if (nom === 'creer' && !reste.length && brut(c)) [nom, reste] = ['atelier', ['neuve']]; if (nom === 'atelier' && !reste.length && !siennes(c).length) reste = ['neuve']; // pas encore de stratégie : on en crée une
    if (!ECRANS[nom]) { attendre(nom, chemin, o); return; } demande++; if (attendu) { attendu = false; onglet(nom); } if (ECRANS[nom].lire) reste = ECRANS[nom].lire(reste); // une adresse d'avant, ou inconnue : l'écran la remet d'aplomb
    // un geste n'est pas une adresse : « accueil/alertes », « actif/or/ordre », « nord/une question » se font une fois, puis l'adresse redevient celle de l'écran
    const tenu = TENU[nom], geste = tenu ? reste.slice(tenu - 1) : [], fixe = tenu ? reste.slice(0, tenu - 1) : reste, cle = [nom, ...fixe].join('/'); if (cle === ici && !o.encore) { vider(); if (geste.length && ecran.geste) ecran.geste(ctx, ...reste); else scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); return; } vider();
    tenir(); explique = ''; const premier = !ecran, avant = ici.split('/')[0], sens = o.sens ?? Math.sign(rang(nom) - rang(avant)), y0 = scrollY, h0 = bande.offsetHeight, vz = zone.lastElementChild, vf = feuille.lastElementChild; if (enRoute) enRoute();
    if (!premier && !o.retour) garderY(y0); if (performance.now() - (ctx.dire.a || 0) > 400) ctx.taire(); ecran = ECRANS[nom]; args = reste; ici = cle; revient = !!o.retour; if (!o.retour) ecran.neuf?.(); else ecran.revenu?.(traces.get(etapeDe(history.state)) || {}); vise = null; neuve = true; porte = premier && !o.direct && !o.retour; // porte : on arrive tout juste de la présentation
    racine.dataset.ecran = nom; $('.quitter', tete).innerHTML = ((l) => `<span class="long">${l[0]}</span><span class="court">${l[1]}</span>`)(ecran.sortie || SORTIE); racine.classList.toggle('chez', chezSoi()); poserRuban(!seule && !chezSoi() && !ecran.nu && !ecran.nuit); racine.classList.toggle('plein', !!ecran.plein); racine.classList.toggle('nu', !!ecran.nu); racine.classList.toggle('nuit', !!ecran.nuit); cadrer(nom);
    let z = document.createElement('div'), f = document.createElement('div'); z.className = 'ecran-bande ' + (ecran.classe || 'e-' + nom) + (estRubrique(nom) ? ' sous-rubriques' : ''); f.className = 'ecran-feuille fe-' + nom;
    if (vz) { for (const v of [vz, vf]) { v.inert = true; v.classList.add('part'); for (const i of $$('[id]', v)) if (!i.closest('svg')) i.removeAttribute('id'); } } zone.append(z); feuille.append(f); rendre(z, f); [z, f] = [zone.lastElementChild, feuille.lastElementChild]; args = fixe;
    onglet(nom); if (!o.retour) noterRoute(o.remplace); else if (nom === 'inscription') { const s = history.state || {}, q = inscription.question(), trop = Math.min((s.question | 0) - q, s.rang | 0); tour = s.tour || Date.now(); if (s.pousse && trop > 0) history.go(-trop); else ecrire({ ...s, question: q, tour }); } /* la page rechargée reprend à une question d'avant : elle a déjà son étape, plus bas */ else if (o.direct || cle !== String(chemin)) { const { partie } = history.state || {}; ecrire({ ...(double ? { double } : {}), ...(partie ? { partie } : {}) }); }
    scrollTo({ top: o.y || 0, behavior: 'instant' }); if (c) ctx.accorder(ecran.mode ? ecran.mode(c, ...args) : c.ici, premier ? null : $('.jeton,h1', z)); const h1 = bande.offsetHeight, titre = $('h1', z) || $('h1', f); if (!premier || o.focus) titre?.focus({ preventScroll: true }); const nomme = typo(titreDe()); if (!premier) annonce.textContent = nomme; document.title = `${nomme}, CaptenTDB`;
    if (o.apres) o.apres(z, f); if (c && c.vrai) annoncerVentes();
    const jeter = () => { vz?.remove(); vf?.remove(); enRoute = null; }; if (premier || calme.matches) { jeter(); return; }
    if (o.y > 40) { jeter(); for (const x of [z, f]) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); return; } // on revient là où l'on était : rien ne glisse
    // le bandeau s'étire ou se replie, la feuille suit, l'ancien écran s'efface pendant que le nouveau arrive
    const depart = Math.max(0, h0 - y0), va = []; vz.style.transform = `translateY(${-y0}px)`; vf.style.transform = `translateY(${Math.min(0, h0 - y0)}px)`; 
    va.push(bande.animate([{ height: depart + 'px' }, { height: h1 + 'px' }], { duration: o.arrivee ? 900 : 460, easing: 'cubic-bezier(.3,.95,.25,1)' }));
    if (!o.arrivee) va.push(...relayer([vz, vf], [z, f], sens, () => { if (vz?.classList.contains('part')) { vz.style.visibility = 'hidden'; vf.style.visibility = 'hidden'; } }));
    else { // on entre chez soi : plus ample
      for (const v of [vz, vf]) va.push(v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, easing: 'ease-in', fill: 'forwards' }));
      va.push(z.animate([{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 260, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }), f.animate([{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 380, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }));
    }
    enRoute = () => { va.forEach((a) => a.cancel()); jeter(); }; Promise.allSettled(va.map((a) => a.finished)).then(() => { if (vz?.isConnected && enRoute) jeter(); });
  }
  // les cinq onglets sont toujours là. Sur une autre page, la flèche ramène d'où l'on vient
  function cadrer(nom) {
    const r = estRubrique(nom); racine.classList.toggle('a-rubriques', r); racine.classList.toggle('a-retour', !r && !ecran.nu && !ecran.nuit && !ONGLETS.some((o) => o[0] === nom));
    for (const b of $$('.rubriques button', tete)) if (b.dataset.vers === nom) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  function onglet(nom) {
    const p = PARENT[nom] ?? nom; let actif = null; for (const b of $$('.onglets button', tete)) { const oui = b.dataset.vers === p; if (oui) { b.setAttribute('aria-current', 'page'); actif = b; } else b.removeAttribute('aria-current'); }
    if (nom === 'moi') $('.avatar', tete).setAttribute('aria-current', 'page'); else $('.avatar', tete).removeAttribute('aria-current');
    marquer(actif);
  }
  const marquer = (b) => { marque.style.opacity = b ? 1 : 0; if (b) { marque.style.width = b.offsetWidth + 'px'; marque.style.transform = `translateX(${b.offsetLeft}px)`; } };
  /* ---------- la visite ---------- */
  // elle a sa propre entrée dans l'historique : Retour l'arrête et ramène à l'accueil, sans quitter le site
  function commencerVisite(creerVisite) {
    const pousse = doubler();
    visite = creerVisite({ ctx, racine, scene, veiller, tete, onglets, logis: chezLui, place: () => (place && place.isConnected ? place : null),
      fini(exact) {
        const encore = pousse && !visite.rentre; visite = null; if (!ouvert) return; if (encore) { double = false; history.back(); } if (exact) reprendre(); else chez = false;
        const b = $('.a-nord .mot-nord', zone); if (b && !calme.matches) b.animate([{ opacity: 0, transform: 'translateY(12px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: exact ? 60 : 420, easing: 'cubic-bezier(.22,1.2,.36,1)', fill: 'backwards' }); $('h1', zone.lastElementChild || zone)?.focus({ preventScroll: true });
      } });
  }
  /* ---------- la touche Retour ---------- */
  // Un panneau ouvert, une question de l'inscription : chacun a son entrée dans l'historique. Retour ferme ou recule, sans changer de page.
  let double = false, auRetour = null, passager = null, tour = 0, avance = 0; const faits = new Set(); // double : une entrée ajoutée pour un panneau, sur la même page que la précédente. tour : une inscription, de la première question à la dernière
  // pas : combien d'étapes de l'espace il y a derrière celle-ci
  const ecrire = (plus = {}, neuve = false) => { if (!ouvert) return false; const s = history.state || {}, pas = neuve ? (s.espace ? (s.pas || 0) + 1 : 0) : s.pas || 0; try { history[neuve ? 'pushState' : 'replaceState']({ espace: ici, pas, ...plus }, '', adresseDe(ici)); return true; } catch { return false; } }; // un visualiseur peut le refuser
  // La flèche fait comme la touche Retour du téléphone : l'écran d'avant, à la même hauteur. Si l'on arrive tout juste, elle mène à la page qui contient celle-ci. L'étape d'un panneau déjà refermé ne compte pas.
  const reculer = () => { const s = history.state || {}; if (s.espace === ici && (etapeDe(s) > 0 || (passager && s.double))) history.back(); else { const n = racine.dataset.ecran; if (s.pas) ecrire({ ...s, pas: 0 }); aller(args.length && (n === 'moi' || n === 'equipe') ? n : PARENT[n] || 'accueil', { sens: -1, remplace: true }); } }; // celle qui la contient prend sa place : la flèche suivante ne revient pas ici
  // où en était chaque page, pour y revenir : sa hauteur, et ce que l'écran veut retrouver (laisse, revenu). Une page et le panneau ouvert dessus sont une seule étape
  const traces = new Map(), etapeDe = (s) => (s?.pas || 0) - (s?.double ? 1 : 0);
  const garderY = (y) => { const s = history.state; if (!s?.espace) return; traces.set(etapeDe(s), { ...ecran?.laisse?.(), y: Math.round(y) }); try { history.replaceState({ ...s, y: Math.round(y) }, ''); } catch { /* tant pis */ } };
  const doubler = () => { if (double) return false; garderY(scrollY); if (!ecrire({ double: true }, true)) return false; return double = true; };
  // l'entrée d'un panneau refermé laisse sa place à la page suivante ; sauf si l'on y a fait un choix qui a changé l'adresse : c'est là qu'il faut revenir
  const noterRoute = (remplace) => { if (ecran === inscription) tour = Date.now(); ecrire(ecran === inscription ? { question: inscription.question(), rang: 0, tour } : {}, (!double || !!history.state?.choisi) && !remplace); double = false; traces.delete(etapeDe(history.state)); };
  addEventListener('popstate', (e) => {
    if (!ouvert) return; const s = e.state || {}, etait = double, d = $$('dialog:not(.visite)', racine).filter((x) => !x.classList.contains('ferme')); let v = s.espace; double = !!s.double;
    if (etait && !s.double && v && v !== ici && racine.dataset.ecran === v.split('/')[0]) { const { espace, ...reste } = s; ecrire(reste); v = ici; } // un choix fait depuis un panneau a changé l'adresse de cette page : l'étape d'en dessous la prend aussi, Retour ne défait pas le choix
    if (visite && !visite.rentre) { visite.rentre = true; visite.arreter(); if (v === ici) return; }
    if (!v) { if (cheminDe()) { aller(cheminDe(), { retour: true }); ecrire(); } else quitter({ retour: true }); return; } // une adresse tapée à la main n'a pas encore d'état
    if (v === 'inscription' && (faits.has(s.tour) || (c && !ecran?.nu && (seule || chezSoi())))) { if (avance && avance === s.tour) { history.go(1); return; } history.go(-(s.rang || 0) - 1); setTimeout(() => { if (ouvert && ecran !== inscription) ecrire(); }, 600); return; } avance = 0; // le compte est créé : on ne repasse pas par les questions, ni en reculant, ni en avançant
    if (!c && vierge() && v !== 'connexion' && v !== 'inscription') { history.replaceState(null, '', adresseVitrine()); quitter({ retour: true }); return; } // une page du compte effacé : on sort
    if (v !== ici) { const de = ici; aller(v, { retour: true, y: traces.get(etapeDe(s))?.y ?? s.y }); if (!seule && ici !== de && location.pathname !== adresseDe(ici).split('?')[0]) ecrire(s); return; } // une adresse de la visite, retrouvée une fois chez soi : on la remet d'aplomb
    if (d.length) { d.forEach((x) => x.clore()); return; }
    if (passager) { const p = passager; passager = null; p(); return; }
    if (etait && !s.double) { history.back(); return; } // le panneau était déjà fermé : on recule pour de bon
    auRetour?.(s);
  });
  const vider = (tous) => { if (tous) visite?.jeter(); for (const d of $$('dialog:not(.visite)', racine)) if (tous || !d.classList.contains('ferme')) { d.menage?.(); d.close(); d.remove(); } };

  /* ---------- un panneau qui monte du bas ---------- */
  function tiroir(html, { classe = '', monter, fermeture } = {}) {
    doubler(); ctx.taire(); // Retour fermera ce panneau, sans quitter la page
    const d = document.createElement('dialog'); d.className = 'tiroir ' + classe; d.style.cssText = racine.style.cssText; d.innerHTML = `<div class="tiroir-dedans"><div class="tiroir-prise" aria-hidden="true"><i></i></div>${html}</div><p class="tiroir-titre" aria-hidden="true"></p><button type="button" class="fermer" data-fermer aria-label="Fermer">${icone('croix')}</button>`; typoDans(d); racine.append(d); garnir(d); const avant = document.activeElement; let va = false, menage = null; d.menage = () => { menage?.(); menage = null; };
    const bas = () => matchMedia('(max-width:820px)').matches, clore = (r) => { if (va) return; va = true; const fin = () => { if (!d.isConnected) return; d.menage(); d.close(); d.remove(); fermeture?.(r); (avant && avant.isConnected && avant !== document.body && !avant.closest('.part') ? avant : $('h1', zone.lastElementChild || zone))?.focus({ preventScroll: true }); }; if (calme.matches) { fin(); return; } d.classList.add('ferme'); d.animate([{}, { transform: bas() ? 'translateY(105%)' : 'translateY(24px) scale(.97)', opacity: bas() ? 1 : 0 }], { duration: 230, easing: 'ease-in' }).finished.then(fin, fin); };
    d.clore = clore; d.addEventListener('cancel', (e) => { e.preventDefault(); clore(); }); let presse = null; d.addEventListener('pointerdown', (e) => { presse = e.target; }); d.addEventListener('click', (e) => { if ((e.target === d && presse === d) || e.target.closest('[data-fermer]')) clore(); });
    const corps = d.firstElementChild; corps.addEventListener('scroll', () => { const la = corps.scrollTop > 10; if (la === d.classList.contains('defile')) return; if (la) $('.tiroir-titre', d).textContent = $('h2', corps)?.textContent.trim() || ''; d.classList.toggle('defile', la); }, { passive: true }); // rien ne passe sous la croix : le titre reste en haut, sur une bande pleine
    const prise = $('.tiroir-prise', d); let y = null, dy = 0; prise.addEventListener('pointerdown', (e) => { y = e.clientY; dy = 0; prise.setPointerCapture(e.pointerId); }); prise.addEventListener('pointermove', (e) => { if (y === null) return; dy = Math.max(0, e.clientY - y); d.style.transform = `translateY(${dy}px)`; }); const lache = () => { if (y === null) return; y = null; if (dy > 90) clore(); else { d.style.transform = ''; if (dy) d.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' }); } }; prise.addEventListener('pointerup', lache); prise.addEventListener('pointercancel', lache);
    if (!$('dialog[open]')) document.documentElement.classList.toggle('sans-barre', innerWidth - document.documentElement.clientWidth < 1); // rien ne défile ici : pas de place à garder pour la barre
    d.showModal(); const commencer = () => { const h = $('h2', d), i = $('[data-debut]', d); if (h && !h.hasAttribute('tabindex')) h.tabIndex = -1; if (h) d.setAttribute('aria-label', h.textContent); (i || h)?.focus({ preventScroll: true }); }; commencer(); if (!calme.matches) d.animate([{ transform: bas() ? 'translateY(100%)' : 'translateY(30px) scale(.96)', opacity: bas() ? 1 : 0 }, { transform: 'none', opacity: 1 }], { duration: bas() ? 460 : 320, easing: 'cubic-bezier(.2,1,.3,1)' }); menage = monter?.(d, clore); if (!d.contains(document.activeElement) || document.activeElement.matches('[data-fermer]')) commencer(); return clore;
  }

  /* ---------- les gestes communs ---------- */
  bref.addEventListener('click', (e) => { if (!e.target.closest('button')) bref.hidden = true; }); // lu : on l'enlève d'un toucher
  // un mot en passant, puis la bulle reprend ce qu'elle disait
  let retour = 0; function chuchoter(texte, ms = 2600) { const b = bulle(); if (!b) { direEnRoute(texte, ms); return; } const suite = chuchoter.b === b && chuchoter.avant, avant = suite || b.innerHTML, dit = texte.replace('\n', ' '), cle = suite ? chuchoter.cle : b.dataset.dit, m = aBouton(b) && b.parentNode; b.closest('.mot-nord').classList.add('dit'); chuchoter.b = b; chuchoter.avant = avant; chuchoter.cle = cle; if (m && !m.classList.contains('ailleurs')) { m.style.minHeight = m.offsetHeight + 'px'; m.classList.add('ailleurs'); } if (b.dataset.dit !== dit) ecrireBulle(b, dit); clearTimeout(retour); retour = setTimeout(() => { chuchoter.avant = ''; b.closest('.mot-nord')?.classList.remove('dit'); if (m) { m.classList.remove('ailleurs'); m.style.minHeight = ''; } if (b.isConnected && b.dataset.dit === dit) { b.innerHTML = avant; if (cle === undefined) delete b.dataset.dit; else b.dataset.dit = cle; } }, ms); }
  // on le touche : s'il dort, il se réveille ; sinon il explique l'écran ; et si l'on insiste, il joue
  let explique = '', expliqueA = 0; function toucherChezLui() {
    const suite = racine.classList.contains('raconte') && $('.ecran-bande:not(.part) [data-avance]', zone); if (suite) { toucher(() => {}); suite.click(); return; } // il raconte : un toucher, et il continue
    if (dort()) { toucher(chuchoter); return; } if (ecran?.touche?.(ctx, ...args)) { toucher(() => {}); return; }
    const ms = performance.now(), dit = (explique !== ici || ms - expliqueA > 16000) && ecran?.explique?.(c, ...args); if (!dit) { toucher(chuchoter); return; } explique = ici; expliqueA = ms; toucher(() => {}); chuchoter(dit, 5600); ctx.humeur('parle', 1, 2.2);
  }
  racine.addEventListener('click', (e) => {
    if (e.target.closest('.place-nord')) { toucherChezLui(); return; }
    { const l = e.target.closest('[data-ch]'); if (l) { ouvrirListe(ctx, l); return; } }
    if (e.target.closest('[data-sc-comment]')) { ouvrirComment(ctx, racine.dataset.ecran === 'actif' ? scoreIci(args[0]) : null); return; }
    { const x = e.target.closest('[data-expliquer]'); if (x) { const id = racine.dataset.ecran === 'actif' ? args[0] : x.closest('[data-de]')?.dataset.de; if (id) import('./expliquer.js').then((m) => { if (ouvert) m.ouvrirExpliquer(ctx, id, x.dataset.expliquer); }, (y) => ctx.dire(enPhrase(y))); return; } } const b = e.target.closest('[data-retour],[data-vers],[data-chercher],[data-quitter],[data-logo]'); if (!b) return; if (b.matches('[data-retour]')) { reculer(); return; } if (b.matches('[data-chercher]')) { rechercher(); return; } if (b.matches('[data-quitter]')) { quitter(); return; } if (b.matches('[data-logo]')) { if (ecran?.nu) quitter(); else aller('accueil'); return; }
    e.preventDefault(); const v = b.querySelector('.jeton'), r = v && v.getBoundingClientRect(); vider(); aller(b.dataset.vers, { apres: r && b.dataset.vers.startsWith('actif/') ? (z) => ecran.accueillir?.(z, r) : null });
  });
  racine.addEventListener('keydown', (e) => { toucheListe(ctx, e); });
  addEventListener('keydown', (e) => { if (!ouvert || !c || ecran?.nu || touches(e, ctx)) return; if ((e.key === '/' && !e.target.closest('input,textarea,select')) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { if ($('dialog[open]')) return; e.preventDefault(); rechercher(); } });
  addEventListener('scroll', () => { if (ouvert) tete.classList.toggle('posee', scrollY > 12); }, { passive: true }); addEventListener('resize', () => { if (ouvert) serrer(); if (ouvert) marquer($('.onglets [aria-current]', tete)); });

  /* ---------- Nord, en 3D, là où l'écran lui garde une place ---------- */
  // Au téléphone, quand sa place est passée plus haut, il est dans son onglet, vivant, à la taille de son dessin. Il cligne, il regarde ce que vous lisez ; il ne marche pas sur la page et ne couvre rien. On le touche : sa page s'ouvre.
  const P = { la: false, el: null, vuA: 0, dit: '', fin: 0 }, petit = matchMedia('(max-width:820px) and (min-height:480px)');
  const direEnRoute = (texte, ms = 2600) => { P.dit = typo(texte); P.fin = performance.now() + ms; };
  function sousLesYeux() { // ce qui est le plus près du milieu de l'écran
    let mieux = null, d0 = 1e9; const f = feuille.lastElementChild; if (!f) return null; for (const [s] of ecran.autour(c, ...args)) for (const x of $$(s, f)) { const r = x.getBoundingClientRect(); if (!r.height || r.bottom < 90 || r.top > innerHeight - 150) continue; const d = Math.abs((r.top + r.bottom) / 2 - innerHeight * .42); if (d < d0) { d0 = d; mieux = x; } } return mieux;
  }
  // la bulle volante, à côté de lui : du côté où il y a de la place
  function poserParole(texte, x, y, R) { parole.classList.toggle('la', !!texte); if (!texte) return; if (parole.textContent !== texte) parole.textContent = texte; const l = document.documentElement.clientWidth, L = parole.offsetWidth, H = parole.offsetHeight, X = x + R * 1.1 + L < l - 8 ? x + R * 1.1 : Math.max(8, x - R * 1.1 - L), Y = Math.max(60, y - R * .5 - H); parole.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; }
  // Le même cadre que ses photos (scene.portrait) : quand il prend la place de son dessin, rien ne saute.
  function dansSonOnglet(ms, dt) {
    const m = sol.getBoundingClientRect(), o = $('.o-nord .mini', onglets).getBoundingClientRect(), l = m.width, h = m.height, x = o.left + o.width / 2 - m.left, y = o.top + o.width * .571 - m.top, R = o.width * .421; scene.taille(l, h);
    if (ms - P.vuA > 180) { P.vuA = ms; P.el = sousLesYeux(); } const r = P.el && P.el.isConnected ? P.el.getBoundingClientRect() : null;
    scene.image(dt, ms / 1000, { nord: { x: x / l * 2 - 1, y: 1 - y / h * 2, z: 3, rx: .06, ry: 0, rz: 0, h: R * 2 / h }, socle: LOIN, sur: 0 }, { calme: calme.matches, vise: r ? [r.left + Math.min(r.width, 260) / 2 - m.left, borne(r.top + 40, 100, innerHeight - 200) - m.top] : null, vif: 60 }); veiller(ms, sol);
  }
  const LOIN = { x: 0, y: -1.8, z: 3, rx: .24, ry: 0, rz: 0, h: .3 }; let chez = false, socleX = 0, leve = 0; // leve : il attend, caché, que la vague ait découvert l'écran
  // où il se tient dans la place que l'écran lui garde : posé sur son petit monde, derrière un bord, ou debout
  function chezLui(p, r, cadre, W, H) {
    const cx = r.left - cadre.left + r.width / 2, bas = r.bottom - cadre.top, sorte = p.dataset.pose || 'debout', px = (x, y, R) => ({ x: x / W * 2 - 1, y: 1 - y / H * 2, h: R * 2 / H }); let R, n, s = { ...LOIN, x: socleX }, sur = 0;
    if (sorte === 'socle') { const D = Math.min(r.width, r.height / .86); s = { ...px(cx, bas - D * .2, D / 2), z: 3, rx: .26, ry: 0, rz: 0 }; socleX = s.x; R = D * .27; n = px(cx, bas - D * .2 - R, R); sur = 1; }
    else if (sorte === 'derriere') { R = Math.min(r.width / 2.1, r.height / 1.72); n = px(cx, bas - R * .36, R); }
    else { R = Math.min(r.width / 2.1, r.height / 2.36); n = px(cx, bas - R * .955, R); }
    return { nord: { z: 3, rx: .03, ry: +(p.dataset.ry || 0), rz: 0, ...n }, socle: { ...s, h: s.h || .3 }, sur };
  }
  // la visite finie, il est déjà chez lui : il change de scène sans bouger d'un pixel
  function reprendre() {
    const r = place && place.isConnected && place.getBoundingClientRect(), l = hote.clientWidth, h = hote.clientHeight; if (!r || r.width < 3 || !l) { chez = false; return; }
    hote.append(scene.toile); scene.montrer({ nord: true, socle: true }); scene.ombrer(0); chez = true; scene.taille(l, h); scene.poser(chezLui(place, r, hote.getBoundingClientRect(), l, h));
  }
  function image(ms, dt, sourisXY, sourisA) {
    if (document.hidden) return; if (visite) { visite.image(ms, dt); return; } const hr = hote.getBoundingClientRect(), l = hote.clientWidth, h = hote.clientHeight; if (!l || !h) return; let naissance = false;
    const r = place && place.isConnected ? place.getBoundingClientRect() : null, parti = r && r.width > 2 ? r.bottom < (P.la ? 104 : 66) + enHaut() : hr.bottom < 4, veut = petit.matches && parti && !!ecran?.autour && !ecran.nu && nordParle(c) && !racine.classList.contains('raconte'); racine.classList.toggle('loin', parti && !petit.matches);
    if (veut !== P.la) { P.la = veut; P.el = null; P.dit = ''; parole.classList.remove('la'); onglets.classList.toggle('sorti', veut); chez = false; if (veut) { sol.append(scene.toile); scene.montrer({ nord: true, socle: false }); scene.ombrer(0); } }
    if (veut) { dansSonOnglet(ms, dt); return; }
    if (!chez) { hote.append(scene.toile); scene.montrer({ nord: true, socle: true }); scene.revenir(0, .001); scene.ombrer(0); chez = true; naissance = true; }
    if (hr.bottom < 4) return; scene.taille(l, h); let cible, W = l, H = h;
    // un écran sans place pour Nord : il attend en dessous
    if (r && r.width > 2) cible = chezLui(place, r, hr, W, H); else cible = { nord: { x: scene.etat.nord.x, y: -1.7, z: 3, rx: 0, ry: 0, rz: 0, h: scene.etat.nord.h }, socle: { ...LOIN, x: socleX }, sur: 0 };
    if (!calme.matches && performance.now() < leve) cible.nord = { ...cible.nord, y: cible.nord.y - cible.nord.h * 1.5 };
    if (naissance || calme.matches) scene.poser(calme.matches ? cible : { nord: { ...cible.nord, y: cible.nord.y - cible.nord.h * 1.5 }, socle: { ...LOIN, x: cible.socle.x, h: cible.socle.h }, sur: 0 });
    // ce qu'il regarde : ce que l'écran lui montre, sinon la souris, sinon le bouton utile
    const n = performance.now(); let v = null; if (vise && n < viseA) { if (Array.isArray(vise)) v = [vise[0] - hr.left, vise[1] - hr.top]; else if (vise.isConnected) { const r = vise.getBoundingClientRect(); v = [r.left + r.width / 2 - hr.left, r.top + r.height / 2 - hr.top]; } } else if (sourisXY && ms - sourisA < 1600) v = [sourisXY[0] - hr.left, sourisXY[1] - hr.top];
    if (P.dit) { const [x, y] = scene.ou(scene.nord), dit = ms < P.fin && r && !dort() ? P.dit : ''; poserParole(dit, hr.left + x, hr.top + y, scene.rayon()); if (!dit) P.dit = ''; }
    if (suiveur) suiveur(ms); scene.image(dt, ms / 1000, cible, { calme: calme.matches, vise: v, vif: calme.matches ? 60 : neuve ? 5.5 : 9 }); if (r) etiqueter(r); veiller(ms, hote);
  }

  // les étiquettes du socle : elles suivent leur objet, sans jamais toucher la bulle ni sortir de la colonne
  function etiqueter(r) {
    const l = place && place.isConnected && place.dataset.pose === 'socle' && place.previousElementSibling; if (!l || !l.matches('.etiquettes')) return; const s = scene.sommets(), assez = Math.min(r.width, r.height / .86) >= 400, voir = assez && !!s; l.classList.toggle('absentes', !assez); l.classList.toggle('la', voir); if (!voir) return;
    const z = l.getBoundingClientRect(), h = hote.getBoundingClientRect(), b = l.previousElementSibling.getBoundingClientRect(); [...l.children].forEach((x, k) => { const w = x.offsetWidth, e = x.offsetHeight, cx = borne(s[k][0] + h.left - z.left + (k ? 26 : -26), w / 2 - 8, z.width - w / 2 + 24), y = Math.max(s[k][1] + h.top - z.top - 12, b.bottom - z.top + 10 + e); x.style.transform = `translate(${(cx - w / 2).toFixed(1)}px,${(y - e).toFixed(1)}px)`; });
  }
  function quitter(o = {}) {
    if (!ouvert) return; ouvert = false; document.title = TITRE; ctx.voir(); if (!o.retour) { try { history.replaceState(null, '', adresseVitrine()); } catch { /* tant pis */ } }
    sortir(c ? c.ici : null, () => { if (fermer) { fermer(); fermer = null; } vider(true); if (enRoute) enRoute(); chez = P.la = false; parole.classList.remove('la'); onglets.classList.remove('sorti'); ecran = null; ici = ''; place = null; vise = null; zone.replaceChildren(); feuille.replaceChildren(); bref.hidden = true; sortirVrai(); }, o.el || $('[data-quitter]', tete));
  }
  /* ---------- chez soi : le compte vit aussi ailleurs ---------- */
  const etat = () => JSON.stringify([c.especes, c.positions.map((p) => [p.id, p.mise, p.stop, p.but, p.echeance, p.fin, p.miseFin]), c.suivis, c.alertes, c.lues, c.missions, c.serie, c.strategies.length, c.notes.length, c.nonLues, c.nonLus]), occupe = () => !!$('dialog[open]', racine) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || !!visite || racine.classList.contains('range') || racine.classList.contains('sous-grand') || !!ecran?.plein;
  compte.brancher({ dire: (texte) => { if (ouvert) ctx.dire(texte); }, change: () => { if (ouvert && c && c.vrai && ici === 'accueil' && !occupe()) ctx.rafraichir(); } });
  // la session a expiré, ou s'est fermée ailleurs : on se reconnecte, puis on revient où l'on en était
  const perdre = (dit) => { if (!ouvert || !c || !c.vrai) return; const ou = ici; compte.oublier(); c = null; ctx.voir(); aller('connexion/' + ou, { remplace: true }); ctx.dire(dit); };
  siPerdue(() => perdre('Votre session a expiré. Reconnectez-vous.'));
  addEventListener('storage', (e) => { if (e.key !== 'tdb_token' || !ouvert || !c || !c.vrai) return; if (!e.newValue) perdre('Vous vous êtes déconnecté dans un autre onglet.'); else setTimeout(() => { if (compte.la() && !compte.sien()) { compte.oublier(); location.reload(); } }, 400); });
  // un onglet rouvert après une pause : on relit le compte, et l'écran ne change que s'il le faut
  const revoir = (ms) => { if (document.hidden || !ouvert || !c || !c.vrai || !compte.vieux(ms)) return; const avant = etat(); compte.relire().then(() => { if (!ouvert || !c || !c.vrai) return; annoncerVentes(); if (etat() !== avant && !occupe()) ctx.rafraichir(); }, () => {}); }; dehors.contrat = () => revoir(0); document.addEventListener('visibilitychange', () => revoir());
  // ce que le stop, l'objectif ou l'heure a refermé pendant l'absence : dit une fois. C'est presque toujours la veille du serveur qui ferme, sans que la page le voie : ce navigateur se souvient donc de la dernière dite. La première fois, on ne remonte pas plus loin qu'une journée
  const dites = {}, annoncerVentes = () => {
    const cle = 'tdb_fermees_' + c.id, quand = (f) => Date.parse(f.le) || 0; let su = 0; try { su = +localStorage.getItem(cle) || 0; } catch { /* navigation privée */ }
    const la = Math.max(dites[c.id] || 0, su) || Date.now() - 864e5, l = c.fermees.filter((f) => f.raison !== 'vous' && quand(f) > la); if (!l.length) return;
    dites[c.id] = Math.max(...l.map(quand)); try { localStorage.setItem(cle, dites[c.id]); } catch { /* tant pis */ } annoncer(l);
  }; ctx.annoncerVentes = annoncerVentes;
  const annoncer = (l) => { if (l.length) ctx.dire(l.length > 1 ? `${l.length} lignes se sont refermées toutes seules, comme prévu.` : direFermee(l[0]), ['Voir', () => aller(`actif/${l[0].id}`)]); };
  // une position prise « jusqu'à 19 h » : à 19 h, le compte se relit, et le serveur l'a refermée. Dans la visite, c'est la page qui la referme
  setInterval(() => { if (document.hidden || !ouvert || !c || !c.positions.some((p) => p.fin <= Date.now())) return; if (c.vrai) { revoir(55e3); return; } const l = refermerALHeure(c); ctx.garder(); annoncer(l); if (!occupe()) ctx.rafraichir(); }, 1e4);
  return {
    ouvrir(chemin, o = {}) { ouvert = true; leve = o.direct ? 0 : performance.now() + 420; const s = history.state || {}; double = !!(o.retour && s.double); const vieille = o.retour && c && s.espace === 'inscription' && (!o.direct || faits.has(s.tour)); if (vieille) chemin = 'accueil'; racine.hidden = false; ecran = null; ici = ''; if (!c || o.neuf) { const v = mondeVitrine(); c = null; racine.style.cssText = teintes(monde(v || 'europe')); couleurs = monde(v || 'europe'); } aller(chemin, { ...o, focus: true }); if (vieille) { ecrire(); avance = s.tour; } setTimeout(prevoir, 2500); },
    image, quitter, get ouvert() { return ouvert; }, get visite() { return visite; }, ctx, oublier, toucher() { if (visite) visite.toucher(); else if (P.la) aller('nord'); else toucherChezLui(); },
  };
}
