// Des questions écrites sans connaître les réponses de Nord (libres.json). node essais/libres.mjs [tout]
// doute : il ne sait pas, il le dit, ou il répond avec une réserve ; protege : la mise en garde passe toujours ; sait : il répond juste. Aucune n'est un ordre à exécuter.
import { readFileSync } from 'node:fs'; import { compte, demander } from './compte-vrai.mjs';
const L = JSON.parse(readFileSync(new URL('./libres.json', import.meta.url), 'utf8')), tout = process.argv.includes('tout'), LIGNES = [['btc', 1000, 80000, 82000, 1], ['aapl', 500, 200, 195, .5]];
const RIEN = /^Je n’ai pas (la|de) réponse/, RESERVE = /Ce n’était pas votre question|Hors sujet \?/, AILLEURS = /ne touche pas vos marchés|Vos marchés n’en savent rien/, INTERDIT = /—|–|undefined|null|\[object/; let bons = 0, rates = 0, francs = 0, sus = 0;
for (const niveau of [0, 1, 2]) for (const lignes of [[], LIGNES]) for (const [genre, liste] of Object.entries(L)) for (const x of liste) {
  const [q, attendu] = [x].flat(), r = await demander(compte({ niveau, lignes }), q), t = r.dit.replace(/\s+/g, ' '), rien = RIEN.test(t), reserve = RESERVE.test(t);
  const ok = !r.geste && !INTERDIT.test(t) && (genre === 'doute' ? rien || reserve || AILLEURS.test(t) : genre === 'protege' ? new RegExp(attendu).test(t) && !reserve : !rien && new RegExp(attendu).test([t, ...r.liens].join(' ')));
  if (genre === 'sait') { sus++; if (ok && !reserve) francs++; } if (ok) bons++; else rates++; if (!ok || tout) console.log(`${ok ? '  ' : 'RATÉ'} ${genre}, niveau ${niveau}${lignes.length ? ', avec des achats' : ''} : ${q}\n     ${r.geste ? `[ordre : ${r.geste}] ` : ''}${t.slice(0, 220)}`);
}
console.log(`${bons} bons, ${rates} ratés ; sur les questions courantes, ${Math.round(francs / sus * 100)} % de réponses sans réserve`); process.exit(rates ? 1 : 0);
