// Les proportions du téléphone, connues même sans la 3D.
export const TEL = { w: 2.9, d: 0.33, r: 0.45, cadre: 0.115 }, ECRAN = { w: 390, h: 842 };
TEL.sw = TEL.w - 2 * TEL.cadre; TEL.sh = TEL.sw * ECRAN.h / ECRAN.w; TEL.h = TEL.sh + 2 * TEL.cadre;
export const RATIO_TEL = TEL.w / TEL.h; // largeur du téléphone pour une hauteur de 1
export const PIXEL_ECRAN = TEL.sh / TEL.h / ECRAN.h; // un pixel de l'application, pour une hauteur de 1
