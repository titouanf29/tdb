// Le dossier d'un actif est gardé cinq minutes, ici et sur le serveur ; le prix en haut de la page, lui, change tout le temps. Ce qui se compte depuis le prix est ramené à celui que l'on voit :
// la place dans l'année, les écarts aux paliers et aux moyennes, les variations. Le RSI, l'agitation et le score gardent l'instant du dossier.
const n = (v, d = 4) => (Number.isFinite(v) ? +v.toFixed(d) : null), change = (o, f) => o && Object.fromEntries(Object.entries(o).map(([k, x]) => [k, f(x, k)]));

/** Une copie du dossier `d`, au prix `p` de la même séance. */
export function auPrix(d, p) {
  const p0 = d.prix; if (!(p > 0) || !(p0 > 0) || p === p0) return d;
  const v = (x) => (typeof x === 'number' ? n(((1 + x / 100) * p / p0 - 1) * 100) : x), loin = (m) => n((p / m - 1) * 100), o = d.agitation?.ordinaire;
  // une moyenne de q clôtures contient le prix du moment pour un q-ième
  const moyenne = (m, q) => m + (p - p0) / q, an = d.annee && { ...d.annee, haut: Math.max(d.annee.haut, p), bas: Math.min(d.annee.bas, p), haut_le: p > d.annee.haut ? d.jour : d.annee.haut_le, bas_le: p < d.annee.bas ? d.jour : d.annee.bas_le };
  return { ...d, prix: p,
    horizons: change(d.horizons, (x) => { if (!x) return x; const m = p0 / (1 + x.ecart_moyenne / 100); return { ...x, variation: v(x.variation), jours_ordinaires: o ? n(Math.abs(v(x.variation)) / o, 1) : x.jours_ordinaires, ecart_moyenne: x.ecart_moyenne === null ? null : loin(moyenne(m, x.moyenne)) }; }),
    temps: d.temps.map((t) => ({ ...t, moyennes: change(t.moyennes, (m, q) => { if (!m) return m; const x = moyenne(m.prix, q); return { prix: n(x, 6), ecart: loin(x) }; }) })),
    annee: an && { ...an, place: n((p - an.bas) / (an.haut - an.bas) * 100, 0), sous_haut: loin(an.haut), sur_bas: loin(an.bas) },
    niveaux: d.niveaux.map((x) => { const e = (x.prix / p - 1) * 100; return { ...x, ecart: n(e), jours: o ? n(Math.abs(e) / o, 1) : x.jours, cote: e > 0 ? 'dessus' : 'dessous' }; }),
    performances: change(d.performances, v),
    force: d.force && change(d.force, (x) => (x && typeof x.lui === 'number' ? { ...x, lui: v(x.lui), ecart: n(v(x.lui) - x.autre) } : x)) };
}
