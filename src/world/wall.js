// Climbing walls of Levels 7 to 10: rock faces that go up to vertical and lean over backwards. The ground of the map is a height map and cannot hang over, so a wall is a strip of its own:
// a curve in the side view (foot, faces, lip, deck) pulled 26 m wide. A car on it is simulated on the strip rolled out flat, with gravity turned by the angle of the rock under it, and drawn on the real curve.
// The rolled-out strip starts in the same place, height and direction as the map, so driving on and off needs no jump.
import * as THREE from 'three'; import { rng, fbm, clamp, lerp, sstep } from '../core/shared.js'; import { rockShapes, top } from './rocks.js';
const DEG = Math.PI / 180, ST = .25, HWG = 1.3; /* step along the curve, and across for the relief */
export const WALLW = 13, LANEW = 9.2;
/** faces: [angle in degrees, straight metres]; R radius of the bends, lip radius of the top edge */
export const WALLS = {
  7: { faces: [[72, 26], [84, 0]], H: 240, R: 26, lip: 15, row: 9.5, gap: 4.3, amp: 3, wave: 47, rock: [2, 1.1], tall: 2.5, step: .36, fill: 1 },
  8: { faces: [[80, 40], [70, 14], [86, 0]], H: 320, R: 26, lip: 15, row: 9, gap: 4.3, amp: 3.2, wave: 42, rock: [2.3, 1.3], tall: 3, step: .42, fill: 1 },
  9: { faces: [[88, 0], [112, 44], [92, 22], [124, 30]], H: 270, R: 25, lip: 16, row: 9.5, gap: 4.6, amp: 3, wave: 44, rock: [2.3, 1.4], tall: 3.2, step: .36, fill: .8 },
  10: { faces: [[90, 0], [132, 36], [96, 26], [163, 30]], H: 310, R: 25, lip: 18, row: 9.5, gap: 4.6, amp: 3.2, wave: 40, rock: [2.5, 1.6], tall: 3.6, step: .4, fill: .8 },
};
/** the curve: tables of distance d (into the hill), height y and angle a every ST metres. One face is stretched until the top is exactly H */
function curve(w, len) {
  const d = [0], y = [0], a = [0]; let A = 0, D = 0, Y = 0; const go = (n, k) => { for (let i = 0; i < n; i++) { const m = A + k * ST / 2; D += Math.cos(m) * ST; Y += Math.sin(m) * ST; A += k * ST; d.push(D); y.push(Y); a.push(A); } }, bend = (t, R) => { const L = Math.abs(t - A) * R, n = Math.max(1, Math.round(L / ST)); go(n, (t - A) / (n * ST)); A = t; };
  go(Math.round(4 / ST), 0); w.faces.forEach(([g, l]) => { bend(g * DEG, w.R); go(Math.round((l || len) / ST), 0); }); const out = D; bend(0, w.lip); return { d, y, a, out };
}
export function profile(lv) {
  const w = WALLS[lv]; if (w.P) return w.P; let lo = 0, hi = 400; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; curve(w, m).y.at(-1) < w.H ? lo = m : hi = m; } const c = curve(w, lo); { const k = w.H / c.y.at(-1); c.y = c.y.map(v => v * k); }
  /* the hill behind: as close as it can stand without coming through the face */ const g = Math.tan(76 * DEG); let t0 = 0; for (let i = 0; i < c.d.length; i++) if (c.y[i] < w.H - 1) t0 = Math.max(t0, c.d[i] - c.y[i] / g + 9); const t1 = t0 + w.H / g; const end = Math.max(t1 + 12, c.d.at(-1) + 8);
  const lip = (c.d.length - 1) * ST; while (c.d.at(-1) < end) { c.d.push(c.d.at(-1) + ST); c.y.push(w.H); c.a.push(0); } let mx = 0; for (const q of c.a) mx = Math.max(mx, q);
  return w.P = { ...c, S: (c.d.length - 1) * ST, D: c.d.at(-1), H: w.H, lip, t0, t1, g, max: Math.round(mx / DEG), rf: t1 + 36 };
}
export class Wall {
  constructor(L, c) {
    this.L = L; this.c = c; this.lv = c.lv; const w = this.w = WALLS[c.lv], P = this.P = profile(c.lv); this.S = P.S; this.ix = -c.ax; this.iz = -c.az; this.x0 = c.x + c.ax * c.R; this.z0 = c.z + c.az * c.R;
    /* side axis: to the left when looking into the hill */ this.lx = this.iz; this.lz = -this.ix; this.y0 = L.terrain(this.x0, this.z0); this.yT = P.H; this.level();
    this.nS = Math.ceil(this.S / 1.25); this.sS = this.S / this.nS; this.nO = Math.round(WALLW * 2 / HWG); this.rel = new Float32Array((this.nS + 1) * (this.nO + 1)); const q = c.lv * 37;
    for (let i = 0; i <= this.nS; i++) for (let j = 0; j <= this.nO; j++) { const s = i * this.sS, o = j / this.nO * 2 * WALLW - WALLW, e = sstep(1, 12, s) * sstep(P.lip + 14, P.lip - 4, s), k = Math.abs(o) - LANEW; this.rel[i * (this.nO + 1) + j] = e * (.42 * fbm(s * .11 + q, o * .16, 4) + .16 * fbm(s * .5 + q, o * .5 + 9, 2) + (k > 0 ? k * (.55 + .45 * fbm(s * .13 + q, o + 50, 3)) : 0)) + sstep(P.lip - 4, P.lip + 14, s) * sstep(this.S, this.S - 14, s) * .1 * fbm(s * .2, o * .2 + q, 2) + .07 * sstep(0, 3, s) * sstep(this.S, this.S - 3, s); }
    this.flare = 30 + P.H * .06; this.rocks = new Map(); this.list = []; this.winter = L.winter; this.dry = true; this.water = -1e9; this.ice = -1e9; this.col = { test() { }, ray: (a, b, c2, d, m) => m }; this.s = 0; this.f = [0, 0, 0]; this.fS = NaN; this.o = {}; this.at(0);
    this.shut = []; const wall = (d0, o0, d1, o1, a, b) => this.shut.push([this.flat(d0, o0), this.flat(d1, o1), a, b]); for (const k of [-1, 1]) { wall(1.5, k * (LANEW + 1), 1.5, k * (WALLW + 2), -6, 9); let q = [1.5, k * (WALLW + 2)]; for (let i = 1; i <= 8; i++) { const d = (P.t0 + 10) * i / 8, e = [d, k * (this.side(k, d / (P.t0 + 18), d, 2) - .8)]; wall(...q, ...e, -6, 9); q = e; } }
    this.place();
  }
  /** the ground of the map in front of the foot and behind the top edge is made exactly level with the strip */
  level() { const L = this.L, n = Math.round(Math.sqrt(L.H.length)), h = L.half, C = 2 * h / (n - 1), P = this.P; for (let j = 0; j < n; j++) { const z = j * C - h; if (Math.abs(z - this.z0) > 200) continue; for (let i = 0; i < n; i++) { const x = i * C - h, s = this.sOf(x, z), o = Math.abs(this.oOf(x, z)); if (o > 44 || s < -24 || s > P.D + 16) continue; const k = j * n + i, w = s < 26 ? lerp(sstep(44, 28, o), sstep(31, 19, o), sstep(-2, 8, s)) : sstep(44, 28, o); /* beside the face the hill starts at once: no saw teeth in the snow there */ if (s < 26) L.H[k] += (this.y0 - L.H[k]) * w * sstep(-22, -14, s); else if (s > P.t1 + 4) L.H[k] += (this.y0 + P.H - (s < P.D - 12 && o < 26 ? 1.4 : 0) - L.H[k]) * w * sstep(P.D + 15, P.D + 9, s); } } }
  /** how far out the rock stands behind the edge of the face: t 0 at the edge, 1 where it is lost in the hill. The wall grows out of the mountain like a buttress */
  side(sg, t, d, y) { const q = this.lv * 11 + sg * 5; return this.edge(sg, y * 1.3) + this.flare * t ** 1.35 * (.85 + .5 * fbm(y * .012 + q, d * .008, 3)) + Math.min(1, t * 6) * (15 * fbm(d * .021 + q, y * .023, 4) + 7 * (.5 - Math.abs(fbm(d * .045 + q, y * .05 + 7, 3)) * 2) + 2.2 * fbm(d * .16, y * .17 + q, 3)); }
  /** ragged outline of the face, metres either side of the middle */
  edge(sg, s) { return WALLW + 1.5 + Math.max(-1, 5.5 * fbm(s * .035 + this.lv * 7, sg * 9, 3) + 2 * fbm(s * .13, sg * 4 + this.lv, 2)); }
  /** inside the solid part, seen from above: no trees there */
  solid(x, z, m = 0) { const d = this.sOf(x, z), o = this.oOf(x, z); return d > -8 && d < this.P.t0 + 24 && Math.abs(o) < WALLW + 8 + this.flare * clamp(d / (this.P.t0 + 18), 0, 1) + m; }
  flat(s, o) { return [this.x0 + this.ix * s + this.lx * o, this.z0 + this.iz * s + this.lz * o]; }
  /** distance along the strip and offset to the left, for a place on the rolled-out strip */
  sOf(x, z) { return (x - this.x0) * this.ix + (z - this.z0) * this.iz; } oOf(x, z) { return (x - this.x0) * this.lx + (z - this.z0) * this.lz; }
  /** the curve at s: [d, y, angle]; level ground before its start and after its end */
  at(s, o = this.f) { const P = this.P; if (s <= 0) { o[0] = s; o[1] = 0; o[2] = 0; } else if (s >= this.S) { o[0] = P.D + s - this.S; o[1] = P.H; o[2] = 0; } else { const u = s / ST, i = Math.min(P.d.length - 2, u | 0), t = u - i; o[0] = P.d[i] + (P.d[i + 1] - P.d[i]) * t; o[1] = P.y[i] + (P.y[i + 1] - P.y[i]) * t; o[2] = P.a[i] + (P.a[i + 1] - P.a[i]) * t; } return o; }
  angle(s) { return this.at(s, this._a || (this._a = [0, 0, 0]))[2]; }
  /** bend of the rock at s, 1/m: + in a hollow, - over an edge */
  bend(s) { return s < .5 || s > this.S - .5 ? 0 : (this.angle(s + .5) - this.angle(s - .5)); }
  relief(s, o) { const u = clamp(s / this.sS, 0, this.nS - .001), v = clamp((o + WALLW) / (2 * WALLW) * this.nO, 0, this.nO - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = this.nO + 1, k = i * n + j, R = this.rel; return (R[k] * (1 - b) + R[k + 1] * b) * (1 - a) + (R[k + n] * (1 - b) + R[k + n + 1] * b) * a; }
  /** everything below is asked by a car that stands at s: heights are measured square to the rock under that car */
  look(s) { if (s !== this.fS) { this.fS = s; this.at(s); this.fc = Math.cos(this.f[2]); this.fs = Math.sin(this.f[2]); } return this; }
  lift(s, h) { const q = this.at(s, this._q || (this._q = [0, 0, 0])), f = this.f; return (f[0] - q[0]) * this.fs + (q[1] - f[1]) * this.fc + h * Math.cos(q[2] - f[2]); }
  top_(x, z) { const s = this.sOf(x, z), o = this.oOf(x, z); if (s < 0) return this.lift(s, this.L.ground(x, z, this.y0 + 2, this.o).h - this.y0); if (s > this.S) { const k = this.P.D - this.S; return this.lift(s, this.L.ground(x + this.ix * k, z + this.iz * k, this.y0 + this.yT + 2, this.o).h - this.y0 - this.yT); } return this.lift(s, this.relief(s, o)); }
  terrain(x, z) { return this.y0 + this.top_(x, z); }
  ground(x, z, yRef, o) { o.h = this.terrain(x, z); o.surf = 7; o.road = null; o.bridge = 0; o.kb = 0; o.tr = 0; o.wd = 0; o.md = 0; o.sd = 0; return o; }
  road(x, z, y, o) { o.seg = null; return o; }
  nearRoad() { const [x, z] = this.flat(-12, 0); return { x, z, y: this.L.terrain(x, z), yaw: Math.atan2(this.ix, this.iz) }; }
  slope() { return 0; } surfAt() { return 7; }
  rockTop(x, z) { const b = this.rocks.get(Math.floor(x / 6) * 8192 + Math.floor(z / 6)); let h = -1e9; this.rockKind = 0; if (b) for (const r of b) { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > r.r * r.r) continue; const y = r.y + r.H * top(r.m, (dx * r.c - dz * r.s) / r.R, (dx * r.s + dz * r.c) / r.R); if (y > h) { h = y; this.rockKind = 7; } } if (h < -1e8) return h; return this.y0 + this.lift(this.sOf(x, z), h); }
  /** the one way through the boulders winds from side to side */
  lane(s) { const w = this.w; return w.amp * Math.sin(s / w.wave * 6.283 + this.lv) * sstep(6, 40, s) * sstep(this.P.lip + 10, this.P.lip - 30, s); }
  place() {
    const r = rng(this.lv * 7919 + 3), S = rockShapes(), w = this.w, end = this.P.lip - 5; const put = (k, s, o, R, H, sink, turn = r() * 6.283) => { const [x, z] = this.flat(s, o), y = this.relief(s, o) - H * sink; const e = { x, z, r: R * 1.05, R, H, y, m: S[k].H, c: Math.cos(turn), s: Math.sin(turn), turn, k, at: s, o, tint: .74 + r() * .4 }; this.list.push(e); const Q = e.r; for (let i = Math.floor((x - Q) / 6); i <= Math.floor((x + Q) / 6); i++) for (let j = Math.floor((z - Q) / 6); j <= Math.floor((z + Q) / 6); j++) { const n = i * 8192 + j, b = this.rocks.get(n); b ? b.push(e) : this.rocks.set(n, [e]); } };
    const face = Math.atan2(-this.ix, -this.iz); let n = 0;
    for (let s = 20; s < end; s += w.row * (.92 + r() * .16), n++) { const o = this.lane(s), k0 = sstep(14, 40, s) * sstep(end + 2, end - 14, s);
      for (const sg of [1, -1]) { let q = o + sg * w.gap / 2; for (let k = 0; Math.abs(q) < LANEW + 1.5 && k < 7; k++) { const R = (w.rock[0] + r() * w.rock[1]) * (.6 + .4 * k0) * (k ? 1.1 : 1); put(5 + r() * 2 | 0, s + (r() - .5) * (k ? 5 : 1.4), q + sg * R * .82, R, w.tall * (.55 + .45 * k0) * (.8 + r() * .5) * (k ? 1.15 + r() * .35 : 1) / .74, .25); q += sg * R * 1.5; } } /* a wall of boulders with one gap */
      for (let i = 0; i < 5; i++) { const s2 = s + r() * w.row, R = .7 + r() * r() * 2.2, q = this.lane(s2), o2 = q + (r() < .5 ? -1 : 1) * (w.gap / 2 + .7 + R + r() * 7); if (Math.abs(o2) < LANEW + 2) put(5 + r() * 2 | 0, s2, o2, R, R * (.9 + r() * .8), .35); } /* and more of all sizes beside it */
      if (r() < w.fill) { const s2 = s + w.row * .5, o2 = this.lane(s2), up = w.step * (.85 + r() * .3); for (let k = -2; k <= 2; k++) put(4, s2 + (r() - .5) * .4, o2 + k * 1.75 + (r() - .5) * .3, 1.35 + r() * .4, 2.2, .62 - up * (.85 + r() * .3) / 2.2, face + (r() - .5) * .25); } /* a step across the way */
      for (let i = 0; i < 6; i++) { const R = .16 + r() * .24; put(r() * 3 | 0, s + r() * w.row, o + (r() - .5) * 3.2, R, R, .42); } }
    for (let s = 14; s < this.S - 18; s += 4 + r() * 9) for (const sg of [1, -1]) if (r() < .6) { const R = 1.3 + r() * r() * r() * 5; put(5 + r() * 2 | 0, s, sg * (this.edge(sg, this.at(s, [0, 0, 0])[1] * 1.3) - R * .5 - r() * 2.4), R, R * (.8 + r() * .8), .45); } /* crags along both edges */
  }
  /** turns something placed on the rolled-out strip into the real place: a rigid move, taken at s */
  matrix(s, M) { const [d, y, a] = this.at(s, this._m || (this._m = [0, 0, 0])), c = Math.cos(a), n = Math.sin(a), { ix, iz, lx, lz } = this; /* columns: where x, y, z of the strip go: T(in) + N(up) + L(side) */ const T = [ix * c, n, iz * c], N = [-ix * n, c, -iz * n]; const e = M.elements; e[0] = T[0] * ix + lx * lx; e[1] = T[1] * ix; e[2] = T[2] * ix + lz * lx; e[3] = 0; e[4] = N[0]; e[5] = N[1]; e[6] = N[2]; e[7] = 0; e[8] = T[0] * iz + lx * lz; e[9] = T[1] * iz; e[10] = T[2] * iz + lz * lz; e[11] = 0; e[15] = 1; const X = this.x0 + ix * s, Y = this.y0, Z = this.z0 + iz * s; e[12] = this.x0 + ix * d - (e[0] * X + e[4] * Y + e[8] * Z); e[13] = this.y0 + y - (e[1] * X + e[5] * Y + e[9] * Z); e[14] = this.z0 + iz * d - (e[2] * X + e[6] * Y + e[10] * Z); return M; }
  /** real place of a point h over the rock */
  point(s, o, h = 0, out = []) { const [d, y, a] = this.at(s, this._p || (this._p = [0, 0, 0])), q = d - Math.sin(a) * h; out[0] = this.x0 + this.ix * q + this.lx * o; out[1] = this.y0 + y + Math.cos(a) * h; out[2] = this.z0 + this.iz * q + this.lz * o; return out; }
  /** the driving line through the boulders, in place of a racing line */
  solve(P) { for (const p of P) { p.o = p.on ? this.lane(p.ws) : 0; p.lx = p.x; p.lz = p.z; p.k2 = 0; p.cv = 0; p.gr = 0; } P.solved = 1; return P; }
  /** line of the climbing event: from the trail, up the wall and on to the summit. s counts along the rock */
  line() { const P = [], A = -70, E = this.S + 30; for (let s = A; s <= E; s += 5) { const [x, y, z] = this.point(s, 0, 0), on = s > 0 && s < this.S; const k = this.P.D - this.S, gy = s <= 0 ? this.L.ground(x, z, this.y0 + 2, {}).h : on ? y + .1 : this.L.ground(x, z, this.y0 + this.yT + 2, {}).h; P.push({ x, z, y: gy, hw: 5, k: 0, surf: on ? 7 : 10, city: false, dx: this.ix, dz: this.iz, s: s - A, c: 0, ws: s, on }); } P.length2 = E - A - (E - A) % 5; P.closed = false; P.wall = this; P.a = A; return P; }
}
/** which wall a car at this place is driving on to: [wall, s, height difference to the strip] */
export function board(L, x, y, z) { for (const w of L.walls) { const s = w.sOf(x, z), o = w.oOf(x, z); if (Math.abs(o) > WALLW - 1 || s < .5) continue; if (s < 9 && Math.abs(o) < LANEW + 1 && Math.abs(y - w.y0) < 2.5) return [w, s]; const t = s - w.P.D + w.S; if (t > w.P.lip - 2 && t < w.S - .5 && Math.abs(y - w.y0 - w.yT) < 3) return [w, t]; } return null; }
/** the rock itself: face, both flanks back into the hill, and the boulders with three levels of detail */
/** the snowfields below throw light up at rock that hangs over */
const glow = a => 1 + 1.1 * sstep(1.35, 2.3, a);
export function buildWalls(L, mat, col) {
  const fm = mat.clone(); fm.onBeforeCompile = mat.onBeforeCompile; fm.customProgramCacheKey = () => mat.customProgramCacheKey() + '|wall'; fm.defines = mat.defines; fm.vertexColors = true; fm.side = THREE.DoubleSide;
  const G = new THREE.Group(); G.name = 'walls'; const lods = rockShapes().map(s => [s.g, s.low, s.far]);
  for (const w of L.walls) { const P = [], I = [], K = [], _q = [0, 0, 0], lit = s => { const k = glow(w.angle(s)); K.push(k, k, k * 1.02); }, n = w.nO + 1, p = [], T = w.P; for (const [a, b, y0, y1] of w.shut) col.wall(a[0], a[1], b[0], b[1], w.y0 + y0, w.y0 + y1);
    for (let i = 0; i <= w.nS; i++) for (let j = 0; j < n; j++) { const s = i * w.sS, o0 = j / w.nO * 2 * WALLW - WALLW, sg = Math.sign(o0), o = o0 + sg * Math.max(0, Math.abs(o0) - LANEW - 1.5) / (WALLW - LANEW - 1.5) * (w.edge(sg, w.at(s, _q)[1] * 1.3) - WALLW); lit(s); w.point(s, o, w.rel[i * n + j] - (i === 0 || i === w.nS ? .04 : 0), p); P.push(...p); if (i < w.nS && j < w.nO) { const k = i * n + j; I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
    /* flanks: from the edge of the face to well inside the hill, broken into ledges */ const m = 30, back = y => T.t0 + y / T.g + 16; for (const sg of [-1, 1]) { const b = P.length / 3; for (let i = 0, R = 0; i <= w.nS; R++, i = i < w.nS ? Math.min(w.nS, i + 2) : i + 1) { const s = i * w.sS, j = sg < 0 ? 0 : w.nO, h = w.rel[i * n + j]; w.point(s, sg * w.edge(sg, w.at(s, _q)[1] * 1.3), h, p); const [d, y] = w.at(s, [0, 0, 0]), a = w.angle(s), d0 = d - Math.sin(a) * h, y0 = y + Math.cos(a) * h, d1 = Math.max(back(Math.min(y, T.H)), d0 + 1), on = s < T.lip ? 1 : 0, yb = on ? y : T.H - 3 + 5 * fbm(s * .04 + w.lv, sg * 3, 2); if (i % 2 === 0 && i + 1 < w.nS) { const e = i * n + j; sg < 0 ? I.push(e, e + n + n, e + n) : I.push(e, e + n, e + n + n); /* the face has twice as many rows */ } for (let q = 0; q <= m; q++) { const t = (q / m) ** 1.25, dd = d0 + (d1 - d0) * t, yy = q ? yb + (y0 - yb) * (1 - t) * (on ? 1 : .3) : y0, o = sg * (q ? w.side(sg, t, dd, yy) : w.edge(sg, y * 1.3)); lit(s); P.push(w.x0 + w.ix * dd + w.lx * o, w.y0 + yy, w.z0 + w.iz * dd + w.lz * o); if (i < w.nS && q < m) { const k = b + R * (m + 1) + q; sg < 0 ? I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1) : I.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); } } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); const e = new THREE.Mesh(g, fm); e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; G.add(e); w.mesh = e;
    const M = new THREE.Matrix4(), Q = new THREE.Matrix4(), O = new THREE.Object3D(); w.draw = w.list.map(r => { O.position.set(r.x, w.y0 + r.y, r.z); O.rotation.set(0, r.turn, 0); O.scale.set(r.R, r.H, r.R); O.updateMatrix(); w.matrix(r.at, M); Q.multiplyMatrices(M, O.matrix); return { k: r.k, m: Q.toArray(), x: Q.elements[12], y: Q.elements[13], z: Q.elements[14], R: Math.max(r.R, r.H * .6), t: r.tint * glow(w.angle(r.at)) }; });
    w.im = []; for (const k of new Set(w.draw.map(r => r.k))) for (let l = 0; l < 3; l++) { const N = w.draw.filter(r => r.k === k).length, q = new THREE.InstancedMesh(lods[k][l], mat, N); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); q.count = 0; q.frustumCulled = false; q.castShadow = l < 2; q.receiveShadow = true; q.userData = { k, l }; G.add(q); w.im.push(q); } }
  G.userData.walls = L.walls; return G;
}
/** boulders near the camera in full detail, the rest lighter; tiny ones only close by */
export function updateWalls(G, c, view, force) { for (const w of G.userData.walls) { const l = w.last; if (!force && l && Math.hypot(l[0] - c.x, l[1] - c.y, l[2] - c.z) < 5) continue; w.last = [c.x, c.y, c.z]; const far = Math.hypot(w.x0 - c.x, w.z0 - c.z) > 1500 * view + 300; for (const q of w.im) q.count = 0; if (!far) for (const r of w.draw) { const d = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z); if (d > 170 * r.R * view + 25) continue; const l2 = d < 40 ? 0 : d < 130 ? 1 : 2, q = w.im.find(e => e.userData.k === r.k && e.userData.l === l2); q.instanceMatrix.array.set(r.m, q.count * 16); const C = q.instanceColor.array, i = q.count * 3; C[i] = r.t; C[i + 1] = r.t * .98; C[i + 2] = r.t; q.count++; } for (const q of w.im) { q.visible = q.count > 0; q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = true; } } }
