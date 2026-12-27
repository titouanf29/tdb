/**
 * Ce qu'une position représente, dans l'unité de l'actif : « 5,38 titres »,
 * « 0,0201 BTC », « 0,29 once ». Les mêmes mots que l'espace
 * (facade/espace/compte.js). Vide pour une paire de devises, pour une matière
 * dont nous n'avons pas l'unité, et quand le nombre n'est pas connu.
 *
 * `n` est le nombre rendu par le serveur (`titres`), jamais `quantity`, qui est
 * en euros par point de cours : 1 000 € n'achètent pas 1 000 $ d'actions.
 */
const UNITES: Record<string, [string, string]> = {
  "GC=F": ["once", "onces"], "SI=F": ["once", "onces"], "CL=F": ["baril", "barils"], "BZ=F": ["baril", "barils"],
  "NG=F": ["lot", "lots"], "ZW=F": ["boisseau", "boisseaux"], "KC=F": ["livre", "livres"],
};

const nb = (n: number, d: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: d });

function decimales(n: number): number {
  if (n >= 1) return 2;
  return n < 0.1 ? 4 : 2;
}

export function direTitres(symbol: string, n: number | null | undefined): string {
  const s = symbol.trim().toUpperCase();
  if (!n || !Number.isFinite(n) || s.endsWith("=X")) return "";
  const crypto = /-(USD|EUR|USDT)$/.exec(s);
  if (crypto) {
    let d = n < 1000 ? 2 : 0;
    if (n < 1) d = n < 0.01 ? 5 : 3;
    return `${nb(n, d)}\u00a0${s.slice(0, crypto.index)}`;
  }
  if (s.endsWith("=F") && !UNITES[s]) return "";
  const [un, des] = UNITES[s] ?? (s.startsWith("^") ? ["part", "parts"] : ["titre", "titres"]);
  return `${nb(n, decimales(n))}\u00a0${n >= 2 ? des : un}`;
}
