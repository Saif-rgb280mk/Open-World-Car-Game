// Signs of the climbing hills: a big board at the foot of each way up, a small one on the junction and one on the summit. All boards share one picture and one mesh.
import * as THREE from 'three'; import { cv, ctex, ani } from '../core/textures.js'; import { Geo } from '../core/geo.js'; import { patch } from '../core/shared.js';
/** the drive mode that gets a normal off-roader up, measured with tools/testcrawl.mjs */
export const NEED = ['', '4H', '4HLc', '4HLc', '4LL', '4LL', '4LLc', '4LLcc', '4LLcc', '4LLccc', '4LLccc'];
const COL = ['#2b4d78', '#1f7a43', '#1f7a43', '#1f5fa8', '#1f5fa8', '#c8641a', '#c8641a', '#b3201c', '#141517', '#5b1f86', '#141517'], CW = 512, CH = 320, NX = 4, NY = 4;
function boards(C) {
  const c = cv(CW * NX, CH * NY), g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; const F = '"Saira Extra Condensed",sans-serif', fit = (t, x, y, px, w, k = 700) => { do g.font = `${k} ${px}px ${F}`; while (g.measureText(t).width > w && (px -= 4) > 20); g.fillText(t, x, y); };
  C.forEach((h, i) => { const X = i % NX * CW, Y = (i / NX | 0) * CH, lv = h.lv; g.fillStyle = COL[lv]; g.fillRect(X, Y, CW, CH); g.strokeStyle = '#f1efe8'; g.lineWidth = 9; g.strokeRect(X + 15, Y + 15, CW - 30, CH - 30); g.fillStyle = '#f1efe8';
    if (lv) { fit('LEVEL ' + lv, X + CW / 2, Y + 88, 132, 440, 800); fit(h.n, X + CW / 2, Y + 178, 76, 440); } else { fit(h.n, X + CW / 2, Y + 104, 116, 440, 800); fit('Wild mountain', X + CW / 2, Y + 181, 50, 440); }
    g.fillRect(X + 15, Y + 218, CW - 30, 88); g.fillStyle = COL[lv]; fit(`${h.deg}°   ${h.H} m   ` + (lv > 6 ? 'Only ' + NEED[lv] : lv ? 'Use ' + NEED[lv] : h.deg > 31 ? 'Use 4LLc' : 'Use 4LL'), X + CW / 2, Y + 264, 62, 450, 800); });
  const t = ctex(c); t.anisotropy = ani(16); return t;
}
export function buildLevels(L, col, mat) {
  const C = L.def.climbs, G = new THREE.Group(), post = new Geo({ aB: 4 }), P = [], N = [], U = [], I = [];
  const board = (i, x, z, a, w, y0) => { /* its front looks along (sin a, cos a) */
    const h = w * CH / CW, s = Math.sin(a), c = Math.cos(a), y = Math.min(...[-.42, .42].map(q => L.terrain(x + c * w * q, z - s * w * q))), b = y + y0, uu = i % NX / NX, vv = 1 - ((i / NX | 0) + 1) / NY, at = (u, v, o) => [x + c * u + s * o, v, z - s * u + c * o]; const k = P.length / 3;
    for (const [u, v] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { P.push(...at(u * w, b + v * h, .07)); N.push(s, 0, c); U.push(uu + (u + .5) / NX, vv + v / NY); } I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    post.at.aB = [6, 0, 0, 0]; post.col = [.42, .44, .47]; const box = (u, v, o, hx, hy, hz) => { const [X, Y, Z] = at(u, v, o); post.box(X, Y - hy, Z, hx, hy * 2, hz, a, true, true); };
    box(0, b + h / 2, .035, w / 2 + .03, h / 2 + .03, .03); for (const u of w > 2.5 ? [-.36, .36] : [0]) { box(u * w, y + (y0 + h) / 2 - .5, -.06, .06, (y0 + h) / 2 + .5, .06); const [X, , Z] = at(u * w, 0, -.06); col.circle(X, Z, .14, null, y - 2, b + h); }
    /* a cap of snow along the top edge */ post.col = [.86, .9, .96]; post.at.aB = [7, 0, 0, 0]; box(0, b + h + .07, .02, w / 2 + .02, .045, .075); };
  C.forEach((c, i) => { const A = Math.atan2(c.ax, c.az), at = (d, s) => [c.x + c.ax * d - c.az * s, c.z + c.az * d + c.ax * s]; const [x, z] = at(c.R + 22, 11); board(i, x, z, A - .25, 5, 1.5); const [u, v] = at(-3, 7.5); board(i, u, v, A, 1.9, 1.3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const map = boards(C), m = new THREE.MeshStandardMaterial({ map, roughness: .55, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .05 });
  for (const e of [new THREE.Mesh(g, patch(m, 'levels', {})), new THREE.Mesh(post.build(), mat)]) { e.matrixAutoUpdate = false; e.receiveShadow = true; e.castShadow = e.material === mat; G.add(e); } G.userData.own = [g, m, map]; return G;
}
