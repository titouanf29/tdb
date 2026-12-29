"""Les images que l'administration fabrique pour TikTok, Reels et YouTube, aux couleurs du site (web/docs/identite.md).

Le pétrole, le logo, le titre, puis une grande feuille d'ivoire qui porte le graphique. En portrait, le bas reste
vide : l'application y pose la légende et ses boutons.

Tout se mesure en pixels depuis le coin en haut à gauche, comme dans une page. Le logo et les polices sont dans
`marque/` : le serveur est livré sans le site. Le logo sort de `node scripts/logo.mjs` (web/frontend), jamais d'un
autre dessin.
"""
from __future__ import annotations

import base64
import io
from functools import lru_cache
from pathlib import Path

import matplotlib
import numpy as np
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from matplotlib.font_manager import FontProperties
from matplotlib.patches import FancyBboxPatch
from matplotlib.ticker import MaxNLocator
from PIL import Image

from ..routes._fr import nombre_fr

matplotlib.rcParams["text.parse_math"] = False           # « De 100 $ à 1 000 $ » n'est pas une formule
MARQUE = Path(__file__).parent / "marque"
PETROLE, IVOIRE, ENCRE, PRECISION, FILET = "#06282C", "#F5F2EA", "#062226", "#455A5D", "#E0D9C8"
DOUX, CORAIL = "#C3CECB", "#FF6B45"                      # l'ivoire en retrait sur le pétrole ; ce qui bouge
HAUSSE, BAISSE = "#1C8A5E", "#D1435A"                    # le sens d'un prix, et rien d'autre
BLEU, ROUILLE, GRIS = "#3B52C1", "#A83612", "#728588"    # les courbes ; le gris est un trait, jamais un mot
FORMATS = {"portrait": (1080, 1920), "landscape": (1920, 1080), "square": (1080, 1080)}
_PPP = 100
_MOIS = ("janv.", "févr.", "mars", "avril", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc.")


def _pt(px: float) -> float:
    return px * 72 / _PPP


@lru_cache(maxsize=2)
def _police(gras: bool) -> FontProperties:
    f = MARQUE / ("titre-800.ttf" if gras else "texte-500.ttf")
    return FontProperties(fname=str(f)) if f.exists() else FontProperties(weight="bold" if gras else "normal")


@lru_cache(maxsize=1)
def _logo() -> Image.Image:
    return Image.open(MARQUE / "logo.png").convert("RGBA")


def jour_court(d) -> str:
    """« 1er déc. », « 15 déc. »"""
    return f"{'1er' if d.day == 1 else d.day} {_MOIS[d.month - 1]}"


def pourcent(v: float, decimales: int = 1) -> str:
    """« +1,3 % », « −0,4 % », et « 0,0 % » tout court quand rien n'a bougé."""
    return nombre_fr(v, decimales, round(v, decimales) != 0) + "\u00a0%"


class Planche:
    """Une image prête à publier. `format` : portrait (1080 × 1920), landscape (1920 × 1080) ou square (1080 × 1080)."""

    def __init__(self, format: str, titre: str, precision: str, pied: str = ""):
        self.format = format if format in FORMATS else "portrait"
        self.l, self.h = FORMATS[self.format]
        self.fig = Figure(figsize=(self.l / _PPP, self.h / _PPP), dpi=_PPP, facecolor=PETROLE)
        FigureCanvasAgg(self.fig)
        self.fond = self.fig.add_axes((0, 0, 1, 1))
        self.fond.set_xlim(0, self.l)
        self.fond.set_ylim(self.h, 0)
        self.fond.axis("off")
        self.donnees: list = []       # ce qui apparaît peu à peu dans la version animée
        self.cadres: list = []        # où : (haut, bas) de chaque graphique, en pixels
        m = 64
        if self.format == "portrait":
            self._poser_logo(m, 150, 300)
            self.texte(m, 318, titre, 92, IVOIRE, True, largeur=self.l - 2 * m)
            self.texte(m, 384, precision, 42, DOUX, largeur=self.l - 2 * m)
            haut, bas, bord = 440, 1480, 36
        else:
            large = 250 if self.format == "square" else 330
            self._poser_logo(self.l - m - large, 62, large)
            self.texte(m, 118, titre, 68 if self.format == "square" else 78, IVOIRE, True, largeur=self.l - 2 * m - large - 50)
            self.texte(m, 172, precision, 34 if self.format == "square" else 38, DOUX, largeur=self.l - 2 * m)
            haut, bas, bord = 210, self.h - 36, 36
        self.fond.add_patch(FancyBboxPatch((bord, haut), self.l - 2 * bord, bas - haut, boxstyle="round,pad=0,rounding_size=48",
                                           fc=IVOIRE, ec="none"))
        # l'intérieur de la feuille, sous lequel court le pied : (gauche, haut, droite, bas)
        lignes = [x for x in pied.split("\n") if x]
        if self.format == "landscape" and lignes:
            lignes = [" ".join(lignes)]
        self.dedans = (bord + 44, haut + 40, self.l - bord - 44, bas - 36 - 40 * len(lignes) - (14 if lignes else 0))
        for i, x in enumerate(lignes):
            self.texte(bord + 44, bas - 40 - 40 * (len(lignes) - 1 - i), x, 30, PRECISION, largeur=self.l - 2 * bord - 88 - 230)
        if lignes:
            self.texte(self.l - bord - 44, bas - 40, "captentdb.fr", 32, ENCRE, True, ancre="right")

    # ── Les mots et le logo ──────────────────────────────────────────────────

    def _poser_logo(self, x: int, y: int, largeur: int) -> None:
        i = _logo()
        i = i.resize((largeur, round(largeur * i.height / i.width)), Image.LANCZOS)
        # en pixels entiers et sans rééchantillonner : le trait reste net
        self.fig.figimage(np.asarray(i), xo=x, yo=self.h - y - i.height, zorder=5)
        self.place_logo = (x, y, x + i.width, y + i.height)

    def large(self, mots: str, taille: float, gras: bool = False) -> float:
        """La largeur de ces mots, en pixels."""
        t = self.fond.text(0, 0, mots, fontproperties=_police(gras))
        t.set_fontsize(_pt(taille))
        l = t.get_window_extent(self.fig.canvas.get_renderer()).width
        t.remove()
        return l

    def texte(self, x: float, y: float, mots: str, taille: float, couleur: str = ENCRE, gras: bool = False,
              ancre: str = "left", largeur: float | None = None):
        """Une ligne, posée sur sa ligne de base. `largeur` : elle rétrécit pour y tenir."""
        t = self.fond.text(x, y, mots, fontproperties=_police(gras), color=couleur, ha=ancre, va="baseline", zorder=6)
        t.set_fontsize(_pt(taille))
        if largeur:
            vraie = t.get_window_extent(self.fig.canvas.get_renderer()).width
            if vraie > largeur:
                t.set_fontsize(_pt(taille * largeur / vraie))
        return t

    # ── Un graphique ─────────────────────────────────────────────────────────

    def graphique(self, x: float, y: float, l: float, h: float):
        ax = self.fig.add_axes((x / self.l, 1 - (y + h) / self.h, l / self.l, h / self.h))
        ax.patch.set_alpha(0)
        ax.set_axis_off()
        ax.margins(0)
        self.cadres.append((round(y), round(y + h)))
        return ax

    def noter(self, *artistes) -> None:
        """Ces traits viennent des données : la version animée les découvre peu à peu."""
        for a in artistes:
            self.donnees.extend(a if isinstance(a, (list, tuple)) or hasattr(a, "patches") else [a])

    def echelle(self, ax, bas: float, haut: float, ecrire=None, valeurs=None, loin_de=(), ecart: float = 54) -> None:
        """L'échelle à droite, un filet par nombre. `loin_de` : les hauteurs où un mot est déjà écrit."""
        ax.set_ylim(bas, haut)
        if valeurs is None:
            valeurs = [v for v in MaxNLocator(nbins=5, steps=[1, 2, 2.5, 5, 10]).tick_values(bas, haut) if bas < v < haut]
        if ecrire is None:
            pas = abs(valeurs[1] - valeurs[0]) if len(valeurs) > 1 else 1
            decimales = next((d for d in range(9) if abs(round(pas, d) - pas) < pas * 1e-6), 8)
            ecrire = lambda v: nombre_fr(v, decimales)   # noqa: E731
        hauteur = ax.get_window_extent().height
        for v in valeurs:
            ax.axhline(v, color=FILET, lw=_pt(2), zorder=0)
            if all(abs(v - x) / (haut - bas) * hauteur > ecart for x in loin_de):
                self._a_droite(ax, v, ecrire(v), PRECISION)

    def _a_droite(self, ax, v: float, mots: str, couleur: str, **plus):
        """Un mot dans la marge de droite, à la hauteur de cette valeur."""
        t = ax.annotate(mots, xy=(1, v), xycoords=("axes fraction", "data"), xytext=(_pt(16), 0), textcoords="offset points",
                        ha="left", va="center", fontproperties=_police(False), color=couleur, annotation_clip=False, **plus)
        t.set_fontsize(_pt(31))
        return t

    def dernier(self, ax, v: float, mots: str) -> None:
        """Le dernier prix : un fil jusqu'au bord, et son étiquette."""
        fil = ax.axhline(v, color=ENCRE, lw=_pt(2), ls=(0, (2, 4)), zorder=3)
        self.noter(fil, self._a_droite(ax, v, mots, IVOIRE, zorder=9,
                                       bbox={"boxstyle": "round,pad=0.32,rounding_size=0.75", "fc": ENCRE, "ec": "none"}))

    def dates(self, ax, reperes: list[tuple[int, str]]) -> None:
        """Quelques dates sous le graphique : (rang de la bougie, mots)."""
        for i, mots in reperes:
            t = ax.annotate(mots, xy=(i, 0), xycoords=("data", "axes fraction"), xytext=(0, -_pt(22)), textcoords="offset points",
                            ha="center", va="top", fontproperties=_police(False), color=PRECISION, annotation_clip=False)
            t.set_fontsize(_pt(31))

    def bougies(self, ax, o, h, l, c, vide: int = 0) -> None:
        """`vide` : autant de places libres à droite de la dernière."""
        o, h, l, c = (np.asarray(v, dtype=float) for v in (o, h, l, c))
        x, mince = np.arange(len(c)), (h.max() - l.min()) * .003
        ax.set_xlim(-.8, len(c) - .2 + vide)
        for couleur, q in ((HAUSSE, c >= o), (BAISSE, c < o)):
            if q.any():
                self.noter(ax.vlines(x[q], l[q], h[q], color=couleur, lw=_pt(3), zorder=4),
                           ax.bar(x[q], np.maximum(np.abs(c - o)[q], mince), .68, np.minimum(o, c)[q], color=couleur, zorder=5))

    def courbe(self, ax, y, couleur: str, epais: float = 5, x=None, **plus) -> None:
        self.noter(ax.plot(np.arange(len(y)) if x is None else x, y, color=couleur, lw=_pt(epais), solid_capstyle="round",
                           solid_joinstyle="round", zorder=6, **plus))

    def legende(self, x: float, y: float, noms: list[tuple[str, str]], fin: float | None = None) -> float:
        """Chaque courbe et son nom, sur une ligne, au-dessus du graphique ; elle passe à la suivante au bout.
        Rend la hauteur de sa dernière ligne."""
        x0, rendu = x, self.fig.canvas.get_renderer()
        for couleur, mots in noms:
            t = self.texte(x + 46, y, mots, 31, ENCRE)
            large = 46 + t.get_window_extent(rendu).width
            if fin and x > x0 and x + large > fin:
                x, y = x0, y + 46
                t.set_position((x + 46, y))
            self.fond.plot([x, x + 32], [y - 10, y - 10], color=couleur, lw=_pt(7), solid_capstyle="round", zorder=6)
            x += large + 34
        return y

    # ── Le résultat ──────────────────────────────────────────────────────────

    def image(self, vide: bool = False) -> Image.Image:
        """`vide` : la même image, sans ce qui vient des données."""
        for a in self.donnees:
            a.set_visible(not vide)
        self.fig.canvas.draw()
        for a in self.donnees:
            a.set_visible(True)
        return Image.fromarray(np.asarray(self.fig.canvas.buffer_rgba())[..., :3].copy())

    def png(self) -> str:
        """En base64, comme l'écran et l'archive l'attendent."""
        b = io.BytesIO()
        self.image().save(b, "PNG", optimize=True)
        return base64.b64encode(b.getvalue()).decode()

    def _palette(self, plein: Image.Image) -> Image.Image:
        """Les 256 couleurs d'un GIF. Celles du site y sont telles quelles, et l'aiguille du logo a les siennes : elle
        ne fait que quelques points, et son corail devenait le rouge des bougies."""
        site = [int(c[i:i + 2], 16) for c in (PETROLE, IVOIRE, ENCRE, PRECISION, FILET, DOUX, CORAIL, HAUSSE, BAISSE, BLEU, ROUILLE, GRIS, "#FFFFFF")
                for i in (1, 3, 5)]
        logo = np.asarray(plein.crop(tuple(v // 2 for v in self.place_logo))).reshape(-1, 3)
        vifs = logo[np.ptp(logo.astype(int), axis=1) > 60]
        aiguille = Image.fromarray(vifs.reshape(1, -1, 3)).quantize(48, dither=Image.Dither.NONE).getpalette()[:144]
        reste = plein.quantize(190, dither=Image.Dither.NONE).getpalette()[:570]
        p = Image.new("P", (1, 1))
        p.putpalette((site + aiguille + reste)[:768])
        return p

    def gif(self, images: int = 26) -> str:
        """Le graphique se découvre de gauche à droite, puis reste. Moitié moins grand : un GIF pèse vite lourd."""
        taille = (self.l // 2, self.h // 2)
        plein, vide = self.image().resize(taille, Image.LANCZOS), self.image(vide=True).resize(taille, Image.LANCZOS)
        palette = self._palette(plein)
        g, _, d, _ = self.dedans
        suite = []
        for k in range(images):
            x = round((g + (d - g) * (k + 1) / images) / 2)
            f = vide.copy()
            f.paste(plein.crop((0, 0, x, taille[1])), (0, 0))
            if k < images - 1:
                for haut, bas in self.cadres:
                    f.paste(CORAIL, (x - 2, haut // 2, x + 1, bas // 2))
            suite.append(f.quantize(palette=palette, dither=Image.Dither.NONE))
        b = io.BytesIO()
        suite[0].save(b, "GIF", save_all=True, append_images=suite[1:], duration=[70] * (images - 1) + [2600], loop=0)
        return base64.b64encode(b.getvalue()).decode()
