// Le logo de CaptenTDB : Nord, son foulard, et l'aiguille d'une vraie boussole.
// Un seul dessin pour tout : l'en-tête, les icônes, la photo de profil. Aucun calque, aucun dégradé : il s'ouvre partout.
// Unités : celles de Nord (le sommet de sa tête à -72, le bas de son corps à 72). `node scripts/logo.mjs` en tire les fichiers.
export const TEINTES = { or: '#FFB62E', ombre: '#F59E1E', champ: '#0E5C63', petrole: '#06282C', ivoire: '#FAF5EA', sable: '#D3C7AC', corail: '#FF6A47', braise: '#DE421F', encre: '#06181B', sarcelle: '#12777E', abysse: '#0A4A50' };
const T = TEINTES, r1 = (v) => +v.toFixed(2);
const CORPS = 'M0-72C36.300-72 80.900-66.500 80.900 16C80.900 70.200 33.300 72 0 72S-80.900 70.200-80.900 16C-80.900-66.500-36.300-72 0-72Z';
const OMBRE = 'M46-63.900C65.800-54 80.900-32 80.900 16C80.900 70.200 33.300 72 0 72C36 70.500 69.700 66.300 69.700 10.500C69.700-28.900 60-51.300 46-63.900Z';
const BANDE = 'M-87 27.500C-87 17-80.500 12.500-72 14C-26 22 26 22 72 14C80.500 12.500 87 17 87 27.500S80.500 42 72 43.500C26 51-26 51-72 43.500C-80.500 42-87 38-87 27.500Z', PLI = 'M-81 40.300C-78.500 42-75.500 42.900-72 43.500C-26 51 26 51 72 43.500C75.500 42.900 78.500 42 81 40.300C40 46.300-40 46.300-81 40.300Z';

// l'aiguille : deux facettes par moitié, le nord en corail, le sud en ivoire
function aiguille({ penche = 13, large = 15.5, haut = 57, bas = 32, pivot = -85, clou = 5.8, nord, sud, axe }) {
  // la moitié entière d'abord, la facette sombre par-dessus : aucun filet de fond ne passe entre les deux
  const x = r1(large * 0.74), moitie = (y, [c, c2]) => `<path d="M0 ${y}Q${-x} ${r1(y * 0.46)} ${-large} 0H${large}Q${x} ${r1(y * 0.46)} 0 ${y}Z" fill="${c}"/>${c2 === c ? '' : `<path d="M0 ${y}Q${x} ${r1(y * 0.46)} ${large} 0H0Z" fill="${c2}"/>`}`;
  return `<g transform="translate(0 ${pivot}) rotate(${penche})">${moitie(bas, sud)}${moitie(-haut, nord)}${clou ? `<circle r="${clou}" fill="${axe}"/>` : ''}</g>`;
}
const deux = (y, rx, ry, plus = 0, c) => `<g fill="${c}">${[-30, 30].map((x) => `<ellipse cx="${r1(x + plus)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}"/>`).join('')}</g>`;

