// Last word on where a wheel is drawn: the simulation smooths out hard edges, so for a moment a tyre may be deeper in a rock or a steep slope than it looks right. This measures the drawn tyre against the real ground and lifts it out.
import { clamp } from '../core/shared.js';
const A = [-1.15, -.75, -.38, 0, .38, .75, 1.15], CA = A.map(Math.cos), SA = A.map(Math.sin), W = [-.38, 0, .38], o = {}, need = [0, 0, 0, 0];
export function seat(m, L, v) {
  if (!L || m.lod > 1 || !(v.th * v.th + v.ph * v.ph > .02 || L.rocks)) return 0; const s = v.surf; if (s && !(s[0] || s[1] || s[2] || s[3]) && v.th * v.th + v.ph * v.ph < .01) return 0;
  const R = m.root; R.updateMatrixWorld(); const e = R.matrixWorld.elements, tw = m.car.shape.tw2, ref = R.position.y + .6; let over = 0, any = false; const room = (v.bump ?? .22) + .05;
  for (let i = 0; i < 4; i++) { const w = m.wheels[i], p = w.piv.position, a = w.piv.rotation.y, ca = Math.cos(a), sa = Math.sin(a), k = i ^ 1, sf = s ? s[k] : 0; need[i] = 0; if (sf === 6 || sf === 9) continue; /* mud and water have a surface of their own that the tyre goes through */ const soft = sf === 5 || sf === 11 ? .05 : .015;
    const fx = e[8] * ca + e[0] * sa, fy = e[9] * ca + e[1] * sa, fz = e[10] * ca + e[2] * sa, wx = (e[0] * ca - e[8] * sa) * tw, wy = (e[1] * ca - e[9] * sa) * tw, wz = (e[2] * ca - e[10] * sa) * tw; let up = 0;
    for (let n = 0; n < 4; n++) { const y = p.y + up, cx = e[12] + e[0] * p.x + e[4] * y + e[8] * p.z, cy = e[13] + e[1] * p.x + e[5] * y + e[9] * p.z, cz = e[14] + e[2] * p.x + e[6] * y + e[10] * p.z; let b = 0;
      for (let q = 0; q < 3; q++) for (let j = 0; j < 7; j++) { const f = w.R * SA[j], d = w.R * CA[j], x = cx + fx * f - e[4] * d + wx * W[q], z = cz + fz * f - e[6] * d + wz * W[q], yy = cy + fy * f - e[5] * d + wy * W[q]; let h = L.ground(x, z, ref, o).h; if (L.rocks) { const r = L.rockTop(x, z, 0); if (r > h && L.rockKind) h = r; } let pen = (h - yy) * e[5] - soft; /* measured square to the leaning car. The side of a rock taller than the wheel is not something it stands on */ if (pen > .6) pen = Math.max(0, 1.2 - pen); if (pen > b) b = pen; }
      if (b < .004) break; up += b; }
    need[i] = Math.min(up, .8); over = Math.max(over, w.c + need[i] - room); if (up) any = true; }
  if (!any) return 0; over = clamp(over, 0, .6); if (over) { R.position.x += e[4] * over; R.position.y += e[5] * over; R.position.z += e[6] * over; } for (let i = 0; i < 4; i++) { const g = need[i] - over; if (g > 0) { const w = m.wheels[i]; w.piv.position.y += g; w.c += g; } } m.gear?.pose(m.wheels, m.ride); return over;
}
