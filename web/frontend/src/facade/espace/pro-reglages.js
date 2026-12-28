// Les réglages du graphique de qui trade déjà : ils suivent la personne d'un actif à l'autre, et d'un appareil à l'autre. Le graphique (pro.js) et « Mon espace » (moi.js) lisent les mêmes.
// la lettre du moteur, le nom, la série que l'on demande au serveur, et ce que c'est, en toutes lettres
export const TAILLES = [['m', '5 min', 'm', 'Bougies de cinq minutes'], ['q', '15 min', 'q', 'Bougies de quinze minutes'], ['u', '1 h', 'u', 'Bougies d’une heure'], ['U', '4 h', 'u', 'Bougies de quatre heures'], ['j', '1 j', 'j', 'Bougies d’un jour'], ['s', '1 sem.', 'j', 'Bougies d’une semaine'], ['M', '1 mois', 'j', 'Bougies d’un mois']];
export const DEPART = { minutes: 'm', jour: 'q', semaines: 'j', annees: 's' };
export const SUR = [['m20', 'MM20', 'trois'], ['m50', 'MM50', 'deux'], ['m200', 'MM200', 'un'], ['bandes', 'Bandes'], ['juste', 'VWAP', 'quatre'], ['niveaux', 'Niveaux'], ['vol', 'Volume']], SOUS = [['rsi', 'RSI'], ['macd', 'MACD'], ['sto', 'Stoch.'], ['adx', 'ADX'], ['atr', 'ATR']];
export const pro = (c) => (c.pro ||= {}), surDe = (c) => { const v = Array.isArray(pro(c).sur) ? pro(c).sur : ['m50', 'm200', 'vol']; return SUR.map((x) => x[0]).filter((k) => v.includes(k)); };
// les panneaux du dessous, toujours dans le même ordre : deux au plus sur un téléphone, trois ailleurs. Un de trop, et le premier allumé laisse sa place. Un compte d'avant n'en gardait qu'un, écrit en un mot
export const PLACES = () => (matchMedia('(max-width:820px)').matches ? 2 : 3), allumes = (c) => { const v = pro(c).sous ?? 'rsi'; return (Array.isArray(v) ? v : [v]).filter((k) => SOUS.some((x) => x[0] === k)).slice(-PLACES()); }, sousDe = (c) => { const l = allumes(c); return SOUS.map((x) => x[0]).filter((k) => l.includes(k)); };
/** L'unité de temps choisie une fois pour toutes ; sinon, celle du rythme. */
export const uniteDe = (c) => (TAILLES.some((x) => x[0] === pro(c).b) ? pro(c).b : DEPART[c.rythme] || 'j');
