"""Turns the see-through concept into a convertible: cuts the roof off the raw export and finishes the edges.
python tools/blender/open.py cars.json closed.raw open.raw ohm"""
import sys, os, json, struct, math, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import cab; from cab import *
class cKDTree:
    def __init__(s, P): s.P = np.asarray(P, float)
    def query(s, Q):
        Q = np.atleast_2d(np.asarray(Q, float)); D = []; I = []
        for i in range(0, len(Q), 1500): d = ((Q[i:i + 1500, None] - s.P[None]) ** 2).sum(-1); j = d.argmin(1); I.append(j); D.append(np.sqrt(d[np.arange(len(j)), j]))
        return np.concatenate(D), np.concatenate(I)
def read(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); o = 4 + n
    for s in H['secs']:
        for q, (nv, nf) in s['g'].items(): A = lambda k, a, t: np.frombuffer(b, t, k * a, o_).reshape(-1, a).copy(); o_ = o; p = A(nv, 3, '<f4'); o_ += nv * 12; N = A(nv, 3, '<f4'); o_ += nv * 12; m = A(nv, 2, '<f4'); o_ += nv * 8; F = A(nf, 3, '<u4'); o = o_ + nf * 12; s['g'][q] = [p, N, m, F]
    return H
def write(H, f):
    B = []; S_ = []
    for s in H['secs']:
        G = {}
        for q, (p, N, m, F) in s['g'].items(): B += [np.asarray(p, '<f4').tobytes(), np.asarray(N, '<f4').tobytes(), np.asarray(m, '<f4').tobytes(), np.asarray(F, '<u4').tobytes()]; G[q] = [len(p), len(F)]
        S_.append({'n': s['n'], 'g': G})
    h = json.dumps({'meta': H['meta'], 'secs': S_}).encode(); h += b' ' * (-len(h) % 4); open(f, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(B))
def clip(g, k, only=None):
    """keep the side of the mesh where k <= 0"""
    p, N, m, F = g; F = F.astype(int); sel = np.ones(len(F), bool) if only is None else np.isin(np.round(m[F[:, 0], 0]).astype(int), only); K = k[F] > 0; n = K.sum(1); out = [F[(n == 0) | ~sel]]; P2, N2, M2 = [], [], []; b = len(p); T = []
    for f in F[(n > 0) & (n < 3) & sel]:
        pol = []
        for i in range(3):
            a, c = f[i], f[(i + 1) % 3]
            if k[a] <= 0: pol.append((a, a, 0.))
            if (k[a] > 0) != (k[c] > 0): pol.append((a, c, k[a] / (k[a] - k[c])))
        ix = []
        for a, c, t in pol: P2.append(p[a] + (p[c] - p[a]) * t); N2.append(N[a] + (N[c] - N[a]) * t); M2.append(m[a]); ix.append(b); b += 1
        T += [(ix[0], ix[i], ix[i + 1]) for i in range(1, len(ix) - 1)]
    if T: p = np.vstack([p, P2]); N = np.vstack([N, N2]); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; m = np.vstack([m, M2]); out.append(np.array(T))
    F = np.vstack(out); u, r = np.unique(F, return_inverse=True); return [p[u], N[u], m[u], r.reshape(-1, 3)]
def smooth(P, n):
    P = np.array(P, float)
    for _ in range(n): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    return P
