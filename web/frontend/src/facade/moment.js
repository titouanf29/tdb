// L'heure qu'il est chez vous. Nord vit avec : en forme le matin et l'après-midi, fatigué le soir, endormi la nuit.
export const ORDRE = ['matin', 'jour', 'soir', 'nuit'];
const MILIEU = { matin: 8.5, jour: 14, soir: 20, nuit: 0.5 };
export const FATIGUE = { matin: 0, jour: 0, soir: 0.75, nuit: 1 };
// ce qu'il dit quand vous arrivez, puis pour vous faire entrer
export const ACCUEIL = {
  matin: ['Bonjour !\nMoi, c’est Nord.', 'Bien dormi ?\nMoi, oui.'],
  jour: ['Bonjour !\nMoi, c’est Nord.', 'Vous tombez\nbien.'],
  soir: ['Bonsoir.\nMoi, c’est Nord.', 'Longue journée,\nhein ?'],
  nuit: ['Zzz…', 'Zzz…'],
};
export const NOMS = { matin: 'le matin', jour: 'l’après-midi', soir: 'le soir', nuit: 'la nuit' };

export const momentDe = (h) => (h >= 22 || h < 5.5 ? 'nuit' : h < 11 ? 'matin' : h < 18 ? 'jour' : 'soir');
let choisi = null; const oreilles = new Set();
const vraie = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

export const horloge = {
  heure: () => (choisi === null ? vraie() : choisi),
  moment: () => momentDe(horloge.heure()),
  bonjour: () => (/soir|nuit/.test(horloge.moment()) ? 'Bonsoir' : 'Bonjour'),
  // en touchant le soleil ou la lune, on avance la journée d'un cran
  avancer() { const n = ORDRE[(ORDRE.indexOf(horloge.moment()) + 1) % 4]; choisi = momentDe(vraie()) === n ? null : MILIEU[n]; prevenir(); return n; },
  mettre(h) { choisi = h; prevenir(); },
  ecouter(f) { oreilles.add(f); return () => oreilles.delete(f); },
};
let avant = horloge.moment(); function prevenir() { const m = horloge.moment(); if (m === avant) return; avant = m; for (const f of oreilles) f(m); }
setInterval(prevenir, 60000);
// où en est le soleil, ou la lune, dans sa course : 0 à son lever, 1 à son coucher
export const course = (h = horloge.heure()) => (h >= 5.5 && h < 22 ? (h - 5.5) / 16.5 : ((h < 5.5 ? h + 24 : h) - 22) / 7.5);
