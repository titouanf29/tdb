// Parler au serveur. Un refus porte toujours une phrase que l'on peut montrer telle quelle.
import { getToken, removeToken } from '../../lib/auth.ts';

export class Refus extends Error { constructor(message, statut = 0, code = '') { super(message); this.name = 'Refus'; this.statut = statut; this.code = code; } }
const DITS = { 0: 'La connexion a coupé. Réessayez dans un instant.', 401: 'Votre session a expiré. Reconnectez-vous.', 403: 'Ce n’est pas possible avec ce compte.', 404: 'Introuvable.', 413: 'C’est trop long.', 429: 'Trop de demandes à la fois. Attendez une minute.', 502: 'Le site ne répond pas. Réessayez dans un instant.', 503: 'Le site revient dans un instant.', 504: 'Le site met trop de temps à répondre. Réessayez.' };
const enClair = (d) => (typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => (x && x.msg ? String(x.msg) : '')).filter(Boolean).join(' ') : d && typeof d === 'object' ? String(d.message || '') : '');

// la session perdue : l'espace le sait, et mène à la connexion
let perdue = () => {}; export const siPerdue = (f) => { perdue = f; };

export async function appeler(chemin, { methode = 'GET', corps, garde = false, attente = 26000, passe = '' } = {}) {
  const jeton = passe || getToken(), entetes = {}; if (jeton) entetes.Authorization = 'Bearer ' + jeton; if (corps !== undefined) entetes['Content-Type'] = 'application/json';
  let r; try { r = await fetch(chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps), signal: AbortSignal.timeout ? AbortSignal.timeout(attente) : undefined, keepalive: methode !== 'GET' && garde }); } catch { throw new Refus(DITS[0]); }
  if (r.ok) return r.status === 204 ? null : r.json().catch(() => { throw new Refus(DITS[502], 502); });
  const d = await r.json().catch(() => null), detail = d && d.detail;
  if (r.status === 503 && d && d.maintenance) { location.assign('/maintenance'); }
  // un mot de passe refusé n'est pas une session perdue : ces adresses-là le disent elles-mêmes
  if (r.status === 401 && jeton && !passe && !/^\/api\/(auth\/login|users\/change-password|users\/me$)/.test(chemin)) { removeToken(); perdue(); }
  throw new Refus((r.status < 500 && enClair(detail)) || DITS[r.status] || 'Quelque chose n’a pas marché. Réessayez dans un instant.', r.status, (detail && detail.code) || (d && d.code) || '');
}
export const envoyer = (chemin, corps, o = {}) => appeler(chemin, { methode: 'POST', corps, ...o });
