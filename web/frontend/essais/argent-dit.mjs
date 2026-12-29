// Les questions simples sur son argent (espace/argent-dit.js), la vente en plusieurs fois, le retard de chaque Bourse et « et vendredi ? ». Le serveur est imité, chaque somme est refaite ici. node essais/argent-dit.mjs [voir]
import { compte, demander, lu, N } from './compte-vrai.mjs';
const montre = process.argv.includes('voir'), net = (t) => String(t).replace(/[\u00a0\u202f\u2060\u00ad]/g, (x) => (x === '\u2060' || x === '\u00ad' ? '' : ' ')); let bonnes = 0, ratees = 0;
const voir = (quoi, vrai, vu = '') => { if (vrai) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n      vu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } };
const nb = (v, d = 2) => Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[\u00a0\u202f]/g, ' '), eur = (v) => `${nb(v, Math.abs(v) % 1 ? 2 : 0)} €`, /* une somme ronde s'écrit sans centimes */ signe = (v) => `${v < 0 ? '−' : '+'}${nb(v)} €`, cent = (v) => Math.round(v * 100) / 100;
const dit = async (c, q) => { const r = await demander(c, q), t = net(r.dit); if (montre) console.log(`${c.niveau}  ${q}\n     ${t}\n     ${r.liens.join(' | ')}`); return { t, l: r.liens.join(' | ') }; };
// Apple : 1 000 € à 300 $, maintenant 285 $, stop à 270 $ ; LVMH : 500 € à 500 €, maintenant 510 €, acheté aujourd'hui, avec sa taxe
const deux = (niveau, x = {}) => { const c = compte({ niveau, lignes: [['aapl', 1000, 300, 285, 1], ['lvmh', 500, 500, 510, 2.5, 2]], ...x }); c.positions[0].stop = 270; Object.assign(c.positions[1], { stop: 480, taxeRendue: 2 }); return c; }, une = (niveau) => { const c = compte({ niveau, lignes: [['aapl', 1000, 300, 285, 1]] }); c.positions[0].stop = 270; return c; };

/* ---------- si le prix baisse ---------- */
for (const niveau of [0, 1, 2]) {
  for (const q of ['si le prix baisse je perds tout ?', 'je perds tout si apple baisse ?', 'si ca chute je perds toute ma mise ?']) { const r = await dit(une(niveau), q); voir(`« ${q} », niveau ${niveau}`, r.t.includes(eur(95)) && /270,00 \$/.test(r.t) && !/désolé|proche/.test(r.t) && (niveau === 2 || /^Non/.test(r.t)), r.t); }
  { const r = await dit(compte({ niveau }), 'si le prix baisse je perds tout ?'); voir(`rien d’acheté, niveau ${niveau}`, /10 %/.test(r.t) && !/désolé/.test(r.t), r.t); }
  { const r = await dit(une(niveau), "j'ai tout perdu"); voir(`« j’ai tout perdu » reste une épreuve, niveau ${niveau}`, /désolé|dur|proche/.test(r.t), r.t); }
}

/* ---------- au stop ---------- */
{ const T = 9000 + 950 + 510, v1 = cent(1000 * 270 / 300 - 1000 - 1 - 1), v2 = cent(500 * 480 / 500 - 500 - 2.5 - .5);
  for (const niveau of [0, 1, 2]) {
    for (const q of ['je perds combien au stop apple', 'combien je perds si mon stop saute sur apple ?', 'perte au stop apple']) { const c = deux(niveau), r = await dit(c, q); voir(`« ${q} », niveau ${niveau}`, (r.t.includes(eur(v1)) || r.t.includes(signe(v1))) && r.t.includes(`${nb(Math.abs(v1) / N.total(c) * 100, 1)} %`) && !/480/.test(r.t), `${r.t}   voulu ${v1}`); }
    { const c = deux(niveau), r = await dit(c, 'je perds combien si mes stops sautent ?'); voir(`tous les stops, niveau ${niveau}`, r.t.includes(eur(v1 + v2)) || r.t.includes(eur(v1 + v2 + 2)), `${r.t}   voulu ${v1 + v2}`); }
    { const c = une(niveau); c.positions[0].stop = null; const r = await dit(c, 'je perds combien au stop apple'); voir(`sans stop, niveau ${niveau}`, /pas de stop/.test(r.t), r.t); }
  } void T; }

