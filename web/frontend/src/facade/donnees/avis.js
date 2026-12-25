// Ce que le site a à dire à la personne : les avis (la cloche), les mots de l'équipe, les conversations avec elle.
// Une seule copie pour tous les écrans ; en visite et en page seule, rien de tout cela n'est appelé.
import { appeler, envoyer } from './reseau.js';
import { compte } from './compte.js';

const FRAIS = 30 * 864e5, MASQUES = 'tdb_annonces_masquees'; // la même clé que les autres pages du site : un mot masqué là-bas l'est ici
const neant = () => ({ qui: 0, avis: null, enPlus: 0, mots: [], motsA: 0, fils: null, vus: null, rate: false });
let e = neant(); const amis = new Set(), dire = () => { for (const f of [...amis]) f(); };
const lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
// le compte a changé dans ce navigateur : on repart de rien
const mien = () => { const id = compte.c?.id || 0; if (e.qui !== id) { e = neant(); e.qui = id; } return e; };

/** Une date du serveur. Les anciennes n'ont pas de fuseau : elles sont à l'heure universelle. */
export const dateDe = (t) => new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(t || '') ? t : (t || '') + 'Z');
// Le guide s'appelait autrement dans les anciens avis, déjà écrits en base ; et l'on n'emploie pas de tiret long.
const propre = (t) => String(t || '').replace(/([A-Za-zÀ-ÿ])'(?=[A-Za-zÀ-ÿ0-9])/g, '$1’').replace(/\bNimbo\b/g, 'Nord').replace(/\s*[\u2013\u2014]\s*/g, ', ').trim();

// Le même événement ne se lit qu'une fois : deux réponses de l'équipe dans une conversation font une ligne, un avis répété aussi.
function rassembler(l) {
  const par = new Map(); for (const n of l) { const k = [n.type, n.link, ...(n.type === 'ticket_reply' ? [] : [n.title, n.message])].join('\n'), x = par.get(k); if (x && (n.type === 'ticket_reply' || Math.abs(dateDe(n.created_at) - x.t) < 864e5)) { x.ids.push(n.id); x.lu &&= !!n.is_read; if (!n.is_read) x.neufs++; } else par.set(x ? k + n.id : k, { id: n.id, ids: [n.id], neufs: n.is_read ? 0 : 1, type: n.type, cle: n.cle || '', titre: propre(n.title), texte: n.type === 'ticket_reply' && /Message de l.équipe\s*$/.test(n.message || '') ? '' : propre(n.message), lien: n.link || '', lu: !!n.is_read, t: +dateDe(n.created_at) }); }
  return [...par.values()];
}
async function lireMots() {
  const qui = e.qui, [n, a] = await Promise.all([appeler('/api/admin/changelog/latest-unread').then((r) => r.changelog, () => null), appeler('/api/admin/broadcasts/public?limit=5').then((r) => r.broadcasts || [], () => [])]), caches = lire(`${MASQUES}_${qui}`); if (e.qui !== qui) return; e.motsA = Date.now();
  e.mots = [...(n ? [{ cle: 'n' + n.id, id: n.id, sorte: 'nouveaute', titre: propre(n.title), texte: propre(n.content), t: +dateDe(n.created_at) }] : []), ...a.filter((x) => !caches.includes(x.id) && Date.now() - dateDe(x.created_at) < FRAIS).map((x) => ({ cle: 'a' + x.id, id: x.id, sorte: 'annonce', titre: propre(x.title), texte: propre(x.message), t: +dateDe(x.created_at) }))];
}

export const avis = {
  /** null tant que rien n'est arrivé */
  get liste() { return mien().avis; }, get mots() { return mien().mots; }, get rate() { return e.rate; },
  /** ce qui n'est pas lu, une fois les répétitions rassemblées */
  get nonLus() { mien(); return e.avis ? e.avis.filter((n) => !n.lu).length + e.enPlus + e.mots.length : compte.c?.nonLues || 0; },
  ecouter(f) { amis.add(f); return () => amis.delete(f); },
  /** Relit tout. Rend les avis arrivés depuis la fois d'avant (rien la première fois : la pastille suffit). */
  async relire() {
    const m = mien(), qui = m.qui; if (!qui) return [];
    const [r] = await Promise.all([appeler('/api/community/notifications').catch((x) => { if (e.qui === qui) { e.rate = true; dire(); } throw x; }), Date.now() - m.motsA > 6e5 ? lireMots() : null]); if (e.qui !== qui || !compte.c) return [];
    const brut = r.notifications || [], l = rassembler(brut), la = brut.filter((n) => !n.is_read).length, connus = e.vus; e.avis = l; e.enPlus = Math.max(0, (r.unread_count || 0) - la); e.rate = false; e.vus = Math.max(connus || 0, 0, ...brut.map((n) => n.id));
    compte.c.nonLues = r.unread_count || 0; dire(); return connus === null ? [] : l.filter((n) => !n.lu && n.id > connus);
  },
  lire(n) { if (n.lu) return; n.lu = true; n.neufs = 0; dire(); for (const id of n.ids) envoyer(`/api/community/notifications/${id}/read`, undefined, { garde: true }).catch(() => {}); },
  async toutLire() { for (const n of e.avis || []) { n.lu = true; n.neufs = 0; } e.enPlus = 0; for (const x of [...e.mots]) avis.masquer(x); dire(); await envoyer('/api/community/notifications/read-all').catch(() => {}); },
  async effacer(n) { e.avis = (e.avis || []).filter((x) => x !== n); dire(); await Promise.all(n.ids.map((id) => appeler('/api/community/notifications/' + id, { methode: 'DELETE', garde: true }))).catch(() => avis.relire().catch(() => {})); },
  async effacerLus() { e.avis = (e.avis || []).filter((x) => !x.lu); dire(); await appeler('/api/community/notifications', { methode: 'DELETE', garde: true }).catch(() => {}); await avis.relire().catch(() => {}); },
  /** Un mot de l'équipe, lu : une nouveauté se note sur le serveur, une annonce dans ce navigateur. */
  masquer(x) { e.mots = e.mots.filter((y) => y !== x); if (x.sorte === 'nouveaute') envoyer(`/api/admin/changelog/${x.id}/read`, undefined, { garde: true }).catch(() => {}); else { const k = `${MASQUES}_${e.qui}`; try { localStorage.setItem(k, JSON.stringify([...lire(k), x.id].slice(-50))); } catch { /* tant pis */ } } dire(); },
};

/* ---------- les conversations avec l'équipe ---------- */
const compter = () => { if (compte.c && e.fils) compte.c.nonLus = e.fils.reduce((n, f) => n + f.non_lus, 0); };
const ranger = (f) => { e.fils = [f, ...(e.fils || []).filter((x) => x.id !== f.id)].sort((a, b) => dateDe(b.maj) - dateDe(a.maj)); compter(); dire(); return f; };
export const courrier = {
  get fils() { return mien().fils; }, get nonLus() { mien(); return compte.c?.nonLus || 0; },
  async relire() { const qui = mien().qui, r = await appeler('/api/community/messages-equipe'); if (e.qui !== qui || !compte.c) return e.fils; e.fils = r.conversations || []; compter(); dire(); return e.fils; },
  async ecrire(texte, { id, sujet } = {}) { const r = await envoyer('/api/community/messages-equipe', { texte, ...(id ? { id } : sujet ? { sujet } : {}) }); return ranger(r.conversation); },
  // jusqu'au dernier message affiché : une réponse qui arrive pendant la lecture reste à lire
  async lire(f) { const d = f.messages[f.messages.length - 1]; if (!f.non_lus || !d) return; f.non_lus = 0; compter(); for (const n of e.avis || []) if (n.type === 'ticket_reply' && [`/espace/equipe/${f.id}`, `/support?ticket=${f.id}`].includes(n.lien)) { n.lu = true; n.neufs = 0; } dire(); await envoyer(`/api/community/messages-equipe/${f.id}/lu`, { jusqu_a: d.id }, { garde: true }).catch(() => {}); },
};
