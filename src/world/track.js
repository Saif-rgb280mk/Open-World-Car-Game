// The Grand Prix circuit as data: centre line, kerbs, run-off, barriers and pits. No drawing here.
// One rule decides what lies where (surface()); the picture (circuit.js) and the tyres (layout.js ground()) both use it, so they cannot differ.
import { clamp, lerp, sstep } from '../core/shared.js';
/** half widths and lateral distances in metres from the centre line. Right of the driving direction is positive */
export const TW = { half: 26, race: 7, line: .16, kerb: 1.35, kh: .055, wall: 10.4, pit0: 11.3, pit1: 17.6, box: 26.2 };
/* straight: ['L', metres]   bend: ['A', degrees (right +, left -), radius] */
const PLAN = [['L', 757.05], ['A', 143.39, 34], ['L', 189.04], ['A', -75.1, 103.36], ['L', 50.69], ['A', 81.08, 97.45], ['L', 27.25], ['A', -69.42, 114.94], ['L', 55.73], ['A', 68.21, 168.82], ['L', 645.92], ['A', -64.22, 37.34], ['L', 28.79], ['A', 91.7, 35.16], ['L', 287.81], ['A', 119.09, 141.76], ['L', 794.41], ['A', -126.78, 35.53], ['L', 161.17], ['A', 109.21, 69.58], ['L', 193.15], ['A', 82.85, 93.66], ['L', 430]];
export const CORNERS = ['Lanterna', 'Serra Uno', 'Serra Due', 'Serra Tre', 'Belvedere', 'Porta Vecchia', 'Porta Nuova', 'Curva Grande', 'Tornante', 'Mulino', 'Ultima'];
const bell = (s, a, b, fa, fb) => sstep(a - fa, a, s) * sstep(b + fb, b, s);
export class Track {
  constructor(ox = 0, oz = 0) {
    const P = this.P = [], C = this.corners = []; let x = 0, z = 0, h = 0, s = 0;
    for (const k of PLAN) if (k[0] === 'L') { const n = Math.max(1, Math.round(k[1] / 18)); for (let i = 0; i < n; i++) { P.push({ x, z, s }); x += Math.sin(h) * k[1] / n; z += Math.cos(h) * k[1] / n; s += k[1] / n; } }
      else { const a = k[1] * Math.PI / 180, R = k[2], n = Math.max(4, Math.round(Math.abs(a) * R / Math.max(5, R * .13))), d = 2 * R * Math.sin(Math.abs(a) / n / 2), L = Math.abs(a) * R; C.push({ s0: s, s1: s + L, R, sd: Math.sign(a), a: Math.abs(a), name: CORNERS[C.length], n: C.length + 1 }); for (let i = 0; i < n; i++) { P.push({ x, z, s }); h -= a / n / 2; x += Math.sin(h) * d; z += Math.cos(h) * d; h -= a / n / 2; s += L / n; } }
    this.len = s; /* close the last few metres evenly over the whole lap */ for (const p of P) { p.x -= x * p.s / s; p.z -= z * p.s / s; }
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of P) { a = Math.min(a, p.x); b = Math.min(b, p.z); c = Math.max(c, p.x); d = Math.max(d, p.z); } for (const p of P) { p.x += ox - (a + c) / 2; p.z += oz - (b + d) / 2; }
    C.forEach((q, i) => { q.kind = q.R < 45 ? 'slow' : q.R < 80 ? 'mid' : 'fast'; q.col = i % 3 === 1 ? 1 : 0; /* yellow and black kerbs */ });
    /* where the cars brake: boards and tyre barriers go before and after these */ this.stops = C.filter((q, i) => { const p = C[(i + C.length - 1) % C.length], run = (q.s0 - p.s1 + this.len) % this.len; q.run = run; return run > 140 && q.R < 100; });
  }
  /** signed distance along the lap from b to a, -half a lap … +half a lap */
  gap(a, b) { const d = ((a - b) % this.len + this.len) % this.len; return d > this.len / 2 ? d - this.len : d; }
  /** everything that changes along the lap, at distance s. l and r: left and right
   *  k kerb 0..1 · c its colours (0 red and white, 1 yellow and black) · g gravel 0..1 · a tarmac run-off 0..1 · w distance of the barrier · p pits 0..1 · b braking marks 0..1 */
  at(s) {
    const o = { kl: 0, kr: 0, cl: 0, cr: 0, gl: 0, gr: 0, al: 0, ar: 0, wl: 13, wr: 13, p: 0, b: 0 }, q = this.gap(s, 0);
    for (const c of this.corners) { const m = this.gap(s, (c.s0 + c.s1) / 2), h = (c.s1 - c.s0) / 2, u = m + h, v = m - h; /* metres past the start and past the end of the bend */ if (u < -330 || v > 160) continue; const I = c.sd > 0 ? 'r' : 'l', O = c.sd > 0 ? 'l' : 'r', max = (k, x) => { if (x > o[k]) o[k] = x; }; const L = 2 * h;
      const ki = bell(u, L * .16 - 6, L * .9 + 4, 6, 6); if (ki > o['k' + I]) { o['k' + I] = ki; o['c' + I] = c.col; }
      const ke = bell(v, -L * .18, c.kind === 'fast' ? 46 : 34, 7, 9); if (ke > o['k' + O]) { o['k' + O] = ke; o['c' + O] = c.col; }
      const kn = c.kind === 'fast' ? 0 : bell(u, -24, 4, 6, 5); if (kn > o['k' + O]) { o['k' + O] = kn; o['c' + O] = c.col; }
      const slow = c.kind === 'slow'; max('a' + O, slow ? bell(m, -h - 46, h + 40, 26, 30) : 0); max('g' + O, bell(m, -h * (slow ? 1 : .7) - 8, h + (slow ? 34 : 60), 34, 44)); if (c.kind === 'fast') max('g' + I, .45 * bell(m, -h * .5, h * .5, 20, 20));
      const w = bell(m, -h - 40, h + 60, 60, 60); o['w' + O] = Math.max(o['w' + O], lerp(13, 24, w)); o['w' + I] = Math.max(o['w' + I], lerp(13, 15.5, bell(m, -h, h, 40, 40)));
      if (c.run > 140) max('b', sstep(-Math.min(c.run * .4, 60 + 90 * (100 / (c.R + 40))), -20, u) * sstep(L * .45, 0, u)); }
    /* pits, on the right of the start straight: lane leaves the track after the last bend and joins again well before the first */
    const p = o.p = sstep(PIT.in0, PIT.in1, q) * sstep(PIT.out1, PIT.out0, q); if (p > 0) { o.wr = lerp(o.wr, 25.9, Math.min(1, p * 1.6)); o.ar = Math.max(o.ar, p); o.gr *= 1 - p; if (q > PIT.w0 - 30 && q < PIT.w1 + 40) o.kr = 0; }
    return o;
  }
  /** is the wall between track and pit lane here? q: metres past the start line */
  wall(q) { return q > PIT.w0 && q < PIT.w1; }
}
export const PIT = { in0: -392, in1: -330, w0: -318, w1: 300, out0: 330, out1: 420, b0: -262, b1: 122 }; // lane begins, wall begins and ends, lane ends, building from … to
/** what lies d metres from the centre, on a side with kerb k, gravel g and tarmac run-off a: [surface (0 tarmac, 1 gravel, 3 grass), height of the kerb, 0..1 on a kerb] */
export function surface(d, k, g, a, out) {
  const t = d - TW.race, kw = TW.kerb * k; out.kb = 0; out.dy = 0;
  if (t <= 0) return out.sf = 0; if (t < kw) { out.kb = 1; out.dy = kerbY(t, k); return out.sf = 0; }
  const ae = TW.race + .25 + a * (TW.half - TW.race); /* edge of the tarmac */ const ge = Math.max(lerp(TW.half + 1, 10.2, g), g > .02 && a > .02 ? Math.min(ae, 15.5) : 0);
  if (d < ae && !(g > .3 && d > ge)) return out.sf = 0; return out.sf = d > ge ? 1 : 3;
}
/** profile of a kerb: rises from the track, falls away outside */
export const kerbY = (t, k) => { const u = t / TW.kerb; return TW.kh * k * (u < .5 ? sstep(0, .5, u) : 1 - sstep(.62, 1, u)); };
/** the same rule for the picture */
export const SURF_GLSL = `
float kerbYg(float t,float k){float u=t/${TW.kerb.toFixed(2)}; return u<.5?smoothstep(0.,.5,u):1.-smoothstep(.62,1.,u);}
float gravEdge(float g,float a){ float ae=${(TW.race + .25).toFixed(2)}+a*${(TW.half - TW.race).toFixed(2)}; return max(mix(${(TW.half + 1).toFixed(2)},10.2,g),(g>.02&&a>.02)?min(ae,15.5):0.); }`;
