// Climbable rock. One set of rock shapes is used for drawing and for the wheels: each shape carries a height map of its own upper surface.
import * as THREE from 'three'; import { rng, fbm, clamp } from '../core/shared.js';
export const KINDS = 5, M = 41; // 0-2 boulders, 3 slab, 4 ledge block
let shapes = null;
/** height map of a mesh's upper surface, over -1.05..1.05 */
export function bake(g, e = 1.05) { g = g.index ? g.toNonIndexed() : g.clone(); if (e !== 1.05) g.scale(1.05 / e, 1, 1.05 / e); const P = g.attributes.position;
  const H = new Float32Array(M * M).fill(-9), st = 2.1 / (M - 1); for (let t = 0; t < P.count; t += 3) { const x = [0, 1, 2].map(q => P.getX(t + q)), y = [0, 1, 2].map(q => P.getY(t + q)), z = [0, 1, 2].map(q => P.getZ(t + q)), D = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2]); if (Math.abs(D) < 1e-9) continue;
    for (let i = Math.max(0, Math.ceil((Math.min(...x) + 1.05) / st)); i <= Math.min(M - 1, (Math.max(...x) + 1.05) / st); i++) for (let j = Math.max(0, Math.ceil((Math.min(...z) + 1.05) / st)); j <= Math.min(M - 1, (Math.max(...z) + 1.05) / st); j++) { const X = i * st - 1.05, Z = j * st - 1.05, a = ((z[1] - z[2]) * (X - x[2]) + (x[2] - x[1]) * (Z - z[2])) / D, b = ((z[2] - z[0]) * (X - x[2]) + (x[0] - x[2]) * (Z - z[2])) / D; if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue; const h = a * y[0] + b * y[1] + (1 - a - b) * y[2]; if (h > H[j * M + i]) H[j * M + i] = h; } }
  for (let i = 0; i < M * M; i++) if (H[i] < -2) H[i] = -.6; return H;
}
function shape(k, low) {
  const sd = k * 1.37 + .4, g = new THREE.IcosahedronGeometry(1, low ? 2 : k > 2 ? 5 : 4), P = g.attributes.position, pl = [];
  if (k < 3) for (let q = 0; q < 9; q++) { const a = q * 2.39 + sd, b = Math.sin(q * 1.7 + sd * 3) * .8; pl.push([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), .8 + .12 * ((q * .618 + sd) % 1)]); }
  else if (k === 3) { pl.push([.16, .98, .06, .5], [-.3, .94, -.12, .62]); for (let q = 0; q < 7; q++) { const a = q * .9 + .3; pl.push([Math.cos(a) * .86, .5, Math.sin(a) * .86, .84 + .08 * ((q * .618) % 1)]); } }
  else pl.push([0, 1, .05, .62], [.06, .99, -.05, .64], [0, .12, .99, .5], [0, .1, -.99, .52], [.7, .7, 0, .92], [-.72, .69, 0, .9], [0, .75, .66, .76], [0, .72, -.69, .77]);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let r = 1; for (const [a, b, c, l] of pl) { const d = x * a + y * b + z * c; if (d * r > l) r = l / d; } const n1 = fbm(x * 2.3 + sd, y * 2.6 + z * 1.9, 3), n2 = fbm(z * 5.2 + sd, x * 4.1 + y * 6, 3), ly = Math.sin(y * (k > 2 ? 15 : 9) + n1 * 5 + sd); r *= 1 + .13 * n1 + .07 * n2 - .045 * clamp(ly * 3, -1, 1) * (1 - y * y); P.setXYZ(i, x * r, y * r, z * r); }
  g.computeVertexNormals(); if (low) return g;
  return { g, H: bake(g) };
}
export const rockShapes = () => shapes || (shapes = Array.from({ length: KINDS }, (_, k) => ({ ...shape(k), low: shape(k, 1) })));
/** height of a unit rock at local x, z */
export function top(H, x, z) { const u = (x + 1.05) / 2.1 * (M - 1), v = (z + 1.05) / 2.1 * (M - 1); if (u < 0 || v < 0 || u >= M - 1 || v >= M - 1) return -9; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * M + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + M] * (1 - a) + H[k + M + 1] * a) * b; }
/** places every climbable rock of a map: physics into L, one draw entry per rock through `draw(kind, x, y, z, turn, radius, tint, squash)` */
export function placeRocks(L, def, draw, wall = () => { }) {
  const r = rng(def.id.length * 977 + 5), S = rockShapes(); let n = 0;
  const Q = {}; const put = (k, x, z, R, H, turn = r() * 6.283, sink = .42) => { const g = (a, b) => { const t = L.terrain(a, b); L.road(a, b, null, Q, .6); return Q.seg && Q.y > t ? Q.y : t; }, y0 = g(x, z), d = R * .7, A = g(x + d, z), B = g(x - d, z), C = g(x, z + d), D = g(x, z - d), f = k === 3 ? 1 : k === 4 ? .5 : .7, q = f * Math.min(1, 1 / (Math.hypot(A - B, C - D) / (2 * d) || 1)), gx = (A - B) / (2 * d) * q, gz = (C - D) / (2 * d) * q, y = y0 + Math.min(0, A - gx * d - y0, B + gx * d - y0, C - gz * d - y0, D + gz * d - y0) * .8 - H * sink; L.addRock({ x, z, r: R * 1.05, R, H, y, m: S[k].H, c: Math.cos(turn), s: Math.sin(turn), gx, gz }); draw(k, x, y, z, turn, R, .78 + r() * .46, H / R, gx, gz); n++; };
  const boulder = (x, z, R, H) => put(r() * 3 | 0, x, z, R, H);
  for (const e of L.edges) { if (e.type !== 'trail' || !e.S) continue; const P = e.S, hard = e.hard || 2; let s0 = 26, q = 0; const at = s => { const i = clamp(P.findIndex(p => p.s >= s), 1, P.length - 1), a = P[i - 1], b = P[i], t = clamp((s - a.s) / (b.s - a.s || 1), 0, 1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; };
    const side = (p, o, f = 0) => [p.x - p.dz * o + p.dx * f, p.z + p.dx * o + p.dz * f];
    while (s0 < e.len - 24) { const kind = (e.mix || ['garden', 'ledge', 'slab', 'notch'])[q++ % (e.mix?.length || 4)], len = Math.min(e.len - 20 - s0, 34 + r() * 26);
      if (kind === 'garden') for (let i = 0; i < len * 3.4; i++) { const p = at(s0 + r() * len), o = (r() + r() - 1) * 10, R = r() < .14 * hard ? .7 + r() * .35 * hard : .24 + r() * .4; const [x, z] = side(p, o); boulder(x, z, R, R * (.6 + r() * .3)); }
      else if (kind === 'ledge') for (let d = 0; d < len; d += 6.5 + r() * 3) { const p = at(s0 + d), a = Math.atan2(-p.dx, -p.dz), H = .1 + .15 * hard + r() * .12; for (let o = -8; o <= 8; o += 2.1) { const [x, z] = side(p, o + r() * .5, r() * .7); const h = 1.9 + r() * .7, up = H * (.85 + r() * .3); put(4, x, z, 1.55 + r() * .55, h, a + (r() - .5) * .3, .62 - up / h); } for (let i = 0; i < 7; i++) { const [x, z] = side(p, (r() - .5) * 14, 1.5 + r() * 2.5), R = .2 + r() * .3; boulder(x, z, R, R * .7); } }
      else if (kind === 'slab') for (let d = 0; d < len; d += 5.2) for (let o = -5.2; o <= 5.3; o += 5.2) { const [x, z] = side(at(s0 + d), o + (r() - .5) * 1.6, (r() - .5) * 2), R = 2.6 + r() * 1.5; put(3, x, z, R, 1.1 + r() * .34 * hard, undefined, .34); }
      else for (let d = 0; d < len; d += 2.2) { const p = at(s0 + d), c = Math.sin(d * .17) * 1.1; for (const sg of [1, -1]) { const R = 1.1 + r() * .7, [x, z] = side(p, c + sg * (1.75 + r() * .5)); put(r() * 3 | 0, x, z, R, R * (.62 + .1 * hard)); const W = 1.8 + r() * 1.4, [x2, z2] = side(p, c + sg * (4.6 + r() * 1.6)); put(r() * 3 | 0, x2, z2, W, W * (.8 + r() * .3)); } const [x, z] = side(p, c + (r() - .5) * 1.5), R = .2 + r() * .35; boulder(x, z, R, R * .7); }
      s0 += len + 12 + r() * 10; }
    for (let s = 14; s < e.len - 14; s += 9 + r() * 12) for (const sg of [1, -1]) if (r() < .62) { const R = 1.6 + r() * r() * 3.6, [x, z] = side(at(s), sg * (8.4 + R + r() * 7)); if (L.road(x, z, null, {}, R + 1.5).seg) continue; const H = R * (.8 + r() * .5); put(r() * 3 | 0, x, z, R, H, undefined, .2); if (H > 1.5) wall(x, z, R * .72, L.terrain(x, z) - 3, L.terrain(x, z) + H * .55); }
    for (let i = 0; i < e.len / 1.6; i++) { const p = at(r() * e.len), [x, z] = side(p, (r() - .5) * 13), R = .1 + r() * .2; boulder(x, z, R, R * .7); } }
  for (const g of def.parks || []) { const o = L.byName[g[0]], R0 = g[1]; for (let i = 0; i < R0 * 7; i++) { const a = r() * 6.283, d = 13 + Math.sqrt(r()) * R0, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; if (L.road(x, z, null, {}, 1.5).seg?.e.type !== undefined && r() < .97 || L.slope(x, z) > .7) continue; const u = r(); if (u < .1) put(3, x, z, 3 + r() * 3, 1.3 + r() * 1.6, undefined, .3); else { const R = u < .3 ? 1.2 + r() * 1.6 : .3 + r() * .8; boulder(x, z, R, R * (.6 + r() * .35)); } } }
  return n;
}
