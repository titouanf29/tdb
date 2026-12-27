// La page /lecon/N dans un navigateur, devant un serveur imité : sans compte, « les bases », débutant. Ce qui se replie, ce qui avance, « Essentiel vu » et « Terminée ». Usage : node lecon-entiere.mjs [largeur]
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = join(dirname(fileURLToPath(import.meta.url)), '..'), l = +(process.argv[2] || 390), ICI = 'http://essai.local/lecon/1';
// Nord.tsx et nord.ts ne diffèrent que par une majuscule : esbuild les confond
const nord = { name: 'nord', setup(b) { b.onResolve({ filter: /\/nord$/ }, (a) => ({ path: join(a.resolveDir, a.path + '.ts') })); } };
const js = (await build({ absWorkingDir: ici, bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', logLevel: 'error', plugins: [nord], define: { 'process.env.NODE_ENV': '"production"', process: '{"env":{}}' }, stdin: { resolveDir: ici, loader: 'tsx', contents: `
  import { hydrateRoot } from 'react-dom/client';
  import { renderToString } from 'react-dom/server';
  import { AuthProvider } from './src/lib/AuthContext';
  import { LeconVue } from './src/components/cours/LeconVue';
  import lecon from './src/lib/cours/lecons/01';
  const page = <AuthProvider><LeconVue lecon={lecon} /></AuthProvider>, hote = document.getElementById('page')!;
  hote.innerHTML = renderToString(page); (window as any).servie = hote.innerText.length;
  hydrateRoot(hote, page, { onRecoverableError: (e) => console.error('hydratation', String(e)) });` } })).outputFiles[0].text;

const nav = await createRequire(import.meta.url)('playwright').chromium.launch(); let bons = 0, rates = 0, jeu = '';
const ok = (quoi, vrai, vu = '') => { if (vrai) bons++; else { rates++; console.log(`  NON ${jeu} : ${quoi}${vu === '' ? '' : ` : ${vu}`}`); } };
/** Ouvre la leçon 1. niveau null : sans compte. `suivi` : ce que le serveur sait déjà de cette leçon. */
async function ouvrir({ niveau = null, suivi = null, ancre = '' } = {}) {
  const ctx = await nav.newContext({ viewport: { width: l, height: 844 }, reducedMotion: 'reduce' }), p = await ctx.newPage(), etat = { suivi, envois: [], panne: false }, moi = { id: 1, email: 'essai@exemple.fr', first_name: 'Essai', user_type: 'email' };
  p.on('pageerror', (e) => ok('aucune erreur', false, e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) ok('aucune erreur', false, m.text().slice(0, 200)); });
  await p.route('**/*', (r) => {
    const q = r.request(), u = new URL(q.url()).pathname, json = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
    if (u === '/lecon/1') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="fr"><body style="margin:0"><main id="page"></main><script src="/page.js"></script></body></html>' });
    if (u === '/page.js') return r.fulfill({ contentType: 'text/javascript', body: js });
    if (u === '/api/espace') return json({ reglages: {}, profil: { niveau, mondes: ['or'] }, moi: { prenom: 'Essai' } });
    if (u === '/api/learn/lessons') return json({ lessons: etat.suivi ? { 'serie/lecon-1': etat.suivi } : {} });
    if (u.startsWith('/api/learn/lessons/')) { if (etat.panne) return r.abort(); const x = q.postDataJSON(); etat.envois.push([u, x]); etat.suivi = { completed_at: '2026-12-24T09:00:00', note_courte: null, ...etat.suivi, quiz_score: x.quiz_score, entiere_le: '2026-12-24T10:00:00' }; return json({ ...etat.suivi, already_completed: true, success: true, message: '' }); }
    return u.startsWith('/api/') ? json(moi) : r.fulfill({ status: 404, body: '' });
  });
  if (niveau !== null) await p.addInitScript((u) => { localStorage.setItem('tdb_token', 'essai'); localStorage.setItem('tdb_user', JSON.stringify(u)); }, moi);
  await p.goto(ICI + ancre); await p.waitForFunction(() => window.servie > 0); await p.waitForTimeout(500);
  const plis = () => p.evaluate(() => [...document.querySelectorAll('article :is(h2,h3) button[aria-expanded]')].map((b) => ({ id: b.closest('section').id, dit: b.innerText.replace(/\s+/g, ' ').trim(), ouvert: b.getAttribute('aria-expanded') === 'true', vu: !document.getElementById(b.getAttribute('aria-controls')).hidden })));
  return { p, etat, plis, lus: () => p.evaluate(() => [document.getElementById('page').innerText.length, window.servie]), dit: (t) => p.getByText(new RegExp(t)).count(), fermer: () => ctx.close() };
}

{ jeu = 'sans compte'; const o = await ouvrir(), [vu, servie] = await o.lus(); ok('rien ne se replie', !(await o.plis()).length); ok('tout le texte reste là', vu >= servie * .98, `${vu} signes sur ${servie}`); ok('ni « Continuer », ni « J’ai tout lu »', !(await o.dit('J’ai tout lu')) && !(await o.p.getByRole('button', { name: /^Continuer/ }).count())); await o.fermer(); }
{ jeu = 'les bases'; const o = await ouvrir({ niveau: 1, suivi: { completed_at: '2026-12-24T09:00:00', note_courte: 67, quiz_score: null, entiere_le: null } }); ok('rien ne se replie', !(await o.plis()).length); ok('l’essentiel n’est pas la leçon', (await o.dit('essentiel vu')) === 1 && !(await o.dit('terminée'))); await o.fermer(); }
{ jeu = 'débutant'; const o = await ouvrir({ niveau: 0, suivi: { completed_at: '2026-12-24T09:00:00', note_courte: null, quiz_score: null, entiere_le: null } }), { p } = o; let x = await o.plis();
  ok('sept parties, puis le vocabulaire', x.length === 8 && x[7].id === 'mots', x.map((y) => y.id).join(' ')); ok('la première est ouverte, les autres attendent', x.every((y, i) => y.ouvert === (i === 0) && y.vu === y.ouvert), x.map((y) => +y.ouvert).join('')); ok('chacune dit sa durée', x.slice(0, 7).every((y) => /\d+ min$/.test(y.dit)) && /\d+ mots$/.test(x[7].dit), x.map((y) => y.dit).join(' | ')); ok('« Essentiel vu »', (await o.dit('essentiel vu')) === 1);
  for (let k = 0; k < 6; k++) { await p.locator('article button:visible', { hasText: /^Continuer$/ }).click(); await p.waitForTimeout(80); x = await o.plis(); ok(`« Continuer » ${k + 1} ouvre la suivante et referme la lue`, x.every((y, i) => y.ouvert === (i === k + 1)), x.map((y) => +y.ouvert).join('')); ok(`la partie ${k + 1} est dite lue`, x[k].dit.startsWith('Lue, '), x[k].dit); ok(`le clavier suit, partie ${k + 2}`, await p.evaluate((id) => document.activeElement?.closest('section')?.id === id, x[k + 1].id)); }
  ok('au bout, plus de « Continuer »', !(await p.locator('article button:visible', { hasText: /^Continuer$/ }).count())); await p.locator(`#${x[0].id} button`).first().click(); ok('une partie se rouvre à la main', (await o.plis())[0].ouvert);
  const fini = p.getByRole('button', { name: 'J’ai tout lu' }); o.etat.panne = true; await fini.click(); await p.waitForTimeout(150); ok('une panne se dit', (await o.dit('Ce n’est pas parti')) === 1 && !(await o.dit('terminée'))); o.etat.panne = false; await fini.click(); await p.waitForTimeout(200);
  ok('« J’ai tout lu » : la leçon entière', JSON.stringify(o.etat.envois) === '[["/api/learn/lessons/serie/lecon-1",{"quiz_score":null,"entiere":true}]]', JSON.stringify(o.etat.envois)); ok('« Terminée »', (await o.dit('Leçon terminée')) === 1 && !(await o.dit('essentiel vu'))); ok('le retour vers l’espace', (await p.locator('a[href="/espace/apprendre"]').count()) >= 1); await o.fermer(); }
{ jeu = 'débutant, venu aux questions'; const o = await ouvrir({ niveau: 0, suivi: null, ancre: '#quiz' }), { p } = o; o.etat.panne = true; ok('la page s’ouvre aux questions', await p.evaluate(() => { const y = document.getElementById('quiz').getBoundingClientRect().top; return y > -2 && y < innerHeight - 200; })); for (let k = 0; k < 5; k++) { await p.locator('#quiz button').first().click(); await p.locator('#quiz button', { hasText: /Question suivante|Voir mon score/ }).click(); await p.waitForTimeout(60); } await p.waitForTimeout(200); ok('une note qui n’est pas partie se garde d’un geste', !o.etat.envois.length && (await o.dit('Ce n’est pas parti')) === 1 && (await o.dit('Garder ma note')) === 1); o.etat.panne = false; await p.getByRole('button', { name: 'Garder ma note' }).click(); await p.waitForTimeout(200); ok('cinq questions : la note part, avec la leçon entière', o.etat.envois.length === 1 && o.etat.envois[0][1].entiere === true && typeof o.etat.envois[0][1].quiz_score === 'number', JSON.stringify(o.etat.envois)); ok('la note se dit', /terminée, quiz \d sur 5/.test(await p.evaluate(() => document.querySelector('.bande')?.innerText || ''))); await o.fermer(); }
console.log(`leçon entière (${l}) : ${bons} bons, ${rates} ratés`); await nav.close(); process.exit(rates ? 1 : 0);
