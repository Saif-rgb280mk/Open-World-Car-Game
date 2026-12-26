"""Ten sculpted rim designs + the donor rim and caliper, normalised: rim lip radius 1, half width 1 (x = outboard)."""
import sys, os, math, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, emit, json, struct; from mathutils import Vector, Matrix; import carkit as ck; from carkit import lathe, new_object, tube
bpy.ops.wm.read_factory_settings(use_empty=True); M = emit.materials(); lerp = lambda a, b, t: a + (b - a) * t; X = (1, 0, 0); O0 = (0, 0, 0)
def spoke(a0, wf, xf, tf, r0=.16, r1=.93, skew=lambda u: 0, n=9, e=.016, pocket=0):
    V, Ff, Fs = [], [], []
    for i in range(n + 1):
        u = i / n; r = lerp(r0, r1, u); a = a0 + skew(u); w, f, t = wf(u), xf(u), tf(u); c, s = math.cos(a), math.sin(a); P = [(-w * 1.12, f - t), (-w, f - e * 1.2), (-w + e, f), (-w * .45, f - pocket * math.sin(math.pi * u) ** .5), (w * .45, f - pocket * math.sin(math.pi * u) ** .5), (w - e, f), (w, f - e * 1.2), (w * 1.12, f - t)]
        V += [(x, r * s + p * c, r * c - p * s) for p, x in P]
    m = 8
    for i in range(n):
        for j in range(m):
            q = (i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m); (Ff if j in (1, 2, 3, 4, 5) else Fs).append(q[::-1])
    return V, Ff, Fs
