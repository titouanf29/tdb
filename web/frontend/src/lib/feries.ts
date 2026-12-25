/**
 * Les jours fériés et les journées raccourcies, place par place.
 *
 * LA MÊME CHOSE QUE LE SERVEUR (backend/api/routes/_feries.py), qui dit d'où
 * vient chaque règle ; un essai du serveur compare les deux, séance par séance.
 * Changer une règle ici, c'est la changer là-bas.
 *
 * Les places dont les fêtes suivent des règles se calculent pour toujours.
 * Celles qui suivent la lune, ou une décision annuelle, ont une liste datée :
 * au-delà de CONNU_JUSQU_A, on n'affirme rien.
 */

const h = (heures: number, minutes = 0) => heures * 60 + minutes;
const veille = (heures: number, minutes = 0) => h(heures, minutes) - 24 * 60;

type Seance = [number, number];
/** Un jour pas comme les autres. Sans séance : fermé. */
export interface JourSpecial { nom: string; seances: Seance[] }
type Jours = Map<number, JourSpecial>;

/* ── Les dates : un jour est son rang depuis 1970, lundi vaut 0 ───────────── */

const JOUR = 86_400_000;
const le = (annee: number, mois: number, jour: number) => Date.UTC(annee, mois - 1, jour) / JOUR;
const semaine = (d: number) => (d + 3) % 7;

/** Le dimanche de Pâques (calendrier grégorien). */
function paques(annee: number): number {
  const t = Math.trunc;
  const a = annee % 19, b = t(annee / 100), c = annee % 100;
  const e = (19 * a + b - t(b / 4) - t((b - t((b + 8) / 25) + 1) / 3) + 15) % 30;
  const f = (32 + 2 * (b % 4) + 2 * t(c / 4) - e - (c % 4)) % 7;
  const g = e + f - 7 * t((a + 11 * e + 22 * f) / 451) + 114;
  return le(annee, t(g / 31), (g % 31) + 1);
}

/** Le énième lundi (0), jeudi (3)… d'un mois. n = 0 : le dernier. */
function nieme(annee: number, mois: number, jour: number, n: number): number {
  if (n === 0) {
    const d = le(annee, mois + 1, 1);
    return d - (((semaine(d) - jour + 6) % 7) + 1);
  }
  const d = le(annee, mois, 1);
  return d + ((jour - semaine(d) + 7) % 7) + 7 * (n - 1);
}

/** Un férié du week-end reporté au lundi. */
const auLundi = (d: number) => d + (semaine(d) === 5 ? 2 : semaine(d) === 6 ? 1 : 0);
/** Le report américain : le samedi au vendredi, le dimanche au lundi. */
const auPlusPres = (d: number) => d + (semaine(d) === 5 ? -1 : semaine(d) === 6 ? 1 : 0);
const avantLeWeekend = (d: number) => d - Math.max(0, semaine(d) - 4);
const vendredi = (d: number) => d + ((4 - semaine(d) + 7) % 7);

/* ── Les fêtes américaines et anglaises ───────────────────────────────────── */

/** Les jours où New York ferme. Le jour de l'an d'un samedi ne se reporte pas. */
function fetesUS(a: number): Map<string, number> {
  const f = new Map([
    ["Martin Luther King Day", nieme(a, 1, 0, 3)],
    ["Presidents’ Day", nieme(a, 2, 0, 3)],
    ["Vendredi saint", paques(a) - 2],
    ["Memorial Day", nieme(a, 5, 0, 0)],
    ["Juneteenth", auPlusPres(le(a, 6, 19))],
    ["fête nationale américaine", auPlusPres(le(a, 7, 4))],
    ["Labor Day", nieme(a, 9, 0, 1)],
    ["Thanksgiving", nieme(a, 11, 3, 4)],
    ["Noël", auPlusPres(le(a, 12, 25))],
  ]);
  if (semaine(le(a, 1, 1)) !== 5) f.set("jour de l’an", auPlusPres(le(a, 1, 1)));
  return f;
}

