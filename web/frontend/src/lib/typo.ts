/** Les phrases du serveur ont des apostrophes droites et des tirets longs : le site écrit « ’ » et des virgules.
 *  Un nombre, un pourcentage, un deux-points ou le « 40 » du CAC 40 ne passe pas seul à la ligne. */
export function typo(texte: string): string {
  return texte.replace(/'/g, "’").replace(/\s*[—–]\s+/g, ", ").replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u202f")
    .replace(/(CAC|S&P|Nasdaq|FTSE|Nikkei|Stoxx) (?=\d)/g, "$1\u00a0").replace(/ ([:;?!»%€])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(États|Pays|Royaume)-(Unis|Uni|Bas)(?![a-zà-ÿ])/g, "$1\u2060-\u2060$2").replace(/(\d) (h|min)\b( (?=\d\d\b))?/g, (_, n, u, suite) => `${n}\u00a0${u}${suite ? "\u00a0" : ""}`)
    .replace(/\b(\d\d?|1er) (?=(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?![a-zà-ÿ]))/g, "$1\u00a0");
}

/** Les mots d'une personne restent les siens : seules les espaces avant « ? », « ! » ou « : » s'attachent, pour que le signe ne parte pas seul à la ligne. */
export function tenir(texte: string): string {
  return texte.replace(/ ([:;?!»%€])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
}

/** Une somme avec son signe : « +12,50 € », « −93,00 € », et rien devant ce qui se lit zéro. */
export function sommeSignee(v: number, ecrire: (v: number) => string): string {
  const somme = ecrire(Math.abs(v));
  return /[1-9]/.test(somme) ? `${v > 0 ? "+" : "−"}${somme}` : somme;
}
