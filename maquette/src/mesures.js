// Les proportions du téléphone, connues même sans la 3D.
export const TEL = { w: 2.9, d: 0.3, r: 0.43, bord: 0.075, cadre: 0.085 }, ECRAN = { w: 390, h: 842 };
TEL.sw = TEL.w - 2 * TEL.cadre; TEL.sh = TEL.sw * ECRAN.h / ECRAN.w; TEL.h = TEL.sh + 2 * TEL.cadre;
export const RATIO_TEL = TEL.w / TEL.h; // largeur du téléphone pour une hauteur de 1
export const PIXEL_ECRAN = TEL.sh / TEL.h / ECRAN.h; // un pixel de l'application, pour une hauteur de 1
