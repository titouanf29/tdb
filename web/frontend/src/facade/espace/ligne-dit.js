// Les questions sur ses lignes, une par une : « si je vends Apple ? », « à quel prix j'ai acheté ? », « quelle ligne n'a pas de stop ? », « mon objectif est loin ? ».
// Nord y répond avec les chiffres du compte, jamais avec une définition. Même forme que FAITS, qui les lit en premier (tournures.js) : [regex, (c, q) => [texte, liens] ou null], q sans accents ni majuscules.
import { actif, euros, signe, total, valeur, poids, quantite, gain, dIci } from './compte.js';
import { prixDe } from '../mondes.js';
import { nb } from './nombres.js';
import { epure, brut } from './simple.js';
import { bas, chez, sur } from './reperes.js';
import { quantieme } from './heures.js';
import { symboleDe } from '../donnees/symboles.js';
import { nommeActif, rienAVendre } from './guide.js';
import { actifsNommes } from './ordres.js';
import { selon, enListe, somme, lignesDe, enVendant, avecFrais, voir, lec, ACTIFS, CHOISIR } from './argent-dit.js';

const maj = (t) => t[0].toUpperCase() + t.slice(1), pc = (v) => `${nb(Math.abs(v), 1)} %`, aPlat = (t) => ` ${String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `, court = (p) => p.sens === 'SHORT';
/** L'actif que la phrase nomme : un nom connu, ou celui d'une de ses lignes (« Toyota », « AAPL »). */
const nomme = (c, q) => nommeActif(q) || c.positions.map((p) => actif(p.id)).find((a) => [a.n, a.n.split(' ')[0], symboleDe(a.id).replace(/[.=^-].*$/, '')].some((n) => n && n.length > 2 && aPlat(q).includes(aPlat(n)))) || null;
/** Ses lignes sur cet actif, ou toutes. null : la question n'est pas pour elles ; un actif qu'il n'a pas se dit. */
const siennes = (c, a) => (a ? c.positions.filter((p) => p.id === a.id) : c.positions), pasDe = (a, c) => [`Vous n’avez pas de ligne ${sur(a)} en ce moment.`, [voir(a), c.positions.length ? ACTIFS : CHOISIR]];
/** Rien d'acheté : on le dit, au lieu de répondre à côté. */
const vide = (c, suite) => [`${brut(c) ? 'Aucune ligne ouverte' : 'Vous n’avez rien acheté pour l’instant'}${suite}`, [CHOISIR]];
const ecart = (p, v) => { const x = actif(p.id).prix; return x === null ? null : (v / x - 1) * 100; }, enTexte = (l) => (l.length > 5 ? `${l.slice(0, 4).join(', ')} et ${l.length - 4} autres, dans « Vos actifs »` : enListe(l));

