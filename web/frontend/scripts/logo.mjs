#!/usr/bin/env node
// logo.mjs : tire du dessin (src/marque/logo.js) l'icône de l'onglet et celles de l'application.
//   node scripts/logo.mjs            écrit public/favicon.svg et public/icons/*.png
// À relancer seulement si le dessin change : ces fichiers, eux, s'enregistrent dans le dépôt.
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public'), SOURCE = readFileSync(join(PUBLIC, '../src/marque/logo.js'), 'utf8');
const { icone } = await import('data:text/javascript;base64,' + Buffer.from(SOURCE).toString('base64'));
const image = (dessin, taille, nom) => sharp(Buffer.from(dessin), { density: Math.max(72, 72 * taille / 512) }).resize(taille, taille).png({ compressionLevel: 9 }).toFile(join(PUBLIC, 'icons', nom));
writeFileSync(join(PUBLIC, 'favicon.svg'), icone({ petit: true, coins: 116 }) + '\n');
await image(icone({ coins: 116 }), 192, 'icon-192.png'); await image(icone({ coins: 116 }), 512, 'icon-512.png'); await image(icone(), 180, 'apple-touch-icon.png'); // iOS arrondit lui-même
await image(icone({ rayon: 150 }), 512, 'icon-maskable-512.png'); // Android la découpe en rond ou en goutte : tout ce qui compte tient dans les huit dixièmes du centre
console.log('favicon.svg et quatre icônes');
