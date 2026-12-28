// vrai.js : ouvre l'espace du vrai site (un compte connecté, de vraies adresses) devant un serveur imité. Rien ne sort de la machine.
// La page est celle que « node scripts/facade.mjs » fabrique pour le site. Elle manque, ou une source a changé depuis : elle se refait toute seule.
// const { ouvrirVrai } = require('./vrai.js'); const o = await ouvrirVrai({ niveau: 1, S: { delai: (chemin) => 0 } });
// S, ce que fait le serveur, et qui peut changer en route : delai(chemin, q) en ms ; casse(chemin, q), un code d'erreur ; ligne(symbole, ligne), pour en retoucher une, ou null si elle manque ; depeches(symbole), ses nouvelles, ou undefined quand la source ne répond pas ; titres, la presse du matin.
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path');
const FRONT = path.join(__dirname, '..'), SRC = path.join(FRONT, 'src/facade'), FAITS = path.join(FRONT, 'public/facade'), PAGE = path.join(SRC, '_page.js'), TYPES = { '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const net = (s) => (s || '').replace(/[\u202f\u00a0]/g, ' ').replace(/\u2060/g, '').replace(/\s+/g, ' ').trim(), date = (f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0);
const recent = (d) => Math.max(0, ...fs.readdirSync(d, { withFileTypes: true }).map((x) => (x.isDirectory() ? recent(path.join(d, x.name)) : x.name === '_page.js' ? 0 : date(path.join(d, x.name)))));
async function page() {
  if (date(PAGE) < recent(SRC)) execFileSync('node', ['scripts/facade.mjs', '--silence'], { cwd: FRONT, stdio: 'inherit' });
  const { STYLE, CORPS, FICHIERS, TETE } = await import('data:text/javascript;base64,' + fs.readFileSync(PAGE).toString('base64'));
  return `<!doctype html><html lang="fr" data-titre="CaptenTDB" data-espace="${FICHIERS.espace}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>CaptenTDB</title><script>${TETE}</script><style id="style-page">:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}${STYLE}</style></head><body>${CORPS}<script type="module" src="${FICHIERS.app}"></script></body></html>`;
}

/* ---------- ce que le serveur imité sait : une cinquantaine d'actifs, sous leurs vrais symboles, avec des chiffres d'exemple ---------- */
const T = (monde, classe, place, devise, l) => l.split(', ').map((x) => { const [symbol, nom] = x.split(' : '); return { symbol, nom, classe: symbol[0] === '^' ? 'indice' : classe, place, monde, devise, ...(place === 'Londres' ? { echelle: 100 } : {}) }; });
const ACTIFS = [
  ...T('usa', 'action', 'New York', 'USD', 'AAPL : Apple, NVDA : Nvidia, MSFT : Microsoft, TSLA : Tesla, AMZN : Amazon, META : Meta (Facebook), GOOGL : Alphabet (Google), NFLX : Netflix, AMD : AMD, INTC : Intel, DIS : Disney, NKE : Nike, KO : Coca-Cola, PEP : PepsiCo, MCD : McDonald’s, V : Visa, MA : Mastercard, JPM : JPMorgan, BA : Boeing, F : Ford, ^GSPC : S&P 500'),
  ...T('europe', 'action', 'Paris', 'EUR', 'AI.PA : Air Liquide, MC.PA : LVMH, AIR.PA : Airbus, OR.PA : L’Oréal, ORA.PA : Orange, TTE.PA : TotalEnergies, ^FCHI : CAC 40'), ...T('europe', 'action', 'Francfort', 'EUR', 'SAP.DE : SAP'), ...T('europe', 'action', 'Amsterdam', 'EUR', 'ASML.AS : ASML'), ...T('europe', 'action', 'Londres', 'GBP', 'HSBA.L : HSBC'),
  ...T('crypto', 'crypto', 'Crypto', 'USD', 'BTC-USD : Bitcoin, ETH-USD : Ethereum, SOL-USD : Solana, XRP-USD : XRP, BNB-USD : BNB'), ...T('asie', 'action', 'Tokyo', 'JPY', '7203.T : Toyota, 6758.T : Sony'),
  ...T('or', 'matiere', 'Matières premières', 'USD', 'GC=F : Or, SI=F : Argent, CL=F : Pétrole WTI, NG=F : Gaz naturel, ZW=F : Blé, KC=F : Café'), ...T('devises', 'devise', 'Devises', 'USD', 'EURUSD=X : Euro/dollar, GBPUSD=X : Livre/dollar, USDJPY=X : Dollar/yen, USDCHF=X : Dollar/franc, EURGBP=X : Euro/livre'),
];
// [ mouvement du jour, d'une semaine, d'un mois, en amplitudes d'une journée ; ses douze signes ]. Les autres ne bougent presque pas.
const HAUT = '++++++++++00', BAS = '--------0-0+', PLAT = '+-0+-0+-0+-0', BOUGE = { TSLA: [2.1, 3.4, 5.2, HAUT], NVDA: [-1.9, -3.1, -5.4, BAS], AAPL: [1.4, .4, 1, '+++++++-0-0+'], 'BTC-USD': [1.6, 2.9, 5.1, HAUT], 'SOL-USD': [-2.2, -3.6, -5.5, BAS], 'MC.PA': [-1.5, -2.8, -5, BAS], 'AIR.PA': [1.7, 3, 5.3, HAUT], '7203.T': [1.8, 3.2, 5.6, HAUT], 'GC=F': [1.9, 3.3, 5.4, HAUT], 'GBPUSD=X': [1.5, 2.8, 5.2, HAUT] };
for (const [i, s] of 'META GOOGL NFLX AMD INTC DIS NKE KO PEP MCD V MA JPM BA'.split(' ').entries()) BOUGE[s] = [i % 2 ? -(1.2 + i * .03) : 1.2 + i * .03, i % 2 ? -2.6 : 2.6, i % 2 ? -5 : 5, i % 2 ? BAS : HAUT];

exports.net = net; exports.ACTIFS = ACTIFS;
exports.ouvrirVrai = async function ({ l = 1280, h = 800, heure = '2026-12-28T16:00:00+01:00', calme = true, niveau = 1, mondes = ['usa'], rythme = 'semaines', but = 'tester', echelle = 1, S = {} } = {}) {
  const html = await page(), t0 = Date.parse(heure); let maj = 0; // S.avance : le serveur relit ses chiffres pendant que l'heure passe
  const jourDe = (m) => { let d = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(t0)); if (m !== 'crypto') while ([0, 6].includes(new Date(d).getUTCDay())) d -= 864e5; return d; };
  const ligne = (a) => { const [j, s, m, signes] = BOUGE[a.symbol] || [.1, .2, .5, PLAT], atr = a.monde === 'devises' ? .5 : a.monde === 'crypto' ? 4 : 2, prix = 100 * (a.echelle || 1), y = { symbol: a.symbol, prix, jour: j * atr, p5: s * atr, p21: m * atr, an: m * 4, rsi: 50 + m * 3, atr, m50: m, m200: m * 2, vol: /action|crypto/.test(a.classe) ? 1.1 : null, haut: prix * 1.4, bas: prix * .6, seance: jourDe(a.monde), signes }; return S.ligne ? S.ligne(a.symbol, y) : y; };
  const serie = (s) => { const a = ACTIFS.find((x) => x.symbol === s); if (!a) return null; const c = Array.from({ length: 280 }, (_, i) => +(100 * (a.echelle || 1) * (1 + Math.sin(i / 9) * .03 + i / 9000)).toFixed(4)), t = c.map((_, i) => jourDe(a.monde) - (279 - i) * 864e5); return { t, o: c, h: c.map((x) => x * 1.01), l: c.map((x) => x * .99), c, v: c.map(() => 1e6), seances: [], jours: [], source: 'essai' }; };
  const compte = () => ({ moi: { id: 7, prenom: 'Léa', email: 'essai@exemple.fr', email_verifie: true, cree_le: '2026-11-02T10:00:00', admin: false, premium: false }, profil: { niveau, rythme, but, mondes, bienvenue_vue: true }, reglages: { v: 1, taille: 100, vue: '', couleur: null, foulard: null, blocs: null, larges: {}, graphe: null, marche: null, motJour: null, rappels: [], encours: null, vus: { visite: 1 }, seances: { n: 0, tout: 0, frais: 0 }, jeu: { n: 0, l: [], cours: null }, atelier: { brouillon: null, reponses: null, phrase: null }, connu: true, regleOn: false, profils: {}, gouts: {} }, portefeuille: { especes: 10000, matin: 10000, depart: 10000, achats: 0, realise: 0, lignes: [], fermees: [], ...S.argent }, suivis: [], alertes: [], lecons: { lues: [], cles: {} }, jour: { serie: 1, semaine: [true, false, false, false, false, false, false], missions: ['daily_lesson', 'daily_analysis', 'daily_scan'].map((id) => ({ id, fait: false })) }, strategies: [], notes: [], avis: null, notifications: { non_lues: 0 }, messages: { non_lus: 0 }, limites: { positions: 50, favoris: 50, strategies: 10, alertes: 20, nord: 20, courtier: 'trade_republic', tarif: null }, manque: [] });
  const demandes = [], tous = (q, f) => Object.fromEntries(q.split(',').map((s) => [s, f(s)]).filter(([, v]) => v !== undefined && v !== null)), API = {
    '/api/espace': (q, m) => (m === 'GET' ? compte() : { ok: true }), '/api/market/catalogue': () => ({ actifs: ACTIFS, surnoms: {} }),
    '/api/market/tableau': (q) => ({ lignes: ACTIFS.filter((a) => [a.monde, 'tous'].includes(q.get('monde'))).map(ligne).filter(Boolean), maj: new Date(t0 + maj - 12e4).toISOString(), partiel: !!S.partiel }),
    '/api/market/prices': (q) => ({ prices: tous(q.get('symbols'), (s) => { const a = ACTIFS.find((x) => x.symbol === s), y = a && ligne(a); return y && { price: y.prix, change: y.jour, jour: y.seance, heure: t0 + maj - 6e4 }; }) }),
    '/api/market/series': (q) => ({ series: tous(q.get('symbols'), serie) }), '/api/market/traits': () => ({ traits: {} }), '/api/market/taux': () => ({ taux: { USD: 1.1, GBP: .85, JPY: 170, CHF: .95, EUR: 1 } }), '/api/market/signes': (q) => ({ signes: tous(q.get('s'), (s) => (BOUGE[s] || [0, 0, 0, PLAT])[3]) }), '/api/market/bouge': () => ({ hausses: [], baisses: [], maj: new Date(t0).toISOString() }),
    '/api/presse/matin': () => ({ titres: S.titres || [], lu_a: new Date(t0 - 6e4).toISOString() }), '/api/presse/actifs': (q) => ({ titres: tous(q.get('s'), (s) => (S.depeches ? S.depeches(s) : [])) }), '/api/macro/agenda': () => ({ evenements: [], statistiques_jusqu_au: null }),
    '/api/learn/aujourdhui': () => ({ serie: 1, semaine: Array.from({ length: 7 }, (_, i) => ({ venu: !i })), missions: [] }), '/api/community/notifications': () => ({ notifications: [], unread: 0 }), '/api/community/messages-equipe': () => ({ conversations: [] }), '/api/admin/changelog/latest-unread': () => ({ changelog: null }), '/api/admin/broadcasts/public': () => ({ broadcasts: [] }), '/api/status': () => ({ maintenance: false }), '/api/auth/me': () => ({ id: 7, email_verified: true }),
  };
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://ici'), p = u.pathname; r.on('error', () => {});
    if (p.startsWith('/api/')) {
      let corps = ''; for await (const m of q) corps += m; demandes.push({ quoi: p + decodeURIComponent(u.search), m: q.method, corps }); const casse = S.casse?.(p, u.searchParams), f = API[p], dit = casse ? { detail: 'panne' } : f ? f(u.searchParams, q.method) : {}, ms = S.delai?.(p, u.searchParams) || 0;
      if (ms) await new Promise((x) => setTimeout(x, ms)); r.writeHead(casse || 200, { 'content-type': 'application/json' }); r.end(JSON.stringify(dit)); return;
    }
    if (p.startsWith('/facade/')) { const f = path.join(FAITS, path.basename(p)); if (!fs.existsSync(f)) { r.writeHead(404); r.end(''); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); return; }
    if (/\.\w+$/.test(p)) { r.writeHead(204); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html);
  }); await new Promise((f) => srv.listen(0, '127.0.0.1', f)); const ici = 'http://127.0.0.1:' + srv.address().port, tactile = l <= 820;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: echelle, hasTouch: tactile, isMobile: tactile, reducedMotion: calme ? 'reduce' : 'no-preference', timezoneId: 'Europe/Paris', locale: 'fr-FR' }), p = await c.newPage(), erreurs = []; p.setDefaultTimeout(9000);
  await c.route((u) => u.origin !== ici && !/^(data|blob|about):/.test(u.protocol), (r) => { erreurs.push('sortie refusée : ' + r.request().url().slice(0, 120)); r.abort(); });
  p.on('pageerror', (e) => erreurs.push('exception : ' + String(e.stack || e).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error') erreurs.push('console : ' + m.text().slice(0, 300)); });
  await p.clock.install({ time: new Date(heure) }).then(() => p.clock.resume());
  await p.addInitScript(() => { try { localStorage.setItem('captentdb-animations', 'legeres'); localStorage.setItem('tdb_token', 'x.y.z'); localStorage.setItem('tdb_user', JSON.stringify({ id: 7, email: 'essai@exemple.fr', user_type: 'email' })); } catch { /* une page vide n'a pas de mémoire */ } });
  const o = { p, b, S, erreurs, demandes, tactile, fermer: async () => { await b.close(); srv.close(); },
    aller: async (r) => { await p.goto(`${ici}/espace/${r}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => { const e = document.querySelector('.espace'); return e && !e.hidden && e.dataset.ecran; }, null, { timeout: 30000 }); await p.waitForTimeout(400); },
    ou: () => p.evaluate(() => location.pathname.replace(/^\/espace\/?/, '')), lire: async (s) => net(await p.evaluate((x) => { const e = document.querySelector(x); return e && e.checkVisibility() ? e.innerText : ''; }, s)),
    /** L'heure avance de tant de minutes, d'un coup, comme pour quelqu'un qui revient ; le serveur, lui, a relu ses chiffres. */
    passer: async (minutes) => { maj += minutes * 6e4; await p.clock.fastForward(minutes * 6e4); await p.waitForTimeout(700); },
    /** L'onglet se cache, ou revient sous les yeux. */
    cacher: (oui) => p.evaluate((x) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, oui),
    photo: (f, entier = false) => p.screenshot({ path: f, type: 'jpeg', quality: 82, fullPage: entier }) };
  return o;
};
