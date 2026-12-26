"""Open-wheel car: lofted tub, sidepods and engine cover, wings, halo, pushrod suspension, driver."""
import math, numpy as np
from mathutils import Matrix, Vector
import carkit as ck
from carkit import lathe, tube, rbox, new_object
from shapes import pchip
import emit
from dress import foil
def pc(xs, ys, x): f = pchip(list(zip(map(float, xs), map(float, ys)))); return np.array([float(f(v)) for v in x])
def loft(M, name, K, mat, n=70, seg=52, cut=None, cx=None):
    """K rows: z forward, half width, half height, centre y, squareness, [centre x], [top pinch]"""
    K = sorted(K); z = [k[0] for k in K]; t = np.linspace(z[0], z[-1], n); w, h, y, e = [pc(z, [k[i] for k in K], t) for i in (1, 2, 3, 4)]; x0 = pc(z, [k[5] if len(k) > 5 else 0 for k in K], t); pi = pc(z, [k[6] if len(k) > 6 else 0 for k in K], t); V = []; F = []
    for i in range(n):
        for j in range(seg):
            a = j / seg * 2 * math.pi; c, s = math.cos(a), math.sin(a); X = math.copysign(abs(c) ** e[i], c) * w[i]; Y = math.copysign(abs(s) ** e[i], s) * h[i]; X *= 1 - pi[i] * max(0, Y / h[i]); V.append((x0[i] + X, -t[i], y[i] + Y))
    for i in range(n - 1):
        for j in range(seg):
            q = (i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j)
            if cut and cut(*[sum(V[k][m] for k in q) / 4 for m in range(3)]): continue
            F.append(q)
    F += [tuple(range(seg)), tuple(range((n - 1) * seg, n * seg))[::-1]]; o = new_object(name, V, F, M[mat], fix_winding=cut is None); return o