/** Les jours où Londres ferme. */
function fetesUK(a: number): Map<string, number> {
  const p = paques(a), noel = le(a, 12, 25);
  let premier = auLundi(noel), second = auLundi(noel + 1);
  if (second === premier) second = premier + 1;
  // Noël un dimanche : le lendemain est un lundi férié, Noël passe au mardi.
  if (semaine(noel) === 6) [premier, second] = [noel + 2, noel + 1];
  return new Map([
    ["jour de l’an", auLundi(le(a, 1, 1))],
    ["Vendredi saint", p - 2],
    ["lundi de Pâques", p + 1],
    ["férié de mai", nieme(a, 5, 0, 1)],
    ["férié de printemps", nieme(a, 5, 0, 0)],
    ["férié d’été", nieme(a, 8, 0, 0)],
    ["Noël", premier],
    ["lendemain de Noël", second],
  ]);
}

/* ── Les places à règles ──────────────────────────────────────────────────── */

const CONTINENT = ["PARIS", "EUROPE", "AMSTERDAM", "BRUXELLES", "LISBONNE", "MILAN", "MADRID", "FRANCFORT", "VIENNE",
  "ZURICH", "STOCKHOLM", "COPENHAGUE", "OSLO", "HELSINKI"];
const NORD = ["STOCKHOLM", "COPENHAGUE", "OSLO", "HELSINKI"];
/** L'heure de fermeture des 24 et 31 décembre, là où ce sont des demi-journées. */
const MATINS: Record<string, number> = {
  PARIS: h(14), EUROPE: h(14), AMSTERDAM: h(14), BRUXELLES: h(14), MADRID: h(14), LISBONNE: h(13), MILAN: h(14),
};
const OUVRE: Record<string, number> = { LISBONNE: h(8), HELSINKI: h(10) };

function europe(place: string, a: number): Jours {
  const f: Jours = new Map(), p = paques(a), est = (...l: string[]) => l.includes(place);
  const ferme = (d: number, nom: string) => { f.set(d, { nom, seances: [] }); };
  const court = (d: number, nom: string, fin: number) => { if (!f.has(d)) f.set(d, { nom, seances: [[OUVRE[place] ?? h(9), fin]] }); };

  ferme(le(a, 1, 1), "jour de l’an");
  ferme(p - 2, "Vendredi saint");
  ferme(p + 1, "lundi de Pâques");
  ferme(le(a, 12, 25), "Noël");
  ferme(le(a, 12, 26), "lendemain de Noël");
  if (!est("COPENHAGUE")) ferme(le(a, 5, 1), "fête du Travail");
  if (est(...NORD, "ZURICH")) ferme(p + 39, "Ascension");
  if (est("ZURICH", "COPENHAGUE", "OSLO")) ferme(p + 50, "lundi de Pentecôte");
  if (est("COPENHAGUE", "OSLO")) ferme(p - 3, "Jeudi saint");
  // Milan passe aux demi-journées de Paris en 2027.
  if (place in MATINS && !(est("MILAN") && a < 2027)) {
    court(le(a, 12, 24), "veille de Noël", MATINS[place]);
    court(le(a, 12, 31), "Saint-Sylvestre", MATINS[place]);
  } else {
    ferme(le(a, 12, 24), "veille de Noël");
    ferme(le(a, 12, 31), "Saint-Sylvestre");
  }
  if (est("MILAN")) ferme(le(a, 8, 15), "Assomption");
  if (est("ZURICH")) {
    ferme(le(a, 1, 2), "Saint-Berchtold");
    ferme(le(a, 8, 1), "fête nationale suisse");
  }
  if (est("VIENNE")) ferme(le(a, 10, 26), "fête nationale autrichienne");
  if (est("FRANCFORT", "VIENNE")) court(avantLeWeekend(le(a, 12, 30)), "dernière séance de l’année", h(14));
  if (est("COPENHAGUE")) {
    ferme(p + 40, "lendemain de l’Ascension");
    ferme(le(a, 6, 5), "fête nationale danoise");
  }
  if (est("OSLO")) {
    ferme(le(a, 5, 17), "fête nationale norvégienne");
    court(p - 4, "veille du Jeudi saint", h(13));
  }
  if (est("STOCKHOLM", "HELSINKI")) {
    ferme(le(a, 1, 6), "Épiphanie");
    ferme(vendredi(le(a, 6, 19)), "veille de la Saint-Jean");
  }
  if (est("HELSINKI")) ferme(le(a, 12, 6), "fête nationale finlandaise");
  if (est("STOCKHOLM")) {
    ferme(le(a, 6, 6), "fête nationale suédoise");
    court(le(a, 1, 5), "veille de l’Épiphanie", h(13));
    court(p - 3, "Jeudi saint", h(13));
    court(le(a, 4, 30), "veille du 1er mai", h(13));
    court(p + 38, "veille de l’Ascension", h(13));
    court(vendredi(le(a, 10, 30)), "veille de la Toussaint", h(13));
  }
  return f;
}

