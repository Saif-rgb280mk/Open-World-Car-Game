// Live readout of what the renderer, the physics and the sound engine are really doing. Toggle: ••• > gauge button, Settings > Graphics, F3, or #debug in the address.
const SURF = ['asphalt', 'gravel', 'dirt', 'grass', 'sand', 'snow', 'mud', 'rock', 'pavement', 'water', 'packed snow', 'powder', 'ice'];
const GOV = { full: 'full sharpness', try: 'testing a softer step', eased: 'eased for smoothness', capped: 'browser fps cap, kept sharp', off: 'adaptive off' };
export class Debug {
  constructor(g) { this.g = g; this.t = 0; this.ring = new Float32Array(120); this.i = this.n = 0; const e = this.e = document.createElement('pre'); e.id = 'dbg'; e.hidden = true; document.body.append(e); addEventListener('keydown', k => { if (k.code === 'F3') { k.preventDefault(); this.show(this.e.hidden); } }); }
  show(on) { this.e.hidden = !on; const s = this.g.save.d.set; if (s.dbg !== on) { s.dbg = on; this.g.save.touch(); } }
  frame(ms, cpu) {
    if (this.e.hidden) return; this.ring[this.i] = ms; this.i = (this.i + 1) % 120; this.n = Math.min(120, this.n + 1); this.cpu = this.cpu ? this.cpu * .95 + cpu * .05 : cpu; this.t += ms; if (this.t < 200) return; this.t = 0;
    const g = this.g, x = g.gfx, a = [...this.ring.subarray(0, this.n)].sort((p, q) => p - q), avg = a.reduce((p, q) => p + q, 0) / a.length, lo = a[Math.floor(a.length * .98)] || avg, L = [], v = g.pv, W = f => [0, 1, 2, 3].map(i => f(i).padStart(10)).join('');
    L.push(`FPS   ${(1000 / avg).toFixed(0)} (low ${(1000 / lo).toFixed(0)})  ${avg.toFixed(1)} ms, script ${this.cpu.toFixed(1)} ms`, `DPR   ${x.pr.toFixed(2)} of ${(window.devicePixelRatio || 1).toFixed(2)}  canvas ${x.oW}x${x.oH}  3D ${x.W}x${x.H}`, `${x.preset.name.padEnd(5)} ${x.rt.samples || 1}x samples  ${GOV[x.gov?.state] || GOV.full}  ${x.stats?.calls ?? 0} draws ${Math.round((x.stats?.tris ?? 0) / 1000)}k tris`);
    if (g.state === 'drive' && v) L.push(`Car   gear ${v.gear < 0 ? 'R' : v.gear}${v.shiftT > 0 ? '*' : ''}  ${v.rpm.toFixed(0)} rpm${v.cut > 0 ? ' LIMIT' : ''}  load ${(v.load * 100).toFixed(0)}%  ${(v.ax / 9.81).toFixed(2)} / ${(v.ay / 9.81).toFixed(2)} g`, `Wheel ${['FL', 'FR', 'RL', 'RR'].map((n, i) => (n + ' ' + (SURF[v.surf[i]] || '').slice(0, 6)).padStart(10)).join('')}`, `Angle ${W(i => (v.an[i] * 57.3).toFixed(1) + '°')}`, `Slip  ${W(i => (v.sr[i] * 100).toFixed(0) + '%')}`, `Load  ${W(i => (v.N[i] / 1000).toFixed(1) + ' kN')}`, `Susp  ${W(i => (v.comp[i] * 100).toFixed(1) + ' cm')}`);
    L.push(...g.audio.debug()); this.e.textContent = L.join('\n');
  }
}
