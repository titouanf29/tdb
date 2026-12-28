/* anciens.js : un navigateur d'avant 2023 ne sait pas tout lire de nos feuilles de style. Il reçoit les mêmes, traduites ici :
   - une case qui change selon la place qu'elle a (@container, cqi) : chaque case est mesurée, et porte la liste des seuils qu'elle tient ;
   - deux couleurs mélangées (color-mix), ce qui dépasse coupé net (overflow:clip), une valeur de départ (@property).
   Ce sont surtout les iPhone restés avant iOS 16.4. app.js ne charge ce fichier que s'il manque l'un des quatre.
   essais/anciens-cases.js compare les deux mises en page, case par case. */
const sait = (quoi, comment) => typeof CSS !== 'undefined' && CSS.supports(quoi, comment);
const MANQUE = { cases: !sait('container-type', 'inline-size'), coupe: !sait('overflow', 'clip'), melange: !sait('color', 'color-mix(in srgb,red,blue)'), depart: typeof CSSPropertyRule === 'undefined' };

const seuils = new Set(), boites = new Set(); // « z760 » : 760 px au plus ; « a640 » : 640 px au moins ; « a40r » : 40 fois la taille du texte. Et les cases à mesurer.
function virgules(s) { const l = []; let p = 0, k = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(' || c === '[') p++; else if (c === ')' || c === ']') p--; else if (c === ',' && !p) { l.push(s.slice(k, i)); k = i + 1; } } return [...l, s.slice(k)]; }
const chaque = (css, f) => css.replace(/([^{}]+)\{([^{}]*)\}/g, (tout, ou, corps) => (ou.trim()[0] === '@' ? tout : f(ou, corps)));
// La case la plus proche décide. Elle tient dans les autres : si l'une d'elles est assez étroite, la plus proche l'est aussi ; et elles sont toutes assez larges, ou la plus proche ne l'est pas.
const condition = (texte) => [...texte.matchAll(/(min|max)-width:([\d.]+)(px|rem)/g)].map(([, m, n, u]) => { const c = (m === 'max' ? 'z' : 'a') + n + (u === 'rem' ? 'r' : ''); seuils.add(c); return `:where([data-tient~="${c}"] *)` + (m === 'max' ? '' : `:where(:not([data-tient]:not([data-tient~="${c}"]) *))`); }).join('');
const poser = (css, si) => chaque(css, (ou, corps) => virgules(ou).map((s) => s.replace(/(::?(?:before|after)|::[\w-]+(?:\([^)]*\))?)?$/, (fin) => si + fin)).join(',') + `{${corps}}`);
function lesCases(css) {
  chaque(css, (ou, corps) => { if (corps.includes('container-type:')) boites.add(ou.replace(/^[^]*;/, '').trim()); return ''; });
  let r = '', k = 0;
  for (let d = css.indexOf('@container'); d >= 0; d = css.indexOf('@container', k)) {
    const o = css.indexOf('{', d); let i = o + 1, p = 1; for (; p && i < css.length; i++) if (css[i] === '{') p++; else if (css[i] === '}') p--;
    r += css.slice(k, d) + poser(css.slice(o + 1, i - 1), condition(css.slice(d, o))); k = i;
  }
  return (r + css.slice(k)).replace(/container-type:[\w-]+;?/g, '').replace(/(-?[\d.]+)cq(w|i|h|b)\b/g, (_, n, u) => `calc(${n}*var(--cq-${u === 'h' || u === 'b' ? 'haut,1vh' : 'large,1vw'}))`);
}
// Un mélange avec une couleur écrite se refait à l'identique : un voile de la seconde sur la première. Sinon, la couleur qui domine.
const MELANGE = /([\w-]+):color-mix\(in srgb,(var\([^)]*\)) ([\d.]+%|var\([^)]*\)),(#[\da-f]{3,6}|var\([^)]*\)|transparent)\)/gi;
function melanger(tout, quoi, une, part, autre) {
  if (autre === 'transparent') return quoi === 'fill' ? `fill:${une};fill-opacity:${part}` : parseFloat(part) >= 50 ? `${quoi}:${une}` : `${quoi}:${une};opacity:${part}`;
  if (autre[0] !== '#') return `${quoi}:${parseFloat(part) >= 50 ? une : autre}`;
  const h = autre.length < 7 ? autre.replace(/[\da-f]/gi, '$&$&') : autre, voile = `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')},calc(100% - ${part}))`;
  return `${quoi}:linear-gradient(${voile},${voile}),${une}`;
}
export function traduire(css, manque = MANQUE) {
  if (manque.cases) css = lesCases(css);
  // Couper autrement (hidden) empêche ce qui est dedans de rester collé au bord de l'écran : la bande d'un écran, elle, n'est donc pas coupée.
  if (manque.coupe) css = css.replace(/(\.bande\{[^}]*)overflow:clip;?/g, '$1').replace(/overflow:clip/g, 'overflow:hidden').replace(/(body\{[^}]*)overflow-x:clip/, '$1overflow-x:hidden');
  if (manque.melange) css = css.replace(MELANGE, melanger);
  if (manque.depart) css = css.replace(/@property (--[\w-]+)\{[^}]*initial-value:([^;}]+)[^}]*\}/g, ':where(:root){$1:$2}');
  return css;
}

const traduites = new WeakSet(), vues = new WeakSet();
const seuil = (s, texte) => parseFloat(s.slice(1)) * (s.endsWith('r') ? texte : 1);
const mesureur = new ResizeObserver((l) => { const texte = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; for (const { target: e, contentRect: r } of l) {
  e.dataset.tient = [...seuils].filter((s) => (s[0] === 'z' ? r.width <= seuil(s, texte) : r.width >= seuil(s, texte))).join(' ');
  e.style.setProperty('--cq-large', r.width / 100 + 'px'); e.style.setProperty('--cq-haut', r.height / 100 + 'px');
} });
function passer() {
  for (const s of document.querySelectorAll('#style-page,#style-espace')) if (!traduites.has(s)) { traduites.add(s); s.textContent = traduire(s.textContent); }
  if (boites.size) for (const e of document.querySelectorAll([...boites].join(','))) if (!vues.has(e)) { vues.add(e); mesureur.observe(e); }
}
new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1))) passer(); }).observe(document.documentElement, { childList: true, subtree: true });
passer();