/** Londres, Dublin et Sydney : les mêmes veilles de fête, ramenées au vendredi (sauf à Dublin). */
function veilles(f: Jours, a: number, seance: Seance, aucunReport = false): Jours {
  for (const [d, nom] of [[le(a, 12, 24), "veille de Noël"], [le(a, 12, 31), "Saint-Sylvestre"]] as [number, string][]) {
    const j = aucunReport ? d : avantLeWeekend(d);
    if (!f.has(j)) f.set(j, { nom, seances: [seance] });
  }
  return f;
}

function londres(place: string, a: number): Jours {
  const f: Jours = new Map();
  for (const [nom, d] of fetesUK(a)) {
    if (place !== "DUBLIN" || (nom !== "férié de printemps" && nom !== "férié d’été")) f.set(d, { nom, seances: [] });
  }
  if (place === "DUBLIN") f.set(le(a, 5, 1), { nom: "fête du Travail", seances: [] });
  return veilles(f, a, [h(8), h(12, 30)], place === "DUBLIN");
}

function sydney(a: number): Jours {
  const p = paques(a), uk = fetesUK(a);
  const f: Jours = new Map(([
    [auLundi(le(a, 1, 1)), "jour de l’an"],
    [auLundi(le(a, 1, 26)), "fête nationale australienne"],
    [p - 2, "Vendredi saint"],
    [p + 1, "lundi de Pâques"],
    [le(a, 4, 25), "Anzac Day"],
    [nieme(a, 6, 0, 2), "anniversaire du roi"],
    [uk.get("Noël")!, "Noël"],
    [uk.get("lendemain de Noël")!, "lendemain de Noël"],
  ] as [number, string][]).map(([d, nom]) => [d, { nom, seances: [] }]));
  return veilles(f, a, [h(10), h(14, 10)]);
}

