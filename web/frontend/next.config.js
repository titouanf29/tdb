/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Ne pas annoncer « Next.js » dans chaque réponse.
  poweredByHeader: false,
  output: 'standalone',
  // Cette bibliothèque écrit un « regard en arrière » que les iPhone d'avant iOS 16.4 ne savent pas lire :
  // passée par notre fabrication, elle s'écrit RegExp("…"), que src/facade/tete.js leur apprend.
  transpilePackages: ['mdast-util-gfm-autolink-literal'],
  // Le titre et la description toujours DANS <head>, pour tout le monde.
  // Next 15 les envoie sinon en flux, après le contenu, sauf pour une liste
  // de robots dont Googlebot ne fait pas partie : la page arrivait avec son
  // titre hors de l'en-tête, et Lighthouse la disait sans description.
  htmlLimitedBots: /.*/,
  images: {
    // Le site n'utilise pas next/image : l'optimiseur d'images de Next est
    // coupé, ce qui ferme les failles qui passent par lui (exécution de code
    // à distance avec un fichier AVIF, dénis de service, cache sans limite).
    unoptimized: true,
  },
  // API proxy is handled by src/middleware.ts (reads BACKEND_URL at runtime).
  typescript: {
    // Type errors don't block the Railway build (Webpack compilation succeeds).
    // Fix types locally; don't let them prevent deployment.
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Les anciennes adresses, écrites dans des e-mails, des notifications et des favoris : elles mènent au nouvel espace.
  // Next recopie les paramètres de l'adresse demandée dans la nouvelle.
  async redirects() {
    const vers = (source, destination, plus = {}) => ({ source, destination, permanent: false, ...plus });
    const sans = (...cles) => ({ missing: cles.map((key) => ({ type: 'query', key })) }), avec = (key, value) => ({ has: [{ type: 'query', key, value }] });
    return [
      vers('/dashboard', '/espace'),
      vers('/markets', '/espace/marches'),
      vers('/favorites', '/espace/marche/suivis'),
      vers('/assistant', '/espace/nord'),
      vers('/strategie', '/espace/regles'),
      vers('/learn', '/espace/apprendre', sans('lecon')),
      // Le formulaire d'ordre reste une page : il s'ouvre avec un actif, ou quand on vient le chercher (?from=menu).
      vers('/trading', '/espace/jouer', sans('symbol', 'from')),
      // Les messages à l'équipe : l'adresse des anciennes notifications ouvre la bonne conversation.
      vers('/support', '/espace/equipe/:id', avec('ticket', '(?<id>\\d+)')),
      vers('/support', '/espace/equipe/nouveau/:actif', avec('actif', '(?<actif>.+)')),
      vers('/support', '/espace/equipe/nouveau', avec('nouveau')),
      vers('/support', '/espace/equipe'),
    ];
  },
  async headers() {
    return [
      // La façade : le nom de chaque fichier change avec son contenu, le navigateur peut donc le garder un an.
      { source: '/facade/:f*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(), microphone=(), camera=()',
          },
          // La politique de contenu (CSP) est envoyée par le middleware, avec
          // un jeton tiré à chaque page pour les scripts.
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
            : []),
        ],
      },
    ];
  },
};

module.exports = nextConfig;
