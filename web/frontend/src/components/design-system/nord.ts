/**
 * Nord, dessiné à plat, avec ses humeurs.
 *
 * Le même galet que `nordPlat()` de la façade (src/facade/plate.js), au trait près : la silhouette vient de la même
 * formule. Ici s'ajoutent les humeurs dont les pages React ont besoin (il salue, il réfléchit, il dort). Du texte SVG,
 * sans React : le composant `Nord` et l'écran de chargement s'en servent tous les deux.
 *
 * Les mouvements sont dans styles/nord.css. Tout s'arrête sous « animations coupées » ou « moins de mouvement ».
 */
export type NordHumeur =
  | "content" | "salue" | "pointe" | "cap" | "reflechit"
  | "fete" | "surpris" | "prudent" | "triste" | "dort";

type Yeux = "ouverts" | "rieurs" | "cote" | "haut" | "ronds" | "soucieux" | "tristes" | "fermes";
type Bouche = "sourire" | "grand" | "o" | "plat" | "moue" | "petit";
type Bras = "repos" | "salue" | "pointe" | "leve" | "menton" | "hauts";

const HUMEURS: Record<NordHumeur, { nom: string; yeux: Yeux; bouche: Bouche; bras: Bras; aiguille?: string; extra?: "etincelles" | "goutte" | "larme" | "zz" }> = {
  content: { nom: "content", yeux: "ouverts", bouche: "sourire", bras: "repos" },
  salue: { nom: "qui salue", yeux: "rieurs", bouche: "grand", bras: "salue" },
  pointe: { nom: "qui montre", yeux: "cote", bouche: "sourire", bras: "pointe" },
  cap: { nom: "qui montre le cap", yeux: "haut", bouche: "o", bras: "leve", aiguille: "n-fixe" },
  reflechit: { nom: "qui réfléchit", yeux: "haut", bouche: "plat", bras: "menton", aiguille: "n-cherche" },
  fete: { nom: "qui fête", yeux: "rieurs", bouche: "grand", bras: "hauts", extra: "etincelles" },
  surpris: { nom: "surpris", yeux: "ronds", bouche: "o", bras: "hauts", aiguille: "n-affole" },
  prudent: { nom: "prudent", yeux: "soucieux", bouche: "moue", bras: "repos", extra: "goutte" },
  triste: { nom: "déçu", yeux: "tristes", bouche: "moue", bras: "repos", aiguille: "n-basse", extra: "larme" },
  dort: { nom: "qui dort", yeux: "fermes", bouche: "petit", bras: "repos", aiguille: "n-basse", extra: "zz" },
};

// Un carré aux coins très ronds, un peu plus étroit en haut : une courbe lisse passant par 28 points.
function silhouette(): string {
  const P = { a: 80, b: 72, p: 2.75 }, N = 28, pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const n = (Math.abs(c) ** P.p + Math.abs(s) ** P.p) ** (-1 / P.p), h = s * n, l = 1 - 0.075 * h - 0.03 * Math.max(0, h) * h;
    pts.push([c * n * P.a * l, -h * P.b]);
  }
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < N; i++) {
    const [a, b, c, e] = [-1, 0, 1, 2].map((k) => pts[(i + k + N) % N]);
    d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(f).join(" ")}`;
  }
  return `${d}Z`;
}
const SILHOUETTE = silhouette();

const ENCRE = "#06181B", trait = (d: string, l = 4.6) => `<path d="${d}" fill="none" stroke="${ENCRE}" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round"/>`;
const deux = (dx: number, dy: number, ry = 16.5) =>
  `<g class="n-yeux" fill="${ENCRE}"><ellipse cx="${-29 + dx}" cy="${-10 + dy}" rx="9.8" ry="${ry}"/><ellipse cx="${29 + dx}" cy="${-10 + dy}" rx="9.8" ry="${ry}"/>`
  + `<g fill="#fff"><circle cx="${-26 + dx * 1.3}" cy="${-16.5 + dy * 1.3}" r="3.6"/><circle cx="${32 + dx * 1.3}" cy="${-16.5 + dy * 1.3}" r="3.6"/></g></g>`;
