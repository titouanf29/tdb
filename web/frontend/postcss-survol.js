/**
 * Au doigt, un effet de survol reste collé à l'écran après la touche : une réponse
 * semblait déjà choisie, un bouton semblait enfoncé. Il ne vaut donc que pour ce qui
 * survole vraiment, une souris ou un pavé tactile. La façade fait la même chose de
 * son côté (`feuille()` dans scripts/facade.mjs).
 */
const survol = () => ({
  postcssPlugin: "survol",
  Once(racine, { AtRule }) {
    racine.walkRules(/:hover/, (regle) => {
      for (let p = regle.parent; p; p = p.parent) if (p.type === "atrule" && /hover\s*:/.test(p.params)) return;
      const sans = regle.selectors.filter((s) => !s.includes(":hover"));
      const media = new AtRule({ name: "media", params: "(hover: hover)", source: regle.source });
      media.append(regle.clone({ selectors: regle.selectors.filter((s) => s.includes(":hover")) }));
      regle.after(media);
      if (sans.length) regle.selectors = sans; else regle.remove();
    });
  },
});
survol.postcss = true;

module.exports = survol;
