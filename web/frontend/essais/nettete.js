// nettete.js <net|trente> : Nord en vraie 3D, sur un téléphone à trois points par pixel. Sa toile garde la finesse de l'écran, même quand l'appareil se limite à trente images par seconde, et elle ne le coupe jamais.
// Les autres essais ouvrent la version légère, dessinée au trait : eux ne peuvent pas voir une toile floue.
const { ouvrir } = require('./vif.js'), jeu = process.argv[2] || 'net', TRENTE = jeu === 'trente';
let rates = 0; const voir = (quoi, vrai, vu) => { if (vrai) console.log('ok   ' + quoi); else { rates++; console.log(`RATÉ ${quoi}${vu === undefined ? '' : ' : ' + JSON.stringify(vu).slice(0, 300)}`); } };
(async () => {
  const o = await ouvrir({ l: 390, h: 700, trois: true, echelle: 3, heure: '2026-12-30T16:30:00+01:00', avant: TRENTE ? () => {
    // trente images par seconde dès l'ouverture, comme un téléphone dont la batterie est faible ; et le site ne sait pas que c'est un essai
    const vrai = window.requestAnimationFrame.bind(window); let faux = 0, base = 0; Object.defineProperty(navigator, 'webdriver', { get: () => !window.__masque, configurable: true });
    window.requestAnimationFrame = (f) => vrai((ms) => { if (!faux) { faux = ms; base = ms; } if (ms !== base) { base = ms; faux += 1000 / 30; } f(faux); });
  } : null }), p = o.p;
  const mesurer = () => p.evaluate(() => { const t = nordEssai.scene.toile, r = t.getBoundingClientRect(); return { sorte: nordEssai.etat.sorte, large: Math.round(r.width), haut: Math.round(r.height), finesse: r.width ? +(t.width / r.width).toFixed(2) : 0, R: Math.round(nordEssai.scene.rayon()) }; });
  try {
    await p.waitForFunction(() => nordEssai.etat.sorte === '3d', null, { timeout: 60000 }); await p.waitForTimeout(2200);
    if (TRENTE) {
      const avant = await mesurer(); voir('la présentation s’ouvre en 3D, à deux points par pixel au moins', avant.sorte === '3d' && avant.finesse >= 2, avant); await p.evaluate(() => { window.__masque = true; }); await p.waitForTimeout(15000);
      const apres = await mesurer(); voir('quinze secondes à trente images : toujours en 3D', apres.sorte === '3d', apres); voir('et aussi net qu’au début', apres.finesse >= avant.finesse * .97, [avant.finesse, apres.finesse]);
    } else {
      // à chaque image, on regarde les quatre bords de sa toile : un bord qui coupe du dessin, alors qu'il reste de la place autour, c'est Nord qu'on ampute
      await p.evaluate(() => {
        window.__coupes = []; window.__images = 0; const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const plein = (t, x, y, l, h) => { g.canvas.width = l; g.canvas.height = h; g.drawImage(t, x, y, l, h, 0, 0, l, h); const d = g.getImageData(0, 0, l, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) n++; return n; };
        (function tour() {
          requestAnimationFrame(tour); const t = nordEssai.scene.toile, hote = t.parentElement; if (t.tagName !== 'CANVAS' || !hote || !t.width) return; const r = t.getBoundingClientRect(), z = hote.getBoundingClientRect(); if (r.width < 4) return; window.__images++;
          const l = []; if (r.left > z.left + 1.5) l.push(['gauche', plein(t, 0, 0, 1, t.height)]); if (r.right < z.right - 1.5) l.push(['droite', plein(t, t.width - 1, 0, 1, t.height)]); if (r.top > z.top + 1.5) l.push(['haut', plein(t, 0, 0, t.width, 1)]); if (r.bottom < z.bottom - 1.5) l.push(['bas', plein(t, 0, t.height - 1, t.width, 1)]);
          for (const [cote, n] of l) if (n > 6) window.__coupes.push([window.__ou, cote, n, Math.round(r.width), Math.round(r.height)]);
        })();
      });
      const etape = async (nom, ms) => { await p.evaluate((n) => { window.__ou = n; }, nom); await p.waitForTimeout(ms); }, bilan = async (nom, seuil) => { const m = await mesurer(); voir(`${nom} : ${m.finesse} points par pixel, toile de ${m.large} sur ${m.haut}`, m.sorte === '3d' && m.finesse >= seuil, m); };
      await bilan('la présentation', 2);
      // il descend toute la page : sa corde, ses sauts, ses atterrissages
      const h = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0, k = 0; y < h - 700; y += 620, k++) { await p.evaluate((q) => { window.__ou = 'présentation, écran ' + q[1]; scrollTo({ top: q[0], behavior: 'smooth' }); }, [y, k]); await p.waitForTimeout(620); }
      await etape('inscription', 0); await o.compte({ monde: 'usa', niveau: 0, visite: true }); await etape('visite', 0); for (let k = 0; k < 4; k++) { const b = await p.$('.v-carte.la .rond-fort'); if (b) await b.click({ force: true }).catch(() => {}); await p.waitForTimeout(1500); } await bilan('la visite', 2);
      if (await p.$('.v-passer')) await p.click('.v-passer').catch(() => {}); await p.waitForTimeout(1500); await etape('accueil', 900); await bilan('l’accueil', 2.9);
      // ses grands gestes, l'un après l'autre
      for (const m of ['fete', 'saute', 'rit', 'parle', 'cherche', 'peine', 'dort']) { await p.evaluate((x) => { window.__ou = 'geste ' + x; try { nordEssai.scene.nord.userData.dire(x, 2); } catch { /* cette humeur n'existe pas */ } }, m); await p.waitForTimeout(900); }
      await p.evaluate(() => { window.__ou = 'accueil, plus bas'; scrollTo({ top: 900, behavior: 'smooth' }); }); await p.waitForTimeout(3200); await bilan('sur la barre du bas', 2.9);
      await o.aller('nord'); await etape('nord', 900); await bilan('la page de Nord', 2.9); await o.aller('actif/aapl'); await etape('fiche', 1300); await bilan('la fiche d’Apple', 2.9);
      const r = await p.evaluate(() => ({ coupes: window.__coupes, images: window.__images })), par = {}; for (const [ou, cote, n] of r.coupes) par[`${ou} (${cote})`] = Math.max(par[`${ou} (${cote})`] || 0, n); voir(`sa toile ne le coupe jamais, sur ${r.images} images`, !r.coupes.length, par);
      const minis = await p.evaluate(() => [...document.querySelectorAll('[data-mini] img, [data-humeur] img')].filter((i) => i.getBoundingClientRect().width > 4).map((i) => [i.className, i.naturalWidth, Math.round(i.getBoundingClientRect().width)])); voir('ses petits portraits ont de quoi remplir l’écran', minis.every(([, n, l]) => n >= l * 2), minis);
    }
    voir('aucune erreur dans la page', !o.erreurs.length, o.erreurs);
  } finally { await o.fermer(); }
  console.log(rates ? `${rates} ratés` : 'tout est bon'); process.exit(rates ? 1 : 0);
})().catch((e) => { console.log('ARRÊT ' + String(e.stack).slice(0, 900)); process.exit(1); });
