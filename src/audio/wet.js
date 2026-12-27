// Mud and water close to the tyres, built as loops when the sound engine starts. They sit under the real recordings and follow speed, depth and wheelspin.
// Water: hundreds of small air bubbles. Each rings like a tiny bell whose pitch depends on its size and climbs as it nears the surface, which is what makes water sound like water.
// Mud: sticky pulls and slaps. Suction holds, lets go with a wet pop, and the next tread block hits.
const TAU = Math.PI * 2, rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const level = (o, rms) => { let s = 0, a = 0; for (const v of o) a += v; a /= o.length; for (let i = 0; i < o.length; i++) { o[i] -= a; s += o[i] * o[i]; } const k = rms / Math.sqrt(s / o.length || 1); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k); return o; };
/** events are written around the end of the loop into its start, so there is no seam */
export function bubbles(SR, sec, seed, rate, lo, hi) {
  const n = SR * sec | 0, d = new Float32Array(n), r = rnd(seed); for (let e = 0; e < rate * sec; e++) { const f = lo * (hi / lo) ** (r() ** 1.35), a = (lo / f) ** .55 * (.25 + r() ** 3), k = 9 + f * .035, rise = f * (.25 + r() * 1.4), T = Math.min(.16, 6 / k) * SR | 0, o = r() * n | 0, at = SR * .0025; let ph = 0; for (let i = 0; i < T; i++) { const t = i / SR; ph += (f + rise * t * 4) / SR; d[(o + i) % n] += a * Math.sin(ph * TAU) * Math.exp(-k * t) * Math.min(1, i / at); } }
  let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a += (w - a) * .22; b += (a - b) * .05; d[i] += (a - b) * .11; } return level(d, .16);
}
export function squelch(SR, sec, seed, rate) {
  const n = SR * sec | 0, d = new Float32Array(n), r = rnd(seed), add = (i, v) => { d[((i % n) + n) % n] += v; };
  for (let e = 0; e < rate * sec; e++) { const o = r() * n | 0, amp = .35 + r() ** 2 * 1.1, T = (.05 + r() * .13) * SR | 0, f0 = 230 + r() * 330, f1 = f0 * (1.7 + r() * 2.1), Q = 4 + r() * 5; let y1 = 0, y2 = 0, lp = 0, gate = 1, gl = 0; for (let i = 0; i < T; i++) { const u = i / T, f = f0 * (f1 / f0) ** (u * u), R = Math.exp(-Math.PI * f / Q / SR), c = 2 * R * Math.cos(TAU * f / SR); if (i % 70 === 0) gate = r() < .62 ? 1 : .12; gl += (gate - gl) * .03; const w = (r() * 2 - 1); lp += (w - lp) * .35; const y = lp * (1 - R) * 3 + c * y1 - R * R * y2; y2 = y1; y1 = y; add(o + i, y * amp * gl * Math.sin(Math.PI * Math.min(1, u * 1.08)) ** .7); }
    if (r() < .55) { const f = 210 + r() * 420, k = 38 + r() * 40, a = amp * .5; let ph = 0; for (let i = 0; i < SR * .07; i++) { const t = i / SR; ph += f * (1 + t * 7) / SR; add(o + T + i, a * Math.sin(ph * TAU) * Math.exp(-k * t) * Math.min(1, i / 40)); } } /* the pop when it lets go */
    if (r() < .5) { let q = 0; const a = amp * .8, k = 45 + r() * 50; for (let i = 0; i < SR * .08; i++) { q += ((r() * 2 - 1) - q) * .12; add(o + (T * .5 | 0) + i, a * q * Math.exp(-k * i / SR) * Math.min(1, i / 30)); } } }
  return level(d, .16);
}
export function wetLoops(ctx, SR) { const mk = a => { const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b; }; return { bub: mk(bubbles(SR, 3.7, 7, 46, 330, 2600)), glug: mk(bubbles(SR, 3.1, 19, 9, 95, 420)), squ: mk(squelch(SR, 4.3, 31, 9)) }; }
