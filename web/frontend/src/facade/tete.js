// Ce qui passe avant tout le reste, en tête de chaque page : deux filets. Écrit pour les vieux navigateurs, donc sans rien de plus récent que 2015.
// scripts/facade.mjs le resserre et le range dans _page.js (TETE) ; serveur.ts et app/layout.tsx l'écrivent dans la page. Essais : essais/anciens.mjs.
/* global SEULE */
/* eslint-disable no-var */

/* ---------- 1. les téléphones un peu anciens ---------- */
// Avant iOS 16.4, Safari ne connaît pas le « regard en arrière » d'une expression régulière, (?<=a) ou (?<!a) : il suffit d'un seul pour que le fichier entier
// ne démarre pas. La fabrication les écrit donc tous RegExp("…"), et ici, quand le navigateur ne sait pas, on l'apprend à RegExp. Au début de l'expression, le
// sens est gardé : on vérifie nous-mêmes ce qui précède. Ailleurs, le regard est retiré : l'expression accepte un peu plus large, et tout le reste marche.
(function () {
  try { new RegExp('(?<!a)b'); return; } catch (e) { /* il ne sait pas */ }
  var R = RegExp, VU = /\(\?<[=!]/;
  // la fin du groupe ouvert en i ; ou, si barre est demandée, dit s'il y a un « ou » hors de tout groupe
  function suivre(s, i, barre) {
    for (var n = 0, classe = false; i < s.length; i++) {
      var x = s.charAt(i);
      if (x === '\\') i++; else if (classe) classe = x !== ']'; else if (x === '[') classe = true; else if (x === '(') n++;
      else if (x === ')') { if (!--n && !barre) return i; } else if (x === '|' && !n && barre) return true;
    }
    return barre ? false : s.length;
  }
  function sans(s) { for (var k; (k = s.search(VU)) >= 0;) s = s.slice(0, k) + s.slice(suivre(s, k) + 1); return s; }
  function comprendre(s, f) {
    var avant = [], suite = s, net = f.replace(/[gy]/g, ''), e;
    while (/^\(\?<[=!]/.test(suite)) { e = suivre(suite, 0); avant.push([suite.charAt(3) === '=', new N('(?:' + suite.slice(4, e) + ')$', net)]); suite = suite.slice(e + 1); }
    var r = new R(sans(suite), f); if (!avant.length || suivre(suite, 0, true)) return r;
    var loin = new R(r.source, net + 'g'), lire = R.prototype.exec, espece = {};
    r.exec = function (texte) {
      var t = String(texte), suivi = r.global || r.sticky, depart = suivi ? r.lastIndex : 0, i = depart, m;
      for (;;) {
        loin.lastIndex = i; m = i <= t.length ? lire.call(loin, t) : null;
        if (!m || (r.sticky && m.index !== depart)) { if (suivi) r.lastIndex = 0; return null; }
        var debut = t.slice(0, m.index), bon = true; for (var k = 0; k < avant.length; k++) bon = bon && avant[k][1].test(debut) === avant[k][0];
        if (bon) { if (suivi) r.lastIndex = m.index + m[0].length; return m; }
        i = m.index + (/[\uD800-\uDBFF]/.test(t.charAt(m.index)) ? 2 : 1);
      }
    };
    // couper un texte et y chercher tout passent par une copie : qu'elle sache, elle aussi
    espece[Symbol.species] = function (x, g) { return comprendre(s, g === undefined ? f : g); }; r.constructor = espece; return r;
  }
  function N(s, f) {
    if (s instanceof R) { if (f === undefined) f = s.flags; s = s.source; }
    s = s === undefined ? '' : String(s); f = f === undefined ? '' : String(f); return VU.test(s) ? comprendre(s, f) : new R(s, f);
  }
  N.prototype = R.prototype; window.RegExp = N;
})();

/* ---------- 2. une page qui casse se signale à l'équipe ---------- */
// L'endroit et le message de l'erreur, rien d'autre : ni qui, ni ce qu'il écrivait (api/routes/evenements.py, « Erreurs du site » dans l'administration).
// Une connexion coupée, une version neuve du site ou une extension du navigateur ne sont pas des pannes. La page seule n'a pas d'équipe à qui le dire.
if (!SEULE) (function () {
  var dites = {}, n = 0, BRUIT = /ResizeObserver|^Script error|Failed to fetch|Load failed|NetworkError|abort|dynamically imported|Loading (CSS )?chunk|Importing a module|connexion a coup|connexion (r.seau|internet)|network connection|appears to be offline|^cancell?ed$|^annul|timed out|d.lai d|SSL/i;
  function signaler(e, ou) {
    try {
      var nom = (e && e.name) || '', quoi = (e && e.message) || (typeof e === 'string' ? e : ''), p = /([\w.-]+\.js)[^:\s)]*:(\d+):(\d+)/.exec((e && e.stack) || ou || '');
      if (!quoi || nom === 'Refus' || BRUIT.test(quoi) || navigator.onLine === false || n > 4) return;
      quoi = ((nom ? nom + ' : ' : '') + quoi + (p ? ' (' + p[1] + ':' + p[2] + ':' + p[3] + ')' : '')).slice(0, 240); if (dites[quoi]) return; dites[quoi] = 1; n++;
      fetch('/api/evenements/panne', { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ou: location.pathname.slice(0, 160), quoi: quoi }) }).catch(function () { /* tant pis */ });
    } catch (x) { /* signaler ne doit rien casser de plus */ }
  }
  addEventListener('error', function (e) { if (e.message && (!e.filename || e.filename.indexOf(location.origin) === 0)) signaler(e.error || e.message, e.filename + ':' + e.lineno + ':' + e.colno); });
  addEventListener('unhandledrejection', function (e) { var r = e.reason; if (r instanceof TypeError || r instanceof ReferenceError || r instanceof RangeError || r instanceof SyntaxError) signaler(r); });
  window.tdbPanne = signaler; // les pages React rattrapent leurs erreurs elles-mêmes : elles les disent ici (lib/panne.ts)
})();
