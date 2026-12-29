// Les questions sur ses lignes, une par une (espace/ligne-dit.js), et son taux de réussite (espace/resultat.js). Le serveur est imité, chaque somme est refaite ici. node essais/ligne-dit.mjs [voir]
import { compte, demander, N } from './compte-vrai.mjs';
const montre = process.argv.includes('voir'), net = (t) => String(t).replace(/[\u00a0\u202f\u2060\u00ad]/g, (x) => (x === '\u2060' || x === '\u00ad' ? '' : ' ')); let bonnes = 0, ratees = 0;
const voir = (quoi, vrai, vu = '') => { if (vrai) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n      vu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } };
const nb = (v, d = 2) => Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[\u00a0\u202f]/g, ' '), eur = (v) => `${nb(v, Math.abs(v) % 1 ? 2 : 0)} €`, signe = (v) => `${v < 0 ? '−' : '+'}${nb(v)} €`, cent = (v) => Math.round(v * 100) / 100, pc = (v) => `${nb(v, 1)} %`;
const dit = async (c, q) => { const r = await demander(c, q), t = net(r.dit); if (montre) console.log(`${c.niveau}  ${q}\n     ${t}\n     ${r.liens.join(' | ')}`); return { t, l: r.liens.join(' | ') }; };
const PERDU = /Je n’ai pas (?:la|de) réponse|je préfère vous le dire/;

// Quatre lignes : mise, prix d'achat, prix du moment, frais, dont taxe. Le bitcoin n'a pas de stop.
const LIGNES = [['aapl', 1000, 300, 285, 1], ['lvmh', 500, 500, 510, 2.5, 2], ['nvda', 800, 180, 190, 1], ['btc', 600, 88000, 87000, .6]], VENTES = [['tsla', 'Tesla', 42.5, 900], ['or', 'Or', -18.2, 700]];
const quatre = (niveau, x = {}) => { const c = compte({ niveau, lignes: LIGNES, ventes: VENTES, ...x }), [a, l, n, b] = c.positions; Object.assign(a, { stop: 270, but: 330, depuis: '2026-12-15T15:00:00+00:00' }); Object.assign(l, { stop: 480, depuis: '2026-12-21T10:00:00+00:00' }); Object.assign(n, { stop: 170, depuis: '2026-12-22T15:00:00+00:00' }); Object.assign(b, { depuis: '2026-12-24T10:00:00+00:00' }); return c; };
const vaut = ([, mise, achat, prix]) => cent(mise * prix / achat), V = Object.fromEntries(LIGNES.map((l) => [l[0], vaut(l)])), PLACE = cent(Object.values(V).reduce((s, v) => s + v, 0));

