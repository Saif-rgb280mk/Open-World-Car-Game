// rounds the shading of painted panels the way pressed metal bends: normals over about 1.5 cm, stored shade over about 4 cm, along the surface only.
// The shape is not touched. node tools/polish.mjs public/cars id [id...]   (run once per build: tools/cars.sh does)
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { enc } from './pack.mjs';
export function dec(file) {
  const z = zlib.inflateRawSync(fs.readFileSync(file)), l = z.readUInt32LE(0), H = JSON.parse(z.subarray(4, 4 + l)); let o = 4 + l;
  const p16 = (n, st, k) => { const a = new Float32Array(n * st); for (let c = 0; c < st; c++) { let pr = 0; for (let i = 0; i < n; i++) { const q = z[o + i] | z[o + n + i] << 8, d = q >>> 1 ^ -(q & 1); pr = (pr + d) << 16 >> 16; a[i * st + c] = pr * k; } o += n * 2; } return a; };
  const by = n => { const a = new Uint8Array(n); let pr = 0; for (let i = 0; i < n; i++) { pr = (pr + z[o + i]) & 255; a[i] = pr; } o += n; return a; };
  for (const s of H.secs) for (const g in s.g) { const [nv, nf] = s.g[g], p = p16(nv, 3, 1 / 8000), n = p16(nv, 3, 1 / 32767), a = by(nv), b = by(nv), m = new Float32Array(nv * 2), f = new Uint32Array(nf); for (let i = 0; i < nv; i++) { m[i * 2] = a[i]; m[i * 2 + 1] = b[i] / 255; } let hi = 0; for (let i = 0; i < nf; i++) { const v = hi - (z[o + i] | z[o + nf + i] << 8 | z[o + 2 * nf + i] << 16); f[i] = v; if (v >= hi) hi = v + 1; } o += nf * 3; s.g[g] = { p, n, m, f }; }
  return H;
}
export function polish(g, sn = .013, sa = .026) {
  const { p, n, m, f } = g, nv = p.length / 3, A = new Float32Array(nv), C = .045 * 2.2, H = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, ci = v => Math.floor(v / C);
  for (let i = 0; i < f.length; i += 3) { const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 6; A[f[i]] += ar; A[f[i + 1]] += ar; A[f[i + 2]] += ar; }
  // the wider the mesh, the wider the rounding: on big calm panels it has to reach the next points or the light shows them as bands
  const E = new Float32Array(nv), Q = new Uint16Array(nv); for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) { const a = f[i + k], b = f[i + (k + 1) % 3], d = Math.min(.05, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2])); E[a] += d; E[b] += d; Q[a]++; Q[b]++; }
  // folded edges: where a face stands across its own stored normal it belongs to the return flange, which keeps what it has
  const fl = new Uint8Array(nv); for (let i = 0; i < f.length; i += 3) { const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3; if (n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2] < .2 || n[a] * n[c] + n[a + 1] * n[c + 1] + n[a + 2] * n[c + 2] < .2) fl[f[i]] = fl[f[i + 1]] = fl[f[i + 2]] = 1; }
  for (let i = 0; i < nv; i++) { const k = key(ci(p[i * 3]), ci(p[i * 3 + 1]), ci(p[i * 3 + 2])); let L = H.get(k); if (!L) H.set(k, L = []); L.push(i); }
  const N = new Float32Array(n), M = new Float32Array(m);
  for (let i = 0; i < nv; i++) { const el = E[i] / Math.max(1, Q[i]), s1 = Math.min(.034, Math.max(sn, el * .85)), s2 = Math.min(.045, Math.max(sa, el)), kn = 1 / (2 * s1 * s1), ka = 1 / (2 * s2 * s2), R = Math.min(C, Math.max(s1, s2) * 2.4);
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2], X = ci(x), Y = ci(y), Z = ci(z); let sx = 0, sy = 0, sz = 0, sw = 0, sv = 0;
    for (let u = X - 1; u <= X + 1; u++) for (let v = Y - 1; v <= Y + 1; v++) for (let w = Z - 1; w <= Z + 1; w++) { const L = H.get(key(u, v, w)); if (L) for (const j of L) { const dx = p[j * 3] - x, dy = p[j * 3 + 1] - y, dz = p[j * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d > R * R) continue; const q = n[j * 3] * a + n[j * 3 + 1] * b + n[j * 3 + 2] * c; if (q < .35) continue; const ar = A[j] + 1e-7, e = Math.exp(-d * kn) * ar * q; sx += n[j * 3] * e; sy += n[j * 3 + 1] * e; sz += n[j * 3 + 2] * e; const t = Math.exp(-d * ka) * ar * q * (fl[j] ? .15 : 1); sw += t; sv += t * m[j * 2 + 1]; } }
    const l = Math.hypot(sx, sy, sz); if (l > 1e-12) { N[i * 3] = sx / l; N[i * 3 + 1] = sy / l; N[i * 3 + 2] = sz / l; } if (sw > 0) M[i * 2 + 1] = sv / sw;
  }
  return { p, n: N, m: M, f };
}
/** a corner with no direction at all shades as a white or black hole: give it the direction of the faces it belongs to */
export function mend(g) {
  const { p, n, f } = g, bad = new Map(); for (let i = 0; i < n.length; i += 3) if (!(Math.hypot(n[i], n[i + 1], n[i + 2]) > .5)) bad.set(i / 3, [0, 0, 0]); if (!bad.size) return 0;
  for (let i = 0; i < f.length; i += 3) { const t = [f[i], f[i + 1], f[i + 2]]; if (!t.some(v => bad.has(v))) continue; const [a, b, c] = t.map(v => v * 3), u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of t) if (bad.has(q)) { const w = bad.get(q); for (let k = 0; k < 3; k++) w[k] += x[k]; } }
  for (const [i, w] of bad) { let l = Math.hypot(...w); if (!(l > 1e-9)) { w[0] = 0; w[1] = 1; w[2] = 0; l = 1; } for (let k = 0; k < 3; k++) n[i * 3 + k] = w[k] / l; } return bad.size;
}
/** a corner whose direction points away from its own face darkens the whole triangle: panels got dark teeth along their edges. Such a corner gets the direction of the face, on a point of its own */
export function crisp(g) {
  const { p, n, m, f } = g, nv = p.length / 3, P = [], N = [], M = [], F = Uint32Array.from(f), made = new Map();
  for (let i = 0; i < f.length; i += 3) { const t = [f[i], f[i + 1], f[i + 2]], [a, b, c] = t.map(v => v * 3), u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x); if (l < 1e-7) continue; for (let k = 0; k < 3; k++) x[k] /= l;
    const d = t.map(q => n[q * 3] * x[0] + n[q * 3 + 1] * x[1] + n[q * 3 + 2] * x[2]); if (d[0] + d[1] + d[2] <= .2) continue;
    d.forEach((w, k) => { if (w > .42) return; const q = t[k], key = q + ':' + x.map(e => Math.round(e * 6)).join(); let j = made.get(key); if (j === undefined) { j = nv + P.length / 3; made.set(key, j); for (let e = 0; e < 3; e++) { P.push(p[q * 3 + e]); N.push(x[e]); } M.push(m[q * 2], m[q * 2 + 1]); } F[i + k] = j; }); }
  if (!P.length) return 0; const add = (A, B) => { const o = new A.constructor(A.length + B.length); o.set(A); o.set(B, A.length); return o; }; g.p = add(p, P); g.n = add(n, N); g.m = add(m, M); g.f = nv + P.length / 3 > 65535 ? F : f.constructor.from(F); return P.length / 3;
}
if (/polish\.mjs$/.test(process.argv[1])) { const [, , dir, ...ids] = process.argv; for (const id of ids) for (const l of ['0', '1', 'c']) { const f = path.join(dir, id + '.' + l + '.bin'); if (!fs.existsSync(f)) continue; const H = dec(f); let n = 0, b = 0; for (const s of H.secs) for (const k in s.g) b += mend(s.g[k]); if (l === '0' && !H.meta?.polish) { for (const s of H.secs) if (s.g.paint) { n += s.g.paint.p.length / 3; s.g.paint = polish(s.g.paint); } H.meta = { ...H.meta, polish: 1 }; } if (l !== 'c' && !H.meta?.crisp) { for (const s of H.secs) if (s.g.parts) b += crisp(s.g.parts); H.meta = { ...H.meta, crisp: 1 }; } if (n || b) console.log(id, l, n, 'points, mended', b, (enc(H, f) / 1024 | 0) + 'KB'); } }