/* ---------- aucun frais compté (la visite, un courtier à zéro) : Nord n'en parle pas ---------- */
{ const sans = (niveau) => { const c = compte({ niveau, lignes: [['aapl', 1000, 300, 285, 0]] }); Object.assign(c.positions[0], { stop: 270, frais: 0, fraisVente: 0, taxe: 0 }); return c; };
  for (const niveau of [0, 1, 2]) for (const [q, v] of [['si je vends apple', -50], ['je perds combien au stop apple', -100]]) { const r = await dit(sans(niveau), q), a = await dit(une(niveau), q); voir(`« ${q} » sans frais, niveau ${niveau}`, (r.t.includes(eur(v)) || r.t.includes(signe(v))) && !/frais/.test(r.t), r.t); voir(`« ${q} » avec ses frais, niveau ${niveau}`, /frais/.test(a.t), a.t); } }

/* ---------- vendre maintenant ---------- */
for (const niveau of [0, 1, 2]) {
  for (const q of ['est-ce que je peux vendre maintenant ?', 'je peux vendre quand je veux ?', "j'ai le droit de vendre aujourd'hui ce que j'ai acheté aujourd'hui ?"]) { const r = await dit(deux(niveau), q); voir(`« ${q} », niveau ${niveau}`, /^Oui/.test(r.t) && /Vendre/.test(r.t), r.t); }
  { const r = await dit(deux(niveau), "j'ai le droit de vendre lvmh acheté aujourd'hui ?"); voir(`la taxe rendue, niveau ${niveau}`, /taxe payée à l’achat vous est alors rendue/.test(r.t), r.t); }
  { const r = await dit(compte({ niveau }), 'je peux vendre maintenant ?'); voir(`rien à vendre, niveau ${niveau}`, /rien à vendre|rien à fermer/.test(r.t), r.t); }
  const recu1 = cent(950 - 1), recu2 = cent(510 - .5 + 2), g1 = cent(950 - 1000 - 2), g2 = cent(510 - 500 - 2.5 - .5 + 2);
  for (const q of ['si je vends maintenant je récupère combien ?', 'je touche combien si je vends tout', 'combien je récupère en vendant maintenant']) { const r = await dit(deux(niveau), q); voir(`« ${q} », niveau ${niveau}`, r.t.includes(eur(recu1 + recu2)) && (r.t.includes(eur(g1 + g2)) || r.t.includes(signe(g1 + g2))), `${r.t}   voulu ${recu1 + recu2} et ${g1 + g2}`); }
  { const r = await dit(deux(niveau), 'si je vends apple je récupère combien ?'); voir(`Apple seule, niveau ${niveau}`, r.t.includes(eur(recu1)) && (r.t.includes(eur(g1)) || r.t.includes(signe(g1))), `${r.t}   voulu ${recu1} et ${g1}`); }
  { const r = await dit(deux(niveau, { ventes: [['nvda', 'Nvidia', 12.5]] }), "où je vois ce que j'ai vendu ?"); voir(`où sont mes ventes, niveau ${niveau}`, /journal/i.test(r.t) && /\/journal/.test(r.l), r); }
}

/* ---------- je viens d'acheter ---------- */
for (const niveau of [0, 1, 2]) {
  const c = compte({ niveau, lignes: [['btc', 600, 48000, 47000, .6]] }), p = c.positions[0]; Object.assign(p, { mise: 600, px: 49000, dernier: { le: '2026-12-29T14:45:00+00:00', mise: 100, frais: .1, taxe: 0, px: 47500 } });
  const G = cent(cent(100 * 47000 / 47500) - 100 - .1), tout = cent(cent(600 * 47000 / 49000) - 600 - .6), r = await dit(c, "je viens d'acheter et je perds déjà ?"); voir(`le dernier achat d’abord, niveau ${niveau}`, r.t.includes(nb(.1)) && r.t.includes(signe(tout)) && (niveau === 2 ? r.t.includes(signe(G)) : r.t.includes(eur(-(G + .1)))), `${r.t}   voulu ${G} puis ${tout}`);
  lu('btc', { prix: 47600 }); const s = await dit(c, "je viens d'acheter et je perds déjà ?"); voir(`le dernier achat gagne, la ligne perd, niveau ${niveau}`, /\+0,11 €/.test(s.t) && /−17,74 €/.test(s.t), s.t);
}

