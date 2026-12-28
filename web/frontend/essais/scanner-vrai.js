// scanner-vrai.js : le scanner avec un compte connecté, devant un serveur imité (vrai.js) : l'heure d'une nouvelle, une source muette, un serveur lent, vide ou en panne, un onglet caché, le clavier, la touche Retour. node essais/scanner-vrai.js [0|1|2] [390|1280]
const { ouvrirVrai, net } = require('./vrai.js'), [niv = '1', l = '1280'] = process.argv.slice(2), simple = niv === '0', sec = niv === '2', tel = l === '390';
let faux = 0; const voir = (quoi, vrai, vu = '') => { console.log(`${vrai ? 'ok   ' : 'RATÉ '} ${quoi}${vrai ? '' : '\n      eu : ' + (typeof vu === 'string' ? vu : JSON.stringify(vu)).slice(0, 700)}`); if (!vrai) faux++; };
const F = '.fe-occasions:not(.part) ', B = '.e-occasions:not(.part) ', AUJ = '2026-12-28T', NEWS = (titre, h, source = 'AFP') => ({ id: titre, titre, source, lien: 'https://exemple.fr/article', heure: `${AUJ}${h}:00+01:00` });
(async () => {
  // Tesla a sa nouvelle ; d'Apple, la source n'a rien pu dire ; des autres, personne ne parle
  const S = { delai: () => 0, depeches: (s) => (s === 'TSLA' ? [NEWS('Tesla annonce des ventes record au quatrième trimestre', '14:05')] : s === 'AAPL' ? undefined : []), titres: [{ id: 'm1', titre: 'Airbus décroche une commande record', source: 'Investing.com', lien: 'https://exemple.fr/airbus', heure: `${AUJ}09:10:00+01:00` }] };
  const o = await ouvrirVrai({ niveau: +niv, l: +l, h: tel ? 844 : 800, S }), { p } = o, dormir = (ms) => p.waitForTimeout(ms), titre = () => o.lire(F + '.oc-zone .oc-titre'), zone = () => o.lire(F + '.oc-zone');
  const noms = () => p.$$eval(F + (sec ? '.oc-table tr[data-ligne]' : '.oc-carte'), (x) => x.map((y) => y.dataset.ligne || y.getAttribute('aria-label').split(',')[0])), carte = (nom) => p.evaluate(([f, n]) => { const x = [...document.querySelectorAll(f + '.oc-carte')].find((y) => y.getAttribute('aria-label').startsWith(n)); return x ? x.innerText : ''; }, [F, nom]).then(net);
  const attendre = (f, ms = 6000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false), taper = async (t) => { await p.fill(F + '.oc-champ input', t); await p.press(F + '.oc-champ input', 'Enter'); }, lus = () => o.demandes.filter((d) => d.quoi.startsWith('/api/market/tableau')).length;
  const pret = () => attendre(() => { const f = document.querySelector('.fe-occasions:not(.part)'); return f && f.querySelector('.oc-zone .oc-titre') && !f.querySelector('.oc-zone .att-lignes,.oc-pret.va'); }), foyer = () => p.evaluate(() => { const e = document.activeElement; return `${e.tagName} ${e.className} ${e.textContent.trim().slice(0, 40)}`; });

  /* ---------- 1. l'heure d'une nouvelle, et ce que l'on dit quand la source se tait ---------- */
  await o.aller('occasions/jour/usa'); await pret(); await dormir(300); const N = await noms();
  voir('la liste est là, avec les plus marqués d’abord', N.length > 2 && /tsla|Tesla/.test(N[0]), N);
  if (sec) { await p.click(F + '.oc-table tr[data-ligne="tsla"] th button'); await dormir(500); } const T1 = sec ? await o.lire(F + '.oc-plus') : await carte('Tesla');
  voir('la nouvelle dit son journal et son heure', /AFP, 14 h 05\. Lire l’article/.test(T1), T1); voir('elle se dit avec nos mots, pas ceux du journal', !/ventes record au quatrième trimestre/.test(T1), T1);
  voir('jamais « undefined », ni « NaN », ni « null »', !/undefined|NaN|\bnull\b/.test(await o.lire(F)), (await o.lire(F)).match(/.{60}(?:undefined|NaN|null).{40}/)?.[0]);
  if (!sec) { const muet = /Rien de neuf/.test(await carte('Nvidia')); voir('personne n’en parle : « rien de neuf »', muet, await carte('Nvidia')); }
  await taper('Apple'); await attendre(() => /Apple/.test(document.querySelector('.fe-occasions:not(.part) .oc-dit')?.innerText || '')); await dormir(300); const ap = await o.lire(F + '.oc-parole'); voir('la source n’a pas répondu : « pas encore lue », pas « rien de neuf »', /Pas encore lue/.test(ap) && !/Rien de neuf/.test(ap), ap);
  await p.click(F + '[data-oc-oter]');

  /* ---------- 2. une nouvelle que la personne a lue ---------- */
  await taper('Tesla annonce des ventes record au quatrième trimestre'); await attendre(() => /lu votre nouvelle/.test(document.querySelector('.fe-occasions:not(.part) .oc-parole')?.innerText || '')); await dormir(300); const lu = await o.lire(F + '.oc-parole'); voir('un titre que le site a reçu est reconnu, avec sa source', /bien paru/.test(lu) && /AFP, 14 h 05/.test(lu), lu);
  await taper('Apple va ouvrir trente usines en Europe'); await dormir(900); const nu = await o.lire(F + '.oc-parole'); voir('sans ses nouvelles, on ne dit pas qu’un titre est introuvable', /je ne peux pas vérifier/.test(nu) && !/Je ne la retrouve pas/.test(nu), nu); await p.click(F + '[data-oc-oter]');

  /* ---------- 3. un nom, et des réglages dans la même phrase ---------- */
  await taper('nvidia de 16h à 18h'); await dormir(900); voir('un nom sans majuscule, et ses heures', /Nvidia/.test(await o.lire(F + '.oc-dit')) && (await o.ou()) === 'occasions/jour/usa/16-18', [await o.ou(), await o.lire(F + '.oc-dit')]);
  await taper('Tesla à la baisse sur une semaine'); await dormir(1200); const L3 = await zone(); voir('la liste suit les mots compris', (await o.ou()) === 'occasions/semaine/usa/baisse' && !/position longue/i.test(L3.replace(/Longue :.*?inverse\./, '')), [await o.ou(), L3.slice(0, 300)]);
  await taper('hsbc ce matin'); await dormir(1200); const hs = await o.lire(F + '.oc-parole'); voir('un sigle du catalogue, tapé sans majuscule', /HSBC/.test(hs) && !/pas reconnu/.test(hs), hs); await taper('zoulou ce matin'); await dormir(1800); const zo = await o.lire(F); voir('un mot inconnu se dit', /Je n’ai pas reconnu « zoulou »/.test(zo), zo.slice(0, 400));

  /* ---------- 4. un serveur lent : la liste arrive, sans rien toucher ; les nouvelles en retard aussi ---------- */
  await o.aller('occasions/jour/europe/20-24'); await pret(); voir('l’Europe dort à ces heures-là', /Rien à trier/.test(await titre()), await zone());
  S.depeches = (s) => (s === 'BTC-USD' ? [NEWS('Le Bitcoin bondit après une annonce de la Fed', '15:20', 'Investing.com')] : []);
  S.delai = (c, q) => (c.endsWith('/tableau') && q.get('monde') === 'crypto' ? 1500 : c === '/api/presse/actifs' ? 3200 : 0); await p.click(F + '[data-oc-mettre="marche:crypto"]'); await dormir(200); voir('« Voir les cryptos » répond tout de suite', /Je cherche/.test(await titre()) && /oc-titre/.test(await foyer()), [await titre(), await foyer()]);
  await pret(); await dormir(200); voir('puis montre les cryptos, sans que l’on touche à rien', (await noms()).some((x) => /Bitcoin|btc/.test(x)), await noms());
  if (!sec) { const avant = await carte('Bitcoin'); voir('en attendant ses nouvelles, on le dit', /Pas encore lue/.test(avant), avant); const la = await attendre(() => /Investing\.com, 15 h 20/.test(document.querySelector('.fe-occasions:not(.part) .oc-zone')?.innerText.replace(/[\u202f\u00a0]/g, ' ') || ''), 6000); voir('en retard, elles se posent toutes seules', la, await carte('Bitcoin')); }

  /* ---------- 5. jamais sous le doigt de quelqu'un ---------- */
  S.delai = () => 0; await o.aller('occasions/jour/usa'); await pret(); const b1 = sec ? '.oc-table tr[data-ligne] button' : '.oc-carte .oc-gestes .bouton'; await p.focus(F + b1); const f0 = await foyer(), n0 = lus(); await o.passer(5); voir('une relecture d’elle-même ne prend pas la main', (await foyer()) === f0 && lus() > n0, [f0, await foyer(), n0, lus()]);
  S.ligne = (s, y) => (s === 'MSFT' ? { ...y, jour: 9, p5: 12 } : y); await o.passer(5); voir('ni ne change la liste sous ses yeux', !/Microsoft/.test(await zone()), await zone()); await p.evaluate(() => document.activeElement.blur()); await dormir(400); voir('elle se pose quand la personne est partie', /Microsoft/.test(await zone()), (await zone()).slice(0, 300)); S.ligne = null;

  /* ---------- 6. un onglet caché vingt minutes ---------- */
  await o.cacher(true); const n1 = lus(); await o.passer(20); voir('caché, il ne demande rien', lus() === n1, lus() - n1); await o.cacher(false); await dormir(900); voir('de retour, il relit', lus() > n1, lus() - n1); const h1 = await o.lire(F + '.oc-jour'); voir('et la carte du jour dit l’heure qu’il est', /Il est 16 h 3\d/.test(h1), h1);

  /* ---------- 7. un serveur qui redémarre, puis une panne ---------- */
  S.ligne = () => null; await o.aller('occasions/jour/usa'); await dormir(1500); voir('sans aucun chiffre, on n’affirme pas que c’est calme', /Les chiffres arrivent/.test(await titre()) && !/calme|ordinaire/i.test(await zone()), await zone()); voir('et la mission du jour n’est pas cochée', !o.demandes.some((d) => /daily_scan/.test(d.corps)), o.demandes.filter((d) => d.corps).map((d) => d.corps.slice(0, 80)));
  S.ligne = null; await o.passer(5); await pret(); voir('les chiffres là, la liste aussi', (await noms()).length > 2, await zone());
  S.casse = (c) => (c.endsWith('/tableau') ? 503 : 0); await o.aller('occasions/jour/crypto'); await dormir(1200); voir('en panne, on le dit', /Je n’ai pas pu chercher/.test(await titre()), await zone()); S.casse = null; await p.click(F + '[data-encore]'); await dormir(300); await pret(); voir('« Réessayer » suffit', (await noms()).length > 1, await zone());

  /* ---------- 8. la touche Retour, depuis Marchés ---------- */
  await o.aller('marches'); await dormir(700); await p.click('.fe-marches:not(.part) [data-scan]'); await pret(); await dormir(500); voir('lancé depuis Marchés', /^occasions\//.test(await o.ou()), await o.ou()); await p.goBack(); await dormir(900); voir('Retour rend Marchés, du premier coup', (await o.ou()) === 'marches', await o.ou());

  /* ---------- 9. le tableau : la ligne que personne n'avait demandée ---------- */
  if (sec) { S.depeches = (s) => (s === 'BA' ? [NEWS('Boeing gagne un contrat géant avec la France', '15:40')] : []); await o.aller('occasions/jour/usa'); await pret(); const nn = await noms(), der = nn.at(-1); await p.click(F + `.oc-table tr[data-ligne="${der}"] th button`); await dormir(900); const d9 = await o.lire(F + '.oc-plus'); voir('une ligne ouverte loin dans le tableau a lu ses nouvelles', !/Pas encore lue/.test(d9), [der, d9]); }

  /* ---------- 10. refermée par la veille du serveur : on l'apprend au retour, une seule fois ---------- */
  const FERMEE = (id, symbol, nom, plus) => ({ id, symbol, nom, sens: 'LONG', mise: 250, fin: null, neuve: false, ...plus }), T10 = FERMEE(31, 'TSLA', 'Tesla', { raison: 'heure', sens: 'SHORT', gain: 4.2, le: `${AUJ}15:31:02.120000+01:00`, fin: `${AUJ}15:30:00+01:00` }), vente = FERMEE(30, 'NVDA', 'Nvidia', { raison: 'vous', gain: 3, le: `${AUJ}15:50:00+01:00` });
  const bref = () => o.lire('.mot-bref'); S.argent = { fermees: [vente, T10] }; await o.aller('accueil'); await dormir(900); voir('de retour, on apprend qu’elle s’est refermée', /Tesla : position refermée à 15 h 30, comme prévu\. \+4,20 €\./.test(await bref()), await bref());
  await o.aller('marches'); await dormir(900); voir('une seule fois', !/Tesla/.test(await bref()), await bref());
  S.argent = { fermees: [FERMEE(33, 'AAPL', 'Apple', { raison: 'stop', gain: -6.1, le: `${AUJ}16:20:00.5+01:00` }), vente, T10] }; await o.cacher(true); await o.passer(60); await o.cacher(false); await dormir(1200); voir('la page restée ouverte le dit aussi, en revenant', /Votre stop a vendu Apple : −6,10 €\. Il a fait son travail\./.test(await bref()), await bref());

  voir('rien n’est parti ailleurs, rien n’a planté', !o.erreurs.filter((e) => !/503/.test(e)).length, o.erreurs);
  if (process.env.V) await o.photo(`${process.env.V}sv-${niv}-${l}.jpg`); await o.fermer(); console.log(faux ? `${faux} ratés` : 'tout est bon'); process.exit(faux ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack || e).slice(0, 900)); process.exit(1); });
