"""Small numpy mesh kit for car interiors. Everything is in game axes: x left, y up, z forward, metres."""
import math, numpy as np
from mathutils import Vector, geometry
import carkit as ck
V3 = lambda *a: np.array(a, float); unit = lambda v: np.asarray(v, float) / max(1e-9, np.linalg.norm(v)); lerp = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a + 1e-12), 0, 1); return t * t * (3 - 2 * t)
class Frame:
    """origin + right (u), up (v), out (w); out points at the viewer"""
    def __init__(s, o, u=(1, 0, 0), v=(0, 1, 0), w=None): s.o = np.asarray(o, float); s.u = unit(u); s.v = unit(v); s.w = unit(np.cross(s.u, s.v)) if w is None else unit(w)
    def at(s, a, b, c=0.): return s.o + s.u * a + s.v * b + s.w * c
    def pts(s, P): P = np.asarray(P, float); return s.o + P[:, :1] * s.u + P[:, 1:2] * s.v + (P[:, 2:3] * s.w if P.shape[1] > 2 else 0)
    def sub(s, a, b, c=0., rot=0.): ca, sa = math.cos(rot), math.sin(rot); return Frame(s.at(a, b, c), s.u * ca + s.v * sa, s.v * ca - s.u * sa, s.w)
def face(o, tilt=0., yaw=0.):
    """frame looking back at the driver: tilt leans the top away, yaw turns it toward +x (the driver sits at +x)"""
    w = np.array([math.sin(yaw) * math.cos(tilt), math.sin(tilt), -math.cos(yaw) * math.cos(tilt)]); u = unit(np.cross((0, 1, 0), w)); return Frame(o, u, np.cross(w, u), w)
def rrect(w, h, r=.004, n=5): r = min(r, w * .499, h * .499); return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]
def ell(rx, ry=None, n=40, e=2.): ry = ry or rx; return [(rx * math.copysign(abs(math.cos(a)) ** (2 / e), math.cos(a)), ry * math.copysign(abs(math.sin(a)) ** (2 / e), math.sin(a))) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
def rpoly(p, r=.01, n=5): 
    a = sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))); p = list(p) if a > 0 else list(reversed(p)); return [tuple(q)[:2] for q in ck.rounded_poly(p, r if not isinstance(r, list) or a > 0 else list(reversed(r)), n)]
def inset(P, d):
    P = np.asarray(P, float); a = np.roll(P, 1, 0); b = np.roll(P, -1, 0); t1 = P - a; t2 = b - P; t1 /= np.maximum(np.linalg.norm(t1, axis=1), 1e-9)[:, None]; t2 /= np.maximum(np.linalg.norm(t2, axis=1), 1e-9)[:, None]; n = np.stack([-(t1 + t2)[:, 1], (t1 + t2)[:, 0]], 1); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; c = np.maximum((n * np.stack([-t1[:, 1], t1[:, 0]], 1)).sum(1), .5); return P + n * (d / c)[:, None]
