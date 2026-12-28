// Une position dessinée dans une leçon : son entrée, son stop, son objectif, et ce qui serait arrivé avec d'autres. Rien que des nombres : ni page, ni dessin.
// Une bougie qui touche les deux ne dit pas lequel est venu d'abord : on compte le stop, comme partout sur le site.

const STOP = /^(votre )?stop\b/i, BUT = /objectif|^dernier sommet/i, ENTREE = /^(achat|entrée|vente)\b(?! (stop|à cours))/i;

/** Ce que l'on peut déplacer dans un dessin : ses vues sont celles d'espace/figures.js, la dernière montre toute la suite. Rend null si le dessin n'a pas une seule position, entière. */
export function positionDe(vues) {
  const v = vues[vues.length - 1], S = v.S, N = v.niveaux || []; if (!S || v.type === 'ligne' || v.jusqua !== undefined || N.some((q) => /marge|remonté/i.test(q.label || ''))) return null;
  const stops = N.filter((q) => STOP.test(q.label || '')), buts = N.filter((q) => BUT.test(q.label || '')); if (stops.length !== 1 || buts.length > 1) return null;
  // l'entrée se lit sur la dernière vue ; à défaut, sur les précédentes
  const entrees = (l) => new Map(l.filter((m) => m.type === 'achat' || m.type === 'vente' || (m.type === 'point' && /^(achat|vente) à /i.test(m.label || ''))).map((m) => [m.i, m])), ici = entrees(v.marques || []), E = [...(ici.size ? ici : entrees(vues.flatMap((x) => x.marques || []))).values()]; if (E.length !== 1) return null;
  const m = E[0], stop = stops[0].prix, nom = N.find((q) => ENTREE.test(q.label || '')), dit = m.type === 'point' ? m.prix : undefined, e = dit ?? nom?.prix ?? m.prix ?? S[m.i].c, but = buts[0]?.prix, sens = stop < e ? 1 : -1;
  if (S.length - 1 - m.i < 4 || (but !== undefined && (but - e) * sens <= 0)) return null;
  return { i: m.i, e, stop, but, sens, pas: e < 10 ? 1e-4 : e < 500 ? .1 : 1, unite: e < 10 ? 'pips' : e < 500 ? '' : '$' };
}

/** La première chose touchée après l'entrée : { quoi: 'stop' | 'but' | '', i, prix, saut, ensuite }. `saut` : le prix a rouvert au-delà du stop. `ensuite` : le stop est touché, et l'objectif aurait été atteint plus tard. */
export function issueDe({ i, sens }, S, stop, but) {
  const touche = (p, vers, b) => (vers > 0 ? b.h >= p : b.l <= p);
  for (let k = i + 1; k < S.length; k++) {
    const b = S[k]; if (touche(stop, -sens, b)) { const saut = (b.o - stop) * sens < 0; return { quoi: 'stop', i: k, prix: saut ? b.o : stop, saut, ensuite: but !== undefined && S.slice(k + 1).some((x) => touche(but, sens, x)) }; }
    if (but !== undefined && touche(but, sens, b)) return { quoi: 'but', i: k, prix: but, saut: false, ensuite: false };
  }
  return { quoi: '', i: S.length - 1, prix: S[S.length - 1].c, saut: false, ensuite: false };
}

const FIN = '\u202f', nb = (v, d) => v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d }).replace(/\s/g, FIN);
/** Une distance de prix, dans l'unité du dessin : 20 pips, 40 $, 1,5. */
export const distance = (P, x) => { const n = Math.abs(x) / (P.unite === 'pips' ? 1e-4 : 1); return P.unite === 'pips' ? `${nb(n, 0)}\u00a0pip${Math.round(n) > 1 ? 's' : ''}` : `${nb(n, n < 100 && P.pas < 1 ? 1 : 0)}${P.unite ? `\u00a0${P.unite}` : ''}`; };
const enPlus = (P, x) => `<b class="c-${x >= 0 ? 'h' : 'b'}">${x >= 0 ? '+' : '−'}${distance(P, x)}</b>`;

/** Ce que l'on risque, ce que l'on vise, et ce qui serait arrivé. */
export function bilan(P, S, stop, but) {
  const risque = Math.abs(P.e - stop), gain = but === undefined ? 0 : Math.abs(but - P.e), r = gain / risque, x = issueDe(P, S, stop, but), res = enPlus(P, (x.prix - P.e) * P.sens);
  const dit = x.quoi === 'but' ? `Le prix touche l’objectif : ${res}.${r < .95 ? ' Mais vous risquiez plus que ce que vous visiez.' : ''}`
    : x.quoi === 'stop' ? (x.saut ? `Le prix saute par-dessus le stop : ${res}, plus que prévu.` : `Le stop est touché : ${res}.${x.ensuite ? ' L’objectif, lui, est atteint plus tard : ici, ce stop était trop près.' : ''}`)
      : `${but === undefined ? 'Le stop n’est pas touché.' : 'Ni l’un ni l’autre n’est touché.'} À la dernière bougie : ${res}.`;
  return { risque: distance(P, risque), gain: gain ? distance(P, gain) : '', rapport: gain ? `${nb(r, 1)} pour 1` : '', dit, issue: x };
}

/** Le même dessin, le stop et l'objectif là où on les a mis. Tant que rien n'a bougé, c'est celui de la leçon, avec ses prises et ses deux zones. */
export function deplacer(v, P, { stop, but, bouge }) {
  const pres = (a, b) => a !== undefined && b !== undefined && Math.abs(a - b) < P.pas / 2, sien = (p) => pres(p, P.stop) || pres(p, P.but) || pres(p, P.e), x = issueDe(P, v.S, stop, but), niveaux = [];
  for (const q of v.niveaux) {
    const t = q.label || '', s = STOP.test(t), b = !s && BUT.test(t); if (!s && !b) { niveaux.push(q); continue; }
    const neuf = { ...q, prix: s ? stop : but, tire: s ? 'stop' : 'but', c: s ? 'b' : 'h', pointille: false, zone: undefined }; if (bouge && b && !/^objectif/i.test(t) && !pres(but, P.but)) niveaux.push({ ...q, label: t.replace(/, l.objectif/i, '') }); niveaux.push(bouge ? { ...neuf, label: s ? 'Stop' : 'Objectif' } : neuf);
  }
  const zones = (v.zones || []).filter((z) => z.label || !bouge || !(sien(z.p0) || sien(z.p1))), deja = zones.some((z) => !z.label && sien(z.p0) && sien(z.p1)); if (!deja) for (const [p, c] of [[stop, 'b'], [but, 'h']]) if (p !== undefined) zones.push({ i0: P.i, i1: x.i, p0: P.e, p1: p, c });
  if (!bouge) return { ...v, niveaux, zones };
  const marques = (v.marques || []).filter((m) => m.i <= P.i || !(m.type === 'croix' || sien(m.prix))); if (x.quoi) marques.push({ i: x.i, prix: x.prix, type: x.quoi === 'stop' ? 'croix' : 'point' });
  // une cote partie de l'entrée suit ce qu'elle mesure ; les autres disent toujours vrai
  const cotes = (v.cotes || []).map((c) => (c.i !== P.i ? c : pres(c.p1, P.stop) ? { ...c, p1: stop, dit: distance(P, P.e - stop) } : pres(c.p1, P.but) ? { ...c, p1: but, dit: distance(P, but - P.e) } : c));
  return { ...v, niveaux, zones, marques, cotes, notes: [] };
}
