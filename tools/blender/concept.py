"""Ohm Zero: a clean see-through concept. One smooth glass shell over a pearl platform, open cockpit, light lines.
python tools/blender/concept.py body.raw cabin.cab          (packed by tools/pack.mjs and tools/packcab.mjs)"""
import sys, os, json, math, struct, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import cab; from mk import *; import emit; from open import clip, write
SP = json.load(open(os.path.join(HERE, 'concept.json'))); WB, FO, L_, WR = SP['wb'], SP['fo'], SP['L'], SP['wr']; ZA = WB / 2; ZN = ZA + FO; ZT = ZN - L_
CODE = {r[0]: i for i, r in enumerate(json.loads(open(os.path.join(HERE, '../../src/cars/mats.js')).read().split('=', 1)[1].strip().rstrip(';')))}
# ── the shell: cubic b-spline sections swept from tail to nose ──
def crv(z, P):
    P = np.array(sorted(P), float); x, y = P[:, 0], P[:, 1]; h = np.diff(x); d = np.diff(y) / h; m = np.r_[d[0], (d[:-1] * h[1:] + d[1:] * h[:-1]) / (h[1:] + h[:-1]), d[-1]]; i = np.clip(np.searchsorted(x, z) - 1, 0, len(h) - 1); t = (z - x[i]) / h[i]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h[i] * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * h[i] * m[i + 1]
G_ = lambda z, c, s: np.exp(-((z - c) / s) ** 2); YN, YT = .535, .70; HX = .365
def dims(z):
    qf = np.clip((z - .95) / (ZN - .95), 0, 1); qr = np.clip((-1.05 - z) / (-1.05 - ZT), 0, 1); wE = (1 - qf ** 2.7) ** (1 / 2.3) * (1 - qr ** 3.1) ** (1 / 2.5); hE = (1 - qf ** 4.5) ** .5 * (1 - qr ** 4.5) ** .5; ym = np.where(z > 0, YN, YT)
    W = (.962 + .030 * G_(z, ZA, .5) + .034 * G_(z, -ZA, .6) - .016 * G_(z, -.1, .6)) * wE; f = lambda y: ym + (y - ym) * hE
    top = f(crv(z, [(ZN, .60), (1.95, .665), (ZA, .735), (1.0, .785), (.6, .80), (0, .80), (-.6, .82), (-1.15, .885), (-1.6, .915), (-2.0, .895), (ZT, .82)])); cr = f(crv(z, [(ZN, .62), (1.9, .765), (ZA, .868), (.95, .835), (.3, .79), (-.35, .80), (-1.0, .90), (-ZA, .955), (-1.95, .915), (ZT, .82)])); bt = f(crv(z, [(ZN, .27), (1.9, .165), (1.2, .145), (-1.2, .145), (-1.8, .19), (ZT, .37)])); return W, top, cr, bt
def sec(z, u):
    """points of the right-hand... left (+x) half section, u 0 (top middle) .. 10 (bottom middle)"""
    z = np.asarray(z, float); u = np.asarray(u, float); z, u = np.broadcast_arrays(z, u); W, T, C, B = dims(z); md = G_(z, -.05, .75); k = [(-.30, T), (0, T), (.30, T - .002), (.54, lerp(T, C, .45) - .012), (.755, C + .004), (.905, C - .030), (.990, C - .145), (1.0 - .030 * md, lerp(B, C, .50)), (.985 - .006 * md, lerp(B, C, .235)), (.915, B + .014), (.80, B), (0, B), (-.80, B)]
    X = np.stack([a * W for a, _ in k]); Y = np.stack([b * np.ones_like(W) for _, b in k]); i = np.clip(np.floor(u).astype(int), 0, 9); t = u - i; w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]; I = np.arange(z.size).reshape(z.shape); f = lambda A: sum(w[j] * A.reshape(13, -1)[i + j, I] for j in range(4)); x, y = f(X), f(Y)
    y = y + .150 * np.exp(-((x - HX) / .150) ** 2) * ss(-.92, -1.16, z) * (1 - ss(-1.16, -2.14, z)) * (u < 5) # fairings behind the head rests
    return np.stack([x, y, z], -1)
UU = np.linspace(0, 10, 401); CR = 3.4
def xs(z, y): p = sec(z, UU); j = int(np.argmax(p[:260, 1] * (UU[:260] > 2.2))); q = p[j:]; return float(np.interp(-y, -q[:, 1], q[:, 0]))
def nrm(z, u): e = 1e-3; a = sec(z, u + e) - sec(z, u - e); b = sec(z + e, u) - sec(z - e, u); n = np.cross(b, a); return n / np.maximum(np.linalg.norm(n, axis=-1), 1e-9)[..., None] * -1
mir = lambda P, sg: np.asarray(P, float) * [sg, 1, 1]
def iso(y, z0, z1, inset=.0, n=60, d=.02):
    """line of constant height round the nose or tail, both sides, from +x to -x"""
    e = ZN if z0 > 0 else ZT; Z = e - (e - z0) * np.linspace(1, 0, n) ** 2.6; P = [(xs(z, y), y, z) for z in Z if abs(z - e) > 1e-4]; P += [(0, y, e)]; P = np.array(P); P = np.vstack([P, P[:-1][::-1] * [-1, 1, 1]]); P = respace(P, d); T = np.gradient(P, axis=0); N = np.stack([T[:, 2], T[:, 1] * 0, -T[:, 0]], 1); l = np.linalg.norm(N, axis=1); N[l < 1e-6] = [0, 0, np.sign(e)]; N /= np.maximum(l, 1e-6)[:, None] * (l >= 1e-6)[:, None] + (l < 1e-6)[:, None]; N *= np.where((N * (P - [0, y, 0])).sum(1) < 0, -1, 1)[:, None]; return P - N * inset
