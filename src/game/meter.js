// Speed test timers for the endless straight road: they start by themselves when the car leaves a standstill. Measured in the simulation's own steps, not in picture frames.
const KM = [10, 100, 200, 300, 400], MI = [10, 60, 100, 150, 200, 250];
export class Meter {
  constructor(g) { this.g = g; this.zero(); this.max = 0; this.arm = 1; }
  zero() { this.t = 0; this.d = 0; this.r = {}; this.gold = {}; this.u0 = 0; }
  get mph() { return this.g.save.d.set.unit === 'mph'; }
  get marks() { const m = this.mph, k = m ? .44704 : 1 / 3.6, top = this.g.pv.car.vmax / 3.6; return (m ? MI : KM).filter(n => n * k < top * .97 || n < 101).slice(0, 5); }
  best() { const D = this.g.save.d; D.sprint ||= {}; return D.sprint[this.g.pv.car.id] ||= {}; }
  done(k, t) { if (this.r[k] != null) return; this.r[k] = t; const B = this.best(); if (!this.g.test && (B[k] == null || t < B[k] - .0005)) { const was = B[k]; B[k] = +t.toFixed(3); this.g.save.touch(); if (was != null) { this.gold[k] = 1; } } }
  tick(h) {
    const v = this.g.pv, u = v.u, un = this.mph ? .44704 : 1 / 3.6; if (u > this.max) this.max = u;
    if (Math.abs(u) < .12) { if (this.stop && this.stop.on) this.stopped(); this.arm = 1; this.u0 = Math.max(0, u); this.stop = null; return; }
    if (u < 0) { this.arm = 0; return; } if (this.arm === 1) { this.zero(); this.arm = 2; }
    if (this.arm === 2) { const t0 = this.t, d0 = this.d, u0 = this.u0; this.t += h; this.d += u * h; for (const k of this.mph ? MI : KM) { const s = k * un; if (u0 < s && u >= s) this.done((this.mph ? 'm' : 'k') + k, t0 + h * (s - u0) / (u - u0)); } if (d0 < 402.336 && this.d >= 402.336) { this.done('q', t0 + h * (402.336 - d0) / (this.d - d0)); this.qv = u; } }
    /* braking from 100 km/h or 60 mph, measured from the moment that speed is passed on the way down */
    const b = (this.mph ? 60 : 100) * un, S = this.stop; if (this.u0 >= b && u < b && v.brk > .3) this.stop = { on: 1, t: 0, d: 0 }; else if (S?.on) { S.t += h; S.d += u * h; if (v.thr > .2 || u > b) this.stop = null; } this.u0 = u;
  }
  stopped() { const S = this.stop; this.g.hud.note(`${this.mph ? '60 to 0 mph' : '100 to 0 km/h'}: ${this.mph ? (S.d * 3.2808).toFixed(0) + ' ft' : S.d.toFixed(1) + ' m'}, ${S.t.toFixed(2)} s`); }
  html() {
    const p = this.mph ? 'm' : 'k', B = this.best(), M = this.marks, f = t => t < 10 ? t.toFixed(2) : t.toFixed(1); let live = 0; const run = this.arm === 2;
    const c = (key, name) => { const t = this.r[key]; let s, k = ''; if (t != null) { s = f(t); k = this.gold[key] ? 'new' : 'ok'; } else if (run && !live) { live = 1; s = this.t.toFixed(1); k = 'run'; } else s = '–'; return `<div class="${k}">${s}<small>${name}</small><small class="bs">${B[key] != null ? 'best ' + f(B[key]) : '&nbsp;'}</small></div>`; };
    const a = M.map(n => c(p + n, '0 to ' + n)).join(''), q = this.r.q; return a + `<div class="${q != null ? this.gold.q ? 'new' : 'ok' : ''}">${q != null ? f(q) : '–'}<small>¼ mile</small><small class="bs">${B.q != null ? 'best ' + f(B.q) : '&nbsp;'}</small></div><div>${Math.round(this.max / (this.mph ? .44704 : 1 / 3.6))}<small>Top ${this.mph ? 'mph' : 'km/h'}</small><small class="bs">&nbsp;</small></div>`;
  }
}
