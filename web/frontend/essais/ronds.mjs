// ronds.mjs : les lettres de chaque actif tiennent dans leur rond, à chaque taille écrite dans les feuilles de style. DIST=<dossier de la page seule> node essais/ronds.mjs
import { readdirSync, readFileSync } from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(ICI, '../src'), charger = (f) => import(pathToFileURL(path.join(SRC, f)));
const { ACTIFS, jeton } = await charger('facade/mondes.js'), { sigle } = await charger('facade/donnees/sigle.js'), { ouvrir } = createRequire(import.meta.url)('./vif.js');
let rates = 0; const voir = (quoi, vrai, vu = '') => { if (!vrai) rates++; console.log(`${vrai ? 'ok  ' : 'RATÉ'} ${quoi}${vrai || vu === '' ? '' : ` : ${vu}`}`); };

// tous les actifs du site, par la liste des noms ; leur famille se lit au symbole et au nom, comme sur le serveur
const noms = [...readFileSync(path.join(SRC, 'lib/nomsActifs.ts'), 'utf8').matchAll(/"([^"]+)": "([^"]+)"/g)].map(([, symbol, nom]) => ({ symbol, nom, classe: /=X$/.test(symbol) ? 'devise' : /\bETF\b|QQQ/.test(nom) ? 'fonds' : 'action' }));
const qui = new Map(ACTIFS.map((a) => [a.s, a.n])); for (const x of noms) { const s = sigle(x); if (!qui.has(s)) qui.set(s, x.nom); }
voir('la liste des noms est lue', noms.length > 900 && ACTIFS.length > 20, noms.length); voir('aucun rond n’est vide', [...qui.keys()].every((s) => /\S/.test(s)));
voir('une à quatre lettres, jamais plus', [...qui.keys()].every((s) => s.length <= 4), [...qui.keys()].filter((s) => s.length > 4).join(' '));

// les tailles : chaque règle qui donne sa largeur à un rond, avec ses lettres (15 px sinon) ; « Remonter le temps » (.tp-) et les leçons (.l-nom) ne montrent que les actifs dessinés
const tailles = new Map(); for (const f of readdirSync(path.join(SRC, 'facade')).filter((x) => x.endsWith('.css'))) for (const [, cible, regle] of readFileSync(path.join(SRC, 'facade', f), 'utf8').matchAll(/([^{}]*\.jeton\b[^{}]*)\{([^{}]*)\}/g)) { const l = +regle.match(/(?:^|;)width:([\d.]+)px/)?.[1], t = +(regle.match(/font(?:-size)?:[^;]*?([\d.]+)px/)?.[1] || 15); if (l) tailles.set(`${l}/${t}`, { l, t, carre: /border-radius:\d+px/.test(regle), dessines: /\.(tp-|l-nom)/.test(cible) }); }
voir('les tailles sont lues dans les styles', tailles.size >= 10, [...tailles.keys()].join(' '));

const o = await ouvrir({ l: 1280, h: 800 }), mal = await o.p.evaluate(async ([tous, T]) => {
  await document.fonts.load('800 15px "Red Hat Display"', 'AZ€$'); await document.fonts.ready; const z = document.createElement('div'); z.className = 'espace'; z.style.cssText = 'position:absolute;left:0;top:0'; document.body.append(z); const R = [];
  for (const { l, t, carre, dessines } of T) {
    const ronds = dessines ? tous.filter(([, , a]) => a) : tous; z.innerHTML = ronds.map(([, html]) => html).join(''); const E = [...z.children]; for (const e of E) { e.style.width = e.style.height = l + 'px'; e.style.fontSize = t + 'px'; }
    // la largeur du rond à la hauteur des lettres, et celle de leur encre (le resserrement compte après la dernière lettre aussi)
    const corde = carre ? l : 2 * Math.sqrt((l / 2) ** 2 - (t * .35) ** 2); E.forEach((e, i) => { const g = document.createRange(); g.selectNodeContents(e); const encre = g.getBoundingClientRect().width - (parseFloat(getComputedStyle(e).letterSpacing) || 0); if (encre > corde - 1) R.push(`${ronds[i][0]} dans ${l}/${t} : ${encre.toFixed(1)} pour ${corde.toFixed(1)}`); });
  }
  z.remove(); return R;
}, [[...qui].map(([s, n]) => [`${s} (${n})`, jeton({ s, fond: '#000', encre: '#fff' }), ACTIFS.some((a) => a.s === s)]), [...tailles.values()]]);
voir(`${qui.size} jeux de lettres tiennent dans leurs ronds, à ${tailles.size} tailles`, !mal.length, `${mal.length} débordent, ${mal.slice(0, 6).join(' ; ')}`); voir('aucune erreur dans la page', !o.erreurs.length, o.erreurs[0]);
await o.fermer(); console.log(rates ? `${rates} raté${rates > 1 ? 's' : ''}` : 'tout est bon'); process.exit(rates ? 1 : 0);