class Mesh:
    def __init__(s, eye): s.S = {}; s.sec = 'cab'; s.eye = np.asarray(eye, float)
    def add(s, V, F, mat, kind='closed', ref=None, flat=False):
        V = np.asarray(V, float); F = np.asarray(F, int).reshape(-1, 3); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1); F = F[ar > 1e-10]; fn = fn[ar > 1e-10]; a = V[F[:, 0]]
        if not len(F): return
        if kind == 'closed': flip = (a * fn).sum() - (V.mean(0) * fn).sum() < 0
        else: flip = ((np.asarray(s.eye if ref is None else ref) - a) * fn).sum() < 0
        if flip: F = F[:, ::-1]; fn = -fn
        if flat: V = V[F.reshape(-1)]; F = np.arange(len(V)).reshape(-1, 3)
        N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; s.S.setdefault(s.sec, []).append((V, N, F, mat))
    # -- bricks
    def loft(s, G, mat, closed_u=False, closed_v=False, kind='open', ref=None, caps=False):
        """G[i][j] grid of points"""
        G = np.asarray(G, float); n, m = G.shape[:2]; V = G.reshape(-1, 3); F = []; I = range(n if closed_u else n - 1); J = range(m if closed_v else m - 1)
        for i in I:
            for j in J: a, b, c, d = i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m; F += [(a, b, c), (a, c, d)]
        if caps:
            V = list(V)
            for i in (0, n - 1): k = len(V); V.append(G[i].mean(0)); F += [(i * m + j, i * m + (j + 1) % m, k) if i else (i * m + (j + 1) % m, i * m + j, k) for j in range(m)]
        s.add(V, F, mat, kind, ref)
    def pad(s, P, d, fr, mat, b=.003, dome=0., cap=None, edge=None, tess=False):
        """extruded, bevelled outline; w from 0 to d. cap/edge: other materials for the face and the bevel"""
        P = np.asarray(P, float); m = len(P); b = min(b, d * .9); R = [(P, 0.), (P, d - b), (inset(P, b * .3), d - b * .3), (inset(P, b), d)]
        V = np.vstack([fr.pts(np.column_stack([q, np.full(m, w)])) for q, w in R]); F = lambda i: [f for j in range(m) for f in ((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m), (i * m + j, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))]
        T = inset(P, b); C = T.mean(0)
        if tess: tri = [tuple(t) for t in geometry.tessellate_polygon([[Vector((x, y, 0)) for x, y in T]])]; K = fr.pts(np.column_stack([T, np.full(m, d)])); cf = tri
        else:
            rings = [1.] if not dome else [1., .8, .55, .28]; K = np.vstack([fr.pts(np.column_stack([C + (T - C) * k, np.full(m, d + dome * (1 - k * k))])) for k in rings] + [fr.pts([[C[0], C[1], d + dome]])]); cf = []; q = len(rings)
            for i in range(q - 1): cf += [f for j in range(m) for f in ((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m), (i * m + j, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))]
            cf += [((q - 1) * m + j, (q - 1) * m + (j + 1) % m, q * m) for j in range(m)]
        ref = fr.at(C[0], C[1], d + 1.)
        if cap or dome: s.add(V, F(0) + F(1) + F(2), edge or mat, 'open_out' if 0 else 'open', None) if 0 else s._ring(V, F(0) + F(1) + F(2), edge or mat, fr, P); s.add(K, cf, cap or mat, 'open', ref)
        else: s._ring(np.vstack([V, K]), F(0) + F(1) + F(2) + [tuple(x + len(V) for x in t) for t in cf], mat, fr, P, weld=(3 * m, len(V), m))
    def _ring(s, V, F, mat, fr, P, weld=None):
        F = np.asarray(F, int)
        if weld: a, b, m = weld; F = np.where((F >= b) & (F < b + m), F - b + a, F)
        A = np.asarray(P); area = (A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]).sum(); hand = np.dot(np.cross(fr.u, fr.v), fr.w)
        if area * hand < 0: F = F[:, ::-1]
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; fn = np.cross(b - a, c - a); N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; s.S.setdefault(s.sec, []).append((V, N, F, mat))
    def plate(s, P, fr, mat, w=0.):
        P = np.asarray(P, float); K = np.vstack([fr.pts(np.column_stack([P, np.full(len(P), w)])), fr.pts([[*P.mean(0), w]])]); m = len(P); s.add(K, [(j, (j + 1) % m, m) for j in range(m)], mat, 'open', fr.at(*P.mean(0), w + 1))
    def ringp(s, A, B, fr, mat, w0=0., w1=0.): # flat or conical band between two outlines of equal length
        A, B = np.asarray(A, float), np.asarray(B, float); m = len(A); s.add(np.vstack([fr.pts(np.column_stack([A, np.full(m, w0)])), fr.pts(np.column_stack([B, np.full(m, w1)]))]), [f for j in range(m) for f in ((j, (j + 1) % m, m + (j + 1) % m), (j, m + (j + 1) % m, m + j))], mat, 'open', fr.at(*A.mean(0), max(w0, w1) + 1))
    def lathe(s, prof, fr, mat, n=32, kind='closed'):
        """profile (r, w) about fr.w"""
        s.loft([[fr.at(r * math.cos(a), r * math.sin(a), w) for r, w in prof] for a in np.linspace(0, 2 * math.pi, n, endpoint=False)], mat, closed_u=True, kind=kind)
    def tube(s, path, r, mat, n=10, closed=False, up=(0, 1, 0), sec=None, twist=None):
        """r: radius, list of radii, or with sec a list of (a, b) section points scaled by r"""
        P = [np.asarray(p, float) for p in path]; k = len(P); R = r if hasattr(r, '__len__') else [r] * k; G = []; C = sec or [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]; pu = np.asarray(up, float)
        for i in range(k):
            t = unit(P[(i + 1) % k] - P[i - 1]) if closed else unit(P[min(i + 1, k - 1)] - P[max(i - 1, 0)]); sd = np.cross(t, pu if twist is None else twist(i / max(1, k - 1))); sd = unit(sd) if np.linalg.norm(sd) > 1e-4 else unit(np.cross(t, (1, 0, .1))); u = np.cross(sd, t); G.append([P[i] + sd * a * R[i] + u * b * R[i] for a, b in C])
        s.loft(G, mat, closed_u=closed, closed_v=True, kind='closed', caps=not closed)
    def ball(s, c, r, mat, n=16, sq=(1, 1, 1)): c = np.asarray(c, float); s.loft([[c + np.array([math.cos(a) * math.sin(b), math.cos(b), math.sin(a) * math.sin(b)]) * r * np.array(sq) for b in np.linspace(.02, math.pi - .02, n // 2 + 1)] for a in np.linspace(0, 2 * math.pi, n, endpoint=False)], mat, closed_u=True, kind='closed')
    def box(s, c, size, mat, b=.004, fr=None): fr = fr or Frame((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, 1, 0)); w, l, h = size[0], size[2], size[1]; f = Frame(np.asarray(c, float) - fr.w * h / 2, fr.u, fr.v, fr.w); s.pad(rrect(w, l, max(b * 1.5, .002), 4), h, f, mat, b)
    def stitch(s, path, nrm, mat='i_st', gap=.0078, ln=.0052, r=.0008, slant=.12):
        """thread along a path; nrm(i 0..1) or a vector gives the surface normal"""
        P = np.asarray(path, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; V = []; F = []
        for d in np.arange(gap, L[-1] - gap, gap):
            p = np.array([np.interp(d, L, P[:, k]) for k in range(3)]); q = np.array([np.interp(d + .002, L, P[:, k]) for k in range(3)]); t = unit(q - p); n = unit(nrm(d / L[-1]) if callable(nrm) else nrm); sd = np.cross(t, n); t2 = unit(t + sd * slant); k = len(V); sd = np.cross(t2, n)
            V += [p - t2 * ln / 2 - n * r * .4, p - t2 * ln * .3 + sd * r + n * r * .5, p - t2 * ln * .3 - sd * r + n * r * .5, p + t2 * ln * .3 + sd * r + n * r * .5, p + t2 * ln * .3 - sd * r + n * r * .5, p + t2 * ln / 2 - n * r * .4, p + n * r * 1.4]
            F += [(k, k + 1, k + 6), (k + 1, k + 3, k + 6), (k + 3, k + 5, k + 6), (k + 5, k + 4, k + 6), (k + 4, k + 2, k + 6), (k + 2, k, k + 6)]
        if V: s.add(V, F, mat, 'open', P.mean(0) + unit(nrm(.5) if callable(nrm) else nrm))
def spl(P, n=6, closed=False): return [np.array(p[:]) for p in ck.spline([tuple(map(float, p)) for p in P], n, closed)]
def respace(P, d):
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = max(2, int(L[-1] / d) + 1); return np.stack([np.interp(np.linspace(0, L[-1], n), L, P[:, k]) for k in range(P.shape[1])], 1)
