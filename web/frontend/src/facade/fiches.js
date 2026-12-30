import { nordPlat } from './plate.js';
// Les dix écrans des fiches : l'application, dessinée dans un téléphone (390 x 842, seul le haut se voit).
// Les mots viennent du vrai site ; les prix, les montants et les prénoms sont des exemples.
const svg = (n, t = 22) => `<svg width="${t}" height="${t}"><use href="#i-${n}"/></svg>`;
const nord = (t) => `<i class="n-rond" style="width:${t}px;height:${t}px">${nordPlat()}</i>`;
const jeton = (t, fond, encre = '#F5F2EA') => `<span class="f-jeton" style="background:${fond};color:${encre}">${t}</span>`;
const retour = (droite = '') => `<div class="f-haut">${svg('retour', 24)}<small>${droite}</small></div>`;

/* ---- leçons : le vrai programme ---- */
const CHAPITRES = [['Comprendre les marchés', 3, 100], ['Lire un graphique', 7, 100], ['Passer un ordre', 8, 100], ['Gérer son risque', 4, 25], ['Les signaux du prix', 5, 0], ['Les indicateurs', 5, 0], ['S’entraîner et tenir', 4, 0], ['L’or, de A à Z', 1, 0]];
const lecons = `<div class="vue"><small>37 leçons, environ 7 h 30</small><h4>Le programme</h4>
<div class="e-reprise"><svg width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="5"/><circle class="f-anneau" cx="27" cy="27" r="22" fill="none" stroke="#FF6B45" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="49 100" transform="rotate(-90 27 27)"/></svg><span><small>Reprendre, 14 min</small><b>Gérer son risque</b></span>${svg('fleche')}</div>
<div class="f-liste">${CHAPITRES.map(([n, l, f], i) => `<div class="${f === 100 ? 'fait' : f ? 'ici' : ''}"><span class="f-num">${f === 100 ? svg('coche', 20) : i + 1}</span><span><b>${n}</b><small>${l} leçon${l > 1 ? 's' : ''}</small></span></div>`).join('')}</div></div>`;

/* ---- simulateur : un ordre, avec sa sortie déjà prévue ---- */
const simulateur = `<div class="vue">${retour('Prix d’exemple')}
<div class="f-titre">${jeton('AL', '#0A3B40')}<span><h4>Air Liquide</h4><small>161,53 € <b class="plus">+1,84 %</b></small></span></div>
<svg class="f-dessin" viewBox="0 0 342 214"><rect y="34" width="342" height="100" fill="#DDF1E7"/><rect y="134" width="342" height="36" fill="#FBE1E4"/><path d="M0 34H342" stroke="#0B6B47" stroke-width="2" stroke-dasharray="6 6"/><path d="M0 170H342" stroke="#B4233A" stroke-width="2" stroke-dasharray="6 6"/><path d="M0 134H342" stroke="#062226" stroke-width="1.5" opacity=".35"/><path class="trait" d="M0 164L20 152L40 158L62 126L84 138L106 110L128 120L150 148L170 140L192 156L212 134" fill="none" stroke="#062226" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/><circle class="f-point" cx="212" cy="134" r="9" fill="#FF6B45"/><g font-weight="700" font-size="14" text-anchor="middle"><rect x="222" y="18" width="110" height="32" rx="16" fill="#0B6B47"/><text x="277" y="39" fill="#fff">Objectif +4,2 %</text><rect x="240" y="154" width="92" height="32" rx="16" fill="#B4233A"/><text x="286" y="175" fill="#fff">Stop −1,5 %</text></g></svg>
<div class="f-quantite"><span>Quantité</span><i>${'<svg width="20" height="20"><path d="M4 10h12"/></svg>'}</i><b>12</b><i>${svg('plus', 20)}</i></div>
<div class="f-deux"><div class="vert"><small>Objectif touché</small><b>+81,36 €</b></div><div class="rouge"><small>Stop touché</small><b>−29,04 €</b></div></div>
<p class="f-total"><span>Total, en argent fictif</span><b>1 938,36 €</b></p><span class="l-suite">Acheter 12 titres</span></div>`;

