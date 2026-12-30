// inscrire.js <prefixe> <l> <h> <pas ms> <durée ms> [monde] : crée un vrai compte, puis filme la visite, une image toutes les <pas> ms.
// Quatre étapes : ses marchés, son niveau (une touche suffit), son compte (déjà rempli sur la page seule), les deux accords.
// env : LEGERE=1, CALME=1, HEURE, FAIRE="ms:touche|passer|suite|fleche|retour|echap" (plusieurs, séparés par des virgules), DEPUIS=ms (début des images), DITS=1 (relevé des arrêts)
const ouvrir = require('./base.js'), [, , nom, l, h, pas = 250, duree = 9000, monde = 'europe'] = process.argv;
module.exports = async function compte(o, m = 'europe', niveau = 0) {
  const { p } = o, envoyer = () => p.evaluate(() => document.querySelector('.carte-entree form, form.carte-entree').requestSubmit()); await o.avancer(1500);
  await p.evaluate((x) => { for (const c of document.querySelectorAll('.etape:not(.part) [name="monde"]')) if (c.checked !== (c.value === x)) c.click(); }, m);
  await o.avancer(700); await envoyer(); await o.avancer(700); await p.evaluate((n) => document.querySelector(`.etape:not(.part) [data-niveau="${n}"]`).click(), niveau);
  await o.avancer(1000); await envoyer(); await o.avancer(700); await p.evaluate(() => document.querySelectorAll('.etape:not(.part) .case-accord input').forEach((c) => c.click())); await envoyer();
};
if (require.main === module) (async () => {
  const o = await ouvrir({ l: +l, h: +h, dist: process.env.DIST || require('path').join(__dirname, '../seule'), hash: '#/inscription' }), { p } = o; await module.exports(o, monde);
  for (let i = 0; i < 400 && !(await p.evaluate(() => !!document.querySelector('.fe-accueil'))); i++) await o.avancer(48);
  const faire = (process.env.FAIRE || '').split(',').filter(Boolean).map((x) => x.split(':')).map(([t, a]) => [+t, a]), depuis = +(process.env.DEPUIS || 0), fini = +duree; let n = 0, avant = '';
  for (let t = 0; t <= fini; t += 48) {
    while (faire.length && t >= faire[0][0]) { const a = faire.shift()[1]; if (a === 'touche') await p.mouse.click(l / 2, 200); else if (a === 'passer' || a === 'suite') await p.evaluate((s) => document.querySelector(s).click(), a === 'passer' ? '.v-passer' : '.v-suite'); else if (a === 'retour') await p.evaluate(() => history.back()); else await p.keyboard.press({ fleche: 'ArrowRight', gauche: 'ArrowLeft', echap: 'Escape' }[a] || a); }
    await o.avancer(48); if (process.env.DITS) { const e = await p.evaluate(() => { const c = document.querySelector('.v-carte.la .v-mot'); return c ? c.textContent : document.querySelector('.visite') ? '…' : '(pas de visite)'; }); if (e !== avant) { console.log(String(t).padStart(6), e); avant = e; } }
    if (t >= depuis + n * pas) { await o.vue(`${nom}-${String(t).padStart(5, '0')}`); n++; }
  }
  console.log(o.erreurs.length ? o.erreurs.join('\n') : 'aucune erreur'); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
