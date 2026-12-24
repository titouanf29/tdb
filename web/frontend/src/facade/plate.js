// Nord dessiné à plat : pour les petites tailles en attendant sa photo, et pour les appareils sans 3D.
const P = { a: 80, b: 72, p: 2.75 };
// le même galet que la version 3D, vu de face : une courbe lisse passant par quelques points
function silhouette() {
  const pts = [], N = 28;
  for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n = Math.pow(Math.abs(c) ** P.p + Math.abs(s) ** P.p, -1 / P.p), h = s * n, l = 1 - 0.075 * h - 0.03 * Math.max(0, h) * h; pts.push([c * n * P.a * l, -h * P.b]); }
  let d = `M${pts[0].map((v) => v.toFixed(1)).join(' ')}`;
  for (let i = 0; i < N; i++) { const [a, b, c, e] = [-1, 0, 1, 2].map((k) => pts[(i + k + N) % N]); d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map((v) => v.toFixed(1)).join(' ')}`; }
  return d + 'Z';
}
export const SILHOUETTE = silhouette(); let n = 0;
export function nordPlat() {
  const id = 'np' + ++n;
  return `<svg viewBox="-117 -134 234 234" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFC548"/><stop offset=".55" stop-color="#FDB02B"/><stop offset="1" stop-color="#E88A1A"/></linearGradient><clipPath id="${id}c"><path d="${SILHOUETTE}"/></clipPath></defs>
<g class="aiguille"><path d="M0 -131Q15 -108 16.500 -78H-16.500Q-15 -108 0 -131Z" fill="#FF5C33"/><path d="M0 -25Q15 -48 16.500 -78H-16.500Q-15 -48 0 -25Z" fill="#FFF4E0"/><circle cy="-78" r="6" fill="#C98A3A"/></g>
<g fill="#EE9A20"><rect x="-49" y="58" width="33" height="34" rx="14"/><rect x="16" y="58" width="33" height="34" rx="14"/></g><g fill="#F8A828"><ellipse cx="-33" cy="90" rx="19" ry="8.500"/><ellipse cx="33" cy="90" rx="19" ry="8.500"/></g>
<g fill="#F2A022"><ellipse cx="-81" cy="42" rx="12.500" ry="21" transform="rotate(18 -81 42)"/><ellipse cx="81" cy="42" rx="12.500" ry="21" transform="rotate(-18 81 42)"/></g>
<path d="${SILHOUETTE}" fill="url(#${id})"/>
<g clip-path="url(#${id}c)"><path d="M-90 13Q0 24 90 13V38Q0 50 -90 38Z" fill="var(--foulard,#0F6A70)"/></g><path d="M-82 14Q-85 26 -80 37M82 14Q85 26 80 37" fill="none" stroke="var(--foulard,#0F6A70)" stroke-width="7" stroke-linecap="round"/>
<g fill="var(--foulard,#0F6A70)" stroke="rgba(6,34,38,.16)" stroke-width="1"><path d="M42 30L62 68Q53 77 42 72L34 32Z"/><path d="M36 30L43 74Q33 80 24 73L30 32Z"/><rect x="26" y="17" width="27" height="24" rx="11"/></g>
<g class="yeux" fill="#06181B"><ellipse cx="-29" cy="-10" rx="9.800" ry="16.500"/><ellipse cx="29" cy="-10" rx="9.800" ry="16.500"/><g fill="#fff"><circle cx="-26" cy="-16.500" r="3.600"/><circle cx="32" cy="-16.500" r="3.600"/></g></g>
<path d="M-6 -1Q0 5.500 6 -1" fill="none" stroke="#06181B" stroke-width="3.400" stroke-linecap="round"/></svg>`;
}