OC, OL, OW, ON = -.150, .915, .765, 2.7 # cockpit opening
def edge(a, k=1.): c, s = math.cos(a), math.sin(a); return np.array([OW * k * math.copysign(abs(s) ** (2 / ON), s), OC + OL * k * math.copysign(abs(c) ** (2 / ON), c)])
def on_top(x, z): p = sec(z, UU[:170]); return float(np.interp(abs(x), p[:, 0], p[:, 1]))
def rim_path(n=220, k=1., up=0.):
    P = np.array([edge(a, k) for a in np.linspace(0, 2 * math.pi, 1200, endpoint=False)]); P = np.vstack([P, P[:1]]); P = respace(P, np.linalg.norm(np.diff(P, axis=0), axis=1).sum() / n)[:-1]; return np.array([(x, on_top(x, z) + up, z) for x, z in P])
RA = WR + .050; ell_ = lambda a, b, n=14: [(a * math.cos(q), b * math.sin(q)) for q in np.linspace(0, 2 * math.pi, n, endpoint=False)]
def arch(za, x_in=0., n=66, R=RA, off=0.):
    yc = WR; Q = [(za - R, y) for y in np.linspace(.205, yc, 9)[:-1]] + [(za + R * math.sin(a), yc + R * math.cos(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, n)] + [(za + R, y) for y in np.linspace(yc, .205, 9)[1:]]; return np.array([(xs(z, y) - x_in + off, y, z) for z, y in Q])
def shell(M):
    s = np.linspace(-1, 1, 233); z = np.where(s > 0, ZN * (1 - (1 - np.abs(s)) ** 1.55), ZT * (1 - (1 - np.abs(s)) ** 1.55)); z[0] += 1e-5; z[-1] -= 1e-5; u = np.r_[np.linspace(0, 2.4, 22), np.linspace(2.4, 6, 26)[1:], np.linspace(6, 7.7, 11)[1:]]; us = np.linspace(7.7, 8.45, 8)
    def grid(u, sg): return sec(z[:, None], u[None]) * [sg, 1, 1], nrm(z[:, None], u[None]) * [sg, 1, 1]
    out = {}
    for name, u_ in (('paint', u), ('pearl', us)):
        Ps, Ns, Fs, k = [], [], [], 0
        for sg in (1, -1):
            P, N = grid(u_, sg); n, m = P.shape[:2]; P = P.reshape(-1, 3); N = N.reshape(-1, 3); q = np.arange(n * m).reshape(n, m); a, b, c, d = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(), q[:-1, 1:].ravel(); F = np.vstack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); ar = np.linalg.norm(fn, axis=1) > 1e-10; F = F[ar]; fn = fn[ar]
            if (fn * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
            Ps.append(P); Ns.append(N); Fs.append(F + k); k += len(P)
        P, N, F = np.vstack(Ps), np.vstack(Ns), np.vstack(Fs); g = [P, N, np.zeros((len(P), 2)), F]
        for za in (ZA, -ZA): p = g[0]; g = clip(g, np.minimum(RA - np.hypot(p[:, 2] - za, np.maximum(0, p[:, 1] - WR)), np.abs(p[:, 0]) - (.80 if name == 'paint' else .0)))
        if name == 'paint': p = g[0]; r = 1 - (np.abs(p[:, 0]) / OW) ** ON - (np.abs(p[:, 2] - OC) / OL) ** ON; g = clip(g, np.minimum(r * .4, p[:, 1] - .66))
        out[name] = g
    return out
# ── parts seen through it ──
def seat(M, x0, zo=0.):
    S = np.array(spl([(.13, .455), (.06, .490), (-.08, .488), (-.25, .455), (-.40, .438), (-.51, .468), (-.575, .56), (-.615, .70), (-.665, .86), (-.715, 1.00), (-.735, 1.07), (-.745, 1.125)], 8)); n = len(S); t = np.linspace(0, 1, n); T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; Nn = np.stack([-T[:, 1], T[:, 0]], 1) * -1; Nn *= np.sign((Nn @ [.6, .8]).mean())
    if Nn[n // 5, 1] < 0: Nn = -Nn
    hw = np.interp(t, [0, .06, .3, .45, .62, .74, .82, .88, .95, 1], [.17, .222, .238, .226, .250, .236, .150, .128, .124, .075]); hw = np.array(smooth(hw)); bol = np.interp(t, [0, .15, .4, .55, .72, .84, 1], [.004, .030, .045, .06, .05, .012, .006]); e = np.sin(np.pi * np.clip(np.minimum(t, 1 - t) * 14, 0, .5)) # rounded ends
    P = lambda i, v, o: np.array([x0 + v * hw[i], S[i, 1] + Nn[i, 1] * o, S[i, 0] + Nn[i, 0] * o + zo]); V = np.linspace(-1, 1, 19); b = lambda i, v: bol[i] * abs(v) ** 3
    M.loft([[P(i, v, b(i, v)) for v in V] + [P(i, v, b(i, v) - (.040 * (1 - .75 * abs(v) ** 4) + .004) * (.35 + .65 * e[i])) for v in V[::-1]] for i in range(n)], 'pearl', closed_v=True, kind='closed', caps=True)
    fl = lambda i: .0045 * abs(math.sin(t[i] * math.pi * 17)) ** .6 * (t[i] < .80); K = range(1, n - 1)
    for a, z_, m in ((0., .60, 'pale'), (.80, .165, 'pale'), (-.80, .165, 'pale')): # centre and two bolsters
        M.loft([[P(i, a + v * z_, b(i, a + v * z_) + (.026 * (1 - abs(v) ** 5) ** .5 * (.25 + .75 * e[i]) + (fl(i) * (1 - v ** 8) if not a else 0))) for v in np.linspace(-1, 1, 13)] + [P(i, a + v * z_, b(i, a + v * z_) - .004) for v in (.9, 0, -.9)] for i in K], m, closed_v=True, kind='closed', caps=True)
    for sg in (1, -1): M.tube([P(i, sg * .985, b(i, sg) - .012) for i in range(int(n * .42), int(n * .80))], .0022, 'glow', 6)
    M.tube([(x0, .415, -.22 + zo), (x0 * .5, .365, -.22 + zo), (0.06 * np.sign(x0), .345, -.22 + zo)], 1, 'satin', sec=ell_(.10, .016))
def smooth(a, k=2):
    a = np.array(a, float)
    for _ in range(k): a[1:-1] = (a[:-2] + 2 * a[1:-1] + a[2:]) / 4
    return a
FL = .285
def platform(M):
    # pearl tray: floor, raised sills, rounded ends
    A = np.linspace(0, 2 * math.pi, 150, endpoint=False); pl = lambda k, o=0.: np.array([((.775 + o) * k * math.copysign(abs(math.sin(a)) ** (2 / 7.), math.sin(a)), (1.0 + o) * k * math.copysign(abs(math.cos(a)) ** (2 / 7.), math.cos(a)) + .0) for a in A]); rise = lambda x, z: .115 * ss(.60, .73, abs(x)) * ss(.88, .60, z) * ss(-1.0, -.82, z); R = []
    for o, y, r in ((-.10, .150, 0), (-.03, .155, 0), (0, .180, 0), (0, FL - .012, 1), (-.004, FL, 1), (-.018, FL + .004, 1), (-.036, FL, 1), (-.042, FL - .012, .92), (-.055, FL - .012, .12), (-.09, FL - .014, 0), (-.40, FL - .014, 0)):
        q = pl(1, o); R.append([(x, y + r * float(rise(x * .775 / max(.3, .775 + o), z)), z) for x, z in q])
    M.loft(R, 'pearl', closed_v=True, ref=None, kind='closed'); M.add(np.vstack([R[-1], [[0, FL - .014, 0]]]), [(i, (i + 1) % len(A), len(A)) for i in range(len(A))], 'pearl', 'open', (0, 3, 0)); q = pl(1, .0015); M.tube([(x, .232, z) for x, z in q], .0032, 'glow', 6, closed=True)
    for e in (1, -1): # drive unit, half shafts, blade arms, air struts
        z = e * ZA; y = WR; ax = Frame((-.215, y, z), (0, 0, 1), (0, 1, 0), (1, 0, 0)); M.lathe([(0, 0), (.05, .001), (.085, .012), (.108, .038), (.116, .075), (.116, .355), (.108, .392), (.085, .418), (.05, .429), (0, .43)], ax, 'pearl', 48); [M.lathe([(.1155, c - .006), (.1185, c - .004), (.1185, c + .004), (.1155, c + .006)], ax, 'glow', 48) for c in (.10, .33)]
        M.loft([[(sg * w * a, yy + b, zz) for sg, a, b in ((1, 1, 0), (1, .86, .017), (1, .3, .021), (-1, .3, .021), (-1, .86, .017), (-1, 1, 0), (-1, .86, -.017), (-1, .3, -.021), (1, .3, -.021), (1, .86, -.017))] for w, yy, zz in ((.30, .235, e * .97), (.25, .245, e * 1.12), (.20, .25, z), (.19, .262, z + e * .22), (.21, .275, z + e * .42), (.17, .31, z + e * .60), (.10, .365, z + e * .72), (.07, .40, z + e * .765))], 'pearl', closed_v=True, kind='closed', caps=True)
        M.tube(iso_in(e, .115), 1, 'pearl', sec=ell_(.012, .030)) # impact beam that follows the nose and the tail
        for sg in (1, -1):
            xw = .665; M.tube([(sg * .20, y, z), (sg * xw, y, z)], .0145, 'satin', 16); M.lathe([(0, -.03), (.05, -.03), (.062, -.02), (.062, .03), (.05, .045), (0, .045)], Frame((sg * xw, y, z), (0, 0, 1), (0, 1, 0), (sg, 0, 0)), 'satin', 32)
            for yy, sp in ((y - .115, .20), (y + .105, .13)):
                for k in (1, -1): M.tube(spl([(sg * .235, yy + .008, z + k * sp), (sg * .42, yy + .012, z + k * sp * .62), (sg * (xw + .005), yy + .012, z)], 6), 1, 'satin', sec=ell_(.020, .0075))
            A_, B_ = np.array([sg * .565, y - .085, z - e * .035]), np.array([sg * .385, y + .315, z - e * .075]); M.tube([A_, B_], .010, 'chrome', 14); M.tube([lerp(A_, B_, .30), lerp(A_, B_, .33), lerp(A_, B_, .95), B_], [.024, .030, .030, .022], 'pearl', 22); M.tube([lerp(A_, B_, .58), lerp(A_, B_, .605)], .0312, 'glow', 22)
    M.loft([[(x * w, .50 + .06 * (1 - abs(x) ** 4) * k, z) for x in np.linspace(-1, 1, 15)] + [(x * w, .47, z) for x in np.linspace(1, -1, 15)] for z, w, k in ((-1.86, .16, .2), (-1.83, .30, .7), (-1.72, .38, 1), (-1.42, .42, 1.1), (-1.18, .40, 1), (-1.07, .32, .7), (-1.04, .18, .2))], 'pearl', closed_v=True, kind='closed', caps=True); M.tube([(x, .513, -1.853 + .0 * x) for x in np.linspace(-.13, .13, 12)], .0025, 'glow', 6) # battery controller under the rear deck
def iso_in(e, d): P = iso(.43 if e > 0 else .52, 1.90 if e > 0 else -1.90, 0, d); return P[(np.abs(P[:, 0]) < .74)]
def trim(M):
    for za in (ZA, -ZA):
        for sg in (1, -1): M.tube(mir(arch(za, .004), sg), 1, 'pearl', sec=ell_(.0055, .0045))
    R = rim_path(); M.tube(R, 1, 'pearl', sec=ell_(.0125, .0085), closed=True); M.tube(rim_path(k=.985, up=.0045), .0024, 'glow', 6, closed=True)
    for sg in (1, -1):
        U = np.linspace(3.35, 7.6, 30)
        for zf, sl in ((.66, -.035), (-.80, -.05)): M.tube([mir(sec(zf + sl * (q - 3.35) + .05 * math.exp(-(7.6 - q) * 1.6) * (1 if zf < 0 else -1) * -1, q) + nrm(zf, q) * .0006, sg) for q in U], .0013, 'satin', 5)
        Z = np.linspace(-ZA + RA + .035, ZA - RA - .035, 60); M.tube([mir(sec(z, 7.7) + nrm(z, 7.7) * .001, sg) for z in Z], .0028, 'glow', 6)
    # full-width light blades behind the glass
    f = iso(YN + .012, 1.895, 0, .020, d=.010); L = f[f[:, 2] > 1.965]; M.tube(L, 1, 'drl', sec=ell_(.0035, .0065), n=10); M.tube([p + [0, -.0, 0] for p in iso(YN + .012, 1.90, 0, .031, d=.02)], 1, 'satin', sec=ell_(.004, .015))
    for sg, m in ((1, 'indL'), (-1, 'indR')):
        q = f[(f[:, 2] <= 1.965) & (f[:, 0] * sg > 0)]; M.tube(q, 1, m, sec=ell_(.0035, .0065)); h = iso(YN - .022, 1.9, 0, .030, d=.010); h = h[(h[:, 0] * sg > .34) & (h[:, 0] * sg < .78)]; k = len(h)
        for i in range(4): p = h[int(k * (i + .12) / 4):int(k * (i + .88) / 4)]; M.tube(p, 1, 'head', sec=ell_(.004, .011)); M.tube([v + [0, 0, -.012] for v in p], 1, 'satin', sec=ell_(.006, .015))
    r = iso(YT + .012, -1.895, 0, .020, d=.010); q = r[r[:, 2] < -1.965]; M.tube(q, 1, 'tail', sec=ell_(.004, .0075)); M.tube(iso(YT + .012, -1.90, 0, .032, d=.02), 1, 'satin', sec=ell_(.004, .017)); b = iso(YT - .020, -1.9, 0, .026, d=.010)
    for sg, m in ((1, 'indL'), (-1, 'indR')): M.tube(r[(r[:, 2] >= -1.965) & (r[:, 0] * sg > 0)], 1, m, sec=ell_(.004, .0075)); M.tube(b[(b[:, 0] * sg > .26) & (b[:, 2] < -1.93)], 1, 'brake', sec=ell_(.0045, .009))
    M.tube(b[np.abs(b[:, 0]) < .15], 1, 'rev', sec=ell_(.004, .007))
def screen():
    """frameless wrap-round windscreen, leaning back; rows from the foot to the free edge"""
    A = np.linspace(-1.92, 1.92, 91); R = []
    for t in np.linspace(0, 1, 13):
        r = []
        for a in A: x, z = edge(a, 1.012); h = (math.cos(a / 1.92 * math.pi / 2) ** .62) * .365 + .006; y0 = on_top(x, z) + .004; k = 1 - (h / .371); r.append((x * (1 - .150 * t ** 1.35 * h / .37), y0 + h * t, z - (.375 * t ** 1.08) * h / .371 * abs(math.cos(a * .62))))
        R.append(r)
    return np.array(R)
def mirrors(M):
    for sg in (1, -1):
        o = np.array([sg * .985, .955, .30]); M.tube(spl([(sg * .70, on_top(.70, .33) - .004, .36), (sg * .80, .905, .345), (sg * .90, .935, .325), tuple(o + [-sg * .03, -.012, .014])], 6), 1, 'pearl', sec=ell_(.017, .0055)); f = Frame(o, (-1, 0, 0), (0, 1, 0), (0, 0, -1)); P = ell(.098, .043, 44, 3.2)
        M.loft([[f.at(x * k, y * k, -d) for x, y in P] for k, d in ((1, 0), (1.0, .008), (.95, .024), (.80, .040), (.5, .051), (.1, .055))], 'pearl', closed_v=True, ref=o + [0, 0, 1.]); M.pad(ell(.0955, .0405, 44, 3.2), .002, f.sub(0, 0, -.001), 'mirror', .0008, tess=False); M.tube([f.at(x, y, .0) for x, y in P], .0018, 'glow', 6, closed=True)
# ── cockpit ──
EYE = (HX, 1.0, -.50); BY = .742; bz = lambda x: float(edge(math.asin(min(1, (abs(x) / OW) ** (ON / 2))))[1]) - .245
def dash(M, low=False):
    X = np.linspace(-.700, .700, 71); y = lambda x: BY + .018 * (x / .7) ** 2; sc = [(.0, .0), (.012, .0095), (.04, .015), (.075, .013), (.105, .005), (.11, 0), (.10, -.007), (.06, -.013), (.02, -.010)]; M.loft([[(x, y(x) + b, bz(x) + a) for a, b in sc] for x in X], 'pearl', closed_v=True, kind='closed', caps=True); M.tube([(x, y(x) - .0005, bz(x) - .0012) for x in X[1:-1]], .0021, 'glow', 6)
    [M.tube(spl([(sg * .70, y(.7), bz(.7) + .05), (sg * .735, y(.7) + .02, bz(.7) + .05), (sg * .752, on_top(.752, .1) - .004, bz(.7) + .06)], 5), 1, 'pearl', sec=ell_(.045, .010)) for sg in (1, -1)]
    M.tube(spl([(0, BY - .004, bz(0) + .06), (0, BY - .10, bz(0) + .075), (0, .50, .40), (0, .42, .28)], 8), 1, 'pearl', sec=ell_(.055, .012)) # the spine grows out of the blade
    Z = np.linspace(-.86, .36, 40); tp = lambda z: .435 + .035 * float(ss(-.35, -.55, z)); w = lambda z: .074 - .012 * float(ss(.1, .36, z)); M.loft([[(sg * w(z) * a, tp(z) - b, z) for sg, a, b in ((1, .55, .19), (1, .8, .10), (1, 1, .018), (1, .96, .004), (1, .85, 0), (-1, .85, 0), (-1, .96, .004), (-1, 1, .018), (-1, .8, .10), (-1, .55, .19))] for z in Z], 'pearl', closed_v=True, kind='closed', caps=True); [M.tube([(sg * w(z) * .90, tp(z) + .0008, z) for z in Z[1:-1]], .0016, 'glow', 6) for sg in (1, -1)]
    if low: return
    M.loft([[(x * .054, tp(z) + .002 + .016 * (1 - abs(x) ** 4) * k, z) for x in np.linspace(-1, 1, 11)] for z, k in [(-.80, 0), (-.785, .7), (-.76, 1), (-.60, 1.05), (-.44, 1), (-.415, .7), (-.40, 0)]], 'pale', ref=(0, 9, 0)) # arm rest
    f = Frame((0, tp(-.1) + .001, -.10), (-1, 0, 0), (0, 0, 1), (0, 1, 0)); M.lathe([(.042, 0), (.042, .002), (.039, .003)], f, 'glow', 56); M.lathe([(.036, .001), (.036, .018), (.033, .023), (.028, .0235), (.0265, .021), (0, .021)], f, 'chrome', 56); M.lathe([(.0262, .0212), (.02, .0225), (0, .0228)], f, 'gloss', 40); M.lathe([(.014, .0230), (.0125, .0236), (.011, .0230)], f, 'glow', 32)
    f2 = f.sub(0, .125, 0); M.pad(rrect(.092, .110, .016), .004, f2, 'gloss', .0014); [M.pad(ell(.0085, n=20), .0004, f2.sub(x, y_, .004), 'icon', .0001) for x in (-.022, .022) for y_ in (-.032, 0, .032)]
    for sg, h in ((1, .0), (-1, .012)): g = Frame((HX + sg * .075, .40 + h, .60), (-1, 0, 0), (0, .88, .47), (0, .47, -.88)); M.pad(rrect(.062 if sg < 0 else .05, .10 if sg < 0 else .15, .014), .008, g, 'satin', .003); [M.pad(rrect(.034, .004, .0018, 3), .0012, g.sub(0, q, .008), 'dark', .0005) for q in (-.03, -.012, .006, .024)]; M.tube([g.at(0, 0, 0), (HX + sg * .075, .33, .74)], .008, 'satin', 10)
def cockpit(M, scr):
    for sg in (1, -1): # floor mats
        q = rrect(.44, .92, .07, 8); g = Frame((sg * HX, FL - .0145, .36), (1, 0, 0), (0, 0, 1), (0, 1, 0)); M.pad(q, .009, g, 'pale', .004); M.tube([g.at(x, y, .009) for x, y in inset(q, .012)], .0012, 'glow', 6, closed=True)
    seat(M, HX); seat(M, -HX); leaf(M, HX); leaf(M, -HX); saloon(M); dash(M)
    # one pane of glass floats above the blade and carries every display
    x0, x1, h = HX + .215, -.42, .134; yc = BY + .030 + h / 2; xm = (x0 + x1) / 2; at = lambda x, y, o=0.: np.array([x, yc + y, bz(0) + .055 - .055 * ((x - xm) / .27) ** 2 - o + y * .22]); XS = np.linspace(x0, x1, 46); O = lambda x: h / 2 * (1 - max(0, (abs(x - xm) - (x0 - x1) / 2 + .03) / .03) ** 3 * .35)
    M.sec = 'clr'; M.loft([[at(x, O(x) * k, 0) for k in np.linspace(-1, 1, 7)] for x in XS], 'smoke', ref=EYE); M.sec = 'cab'; [M.tube([at(x, sg * O(x)) for x in XS], .0014 if sg > 0 else .0018, 'glow' if sg > 0 else 'satin', 6) for sg in (1, -1)]; [M.tube([at(x, -h / 2 + .002, -.002), (x, BY + .010, bz(x) + .055)], .0045, 'satin', 10) for x in (HX - .10, HX + .10, -.06, -.26)]
    def add(xc, w, hh, **o): a, b = at(xc + w / 2, 0), at(xc - w / 2, 0); u = unit(b - a); v = unit(np.array([0, 1, .22])); v = unit(v - u * (v @ u)); n = np.cross(u, v); n = n if n[2] < 0 else -n; scr.append(dict(o=(a + b) / 2 + n * .0045, u=u, v=v, w=w, h=hh, add=1, **o))
    add(HX, .39, .118, k='cl'); add(-.02, .30, .118, k='ce', kind='nav'); add(-.30, .19, .118, k='ce', kind='g')
zed = lambda x: float(edge(math.asin(min(1, (abs(x) / OW) ** (ON / 2))), .965)[1]) # front edge of the opening at this x
def wave(x, t):
    """the dashboard is one flowing surface. t 0 where the windscreen meets the body, 1 at the lip in front of the driver, 2 deep in the footwell; it grows out of the doors and runs into the centre spine"""
    ax = abs(x); c = math.exp(-(x / .10) ** 2); zl = bz(x) + .012; zf = zed(x); yl = BY - .010 + .018 * (x / .7) ** 2
    if t <= 1: u = t; z = lerp(zf, zl, u); yt = on_top(x, zf) - .010; hump = .5 * (1 - math.cos(math.pi * u)); return np.array([x, lerp(yt, yl, hump) + .014 * math.sin(math.pi * u) * (1 - .6 * math.exp(-((ax - HX) / .16) ** 2)), z])
    u = t - 1; k = 1 - c; tp = 1 - .85 * float(ss(.56, .72, ax)); dp = tp * lerp(.10, .30, k); dn = tp * lerp(.235, .245 + .05 * math.exp(-((ax - HX) / .15) ** 2) * -1, k); a = u * math.pi * .5; back = .030 * math.sin(min(1, u * 5) * math.pi * .5) * (1 - u); return np.array([x, yl - .012 * math.sin(min(1, u * 6) * math.pi / 2) - dn * math.sin(a) ** 1.15 * u ** .35, zl - back + dp * (1 - math.cos(a)) ** .9 * u ** .4])
def vein(M, f, P, r=.0011, off=.0009, mat='glow', n=26):
    """a line of light laid on surface f(a, b) through control points P, thinning out to nothing"""
    Q = np.array(spl([(a, b, 0) for a, b in P], 7))[:, :2]; e = 1e-3; L = []
    for a, b in Q: p = f(a, b); nn = np.cross(f(a + e, b) - f(a - e, b), f(a, b + e) - f(a, b - e)); nn = unit(nn); nn = nn if nn @ (np.array(EYE) - p) > 0 else -nn; L.append(p + nn * off)
    t = np.linspace(0, 1, len(L)); M.tube(L, list(r * (.35 + .65 * np.sin(np.pi * np.clip(t * .86 + .12, 0, 1)))), mat, 6)
def saloon(M):
    # dashboard: white top, light blue inner face, light running through it like veins in a leaf
    X = np.r_[np.linspace(-.722, -.12, 44), np.linspace(-.12, .12, 15)[1:-1], np.linspace(.12, .722, 44)]; T1 = np.linspace(0, 1.06, 16); T2 = np.r_[np.linspace(1.06, 1.3, 7), np.linspace(1.3, 2, 12)[1:]]
    M.loft([[wave(x, t) for t in T1] for x in X], 'pearl', ref=EYE); M.loft([[wave(x, t) for t in T2] for x in X], 'pale', ref=EYE); M.tube([wave(x, 1.06) + [0, 0, -.0012] for x in X], .0019, 'glow', 6); Tb = np.linspace(0, 2, 18); M.loft([[wave(x, t) + [0, -.012 if t < 1.2 else 0, .010 * min(1, max(0, t - .6))] for t in Tb] for x in X], 'pearl', ref=(0, .3, 1.6))
    wall_ = lambda x, k: np.array([x, lerp(wave(x, 2)[1], FL - .012, k), lerp(wave(x, 2)[2], .925, k ** .7)]); XW = [x for x in X if abs(x) < .60]; M.loft([[wall_(x, k) for k in np.linspace(0, 1, 9)] for x in XW], 'pearl', ref=EYE); M.loft([[wall_(x, k) + [0, 0, .008] for k in np.linspace(0, 1, 9)] for x in XW], 'pearl', ref=(0, .5, 2.))
    for sg in (1, -1):
        for i, (xe, te, xm, tm) in enumerate(((.62, 1.16, .30, 1.30), (.66, 1.32, .33, 1.47), (.66, 1.50, .34, 1.63), (.60, 1.68, .33, 1.76))): vein(M, wave, [(sg * .055, 1.62 + .09 * i), (sg * .13, 1.42 + .10 * i), (sg * xm, tm), (sg * xe, te)])
        for i, x0 in enumerate((.12, .24, .47, .60)): vein(M, wave, [(sg * (x0 * .55 + .02), .10), (sg * x0 * .86, .35), (sg * x0, .66), (sg * (x0 + .01), .92)], .0009)
        # air comes out of one long slot, not from round vents
        M.tube([wave(sg * x, 1.115) + [0, 0, -.0015] for x in np.linspace(.13, .66, 40)], 1, 'dark', sec=ell_(.0042, .0016))
        # doors: a white shell that sweeps up to the arm rest, a soft panel above, one ribbon of light
        zs = np.linspace(-.93, .50, 60); wall = lambda z: min(xs(z, .60) - .055, edge(math.asin(1))[0] + .010) if abs(z - OC) < .55 else min(xs(z, .60) - .055, float(OW * max(1e-3, 1 - min(1, abs(z - OC) / OL) ** ON) ** (1 / ON)) + .012)
        def door(z, v): # v 0 at the rim, 1 at the sill
            w = wall(z); arm = .085 * float(ss(-.80, -.42, z) * (1 - ss(.02, .34, z))); yt = on_top(max(.05, w - .012), z) - .012; yb = .405; y = lerp(yt, yb, v); return np.array([sg * (w - .004 - .020 * v - arm * math.exp(-((v - .52) / .13) ** 2) * (1 if v < .52 else 1.) - .012 * math.sin(math.pi * v)), y, z])
        V1 = np.linspace(0, .40, 9); V2 = np.linspace(.40, 1, 20); M.sec = 'clr'; M.loft([[door(z, v) for v in np.linspace(0, 1, 26)] for z in zs], 'clear', ref=(0, .9, -.2)); M.sec = 'cab' # crystal door shell: the light in it is seen from inside and outside
        M.loft([[door(z, v) - [sg * o, 0, 0] for v, o in ((.42, .001), (.44, .011), (.50, .015), (.57, .012), (.60, .001))] for z in np.linspace(-.66, .20, 40)], 'pearl', ref=(0, .9, -.2)); M.loft([[door(z, v) + [sg * o, 0, 0] for v, o in ((.42, -.001), (.50, .002), (.60, -.001))] for z in np.linspace(-.66, .20, 40)], 'pearl', ref=(sg * 3, .6, -.2));  M.tube([door(z, .40) - [sg * .0016, 0, 0] for z in zs[1:-1]], .0017, 'glow', 6)
        for i in range(5): vein(M, door, [(-.86 + .05 * i, .90 - .02 * i), (-.60 + .07 * i, .80 - .055 * i), (-.25 + .09 * i, .74 - .05 * i), (.12 + .07 * i, .80 - .075 * i)], .0009)
        h = [door(z, .30) - [sg * .010, 0, 0] for z in np.linspace(-.12, .10, 16)]; M.tube(h, 1, 'chrome', sec=ell_(.0065, .0035)) # door pull
    # the spine carries light up into the blade
    for sg in (1, -1): M.tube(spl([(sg * .030, .438, .34), (sg * .032, .470, .40), (sg * .030, .52, .435)], 8), .0013, 'glow', 6)
def leaf(M, x0):
    """veins of light in the back rest and the cushion"""
    for zc, y0, y1, lean in ((-.51, .60, .98, .26),):
        for i in range(5):
            y = lerp(.60, .92, i / 4); zz = lambda y: float(np.interp(y, [.468, .56, .70, .86, 1.0], [-.51, -.575, -.615, -.665, -.715])) + .034; w = .125 * (1 - .10 * i)
            for sg in (1, -1): M.tube(spl([(x0 + sg * .004, y, zz(y)), (x0 + sg * w * .5, y + .030, zz(y + .03) + .001), (x0 + sg * w, y + .072, zz(y + .072) - .002)], 6), [.0012 * (1 - .6 * t) for t in np.linspace(0, 1, 13)], 'glow', 6)
def steer(M, scr):
    """two slim grips held by one bar of crystal"""
    f = cab.W_(); M.sec = 'steer'
    for sg in (1, -1):
        G = np.array(spl([(.100, .104), (.140, .096), (.168, .062), (.178, .008), (.170, -.052), (.143, -.090), (.104, -.100)], 8)); n = len(G); t = np.linspace(0, 1, n); T = np.gradient(G, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.stack([T[:, 1], -T[:, 0]], 1); N *= np.sign((N * G).sum(1))[:, None]; e = np.minimum(1, np.sin(np.pi * np.clip(np.minimum(t, 1 - t) * 11, 0, .5)) + .04); r = (.0135 + .0035 * np.exp(-((t - .5) / .28) ** 2)) * e; c = lambda i, a, k=1.: f.at(*(G[i] * [sg, 1] + N[i] * [sg, 1] * r[i] * k * math.cos(a)), r[i] * 1.12 * k * math.sin(a))
        M.loft([[c(i, a) for a in np.linspace(0, 2 * math.pi, 22, endpoint=False)] for i in range(n)], 'pale', closed_v=True, kind='closed', caps=True); I = range(int(n * .10), int(n * .90)); B = np.linspace(-1.05, 1.05, 11); en = lambda i: 1 + .16 * min(1, (i - n * .10) / 3, (n * .90 - i) / 3); M.loft([[c(i, a, en(i)) for a in B] + [c(i, a, .9) for a in B[::-1]] for i in I], 'pearl', closed_v=True, kind='closed', caps=True); M.tube([c(i, 1.22, 1.035) for i in I], .0013, 'glow', 6)
        for y in (.0205, -.0205): M.tube([f.at(sg * .135, y, -.002), f.at(sg * .164, y * 1.06, 0)], 1, 'satin', sec=ell_(.0058, .0052)) # collars
        p = f.sub(sg * .108, 0, .0062); M.lathe([(.0165, 0), (.0165, .0010), (.0150, .0016)], p, 'glow', 40); M.lathe([(.0148, .0008), (.0130, .0022), (0, .0012)], p, 'gloss', 40); M.lathe([(.0062, .0014), (.0056, .0022), (.0046, .0022), (.0040, .0014)], p, 'glow', 32)
    P = rpoly([(-.150, .031), (.150, .031), (.156, 0), (.150, -.031), (-.150, -.031), (-.156, 0)], .014, 6); M.sec = 'sclr'; M.pad(P, .012, f.sub(0, 0, -.006), 'clear', .0025); M.sec = 'steer'; M.tube([f.at(x, y, .0) for x, y in P], .0012, 'glow', 6, closed=True)
    H = rrect(.134, .066, .026, 9); M.pad(H, .020, f.sub(0, 0, -.012), 'pearl', .004); M.pad(inset(H, .0045), .0016, f.sub(0, 0, .0075), 'gloss', .0008); M.lathe([(.024, -.05), (.024, -.012), (0, -.012)], f, 'satin', 32); scr.append(dict(k='wh', o=f.at(0, 0, .0096), u=f.u, v=f.v, w=.118, h=.052, st=1))
PAL = dict(pearl=([.50, .56, .62], .2, 0, 0, 0), pale=([.27, .43, .56], .58, 0, 0, 20), glow=([.30, .74, 1.], .4, 0, 12, 0), satin=([.36, .40, .44], .26, 1, 0, 0), chrome=([.79, .81, .83], .07, 1, 0, 0), gloss=([.008, .011, .015], .07, 0, 0, 0), dark=([.02, .022, .025], .8, 0, 0, 0), icon=([.45, .75, .95], .5, 0, 8, 0), mirror=([.6, .63, .66], .03, 1, 0, 14), clear=([.60, .84, 1.], .05, 0, 0, 30), smoke=([.016, .030, .045], .07, 0, 0, 31))
def cat(L, code):
    P, N, m, F, k = [], [], [], [], 0
    for V, n, f, mt in L: P.append(V); N.append(n); m.append(np.full(len(V), code[mt])); F.append(np.asarray(f) + k); k += len(V)
    P, N, m, F = np.vstack(P), np.vstack(N), np.concatenate(m).astype(float), np.vstack(F); fst, F, _ = emit.weld(P, N, np.zeros((len(P), 2)), F, m[:, None] * 10); u, r = np.unique(F, return_inverse=True); i = fst[u]; return [P[i], N[i], m[i], r.reshape(-1, 3)]
def main(raw, cabf):
    M = Mesh(EYE); S = shell(M); M.sec = 'base'; platform(M); trim(M); M.sec = 'mir0'; mirrors(M); scr = []; M.sec = 'cab'; cockpit(M, scr)
    # rear-view mirror floating on the free edge of the screen
    W = screen(); tp = W[-1][45]; o = tp + [0, -.040, -.045]; M.sec = 'cab'; n = unit(unit(np.array(EYE) - o) + np.array([0, .02, -1])); nr = n; n = unit(n * [.3, 1, 1]); u = unit(np.cross((0, 1, 0), n)); f = Frame(o, u, np.cross(n, u), n); E_ = ell(.108, .026, 48, 3.4); M.loft([[f.at(x * k, y * k, -d) for x, y in E_] for k, d in ((1, 0), (1, .005), (.95, .013), (.75, .019), (.1, .022))], 'pearl', closed_v=True, ref=o + [0, 0, 1.]); M.pad(ell(.106, .024, 48, 3.4), .0014, f, 'mirror', .0005); M.tube([f.at(0, .008, -.02), tuple(tp + [0, -.012, -.004])], .006, 'pearl', 12)
    wp = np.array([HX, .722, .085]); tilt = .34; M.tube([wp + [0, -.012, .035], (HX, BY - .006, bz(HX) + .05)], [.021, .017], 'satin', 24); steer(M, scr)
    # raw body
    H = {'meta': {'exh': [], 'pl': [.5, .1], 'tw': SP['tw'], 'wheelPos': list(wp), 'eye': list(EYE)}, 'secs': []}; bp = cat(M.S['base'], CODE); g = S['pearl']; k = len(bp[0]); bp = [np.vstack([bp[0], g[0]]), np.vstack([bp[1], g[1]]), np.r_[bp[2], np.full(len(g[0]), CODE['pearl'])], np.vstack([bp[3], g[3] + k])]; C = cat(M.S['cab'], CODE_C := {q: i for i, q in enumerate(PAL)})
    soup = (np.vstack([bp[0], C[0]]), np.vstack([bp[3], C[3] + len(bp[0])])); ao = lambda q, s, r=22, d=.8, gr=True: np.clip(emit.ao(q[0], q[1], *s, r, d, gr), 0, 1); wt = lambda q, a: [q[0], q[1], np.column_stack([q[2], a]), q[3]]
    # light also comes through the glass, so nothing under it goes black
    lift = lambda a: .30 + .70 * a; p = S['paint']; p[2][:, 1] = 1; wn = W.reshape(-1, 3); GL = Mesh(EYE); GL.sec = 'g'; GL.loft(W, 'pane', ref=EYE); gl = cat(GL.S['g'], CODE); GE = Mesh(EYE); GE.sec = 'g'; GE.tube([q for q in W[-1][1:-1]], .0021, 'pearl', 6); ge = cat(GE.S['g'], CODE); k = len(bp[0]); a = lift(ao(bp, soup)); bp = [np.vstack([bp[0], ge[0]]), np.vstack([bp[1], ge[1]]), np.r_[bp[2], ge[2]], np.vstack([bp[3], ge[3] + k])]; a = np.r_[a, np.ones(len(ge[0]))]
    H['secs'].append({'n': 'base', 'g': {'paint': p, 'parts': wt(bp, a), 'glass': wt(gl, np.ones(len(gl[0])))}}); m0 = cat(M.S['mir0'], CODE); H['secs'].append({'n': 'mir0', 'g': {'parts': wt(m0, lift(ao(m0, (m0[0], m0[3]), 14)))}})
    LO = Mesh(EYE); LO.sec = 'l'; seat(LO, HX); seat(LO, -HX); dash(LO, True); ST = Mesh(EYE); steer(ST, []); c, s = math.cos(tilt), math.sin(tilt); RX = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]); LO.S['l'] += [(V @ RX.T + wp, N @ RX.T, F, m) for V, N, F, m in ST.S['steer']]; lo = cat(LO.S['l'], CODE); H['secs'].append({'n': 'low', 'g': {'parts': wt(lo, lift(ao(lo, soup, 14)))}}); write(H, raw)
    # cabin
    J = lambda v: np.round(np.asarray(v, float), 5).tolist(); st = cat(M.S['steer'], CODE_C); sec_ = [{'n': 'cab', 'g': {'parts': wt(C, lift(ao(C, soup, 24, .8, False)))}}, {'n': 'steer', 'g': {'parts': wt(st, lift(ao(st, (st[0], st[3]), 14, .16, False)))}}]
    for n_ in ('clr', 'sclr'): q = cat(M.S[n_], CODE_C); sec_.append({'n': n_, 'g': {'parts': wt(q, np.ones(len(q[0])))}})
    meta = dict(eye=list(EYE), wheelPos=J(wp), tilt=tilt, scr=[{k: (J(v) if isinstance(v, np.ndarray) else v) for k, v in q.items()} for q in scr], dials=[], mats=[list(v) for v in PAL.values()], clear=1, cl='holo', k=0x6cc8ff, sued=0, face=None, top=None, thin=0, led=0, race=0, mirror=[J(o), J(nr)]); write({'meta': meta, 'secs': sec_}, cabf)
    for h in (H, {'secs': sec_}): print([(s_['n'], {k: len(v[3]) for k, v in s_['g'].items()}) for s_ in h['secs']])
if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
