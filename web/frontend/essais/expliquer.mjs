// expliquer.mjs : « Expliquer », relu dans Node sur tous les actifs d'exemple. node essais/expliquer.mjs [phrases [id]]
import { fileURLToPath, pathToFileURL } from 'node:url'; import path from 'node:path';
globalThis.SEULE = false; globalThis.IMAGES = {}; // ce que la fabrication écrit dans la page
const ICI = path.dirname(fileURLToPath(import.meta.url)), la = (f) => import(pathToFileURL(path.join(ICI, '../src/facade', f))), E = await la('espace/expliquer-dit.js'), M = await la('espace/moteur.js'), { ACTIFS } = await la('mondes.js'), { typo } = await la('nord.js');
let rates = 0; const voir = (quoi, ok, dit = '') => { if (!ok) { rates++; console.log(`RATÉ ${quoi}${dit ? ` : ${dit}` : ''}`); } return ok; };
const faux = /undefined|null|NaN|Infinity|\[object|\u2014|  |\bEUR\b|[?!]{2}|, ,|\.\./, conseil = /\b(achetez|vendez|il faut acheter|il faut vendre|opportunité|à coup sûr|garanti)\b/i, phrases = new Set(); let n = 0;
const lire = (quoi, t) => { n++; voir(quoi, typeof t === 'string' && t.length > 8 && !faux.test(t) && !conseil.test(t) && /[.»]$/.test(t) && /^[A-ZÀÉÊÎ«]/.test(t), t); phrases.add(t); };
const seul = process.argv[3];
for (const a of ACTIFS) {
  if (seul && a.id !== seul) continue; const x = E.lecteur(a, { dossier: { force: { repere: { nom: 'S&P 500' }, semaine: { lui: 1, autre: 2, ecart: -1 }, mois: { lui: 3, autre: 2, ecart: 1 }, trois_mois: { lui: 8, autre: 2.5, ecart: 5.5 }, an: null } } }), t = E.tous(x);
  voir(`${a.id} : dix-huit cases`, E.RANGS(x).flatMap(([, , l]) => l).every((k) => E.cas(x, k)), E.RANGS(x).flatMap(([, , l]) => l).filter((k) => !E.cas(x, k)).join()); voir(`${a.id} : un parlant`, t.some((y) => y.cle === E.parlant(x)));
  for (const { cle } of t) {
    const e = E.expliquer(x, cle), c = E.cas(x, cle), ou = `${a.id} ${cle}`; if (!voir(ou, e, 'rien')) continue; if (process.argv[2] === 'phrases') console.log(`\n### ${typo(e.question)}\n  ${a.n} : ${e.nom}, ${typo(e.valeur)} (${typo(c.sous || '')} ; ${e.mot})\n  ${e.pourquoi.map(typo).join('\n  ')}\n  LIRE ${typo(e.lire)}\n  PIÈGE ${typo(e.piege)}\n  ${e.mesure ? `MESURE ${e.cas} : ${e.mesure.p} contre ${e.mesure.o}. ${e.mesure.dit}` : e.note || 'pas de mesure'}\n  ALERTES ${e.alertes.map((y) => `${a.n} à ${M ? x.px(y.v) : ''} (${y.dit})`).join(' ; ') || 'aucune'}`);
    voir(`${ou} : une question`, / \?$/.test(e.question) && !faux.test(e.question), e.question); phrases.add(e.question); voir(`${ou} : une valeur courte`, e.valeur.length <= 11 && !faux.test(e.valeur), e.valeur); voir(`${ou} : une petite ligne courte`, (c.sous || '').length <= 15, c.sous); e.pourquoi.forEach((p) => lire(`${ou} pourquoi`, p)); lire(`${ou} lire`, e.lire); lire(`${ou} piège`, e.piege); if (e.note) lire(`${ou} note`, e.note); if (e.mesure) { lire(`${ou} mesure`, e.mesure.dit); voir(`${ou} cas`, /^(Après|Avec|À|Au) /.test(e.cas), e.cas); }
    for (const y of e.alertes) voir(`${ou} : alerte à un vrai prix`, y.v > 0 && Math.abs(y.v / a.prix - 1) < .8 && y.dit.length < 40, `${y.v} ${y.dit}`);
    const d = e.dessin; if (d) { const T = d.T || x.S, fin = d.a ?? T.n - 1; voir(`${ou} : un dessin`, d.de >= 0 && d.de < fin && fin < T.n, `${d.de} à ${fin} sur ${T.n}`); for (const q of d.courbes || []) voir(`${ou} : une courbe de la bonne longueur`, q.v.length === T.n && q.v.slice(d.de, fin + 1).some((v) => v !== null)); for (const p of d.points || []) voir(`${ou} : un point sur le dessin`, p.i >= d.de && p.i <= fin && Number.isFinite(p.v), JSON.stringify(p)); } else voir(`${ou} : un tableau à la place`, e.face?.l.length);
  }
}
// les prix que Nord annonce sont les bons : on ajoute la clôture dite, et l'on refait le calcul
for (const a of ACTIFS) {
  const x = E.lecteur(a), S = x.S, k = x.k, avec = (p) => ({ n: k + 2, c: [...S.c.slice(0, k + 1), p], h: [...S.h.slice(0, k + 1), p], l: [...S.l.slice(0, k + 1), p] }), der = (l) => l[l.length - 1];
  const de = (cle, dit) => E.expliquer(x, cle)?.alertes.find((y) => y.dit === dit)?.v; for (const T of [30, 70]) { const p = de('rsi', `RSI à ${T}`); if (p) voir(`${a.id} : RSI à ${T}`, Math.abs(der(M.rsi(avec(p).c)) - T) < .01, String(der(M.rsi(avec(p).c)))); }
  for (const N of [20, 50, 200]) { const p = de(`m${N}`, `sa MM${N}`); if (p) voir(`${a.id} : l’alerte sur la MM${N} porte le chiffre écrit`, Math.abs(p / der(M.moyenne(S.c, N)) - 1) < 1e-9, String(p)); } const p = de('macd', 'le MACD recroise'); if (p) voir(`${a.id} : le MACD croise`, Math.abs(der(M.macd(avec(p).c).h)) < 1e-6 * p, String(der(M.macd(avec(p).c).h)));
}
console.log(rates ? `${rates} RATÉS` : `tout est bon : ${n} phrases relues, ${phrases.size} différentes, ${ACTIFS.length} actifs`); process.exitCode = rates ? 1 : 0;