/* ---- marchés : la liste ---- */
const ACTIFS = [['Air Liquide', 'Paris', 'AL', '#0A3B40', '#F5F2EA', 'M0 16L8 13L16 15L24 10L32 11L40 7L48 8L62 3', '+1,84 %', 1], ['Apple', 'New York', 'Ap', '#062226', '#F5F2EA', 'M0 6L8 5L16 10L24 7L32 13L40 10L48 16L62 14', '−0,73 %', 0], ['Or', 'Métal', 'Or', '#E8B54A', '#062226', 'M0 17L8 13L16 15L24 9L32 11L40 5L48 8L62 3', '+0,62 %', 1], ['Bitcoin', 'Crypto', '₿', '#F7931A', '#062226', 'M0 4L8 9L16 6L24 13L32 10L40 17L48 13L62 18', '−1,12 %', 0], ['Toyota', 'Tokyo', 'To', '#C24A28', '#fff', 'M0 12L8 10L16 13L24 9L32 10L40 6L48 8L62 5', '+0,37 %', 1], ['CAC 40', 'Indice', 'CA', '#135860', '#F5F2EA', 'M0 14L8 16L16 9L24 12L32 6L40 8L48 3L62 5', '+0,41 %', 1], ['Euro/dollar', 'Devises', '€/$', '#CDE5E5', '#062226', 'M0 10L8 11L16 8L24 10L32 7L40 9L48 7L62 6', '+0,08 %', 1], ['Pétrole', 'Énergie', 'Pé', '#5B6F72', '#fff', 'M0 15L8 11L16 12L24 8L32 9L40 12L48 6L62 7', '+0,94 %', 1]];
const marches = `<div class="vue"><div class="f-haut"><h4>Marchés</h4><small>Prix d’exemple</small></div>
<div class="f-cherche"><svg width="22" height="22"><circle cx="9.500" cy="9.500" r="6"/><path d="M14.200 14.200L19 19"/></svg>Chercher un actif</div>
<div class="f-puces"><b>Favoris</b><span>Europe</span><span>États-Unis</span><span>Asie</span><span>Crypto</span></div>
<div class="e-lignes f-actifs">${ACTIFS.map(([n, ou, t, f, e, d, v, h]) => `<div>${jeton(t, f, e)}<span><b>${n}</b><small>${ou}</small></span><svg viewBox="0 0 62 22" class="${h ? 'haus' : 'bais'}"><path class="trait" pathLength="1" d="${d}"/></svg><b class="${h ? 'plus' : 'moins'}">${v}</b></div>`).join('')}</div></div>`;

/* ---- stratégies : on compose ---- */
const strategies = `<div class="vue"><small>Ma stratégie</small><h4>Acheter un rebond</h4>
<p class="f-label">J’achète si</p><div class="f-regles"><p>Le prix <i>a baissé puis repart</i><small>RSI au-dessus de 30</small></p><p>Il est <i>plutôt en hausse</i><small>Au-dessus de sa moyenne de 200 jours</small></p><p class="f-ajout">${svg('plus', 20)}Ajouter une condition<small>2 sur 5</small></p></div>
<p class="f-label">Je sors</p><div class="f-deux"><div class="vert"><small>Objectif</small><b>+4,2 %</b></div><div class="rouge"><small>Stop</small><b>−1,5 %</b></div></div>
<p class="f-label">Je risque<b>1 % par position</b></p><div class="f-reglette"><i></i></div>
<p class="f-label">Nord surveille<b>3 actifs sur 5</b></p><div class="f-jetons">${jeton('AL', '#0A3B40')}${jeton('LV', '#7A4B12')}${jeton('SE', '#0B6B47')}<span class="f-jeton vide">${svg('plus', 20)}</span></div><span class="l-suite">Tester sur le passé</span></div>`;