/* ---------- « si je vends… » ---------- */
const PARTS = [[/\b(?:la )?moitie\b|\b50 ?%/, .5, 'la moitié'], [/\b(?:les )?(?:trois|3) quarts\b|\b75 ?%/, .75, 'les trois quarts'], [/\b(?:un |le )?quart\b|\b25 ?%/, .25, 'un quart']];
const VIDES = /\b(?:maintenant|tout de suite|aujourd'hui|en ce moment|au prix (?:actuel|du moment)|toute?s?|tous|mes|mon|ma|la|les?|une?|de|du|des|sur|actions?|positions?|lignes?|actifs?|parts?|titres?|achats?|combien|est-ce que|je|j'ai|j'aurai|il|me|recupere|recois|touche|gagne|perds|fait|donne|quoi|se passe|ca|100 ?%)(?![\w'-])/g, AUTRE = /^(?:et|que|qu\w*|ou|avant|apres|pertes?|gains?|impots?|taxes?|pai\w*|pay\w*|declar\w*|frais|parce|car|trop|tot|tard|demain|ce|soir|rachet\w*|remont\w*|mont\w*|baiss\w*|risque|comment|pourquoi|decouvert|short\w*|alors|puis|sans|avec|pas|plus|jamais)$/;
const SI_JE_VENDS = /^(?:(?:et|ok|bon|du coup|alors|donc|combien|ca|fait|donne|je|recupere|touche|gagne|perds|il|se|passe|quoi|qu'est-ce|qui|que|passe-t-il) )*(?:si|quand) (?:je|on) (?:re)?vend(?:s|ais)?\b(.*)$/;

const SORTIE = '(?:stops?|objectifs?|sorties|take ?profits?|tp|sl|cibles?)', laquelle = (mot) => (/^(?:stops?|sl)$/.test(mot) ? 'stop' : 'but'), NOM = { stop: 'stop', but: 'objectif' };
/** « Apple à 270,00 $ (5,3 % plus bas) », du plus proche au plus loin. */
function leurs(c, cle) {
  const L = c.positions.filter(dIci), S = L.filter((p) => p[cle]).map((p) => ({ a: actif(p.id), v: p[cle], e: ecart(p, p[cle]) })).sort((x, y) => Math.abs(x.e ?? 1e9) - Math.abs(y.e ?? 1e9)), sans = L.filter((p) => !p[cle]).map((p) => bas(actif(p.id))), n = NOM[cle];
  if (!S.length) return cle === 'stop' ? `Aucun stop n’est posé : rien ne ferme ${L.length > 1 ? 'vos lignes toutes seules' : 'votre ligne toute seule'}.` : 'Aucun objectif n’est posé.';
  const dit = S.map((s) => `${bas(s.a)} à ${prixDe(s.a, s.v)}${s.e === null ? '' : ` (${pc(s.e)} plus ${s.e < 0 ? 'bas' : 'haut'})`}`);
  return `${S.length > 1 ? `Vos ${n}s, du plus proche au plus loin` : `Votre ${n}`} : ${enTexte(dit)}.${sans.length ? ` ${maj(enTexte(sans))} n’${sans.length > 1 ? 'en ont' : 'en a'} pas.` : ''}`;
}

export const LIGNES = [
  // « et si ça remonte après ? » : on ne vend pas au plus haut à chaque fois
  [/\b(?:si|quand) (?:je|on) (?:re)?vend(?:s|ais)?\b.*\b(?:remont\w*|repart\w*|monte (?:encore|apres|quand meme)|continue (?:de |a )?monter|ca (?:re)?monte)\b/, (c, q) => (/\d|\b(?:decouvert|short\w*|pourquoi)\b/.test(q) ? null : [selon(c, 'Alors cette hausse-là se fera sans vous, et c’est normal : personne ne vend au plus haut à chaque fois. Vous pouvez aussi n’en vendre que la moitié, et garder le reste.', 'Alors cette hausse se fera sans vous : personne ne vend au plus haut à chaque fois. Vendre une moitié et garder l’autre, avec son stop, évite de tout jouer sur un seul prix.', 'Alors elle se fera sans vous. Une sortie en deux fois, ou un stop suiveur tenu à la main, évite de tout jouer sur un seul prix.'), [lec(7), ACTIFS]])],
  // « si je vends Apple », « si je vends la moitié du bitcoin » : ce qui revient, frais payés
  [SI_JE_VENDS, (c, q) => {
    let t = q.match(SI_JE_VENDS)[1].replace(/[?!.,;:]+(?= |$)/g, ' '); const plusTard = /\b(?:demain|plus tard|ce soir|la semaine prochaine|lundi|mardi|mercredi|jeudi|vendredi)\b/; if (/\bquand (?:je|on) (?:re)?vend(?:s|ais)?[ ?!.]*$/.test(q)) return null; const apres = plusTard.test(t); t = t.replace(plusTard, ' '); const part = PARTS.find(([r]) => r.test(t)); if (part) t = t.replace(part[0], ' ');
    const nu = t.replace(/\b[ld]'/g, ' ').replace(VIDES, ' ').trim().split(/\s+/).filter(Boolean), a = nomme(c, t) || (nu.length && nu.length < 4 && actifsNommes(nu.join(' '), false, true).actifs[0]) || null; if (a ? nu.length > 3 || nu.some((x) => AUTRE.test(x)) : nu.length) return null;
    const L = lignesDe(c, a); if (L.length) { const r = enVendant(c, L, part?.[1], part?.[2]); return apres ? [`Le prix aura bougé d’ici là : personne ne peut le dire d’avance. ${brut(c) ? 'Au prix du moment : ' : 'Au prix du moment, voici le compte. '}${brut(c) ? r[0][0].toLowerCase() + r[0].slice(1) : r[0]}`, r[1]] : r; } return siennes(c, a).length ? null : c.positions.length ? pasDe(a, c) : [rienAVendre(c), [CHOISIR]];
  }],
  // « mes stops », « où est mon objectif ? »
  [new RegExp(`^(?:(?:montre|donne|affiche|liste|dis|rappelle)[ -]?(?:moi )?|ou (?:sont|est|en sont) |quels? (?:sont|est) |c'est quoi |(?:je veux )?voir |a (?:combien|quels? prix) (?:sont|est) )?(?:tous |toutes )?(?:mes|mon) ${SORTIE}(?: (?:et|ou) (?:mes |mon )?${SORTIE})?(?: (?:est|sont) (?:a combien|ou|a quels? prix))?[ ?!.]*$`), (c, q) => {
    const L = c.positions.filter(dIci); if (!L.length) return null; const mots = q.match(new RegExp(`\\b${SORTIE}\\b`, 'g')), cles = /^sorties$/.test(mots[0]) || mots.length > 1 ? ['stop', 'but'] : [laquelle(mots[0])], deja = L.find((p) => p[cles[0]]), un = actif((deja || L[0]).id);
    return [`${cles.map((k) => leurs(c, k)).join(' ')} ${brut(c) ? `${deja ? 'Changer' : 'En poser un'} : « ${NOM[cles[0]]} ${un.n.toLowerCase()} », puis un prix.` : `Pour en ${deja ? 'changer' : 'poser'} un, écrivez-moi « ${NOM[cles[0]]} ${un.n.toLowerCase()} », puis un prix.`}`, [ACTIFS, ...(epure(c) ? [lec(7)] : [])]];
  }],
  // « quelle ligne n'a pas de stop ? », « j'ai oublié un stop ? »
  [/\b(?:quel(?:le)?s?|laquelle|lesquell?es?|combien (?:de|d'))\b.{0,40}\b(?:sans|pas|aucun)\b.{0,12}\bstops?\b|\b(?:mes|toutes mes|tous mes) (?:lignes?|positions?|actifs?|achats?|trades?|actions?)\b.{0,16}\b(?:ont|sont)\b.{0,22}\bstops?\b|^(?:est-ce que )?(?:j'ai (?:oublie|mis)|il (?:me )?manque)\b.{0,20}\bstops?\b.{0,12}$/, (c, q) => {
    if (/\d|\b(?:acheter|trader|jouer|faut|dois|risques?|dangereu\w*|pourquoi|comment|ou|suiveurs?)\b/.test(q)) return null; if (!c.positions.length) return vide(c, '. Le stop se choisit au moment d’acheter, et se change ensuite.'); const L = c.positions.filter(dIci), S = L.filter((p) => !p.stop), a = S.length === 1 ? actif(S[0].id) : null;
    const partout = /\b(?:toutes?|tous|partout|ont)\b/.test(q) && !/\b(?:quel\w*|laquelle|lesquel\w*|combien)\b/.test(q), oublie = /\b(?:oublie|manque)\b/.test(q); if (!L.length) return null;
    if (!S.length) return [`${partout ? 'Oui' : oublie ? 'Non' : 'Aucune'} : ${L.length > 1 ? 'chaque ligne a son stop' : 'votre ligne a son stop'}.`, [ACTIFS]]; const jeu = somme(S, (p) => valeur(p)), noms = S.map((p) => bas(actif(p.id))), liste = enTexte(noms);
    return [`${partout ? `Non. ${maj(liste)} n’${S.length > 1 ? 'en ont' : 'en a'} pas` : oublie ? `Oui, ${enTexte(S.map((p) => sur(actif(p.id))))}` : maj(liste)}. ${selon(c, `Rien n’y coupe la perte : ${euros(jeu)} sont en jeu${S.length > 1 ? ', en tout' : ''}. Pour en poser un, écrivez-moi « stop ${(a || actif(S[0].id)).n.toLowerCase()} », puis un prix.`, `Rien n’y coupe la perte : ${euros(jeu)} en jeu. Pour en poser un : « stop ${(a || actif(S[0].id)).n.toLowerCase()} », puis un prix.`)}`, [a ? voir(a) : ACTIFS, lec(7)]];
  }],
  // « combien il manque pour mon objectif ? », « mon stop est loin ? »
  [new RegExp(`\\b(?:loin|proches?|pres|distance|(?:manque|reste)(?:-t-il)?|encore combien|combien (?:avant|jusqu'a|pour (?:atteindre|toucher)))\\b.*\\b(?:mon|mes|le|du|au|l')[ ]?${SORTIE}\\b|\\b(?:mon|mes) ${SORTIE}\\b.*\\b(?:loin|proches?|pres|distance|manque|reste|atteints?|touches?)\\b`), (c, q) => {
    if (/\d|\b(?:mettre|mets|poser|placer|pose|faut|dois|devrais|choisir|trop|assez|pourquoi|comment|perds?|perte|gagne|si|quand|c'est quoi|suiveurs?)\b/.test(q)) return null; const a = nomme(c, q), cle = laquelle(q.match(new RegExp(`\\b${SORTIE}\\b`))[0]), L = lignesDe(c, a), n = NOM[cle];
    if (!L.length) return !/\b(?:mon|mes)\b/.test(q) ? null : !c.positions.length ? vide(c, ' : ni stop, ni objectif à surveiller.') : a && !siennes(c, a).length ? pasDe(a, c) : null; const S = L.filter((p) => p[cle] && ecart(p, p[cle]) !== null).sort((x, y) => Math.abs(ecart(x, x[cle])) - Math.abs(ecart(y, y[cle])));
    if (!S.length) return [`Vous n’avez pas ${cle === 'stop' ? 'de stop' : 'd’objectif'}${a ? ` ${sur(a)}` : ''}. Pour en poser un, écrivez-moi « ${n} ${actif(L[0].id).n.toLowerCase()} », puis un prix.`, [a ? voir(a) : ACTIFS, lec(7)]];
    if (S.length > 1) return [leurs(c, cle), [ACTIFS]]; const p = S[0], x = actif(p.id), e = ecart(p, p[cle]), bouge = e < 0 ? 'baisse' : 'monte';
    return [cle === 'stop' ? `Votre stop ${sur(x)} est à ${prixDe(x, p.stop)}, et le prix à ${prixDe(x)} : il faudrait qu’il ${bouge} de ${pc(e)} pour le toucher.` : `Votre objectif ${sur(x)} est à ${prixDe(x, p.but)}, et le prix à ${prixDe(x)} : il faut qu’il ${bouge} encore de ${pc(e)}.`, [voir(x), ACTIFS]];
  }],
  // « à quel prix j'ai acheté Apple ? »
  [/\b(?:a quel prix|a combien|quel (?:est |etait )?(?:le |mon )?prix)\b.{0,24}\b(?:j'ai (?:achete|paye|pris|eu)|je (?:l'ai|les ai|suis) (?:achete|paye|r?entre)\w*)\b|\bj'ai (?:achete|paye|pris) .{0,30}\b(?:a combien|a quel prix)\b|\bmon (?:prix|cours) (?:d'(?:achat|entree)|de revient|moyen)\b|\bmon (?:pru|point d'entree|entree)\b|\bje suis r?entree? .{0,20}\b(?:a combien|a quel prix)\b/, (c, q) => {
    if (/\d|\b(?:j'aurais|faut|dois|devrais|ideal|meilleur\w*|calcul\w*|comment|c'est quoi|veut dire|pourquoi|baisser|rates?)\b/.test(q)) return null; const a = nomme(c, q), L = siennes(c, a); if (!L.length) return a ? pasDe(a, c) : vide(c, ' : pas encore de prix d’achat.');
    if (L.length > 1) return [`${enTexte(L.map((p) => `${bas(actif(p.id))} à ${prixDe(actif(p.id), p.px)}`)).replace(/^./, (l) => l.toUpperCase())}.`, [ACTIFS]]; const p = L[0], x = actif(p.id), e = x.prix === null ? null : (x.prix / p.px - 1) * 100, moyen = p.dernier ? ' en moyenne' : '', vendu = court(p) ? (brut(c) ? 'vendu à découvert à ' : 'Vendu à découvert à ') : brut(c) ? '' : 'À ', va = e === null ? '' : Math.abs(e) < .05 ? 'Il n’a pas bougé depuis.' : `Il a ${e < 0 ? 'baissé' : 'monté'} de ${pc(e)} depuis.`;
    return [brut(c) ? `${maj(bas(x))} : ${vendu}${prixDe(x, p.px)}${moyen}${e === null ? '' : `, cours ${prixDe(x)}, ${signe(e, 1).replace(/\s?€/, ' %')}`}.` : `${vendu}${prixDe(x, p.px)}${moyen}. ${e === null ? '' : `Le prix ${chez(x)} est maintenant de ${prixDe(x)}. ${va}`}`.trim(), [voir(x), ACTIFS]];
  }],
  // « j'ai combien d'actions Apple ? »
  [/\bcombien (?:de |d')?(?:titres?|actions?|parts?|unites?|onces?|barils?|cryptos?|jetons?|[\w-]+)?.{0,24}\b(?:j'ai|ai-je|je (?:possede|detiens)|j'en ai)\b|\b(?:j'ai|je (?:possede|detiens)) combien (?:de |d')/, (c, q) => {
    if (/\d|\b(?:argent|sous|gagne\w*|perdu\w*|fait|trades?|lecons?|alertes?|points?|badges?|peux|pourrais|investi\w*|mis|mise|place|frais|paye\w*|depense\w*|achete|droit|questions?|temps|fois|jours?|ventes?|vendu\w*|positions?|lignes?|achats?|stops?)\b/.test(q)) return null; const a = nomme(c, q); if (!a) return null;
    const L = siennes(c, a); if (!L.length) return pasDe(a, c); if (L.length > 1 || !dIci(L[0])) return null; const n = quantite(L[0]), v = euros(valeur(L[0])); if (court(L[0])) return [`${maj(n)}. Pour refermer au prix du moment, il faudrait en racheter pour ${euros(Math.abs(poids(L[0])))}.`, [voir(a), ACTIFS]]; return [/engagés/.test(n) ? `${n} ${sur(a)}, soit ${v} au prix du moment.` : selon(c, `Vous en avez ${n}. Au prix du moment, cela fait ${v}.`, `${n}, soit ${v} au prix du moment.`), [voir(a), ACTIFS]];
  }],
  // « depuis quand j'ai Nvidia ? »
  [/^(?:(?:et|dis[ -]moi|je l'ai) )?(?:depuis (?:quand|combien de temps)|quand (?:est-ce que )?|ca fait combien de temps que|quel jour|a quelle date) ?(?:est-ce que )?(?:j'ai|ai-je|je (?:suis (?:sur|dans)|possede|detiens))\b.{0,40}$|^j'ai (?:achete|pris) .{1,24} (?:quand|quel jour|a quelle date)[ ?]*$/, (c, q) => {
    if (/\d|\b(?:un compte|mon compte|inscrit\w*|commence|vendu\w*|perdu\w*|gagne\w*|lu|fini|alerte|baisse|monte|toujours)\b/.test(q)) return null; const a = nomme(c, q), L = siennes(c, a); if (a && !L.length) return pasDe(a, c); if (L.length !== 1 || !L[0].depuis) return null;
    const t = Date.parse(L[0].depuis), n = Math.round(quantieme(Date.now()) - quantieme(t)), le = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', ...(n > 300 ? { year: 'numeric' } : {}) }).format(t).replace(/^1 (?=\D)/, '1er '), x = actif(L[0].id);
    return [`${n < 1 ? 'Depuis aujourd’hui' : n === 1 ? 'Depuis hier' : `Depuis le ${le}, soit ${n} jours`}${a ? '' : `, ${sur(x)}`}. ${brut(c) ? `${signe(gain(L[0]))}.` : `Vous êtes à ${signe(gain(L[0]))}${avecFrais(L[0]) ? ', frais compris' : ''}.`}`, [voir(x), ACTIFS]];
  }],
  // « Apple pèse combien ? », « ma plus grosse ligne ? »
  [/\b(?:quel(?:le)?|c'est quoi) (?:est )?(?:le |la )?(?:poids|part|pourcentage)\b.{0,40}|\b(?:pese|represente)\b|\bma plus (?:grosse|grande) (?:ligne|position)\b/, (c, q) => {
    if (/\d|\b(?:capitalisation|en bourse|milliards?|milliers|tonnes?|kilos?|vaut|marche|pourquoi|mettre|dois|faut|max\w*|ideale?|raisonnable)\b|\bdans (?!(?:mon|mes|le|tout) (?:compte|portefeuille|total|actifs|lignes))/.test(q)) return null; const a = nomme(c, q), grosse = /\bplus (?:grosse|grande)\b/.test(q); if (!a && !grosse) return null; if (grosse && !c.positions.length) return vide(c, '.');
    const L = grosse ? [...c.positions].sort((x, y) => Math.abs(poids(y)) - Math.abs(poids(x))).slice(0, 1) : siennes(c, a); if (!L.length) return /\b(?:compte|portefeuille|mon|mes|ma)\b/.test(q) ? pasDe(a, c) : null; const v = somme(L, (p) => Math.abs(poids(p))), x = actif(L[0].id);
    return [`${maj(bas(x))} pèse ${pc(v / total(c) * 100)} de votre compte : ${euros(v)} sur ${euros(total(c))}.${epure(c) && c.positions.length > 1 ? ' Plus une ligne pèse lourd, plus son prix fait bouger tout le compte.' : ''}`, [voir(x), lec(19)]];
  }],
  // « quelle est mon exposition ? »
  [/\bmon expo(?:sition)?\b|\b(?:je suis|suis-je) expose?e?s? (?:a |de )?(?:combien|quel\w*|hauteur)|\bexpose?e? a combien\b/, (c, q) => {
    if (!c.positions.length) return [`${/\bmon expo/.test(q) ? 'Aucune' : 'À rien'} pour l’instant : vos ${euros(total(c))} sont disponibles, et ne bougent pas avec les marchés.`, [CHOISIR]]; const P = c.positions.map((p) => ({ a: actif(p.id), v: poids(p) })).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)), T = total(c), brute = somme(P, (x) => Math.abs(x.v)), nette = somme(P, (x) => x.v), part = (v) => pc(v / T * 100);
    const eux = P.length > 1 ? ` : ${enTexte(P.map((x) => `${bas(x.a)} ${part(x.v)}`))}` : ''; return [`${selon(c, `${euros(brute)} bougent avec les marchés, soit ${part(brute)} de votre compte`, `${euros(brute)}, soit ${part(brute)} de votre compte`)}${eux}.${Math.abs(brute - Math.abs(nette)) > .01 ? ` Une fois les ventes à découvert retirées, ${euros(nette)}.` : ''}${epure(c) && Math.abs(brute + c.especes - T) < 1 ? ` Le reste, ${euros(c.especes)}, ne bouge pas.` : ''}`, [ACTIFS, lec(19)]];
  }],
  // « laquelle je vends ? » : il ne choisit pas, il montre ce qui se voit
  [/^(?:(?:et|alors|bon|du coup|sinon) )*(?:laquelle|lesquell?es?|quel(?:le)?s? (?:lignes?|positions?|actions?|actifs?|achats?|trades?))\b.{0,24}\b(?:vend(?:re|s)|couper?|coupe|fermer?|garder?|lacher?|alleger?|sortir)\b(?: (?:en premier|d'abord|maintenant|aujourd'hui|en priorite))?[ ?!.]*$/, (c, q) => {
    if (/\d|\b(?:decouvert|short\w*|alerte)\b/.test(q)) return null; const L = lignesDe(c, null); if (!L.length) return c.positions.length ? null : [rienAVendre(c), [CHOISIR]]; const G = [...L].sort((x, y) => gain(x) - gain(y)), bout = G[0], haut = G[G.length - 1], nus = L.filter((p) => !p.stop).map((p) => bas(actif(p.id)));
    const vu = [gain(bout) < -.005 && `${bas(actif(bout.id))} perd${L.length > 1 ? ' le plus' : ''}, ${signe(gain(bout))}`, haut !== bout && gain(haut) > .005 && `${bas(actif(haut.id))} gagne le plus, ${signe(gain(haut))}`].filter(Boolean).join(' ; ');
    return [`Je ne choisis pas à votre place.${vu ? ` Ce que je vois : ${vu}.` : ''}${nus.length ? ` ${maj(enTexte(nus))} n’${nus.length > 1 ? 'ont' : 'a'} pas de stop.` : ''} ${selon(c, 'Pour chacune, demandez-vous si la raison de l’achat tient encore.', 'Pour chacune : la raison de l’achat tient-elle encore ?', 'La raison d’entrée tient-elle encore ?')}`, [ACTIFS, lec(24)]];
  }],
  // « je devrais mettre un stop sur le bitcoin ? »
  [/\b(?:dois|devrais|faut(?:-il)?|faudrait|vaut mieux|utile|obligatoire|besoin|oblige)\b.*\bstops?\b/, (c, q) => {
    if (/\d|\b(?:ou|a combien|a quel|quel|comment|pourquoi|distance|bouger|deplacer|changer|enlever|retirer|suiveurs?|combien)\b/.test(q)) return null; const a = nomme(c, q), L = lignesDe(c, a); if (!a || L.length !== 1) return null; const p = L[0], e = p.stop ? ecart(p, p.stop) : null;
    if (p.stop) return [`Vous en avez déjà un ${sur(a)} : ${prixDe(a, p.stop)}${e === null ? '' : `, ${pc(e)} ${e < 0 ? 'sous' : 'au-dessus du'} ${e < 0 ? 'le ' : ''}prix`}.`, [voir(a), lec(7)]];
    return [`C’est vous qui décidez. Ce que je vois : rien ne coupe la perte ${sur(a)}, et ${euros(valeur(p))} y sont en jeu. ${selon(c, 'Un stop se pose au prix où vous vous diriez : je me suis trompé.', 'Un stop se pose là où votre idée ne tient plus.')}`, [voir(a), lec(7)]];
  }],
];