function amerique(place: string, a: number): Jours {
  const us = fetesUS(a), noel = us.get("Noël")!, an = us.get("jour de l’an");
  const lendemain = us.get("Thanksgiving")! + 1, reveillon = le(a, 12, 24);
  const f: Jours = new Map([...us].map(([nom, d]) => [d, { nom, seances: [] }]));
  const court = (d: number, nom: string, ...seances: Seance[]) => { if (semaine(d) < 5 && !f.has(d)) f.set(d, { nom, seances }); };
  const THANKSGIVING = "lendemain de Thanksgiving", VEILLE = "veille de Noël", APRES = "lendemain de Noël";

  if (place === "NEWYORK") {
    const matin: Seance = [h(9, 30), h(13)], quatre = semaine(le(a, 7, 4));
    court(lendemain, THANKSGIVING, matin);
    court(reveillon, VEILLE, matin);
    if (quatre >= 1 && quatre <= 4) court(le(a, 7, 3), "veille de la fête nationale", matin);
  } else if (place === "METAUX_ENERGIE") {
    // New York ferme, l'or s'arrête seulement plus tôt. Un vendredi, plus tôt encore.
    for (const [nom, d] of us) {
      if (nom !== "jour de l’an" && nom !== "Vendredi saint" && nom !== "Noël") {
        f.set(d, { nom, seances: [[veille(18), semaine(d) === 4 ? h(13) : h(14, 30)]] });
      }
    }
    court(lendemain, THANKSGIVING, [veille(18), h(14, 45)]);
    court(reveillon, VEILLE, [veille(18), h(13, 45)]);
  } else if (place === "CEREALES") {
    // Pas de séance de nuit au soir de Thanksgiving, de Noël et du jour de l'an.
    court(lendemain, THANKSGIVING, [h(9, 30), h(13, 5)]);
    court(reveillon, VEILLE, [veille(20), h(8, 45)], [h(9, 30), h(13, 5)]);
    court(noel + 1, APRES, [h(9, 30), h(14, 20)]);
    if (an !== undefined) court(an + 1, "lendemain du jour de l’an", [h(9, 30), h(14, 20)]);
  } else if (place === "BETAIL") {
    court(lendemain, THANKSGIVING, [h(9, 30), h(13, 5)]);
    court(reveillon, VEILLE, [h(9, 30), h(13, 5)]);
  } else if (place === "COTON") {
    court(lendemain, THANKSGIVING, [h(8), h(13, 30)]);
    court(reveillon, VEILLE, [veille(21), h(13, 5)]);
    court(noel + 1, APRES, [h(7, 30), h(14, 20)]);
  } else if (place === "JUS_ORANGE") {
    court(lendemain, THANKSGIVING, [h(8), h(13, 30)]);
    court(reveillon, VEILLE, [h(8), h(13, 5)]);
  } else { // CAFE, CACAO, SUCRE : ils ouvrent avec Londres, donc plus tard quand Londres ferme
    const sucre = place === "SUCRE";
    if (!sucre) court(reveillon, VEILLE, [place === "CAFE" ? h(4, 15) : h(4, 45), h(13, 5)]);
    for (const [nom, d] of fetesUK(a)) court(d, `${nom} à Londres`, [h(7, 30), sucre ? h(13) : h(13, 30)]);
  }
  return f;
}

/* ── Les places à liste : « AAAAMMJJ nom », sources dans _feries.py ───────── */

const CONNU_JUSQU_A: Record<string, number> = {
  TOKYO: le(2027, 12, 31),
  HONGKONG: le(2027, 12, 31),
  SHANGHAI: le(2027, 12, 31),
  MUMBAI: le(2027, 12, 31),
  TAIPEI: le(2027, 12, 31),
  SINGAPOUR: le(2027, 12, 31),
  SEOUL: le(2027, 1, 4),
};

