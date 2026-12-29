// Les questions simples sur son argent, posées comme on parle : « si ça baisse je perds tout ? », « je peux vendre maintenant ? », « je récupère combien ? », « je perds combien à mon stop ? ».
// Des visiteurs les ont écrites, marchés ouverts, et Nord répondait à côté. Même forme que FAITS, qui les lit en premier (tournures.js) : [regex, (c, q) => [texte, liens] ou null], q sans accents ni majuscules.
import { actif, euros, signe, total, valeur, vente, vendue, dIci } from './compte.js';
import { prixDe } from '../mondes.js';
import { titreDe } from '../nord.js';
import { nb } from './nombres.js';
import { epure, brut } from './simple.js';
import { bas, chez, sur } from './reperes.js';
import { ordreFerme } from './ferme.js';
import { nommeActif, rienAVendre } from './guide.js';

export const lec = (n) => [`Leçon : ${titreDe(n)}`, `#/lecon/${n}`], ACTIFS = ['Voir mes actifs', '#/accueil/actifs'], CHOISIR = ['Choisir quoi acheter', '#/accueil/acheter'], voir = (a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`];
/** Trois façons de le dire : qui débute, qui a les bases, qui trade déjà. */
export const selon = (c, debut, bases, trade = bases) => (brut(c) ? trade : epure(c) ? debut : bases), cent = (v) => Math.round(v * 100) / 100, somme = (l, f) => cent(l.reduce((s, x) => s + f(x), 0));
export const enListe = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0] || ''); const court = (p) => p.sens === 'SHORT';
/** Ce que l'on peut fermer d'ici ; un seul actif s'il est nommé. */
export const lignesDe = (c, a) => c.positions.filter((p) => dIci(p) && (!a || p.id === a.id));
/** Des frais comptés sur cette ligne ? La visite n'en compte pas, un courtier à zéro non plus : Nord n'en parle alors pas. */
export const avecFrais = (p) => (p.frais || 0) + (p.taxe || 0) + (p.fraisVente || 0) >= .005;
/** Ce que rendrait la vente de ces lignes, maintenant, frais payés : tout, ou une part (« la moitié »). */
export function enVendant(c, L, part = 1, quelle = '') {
  const seul = L.length === 1 ? actif(L[0].id) : null, dort = seul ? ordreFerme(seul, { vente: true, sec: brut(c) }) : '', V = L.map((p) => ({ p, a: actif(p.id), x: vente(p, part) })); if (V.some((v) => v.a.prix === null)) return ['Il me manque un prix. Reposez-moi la question dans un instant.', [ACTIFS]];
  const recu = somme(V, (v) => v.x.recu), g = somme(V, (v) => v.x.gain), frais = somme(V, (v) => v.x.frais + v.x.taxe), vend = L.every(court) ? 'refermant' : 'vendant', quoi = part < 1 ? `${quelle} ${seul ? chez(seul) : 'de tout'}` : seul ? bas(seul) : 'tout', bilan = Math.abs(g) < .005 ? 'ni gagné, ni perdu' : `${g < 0 ? 'perdu' : 'gagné'} ${euros(Math.abs(g))}`;
  const eux = V.length > 1 && V.length < 5 && !epure(c) ? ` ${enListe(V.map((v) => `${euros(v.x.recu)} ${sur(v.a)}`))}.` : '', S = [L.some((p) => p.stop) && 'son stop', L.some((p) => p.but) && 'son objectif'].filter(Boolean), garde = part < 1 && S.length ? ` Le reste garde ${seul ? S.join(' et ') : 'ses stops et ses objectifs'}.` : '';
  return [brut(c) ? `Net à la sortie${part < 1 ? `, ${quelle}` : ''} : ${euros(recu)}. Résultat : ${signe(g)}${frais >= .005 ? `, dont ${euros(frais)} de frais` : ''}.${eux}${garde}${dort && ` ${dort}`}` : `En ${vend} ${quoi} maintenant, vous récupérez ${euros(recu)}${frais >= .005 ? ', frais payés' : ''}. ${part < 1 ? 'Sur cette part' : 'Au total'}, vous aurez ${bilan}.${eux}${garde}${dort && ` ${dort}`}`, [seul ? voir(seul) : ACTIFS]];
}
const BAISSE = 'baiss\\w*|chut\\w*|tomb\\w*|descend\\w*|s\'effondr\\w*|plong\\w*|degringol\\w*|krach\\w*|crash\\w*', DIRECTION = 'baisses?|baisser|chutes?|chuter|hausses?|monter|remonter|descendre|descente|crise|krach';

export const ARGENT = [
  // « si le prix baisse je perds tout ? »
  [new RegExp(`\\b(?:si|quand|lorsqu\\w*)\\b.*\\b(?:${BAISSE})\\b.*\\bperd\\w*\\b|\\bperd\\w*\\b.*\\b(?:si|quand)\\b.*\\b(?:${BAISSE})\\b`), (c, q) => {
    if (/\d|\b(?:decouvert|short\w*|levier|stops?|pourquoi|comment|alors que|pas (?:re)?vend\w*|sans (?:re)?vendre|turbo|marge|cfd|toujours|encore|jamais)\b/.test(q)) return null;
    const a = nommeActif(q), L = lignesDe(c, a), p = L.length === 1 ? L[0] : null, x = p && actif(p.id), non = /\btoute?\b/.test(q);
    if (p && court(p)) return [`${sur(x).replace(/^./, (l) => l.toUpperCase())}, c’est l’inverse : vous misez sur la baisse. Vous perdez quand le prix monte.`, [voir(x), lec(15)]];
    const dix = p && x.prix !== null ? valeur(p) * .1 : 0, stop = p?.stop ? ` Et votre stop vend avant, à ${prixDe(x, p.stop)}.` : ' Un stop, lui, vend avant pour vous.';
    if (dix >= .01) return [selon(c, `${non ? 'Non. ' : ''}S’il baisse de 10 %, vous perdez environ ${euros(dix)} ${sur(x)}. Pour tout perdre, il faudrait que son prix tombe à zéro.${stop}`,
      `${non ? 'Non : sans' : 'Sans'} levier, la perte suit le prix. À −10 %, vous perdez environ ${euros(dix)} ${sur(x)}, et jamais plus que la somme placée.${stop}`, `Sans levier, la perte suit le prix : −10 %, ${euros(-dix)} ${sur(x)}. Au pire, la mise.${p.stop ? ` Stop à ${prixDe(x, p.stop)}.` : ' Pas de stop.'}`), [voir(x), lec(7)]];
    return [selon(c, `${non ? 'Non. ' : ''}Si le prix baisse de 10 %, 100 € deviennent 90 €. Pour tout perdre, il faudrait qu’il tombe à zéro : c’est rare, mais cela arrive à une entreprise ou à une petite crypto. Un stop, lui, vend avant pour vous.`,
      `${non ? 'Non : sans' : 'Sans'} levier, la perte suit le prix. À −10 %, 100 € deviennent 90 €, frais en plus, et vous ne perdez jamais plus que la somme placée. Un stop la coupe avant.`, 'Sans levier, la perte suit le prix : −10 %, 10 % de la mise, frais en plus. Au pire, toute la mise. Un stop la borne avant.'), [lec(7), ...(a ? [voir(a)] : [])]];
  }],
  // « je perds combien au stop sur apple ? » : la vente payée, comme elle le sera
  [/\bstops?\b.*\b(?:combien|perd\w*|pertes?)\b|\b(?:combien|perd\w*|pertes?)\b.*\bstops?\b/, (c, q) => {
    if (/\d|\b(?:c'est quoi|veut dire|definition|ou|mettre|mets|poser|placer|sans stops?|pas de stops?|pourquoi|grill\w*|points?|plus que|prevu\w*|garanti\w*|suiveurs?|trailing|faut|dois|distance|taille|bas|loin|parti\w*|marche)\b/.test(q)) return null;
    const a = nommeActif(q), L = lignesDe(c, a); if (!L.length) return null; const S = L.filter((p) => p.stop).map((p) => ({ p, a: actif(p.id), v: vendue(p, p.stop, c) })), sans = L.length - S.length;
    if (!S.length) return [a ? `Rien ne coupe cette perte : vous n’avez pas de stop ${sur(a)}.` : `Aucun stop n’est posé : rien ne ferme ${L.length > 1 ? 'vos lignes toutes seules' : 'votre ligne toute seule'}.`, [a ? voir(a) : ACTIFS, lec(7)]];
    const T = somme(S, (s) => s.v), part = `${nb(Math.abs(T) / total(c) * 100, 1)} % de votre compte`, vrai = epure(c) ? '' : ' Ici, un stop part à son prix ; en vrai, au premier prix disponible.', nus = sans ? ` ${sans > 1 ? `${sans} lignes n’ont` : 'Une ligne n’a'} pas de stop : rien n’y coupe la perte.` : '';
    if (S.length === 1) { const { p, a: x, v } = S[0], tout = avecFrais(p) ? ', frais compris' : ''; return [selon(c, `Si le prix ${chez(x)} ${court(p) ? 'monte' : 'descend'} à ${prixDe(x, p.stop)}, Nord ${court(p) ? 'referme' : 'vend'} pour vous. Au total, vous ${v < 0 ? 'perdez' : 'gagnez'} ${euros(Math.abs(v))}${tout} : ${part}.${nus}`,
      `Au stop, à ${prixDe(x, p.stop)}, vous ${v < 0 ? 'perdez' : 'gagnez'} ${euros(Math.abs(v))} ${sur(x)}${tout} : ${part}.${vrai}${nus}`, `${signe(v)} ${sur(x)}, au stop de ${prixDe(x, p.stop)}${tout} : ${part}.${vrai}${nus}`), [voir(x), epure(c) ? lec(7) : lec(22)]]; }
    const eux = S.length < 5 ? ` : ${enListe([...S].sort((x, y) => x.v - y.v).map((s) => `${signe(s.v)} ${sur(s.a)}`))}` : '';
    return [`${selon(c, 'Si tous vos stops étaient touchés, vous', 'Tous vos stops touchés, vous', 'Tous stops touchés, vous')} ${T < 0 ? 'perdriez' : 'gagneriez'} ${euros(Math.abs(T))}, soit ${part}${eux}.${nus}${vrai}`, [ACTIFS, epure(c) ? lec(7) : lec(22)]];
  }],
  // « je récupère combien si je vends maintenant ? », « j'ai le droit de vendre aujourd'hui ce que j'ai acheté aujourd'hui ? »
  [/\b(?:re)?vend(?:re|s|ais|rais|ant)?\b/, (c, q) => {
    if (/\d|\b(?:decouvert|short\w*|automatique\w*|toute? seule?|moitie|une partie|pourquoi|sans frais|attendre|garder|dois|devrais|faut|faudrait|conseil\w*|vaut|mieux|stop|objectif|week-?end|nuit|soir|dimanche|samedi|annule\w*|ferme\w*|ouvert\w*|donnees|abonnement|c'est quoi|veut dire|a qui|comment|ou|perdre)\b/.test(q)) return null;
    const combien = (/\b(?:si|quand) (?:je |on |j')?(?:re)?vend(?:s|ais)?\b|\ben (?:re)?vendant\b/.test(q) && /\b(?:combien|recuper\w*|touche\w*|recois|recoit|reste\w*|aurai\w*|gagne\w*|perds?)\b/.test(q)) || /\bcombien\b.*\b(?:recuper\w*|touche\w*)\b/.test(q), permis = /^(?:est-ce que? )?(?:je peux|on peut|puis-je|peut-on|je pourrais?|c'est possible|possible|j'ai le droit|ai-je le droit|on a le droit|a-t-on le droit)\b/.test(q);
    if (!combien && !permis) return null; const a = nommeActif(q), L = lignesDe(c, a); if (!L.length) return a || c.positions.length ? null : [rienAVendre(c), [CHOISIR]];
    const seul = L.length === 1 ? actif(L[0].id) : null, dort = seul ? ordreFerme(seul, { vente: true, sec: brut(c) }) : '';
    if (!combien) { const jour = /\b(?:meme jour|meme journee|juste apres|achete\w*|achat)\b/.test(q); return [`${jour ? 'Oui, même le jour de l’achat.' : 'Oui, quand vous voulez.'} ${brut(c) ? '« Vendre », sur la ligne.' : 'Touchez « Vendre », sur votre accueil, puis la ligne. L’argent revient tout de suite dans votre compte fictif.'}${jour && L.some((p) => p.taxe >= .005) ? ' La taxe payée à l’achat vous est alors rendue.' : ''}${dort && ` ${dort}`}`, [seul ? voir(seul) : ACTIFS, ...(jour ? [lec(21)] : [])]]; }
    return enVendant(c, L);
  }],
  // « où je vois ce que j'ai vendu ? »
  [/\bou\b.*\b(?:j'ai (?:re)?vendue?s?|mes ventes|mes (?:anciens?|anciennes?|vieux|vieilles) (?:positions?|trades?|achats?|actions?|lignes?|ordres?)|(?:positions?|trades?|achats?|lignes?) (?:fermee?s?|terminee?s?|vendue?s?|passee?s?|cloturee?s?))\b/, (c) => {
    const n = (c.fermees || []).length, journal = ['Voir mon journal', c.vrai ? '/journal' : '#/accueil/journal'];
    return n || (!c.vrai && c.achats > c.positions.length) ? [selon(c, 'Dans votre journal. Chaque vente y est, avec ce que vous avez gagné ou perdu.', 'Dans votre journal : chaque vente y est, avec son résultat et vos notes.', 'Dans le journal : chaque position refermée, son résultat, vos notes.'), [journal]] : ['Vous n’avez encore rien vendu. Vos ventes iront dans votre journal, avec leur gain ou leur perte.', [journal]];
  }],
  // un mot que l'analyse emploie
  [/^(?:(?:(?:ca|cela) veut dire quoi|c'est quoi|explique[rz]?(?:[ -]moi)?),? (?:les? |un |une |des |ces? )?paliers?(?: (?:de|du|sur|en) .*)?|(?:les? |un |des |ces? )?paliers?(?: de prix)?,? (?:(?:ca|cela) veut dire quoi|c'est quoi|qu'est-ce que c'est)|paliers?)$/, (c) => [selon(c, 'Un palier, c’est un prix où le marché a déjà fait demi-tour plusieurs fois. Sous le prix du moment, il peut freiner une baisse ; au-dessus, une hausse. Rien ne l’oblige à tenir.',
    'Un palier, c’est un prix où le marché a déjà fait demi-tour plusieurs fois. Sous le prix du moment, c’est un support ; au-dessus, une résistance. Il peut tenir, ou casser.', 'Support sous le prix, résistance au-dessus : un niveau où le marché a déjà tourné plusieurs fois.'), [lec(33)]]],
  // « ça va durer combien de temps, la baisse ? »
  [new RegExp(`\\b(?:combien de temps|jusqu'a quand|longtemps)\\b.*\\b(?:${DIRECTION})\\b|\\b(?:${DIRECTION})\\b.*\\b(?:combien de temps|jusqu'a quand|(?:va |vont )?durer|dure(?:ra|nt)?)\\b`), (c, q) => {
    if (/\d|\b(?:pourquoi|comment ca se fait|lecon|seance|bourse ferme|ouvert\w*|en moyenne|historique\w*|deja|apprendre|avant de|garder)\b/.test(q)) return null; const a = nommeActif(q), h = /\b(?:hausses?|monter|remonter)\b/.test(q) && !/\bbaiss/.test(q);
    return [selon(c, `Personne ne le sait, moi compris. ${h ? 'Une hausse' : 'Une baisse'} peut durer une heure, ou des mois. Ce que vous pouvez choisir, c’est le prix où vous sortez : c’est le rôle du stop.`, `Personne ne le sait, moi compris : ${h ? 'une hausse' : 'une baisse'} peut durer une heure, ou des mois. Ce qui dépend de vous, c’est la sortie : un stop, un objectif, ou une date.`, 'Personne ne le sait. Ce qui se décide, c’est la sortie : un stop, un objectif, ou une date.'), [lec(7), ...(a ? [voir(a)] : [])]];
  }],
  // « mon apple est en dollars, le change ça compte ? »
  [/\b(?:taux de change|le change|(?:en|du|le) dollars?)\b/, (c, q) => {
    if (/\d|\b(?:convertir|combien (?:vaut|fait|coute)|pourquoi|face|euros?[ /]dollars?|eur\/usd|acheter du dollar|c'est quoi|veut dire|monte|baisse|jouer? (?:sur|le))\b/.test(q) || !/\b(?:compt\w*|joue(?:nt)?|influ\w*|impact\w*|change (?:quoi|quelque chose|rien)|risque|perds?|gagne)\b/.test(q)) return null;
    return [selon(c, 'Ici, non : seul le prix de l’action compte. En vrai, oui : si le dollar baisse face à l’euro, votre gain en euros baisse aussi.', 'Ici, le change ne compte pas : votre gain suit le prix, dans sa monnaie. En vrai, il s’ajoute : un dollar qui perd 5 % retire 5 % à une action américaine, vue en euros.', 'Change non compté ici : la ligne suit le prix dans sa devise. En réel, l’euro/dollar s’ajoute au résultat.'), [['Voir l’euro', '#/actif/eurusd'], lec(21)]];
  }],
];

/* ---------- « et vendredi ? », juste après une question d'horaire ---------- */
const QUAND = /^(?:ok |oui |d'accord )?(?:et |pour )*((?:(?:le |ce )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: prochain| soir| matin)?|apres-demain|demain(?: soir| matin)?|ce soir|cette nuit|ce week-?end|(?:a |pour |le jour de )?(?:noel|paques)|(?:le )?(?:1er|\d{1,2})(?: (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))?))(?: alors)?$/, HORAIRE = /\b(?:ouvert\w*|ouvre\w*|ouvrir\w*|ferm\w*|horaires?|seances?)\b/;
/** Le jour que l'on ajoute à une question d'horaire : « et vendredi ? », après « la bourse est ouverte demain ? ». Vide si l'on parlait d'autre chose. q et avant sans accents. */
export function autreJour(q, avant) { const m = q.match(QUAND); return m && avant && HORAIRE.test(avant) && !/\b(?:position|ligne|compte|alerte|site)s?\b/.test(avant) ? m[1].replace(/^(?=\d)/, 'le ').replace(/^pour /, '').replace(/^(?=noel|paques)/, 'a ') : ''; }