def build(car):
    S = car['shape']; M = emit.materials(); O = []; ax = S['wb'] / 2; wr = S['wr']; hw = S['W'] / 2
    T = lambda pts, r, m='carbon', n=8: O.append(tube('t', pts, r, M[m], n)); I4 = Matrix.Identity(4)
    def B(c, s, m='carbon', bev=.004, rot=None, seg=2):
        o = rbox('b', (0, 0, 0), s, M[m], min(bev, min(s) * .45), seg); q = Matrix.Translation(c); o.matrix_world = q @ rot if rot is not None else q; O.append(o)
    RX = lambda a: Matrix.Rotation(a, 4, 'X')
    # tub and nose, open over the cockpit
    O.append(loft(M, 'tub', [(2.62, .055, .04, .25, .8), (2.4, .1, .06, .3, .75), (2.0, .14, .095, .385, .66), (1.5, .19, .14, .47, .56), (1.0, .25, .185, .505, .5), (.6, .3, .21, .5, .46), (.2, .335, .215, .49, .44), (-.4, .34, .22, .48, .44), (-.9, .28, .22, .46, .55)], 'paint', 110, 60, lambda x, y, z: z > .52 and (x / .215) ** 2 + ((y + .02) / .43) ** 2 < 1))
    # cockpit well, seat, dash
    V = []; F = []; n = 40
    for i, (k, z) in enumerate([(1.02, .7), (1., .6), (.94, .4), (.8, .3)]):
        for j in range(n): a = j / n * 2 * math.pi; V.append((.215 * k * math.cos(a), -.02 + .43 * k * math.sin(a), z))
    for i in range(3):
        for j in range(n): q = (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j); F += [q, q[::-1]]
    F.append(tuple(range(3 * n, 4 * n))); O.append(new_object('well', V, F, M['dark'], fix_winding=False)); T([(.235 * math.cos(a), -.02 + .45 * math.sin(a), .665 + .03 * math.sin(a) ** 2) for a in np.linspace(-.6, math.pi + .6, 40)], .024, 'cloth', 10)
    # airbox and engine cover down to the gearbox
    O.append(loft(M, 'cover', [(-.36, .1, .13, .82, .8), (-.45, .115, .15, .8, .75), (-.7, .15, .24, .69, .72, 0, .35), (-1.1, .19, .27, .57, .75, 0, .5), (-1.6, .16, .23, .48, .75, 0, .5), (-2.05, .1, .14, .42, .8, 0, .3), (-2.35, .06, .07, .38, .85)], 'paint', 70, 48)); O.append(loft(M, 'inlet', [(-.33, .09, .118, .82, .8), (-.352, .09, .118, .82, .8)], 'dark', 3, 40)); B((0, 1.62, .73), (.012, 1.0, .2), 'paint', .005, RX(-.16))
    # sidepods: high mouth, deep undercut, waisted tail
    for s in (1, -1):
        O.append(loft(M, 'pod', [(.42, .19, .13, .53, .42, s * .5), (.25, .215, .15, .51, .42, s * .515), (-.1, .24, .175, .475, .46, s * .515), (-.6, .22, .18, .41, .55, s * .46), (-1.1, .17, .15, .33, .65, s * .36), (-1.6, .1, .1, .26, .75, s * .24), (-1.95, .05, .06, .22, .8, s * .16)], 'paint', 70, 48)); O.append(loft(M, 'mouth', [(.434, .165, .1, .535, .42, s * .5), (.41, .165, .1, .535, .42, s * .5)], 'dark', 3, 44)); T([(s * .5 + .178 * math.copysign(abs(math.cos(a)) ** .42, math.cos(a)), -.43, .535 + .112 * math.copysign(abs(math.sin(a)) ** .42, math.sin(a))) for a in np.linspace(0, 2 * math.pi, 49)], .009, 'carbon', 6)
        for k in range(5): B((s * .5, .55 + k * .11, .652 - k * .02 - k * k * .002), (.2, .035, .006), 'dark', .002, RX(-.35))
        # mirrors, halo legs, floor edge, turning vanes
        T([(s * .29, -.42, .62), (s * .43, -.44, .74)], .008); o = loft(M, 'mir', [(.4, .02, .014, .745, .8, s * .5), (.43, .085, .036, .75, .6, s * .5), (.5, .07, .03, .75, .7, s * .5), (.55, .01, .008, .75, .8, s * .5)], 'paint', 14, 24); O.append(o); B((s * .5, -.392, .748), (.14, .004, .052), 'mirror', .002); T(ck.spline([(s * .0, -.62, .8), (s * .14, -.5, .845), (s * .25, -.18, .87), (s * .28, .14, .85), (s * .27, .34, .76), (s * .26, .42, .66)], 8), .027, 'carbon', 12)
        B((s * .86, .0, .1), (.02, 1.3, .07), 'carbon', .005); [B((s * (.62 + .05 * i), -.92 + i * .05, .22 - i * .02), (.006, .34, .2 - i * .03), 'carbon', .002, Matrix.Rotation(-s * (.15 + .1 * i), 4, 'Z')) for i in range(4)]
        # suspension and brake ducts
        for z0, y0, x0, f in ((ax, wr, .17, 1), (-ax, wr, .13, 0)):
            for dy, h0, h1, r in ((.36, .12, .09, .013), (-.26, .12, .09, .013), (.26, -.06, -.12, .013), (-.34, -.06, -.12, .013), (.02, -.1, .08, .011), (-.12, .0, -.02, .01)):
                T([(s * x0, -(z0 + dy), y0 + h0), (s * .66, -(z0 + dy * .1), y0 + h1)], r, 'carbon', 8)
            O.append(lathe('hub', [(0, -.08), (.1, -.07), (.135, -.02), (.135, .05), (0, .06)], M['carbon'], 28, (s * .69, -z0, y0), (1, 0, 0)))
        # wing ends
        B((s * .975, -2.52, .19), (.012, .46, .2), 'paint', .004, Matrix.Rotation(s * .06, 4, 'Z')); B((s * .49, 2.36, .73), (.014, .46, .42), 'paint', .005); B((s * .49, 2.4, .42), (.012, .3, .24), 'carbon', .004); B((s * .487, 2.6, .66), (.02, .02, .22), 'tail', .004); T([(s * .055, 2.25, .42), (s * .06, 2.36, .72)], .014)
    # front wing: four stacked elements that droop to the ends
    for i, (y0, z0, ch, a) in enumerate([(-2.62, .12, .3, -.05), (-2.42, .165, .16, -.24), (-2.3, .205, .14, -.38), (-2.19, .25, .12, -.5)]): O.append(foil(M, .97, ch, lambda t, z0=z0, i=i: z0 + (.05 - .02 * i) * (1 - min(1, abs(t) / .3)) ** 2 + .015 * abs(t), y0, -a, 'carbon' if i in (0, 2) else 'paint', .1, .06, 30, -.09))
    for s in (1, -1): T([(s * .05, -2.46, .26), (s * .07, -2.6, .16)], .013)
    # rear wing, beam wing, gearbox, floor, diffuser
    O.append(foil(M, .49, .34, lambda t: .84, 2.28, .2, 'paint', .13, .08, 20)); O.append(foil(M, .49, .16, lambda t: .945, 2.52, .62, 'paint', .1, .06, 20)); O.append(foil(M, .47, .16, lambda t: .46, 2.36, .35, 'carbon', .1, .06, 16)); B((0, 1.95, .33), (.18, .75, .2), 'engine', .03); B((0, 2.42, .35), (.09, .06, .16), 'gloss', .01); B((0, 2.453, .37), (.06, .008, .1), 'brake', .002)
    fl = [(-1.05, .32), (-.75, .72), (.2, .86), (1.0, .82), (1.25, .56), (2.1, .5)]; V = []; F = []
    for z in (.055, .085): V += [(x, y, z) for y, x in fl] + [(-x, y, z) for y, x in fl[::-1]]
    m = 12; F = [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(j, (j + 1) % m, m + (j + 1) % m, m + j) for j in range(m)]; O.append(new_object('floor', V, F, M['carbon'], smooth=False)); [B((x, 2.18, .16), (.008, .62, .16), 'carbon', .002, RX(.22)) for x in (-.42, -.25, -.08, .08, .25, .42)]; B((0, 2.18, .22), (.98, .62, .012), 'carbon', .003, RX(.3))
    # halo hoop, front pillar
    T([(0, -.62, .8), (0, -.72, .68), (0, -.8, .58)], .02, 'carbon', 10); T([(-.02, -.62, .802), (.02, -.62, .802)], .03, 'carbon', 10)
    # driver
    O.append(lathe('helmet', [(0, -.13), (.08, -.125), (.118, -.08), (.13, 0), (.122, .06), (.09, .112), (.045, .134), (0, .138)], M['white'], 36, (0, .1, .73), (0, 0, 1))); O.append(lathe('band', [(.1315, -.012), (.1325, 0), (.1305, .02)], M['red'], 36, (0, .1, .7), (0, 0, 1)))
    V = []; F = []; n = 20
    for a in np.linspace(-1.15, 1.15, n):
        for z, r in ((-.02, .133), (.01, .135), (.045, .13)): V.append((r * math.sin(a), .1 - r * math.cos(a), .745 + z))
    F = [(i * 3 + j, (i + 1) * 3 + j, (i + 1) * 3 + j + 1, i * 3 + j + 1) for i in range(n - 1) for j in range(2)]; O.append(new_object('visor', V, F + [f[::-1] for f in F], M['gloss'], fix_winding=False)); B((0, .1, .55), (.36, .22, .16), 'cloth', .06, None, 3)
    B((0, -.3, .625), (.26, .03, .13), 'carbon', .012); [B((s * .14, -.29, .625), (.045, .05, .13), 'leather', .018, None, 3) for s in (1, -1)]; B((0, -.283, .64), (.1, .004, .055), 'gauge', .001)
    # camera pod, rain light, pitot
    B((0, .42, .985), (.14, .09, .03), 'gloss', .01); T([(0, -1.2, .7), (0, -1.2, .77), (0, -1.26, .775)], .004, 'satin', 6)
    O = [o for i, o in enumerate(O) if o is not None and o not in O[:i]]
    return {'O': O, 'opt': {}, 'meta': {'exh': [[0, .46, -2.44]], 'pl': [-9, .1], 'wheelPos': [0, .6, .3], 'gauge': {'x': 0, 'y': .64, 'z': .285}, 'eye': [0, .79, .02]}, 'car': car}
