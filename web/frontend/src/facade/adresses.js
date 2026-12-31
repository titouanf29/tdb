// Les adresses de la façade.
// Dans les sources, un endroit de l'espace s'écrit « lecon/3 » (et un lien « #/lecon/3 »). Sur le site, il devient une vraie adresse :
//   /espace/lecon/3   chez soi, une fois connecté
//   /visite/lecon/3   en visite : le compte d'exemple de Camille, sans compte et sans rien envoyer au serveur
//   /login, /register la connexion et l'inscription, que les e-mails et la page de maintenance connaissent déjà
// La page seule, celle que l'on montre sans serveur (scripts/facade.mjs --seule), garde « #/lecon/3 ».
/* global SEULE */
export const seule = SEULE;
export const SITE = seule ? 'https://captentdb.fr' : ''; // devant une page du site qui n'est pas dans la façade : /cgu, /lecon/3
const PORTES = { connexion: '/login', inscription: '/register' };
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const connecte = () => !seule && !!lire('tdb_token'); // le serveur vérifie toujours : ce n'est qu'une indication, pour l'affichage
let base = '/visite';
// chez soi, ou en visite ? L'adresse le dit ; à défaut, la session
export const chezSoi = () => !seule && base === '/espace';
export const choisirBase = (chez) => { base = chez ? '/espace' : '/visite'; };
export const situer = (l = location) => { if (seule) return; const p = l.pathname; choisirBase(p.startsWith('/visite') ? false : p.startsWith('/espace') || connecte()); };

export function adresseDe(chemin) {
  if (seule) return '#/' + chemin;
  const [nom, ...suite] = chemin.split('/'); if (PORTES[nom]) return PORTES[nom] + (suite.length ? '?suite=' + encodeURIComponent(suite.join('/')) : '');
  return base + (chemin === 'accueil' ? '' : '/' + chemin);
}
// l'endroit que désigne une adresse, ou rien si elle n'est pas dans l'espace
export function cheminDe(l = location) {
  if (seule) return /^#\/./.test(l.hash) ? l.hash.slice(2) : '';
  const nom = Object.keys(PORTES).find((k) => PORTES[k] === l.pathname); if (nom) { const s = nom === 'connexion' && new URLSearchParams(l.search).get('suite'); return nom + (s ? '/' + s : ''); }
  const m = /^\/(?:espace|visite)(?:\/(.*?))?\/?$/.exec(l.pathname); return m ? m[1] || 'accueil' : '';
}
// l'adresse de la présentation, sans rien de l'espace
export const adresseVitrine = () => (seule ? location.pathname + location.search : '/');

// la page seule n'a pas de session : un compte créé dans ce navigateur en tient lieu
const dejaVenu = () => { try { return !!JSON.parse(lire('captentdb-espace')).neuf; } catch { return false; } };
// Les liens de la présentation. Connecté, « Se connecter » et « Commencer » mènent chez soi ; sinon, le reste mène à la visite.
// Dans la page seule, seul le bouton qui dit « Mon espace » y mène : les autres rejouent l'inscription.
export function relier(r = document) {
  const la = seule ? dejaVenu() : connecte(); if (r === document) document.documentElement.classList.toggle('connecte', la);
  for (const a of r.querySelectorAll('a[href^="#/"],a[data-chemin]')) {
    const c = a.dataset.chemin ||= a.getAttribute('href').slice(2), [nom, ...suite] = c.split('/'), but = la && PORTES[nom] && (!seule || a.dataset.chez) ? suite.join('/') || 'accueil' : c;
    a.href = seule || PORTES[but.split('/')[0]] ? adresseDe(but) : (la ? '/espace' : '/visite') + (but === 'accueil' ? '' : '/' + but);
    if (a.dataset.chez) { a.dataset.sinon ||= a.textContent; a.textContent = la ? a.dataset.chez : a.dataset.sinon; }
  }
  return r;
}
// le lien touché mène-t-il dans l'espace ? On y entre alors sans recharger la page.
export function lienEspace(a) {
  const h = a.getAttribute('href') || ''; if (h.startsWith('#/')) return h.slice(2); if (seule || a.target || a.origin !== location.origin) return '';
  const c = cheminDe(a); if (c && !Object.keys(PORTES).includes(c.split('/')[0])) choisirBase(a.pathname.startsWith('/espace')); return c;
}
// après la connexion, on va là où l'on voulait aller : un endroit de l'espace (« regles »), ou une autre page du site (« /support?ticket=3 »)
export const pageDuSite = (s) => (/^\/(?![/\\])/.test(s || '') ? s : '');
