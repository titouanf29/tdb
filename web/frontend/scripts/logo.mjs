#!/usr/bin/env node
// logo.mjs : tire du dessin (src/marque/logo.js) l'icône de l'onglet et celles de l'application.
//   node scripts/logo.mjs            écrit public/favicon.svg et public/icons/*.png
// À relancer seulement si le dessin change : ces fichiers, eux, s'enregistrent dans le dépôt.
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public'), SOURCE = readFileSync(join(PUBLIC, '../src/marque/logo.js'), 'utf8');
const { profil } = await import('data:text/javascript;base64,' + Buffer.from(SOURCE).toString('base64'));
const image = (dessin, taille, nom) => sharp(Buffer.from(dessin), { density: 72 * taille / 512 }).resize(taille, taille).png({ compressionLevel: 9 }).toFile(join(PUBLIC, 'icons', nom));
writeFileSync(join(PUBLIC, 'favicon.svg'), profil({ menu: true, coins: 116 }) + '\n');
await image(profil({ coins: 116 }), 192, 'icon-192.png'); await image(profil({ coins: 116 }), 512, 'icon-512.png'); await image(profil(), 180, 'apple-touch-icon.png'); // iOS arrondit lui-même
// Android découpe l'icône « maskable » en rond ou en goutte : tout ce qui compte tient dans les huit dixièmes du centre
await image(profil().replace('translate(256 370) scale(2.4)', 'translate(256 348) scale(1.96)').replace('</svg>', '</svg>'), 512, 'icon-maskable-512.png');
console.log('favicon.svg et quatre icônes');