def run(car, src, dst):
    s = cab.Cab(car); H = read(src); base = next(x for x in H['secs'] if x['n'] == 'base')['g']; W = s.W
    ws = s.dom[np.unique(np.array(s.G['gl_front']))]; ws = s.gw(s.b_.eval(ws[:, 0], ws[:, 1])); ws = np.vstack([ws, ws * [-1, 1, 1]])
    fr = np.array(s.G['gl_front']); bc = np.array([(a / 4, b / 4, 1 - (a + b) / 4) for a in range(5) for b in range(5 - a)]); c = np.unique(np.einsum('kj,fjd->fkd', bc, s.dom[fr]).reshape(-1, s.dom.shape[1]).round(3), axis=0)[::3]; c = s.gw(s.b_.eval(c[:, 0], c[:, 1])); ws = np.vstack([ws, c, c * [-1, 1, 1]]); td = cKDTree(ws); full = np.vstack([W, W[::-1] * [-1, 1, 1]]); tw = cKDTree(full[:, [0, 2]])
    ctr = np.array([0, full[:, 2].mean()])
    def field(p, rim):
        d = td.query(p)[0] - rim; e, i = tw.query(p[:, [0, 2]]); hy = p[:, 1] - full[i, 1] - .010; q = full[i][:, [0, 2]]; inn = ((p[:, [0, 2]] - q) * (ctr - q)).sum(1) / np.linalg.norm(ctr - q, axis=1); return np.minimum(np.minimum(d, hy), inn + .05)
    base['paint'] = clip(base['paint'], field(base['paint'][0], .046)); base['parts'] = clip(base['parts'], field(base['parts'][0], .040), [3, 4, 5, 6, 31]); base['glass'] = clip(base['glass'], field(base['glass'][0], .02))
    for g in base.values(): c = np.round(g[2][:, 0]).astype(int); g[2][(c == 32) | (c == 33), 0] = 38 # pale seats
    # the arch liners become part of the clear skin
    p, N, m, F = base['parts']; q = p[F].mean(1); c = np.round(m[F[:, 0], 0]).astype(int); wb = car['shape']['wb'] / 2; lin = np.isin(c, [3, 4, 6]) & (np.minimum(np.hypot(q[:, 2] - wb, q[:, 1] - .34), np.hypot(q[:, 2] + wb, q[:, 1] - .34)) < .47) & (abs(q[:, 0]) > .45) & (q[:, 1] > .2)
    f = F[lin]; u, r = np.unique(f, return_inverse=True); g = base['paint']; k = len(g[0]); mm = m[u].copy(); mm[:, 0] = 0; g[0] = np.vstack([g[0], p[u]]); g[1] = np.vstack([g[1], N[u]]); g[2] = np.vstack([g[2], mm]); g[3] = np.vstack([g[3], r.reshape(-1, 3) + k]); base['parts'] = [p, N, m, F[~lin]]; print('liner', lin.sum())
    M = Mesh((0, .5, s.ez)); M.sec = 'cab'
    # windscreen frame: one turned metal arch
    lp = max(ck.boundary_loops(s.dom, s.G['gl_front']), key=len); L = s.dom[np.array(lp)]; P = s.gw(s.b_.eval(L[:, 0], L[:, 1])); a = int(np.argmax(P[:, 0])); P = P[a:]; P = P[P[:, 0] > .01]
    T = np.gradient(smooth(P, 12), axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; f = Frame((0, 0, 0)); gn = unit((0, .78, .62)); O = np.cross(T, gn); O *= np.sign((O * (P - [0, P[:, 1].mean() - .15, P[:, 2].mean()])).sum(1))[:, None]; Q = smooth(P + O * .026, 14)
    Q = np.vstack([Q, [[0, Q[-1][1], Q[-1][2]]]]); full_ = np.vstack([Q, (Q * [-1, 1, 1])[::-1][1:]]); full_ = np.array(respace([tuple(q) for q in full_], .022)) if 0 else full_
    foot = lambda sg: np.array([sg * Q[0][0], Q[0][1] - .05, Q[0][2] + .055]); path = np.vstack([[foot(1)], full_, [foot(-1)]])
    ell_ = lambda a, b, n=14: [(a * math.cos(q), b * math.sin(q)) for q in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    M.tube(path, 1, 'satin', sec=ell_(.025, .014), up=gn); M.tube([q + np.array(gn) * .0145 for q in full_[4:-4]], .0022, 'gauge', 6); M.tube([q - np.array(gn) * .012 - unit([0, .2, 1]) * .02 for q in full_[6:-6]], .006, 'trim', 8)
    # waist rail: runs from the pillar along the doors and round the open cockpit
    zc = -1.40; W2 = smooth(W[s.kf - 26:], 6); side = [q for q in W2 if q[2] > zc]; xm = abs(side[-1][0]); ym = side[-1][1]; rail = np.array(side) + [.006, .010, 0]
    # tonneau with two fairings behind the head rests
    R = W[(W[:, 2] < zc)]; R = np.vstack([[[xm, ym, zc]], R[np.argsort(-R[:, 0])]]); hx = s.ex * 1.02; X = np.linspace(-xm, xm, 121); zr = lambda x: np.interp(abs(x), R[::-1, 0], R[::-1, 2]); yr = lambda x: np.interp(abs(x), R[::-1, 0], R[::-1, 1]); hump = lambda x: .105 * math.exp(-((abs(x) - hx) / .135) ** 4)
    def deck(x, t): z = lerp(zc - .02 * (1 - (x / xm) ** 2), float(zr(x)) - .012, t); return np.array([x, lerp(ym + .012 + .022 * (1 - (x / xm) ** 2), float(yr(x)) + .004, t) + hump(x) * (1 - t) ** 1.25 * (1 + 1.1 * t), z])
    M.loft([[deck(x, 0) + [0, -.075, .012], deck(x, 0) + [0, -.022, .010], deck(x, 0) + [0, -.006, .004]] + [deck(x, t) for t in np.linspace(0, 1, 26)] for x in X], 'paint', ref=(0, 9, -1.6))
    lipc = [deck(x, 0) + np.array([0, .003, .004]) for x in X]; M.tube(lipc, .0085, 'satin', 10); M.tube([q + np.array([0, -.016, .010]) for q in lipc], .0028, 'gauge', 6)
    [M.tube([deck(sg * hx, t) + [0, .002, 0] for t in np.linspace(.04, .9, 24)], .0024, 'gauge', 6) for sg in (1, -1)]
    back = [np.array([x, float(yr(x)) + .006, float(zr(x)) - .006]) for x in X[2:-2]]; M.tube(back, 1, 'gloss', sec=ell_(.010, .005))
    for sg in (1, -1):
        M.tube(rail * [sg, 1, 1], 1, 'satin', sec=ell_(.013, .021)); M.tube((rail + [.0135, .001, 0]) * [sg, 1, 1], .0022, 'gauge', 6); M.tube((rail + [-.012, -.002, 0]) * [sg, 1, 1], .007, 'trim', 8)
        A = [(-.15, -.06), (-.15, .07), (-.135, .105), (-.10, .122), (0, .126), (.10, .122), (.135, .105), (.15, .07), (.15, -.06)]; yh = deck(sg * hx, 0)[1] - .005; M.tube(spl([(sg * hx + x, yh + y - .02, zc + .012 + .02 * (y > .05)) for x, y in A], 5), .0135, 'chrome', 14)
        M.pad(rrect(.25, .075, .03), .003, Frame((sg * hx, yh + .062, zc + .022), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'glass', .001)
    code = {r[0]: i for i, r in enumerate(json.loads(open(os.path.join(os.path.dirname(__file__), '../../src/cars/mats.js')).read().split('=', 1)[1].strip().rstrip(';')))}
    for V, N, F, mt in M.S['cab']:
        g = base['paint' if mt == 'paint' else 'glass' if mt == 'glass' else 'parts']; mm = np.column_stack([np.full(len(V), code[mt]), np.ones(len(V))]); k = len(g[0]); g[0] = np.vstack([g[0], V]); g[1] = np.vstack([g[1], N]); g[2] = np.vstack([g[2], mm]); g[3] = np.vstack([g[3], np.asarray(F) + k])
    for q in base: print(q, len(base[q][0]), len(base[q][3]))
    write(H, dst)
if __name__ == '__main__': run({x['id']: x for x in json.load(open(sys.argv[1]))}[sys.argv[4]], sys.argv[2], sys.argv[3])
