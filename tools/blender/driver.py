"""Open-wheel cars: moves the driver's helmet into its own section, so the game can leave it out when you sit in the car.
python tools/blender/driver.py car.raw"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from open import read, write
H = read(sys.argv[1]); B = next(s for s in H['secs'] if s['n'] == 'base')['g']; p, n, m, f = B['parts']; f = f.astype(int)
inn = (np.linalg.norm((p - np.array([0, .735, -.1])) / np.array([.15, .155, .15]), axis=1) < 1); T = inn[f].all(1); w = (abs(p[:, 0]) < .19) & (p[:, 1] > .545) & (p[:, 1] < .705) & (p[:, 2] > .245) & (p[:, 2] < .335); T |= w[f].all(1) # and the plain wheel: from the seat you see the detailed one
old = next((s for s in H['secs'] if s['n'] == 'drv'), None)
if T.sum() > 200:
    def part(F): u, r = np.unique(F, return_inverse=True); return [p[u], n[u], m[u], r.reshape(-1, 3).astype('uint32')]
    d = part(f[T]); B['parts'] = part(f[~T])
    if old: q = old['g']['parts']; d = [np.vstack([a, b]) for a, b in zip(q[:3], d[:3])] + [np.vstack([q[3], d[3] + len(q[0])])]; H['secs'].remove(old)
    H['secs'].append({'n': 'drv', 'g': {'parts': d}}); write(H, sys.argv[1]); print('driver', int(T.sum()), 'tris')