const FERMES: Record<string, string> = {
  TOKYO: "20260101 jour de l’an, 20260102 Nouvel An, 20260112 fête de la majorité, 20260211 fondation du pays, 20260223 anniversaire de l’empereur, 20260320 équinoxe de printemps, 20260429 jour de Showa, 20260504 jour de la nature, 20260505 jour des enfants, 20260506 fête de la Constitution, 20260720 jour de la mer, 20260811 jour de la montagne, 20260921 respect des aînés, 20260922 jour férié, 20260923 équinoxe d’automne, 20261012 fête du sport, 20261103 jour de la culture, 20261123 fête du travail, 20261231 Saint-Sylvestre, 20270101 jour de l’an, 20270111 fête de la majorité, 20270211 fondation du pays, 20270223 anniversaire de l’empereur, 20270322 équinoxe de printemps, 20270429 jour de Showa, 20270503 fête de la Constitution, 20270504 jour de la nature, 20270505 jour des enfants, 20270719 jour de la mer, 20270811 jour de la montagne, 20270920 respect des aînés, 20270923 équinoxe d’automne, 20271011 fête du sport, 20271103 jour de la culture, 20271123 fête du travail, 20271231 Saint-Sylvestre",
  HONGKONG: "20260101 jour de l’an, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260403 Vendredi saint, 20260406 fête des morts, 20260407 lundi de Pâques, 20260501 fête du Travail, 20260525 anniversaire de Bouddha, 20260619 fête des bateaux-dragons, 20260701 fête de Hong Kong, 20261001 fête nationale chinoise, 20261019 double neuf, 20261225 Noël, 20270101 jour de l’an, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270326 Vendredi saint, 20270329 lundi de Pâques, 20270405 fête des morts, 20270513 anniversaire de Bouddha, 20270609 fête des bateaux-dragons, 20270701 fête de Hong Kong, 20270916 lendemain de la mi-automne, 20271001 fête nationale chinoise, 20271008 double neuf, 20271227 Noël",
  SHANGHAI: "20260101 jour de l’an, 20260102 jour de l’an, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260220 Nouvel An lunaire, 20260223 Nouvel An lunaire, 20260406 fête des morts, 20260501 fête du Travail, 20260504 fête du Travail, 20260505 fête du Travail, 20260619 fête des bateaux-dragons, 20260925 fête de la mi-automne, 20261001 fête nationale chinoise, 20261002 fête nationale chinoise, 20261005 fête nationale chinoise, 20261006 fête nationale chinoise, 20261007 fête nationale chinoise, 20270101 jour de l’an, 20270205 Nouvel An lunaire, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270210 Nouvel An lunaire, 20270211 Nouvel An lunaire, 20270212 Nouvel An lunaire, 20270405 fête des morts, 20270503 fête du Travail, 20270504 fête du Travail, 20270505 fête du Travail, 20270609 fête des bateaux-dragons, 20270915 fête de la mi-automne, 20271001 fête nationale chinoise, 20271004 fête nationale chinoise, 20271005 fête nationale chinoise, 20271006 fête nationale chinoise, 20271007 fête nationale chinoise",
  SEOUL: "20260101 jour de l’an, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260302 mouvement du 1er mars, 20260501 fête du Travail, 20260505 jour des enfants, 20260525 anniversaire de Bouddha, 20260603 élections, 20260717 fête de la Constitution, 20260817 fête de la Libération, 20260924 fête des moissons, 20260925 fête des moissons, 20261005 fondation du pays, 20261009 fête du hangeul, 20261225 Noël, 20261231 Saint-Sylvestre, 20270101 jour de l’an",
  MUMBAI: "20260115 élections, 20260126 jour de la République, 20260303 Holi, 20260326 Ram Navami, 20260331 Mahavir Jayanti, 20260403 Vendredi saint, 20260414 fête d’Ambedkar, 20260501 fête du Maharashtra, 20260528 Aïd al-Adha, 20260626 Achoura, 20260914 Ganesh Chaturthi, 20261002 anniversaire de Gandhi, 20261020 Dussehra, 20261110 Diwali, 20261124 anniversaire de Guru Nanak, 20261225 Noël, 20270126 jour de la République, 20270310 Aïd al-Fitr, 20270322 Holi, 20270326 Vendredi saint, 20270414 fête d’Ambedkar, 20270415 Ram Navami, 20270419 Mahavir Jayanti, 20270517 Aïd al-Adha, 20270616 Achoura, 20271029 Diwali",
  TAIPEI: "20260101 jour de l’an, 20260212 Nouvel An lunaire, 20260213 Nouvel An lunaire, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260220 Nouvel An lunaire, 20260227 journée de la paix, 20260403 jour des enfants, 20260406 fête des morts, 20260501 fête du Travail, 20260619 fête des bateaux-dragons, 20260710 typhon, 20260925 fête de la mi-automne, 20260928 anniversaire de Confucius, 20261009 fête nationale, 20261026 fête de Taïwan, 20261225 jour de la Constitution, 20270101 jour de l’an, 20270202 Nouvel An lunaire, 20270203 Nouvel An lunaire, 20270204 Nouvel An lunaire, 20270205 Nouvel An lunaire, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270210 Nouvel An lunaire, 20270301 journée de la paix, 20270405 fête des morts, 20270406 jour des enfants, 20270430 fête du Travail, 20270609 fête des bateaux-dragons, 20270915 fête de la mi-automne, 20270928 anniversaire de Confucius, 20271011 fête nationale, 20271025 fête de Taïwan, 20271224 jour de la Constitution, 20271231 jour de l’an",
  SINGAPOUR: "20260101 jour de l’an, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260403 Vendredi saint, 20260501 fête du Travail, 20260527 Aïd al-Adha, 20260601 Vesak, 20260810 fête nationale, 20261109 Deepavali, 20261225 Noël, 20270101 jour de l’an, 20270208 Nouvel An lunaire, 20270310 Aïd al-Fitr, 20270326 Vendredi saint, 20270517 Aïd al-Adha, 20270520 Vesak, 20270809 fête nationale, 20271028 Deepavali",
};

