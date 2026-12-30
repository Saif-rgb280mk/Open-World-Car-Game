// Road graph + terrain heightfield. Pure data (no rendering) so physics, AI and rendering share one truth.
import { top } from './rocks.js'; import { TW, surface } from './track.js'; import { clamp, lerp, sstep, rng, noise, fbm } from '../core/shared.js';
/** how far the drawn road surface lies below its centre line at a distance d outside its edge: used by the road mesh and by the physics, so they cannot differ */
export const SKIRT = { road: [[.9, -.04], [4, -1.15]], city: [[1.6, -.5]] };
/** ploughed snow beside a road: [metres outside the edge, share of the bank's height]. The last point is below ground, like every road edge */
export const BANK = [[.35, 0], [1.05, .62], [1.8, 1], [2.7, .8], [4, -1]];
/** t: 0..1 along the piece, sd: side (sign of the lateral offset) */
export const bankY = (d, h) => { let x0 = 0, y0 = 0; for (const [x, k] of BANK) { const y = k < 0 ? -1.15 : k * h; if (d <= x) return y0 + (y - y0) * (d - x0) / (x - x0); x0 = x; y0 = y; } return -9; };
export const skirt = (s, d, sd = 1, t = 0) => { if (d <= 0 || s.k) return 0; if (s.e.T.bank) return bankY(d, sd > 0 ? s.bp0 + (s.bp1 - s.bp0) * t : s.bm0 + (s.bm1 - s.bm0) * t); let x0 = 0, y0 = 0; for (const [x, y] of s.e.city ? SKIRT.city : SKIRT.road) { if (d <= x) return y0 + (y - y0) * (d - x0) / (x - x0); x0 = x; y0 = y; } return -9; };
import { Wall } from './wall.js';
export const CS = 192, CELL = 8;
/** map size, set by the map being built (these are live: every module sees the current map's values). NC: tiles of 192 m per side, a multiple of 4 */
export let NC = 28, HALF = CS * NC / 2, N = NC * 24 + 1;
export const setSize = n => { NC = n; HALF = CS * n / 2; N = n * 24 + 1; };
export const SURF = { asphalt: 0, gravel: 1, dirt: 2, grass: 3, sand: 4, snow: 5, mud: 6, rock: 7, walk: 8, water: 9, packed: 10, powder: 11, ice: 12 };
export const RT = { // hw half width, lanes per direction, speed limit (m/s), st: shader style, grade max
  avenue: { hw: 11, lanes: 2, v: 17, st: 1, grade: .06, lamps: 1 }, street: { hw: 7, lanes: 1, v: 13, st: 2, grade: .06, lamps: 1 },
  highway: { hw: 9.5, lanes: 2, v: 28, st: 3, grade: .07, rail: 1 }, express: { hw: 9, lanes: 2, v: 27, st: 3, grade: .07, rail: 1, lamps: 1 },
  rural: { hw: 5, lanes: 1, v: 20, st: 4, grade: .09 }, mountain: { hw: 5.2, lanes: 1, v: 17, st: 5, grade: .115, rail: 1, ba: 19, ta: 30, sm: 60 },
  gravel: { hw: 4.6, lanes: 1, v: 13, st: 10, surf: 1, grade: .15, ba: 24, ta: 40, sm: 45 }, dirt: { hw: 4, lanes: 0, v: 10, st: 11, surf: 2, grade: .2, ba: 40, ta: 60, sm: 25 }, mud: { hw: 4, lanes: 0, v: 8, st: 12, surf: 6, grade: .22, ba: 40, ta: 60, sm: 20 }, trail: { hw: 4.4, lanes: 0, v: 3, st: 11, surf: 2, grade: .44, ba: 90, ta: 900, sm: 12 },
  /* race track: hw covers track, kerbs, run-off and pits (world/track.js); race: half width of the part cars race on. No traffic */ circuit: { hw: TW.half, race: TW.race, lanes: 0, v: 60, st: 0, grade: .05, sm: 80, seg: 2.6 },
  /* the endless straight road, drawn by strip.js */ strip: { hw: 12.4, race: 10.4, lanes: 0, v: 90, st: 9, grade: .05 },
  // winter roads. bank: height of the ploughed snow along both sides
  plowed: { hw: 5.4, lanes: 1, v: 18, st: 4, grade: .08, bank: .62, ba: 14, ta: 30, sm: 80 }, snowroad: { hw: 5, lanes: 1, v: 13, st: 13, surf: 10, grade: .1, bank: .7, ba: 24, ta: 40, sm: 60 }, snowpass: { hw: 5.2, lanes: 1, v: 11, st: 13, surf: 10, grade: .115, rail: 1, bank: .55, ba: 24, ta: 34, sm: 60 },
  /* the way up a climbing hill: packed by the cars before you, as steep as the hill itself */ snowclimb: { hw: 5, lanes: 0, v: 3, st: 14, surf: 10, grade: 1.9, bank: .2, ba: 90, ta: 900, sm: 3, vc: .055 },
  snowtrail: { hw: 4.2, lanes: 0, v: 7, st: 14, surf: 10, grade: .27, bank: .3, ba: 60, ta: 200, sm: 22 }, iceroad: { hw: 7, lanes: 0, v: 8, st: 15, surf: 12, grade: .1, ba: 60, ta: 200, sm: 20 },
};
const SEG = 6;
export class Layout {
  constructor(def) {
    setSize(def.size || 28); this.half = HALF; this.def = def; this.nodes = []; this.byName = {}; this.edges = []; this.grids = []; this.paths = []; this.flats = def.flats || [];
    this.water = def.water ?? 0; this.dry = !!def.dry; this.winter = !!def.winter; this.ice = def.ice ?? -1e9; /* level of the frozen lake: all ground at this height is ice */
  }
  node(name, x, z, o = {}) { const n = { id: this.nodes.length, name, x, z, y: null, edges: [], ...o }; this.nodes.push(n); if (name) this.byName[name] = n; return n; }
  base(x, z) { return this.def.base(x, z); }
  /** city grid of streets. xs, zs: coordinates; avenue indexes; skip(i,j) */
  grid(g) {
    const { id, xs, zs, y, avX = [], avZ = [], skipX, skipZ } = g; const m = {}; this.grids.push(g); g.y = y;
    xs.forEach((x, i) => zs.forEach((z, j) => { m[i + ',' + j] = this.node(id + i + ',' + j, x, z, { y, city: g }); }));
    const E = (a, b, t) => this.edgeRaw(a, b, [[a.x, a.z], [b.x, b.z]], t, { city: g });
    for (let j = 0; j < zs.length; j++) for (let i = 0; i < xs.length - 1; i++) if (!skipZ?.(i, j)) E(m[i + ',' + j], m[(i + 1) + ',' + j], avZ.includes(j) ? 'avenue' : 'street');
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < zs.length - 1; j++) if (!skipX?.(i, j)) E(m[i + ',' + j], m[i + ',' + (j + 1)], avX.includes(i) ? 'avenue' : 'street');
    g.hwX = i => avX.includes(i) ? RT.avenue.hw : RT.street.hw; g.hwZ = j => avZ.includes(j) ? RT.avenue.hw : RT.street.hw;
  }
  edgeRaw(a, b, pts, type, o = {}) { const e = { id: this.edges.length, a, b, type, T: RT[type], pts, ...o }; this.edges.push(e); a.edges.push(e); b.edges.push(e); return e; }
  /** smooth path through points; strings are node names. */
  path(type, list, o = {}) {
    const pts = [];
    list.forEach(p => { if (typeof p === 'string') { const n = this.byName[p]; if (!n) throw new Error('node ' + p); pts.push({ x: n.x, z: n.z, n }); } else if (p.hp) this.hairpins(pts, p); else pts.push({ x: p[0], z: p[1] }); });
    this.paths.push({ type, pts, o });
  }
  hairpins(pts, p) { const [x0, z0, x1, z1] = p.hp, n = p.n, W = p.w, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), px = -dz / L, pz = dx / L; for (let i = 0; i < n; i++) { const t0 = (i + 0.18) / n, t1 = (i + 0.82) / n, s = i % 2 ? 1 : -1, w = W * (0.8 + 0.35 * ((i * 7) % 3) / 2); pts.push({ x: x0 + dx * t0 + px * w * s, z: z0 + dz * t0 + pz * w * s }); pts.push({ x: x0 + dx * t1 + px * w * s, z: z0 + dz * t1 + pz * w * s }); } }
  /** Broad reshaping: mountains bend toward grade-limited road profiles so passes sit in believable valleys. */
  carve() {
    const C = 48, M = Math.ceil(2 * HALF / C) + 1, W = new Float32Array(M * M), D = new Float32Array(M * M), Q = new Float32Array(M * M).fill(1e9); this.field = null;
    const secs = []; for (const p of this.paths) { const [all, rg] = this.trace(p); this.profile(all, RT[p.type], p, rg, true); for (const [a, b, na, nb] of rg) if (na && nb) secs.push([na, nb, (b - a) * SEG * (p.o.grade || RT[p.type].grade) * 0.8]); }
    for (let it = 0; it < 300; it++) for (const [a, b, m] of secs) { const d = b.y - a.y, e = Math.abs(d) - m; if (e <= 0) continue; const fa = a.city ? 0 : 1, fb = b.city ? 0 : 1, t = fa + fb; if (!t) continue; const q = e / t * Math.sign(d); a.y += q * fa; b.y -= q * fb; }
    for (const p of this.paths) { if (p.o.elev || p.o.raise || p.o.tunnelAt || p.o.nocarve) continue; const [all] = this.trace(p); const h = this.profile(all, RT[p.type], p, this._ranges, true);
      for (let q = 0; q < all.length; q += 3) { const s = all[q], b = this.h0(s.x, s.z); if (b < this.water + 1) continue; const d0 = h[q] - b, R = 380; for (let j = Math.max(0, Math.ceil((s.z - R + HALF) / C)); j <= Math.min(M - 1, (s.z + R + HALF) / C); j++) for (let i = Math.max(0, Math.ceil((s.x - R + HALF) / C)); i <= Math.min(M - 1, (s.x + R + HALF) / C); i++) { const d = Math.hypot(i * C - HALF - s.x, j * C - HALF - s.z); if (d > R) continue; const w = 1 / (1 + Math.pow(d / 45, 3)), k = j * M + i; W[k] += w; D[k] += w * d0; if (d < Q[k]) Q[k] = d; } } }
    const F = new Float32Array(M * M); for (let k = 0; k < M * M; k++) if (W[k]) F[k] = D[k] / W[k] * sstep(370, 110, Q[k]);
    for (let it = 0; it < 4; it++) { const G2 = F.slice(); for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const k = j * M + i; F[k] = (G2[k] * 4 + 2 * (G2[k - 1] + G2[k + 1] + G2[k - M] + G2[k + M]) + G2[k - M - 1] + G2[k - M + 1] + G2[k + M - 1] + G2[k + M + 1]) / 16; } }
    this.field = (x, z) => { const fx = clamp((x + HALF) / C, 0, M - 1.001), fz = clamp((z + HALF) / C, 0, M - 1.001), i = fx | 0, j = fz | 0, k = j * M + i; let u = fx - i, v = fz - j; u = lerp(u, u * u * (3 - 2 * u), .12); v = lerp(v, v * v * (3 - 2 * v), .12); let d = lerp(lerp(F[k], F[k + 1], u), lerp(F[k + M], F[k + M + 1], u), v); if (d) for (const g of this.grids) { const X = g.xs, Z = g.zs, q = Math.max(X[0] - x, x - X[X.length - 1], Z[0] - z, z - Z[Z.length - 1]); if (q < 130) d *= sstep(10, 130, q); } return d; };
  }
  build(progress) {
    this.carve();
    const H = this.H = new Float32Array(N * N); this.hole = new Uint8Array(N * N); this.roadD = new Float32Array(N * N).fill(99);
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) H[k] = this.h0(i * CELL - HALF, j * CELL - HALF);
    this.samplePaths(); this.sampleCity(); if (this.track) this.pads = this.planner?.(this); this.conform(); this.index(); this.banks(); this.normals(); this.walls = (this.def.climbs || []).filter(c => c.wall).map(c => new Wall(this, c));
  }
  h0(x, z) { const b = this.base(x, z); if (!this.field) return b; const w = Math.max(this.water, this.ice); if (b < w + 0.4) return b; return Math.max(b + this.field(x, z), Math.min(b, w + 1.6)); }
  trace(p) {
      const P = p.pts, T = RT[p.type], closed = p.o.closed, SG = T.seg || SEG; const S = []; // dense centripetal catmull
      const at = i => closed ? P[(i + P.length) % P.length] : P[i] || (i < 0 ? { x: 2 * P[0].x - P[1].x, z: 2 * P[0].z - P[1].z } : { x: 2 * P[P.length - 1].x - P[P.length - 2].x, z: 2 * P[P.length - 1].z - P[P.length - 2].z });
      const m = closed ? P.length : P.length - 1;
      for (let i = 0; i < m; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), L = Math.hypot(c.x - b.x, c.z - b.z), n = Math.max(2, Math.round(L / 2));
        const t01 = Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)) || 1, t12 = Math.sqrt(L) || 1, t23 = Math.sqrt(Math.hypot(d.x - c.x, d.z - c.z)) || 1;
        const f = k => { const A = a[k], B = b[k], Cc = c[k], D = d[k]; return [(Cc - B + t12 * ((B - A) / t01 - (Cc - A) / (t01 + t12))), (Cc - B + t12 * ((D - Cc) / t23 - (D - B) / (t12 + t23)))]; }; const mx = f('x'), mz = f('z');
        for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2; S.push({ x: h1 * b.x + h2 * mx[0] + h3 * c.x + h4 * mx[1], z: h1 * b.z + h2 * mz[0] + h3 * c.z + h4 * mz[1], n: j === 0 ? b.n : null }); } }
      const last = at(m); S.push({ x: last.x, z: last.z, n: last.n });
      // resample between named nodes at ~SG
      const cuts = []; S.forEach((s, i) => { if (s.n || i === 0 || i === S.length - 1) cuts.push(i); });
      const all = [], ranges = [];
      for (let c = 0; c < cuts.length - 1; c++) { const a = cuts[c], b = cuts[c + 1]; let len = 0; const cum = [0]; for (let i = a + 1; i <= b; i++) { len += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z); cum.push(len); } const n = Math.max(2, Math.round(len / SG)); const st = all.length; let q = 0; for (let k = 0; k <= n; k++) { if (k === 0 && c > 0) continue; const d = len * k / n; while (q < cum.length - 2 && cum[q + 1] < d) q++; const t = (d - cum[q]) / Math.max(1e-6, cum[q + 1] - cum[q]); all.push({ x: lerp(S[a + q].x, S[a + q + 1].x, t), z: lerp(S[a + q].z, S[a + q + 1].z, t) }); }
        ranges.push([c > 0 ? st - 1 : st, all.length - 1, S[a].n, S[b].n, len]); }
      this._ranges = ranges; return [all, ranges];
  }
  samplePaths() {
    for (const p of this.paths) {
      const T = RT[p.type], [all, ranges] = this.trace(p);
      this.profile(all, T, p, ranges);
      for (const [i0, i1, na, nb] of ranges) { const sm = all.slice(i0, i1 + 1).map(s => ({ ...s })); const A = na || this.node(null, sm[0].x, sm[0].z, { y: sm[0].y }), B = nb || this.node(null, sm[sm.length - 1].x, sm[sm.length - 1].z, { y: sm[sm.length - 1].y }); if (!na && sm === ranges) 0; const e = this.edgeRaw(A, B, null, p.type, { path: p, name: p.o.name }); e.S = sm; if (T.race && this.track) this.lap(e, A, B); }
    }
    for (const n of this.nodes) if (n.y == null) n.y = this.h0(n.x, n.z);
  }
  profile(all, T, p, ranges, dry) {
    const SG = T.seg || SEG, n = all.length, g = p.o.grade || T.grade, w = Math.round((p.o.smooth ?? T.sm ?? 80) / SG), wl = this.water + 4.5;
    let h = all.map(s => { const b = this.h0(s.x, s.z); return p.o.ford ? Math.max(b, this.water - 0.35) : Math.max(b, wl); });
    if (p.o.elev) h = h.map((v, i) => v + p.o.elev);
    for (const pr of p.o.raise || []) all.forEach((s, i) => { const d = Math.hypot(s.x - pr[0], s.z - pr[1]); if (d < pr[2]) h[i] = Math.max(h[i], pr[3]); });
    for (let it = 0; it < 2; it++) { const c = [0]; for (let i = 0; i < n; i++) c.push(c[i] + h[i]); h = h.map((_, i) => { const a = Math.max(0, i - w), b = Math.min(n - 1, i + w); return (c[b + 1] - c[a]) / (b - a + 1); }); }
    const up = h.slice(), lo = h.slice(), D = SG * g; for (let i = 1; i < n; i++) { up[i] = Math.max(up[i], up[i - 1] - D); lo[i] = Math.min(lo[i], lo[i - 1] + D); } for (let i = n - 2; i >= 0; i--) { up[i] = Math.max(up[i], up[i + 1] - D); lo[i] = Math.min(lo[i], lo[i + 1] + D); }
    h = up.map((u, i) => (u + lo[i]) / 2);
    // pin junction heights, then clamp into the grade cone around every pin
    const pins = []; ranges.forEach(([a, b, na, nb]) => { if (na && !pins.some(q => q.i === a)) pins.push({ i: a, n: na }); if (nb && !pins.some(q => q.i === b)) pins.push({ i: b, n: nb }); });
    if (p.o.ford) { /* a ford goes through the river, not over it on a bank: the bed is fixed and the road slopes down to it on both sides */ for (let i = 1; i < n - 1; i++) { const near = q => q >= 0 && q < n && this.h0(all[q].x, all[q].z) < this.water + .25; if ((near(i) || near(i - 1) || near(i + 1)) && !pins.some(q => q.i === i)) pins.push({ i, n: { y: this.water - .34 - .1 * Math.sin(i * .9), bed: 1 } }); } }
    pins.sort((a, b) => a.i - b.i); const free = pins.filter(q => q.n.y == null); for (const q of free) { let y = h[q.i], u = 1e9, l = -1e9; for (const o of pins) if (o.n.y != null) { u = Math.min(u, o.n.y + g * 0.9 * SG * Math.abs(o.i - q.i)); l = Math.max(l, o.n.y - g * 0.9 * SG * Math.abs(o.i - q.i)); } q.n.y = l > u ? (l + u) / 2 : clamp(y, l, u); }
    if (pins.length) { const nr = i => { let a = null, b = null; for (const q of pins) { if (q.i <= i) a = q; if (q.i >= i) { b = q; break; } } return [a, b]; };
      for (let i = 0; i < n; i++) { const [a, b] = nr(i), f = 2.5; const cone = q => g * SG * Math.max(0, Math.abs(i - q.i) - f); let u = 1e9, l = -1e9; if (a) { u = Math.min(u, a.n.y + cone(a)); l = Math.max(l, a.n.y - cone(a)); } if (b) { u = Math.min(u, b.n.y + cone(b)); l = Math.max(l, b.n.y - cone(b)); }
        if (a && b && a !== b && Math.abs(a.n.y - b.n.y) > g * SG * Math.max(1, b.i - a.i - 2 * f)) h[i] = lerp(a.n.y, b.n.y, (sstep(-0.25, 1.25, (i - a.i) / (b.i - a.i)) - 0.074074) / 0.851852); else h[i] = clamp(h[i], l, u); }
      for (const q of pins) h[q.i] = q.n.y; }
    for (let it = 0; it < 6; it++) for (let i = 1; i < n - 1; i++) if (!pins.some(q => q.i === i)) h[i] = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4;
    { // vertical curves: no crest or dip sharper than a real road engineer would allow for this surface
      const pin = new Uint8Array(n); for (const q of pins) pin[q.i] = 1; const lim = (T.vc || (T.surf ? .0075 : .0032)) * SG * SG; for (let it = 0; it < 900; it++) { let mx = 0; for (let j = 1; j < n - 1; j++) { const i = it & 1 ? n - 1 - j : j, c = h[i - 1] - 2 * h[i] + h[i + 1], e = c > lim ? c - lim : c < -lim ? c + lim : 0; if (!e) continue; mx = Math.max(mx, Math.abs(e)); const a = pin[i] ? 0 : 1, b = pin[i - 1] || i === 1 ? 0 : 1, d = pin[i + 1] || i === n - 2 ? 0 : 1, w = 4 * a + b + d; if (!w) continue; const q = e / w; if (a) h[i] += 2 * q; if (b) h[i - 1] -= q; if (d) h[i + 1] -= q; } if (mx < .004) break; } }
    if (dry) return h;
    const kind = new Uint8Array(n); const bt = p.o.bridgeAt ?? T.ba ?? 9, tt = p.o.tunnelAt ?? T.ta ?? 17;
    for (let i = 0; i < n; i++) { const b = this.h0(all[i].x, all[i].z); if (!p.o.ford && (h[i] - b > bt || (b < this.water + 0.5 && h[i] > this.water + 2.5) || (p.o.elev && h[i] - b > 4.5))) kind[i] = 1; else if (!p.o.noTunnel && b - h[i] > tt) kind[i] = 2; }
    const runs = (k, min) => { let s = -1; for (let i = 0; i <= n; i++) { const on = i < n && kind[i] === k; if (on && s < 0) s = i; if (!on && s >= 0) { if ((i - s) * SG < min) for (let j = s; j < i; j++) kind[j] = 0; else if (k === 1) { for (let j = Math.max(0, s - 1); j < s; j++) if (!kind[j]) kind[j] = 1; if (i < n && !kind[i]) kind[i] = 1; } s = -1; } } };
    runs(1, 14); runs(2, 60);
    all.forEach((s, i) => { s.y = h[i]; s.k = kind[i]; });
  }
  /** what the circuit is like at every point of its centre line, from its own plan */
  lap(e, a, b) { const T = this.track, S = e.S, s0 = a.lap ?? 0, L = T.gap(b.lap ?? 0, s0) || T.len, n = S.length - 1; e.lap0 = s0; e.track = 1; S.forEach((s, i) => { s.q = T.at(s0 + (L < 0 ? L + T.len : L) * i / n); s.sl = s0 + (L < 0 ? L + T.len : L) * i / n; }); }
  /** the race track under a point: kerb, run-off, gravel or grass. Same rule as the picture */
  race(r, o) { const g = r.seg, S = g.e.S, i = g.id - g.e.seg0, A = S[i].q, B = S[i + 1].q, t = r.along / g.L, R = r.lat > 0, v = R ? 'r' : 'l', m = k => A[k + v] + (B[k + v] - A[k + v]) * t; const q = this._sf || (this._sf = {}); surface(Math.abs(r.lat), m('k'), m('g'), m('a'), q); o.kb = q.kb; o.tr = q.sf === 1 ? 1 : 0; o.h += q.dy; return q.sf; }
  sampleCity() { for (const e of this.edges) if (!e.S) { const L = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), n = Math.max(1, Math.round(L / 25)); e.S = []; for (let i = 0; i <= n; i++) { const t = i / n; e.S.push({ x: lerp(e.a.x, e.b.x, t), z: lerp(e.a.z, e.b.z, t), y: lerp(e.a.y, e.b.y, t), k: 0 }); } } }
  /** where a side road runs alongside or into a bigger one, it takes that road's exact height until the two part, then eases back to its own */
  merge() {
    const rank = e => (e.city ? 1e3 : 0) + e.T.hw * 10 - this.edges.indexOf(e) * 1e-3, ES = [...this.edges].sort((a, b) => rank(b) - rank(a));
    for (const e of ES) { if (e.city) continue; const S = e.S, n = S.length; if (n < 4) continue; for (const end of [0, 1]) { const N0 = end ? e.b : e.a, O = this.edges.filter(o => o !== e && o.S && rank(o) > rank(e) && (N0.edges.includes(o) || o.S.some(q => (q.x - N0.x) ** 2 + (q.z - N0.z) ** 2 < 22500))); if (!O.length) continue; let last = 0, from = -1; const at = i => S[end ? n - 1 - i : i]; let run = 0;
      for (let i = 1; i < n - 1; i++) { const s = at(i); run += Math.hypot(s.x - at(i - 1).x, s.z - at(i - 1).z); let hit = null, bd = e.T.hw + 1.5;
        if (run < 140) for (const o of O) for (let q = 0; q < o.S.length - 1; q++) { const a = o.S[q], b = o.S[q + 1], ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz || 1, t = ((s.x - a.x) * ux + (s.z - a.z) * uz) / L2; if (t < 0 || t > 1) continue; const d = Math.hypot(s.x - a.x - ux * t, s.z - a.z - uz * t) - o.T.hw, y = a.y + (b.y - a.y) * t; if (d < bd && Math.abs(y - s.y) < (N0.edges.includes(o) ? 4 : 1.8)) { bd = d; hit = y; } }
        if (hit != null) { last = hit - s.y; from = run; s.y = hit; } else if (from >= 0) { const f = Math.min(60, e.len0 || 60), k = 1 - sstep(0, f, run - from); if (k <= 0) break; s.y += last * k; } else if (run > 140) break; } } } }
  conform() {
    this.merge();
    const H = this.H, W = new Float32Array(N * N), WH = new Float32Array(N * N), D = this.roadD;
    for (const e of this.edges) { if (e.city) continue; const hw = e.T.hw, S = e.S; for (let q = 0; q < S.length; q++) { const s = S[q]; if (s.k) continue; const R = 72, i0 = Math.max(0, Math.ceil((s.x - R + HALF) / CELL)), i1 = Math.min(N - 1, Math.floor((s.x + R + HALF) / CELL)), j0 = Math.max(0, Math.ceil((s.z - R + HALF) / CELL)), j1 = Math.min(N - 1, Math.floor((s.z + R + HALF) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * CELL - HALF - s.x, j * CELL - HALF - s.z) - hw; if (d > R - hw) continue; const k = j * N + i, w = 1 / Math.pow(Math.max(0.8, d + 1), 3); W[k] += w; WH[k] += w * s.y; if (d < D[k]) D[k] = d; } } }
    for (let k = 0; k < N * N; k++) if (W[k] > 0) { const rh = WH[k] / W[k] - 0.42, d = D[k], b = H[k], R = clamp(Math.abs(rh - b) * 1.7, 7, 58); H[k] = b < this.water - 0.2 && d > 2 && b < rh ? b : lerp(rh, b, sstep(4.5, 4.5 + R, d)); }
    // a hill over every tunnel: the ground is raised to cover the tube, falling away gently and never on to an open road
    { const C = new Float32Array(N * N); for (const e of this.edges) { if (e.city) continue; const hw = e.T.hw; for (const s of e.S) { if (s.k !== 2) continue; const R = hw + 34, y = s.y + 9.6; for (let j = Math.max(1, Math.floor((s.z - R + HALF) / CELL)); j <= Math.min(N - 2, Math.ceil((s.z + R + HALF) / CELL)); j++) for (let i = Math.max(1, Math.floor((s.x - R + HALF) / CELL)); i <= Math.min(N - 2, Math.ceil((s.x + R + HALF) / CELL)); i++) { const k = j * N + i, d = Math.max(0, Math.hypot(i * CELL - HALF - s.x, j * CELL - HALF - s.z) - hw - 9), h = y - d * d / (d + 14) * .62; if (h > H[k] && (!C[k] || h > C[k])) C[k] = h; } } } for (let k = 0; k < N * N; k++) if (C[k]) { const top = W[k] > 0 ? WH[k] / W[k] - .42 + Math.max(0, D[k] - 4.5) * 1.05 : 1e9; H[k] = Math.max(H[k], Math.min(C[k], top)); } }
    // tunnels: keep terrain above the tube, open holes at the portals
    for (const e of this.edges) { if (e.city) continue; const S = e.S, hw = e.T.hw; for (let q = 0; q < S.length; q++) { const s = S[q]; if (s.k !== 2) continue; const R = hw + 4; for (let j = Math.floor((s.z - R + HALF) / CELL); j <= Math.ceil((s.z + R + HALF) / CELL); j++) for (let i = Math.floor((s.x - R + HALF) / CELL); i <= Math.ceil((s.x + R + HALF) / CELL); i++) { if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) continue; const k = j * N + i; let mn = Math.min(H[k], H[k + 1], H[k + N], H[k + N + 1]); if (mn < s.y + 8.5) this.hole[k] = 1; } } }
    // flatten city pads
    for (const g of this.grids) { const m = 24; for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = i * CELL - HALF, z = j * CELL - HALF, X = g.xs, Z = g.zs, q = Math.max(X[0] - x, x - X[X.length - 1], Z[0] - z, z - Z[Z.length - 1]); if (q < 90) { const y = g.y - 0.42; if (q < m) { H[k] = D[k] > 20 ? y : Math.min(H[k], y); D[k] = Math.min(D[k], 6); } else if (D[k] > 8) H[k] = lerp(y, H[k], sstep(m, 90, q)); } } }
    if (this.pads) for (const p of this.pads) { const R = Math.hypot(p.hx, p.hz) + 40, c = Math.cos(p.a), s = Math.sin(p.a); for (let j = Math.max(0, Math.floor((p.z - R + HALF) / CELL)); j <= Math.min(N - 1, (p.z + R + HALF) / CELL); j++) for (let i = Math.max(0, Math.floor((p.x - R + HALF) / CELL)); i <= Math.min(N - 1, (p.x + R + HALF) / CELL); i++) { const x = i * CELL - HALF - p.x, z = j * CELL - HALF - p.z, u = Math.abs(x * c - z * s) - p.hx, v = Math.abs(x * s + z * c) - p.hz, d = Math.max(u, v), k = j * N + i; if (d > 36) continue; H[k] = lerp(p.y, H[k], sstep(6, 36, d)); if (d < 7) D[k] = Math.min(D[k], 2); } }
    // last pass: no ground triangle may poke through any road surface
    for (let pass = 0; pass < 12; pass++) { let n = 0; for (const e of this.edges) { if (e.city || pass > 3 && !e.T.vc) continue; const S = e.S, hw = e.T.hw; for (let q = 0; q < S.length - 1; q++) { const a = S[q], b = S[q + 1]; if (a.k === 2 || b.k === 2) continue; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; for (const t of e.T.vc ? [0, .25, .5, .75] : [0, .5]) for (const w of [-1.12, -.6, 0, .6, 1.12]) { const o = w * hw, x = a.x + dx * t - dz / l * o, z = a.z + dz * t + dx / l * o, ex = this.terrain(x, z) - (a.y + (b.y - a.y) * t) + .16; if (ex <= 0) continue; n++; const i = clamp((x + HALF) / CELL | 0, 0, N - 2), j = clamp((z + HALF) / CELL | 0, 0, N - 2), k = j * N + i; H[k] -= ex; H[k + 1] -= ex; H[k + N] -= ex; H[k + N + 1] -= ex; } } } if (!n) break; }
  }
  index() { // spatial hash of road segments
    const s = this.segs = []; this.hash = new Map(); this.HC = 32; this.totalLen = 0;
    for (const e of this.edges) { let acc = 0; e.seg0 = s.length; for (let i = 0; i < e.S.length - 1; i++) { const a = e.S[i], b = e.S[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1e-3; a.s = acc; const sg = { ax: a.x, ay: a.y, az: a.z, dx: (b.x - a.x) / L, dz: (b.z - a.z) / L, by: b.y, L, hw: e.T.hw, e, s: acc, k: a.k && b.k ? a.k : (a.k || b.k), id: s.length }; s.push(sg); acc += L; const R = e.T.hw + 6; for (let x = Math.floor((Math.min(a.x, b.x) - R) / 32); x <= Math.floor((Math.max(a.x, b.x) + R) / 32); x++) for (let z = Math.floor((Math.min(a.z, b.z) - R) / 32); z <= Math.floor((Math.max(a.z, b.z) + R) / 32); z++) { const k = x * 4096 + z; let c = this.hash.get(k); if (!c) this.hash.set(k, c = []); c.push(sg); } } e.S[e.S.length - 1].s = acc; e.len = acc; this.totalLen += acc; }
    for (const n of this.nodes) { n.junction = n.edges.length > 2 || (n.edges.length === 2 && (n.edges[0].type !== n.edges[1].type || n.edges[0].path !== n.edges[1].path)); }
    this.blocks = []; for (const g of this.grids) for (let i = 0; i < g.xs.length - 1; i++) for (let j = 0; j < g.zs.length - 1; j++) { this.blocks.push({ g, i, j, x0: g.xs[i] + g.hwX(i), x1: g.xs[i + 1] - g.hwX(i + 1), z0: g.zs[j] + g.hwZ(j), z1: g.zs[j + 1] - g.hwZ(j + 1), y: g.y }); }
    this.blockHash = new Map(); for (const b of this.blocks) for (let x = Math.floor(b.x0 / 32); x <= Math.floor(b.x1 / 32); x++) for (let z = Math.floor(b.z0 / 32); z <= Math.floor(b.z1 / 32); z++) { const k = x * 4096 + z; (this.blockHash.get(k) || this.blockHash.set(k, []).get(k)).push(b); }
  }
  /** how high the ploughed snow stands at each point of a road: full along open road, none where another road joins, at junctions and on bridges */
  banks() {
    for (const e of this.edges) { if (!e.T.bank) continue; const S = e.S, n = S.length, hw = e.T.hw, o = {}; for (const sd of [1, -1]) { const F = new Float32Array(n); for (let i = 0; i < n; i++) { const s = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, end = Math.min(e.a.edges.length > 1 || e.a.city ? s.s : 99, e.b.edges.length > 1 || e.b.city ? e.len - s.s : 99); let f = s.k || end < 13 || this.block(s.x + nx * sd * (hw + 3), s.z + nz * sd * (hw + 3)) ? 0 : 1; for (const q of [.6, 2.2, 4]) if (f && this.onOther(s.x + nx * sd * (hw + q), s.z + nz * sd * (hw + q), s.y, e, 1.2)) f = 0; F[i] = f; }
        const M = F.map((_, i) => Math.min(F[Math.max(0, i - 1)], F[i], F[Math.min(n - 1, i + 1)])); for (let i = 1; i < n; i++) M[i] = Math.min(M[i], M[i - 1] + .4); for (let i = n - 2; i >= 0; i--) M[i] = Math.min(M[i], M[i + 1] + .4);
        o[sd] = M.map((f, i) => f * e.T.bank * (.72 + .56 * clamp(.5 + 1.4 * fbm(S[i].x * .031 + sd * 3, S[i].z * .031, 3), 0, 1))); }
      S.forEach((s, i) => { s.bp = o[1][i]; s.bm = o[-1][i]; }); for (let i = 0; i < n - 1; i++) { const g = this.segs[e.seg0 + i]; g.bp0 = S[i].bp; g.bp1 = S[i + 1].bp; g.bm0 = S[i].bm; g.bm1 = S[i + 1].bm; } }
  }
  normals() { }
  terrain(x, z) { const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i, H = this.H; const a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); }
  /** nearest road segment around point. out: seg, lat (signed), along, y */
  road(x, z, yRef, out, maxOver = 0) {
    out.seg = null; let best = 1e9, nT = 0; const TP = this._tp || (this._tp = []), TE = this._te || (this._te = []); const c = this.hash.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (!c) return out;
    for (let i = 0; i < c.length; i++) { const s = c[i], px = x - s.ax, pz = z - s.az, t = px * s.dx + pz * s.dz; const tt = t < 0 ? 0 : t > s.L ? s.L : t; const qx = px - s.dx * tt, qz = pz - s.dz * tt, d = Math.sqrt(qx * qx + qz * qz) - s.hw; if (d > maxOver) continue; const y = s.ay + (s.by - s.ay) * tt / s.L; const dy = yRef == null ? 0 : Math.abs(y - yRef); if (yRef != null && dy > 3.2 && (s.k || dy > 14 || d > .5 && !s.e.T.vc)) continue; /* only bridges and tunnels have a second level. A road that lies on the ground is the ground, however steep: a car's nose may be metres above or below its middle */ if (t > -.01 && t < s.L + .01) { TP[nT] = y + (s.e.T.bank ? skirt(s, d, px * -s.dz + pz * s.dx, tt / s.L) : skirt(s, d)); TE[nT++] = s.e; } const score = Math.max(d, -s.hw * 0.5) + dy * 2 + (s.e.T.surf ? 1.5 : 0) + Math.abs(t - tt) * 4; if (score < best) { best = score; out.seg = s; out.lat = px * -s.dz + pz * s.dx; out.d = d; out.along = tt; out.y = y; } }
    if (out.seg) { /* where roads merge, the higher surface is the one you see and drive on */ let m = out.y + skirt(out.seg, out.d, out.lat, out.along / out.seg.L); const lim = out.y + .8; for (let i = 0; i < nT; i++) if (TP[i] > m && TP[i] <= lim && TE[i] !== out.seg.e) m = TP[i]; out.top = m; }
    return out;
  }
  /** is there another road's driving surface here, at this height? Barriers and rails must leave it open */
  onOther(x, z, y, e, m = .3) { const c = this.hash.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (c) for (const s of c) { if (s.e === e) continue; const px = x - s.ax, pz = z - s.az, t = px * s.dx + pz * s.dz; if (t < -1 || t > s.L + 1) continue; if (Math.abs(px * -s.dz + pz * s.dx) < s.hw + m && Math.abs(s.ay + (s.by - s.ay) * t / s.L - y) < 2.4) return true; } return false; }
  /** the closest point of any road, however far away */
  nearRoad(x, z) { let b = null, m = 1e18; for (const e of this.edges) for (let i = 0; i < e.S.length - 1; i++) { const p = e.S[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m && !p.k) { m = d; b = [e, i]; } } const p = b[0].S[b[1]], q = b[0].S[b[1] + 1]; return { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(q.x - p.x, q.z - p.z), e: b[0], i: b[1] }; }
  /** cars turn back here, before the drawn ground ends */
  get edge() { return HALF - 60; }
  block(x, z) { const c = this.blockHash.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (c) for (const b of c) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b; return null; }
  /** ground query for physics. o: {h, surf, road} */
  /** how soft the mud is here, 0 firm to 1 a filled puddle. The same noise and the same formula as the road and ground pictures, so a puddle that is seen is a puddle that splashes */
  mud(x, z, al = 0) { return 1 - sstep(.40, .56, (128 + 210 * fbm(x * .24, z * .24, 4, 4)) / 255 + .036 * al); }
  /** black ice: 0 none, 1 ice. The same noise as the road picture, so ice that is seen is ice that slides */
  black(x, z) { return sstep(.67, .705, (128 + 210 * fbm(x * .088, z * .088, 4, 4)) / 255 + .55 * ((128 + 210 * fbm(x * .0112 + 1.24, z * .0112 + 1.24, 4, 4)) / 255 - .5)); }
  /** wind-packed snow lying on the lake ice */
  drift(x, z) { return sstep(.56, .62, (128 + 210 * fbm(x * .044, z * .044, 4, 4)) / 255); }
  /** depth of loose snow, 0 to 1. Steep ground sheds it */
  deep(x, z) { return clamp(.72 + 1.1 * fbm(x * .023, z * .023, 3), .3, 1); }
  /** the snow under a wheel. sf: the surface found by ground() */
  snow(x, z, t, r, sf, o) {
    if (sf === SURF.powder) { if (t < this.ice + .06 && o.h <= t + .001) { const k = this.drift(x, z); o.surf = k > .5 ? SURF.packed : SURF.ice; return; } o.sd = this.deep(x, z) * (r.seg && r.d < 4 && r.d > 0 ? sstep(.1, 1.4, r.d) : 1); return; }
    if ((sf === SURF.packed || sf === SURF.asphalt) && r.seg && !r.seg.k) { const al = Math.abs(r.lat); if (r.seg.e.T.lanes && !r.seg.e.city && this.black(x, z) > .5) o.surf = SURF.ice; else if (sf === SURF.asphalt && al > r.seg.hw - .9) o.surf = SURF.packed; }
  }
  ground(x, z, yRef, o) {
    const r = this._r || (this._r = {}); this.road(x, z, yRef, r, 4); const t = this.terrain(x, z); let h = t, sf = -1; o.road = null; o.bridge = 0; o.kb = 0; o.tr = 0;
    if (r.seg) { const y = r.seg.k === 2 ? r.y : r.top; if (r.seg.k === 2 && r.d < 2.8 || r.d < .3 && y > t - .25 || y > t) { h = y; sf = r.d < 0.15 ? (r.seg.e.T.surf || 0) : this.winter ? SURF.powder : 1; if (r.seg.e.city && r.d > 0) sf = 0; if (r.seg.e.track && r.d < .3) { o.h = h; sf = this.race(r, o); h = o.h; } } o.road = r.seg; o.lat = r.lat; o.along = r.along; o.d = r.d; o.bridge = r.seg.k; }
    if (this.blocks.length) { const b = this.block(x, z); if (b && yRef < b.y + 3.2 && !(o.bridge && h > b.y + 2)) { h = b.y + 0.15; sf = SURF.walk; } }
    if (sf < 0) { if (t > yRef + 3) { const q = this.road(x, z, yRef, this._r2 || (this._r2 = {}), 4.5); if (q.seg && q.seg.k === 2) h = q.y; /* between a tunnel's wall and the rock. Anywhere else a hill is a hill */ } sf = this.surfAt(x, z, t); if (h < this.water - 0.05 && h > this.water - 3) sf = SURF.water; }
    o.h = h; o.surf = sf; /* depth of the water over the ground here */ o.wd = this.dry || o.bridge === 2 || h >= this.water ? 0 : this.water - h; o.md = sf === SURF.mud && !o.wd ? this.mud(x, z, r.seg && r.d < .3 ? Math.abs(r.lat) : 1.5) : 0; o.sd = 0; if (this.winter) this.snow(x, z, t, r, sf, o); return o;
  }
  /** crawlable boulders and earth ramps: shared by physics (here) and drawing (props) */
  addRock(o) { this.rocks = this.rocks || new Map(); const R = o.L ? Math.hypot(o.L, o.W) / 2 + .5 : o.r; for (let i = Math.floor((o.x - R) / 6); i <= Math.floor((o.x + R) / 6); i++) for (let j = Math.floor((o.z - R) / 6); j <= Math.floor((o.z + R) / 6); j++) { const k = i * 8192 + j, b = this.rocks.get(k); b ? b.push(o) : this.rocks.set(k, [o]); } return o; }
  rockTop(x, z, g) { const b = this.rocks.get(Math.floor(x / 6) * 8192 + Math.floor(z / 6)); let h = -1e9; this.rockKind = 0; if (b) for (const o of b) { const dx = x - o.x, dz = z - o.z; if (o.L) { const u = (dx * o.dx + dz * o.dz) / o.L + .5, v = Math.abs(dx * o.dz - dz * o.dx) / o.W * 2; if (u < 0 || u > 1 || v > 1) continue; const t = u < .82 ? u / .82 : 1; const y = o.y + o.h * t * t * (1.9 - .9 * t) * Math.min(1, (1 - v) * 5 + .05); if (y > h) { h = y; this.rockKind = 2; } } else if (o.m) { if (dx * dx + dz * dz < o.r * o.r) { const y = o.y + (o.gx || 0) * dx + (o.gz || 0) * dz + o.H * top(o.m, (dx * o.c - dz * o.s) / o.R, (dx * o.s + dz * o.c) / o.R); if (y > h) { h = y; this.rockKind = 7; } } } else { const q = 1 - (dx * dx + dz * dz) / (o.r * o.r); if (q > 0) { const y = o.y + o.h * Math.sqrt(q); if (y > h) { h = y; this.rockKind = 7; } } } } return h; }
  slope(x, z) { const e = 6; return Math.hypot(this.terrain(x + e, z) - this.terrain(x - e, z), this.terrain(x, z + e) - this.terrain(x, z - e)) / (2 * e); }
  surfAt(x, z, h) { return this.def.surf(x, z, h, this); }
  /** Dijkstra: returns list of {e, rev} */
  route(a, b, filter) {
    const dist = new Map([[a, 0]]), prev = new Map(), done = new Set(); const q = [a];
    while (q.length) { let bi = 0; for (let i = 1; i < q.length; i++) if (dist.get(q[i]) < dist.get(q[bi])) bi = i; const n = q.splice(bi, 1)[0]; if (n === b) break; if (done.has(n)) continue; done.add(n); for (const e of n.edges) { if (filter && !filter(e)) continue; const m = e.a === n ? e.b : e.a, d = dist.get(n) + e.len / (e.T.v || 10) * 15; if (d < (dist.get(m) ?? 1e9)) { dist.set(m, d); prev.set(m, { e, n }); q.push(m); } } }
    if (!prev.has(b) && a !== b) return null; const out = []; let c = b; while (c !== a) { const p = prev.get(c); out.push({ e: p.e, rev: p.e.b !== c }); c = p.n; } return out.reverse();
  }
  /** Build smooth drivable polyline for a list of node names/objects */
  /** the line of an event: rock climbs stay on the trails */
  line(e, closed) { if (e.wall) return this.walls.find(w => w.lv === e.wall).line(); return this.polyline(e.p, closed, e.t === 'crawl' ? q => q.type === 'trail' || q.type === 'snowclimb' : undefined); }
  polyline(list, closed, filter) {
    const ns = list.map(n => typeof n === 'string' ? this.byName[n] : n); const P = []; if (closed) ns.push(ns[0]);
    for (let i = 0; i < ns.length - 1; i++) { const r = this.route(ns[i], ns[i + 1], filter) || this.route(ns[i], ns[i + 1]); if (!r) { console.warn('no route', list[i], list[i + 1]); continue; } for (const { e, rev } of r) { const S = rev ? [...e.S].reverse() : e.S; S.forEach((s, k) => { if (k === 0 && P.length) return; P.push({ x: s.x, y: s.y, z: s.z, hw: e.T.race || e.T.hw, k: s.k, surf: e.T.surf || 0, city: !!e.city }); }); } }
    // resample 5m
    const R = [P[0]]; let c = P[0]; for (let i = 1; i < P.length; i++) { let b = P[i], d = Math.hypot(b.x - c.x, b.z - c.z); while (d >= 5) { const t = 5 / d; c = { x: lerp(c.x, b.x, t), y: lerp(c.y, b.y, t), z: lerp(c.z, b.z, t), hw: b.hw, k: b.k, surf: b.surf, city: b.city }; R.push(c); d = Math.hypot(b.x - c.x, b.z - c.z); } }
    const n = R.length, g = i => closed ? R[(i + n) % n] : R[clamp(i, 0, n - 1)]; let X = R.map(p => p.x), Z = R.map(p => p.z);
    for (let it = 0; it < 9; it++) { const x2 = X.slice(), z2 = Z.slice(); for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue; const a = (i - 1 + n) % n, b = (i + 1) % n; x2[i] = (X[a] + X[i] * 2 + X[b]) / 4; z2[i] = (Z[a] + Z[i] * 2 + Z[b]) / 4; const dx = x2[i] - R[i].x, dz = z2[i] - R[i].z, d = Math.hypot(dx, dz), m = R[i].hw * 0.6; if (d > m) { x2[i] = R[i].x + dx * m / d; z2[i] = R[i].z + dz * m / d; } } X = x2; Z = z2; }
    let s = 0; R.forEach((p, i) => { p.x = X[i]; p.z = Z[i]; }); R.forEach((p, i) => { const q = g(i + 1), o = g(i - 1); const dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz) || 1; p.dx = dx / l; p.dz = dz / l; p.s = s; if (i < n - 1) s += Math.hypot(R[i + 1].x - p.x, R[i + 1].z - p.z); });
    R.forEach((p, i) => { const a = g(i - 2), b = g(i + 2); p.c = Math.asin(clamp(a.dx * b.dz - a.dz * b.dx, -1, 1)) / 20; });
    R.length2 = s; R.closed = !!closed; return R;
  }
}