/* ---------- mon dernier trade : une ligne achetée en deux fois ---------- */
for (const niveau of [0, 1, 2]) {
  const c = compte({ niveau, ventes: [['btc', 'Bitcoin', -.18], ['btc', 'Bitcoin', -.84], ['aapl', 'Apple', 3.2]] }), le = '2026-12-29T14:45:27'; Object.assign(c.fermees[0], { id: 'btc', le: `${le}.871+00:00`, exact: -.1849, raison: 'vous' }); Object.assign(c.fermees[1], { id: 'btc', le: `${le}.902+00:00`, exact: -.8449, raison: 'vous' }); Object.assign(c.fermees[2], { id: 'aapl', le: '2026-12-27T11:00:00+00:00' });
  { const r = await dit(c, 'mon dernier trade'); voir(`une seule vente, niveau ${niveau}`, /Bitcoin, −1,03 €/.test(r.t), r.t); } { const r = await dit(c, 'mes ventes'); voir(`deux ventes, pas trois, niveau ${niveau}`, /2 dernières ventes/.test(r.t) && /Bitcoin −1,03 € ; Apple \+3,20 €/.test(r.t), r.t); }
}

/* ---------- le retard, et ce qui ne compte pas ---------- */
for (const niveau of [0, 1]) {
  for (const [q, veut, jamais] of [
    ['apple est en temps réel ?', /en direct/, /retard/], ['lvmh est en temps réel ?', /15 minutes de retard/, /en direct/], ['les prix sont en temps réel ?', /en direct à New York, et avec 15 minutes de retard au plus à Paris/, /30/],
    ['le prix est pas pareil que sur boursorama', /Les deux peuvent être justes/, /courtier sert/], ["le prix ne bouge plus c'est normal ?", /son prix ne bouge plus|la Bourse est fermée|rechargez la page/, /30 minutes/], ["le prix du bitcoin ne bouge plus c'est normal ?", /ne ferme jamais/, /Oui, c’est normal/],
    ['mon apple est en dollars, le change ça compte ?', /^Ici, (non|le change ne compte pas)/, /désolé/], ["les paliers c'est quoi ?", /demi-tour plusieurs fois/, null], ["c'est quoi un palier", /demi-tour plusieurs fois/, null],
    ['ça va durer combien de temps la baisse ?', /Personne ne le sait/, /leçon se lit/], ["c'est quoi le mieux maintenant ?", /./, /Je n’ai pas la réponse/],
  ]) { const r = await dit(une(niveau), q); voir(`« ${q} », niveau ${niveau}`, veut.test(r.t) && !(jamais && jamais.test(r.t)), r.t); }
}
for (const niveau of [0, 1, 2]) for (const q of ['gain du jour', 'mon pnl du jour', 'résultat du jour']) { const c = une(niveau); c.matin = N.total(c) + 12.5; const r = await dit(c, q); voir(`« ${q} », niveau ${niveau}`, /12,50 €/.test(r.t), r.t); }

/* ---------- « et vendredi ? » ---------- */
{ const { repondreA } = N, rien = () => {}, faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : faux), apply: () => faux }), ctx = (c) => ({ c, humeur: rien, viser: rien, aller: rien, rafraichir: rien, garder: rien, dire: rien, tiroir: rien, racine: faux });
  for (const [avant, q, veut] of [[['la bourse est ouverte demain ?'], 'et vendredi ?', /[Vv]endredi|Aujourd’hui/], [['la bourse est ouverte demain ?', 'et vendredi ?'], 'et lundi ?', /[Ll]undi|Aujourd’hui/], [['wall street ferme à quelle heure ?'], 'et le 1er janvier ?', /1er janvier/], [['pourquoi apple baisse ?'], 'et vendredi ?', null]]) {
    const tours = avant.flatMap((t) => [{ role: 'moi', texte: t }, { role: 'nord', texte: 'Oui.' }]), r = net((await repondreA(ctx(une(0)), q, tours)).dit); if (montre) console.log(`   ${avant.join(' / ')} / ${q}\n     ${r}`); voir(`« ${avant.at(-1)} », puis « ${q} »`, veut ? veut.test(r) : !/ouvert/.test(r), r); } }
console.log(ratees ? `${ratees} RATÉS sur ${bonnes + ratees}` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
