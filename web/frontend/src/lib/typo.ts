/** Les phrases du serveur ont des apostrophes droites et des tirets longs : le site écrit « ’ » et des virgules,
 *  et un nombre ne se coupe pas en deux lignes. */
export function typo(texte: string): string {
  return texte.replace(/'/g, "’").replace(/\s*[—–]\s+/g, ", ").replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u202f");
}

/** Une somme avec son signe : « +12,50 € », « −93,00 € », et rien devant zéro. */
export function sommeSignee(v: number, ecrire: (v: number) => string): string {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${ecrire(Math.abs(v))}`;
}
