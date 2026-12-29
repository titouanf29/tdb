// bon-ordre.js : ajouter à une ligne achetée le jour même. « Au stop, en tout » du bon est la perte de la ligne, celle que dit la page, plus celle de l'ajout ; la taxe d'un achat revendu dans la journée est rendue aux deux. Devant le serveur imité. node essais/bon-ordre.js
const { ouvrirVrai, net } = require('./vrai.js'); let bonnes = 0, ratees = 0;
const voir = (quoi, vu, veut) => { const ok = vu !== null && Math.abs(vu - veut) < .011; if (ok) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi} : vu ${vu}, voulu ${veut}`); } };
const nombre = (t) => { const m = /([+−-]?)\s*([\d ]+(?:,\d+)?) €/.exec(net(t || '')); return m ? (m[1] && m[1] !== '+' ? -1 : 1) * parseFloat(m[2].replace(/ /g, '').replace(',', '.')) : null; };
const ligne = { symbol: 'MC.PA', ids: [4], mise: 500, px: 100, prix: 100, jour: -1.5, stop: 90, objectif: 120, frais: 2.5, taxe: 2, taxe_rendue: 2, quantite: 5, depuis: '2026-12-29T09:30:00+00:00', fin: null, mise_fin: null, echeance: null, simple: true, sens: 'LONG', levier: 1, liquidation: null, decouvert: false };
(async () => {
  for (const [rythme, rendue] of [['jour', true], ['semaines', false]]) {
    const o = await ouvrirVrai({ l: 1280, h: 900, heure: '2026-12-29T16:02:10+01:00', niveau: 2, but: 'suivre', rythme, mondes: ['europe'], S: { argent: { especes: 9497, achats: 1, lignes: [ligne] } } }), { p } = o;
    try {
      await o.aller('actif/lvmh/ordre'); await p.waitForTimeout(900); const dans = (racine, nom) => p.evaluate(([r, n]) => { const d = [...document.querySelectorAll(r + ' dl > div')].filter((x) => x.checkVisibility()).find((x) => x.querySelector('dt')?.textContent.replace(/\s+/g, ' ').trim() === n); return d ? d.querySelector('dd').innerText : null; }, [racine, nom]);
      await p.locator('[data-champ="mise"]:visible').first().fill('250'); await p.waitForTimeout(250); const seule = nombre(await dans('.fe-actif', 'Au stop')), haut = nombre(await dans('.fe-actif', 'À l’objectif')), bon = nombre(await dans('.t-boite', 'Au stop, en tout')), bonHaut = nombre(await dans('.t-boite', 'À l’objectif, en tout')), taxe = rendue ? 0 : 1;
      voir(`« ${rythme} », la ligne au stop`, seule, -50 - 2.5 + (rendue ? 2 : 0)); voir(`« ${rythme} », le bon au stop`, bon, seule - 25 - taxe); voir(`« ${rythme} », la ligne à l’objectif`, haut, 100 - 2.5 + (rendue ? 2 : 0)); voir(`« ${rythme} », le bon à l’objectif`, bonHaut, haut + 50 - taxe);
      if (o.erreurs.length) { ratees++; console.log('RATÉ  la page se plaint', JSON.stringify(o.erreurs)); }
    } finally { await o.fermer(); }
  }
  console.log(ratees ? `${ratees} RATÉS sur ${bonnes + ratees}` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack).slice(0, 700)); process.exit(1); });
