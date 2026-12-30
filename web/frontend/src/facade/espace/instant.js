// « En ce moment », en tête du tableau de qui trade déjà : les marchés, ce qui demande un geste, la prochaine annonce, la question du jour, et la porte du scanner. Cinq cases, chacune mène quelque part.
import { $, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { prixDe, prixVoulu } from '../mondes.js';
import { actif, dIci, euros, monde, MONDES, nb, sensDe, vendue } from './compte.js';
import { enListe } from './strategie.js';
import { rythmeDe } from './rythme.js';
import { ouverture, horaireDuJour } from './heures.js';
import { agendaDe, lireAgenda, oublierAgenda, heureDite, jourDit, dateDite, suiteDite } from './agenda.js';
import { changerSorties } from './sorties.js';
import { annonce as dUnJour, reponse } from './rendezvous.js';

/* ---------- les marchés ---------- */
const enDeux = (m) => { const o = ouverture(m), d = o.dit; return { oui: o.oui, gros: o.oui ? 'Ouvert' : 'Fermé', petit: o.fete ? `${o.fete}, reprise ${o.reprise}` : /toujours/.test(d) ? 'jour et nuit' : d === 'Ouvert' ? horaireDuJour(m) : d.replace(/^(Ouvert|Fermé)(, | )/, '').replace(/^Ouvre/, 'ouvre') }; };
function marches(c) {
  const l = MONDES.filter((m) => c.mondes.includes(m.id)), m = monde(c.ici), ici = enDeux(m), n = l.filter((x) => ouverture(x).oui).length;
  if (l.length < 2) return { id: 'marche', nom: m.court, gros: ici.gros, petit: ici.petit, ouvert: ici.oui, vers: 'marches' };
  return { id: 'marche', nom: 'Marchés', gros: n === l.length ? 'Tous ouverts' : n ? `${n} ouvert${n > 1 ? 's' : ''} sur ${l.length}` : 'Tous fermés', petit: `${m.court} : ${ici.oui ? `ouvert${/^encore/.test(ici.petit) ? '' : ','} ` : ''}${ici.petit}`, ouvert: n > 0, vers: 'marches' };
}

/* ---------- ce qui demande un geste : une ligne sans stop, sinon le niveau le plus proche du prix ---------- */
const proche = (l) => l.filter((x) => x.v && x.a.prix).map((x) => ({ ...x, d: Math.abs(x.v / x.a.prix - 1) * 100 })).sort((x, y) => x.d - y.d)[0] || null;
function risque(c) {
  const S = c.positions.filter(dIci), nus = c.rythme === 'annees' ? [] : S.filter((p) => !p.stop), a = (p) => actif(p.id); // qui garde des années n'a pas forcément de stop : on ne le lui rappelle pas chaque jour
  if (nus.length) return { id: 'compte', nom: 'Sans stop', gros: `${nus.length} position${nus.length > 1 ? 's' : ''}`, petit: nus.length > 3 ? `dont ${esc(enListe(nus.slice(0, 2).map((p) => a(p).n)))}` : esc(enListe([...new Set(nus.map((p) => a(p).n))])), vite: true, geste: `data-sorties="${esc(nus[0].id)}" data-sens="${sensDe(nus[0])}"` };
  const stop = proche(S.map((p) => ({ p, a: a(p), v: p.stop }))), al = proche(c.alertes.map((x) => ({ x, a: actif(x.id), v: x.px })));
  if (stop && (!al || stop.d <= al.d)) return { id: 'compte', nom: 'Stop le plus proche', gros: `${esc(stop.a.n)}, à ${nb(stop.d, 1)}\u202f%`, petit: `${prixDe(stop.a, stop.v)}, soit ${euros(Math.round(vendue(stop.p, stop.v, c)), 0)}`, vers: 'accueil/actifs' };
  if (al) return { id: 'compte', nom: 'Alerte la plus proche', gros: `${esc(al.a.n)}, à ${nb(al.d, 1)}\u202f%`, petit: `${al.x.sens === 'sous' ? 'sous' : 'au-dessus de'} ${prixVoulu(al.a, al.v)}`, vers: 'accueil/alertes' };
  return { id: 'compte', nom: 'Alertes', gros: 'Aucune', petit: 'Poser la première', geste: 'data-alerte="neuve"' };
}

/* ---------- la prochaine annonce ---------- */
const JOUR = { 'Lun.': 'Lundi', 'Mar.': 'Mardi', 'Mer.': 'Mercredi', 'Jeu.': 'Jeudi', 'Ven.': 'Vendredi' };
function annonce(c) {
  const x0 = { id: 'annonce', nom: 'Prochaine annonce', vers: 'accueil/semaine' };
  if (!c.vrai) { const [j, h, t] = monde(c.ici).agenda[0]; return { ...x0, gros: `${JOUR[j] || j}, ${h.replace(/ 00$/, '')}`, petit: esc(t) }; }
  const { l, loin, rate } = agendaDe(c, 'Medium'); if (rate) return { ...x0, nom: 'Agenda', gros: 'Pas arrivé', petit: 'Réessayer', vers: '', geste: 'data-ic-encore' }; if (!l) return { ...x0, gros: '…', petit: 'Un instant' };
  const x = l.find((y) => y.importance === 'forte') || l[0], y = x || loin[0]; if (!y) return { ...x0, gros: 'Aucune', petit: suiteDite() || 'dans les sept jours' };
  return { ...x0, gros: `${esc(x ? jourDit(y) : dateDite(y))}, ${esc(heureDite(y))}`, petit: esc(y.titre) };
}

/* ---------- la porte ---------- */
const DUREE = { minutes: 'jour', jour: 'jour', semaines: 'semaine', annees: 'mois' }, SUR = { jour: 'sur la journée', semaine: 'sur la semaine', mois: 'sur le mois' };
const porte = (c) => { const d = DUREE[rythmeDe(c).id] || 'semaine'; return { id: 'porte', nom: 'Scanner', gros: 'Tous les marchés', petit: SUR[d], vers: `occasions/${d}/tout` }; };

// la question du jour : un fait, une date
const question = (c) => ({ id: 'question', nom: 'Question du jour', gros: dUnJour(), petit: reponse(c) === undefined ? 'Répondre' : 'C’est fait', vers: 'question' });

const faits = (c) => [marches(c), risque(c), annonce(c), question(c), porte(c)];
const une = (x) => `<li class="ic-${x.id}"><button type="button" ${x.geste || `data-vers="${x.vers}"`}><small${x.vite ? ' class="ic-vite"' : ''}>${x.ouvert === undefined ? '' : `<i${x.ouvert ? ' class="oui"' : ''}></i>`}${x.nom}</small><b>${x.gros}</b><span>${x.petit}</span>${x.id === 'porte' ? `<em>${icone('fleche')}</em>` : ''}</button></li>`;
export const instant = (c) => `<ul class="ic" aria-label="En ce moment">${faits(c).map(une).join('')}</ul>`;

/** Les cases se relisent quand un prix, une alerte ou l'heure les change ; celle que l'on tient au clavier garde sa place. */
export function monterInstant(f, ctx) {
  const c = ctx.c, z = $('.ic', f); if (!z) return () => {}; const dits = faits(c).map(une);
  const dire = () => { if (!z.isConnected) return; faits(c).map(une).forEach((t, i) => { if (t === dits[i]) return; dits[i] = t; const m = document.createElement('ul'); poser(m, t); const b = $('button', z.children[i]), n = $('button', m); for (const a of [...b.attributes]) if (a.name.startsWith('data-')) b.removeAttribute(a.name); for (const a of n.attributes) b.setAttribute(a.name, a.value); b.replaceChildren(...n.childNodes); }); };
  const lire = () => { if (c.vrai) lireAgenda(c, 'Medium').then((neuf) => neuf && dire()); }; lire(); if (c.vrai) ctx.auCours(dire);
  z.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.sorties) changerSorties(ctx, b.dataset.sorties, b.dataset.sens); else if ('icEncore' in b.dataset) { oublierAgenda(); lire(); dire(); } });
  const fil = new AbortController(); ctx.racine.addEventListener('click', () => setTimeout(dire, 80), { signal: fil.signal }); // un autre marché, une alerte retirée, un stop posé : la case suit
  const minute = setInterval(() => { if (!z.isConnected) fin(); else if (!document.hidden) dire(); }, 3e4), fin = () => { clearInterval(minute); fil.abort(); }; return fin;
}