/** Les journées aux heures changées : les mêmes séances pour chaque date d'une ligne. */
const RACCOURCIS: Record<string, [Seance[], string][]> = {
  HONGKONG: [
    [[[h(9, 30), h(12)]], "20260216 veille du Nouvel An lunaire, 20261224 veille de Noël, 20261231 Saint-Sylvestre, 20270205 veille du Nouvel An lunaire, 20271224 veille de Noël, 20271231 Saint-Sylvestre"],
  ],
  SINGAPOUR: [
    [[[h(9), h(12)]], "20260216 veille du Nouvel An lunaire, 20261224 veille de Noël, 20261231 Saint-Sylvestre, 20270205 veille du Nouvel An lunaire, 20271224 veille de Noël, 20271231 Saint-Sylvestre"],
  ],
  SEOUL: [
    [[[h(10), h(15, 30)]], "20260102 première séance de l’année, 20270104 première séance de l’année"],
    [[[h(10), h(16, 30)]], "20261119 jour du baccalauréat"],
  ],
};

const liste = (texte: string): [number, string][] =>
  texte.split(", ").map((x) => [le(+x.slice(0, 4), +x.slice(4, 6), +x.slice(6, 8)), x.slice(9)]);

function asie(place: string): Jours {
  const f: Jours = new Map(liste(FERMES[place]).map(([d, nom]) => [d, { nom, seances: [] }]));
  for (const [seances, texte] of RACCOURCIS[place] ?? []) for (const [d, nom] of liste(texte)) f.set(d, { nom, seances });
  return f;
}

/* ── Ce que lit la table des séances ──────────────────────────────────────── */

const gardes = new Map<string, Jours>();

function joursSpeciaux(place: string, annee: number): Jours {
  const cle = place in FERMES ? place : `${place} ${annee}`;
  let f = gardes.get(cle);
  if (!f) {
    if (CONTINENT.includes(place)) f = europe(place, annee);
    else if (place === "LONDRES" || place === "DUBLIN") f = londres(place, annee);
    else if (place === "SYDNEY") f = sydney(annee);
    else if (place in FERMES) f = asie(place);
    else if (place === "DEVISES") f = new Map([[le(annee, 1, 1), { nom: "jour de l’an", seances: [] }], [le(annee, 12, 25), { nom: "Noël", seances: [] }]]);
    else f = amerique(place, annee);
    gardes.set(cle, f);
  }
  return f;
}

/** Ce qu'a ce jour (son rang depuis 1970) de particulier dans cette place. null : un jour ordinaire, ou un week-end. */
export function jourSpecial(place: string, d: number): JourSpecial | null {
  return semaine(d) < 5 ? joursSpeciaux(place, new Date(d * JOUR).getUTCFullYear()).get(d) ?? null : null;
}

/** Les fêtes de cette place sont-elles connues à cette date ? Faux : ne rien affirmer. */
export const calendrierConnu = (place: string, d: number): boolean => d <= (CONNU_JUSQU_A[place] ?? Infinity);
