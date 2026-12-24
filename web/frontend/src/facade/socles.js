// Les petits mondes de la version légère : la photo du vrai décor en 3D, une par monde, chargée seulement quand on la regarde.
/* global IMAGES */
export const dessinSocle = (id) => `<img src="${IMAGES[`monde-${id}.webp`]}" width="480" height="390" alt="" decoding="async">`;
