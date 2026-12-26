// Static collision world: circles, oriented boxes, wall segments in a spatial hash.
export class Colliders {
  constructor() { this.h = new Map(); this.stamp = 0; }
  put(o, x0, z0, x1, z1) { o._s = 0; for (let x = Math.floor(x0 / 24); x <= Math.floor(x1 / 24); x++) for (let z = Math.floor(z0 / 24); z <= Math.floor(z1 / 24); z++) { const k = x * 8192 + z; const c = this.h.get(k); c ? c.push(o) : this.h.set(k, [o]); } return o; }
  circle(x, z, r, soft = null, y0 = -1e3, y1 = 1e3) { return this.put({ t: 0, x, z, r, soft, y0, y1 }, x - r, z - r, x + r, z + r); }
  box(x, z, hx, hz, a, y0 = -1e3, y1 = 1e3) { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), ex = hx * c + hz * s, ez = hx * s + hz * c; return this.put({ t: 1, x, z, hx, hz, c: Math.cos(a), s: Math.sin(a), y0, y1 }, x - ex, z - ez, x + ex, z + ez); }
  wall(x0, z0, x1, z1, y0, y1, rail = 0) { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1; return this.put({ t: 2, x: x0, z: z0, dx: dx / L, dz: dz / L, L, y0, y1, rail }, Math.min(x0, x1) - .3, Math.min(z0, z1) - .3, Math.max(x0, x1) + .3, Math.max(z0, z1) + .3); }
  /** test circle; cb(nx,nz,depth,obj) */
  test(x, z, r, y, cb) {
    this.stamp++; for (let i = Math.floor((x - r) / 24); i <= Math.floor((x + r) / 24); i++) for (let j = Math.floor((z - r) / 24); j <= Math.floor((z + r) / 24); j++) { const c = this.h.get(i * 8192 + j); if (!c) continue; for (let q = 0; q < c.length; q++) { const o = c[q]; if (o._s === this.stamp || o.dead || y + 1.2 < o.y0 || y > o.y1) continue; o._s = this.stamp;
      if (o.t === 0) { const dx = x - o.x, dz = z - o.z, R = r + o.r, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-3; cb(dx / d, dz / d, R - d, o); } }
      else if (o.t === 1) { const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; const qx = Math.max(-o.hx, Math.min(o.hx, lx)), qz = Math.max(-o.hz, Math.min(o.hz, lz)); let nx = lx - qx, nz = lz - qz; const d2 = nx * nx + nz * nz; if (d2 >= r * r) continue; let dep; if (d2 < 1e-8) { const px = o.hx - Math.abs(lx), pz = o.hz - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; dep = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; dep = pz + r; } } else { const d = Math.sqrt(d2); nx /= d; nz /= d; dep = r - d; } cb(nx * o.c + nz * o.s, -nx * o.s + nz * o.c, dep, o); }
      else { const px = x - o.x, pz = z - o.z; let t = px * o.dx + pz * o.dz; t = t < 0 ? 0 : t > o.L ? o.L : t; const nx = px - o.dx * t, nz = pz - o.dz * t, d2 = nx * nx + nz * nz; if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-3; cb(nx / d, nz / d, r - d, o); } } } }
  }
  ray(x, z, dx, dz, max, y) { let best = max; for (let d = 2; d < max; d += 3) { let hit = false; this.test(x + dx * d, z + dz * d, .6, y, (a, b, c, o) => { if (!o.soft && (o.t !== 2 || !o.rail)) hit = true; }); if (hit) { best = d; break; } } return best; }
}