def rim(design):
    O = []; deep = design == 5; bead = design == 6; lip = .55 if deep else .82
    O.append(lathe('barrel', [(1.0, -.98), (1.035, -1.0), (1.035, -.95), (.985, -.9), (.95, -.7), (.9, -.45), (.9, .3 if not deep else -.1), (.93, lip * .72), (.955, lip), (.975, .9), (1.0, .935), (1.032, .95), (1.04, .985), (1.02, 1.0), (.995, .985)], M['rim2'], 72, O0, X))
    O.append(lathe('lip', [(.952, lip - .02), (.968, .9), (.992, .94), (1.018, .957), (1.034, .985), (1.02, 1.004), (.998, .99)], M['rim1'], 72, O0, X))
    face = (.12 if deep else .3 if bead else .74); hubx = face - (.08 if deep else .12 if bead else .42); con = lambda p: (lambda u: lerp(hubx, face, u ** p)); fl = lambda w0, w1, a=.5: (lambda u: lerp(w0, w1, u) * (1 + a * max(0, (u - .8) / .2) ** 2 + .35 * max(0, (.2 - u) / .2) ** 2)); acc = []
    def many(n, *a, **k):
        for i in range(n): acc.append(spoke(i / n * 2 * math.pi, *a, **k))
    th = lambda a, b: (lambda u: lerp(a, b, u))
    if design == 0: many(5, fl(.135, .105, .9), con(1.4), th(.3, .3), pocket=.05)
    elif design == 1: many(10, fl(.052, .04, .8), con(1.5), th(.26, .3), e=.011)
    elif design == 2:
        for sg in (1, -1): many(10, fl(.03, .024, .6), con(1.6), th(.2, .2), skew=lambda u, sg=sg: sg * .42 * u, e=.008)
    elif design == 3:
        for sg in (1, -1): many(5, fl(.048, .044, .7), con(1.4), th(.28, .3), skew=lambda u, sg=sg: sg * (.17 - .02 * u), e=.012)
    elif design == 4: many(15, fl(.034, .05, .4), con(1.2), th(.22, .3), skew=lambda u: .55 * u ** 1.5, e=.009)
    elif design == 5: many(6, fl(.115, .1, .7), con(1.2), th(.24, .24), r1=.9, pocket=.04)
    elif design == 6: many(8, fl(.09, .105, .8), con(1.1), th(.34, .34), r1=.92, pocket=.06)
    elif design == 7:
        O.append(lathe('cover', [(.2, face - .02), (.5, face + .03), (.8, face + .0), (.9, face - .06), (.94, face - .14)], M['rim1'], 72, O0, X)); many(9, lambda u: .035, lambda u: face + .05 - .05 * abs(u - .5), th(.1, .1), r0=.5, r1=.9, e=.008)
    elif design == 8:
        for k in range(48): a = k / 48 * 2 * math.pi; s = 1 if k % 2 else -1; q = k % 4 < 2; x0, x1 = (hubx + .3, .2) if q else (hubx - .35, .6); O.append(tube('w', [(x0, .16 * math.sin(a), .16 * math.cos(a)), (x1, .92 * math.sin(a + s * .32), .92 * math.cos(a + s * .32))], .0085, M['chrome'], 6))
        O.append(lathe('hub', [(0, hubx + .5), (.1, hubx + .46), (.15, hubx + .3), (.17, hubx - .3), (.12, hubx - .4)], M['chrome'], 36, O0, X)); [O.append(ck.rbox('ear', (0, 0, 0), (.08, .05, .4), M['chrome'], .02, 2)) for _ in ()]
    else:
        many(5, fl(.075, .06, 0), con(1.2), th(.3, .28), r1=.6, pocket=.02)
        for sg in (1, -1): many(5, fl(.036, .036, .8), lambda u: lerp(con(1.2)(.52), face, u), th(.26, .3), r0=.5, skew=lambda u, sg=sg: sg * (.03 + .27 * u), e=.011)
    for V, Ff, Fs in acc: O.append(new_object('sf', V, Ff, M['rim1'], fix_winding=False)); O.append(new_object('ss', V, Fs, M['rim2'], fix_winding=False))
    if design != 8:
        O.append(lathe('hubd', [(.12, hubx + .02), (.2, hubx + .012), (.24, hubx - .03), (.25, hubx - .35)], M['rim1' if design not in (5, 6) else 'rim2'], 48, O0, X)); cl = design == 9
        if cl: O.append(lathe('cl', [(0, hubx + .16), (.075, hubx + .15), (.1, hubx + .1), (.105, hubx)], M['red'], 6, O0, X)); O.append(lathe('cl2', [(0, hubx + .2), (.05, hubx + .19), (.055, hubx + .1)], M['satin'], 28, O0, X))
        else:
            O.append(lathe('cap', [(0, hubx + .075), (.075, hubx + .07), (.095, hubx + .045), (.1, hubx - .02)], M['gloss'], 36, O0, X)); O.append(lathe('capr', [(.062, hubx + .0745), (.07, hubx + .08), (.078, hubx + .071)], M['chrome'], 36, O0, X))
            for i in range(5 if design != 6 else 6): a = (i + .5) / (5 if design != 6 else 6) * 2 * math.pi; O.append(lathe('nut', [(0, hubx + .07), (.02, hubx + .068), (.026, hubx + .045), (.028, hubx - .02)], M['chrome'], 6, (0, .165 * math.sin(a), .165 * math.cos(a)), X))
    if bead:
        O.append(lathe('ring', [(.9, .9), (.905, 1.03), (.93, 1.06), (1.04, 1.06), (1.065, 1.02), (1.065, .95)], M['gloss'], 72, O0, X))
        for i in range(24): a = i / 24 * 2 * math.pi; O.append(lathe('bb', [(0, 1.1), (.014, 1.098), (.02, 1.075), (.02, 1.05)], M['chrome'], 6, (0, .985 * math.sin(a), .985 * math.cos(a)), X))
    a = 1.1; O.append(tube('valve', [(lip + .02, .93 * math.sin(a), .93 * math.cos(a)), (lip + .12, .9 * math.sin(a), .9 * math.cos(a))], .011, M['satin'], 8)); return O
import dress
def donor(n, C, r, w, mp, rot=0):
    c = dict(O=[], M=M); T = Matrix.Rotation(rot, 4, 'X') @ Matrix.Diagonal((1 / w, 1 / r, 1 / r, 1)) @ Matrix.Translation(-Vector(C)); dress.put(c, n, T, None, mp); return c['O']
head = {'meta': {}, 'secs': []}; blobs = []; emit.ao.__defaults__ = (26, .5, False)
for d in range(10): t = emit.section('rim%d' % d, rim(d), None, head, blobs, 18); print(d, t[0])
print('donor', emit.section('rim10', donor('rim', (.99, 1.314, .384), .303, .14, {}), None, head, blobs, 18)[0], emit.section('caliper', donor('caliper', (1.0285, 1.313, .384), .202, 1, {}), None, head, blobs, 18)[0])
c = dict(O=[], M=M); dress.put(c, 'steer', Matrix.Rotation(-math.atan2(.13, .28), 4, 'X') @ Matrix.Translation((0, .935, -.65)), lambda p: p[:, 1] > -1.22, {}); print('steer', emit.section('steer', c['O'], None, head, blobs, 18)[0], [tuple(round(v, 2) for v in o.dimensions) for o in c['O']])
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(sys.argv[1], 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs))
