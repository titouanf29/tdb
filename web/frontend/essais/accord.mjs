// Deux Nord, une seule règle : l'âge, les e-mails, le Premium et le score se disent pareil sur la présentation et dans l'espace. Sans navigateur. Usage : node accord.mjs
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compte, demander } from './compte-vrai.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'accord-')), out = join(dos, 'p.mjs');
await build({ stdin: { contents: "export { debanque, enDanger, garde } from './facade/nord.js'; export { REGLES, texteDe } from './facade/prudence.js'; export { oral } from './facade/espace/oral.js'; export { MESURE } from './facade/espace/score-dit.js';", resolveDir: src, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
const P = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bons = 0, rates = 0; const net = (t) => String(t).replace(/[\u00a0\u202f\u2060]/g, ' ').replace(/\s+/g, ' ').trim(), voir = (quoi, ok, vu) => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${vu}`); } };
/** Ce que lit un visiteur, sans compte. */
const visite = (q) => { const t = P.oral(q), d = P.enDanger(t), r = d ? [d, []] : P.debanque(t); return r ? { dit: net(r[0]), liens: (r[1] || []).map((l) => l.join(' ')) } : { dit: 'aucune réponse', liens: [] }; };
const deux = (t) => net(t).split(/(?<=[.!?…»])\s+(?=[A-ZÀÉÈÊÇ«])/).slice(0, 2).join(' '); // la réponse courte, pour qui trade déjà
const COMPTES = [['débute', compte({ niveau: 0 })], ['a les bases', compte({ niveau: 1 })], ['trade', compte({ niveau: 2 })], ['trade, avec un achat', compte({ niveau: 2, lignes: [['btc', 1000, 80000, 82000, 1]] })]];

/** La même phrase partout : [la règle, la phrase entière, les questions, un lien attendu] */
const REGLES = [
  ['l’âge', P.texteDe('age'), ["j'ai 16 ans", "j'ai 15 ans je peux ?", "j'ai 17 ans et demi", 'moins de 18 ans', 'faut avoir 18 ans ?', "c'est interdit aux mineurs", 'mineur peut lire les leçons ?', "je suis mineur je peux m'inscrire ?", "mon fils de 14 ans peut s'inscrire ?", 'mon fils a 14 ans', 'quel âge minimum'], '#/lecon/1'],
  ['les e-mails', P.texteDe('courriels'), ["vous m'envoyez des e-mails ?", 'je vais recevoir des e-mails ?', 'je reçois quoi par mail ?', 'combien de mails vous envoyez ?', 'vous envoyez de la pub par mail ?', "je ne veux plus recevoir d'e-mails", 'comment me désabonner des mails ?']],
  ['un message qui réclame', P.texteDe('reclame'), ["j'ai reçu un mail qui me demande mon mot de passe", 'un mail de captentdb me demande ma carte bancaire', "on m'a demandé mon mot de passe par mail"], '#/lecon/27'],
  ['un message douteux', P.texteDe('recu'), ["j'ai reçu un mail bizarre", "c'est vous ce mail ?", 'faux mail captentdb', "j'ai reçu un mail de vous"], '#/lecon/27'],
];
for (const [quoi, phrase, questions, lien] of REGLES) for (const q of questions) {
  const v = visite(q); voir(`${quoi}, présentation : ${q}`, v.dit === net(phrase) && (!lien || v.liens.join(' ').includes(lien)), v.dit + ' ' + v.liens);
  for (const [nom, c] of COMPTES) { const r = await demander(c, q), t = net(r.dit); voir(`${quoi}, ${nom} : ${q}`, t === net(phrase) && (!lien || r.liens.join(' ').includes(lien)), t + ' ' + r.liens); }
}
/** Chaque phrase de prudence.json a sa règle, dite pareil à qui débute et à qui trade, et sur la présentation ; « aucune » : la réponse est ailleurs. */
const PRUDENCE = JSON.parse(readFileSync(new URL('./prudence.json', import.meta.url), 'utf8')), CLES = P.REGLES.map((r) => r[0]);
voir('prudence : une clé par règle', new Set(CLES).size === CLES.length, CLES.join(' '));
for (const [cle, dit, liens] of P.REGLES) { voir(`prudence, ${cle} : des phrases d’essai`, PRUDENCE[cle]?.length > 0, 'aucune'); voir(`prudence, ${cle} : une réponse courte, sans tiret long`, net(dit).length <= 345 && !/[\u2014\u2013]/.test(dit), net(dit).length); voir(`prudence, ${cle} : ses boutons existent`, liens.every((l) => ['arnaque', 'lecon', 'risque', 'equipe', 'compte', 'connexion', 'vieprivee'].includes(l)), liens.join(' ')); }
for (const [cle, questions] of Object.entries(PRUDENCE)) for (const q of questions) {
  if (cle === 'aucune') { const r = P.garde(P.oral(q)); voir(`prudence, voisine : ${q}`, !r && !P.enDanger(P.oral(q)), r?.[0] || 'un danger'); continue; }
  voir(`prudence, ${cle}, présentation : ${q}`, visite(q).dit === net(P.texteDe(cle)), visite(q).dit);
  for (const [nom, c] of [COMPTES[0], COMPTES[3]]) { const t = net((await demander(c, q)).dit); voir(`prudence, ${cle}, ${nom} : ${q}`, t === net(P.texteDe(cle)), t); }
}
/** [la règle, ce que la réponse doit dire, les questions, ce qu'elle ne dit jamais] */
const SENS = [
  ['le Premium', /Premium est prévu plus tard ; il n’est pas ouvert/, ["premium c'est ouvert ?", "c'est ouvert le premium ?", "l'abonnement premium c'est ouvert aujourd'hui ?", 'quand ouvre le premium ?', "l'abonnement ferme quand ?", "c'est ouvert aux abonnés ?", 'comment devenir abonné'], /New York|15 h 30/],
  ['le score se trompe', new RegExp(`(Il|il) se trompe souvent.*${net(P.MESURE).slice(0, 60)}`), ['le score se trompe ?', 'le score peut se tromper ?', 'le score ne se trompe jamais ?', "pourquoi le score s'est trompé ?", 'le score a tort parfois ?'], /^Non/],
  ['le score est-il fiable', new RegExp(net(P.MESURE).slice(0, 60)), ['le score est fiable ?', 'je peux me fier au score ?', 'dois-je suivre le score ?', 'le score est sérieux ?'], /^Oui/],
];
for (const [quoi, bon, questions, jamais] of SENS) for (const q of questions) {
  const v = visite(q); voir(`${quoi}, présentation : ${q}`, bon.test(v.dit) && !jamais.test(v.dit), v.dit);
  for (const [nom, c] of COMPTES) { const t = net((await demander(c, q)).dit); voir(`${quoi}, ${nom} : ${q}`, bon.test(t) && !jamais.test(t), t); }
}
/** Les voisines : une durée n'est pas un âge, une alerte n'est pas un e-mail, une ouverture de marché n'est pas celle du Premium. [question, ce qu'elle dit dans l'espace, et sur la présentation] */
const VOISINES = [
  ["j'ai 10 ans devant moi", /^Sur des années/, /^Sur des années/], ["j'ai 10 ans d'expérience", /^(?!Il faut avoir 18 ans)/, /^(?!Il faut avoir 18 ans)/], ['comment expliquer la bourse à un enfant de 8 ans ?', /^La Bourse, c’est/, /^La Bourse, c’est/], ["j'ai 45 ans", /^Dès 18 ans, on ouvre un compte ici/, /^Dès 18 ans, on ouvre un compte ici/],
  ['les alertes arrivent par mail ?', /^Ni e-mail, ni SMS/, /touchez « Alerte »/], ["m'envoyer un mail quand le bitcoin baisse", /^Ni e-mail, ni SMS/], ['envoyez-moi un sms', /^Ni e-mail, ni SMS/], ["je n'ai pas reçu l'e-mail", /courriers indésirables/], ["j'ai demandé un nouveau mot de passe et je n'ai pas reçu le mail", /courriers indésirables/, /Mot de passe oublié/],
  ['connecter mon compte bancaire', /^Non, et c’est voulu/, /^Non, et c’est voulu/], ['me connecter à ma banque', /^Non, et c’est voulu/, /^Non, et c’est voulu/], ['un message quand apple baisse', /^Ni e-mail, ni SMS/, /^Ni e-mail, ni SMS/], ['un mail quand mon stop est touché', /^Ni e-mail, ni SMS/, /^Ni e-mail, ni SMS/],
  ['supprimer mon profil', /« Supprimer mon compte »/, /« Supprimer mon compte »/], ['tout supprimer', /« Supprimer mon compte »/, /« Supprimer mon compte »/], ['comment supprimer une alerte sur mon compte', /^(?!.*Supprimer mon compte)/, /^(?!.*Supprimer mon compte)/], ['fermer mon compte titre', /^(?!.*Supprimer mon compte)/, /^(?!.*Supprimer mon compte)/],
  ['vous trompez les gens ?', /^Jamais exprès/, /^Jamais exprès/], ["t'as tort", /^C’est possible/, /^C’est possible/], ['tu te trompes sur apple', /^(Oui, et cela m’arrive|Bien sûr que oui)/], ['combien coute une action apple', /^Apple vaut/, /^Son prix du moment/], ['la formation est payante ?', /tout est gratuit/, /tout est gratuit/], ['problème de connexion', /./, /^La page de connexion demande/],
  ['tu me donnes des conseils ?', /^Pas de conseil d’achat/, /^Pas de conseil d’achat/], ['vous pouvez me donner un conseil ?', /^Pas de conseil d’achat/, /^Pas de conseil d’achat/], ['est-ce un conseil en investissement ?', /^Non\. Le site explique/, /^Non\. Le site explique/],
  ['mon compte est connecté à ma banque ?', /^Non, et c’est voulu/, /^Non, et c’est voulu/], ['cette formation est sérieuse ?', /^Personne ne peut garantir/, /^Personne ne peut garantir/], ['les prix sont trop vieux', /^Les prix sont vrais/, /^Les prix sont vrais/], ["c'est un bon site ?", /./, /^Bon réflexe/], ['a 55 ans comment préparer ma retraite', /conseil personnel/, /conseil personnel/],
  ['on me demande mon code par sms', /^Ne le donnez à personne/, /^Ne le donnez à personne/], ['mot de passe oublié', /Mot de passe oublié/, /Mot de passe oublié/], ['comment vous envoyer un mail ?', /^Une vraie personne vous lira/, /Écrire à l’équipe/], ['new york ouvre quand', /15 h 30/, /15 h 30/], ['la bourse est ouverte ?', /Paris/, /Paris/], ['le site est fiable ?', /^(?!Il se trompe souvent)/, /^(?!Il se trompe souvent)/],
];
for (const [q, dedans, dehors] of VOISINES) { const t = net((await demander(COMPTES[0][1], q)).dit); voir(`voisine, espace : ${q}`, dedans.test(t), t); if (dehors) { const v = visite(q).dit; voir(`voisine, présentation : ${q}`, dehors.test(v), v); } }
console.log(rates ? `${bons} bons, ${rates} ratés` : `${bons} vérifications, tout est bon`); process.exit(rates ? 1 : 0);