/* ---- alertes : l'écran verrouillé ---- */
const avis = (t, d, q) => `<div class="f-avis"><p>${nord(22)}CaptenTDB<small>${q}</small></p><b>${t}</b><span>${d}</span></div>`;
const alertes = `<div class="vue f-verrou"><svg class="f-cadran" viewBox="-200 -200 400 400"><circle r="196"/><circle r="150"/><path d="${Array.from({ length: 72 }, (_, i) => { const a = i * Math.PI / 36, r = i % 6 ? 184 : 172, s = Math.sin(a), c = Math.cos(a); return `M${(s * 196).toFixed(1)} ${(c * 196).toFixed(1)}L${(s * r).toFixed(1)} ${(c * r).toFixed(1)}`; }).join('')}"/></svg>
<p>Mardi</p><strong>14:20</strong><div class="f-pile">${avis('Vos conditions sont réunies', 'Air Liquide repart après une baisse. À vous de décider.', 'à l’instant')}${avis('Votre prix est atteint', 'L’or passe le niveau que vous aviez fixé.', '9 min')}${avis('Votre objectif est touché', 'LVMH, +4,2 %, en argent fictif.', '1 h')}</div></div>`;

/* ---- test : le résultat, sans rien cacher ---- */
const test = `<div class="vue">${retour('Données d’exemple')}<h4>Rejouée sur 5 ans</h4>
<div class="f-score"><strong class="plus">+18,4 %</strong><small>33 positions,<br>14 gagnantes</small></div>
<svg class="f-dessin" viewBox="0 0 342 186"><rect width="342" height="186" rx="20" fill="#fff"/><rect x="70" y="14" width="52" height="158" rx="10" fill="#FBE1E4"/><path d="M16 103.500L46 87.200L70 62.300L94 122.100L122 168L150 135.400L176 97.300L204 115.500L230 67L256 36.700L284 52.600L326 18" fill="none" stroke="#9FB3B4" stroke-width="2.500" stroke-dasharray="5 5"/><path class="trait" d="M16 103.500L46 93.400L70 83.700L94 98.100L122 116.700L150 108.200L176 91.100L204 94.200L230 70.800L256 54.500L284 45.600L326 32" fill="none" stroke="#FF6B45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>
<p class="f-legende"><span class="a">Votre stratégie</span><span class="b">Acheter et garder, +22,0 %</span></p>
<div class="f-reculs"><b>Le pire recul</b><div><span>Votre stratégie</span><b>−8,1 %</b><i style="--l:33%"></i></div><div><span>Acheter et garder</span><b>−24,6 %</b><i class="gris" style="--l:100%"></i></div></div>
<div class="f-lecture"><span><svg width="22" height="22"><path d="M7 4.500v13l10-6.500z" fill="currentColor"/></svg></span><i></i><small>Bougie par bougie</small></div></div>`;

/* ---- analyses : les chiffres, traduits ---- */
const BOUGIES = [[150, 128, 160, 120], [128, 138, 144, 118], [138, 112, 146, 104], [112, 120, 128, 100], [120, 92, 126, 84], [92, 102, 110, 82], [102, 118, 126, 96], [118, 106, 130, 98], [106, 80, 112, 72], [80, 88, 96, 70], [88, 64, 94, 56], [64, 74, 82, 54], [74, 60, 84, 50]];
const analyses = `<div class="vue">${retour('Prix d’exemple')}<div class="f-titre">${jeton('Or', '#E8B54A', '#062226')}<span><h4>L’or</h4><small>Vu par Nord, ce matin</small></span></div>
<svg class="f-dessin" viewBox="0 0 342 206"><rect width="342" height="206" rx="20" fill="#fff"/><path d="M14 44H328" stroke="#B4233A" stroke-width="2" stroke-dasharray="6 6"/><path d="M14 158H328" stroke="#0B6B47" stroke-width="2" stroke-dasharray="6 6"/><g font-weight="700" font-size="14"><text x="18" y="34" fill="#B4233A">Résistance</text><text x="18" y="180" fill="#0B6B47">Support</text></g>${BOUGIES.map(([o, c, b, h], i) => { const x = 26 + i * 24, k = c < o ? '#0B6B47' : '#B4233A'; return `<g class="f-bougie" style="--i:${i}"><path d="M${x} ${h}V${b}" stroke="${k}" stroke-width="2"/><rect x="${x - 7}" y="${Math.min(o, c)}" width="14" height="${Math.abs(o - c)}" rx="3" fill="${k}"/></g>`; }).join('')}<path class="trait" d="M14 150C70 138 110 126 160 112S270 86 328 74" fill="none" stroke="#FF6B45" stroke-width="3" stroke-linecap="round" pathLength="1"/></svg>
<div class="f-niveaux"><b>Simple</b><span>Standard</span><span>Technique</span></div>
<div class="f-mot"><p><b>A-t-il trop monté ?</b><b>RSI 58</b></p><svg viewBox="0 0 306 26"><rect y="8" width="306" height="10" rx="5" fill="#E8E3D8"/><rect x="92" y="8" width="122" height="10" rx="5" fill="#CDE5E5"/><circle class="f-curseur" cx="177" cy="13" r="11" fill="#FF6B45"/></svg><small>Rien d’extrême : le prix monte sans s’emballer.</small></div>
<div class="f-mot"><p><b>Moyenne de 50 jours</b><b class="plus">au-dessus</b></p><small>Le prix est plus haut que sa moyenne : la tendance monte.</small></div></div>`;

