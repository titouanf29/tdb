// Les lettres écrites dans le rond d'un actif que nous n'avons pas dessiné : deux lettres de son nom. Un fonds garde son symbole quand il a trois lettres (SPY, QQQ) ; à quatre, il déborderait du rond (SOXX).
// Sans rien importer : essais/ronds.mjs les lit telles quelles, et les mesure dans tous les ronds du site.
const PIECES = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', CHF: 'Fr' }, piece = (d) => PIECES[d] || d.slice(0, 2);

export function sigle(x) {
  if (x.classe === 'devise') return x.symbol.length === 8 ? `${piece(x.symbol.slice(0, 3))}/${piece(x.symbol.slice(3, 6))}` : `$/${piece(x.symbol.slice(0, 3))}`;
  const s = x.symbol.replace(/\W/g, ''); if (x.classe === 'fonds' && s.length <= 3) return s;
  const mots = x.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9&]+/g, ' ').trim().split(' ').filter((m) => !/^(the|la|le|les|de|du|des|et|l|d)$/i.test(m));
  return !mots.length ? s.slice(0, 2) : mots.length > 1 ? (mots[0][0] + mots[1][0]).toUpperCase() : mots[0][0].toUpperCase() + (mots[0][1] || '').toLowerCase();
}