const NOEUD = 'M43 14.500C53 14.500 59.500 20 59.500 31S53 48 43 48S26.500 42 26.500 31S33 14.500 43 14.500Z', PAN = 'M34 38L27.500 67.500Q26.800 71 30 72.800Q38.500 77 47.500 73.500Q50.500 72.200 50.500 69V38Z', PAN2 = 'M40 36L64.500 60.500Q67 63.200 65 66.400Q59.500 74.500 50.500 77Q47 77.800 45.300 74.600L30 40Z';
const BRAS = [-1, 1].map((s) => `<ellipse cx="${s * 82}" cy="50" rx="12" ry="19" transform="rotate(${-s * 20} ${s * 82} 50)"/>`).join('');
export const CADRE = [-100, -146, 200, 226]; // le cadre qui serre le dessin : x, y, largeur, hauteur
// sur un fond coloré ou sombre : foulard ivoire. Sur un fond clair : foulard sarcelle. Sur du corail : l'aiguille devient pétrole.
export const VERSIONS = {
  sombre: { foulard: [T.ivoire, T.sable], nord: [T.corail, T.braise], sud: [T.ivoire, T.sable], axe: T.petrole },
  clair: { foulard: [T.sarcelle, T.abysse], nord: [T.corail, T.braise], sud: ['#EFE6D2', '#C9BB9B'], axe: T.petrole },
  corail: { foulard: [T.ivoire, T.sable], nord: [T.petrole, T.abysse], sud: [T.ivoire, T.sable], axe: T.corail },
  // dans la page, le style choisit : voir « .logo » dans src/facade/style.css
  souple: { foulard: [`var(--l-f,${T.ivoire})`, `var(--l-f2,${T.sable})`], nord: [`var(--l-n,${T.corail})`, `var(--l-n2,${T.braise})`], sud: [`var(--l-s,${T.ivoire})`, `var(--l-s2,${T.sable})`], axe: `var(--l-a,${T.petrole})` },
};
/** Nord. `couleurs` : une des VERSIONS, ou les mêmes champs. Seul, il a ses bras ; en buste dans une photo de profil, non. */
export function nord(couleurs = VERSIONS.sombre, bras = true) {
  const [c, c2] = couleurs.foulard;
  return aiguille(couleurs) + (bras ? `<g fill="${T.ombre}">${BRAS}</g>` : '') + `<path d="${CORPS}" fill="${T.or}"/><path d="${OMBRE}" fill="${T.ombre}"/>`
    + `<path d="${PAN}" fill="${c2}"/><path d="${PAN2}" fill="${c}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="${BANDE}" fill="${c}"/><path d="${PLI}" fill="${c2}" opacity=".65"/><path d="${NOEUD}" fill="${c}" stroke="${c2}" stroke-width="3.400"/>`
    + deux(-7, 11.2, 18.2, 0, T.encre) + deux(-14.7, 4.6, 4.6, 3.5, '#fff') + `<path d="M-7.500 1Q0 9.500 7.500 1" fill="none" stroke="${T.encre}" stroke-width="4.400" stroke-linecap="round"/>`;
}
/** La même chose en plus simple, pour 32 pixels et moins : sans nœud, sans sourire, les yeux et l'aiguille plus grands. */
export function petit(couleurs = VERSIONS.sombre) {
  return aiguille({ ...couleurs, large: 21, haut: 60, bas: 34, pivot: -86, clou: 0 }) + `<path d="${CORPS}" fill="${T.or}"/><path d="${BANDE}" fill="${couleurs.foulard[0]}"/>` + deux(-10, 14.3, 23, 0, T.encre);
}
/** D'une seule couleur, le fond vu au travers : filigrane d'une vidéo, tampon, broderie. `id` : unique dans la page. */
export function uni(couleur = '#fff', id = 'uni') {
  const b = [PAN, PAN2, BANDE, NOEUD].map((d) => `<path d="${d}" fill="#fff" stroke="#000" stroke-width="8" paint-order="stroke"/>`).join('');
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-100" y="-150" width="200" height="240"><g fill="#fff">${BRAS}</g><path d="${CORPS}" fill="#fff" stroke="#000" stroke-width="8" paint-order="stroke"/>${b}${deux(-7, 11.2, 18.2, 0, '#000')}${deux(-14.7, 4.6, 4.6, 3.5, '#fff')}<path d="M-7.500 1Q0 9.500 7.500 1" fill="none" stroke="#000" stroke-width="4.800" stroke-linecap="round"/></mask><mask id="${id}a" maskUnits="userSpaceOnUse" x="-100" y="-150" width="200" height="240"><rect x="-100" y="-150" width="200" height="240" fill="#fff"/><path d="${CORPS}" fill="#000" stroke="#000" stroke-width="8"/><circle cy="-85" r="6.500" fill="#000"/><path transform="translate(0 -85) rotate(13)" d="M-30 0H30" stroke="#000" stroke-width="4"/></mask>`
    + `<g mask="url(#${id}a)">${aiguille({ nord: [couleur, couleur], sud: [couleur, couleur], clou: 0 })}</g><rect x="-100" y="-150" width="200" height="240" fill="${couleur}" mask="url(#${id})"/>`;
}
/** « CaptenTDB » tracé dans la police du site : [tracé, largeur, hauteur des capitales], en millièmes. */
export const MOT = ['M409 10Q329 10 260.5 -17.5Q192 -45 141 -94Q90 -143 61.5 -208.5Q33 -274 33 -350Q33 -427 61.5 -492.5Q90 -558 141.5 -607Q193 -656 261.5 -683.5Q330 -711 409 -711Q467 -711 523 -694Q579 -677 626.5 -646.5Q674 -616 706 -574L590 -460Q553 -507 507.5 -530Q462 -553 409 -553Q367 -553 330.5 -537.5Q294 -522 267 -495Q240 -468 225 -431Q210 -394 210 -350Q210 -307 225.5 -270.5Q241 -234 268.5 -206.5Q296 -179 333.5 -164Q371 -149 415 -149Q466 -149 509.5 -171Q553 -193 588 -236L701 -125Q669 -84 622 -53.5Q575 -23 520 -6.5Q465 10 409 10ZM900 9Q844 9 800.5 -12Q757 -33 732.5 -70Q708 -107 708 -155Q708 -231 765.5 -272.5Q823 -314 926 -314Q988 -314 1046 -299V-325Q1046 -365 1020.5 -384.5Q995 -404 945 -404Q914 -404 875.5 -394Q837 -384 785 -362L727 -481Q792 -510 852.5 -524.5Q913 -539 974 -539Q1084 -539 1145 -486.5Q1206 -434 1206 -339V0H1046V-32Q1014 -10 978.5 -0.5Q943 9 900 9ZM862 -158Q862 -133 884 -119Q906 -105 945 -105Q974 -105 999.5 -111Q1025 -117 1046 -130V-198Q1023 -204 999 -207Q975 -210 950 -210Q908 -210 885 -196.5Q862 -183 862 -158ZM1267 204V-529H1427V-490Q1490 -536 1569 -536Q1645.1 -536 1706.1 -499.4Q1767.2 -462.9 1803.1 -401.4Q1839 -340 1839 -264Q1839 -188 1802.4 -126.7Q1765.7 -65.3 1703.4 -29.2Q1641 7 1564 7Q1527.3 7 1493.2 -2Q1459 -11 1429 -28V204ZM1541 -130Q1581 -130 1612 -147.5Q1643 -165 1661.5 -195.3Q1680 -225.5 1680 -263.8Q1680 -302 1661.6 -332.4Q1643.2 -362.8 1611.6 -380.4Q1580 -398 1541.3 -398Q1507 -398 1479 -387.5Q1451 -377 1429 -356V-171Q1450 -152 1479.1 -141Q1508.3 -130 1541 -130ZM2132 7Q2037 7 1988.5 -35.5Q1940 -78 1940 -161V-394H1833V-529H1940V-665L2102 -700V-529H2250V-394H2102V-193Q2102 -158 2117.5 -143.5Q2133 -129 2172 -129Q2192 -129 2208.5 -131.5Q2225 -134 2245 -140V-9Q2223 -2 2189 2.5Q2155 7 2132 7ZM2537 10Q2456 10 2390.5 -26.5Q2325 -63 2287 -125Q2249 -187 2249 -264Q2249 -341 2285.5 -403Q2322 -465 2385 -501.5Q2448 -538 2525 -538Q2603 -538 2663 -500.5Q2723 -463 2757.5 -398Q2792 -333 2792 -249V-209H2415Q2426 -184 2444.5 -165Q2463 -146 2489 -135.5Q2515 -125 2545 -125Q2578 -125 2605 -135.5Q2632 -146 2651 -165L2758 -70Q2708 -28 2655.5 -9Q2603 10 2537 10ZM2412 -322H2633Q2625 -348 2608.5 -366.5Q2592 -385 2570 -395.5Q2548 -406 2522 -406Q2495 -406 2473 -396Q2451 -386 2435.5 -367.5Q2420 -349 2412 -322ZM2833 0V-529H2995V-493Q3055 -539 3137 -539Q3199 -539 3246.5 -512Q3294 -485 3321 -437Q3348 -389 3348 -326V0H3186V-304Q3186 -348 3160 -374Q3134 -400 3090 -400Q3059 -400 3035.5 -389Q3012 -378 2995 -358V0ZM3556 0V-548H3327V-700H3957V-548H3728V0ZM4170 -152H4278Q4319 -152 4354.5 -167Q4390 -182 4417 -209Q4444 -236 4459 -271.5Q4474 -307 4474 -348Q4474 -390 4459 -426.5Q4444 -463 4417 -490Q4390 -517 4354.5 -532.5Q4319 -548 4278 -548H4170ZM3998 0V-700H4282Q4360 -700 4427 -673Q4494 -646 4544.5 -598Q4595 -550 4623.5 -486Q4652 -422 4652 -348Q4652 -275 4623.5 -212Q4595 -149 4544.5 -101.5Q4494 -54 4427 -27Q4360 0 4282 0ZM4708 0V-700H5055Q5127 -700 5181.5 -675Q5236 -650 5267 -605.5Q5298 -561 5298 -503Q5298 -460 5276.5 -422.5Q5255 -385 5218 -359Q5265 -334 5292.5 -294Q5320 -254 5320 -206Q5320 -145 5289 -98.5Q5258 -52 5202 -26Q5146 0 5072 0ZM4880 -421H5044Q5082 -421 5104 -440Q5126 -459 5126 -490Q5126 -522 5104 -540.5Q5082 -559 5044 -559H4880ZM4880 -141H5059Q5099 -141 5122.5 -161Q5146 -181 5146 -215Q5146 -249 5122.5 -269Q5099 -289 5059 -289H4880Z', 5355, 700];
/** Le logo et son nom, côte à côte ou l'un sur l'autre. Rend [dessin, largeur, hauteur]. */
export function complet({ couleurs = VERSIONS.sombre, encre = T.ivoire, debout = false, dessin } = {}) {
  const d = dessin || nord(couleurs), [mot, large, cap] = MOT;
  if (debout) { const e = 66 / cap, l = large * e, W = l + 8; return [`<g transform="translate(${r1(W / 2 - 1)} 146)">${d}</g><path transform="translate(4 ${146 + 80 + 34 + 66}) scale(${e.toFixed(5)})" d="${mot}" fill="${encre}"/>`, r1(W), 146 + 80 + 34 + 66 + 22]; }
  const e = 84 / cap, x = 200 + 30; return [`<g transform="translate(100 146)">${d}</g><path transform="translate(${x} ${146 + 42}) scale(${e.toFixed(5)})" d="${mot}" fill="${encre}"/>`, r1(x + large * e + 2), 226];
}
/** Un fichier SVG entier. */
export const svg = (dedans, x, y, l, h, plus = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x, y, l, h].map(r1).join(' ')}"${plus}>${dedans}</svg>`;
/** La photo de profil : Nord en buste, plein cadre. Un rond ou un carré aux coins ronds peut la rogner sans rien perdre. */
export const profil = ({ champ = T.champ, couleurs, menu = false, coins = 0 } = {}) => svg(`<rect width="512" height="512" fill="${champ}"${coins ? ` rx="${coins}"` : ''}/><g transform="translate(256 ${menu ? 352 : 370}) scale(${menu ? 2.3 : 2.4})">${menu ? petit(couleurs) : nord(couleurs, false)}</g>`, 0, 0, 512, 512);
