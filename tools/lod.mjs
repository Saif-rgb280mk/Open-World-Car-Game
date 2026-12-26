// Rebuilds the distance model (LOD2) of every car from its clean near model (LOD1), and tucks the roof lining under the roof skin.
// node tools/lod.mjs public/cars [ids]
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { MeshoptSimplifier as MS } from 'meshoptimizer'; import { enc } from './pack.mjs';
await MS.ready; const PS = 8000, dir = process.argv[2]; let ids = process.argv.slice(3); if (!ids.length) ids = fs.readdirSync(dir).filter(f => f.endsWith('.1.bin')).map(f => f.slice(0, -6));
function dec(file) {
  const b = zlib.inflateRawSync(fs.readFileSync(file)), hl = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + hl)); let o = 4 + hl;
  const p16 = (n, st, k) => { const a = new Float32Array(n * st); for (let c = 0; c < st; c++) { let p = 0; for (let i = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8; p = (p + (z >>> 1 ^ -(z & 1))) << 16 >> 16; a[i * st + c] = p * k; } o += n * 2; } return a; }, by = n => { const a = new Uint8Array(n); let p = 0; for (let i = 0; i < n; i++) a[i] = p = (p + b[o + i]) & 255; o += n; return a; };
  for (const s of H.secs) for (const g in s.g) { const [nv, ni] = s.g[g], p = p16(nv, 3, 1 / PS), n = p16(nv, 3, 1 / 32767), m0 = by(nv), m1 = by(nv), m = new Float32Array(nv * 2), f = new Uint32Array(ni); for (let i = 0; i < nv; i++) { m[i * 2] = m0[i]; m[i * 2 + 1] = m1[i] / 255; } let hi = 0; for (let k = 0; k < ni; k++) { const v = hi - (b[o + k] | b[o + ni + k] << 8 | b[o + 2 * ni + k] << 16); f[k] = v; if (v >= hi) hi = v + 1; } o += ni * 3; s.g[g] = { p, n, m, f }; }
  return H;
}
/** join vertices that only differ in normal, reduce the shape itself, then light it again with fresh normals split at real creases */
function far(g, target, err) {
  const nv = g.p.length / 3, key = new Map(), re = new Uint32Array(nv), P = [], M = []; for (let i = 0; i < nv; i++) { const k = [0, 1, 2].map(c => Math.round(g.p[i * 3 + c] * 1500)).join() + '|' + g.m[i * 2]; let v = key.get(k); if (v === undefined) { key.set(k, v = M.length / 2); P.push(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]); M.push(g.m[i * 2], g.m[i * 2 + 1]); } re[i] = v; }
  let f = Uint32Array.from(g.f, i => re[i]); f = f.filter((_, i) => { const t = i - i % 3; return f[t] !== f[t + 1] && f[t + 1] !== f[t + 2] && f[t] !== f[t + 2]; }); const p = Float32Array.from(P); [f] = MS.simplify(f, p, 3, Math.min(f.length, target * 3), err, ['Prune']);
  const nf = f.length / 3, fn = new Float32Array(f.length), at = new Map(); for (let t = 0; t < nf; t++) { const [a, b, c] = [f[t * 3] * 3, f[t * 3 + 1] * 3, f[t * 3 + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]); fn[t * 3] = u[1] * v[2] - u[2] * v[1]; fn[t * 3 + 1] = u[2] * v[0] - u[0] * v[2]; fn[t * 3 + 2] = u[0] * v[1] - u[1] * v[0]; for (let k = 0; k < 3; k++) { const i = f[t * 3 + k]; at.has(i) ? at.get(i).push(t) : at.set(i, [t]); } }
  const len = t => Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1e-12, oP = [], oN = [], oM = [], oF = new Uint32Array(f.length), seen = new Map();
  for (let t = 0; t < nf; t++) for (let k = 0; k < 3; k++) { const i = f[t * 3 + k], l = len(t), n = [0, 0, 0]; for (const u of at.get(i)) if ((fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2]) / (l * len(u)) > .74) for (let c = 0; c < 3; c++) n[c] += fn[u * 3 + c]; const L = Math.hypot(...n) || 1, q = n.map(v => v / L), id = i + '|' + q.map(v => Math.round(v * 40)).join(); let v = seen.get(id); if (v === undefined) { seen.set(id, v = oM.length / 2); oP.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); oN.push(...q); oM.push(M[i * 2], M[i * 2 + 1]); } oF[t * 3 + k] = v; }
  return { p: Float32Array.from(oP), n: Float32Array.from(oN), m: Float32Array.from(oM), f: oF };
}
for (const id of ids) {
  const file = path.join(dir, id + '.1.bin'), H = dec(file), l1 = H.secs[0].g, q = l1.parts; let top = 0, moved = 0; for (let i = 1; i < l1.paint.p.length; i += 3) top = Math.max(top, l1.paint.p[i]);
  if (!H.meta.tuck) for (let i = 0; i < q.p.length / 3; i++) if ([31, 32].includes(q.m[i * 2]) && q.p[i * 3 + 1] > top - .16 && Math.abs(q.n[i * 3 + 1]) > .5) { q.p[i * 3 + 1] -= .035; moved++; } H.meta.tuck = 1;
  const l2 = { paint: far(l1.paint, 3000, .02), parts: far(l1.parts, 2600, .03), glass: l1.glass && far(l1.glass, 260, .03) }; const n = enc({ meta: H.meta, secs: [H.secs[0], { n: 'lod2', g: l2 }] }, file); console.log(id, 'lining', moved, 'far', Object.values(l2).map(g => g ? g.f.length / 3 : 0).join('+'), (n / 1024 | 0) + 'KB');
}
