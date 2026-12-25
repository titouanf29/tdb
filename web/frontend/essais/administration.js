// node essais/administration.js [largeur] : les gestes du propriétaire dans l'administration, au téléphone (390) ou à l'ordinateur (1440).
// Il faut le site entier et une base d'essai : PORT_ESSAI (3000), et MAIL et MDP d'un compte de l'équipe. L'essai crée sa personne, puis la supprime ; il ne ferme
// jamais le site pour de vrai. tous.mjs ne le lance pas : il n'a que la façade.
const { chromium } = require('playwright'), E = process.env, L = +(process.argv[2] || 390), TEL = L < 820, SITE = 'http://localhost:' + (E.PORT_ESSAI || 3000);
const QUI = `essai${Date.now()}@exemple.fr`, NOM = 'Zoé', net = (s) => (s || '').replace(/[\u202f\u00a0]/g, ' ').replace(/\s+/g, ' ').trim(); let bons = 0, rates = 0;
const voir = (nom, ok, vu = '') => { if (ok) return bons++; rates++; console.log('NON', nom, typeof vu === 'string' ? vu : JSON.stringify(vu)); };

(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: L, height: TEL ? 844 : 860 }, hasTouch: TEL, isMobile: TEL, timezoneId: 'Europe/Paris', locale: 'fr-FR' }), p = await c.newPage(); p.setDefaultTimeout(15000);
  // La vraie connexion pose un cookie, où le verrou du site reconnaît l'équipe ; la page, elle, lit le jeton.
  const moi = await (await c.request.post(SITE + '/api/auth/login', { data: { email: E.MAIL, password: E.MDP, remember_me: true } })).json(); if (!moi.access_token) throw new Error('pas de connexion : donnez MAIL et MDP d’un compte de l’équipe');
  await c.addInitScript(([k, u]) => { localStorage.setItem('tdb_token', k); localStorage.setItem('tdb_user', JSON.stringify(u)); }, [moi.access_token, moi.user]);
  const elle = await (await fetch(SITE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: QUI, password: `Essai-${Date.now()}`, first_name: NOM, majeur: true, cgu_version: 'essai' }) })).json(), ID = elle.user?.id; if (!ID) throw new Error('la personne d’essai n’a pas pu être créée : ' + JSON.stringify(elle));

  const envois = []; p.on('request', (r) => { if (r.method() !== 'GET' && /\/api\/(community\/)?admin\//.test(r.url())) envois.push(`${r.method()} ${r.url().replace(/^.*\/api/, '/api')} ${r.postData() || ''}`); });
  p.on('pageerror', (e) => voir('une erreur dans la page', false, String(e).slice(0, 300)));
  // Sur une machine chargée, une réponse tarde : on l'attend, plutôt que de compter sur une durée.
  const enVol = new Set(); p.on('request', (r) => { if (r.url().includes('/api/')) enVol.add(r); }); for (const e of ['requestfinished', 'requestfailed']) p.on(e, (r) => enVol.delete(r));
  const repos = async (ms) => { await p.waitForTimeout(ms); for (let i = 0; enVol.size && i < 100; i++) await p.waitForTimeout(100); await p.waitForTimeout(80); };
  const aller = async (ou) => { await p.goto(SITE + ou, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('nav[aria-label="Administration"]'); await repos(1200); };
  const toucher = async (quoi, dans = 'body', ms = 700) => { const x = p.locator(dans).locator('button, a, summary').filter({ hasText: quoi }).locator('visible=true').first(); await x.scrollIntoViewIfNeeded(); await (TEL ? x.tap() : x.click()); await repos(ms); };
  // Ce qui est sous les yeux : l'élément tient dans l'écran.
  const vu = (sel, texte) => p.evaluate(([s, t]) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.innerText.replace(/\s+/g, ' ').includes(t)), r = e?.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= 0 && r.top < innerHeight - 20; }, [sel, texte]);
  const foyer = () => p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { id: e.id, mot: e.innerText?.replace(/\s+/g, ' ').trim().slice(0, 60) || '', dans: r.top >= 0 && r.top < innerHeight, dialogue: !!e.closest('[role=dialog]') }; });
  const adresse = () => { const u = new URL(p.url()); return u.pathname + u.search; }, texte = async (sel) => net(await p.locator(sel).first().innerText()), bloc = (titre) => `section:has(h2:text-is("${titre}"))`;

  try {
    // ── La rubrique ouverte reste lisible sous la souris ──
    await aller('/admin?section=usages');
    const ici = 'nav[aria-label="Administration"] [aria-current]', contraste = () => p.evaluate((s) => { const l = (c) => { const [r, v, b] = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * v + .0722 * b; }, e = document.querySelector(s), k = getComputedStyle(e), a = l(k.color), f = l(k.backgroundColor), plein = !/rgba\(.*, 0?\.\d+\)/.test(k.backgroundColor); return { mot: e.innerText, taux: plein ? (Math.max(a, f) + .05) / (Math.min(a, f) + .05) : 0 }; }, ici);
    await p.hover(ici); await p.waitForTimeout(400); const k = await contraste(); voir('la rubrique ouverte, sous la souris', k.taux >= 4.5, k);
    const menu = await p.evaluate(() => [...document.querySelectorAll('nav[aria-label="Administration"] button')].filter((x) => { const m = document.createRange(), n = x.querySelector('strong')?.getBoundingClientRect(); m.selectNodeContents(x.querySelector('span')); const r = m.getBoundingClientRect(); return r.right > (n ? n.left : x.getBoundingClientRect().right); }).map((x) => x.innerText)); voir('un mot du menu est couvert', !menu.length, menu);

    // ── La fiche d'une personne : la question sous les yeux, le curseur dedans ──
    await aller('/admin?section=users'); await p.fill('input[type=search]', QUI); await repos(1000); await toucher(QUI, 'main', 1200); voir('sa fiche a son adresse', adresse() === `/admin?section=users&compte=${ID}`, adresse());
    voir('« Venues » en mots simples', /Venues 1 jour depuis son inscription/.test(await texte('[role=dialog]')) && !/dont 1/.test(await texte('[role=dialog]')), await texte('[role=dialog] dl'));
    await toucher('Autres gestes', '[role=dialog]');
    await toucher('Supprimer le compte', '[role=dialog]'); let f = await foyer(); voir('« Supprimer le compte » : la question', await vu('[role=dialog] h3', 'Supprimer le compte de')); voir('« Supprimer le compte » : le curseur', f.id === 'f-supprimer' && f.dans, f);
    voir('« Supprimer définitivement » attend l’adresse', await p.locator('[role=dialog] button[type=submit]').isDisabled());
    for (let i = 0; i < 6; i++) await p.keyboard.press('Tab'); voir('la touche Tab reste dans la fiche', (await foyer()).dialogue, await foyer());
    await toucher('Annuler', '[role=dialog]'); f = await foyer(); voir('« Annuler » ramène au bouton', f.mot === 'Supprimer le compte' && f.dans, f);
    await toucher(/^Remettre à/, '[role=dialog]'); f = await foyer(); voir('« Remettre à 10 000 € » : la question', /^Remettre Zoé à 10 000 €/.test(f.mot) && f.dans, f); await toucher('Annuler', '[role=dialog]');
    voir('rien n’est parti sans confirmation', !envois.length, envois);
    await toucher(/^Suspendre$/, '[role=dialog]'); voir('« Suspendre » : le curseur', (await foyer()).id === 'f-motif', await foyer()); await p.keyboard.type('Un essai'); await toucher('Suspendre ce compte', '[role=dialog]', 1500);
    voir('la fiche dit que c’est fait', /C’est fait : ce compte est suspendu/.test(await texte('[role=dialog]')) && envois.length === 1, envois.splice(0)); await toucher('Rouvrir le compte', '[role=dialog]'); await toucher('Rouvrir ce compte', '[role=dialog]', 1500); envois.length = 0;

    // ── Le journal : des noms, un lien, jamais deux fois la même ligne ──
    await aller('/admin?section=operations'); const J = bloc('Journal des actions'), lignes = (await p.locator(J + ' li').allInnerTexts()).map(net); voir('le journal nomme la personne', lignes[0]?.startsWith(`${NOM} (${QUI})`), lignes.slice(0, 2));
    voir('le journal parle français', !lignes.some((l) => /#\d|[a-z]+_[a-z]+|\buser\b/.test(l)), lignes.filter((l) => /#\d|[a-z]+_[a-z]+|\buser\b/.test(l))); voir('une ligne du journal est là deux fois de suite', !lignes.some((l, i) => l === lignes[i + 1]), lignes);
    await toucher(new RegExp(`^${NOM}$`), J, 1500); voir('le nom mène à la fiche', adresse() === `/admin?section=users&compte=${ID}` && (await foyer()).dialogue, adresse());

    // ── L'annonce : un aperçu, puis « Envoyer à tous » ou « Annuler » ──
    await aller('/admin?section=operations'); const A = bloc('Écrire à tout le monde'), MOT = `Un essai de l’administration, ${Date.now()}.`; await p.fill('#a-texte', MOT); await toucher('Diffuser l’annonce', A); let d = await texte('[role=dialog]');
    voir('l’aperçu montre le mot, et à combien de personnes il va', d.includes(MOT) && /Envoyer cette annonce à \d+ personnes? \?/.test(d), d); await toucher('Annuler', '[role=dialog]'); voir('« Annuler » n’envoie rien', !envois.length && await p.inputValue('#a-texte') === MOT, envois);
    await toucher('Diffuser l’annonce', A); await toucher('Envoyer à tous', '[role=dialog]', 1500); voir('« Envoyer à tous » envoie une fois', envois.length === 1 && envois[0].startsWith('POST /api/admin/broadcast '), envois.splice(0)); envois.length = 0;
    const jeter = p.locator(A + ' li').filter({ hasText: MOT }).locator('button'); await jeter.scrollIntoViewIfNeeded(); await jeter.click(); await repos(700); voir('supprimer une annonce se confirme', !envois.length && await vu('[role=dialog] h2', 'Supprimer cette annonce'), envois); await toucher(/^Supprimer$/, '[role=dialog]', 1500);
    voir('l’annonce est partie', envois.length === 1 && !(await texte(A)).includes(MOT), envois); envois.length = 0;

    // ── « À faire » mène au bon endroit : Nord en panne, avec ce qui manque et à qui le confier ──
    await p.route('**/api/admin/ai-health', (r) => r.fulfill({ json: { ok: false, serving: null, raison: 'sans_cle', providers: [{ provider: 'service', ok: false, detail: 'CLE_ESSAI absente' }] } }));
    await aller('/admin'); await toucher('Nord ne répond pas', 'main', 2500); const N = bloc('Nord et les questions libres'); voir('la ligne sur Nord mène à son bloc', /voir=nord/.test(adresse()) && await vu('h2', 'Nord et les questions libres') && /^Nord et les questions libres/.test((await foyer()).mot), [adresse(), await foyer()]);
    const n = await texte(N); voir('le bloc dit ce qui manque et à qui le confier', /Il manque la clé de l’IA\. À confier à la personne qui gère le serveur\./.test(n), n); voir('le détail technique est replié', !(await p.locator(N).getByText('CLE_ESSAI').isVisible())); await p.unroute('**/api/admin/ai-health');

    // ── Un message signalé, un actif demandé : chaque bouton tient dans la carte, et rien ne se supprime sans demander ──
    const hier = new Date(Date.now() - 864e5).toISOString(), SIGNALES = '**/api/community/admin/signalements**', DEMANDES = '**/api/admin/asset-requests**'; let signales = [{ message_id: 1, nb: 3, dernier: hier, content: 'Un message que trois personnes ont signalé', created_at: hier, user_id: ID, username: 'zoe', email: QUI, masque: true, motifs: ['Insultes'] }];
    await p.route(SIGNALES, (r) => { if (r.request().method() === 'POST') { signales = []; return r.fulfill({ json: { success: true } }); } return r.fulfill({ json: { signalements: signales } }); });
    await p.route(DEMANDES, (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 422, json: { detail: "Aucun prix trouvé avec le code ZZZ." } }) : r.fulfill({ json: { requests: [{ id: 1, user_id: ID, email: QUI, first_name: NOM, symbol: 'ZZZ', reason: 'Je la suis', status: 'pending', created_at: hier }], total: 1 } })));
    await aller('/admin?section=support&voir=signalements'); const S = bloc('Messages signalés'), D = bloc('Actifs demandés');
    const dehors = () => p.evaluate(() => [...document.querySelectorAll('main section :is(button, a, input, select, textarea)')].filter((x) => { const r = x.getBoundingClientRect(), c = x.closest('section').getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1); }).map((x) => x.innerText || x.id)); voir('un bouton sort de sa carte', !(await dehors()).length && await p.locator(D + ' button').count() === 4, [await dehors(), await p.locator(D + ' button').allInnerTexts()]);
    await toucher('Le supprimer', S); voir('supprimer un message signalé se confirme', !envois.length && await vu('[role=dialog] h2', 'Supprimer ce message'), envois); await toucher('Supprimer le message', '[role=dialog]', 1200); voir('le message est supprimé, et l’écran le dit', envois.join() === 'POST /api/community/admin/signalements/1 {"action":"supprimer"}' && await vu('[role=status]', 'C’est fait'), envois); envois.length = 0;
    await toucher('Demander une précision', D); voir('« Demander une précision » : le curseur', (await foyer()).id === 'demande-1-mot' && (await foyer()).dans, await foyer()); await toucher('Annuler', D); voir('« Annuler » referme la question', (await foyer()).mot === 'Demander une précision' && !envois.length, await foyer());
    await toucher('Ajouter au site', D); await toucher(`Ajouter et prévenir ${NOM}`, D, 1200); voir('un code sans prix : le refus se lit au-dessus du bouton', await vu('[role=alert]', 'Aucun prix trouvé avec le code ZZZ') && !(await dehors()).length, await texte(D)); await p.unroute(SIGNALES); await p.unroute(DEMANDES); envois.length = 0;

    // ── « Est-ce que les gens reviennent ? » : une réponse, avec le chiffre ──
    const demain = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    for (const [r, dit] of [[{ inscrits: 28, revenus: 5, du_jour: 5, premier_chiffre: demain }, '5 personnes sur 28 sont déjà revenues. Premier vrai chiffre demain'], [{ inscrits: 28, revenus: 1, du_jour: 5, premier_chiffre: demain }, '1 personne sur 28 est déjà revenue.'],
      [{ inscrits: 12, revenus: 0, du_jour: 2, premier_chiffre: demain }, 'Pas encore : personne n’est revenu, sur 12 inscrits.'], [{ inscrits: 3, revenus: 0, du_jour: 3, premier_chiffre: demain }, 'Trop tôt pour le dire : les 3 personnes inscrites sont arrivées aujourd’hui.']]) {
      await p.route('**/api/admin/retention', async (x) => { const vrai = await x.fetch(); await x.fulfill({ response: vrai, json: { ...await vrai.json(), reponse: r } }); });
      await aller('/admin?section=retention'); const t = net(await p.locator('main').innerText()); voir(`${r.revenus} revenus sur ${r.inscrits}`, t.includes(`Est-ce que les gens reviennent ? ${dit}`) && !(r.revenus && /pas encore/i.test(t)), t.slice(t.indexOf('Est-ce que'), t.indexOf('Est-ce que') + 260)); await p.unroute('**/api/admin/retention');
    }

    // ── Fermer le site : la question d'abord, et cela marche même si le réglage n'a jamais été touché ──
    const O = bloc('Ouvert ou fermé'); await p.route('**/api/admin/settings', (r) => r.fulfill({ status: 500, json: { detail: 'essai' } })); await aller('/admin?section=operations'); voir('des réglages illisibles se disent, sans rien affirmer', /n’ont pas pu être lus/.test(await texte(O)) && !/Le site est (ouvert|fermé)/.test(await texte(O)), await texte(O)); await p.unroute('**/api/admin/settings');
    const regles = {}, poses = []; await p.route('**/api/admin/settings', (r) => { if (r.request().method() === 'POST') { const { key, value } = r.request().postDataJSON(); regles[key] = value; poses.push(`${key}=${value}`); return r.fulfill({ json: { success: true } }); } return r.fulfill({ json: { settings: Object.entries(regles).map(([key, value]) => ({ key, value })) } }); });
    await aller('/admin?section=operations'); voir('un réglage jamais touché : tout est ouvert', /Le site est ouvert/.test(await texte(O)) && /Les inscriptions sont ouvertes/.test(await texte(O)), await texte(O));
    for (const [bouton, pose, ferme, rouvrir, repose] of [['Fermer le site', 'maintenance_mode=true', 'Le site est fermé au public', 'Rouvrir le site', 'maintenance_mode=false'], ['Fermer les inscriptions', 'registration_enabled=false', 'Les inscriptions sont fermées', 'Rouvrir les inscriptions', 'registration_enabled=true']]) {
      await toucher(bouton, O); voir(`« ${bouton} » demande d’abord`, !poses.length && await vu('[role=dialog] h2', bouton), poses); await toucher(bouton, '[role=dialog]', 1200); voir(`« ${bouton} » marche au premier essai`, poses.join() === pose && (await texte(O)).includes(ferme), [poses, await texte(O)]); poses.length = 0;
      if (pose.startsWith('maintenance')) { await toucher('Comptes', 'nav[aria-label="Administration"]', 1200); voir('chaque rubrique rappelle que le site est fermé', await vu('main section', 'Le site est fermé au public')); await toucher('Le site', 'nav[aria-label="Administration"]', 1200); }
      await toucher(rouvrir, O, 1200); voir(`« ${rouvrir} »`, poses.join() === repose, poses); poses.length = 0;
    }
    await p.unroute('**/api/admin/settings'); envois.length = 0;

    // ── Supprimer la personne d'essai, par la fiche ──
    await aller(`/admin?section=users&compte=${ID}`); await toucher('Autres gestes', '[role=dialog]'); await toucher('Supprimer le compte', '[role=dialog]'); await p.keyboard.type(QUI); await toucher('Supprimer définitivement', '[role=dialog]', 2000);
    voir('la suppression se dit dans la liste', /Le compte de Zoé est supprimé\./.test(await texte('main')) && await p.locator('[role=dialog]').count() === 0, envois);

    // ── La page introuvable dit son nom dans l'onglet ──
    await p.goto(SITE + '/une-page-qui-n-existe-pas', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500); voir('le titre de la page introuvable', (await p.title()).startsWith('Page introuvable'), await p.title());
  } catch (e) { voir('l’essai s’est arrêté', false, String(e.message).slice(0, 600)); await p.screenshot({ path: require('path').join(__dirname, 'vues', `administration-${L}.jpg`), type: 'jpeg', quality: 80 }).catch(() => {}); }
  finally { await fetch(SITE + '/api/admin/users/action', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + moi.access_token }, body: JSON.stringify({ user_id: ID, action: 'delete' }) }).catch(() => {}); await b.close(); }
  console.log(`administration ${L} : ${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', e.message); process.exit(1); });
