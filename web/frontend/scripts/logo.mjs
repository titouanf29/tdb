#!/usr/bin/env node
// logo.mjs : tire du dessin (src/marque/logo.js) l'icône de l'onglet, celles de l'application, et le logo des endroits qui ne lisent pas le SVG.
//   node scripts/logo.mjs            écrit public/favicon.svg, public/icons/*.png, public/marque/logo-courrier.png et ../backend/api/services/marque/logo.png
// À relancer seulement si le dessin change : ces fichiers, eux, s'enregistrent dans le dépôt.
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public'), SOURCE = readFileSync(join(PUBLIC, '../src/marque/logo.js'), 'utf8');
const { icone, nom, signe, svg, CADRE_NOM, TEINTES } = await import('data:text/javascript;base64,' + Buffer.from(SOURCE).toString('base64'));
const image = (dessin, taille, nom) => sharp(Buffer.from(dessin), { density: Math.max(72, 72 * taille / 512) }).resize(taille, taille).png({ compressionLevel: 9 }).toFile(join(PUBLIC, 'icons', nom));
writeFileSync(join(PUBLIC, 'favicon.svg'), icone({ petit: true, coins: 116 }) + '\n');
await image(icone({ coins: 116 }), 192, 'icon-192.png'); await image(icone({ coins: 116 }), 512, 'icon-512.png'); await image(icone(), 180, 'apple-touch-icon.png'); // iOS arrondit lui-même
await image(icone({ rayon: 150 }), 512, 'icon-maskable-512.png'); // Android la découpe en rond ou en goutte : tout ce qui compte tient dans les huit dixièmes du centre
// La petite marque des notifications : Android n'en garde que la forme, qu'il peint lui-même. Le C seul, donc, sans fond.
await image(svg(signe(['#fff'], true)), 96, 'badge-96.png');
// L'en-tête des e-mails (backend/api/email_service.py), en triple pour les écrans fins. Son fond est peint : une messagerie en mode sombre change parfois la couleur derrière l'image, jamais l'image.
await sharp(Buffer.from(svg(nom(), CADRE_NOM)), { density: 72 }).resize(486, 81, { fit: 'contain', background: TEINTES.petrole }).flatten({ background: TEINTES.petrole }).png({ compressionLevel: 9, palette: true, colours: 64 }).toFile(join(PUBLIC, 'marque/logo-courrier.png'));
// Le logo des images pour TikTok (backend/api/services/planche.py), sur le pétrole. Le serveur est livré sans le site : il a sa copie.
await sharp(Buffer.from(svg(nom(), CADRE_NOM)), { density: 72 }).resize({ width: 1096 }).png({ compressionLevel: 9, palette: true }).toFile(join(PUBLIC, '../../backend/api/services/marque/logo.png'));
console.log('favicon.svg, quatre icônes, la marque des notifications, le logo des e-mails et celui du serveur');