const YEUX: Record<Yeux, string> = {
  ouverts: deux(0, 0),
  cote: deux(7, 1),
  haut: deux(3, -6),
  rieurs: trait("M-40 -7Q-29 -22 -18 -7M18 -7Q29 -22 40 -7", 5.6),
  ronds: `<g fill="${ENCRE}"><circle cx="-29" cy="-12" r="15"/><circle cx="29" cy="-12" r="15"/><g fill="#fff"><circle cx="-24" cy="-18" r="4.6"/><circle cx="34" cy="-18" r="4.6"/></g></g>`,
  soucieux: deux(0, 3, 13.5) + trait("M-42 -30L-20 -36M42 -30L20 -36"),
  tristes: deux(0, 4, 12.5) + trait("M-43 -22L-22 -33M43 -22L22 -33"),
  fermes: trait("M-40 -10Q-29 -1 -18 -10M18 -10Q29 -1 40 -10", 5),
};
const BOUCHES: Record<Bouche, string> = {
  sourire: trait("M-6 -1Q0 5.5 6 -1", 3.4),
  grand: `<path d="M-9.500 -4Q0 17 9.500 -4Z" fill="${ENCRE}"/><path d="M-4.500 4Q0 1 4.500 4Q0 8.500 -4.500 4Z" fill="#FF7A5A"/>`,
  o: `<ellipse cx="0" cy="3" rx="5" ry="6.200" fill="${ENCRE}"/>`,
  plat: trait("M-6 2H6", 3.6),
  moue: trait("M-6.500 5Q0 -2 6.500 5", 3.6),
  petit: trait("M-4 1Q0 4 4 1", 3.2),
};
const bras = (x: number, y: number, a: number, classe = "") => `<ellipse${classe ? ` class="${classe}"` : ""} cx="${x}" cy="${y}" rx="12.500" ry="21" transform="rotate(${a} ${x} ${y})"/>`;
// [derrière le corps, devant]
const BRAS: Record<Bras, [string, string]> = {
  repos: [bras(-81, 42, 18) + bras(81, 42, -18), ""],
  salue: [bras(-81, 42, 18) + `<g class="n-coucou">${bras(92, 0, 34)}</g>`, ""],
  pointe: [bras(-81, 42, 18) + `<g class="n-montre">${bras(95, 26, 76)}</g>`, ""],
  leve: [bras(-81, 42, 18) + bras(90, -4, 24), ""],
  menton: [bras(81, 42, -18), bras(-30, 27, 48)],
  hauts: [bras(-91, 0, -32) + bras(91, 0, 32), ""],
};
const eclat = (x: number, y: number, r: number, c: string, d: string) => `<path class="n-eclat" style="animation-delay:${d}" d="M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3} ${-r * 0.7} ${r * 0.3} ${-r * 0.3} ${r * 0.7} ${-r * 0.3} ${-r * 0.7} ${-r * 0.7} ${-r * 0.3} ${r * 0.7} ${-r * 0.3}z" fill="${c}"/>`;
const EXTRAS = {
  etincelles: eclat(-92, -84, 15, "var(--corail,#FF6B45)", "0s") + eclat(74, -108, 12, "#EBC078", ".35s") + eclat(103, -58, 10, "var(--foulard,#0F6A70)", ".7s"),
  goutte: '<path class="n-goutte" d="M62 -52q9 13 0 19q-9 -6 0 -19z" fill="#7FC4D6"/>',
  larme: '<path class="n-goutte" d="M-44 4q7 10 0 15q-7 -5 0 -15z" fill="#7FC4D6"/>',
  zz: '<g fill="currentColor" font-family="var(--titre,sans-serif)" font-weight="800"><text class="n-z" x="62" y="-74" font-size="30">z</text><text class="n-z n-z2" x="84" y="-98" font-size="22">z</text></g>',
};

/** Le SVG de Nord. `id` : unique dans la page. `label` vide : décoratif, caché aux lecteurs d'écran. */
export function nordSvg(humeur: NordHumeur, taille = 120, options: { id: string; label?: string; className?: string }): string {
  const h = HUMEURS[humeur] ?? HUMEURS.content, id = options.id.replace(/[^a-zA-Z0-9_-]/g, ""), [derriere, devant] = BRAS[h.bras];
  const label = options.label ? `role="img" aria-label="${options.label.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"` : 'aria-hidden="true"';
  return `<svg class="nord-plat n-${humeur} ${options.className ?? ""}" viewBox="-117 -134 234 234" width="${taille}" height="${taille}" ${label} focusable="false">`
    + `<defs><linearGradient id="${id}g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFC548"/><stop offset=".55" stop-color="#FDB02B"/><stop offset="1" stop-color="#E88A1A"/></linearGradient><clipPath id="${id}c"><path d="${SILHOUETTE}"/></clipPath></defs>`
    + '<g fill="#EE9A20"><rect x="-49" y="58" width="33" height="34" rx="14"/><rect x="16" y="58" width="33" height="34" rx="14"/></g><g fill="#F8A828"><ellipse cx="-33" cy="90" rx="19" ry="8.500"/><ellipse cx="33" cy="90" rx="19" ry="8.500"/></g>'
    + `<g class="n-corps"><g class="n-aiguille ${h.aiguille ?? ""}"><path d="M0 -131Q15 -108 16.500 -78H-16.500Q-15 -108 0 -131Z" fill="#FF5C33"/><path d="M0 -25Q15 -48 16.500 -78H-16.500Q-15 -48 0 -25Z" fill="#FFF4E0"/><circle cy="-78" r="6" fill="#C98A3A"/></g>`
    + `<g fill="#F2A022">${derriere}</g><path d="${SILHOUETTE}" fill="url(#${id}g)"/>`
    + `<g clip-path="url(#${id}c)"><path d="M-90 13Q0 24 90 13V38Q0 50 -90 38Z" fill="var(--foulard,#0F6A70)"/></g><path d="M-82 14Q-85 26 -80 37M82 14Q85 26 80 37" fill="none" stroke="var(--foulard,#0F6A70)" stroke-width="7" stroke-linecap="round"/>`
    + '<g fill="var(--foulard,#0F6A70)" stroke="rgba(6,34,38,.16)" stroke-width="1"><path d="M42 30L62 68Q53 77 42 72L34 32Z"/><path d="M36 30L43 74Q33 80 24 73L30 32Z"/><rect x="26" y="17" width="27" height="24" rx="11"/></g>'
    + `${YEUX[h.yeux]}${BOUCHES[h.bouche]}${devant ? `<g fill="#F2A022">${devant}</g>` : ""}${h.extra ? EXTRAS[h.extra] : ""}</g></svg>`;
}