for (const niveau of [0, 1, 2]) {
  const c = quatre(niveau), T = N.total(c), de = (id) => c.positions.find((p) => p.id === id), a = de('aapl'), n = de('nvda'), b = de('btc');
  // ce que rend une vente : la valeur, moins l'ordre de sortie ; le gain compte aussi les frais d'entrée
  const rend = (p, part = 1) => cent(V[p.id] * part - (p.fraisVente || 0) * part), donne = (p, part = 1) => cent(V[p.id] * part - p.mise * part - p.frais * part - (p.fraisVente || 0) * part), proche = (t, v, f = eur) => [-.01, 0, .01].some((k) => t.includes(f(cent(v + k)))); // l'arrondi au centime peut tomber d'un côté ou de l'autre
  const N1 = `niveau ${niveau}`;

  /* ---------- « si je vends… » ---------- */
  for (const [q, p, part] of [['si je vends nvidia maintenant', n, 1], ['si je vends apple', a, 1], ['si je vends mon bitcoin ?', b, 1], ["si je vends la moitié d'apple", a, .5], ['si je vends un quart de nvidia', n, .25], ['si je vends 50% de nvidia', n, .5], ['ça fait combien si je vends apple', a, 1]]) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, proche(r.t, rend(p, part)) && (niveau === 2 ? proche(r.t, donne(p, part), signe) : proche(r.t, Math.abs(donne(p, part)))) && !PERDU.test(r.t), `${r.t}   voulu ${rend(p, part)} et ${donne(p, part)}`); if (part < 1) voir(`le reste garde ses sorties, « ${q} », ${N1}`, /Le reste garde son stop/.test(r.t), r.t); }
  { const r = await dit(c, 'si je vends tout'), tout = cent(c.positions.reduce((s, p) => s + rend(p), 0)); voir(`tout, ${N1}`, proche(r.t, tout), `${r.t}   voulu ${tout}`); }
  { const r = await dit(c, 'si je vends apple demain'); voir(`demain, personne ne sait, ${N1}`, /aura bougé d’ici là/.test(r.t) && proche(r.t, rend(a)), r.t); }
  { const r = await dit(c, "si je vends l'or"); voir(`l’or, qu’il n’a pas, ${N1}`, /pas de ligne sur l’or/.test(r.t), r.t); }
  for (const q of ['si je vends et que ça remonte ?', 'et si je vends apple et que ça remonte après']) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, /se fera sans vous/.test(r.t) && !/vous récupérez/.test(r.t), r.t); }
  { const r = await dit(c, 'si je vends apple je paie des impôts ?'); voir(`les impôts, ${N1}`, /argent est fictif/.test(r.t) && /impôts/.test(r.t), r.t); }
  { const r = await dit(c, 'quand je vends ?'); voir(`« quand je vends ? » parle du moment, pas de la somme, ${N1}`, !/vous récupérez|Net à la sortie/.test(r.t), r.t); }

  /* ---------- ses stops, ses objectifs ---------- */
  const loin = { aapl: (270 / 285 - 1) * 100, lvmh: (480 / 510 - 1) * 100, nvda: (170 / 190 - 1) * 100, but: (330 / 285 - 1) * 100 };
  for (const q of ['mes stops', 'ou est mon stop ?', 'montre moi mes stops', 'mon stop est loin ?']) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, ['aapl', 'lvmh', 'nvda'].every((id) => r.t.includes(`${pc(loin[id])} plus bas`)) && r.t.indexOf('Apple') < r.t.indexOf('LVMH') && r.t.indexOf('LVMH') < r.t.indexOf('Nvidia') && /Le bitcoin n’en a pas/.test(r.t), r.t); }
  { const r = await dit(c, 'mes objectifs'); voir(`mes objectifs, ${N1}`, /330,00 \$/.test(r.t) && r.t.includes(`${pc(loin.but)} plus haut`) && /n’en ont pas/.test(r.t), r.t); }
  { const k = quatre(niveau); k.positions.reverse(); const r = await dit(k, 'mes stops'); voir(`on change un stop qui existe, ${N1}`, /changer un, écrivez-moi « stop (?!bitcoin)|Changer : « stop (?!bitcoin)/.test(r.t), r.t); for (const p of k.positions) p.stop = null; const s = await dit(k, 'mes stops'); voir(`aucun stop posé, ${N1}`, /Aucun stop n’est posé/.test(s.t) && /poser un/.test(s.t), s.t); }
  { const r = await dit(c, 'mes stops et mes objectifs'); voir(`les deux, ${N1}`, /270,00 \$/.test(r.t) && /330,00 \$/.test(r.t), r.t); }
  { const r = await dit(c, 'combien il manque pour mon objectif sur apple'); voir(`ce qu’il manque, ${N1}`, r.t.includes(pc(loin.but)) && /monte encore/.test(r.t), r.t); }
  { const r = await dit(c, 'il reste combien avant mon stop sur nvidia'); voir(`ce qu’il reste avant le stop, ${N1}`, r.t.includes(pc(loin.nvda)) && /baisse/.test(r.t), r.t); }
  { const r = await dit(c, 'mon objectif sur nvidia est loin ?'); voir(`pas d’objectif, ${N1}`, /pas d’objectif/.test(r.t), r.t); }
  for (const [q, dit1] of [["quelle ligne n'a pas de stop", /^Le bitcoin\./], ["j'ai oublié un stop ?", /^Oui, sur le bitcoin\./], ['toutes mes lignes ont un stop ?', /^Non\. Le bitcoin n’en a pas\./], ['quelles positions sont sans stop ?', /^Le bitcoin\./]]) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, dit1.test(r.t) && r.t.includes(eur(V.btc)), `${r.t}   voulu ${V.btc}`); }
  { const k = quatre(niveau); k.positions[3].stop = 80000; for (const [q, dit1] of [["quelle ligne n'a pas de stop", /^Aucune : chaque ligne a son stop/], ['toutes mes lignes ont un stop ?', /^Oui : chaque ligne/], ["j'ai oublié un stop ?", /^Non : chaque ligne/]]) { const r = await dit(k, q); voir(`« ${q} », tout protégé, ${N1}`, dit1.test(r.t), r.t); } }
  { const r = await dit(c, 'est ce que je devrais mettre un stop sur bitcoin'); voir(`devrais-je mettre un stop, ${N1}`, /^C’est vous qui décidez/.test(r.t) && r.t.includes(eur(V.btc)), r.t); }
  { const r = await dit(c, 'il faut un stop sur apple ?'); voir(`il y en a déjà un, ${N1}`, /déjà un/.test(r.t) && /270,00 \$/.test(r.t) && r.t.includes(pc(loin.aapl)), r.t); }

  /* ---------- son prix d'achat, sa quantité, sa date ---------- */
  for (const q of ["à quel prix j'ai acheté apple", 'mon prix d’achat sur apple', "j'ai payé apple à combien ?", 'mon pru sur apple']) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, /300,00 \$/.test(r.t) && /285,00 \$/.test(r.t) && r.t.includes(pc((285 / 300 - 1) * 100)) && !/en moyenne/.test(r.t), r.t); }
  { const k = quatre(niveau); k.positions[0].dernier = { le: '2026-12-29T14:45:00+00:00', mise: 100, frais: .1, taxe: 0, px: 290 }; const r = await dit(k, "à quel prix j'ai acheté apple"); voir(`acheté en deux fois, ${N1}`, /300,00 \$ en moyenne/.test(r.t), r.t); }
  { const r = await dit(c, 'mon prix d’achat'); voir(`toutes, ${N1}`, ['300,00 $', '500,00 €', '180,00 $'].every((x) => r.t.includes(x)), r.t); }
  { const r = await dit(c, "à quel prix j'ai acheté tesla"); voir(`pas de Tesla, ${N1}`, /pas de ligne sur Tesla/.test(r.t), r.t); }
  { const r = await dit(c, "combien d'actions apple j'ai"); voir(`combien de titres, ${N1}`, /titres?/.test(r.t) && r.t.includes(eur(V.aapl)), r.t); }
  { const r = await dit(c, "j'ai combien de bitcoin ?"); voir(`combien de bitcoin, ${N1}`, /BTC/.test(r.t) && r.t.includes(eur(V.btc)), r.t); }
  { const r = await dit(c, "depuis quand j'ai nvidia"), j = Math.round((Date.UTC(...new Date().toISOString().slice(0, 10).split('-').map((x, i) => x - (i === 1))) - Date.UTC(2026, 11, 22)) / 864e5); voir(`depuis quand, ${N1}`, /22 décembre/.test(r.t) && [j - 1, j, j + 1].some((x) => r.t.includes(`${x} jours`)), `${r.t}   voulu ${j}`); }

  /* ---------- le poids, l'exposition, laquelle vendre ---------- */
  { const r = await dit(c, 'quel poids fait apple'); voir(`le poids, ${N1}`, r.t.includes(pc(V.aapl / T * 100)) && r.t.includes(eur(V.aapl)), `${r.t}   voulu ${V.aapl / T * 100}`); }
  { const r = await dit(c, 'ma plus grosse ligne'); voir(`la plus grosse, ${N1}`, /^Apple/.test(r.t), r.t); }
  for (const q of ['je suis exposé à combien', 'quelle est mon exposition ?']) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, r.t.includes(eur(PLACE)) && r.t.includes(pc(PLACE / T * 100)) && r.t.includes(pc(V.btc / T * 100)), `${r.t}   voulu ${PLACE} et ${PLACE / T * 100}`); }
  for (const q of ['laquelle je vends', 'quelle position je dois couper', 'laquelle je garde ?']) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, /^Je ne choisis pas à votre place/.test(r.t) && /Apple perd le plus, −51,00 €/.test(r.t) && r.t.includes(`Nvidia gagne le plus, ${signe(cent(V.nvda - 801))}`) && /Le bitcoin n’a pas de stop/.test(r.t) && !/vendez|gardez/i.test(r.t), r.t); }
  // redemandée, la réponse est relue : « En ce moment, si tous vos stops… », sans majuscule au milieu
  for (const q of ['mon risque total', 'quel est mon risque global', 'mon risque global']) { const r = await dit(c, q), s = await dit(c, 'combien je risque'), nu = (t) => t.replace(/^(?:En ce moment|À cet instant), (.)/, (x, l) => l.toUpperCase()); voir(`« ${q} » dit la même chose que « combien je risque », ${N1}`, nu(r.t) === nu(s.t) && !PERDU.test(r.t), `${r.t}\n          ${s.t}`); voir(`pas de majuscule au milieu, « ${q} », ${N1}`, ![r.t, s.t].some((t) => /^(?:En ce moment|À cet instant), (?:Si|Vos|Rien|Vous|Le|La) /.test(t)), `${r.t}\n          ${s.t}`); }

  /* ---------- son taux de réussite ---------- */
  for (const q of ['mon taux de réussite', 'quel est mon winrate', 'combien de trades gagnants', "combien de trades j'ai gagnés"]) { const r = await dit(c, q); voir(`« ${q} », ${N1}`, /^1 vente gagnante sur 2, soit 50 %/.test(r.t) && r.t.includes(signe(24.3)) && /ne prouve encore rien/.test(r.t), r.t); }
  { const r = await dit(quatre(niveau, { ventes: [] }), 'mon taux de réussite'); voir(`rien de vendu, ${N1}`, /rien vendu|Aucune vente/.test(r.t), r.t); }
  { const r = await dit(c, "c'est quoi le taux de réussite"); voir(`le mot, lui, garde sa définition, ${N1}`, !/vente gagnante sur/.test(r.t), r.t); }

  /* ---------- rien d'acheté : aucune de ces phrases ne parle d'une ligne ---------- */
  const v = compte({ niveau }); for (const [q, veut] of [['si je vends apple', /rien|pas/i], ['laquelle je vends', /rien|pas/i], ['je suis exposé à combien', /^À rien pour l’instant/], ['mon exposition', /^Aucune pour l’instant/], ["à quel prix j'ai acheté apple", /pas de ligne sur Apple/], ['mon prix d’achat', /pas encore de prix d’achat/], ["combien d'actions apple j'ai", /pas de ligne sur Apple/], ["depuis quand j'ai nvidia", /pas de ligne sur Nvidia/], ["quelle ligne n'a pas de stop", /Le stop se choisit au moment d’acheter/], ['mon stop est loin ?', /ni stop, ni objectif/], ['ma plus grosse ligne', /rien acheté|Aucune ligne/]]) { const r = await dit(v, q); voir(`« ${q} », rien d’acheté, ${N1}`, veut.test(r.t) && !PERDU.test(r.t) && !/undefined|NaN|null/.test(r.t), r.t); }
  for (const q of ['mes stops', "à quel prix j'ai acheté apple", "combien d'actions apple j'ai", "depuis quand j'ai nvidia", 'quel poids fait apple', "quelle ligne n'a pas de stop"]) { const r = await dit(v, q); voir(`« ${q} », rien d’acheté, sans trou, ${N1}`, r.t.length > 12 && !/undefined|NaN|null/.test(r.t), r.t); }

  /* ---------- une vente à découvert se dit comme telle ---------- */
  { const k = compte({ niveau, lignes: [['tsla', 1000, 400, 380, 1]] }), p = k.positions[0]; Object.assign(p, { sens: 'SHORT', simple: false, decouvert: true, levier: 1, stop: 420, but: null, quantite: 2.5 });
    const s = await dit(k, 'mon stop est loin ?'), e = (420 / 380 - 1) * 100; voir(`stop d’une vente à découvert, ${N1}`, r1(s.t) && s.t.includes(pc(e)), s.t); function r1(t) { return /monte de/.test(t); }
    const h = await dit(k, "à quel prix j'ai acheté tesla"); voir(`vendu à découvert, ${N1}`, /[Vv]endu à découvert à 400,00 \$/.test(h.t), h.t); const x = await dit(k, "combien d'actions tesla j'ai"); voir(`combien à découvert, ${N1}`, /à découvert/.test(x.t) && /racheter/.test(x.t), x.t); }
}

/* ---------- ce qui ne doit pas être pris pour une question sur ses lignes ---------- */
for (const niveau of [0, 2]) { const c = quatre(niveau); for (const [q, veut] of [["c'est quoi un stop", /ordre de sortie|coupe|perte/], ['où mettre mon stop sur apple', /./], ['à quel prix acheter apple', /Personne ne sait|prix/], ['je peux vendre maintenant ?', /^Oui/], ['combien il me reste', /disponibles/], ["combien d'argent j'ai", /disponibles/], ['combien pèse apple en bourse', /./], ['quel poids fait apple dans le nasdaq', /./], ['mon stop sur apple est à combien', /270,00 \$/]]) { const r = await dit(c, q); voir(`« ${q} » garde sa réponse, niveau ${niveau}`, veut.test(r.t) && !/pèse \d+,\d % de votre compte|^Vos stops, du plus proche/.test(r.t), r.t); } }

console.log(ratees ? `${ratees} à revoir, ${bonnes} bonnes` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