/* ---- missions : la journée ---- */
const mission = (t, d, c) => `<div class="${c}"><span class="f-num">${svg('coche', 20)}</span><span><b>${t}</b><small>${d}</small></span></div>`;
const missions = `<div class="vue"><small>Mardi</small><h4>Aujourd’hui</h4>
<div class="f-serie"><strong>6</strong><span><b>jours d’affilée</b><i>${'<u></u>'.repeat(7)}</i></span></div>
<div class="f-liste grande">${mission('Terminer une leçon', 'Gérer son risque, 14 min', 'fait')}${mission('Analyser un actif', 'Air Liquide', 'fait')}${mission('Scanner un marché', 'Les actions européennes', 'fait tard')}</div>
<div class="f-mot"><p><b>Niveau 4</b><b>320 sur 500</b></p><div class="f-jauge"><i></i></div><small>Plus que 180 points avant le niveau 5.</small></div></div>`;

/* ---- journal ---- */
const note = (j, n, v, h, a, b) => `<div class="f-note"><p>${j}<b>${n}</b><b class="${h ? 'plus' : 'moins'}">${v}</b></p><small>Avant d’entrer</small><span>${a}</span><small>Après coup</small><span>${b}</span></div>`;
const journal = `<div class="vue"><div class="f-haut"><h4>Journal</h4><small>Exemple</small></div>
<div class="f-cumul"><span><small>Résultat cumulé</small><strong class="plus">+243,18 €</strong><small>9 gagnants, 7 perdants</small></span><svg viewBox="0 0 130 74">${[14, -9, 22, 18, -12, 30, -10, 26].map((v, i) => `<rect class="f-barre" style="--i:${i}" x="${i * 16.500}" y="${v > 0 ? 44 - v : 44}" width="11" height="${Math.abs(v)}" rx="3.500" fill="${v > 0 ? '#0B6B47' : '#B4233A'}"/>`).join('')}</svg></div>
${note(jeton('AL', '#0A3B40'), 'Air Liquide', '+4,2 %', 1, 'Le prix revient sur son support.', 'Entré trop tôt. J’attendrai la clôture la prochaine fois.')}${note(jeton('₿', '#F7931A', '#062226'), 'Bitcoin', '−1,5 %', 0, 'Tout le monde en parle.', 'Acheté pour ne pas rater le train. Mon stop a tenu.')}</div>`;

/* ---- communauté ---- */
const communaute = `<div class="vue"><div class="f-haut"><h4>Communauté</h4><small>Exemple</small></div>
<div class="f-defi"><small>Le défi de la semaine</small><b>Tenir ses stops</b><span>3 trades fermés, avec un stop posé dès l’entrée.</span><i><u></u><u></u><u></u></i><p><span>2 sur 3</span><span>Jusqu’à dimanche</span></p></div>
<div class="f-message"><p>${nord(38)}<span><b>La note du jour</b><small>Nord, 8 h 00</small></span></p><span>Ce qui a bougé hier, et les annonces à surveiller aujourd’hui.</span></div>
<div class="f-message"><p>${jeton('S', '#EBC078', '#062226')}<span><b>Sacha</b><small>Analyse partagée, LVMH</small></span></p><span>Le prix bute sur le même niveau depuis trois semaines. Vous attendriez la cassure ?</span><small class="f-gestes">J’aime<span>Répondre</span></small></div></div>`;

export const ECRANS = { lecons, simulateur, marches, strategies, alertes, test, analyses, missions, journal, communaute };
