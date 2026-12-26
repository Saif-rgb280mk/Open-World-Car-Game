"""Futuristic wheel for the see-through concept, added to wheels.raw as rim11 (lip radius 1, half width 1, x = outboard).
python tools/blender/halowheel.py wheels_in.raw wheels_out.raw"""
import sys, os, math, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cab; from mk import *; import emit; from open import read, write
CODE = {r[0]: i for i, r in enumerate(json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/cars/mats.js')).read().split('=', 1)[1].strip().rstrip(';')))}
M = Mesh((9, 0, 0)); M.sec = 'w'; F = Frame((0, 0, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0)); P = lambda r, a, x: np.array([x, r * math.sin(a), r * math.cos(a)])
M.lathe([(1.0, -.98), (1.035, -1.), (1.035, -.95), (.985, -.9), (.95, -.7), (.9, -.45), (.9, .3), (.925, .6), (.94, .8), (.955, .88), (.975, .93), (1., .95), (1.03, .965), (1.035, .99), (1.015, 1.0), (.99, .99)], F, 'rim2', 96)
M.lathe([(.895, .70), (.93, .82), (.952, .90), (.985, .95), (1.012, .968), (1.032, .99), (1.02, 1.006), (.99, .996), (.955, .965), (.925, .90)], F, 'rim1', 96)
M.lathe([(.893, .715), (.899, .748), (.914, .765), (.921, .745)], F, 'gauge', 96)  # light ring inside the lip
N = 9; x = lambda u: .40 + .40 * u ** .8 - .10 * u ** 6
for i in range(N):
    a0 = i / N * 2 * math.pi; sw = lambda u: a0 + .62 * u ** 1.35; U = np.linspace(0, 1, 20); R = .2 + .715 * U
    for off, wd, mt in ((0, 1., 'rim1'), (.21, .62, 'gloss')):  # broad turned blade with a dark fin beside it
        G = []
        for u, r in zip(U, R):
            a = sw(u) + off * (.55 + .45 * u); w = wd * (.062 + .055 * math.sin(math.pi * min(1, u * 1.04)) ** 1.2) / r ** .35; tw = .34 - .16 * u; X_ = x(u) - (.10 if off else 0); q = [(-1, 0), (-.93, .016), (-.3, .034), (.45, .03), (.95, .008), (1, -.012), (.85, -.05), (0, -.085), (-.9, -.04)]
            G.append([P(r, a, 0) + np.array([0, math.cos(a), -math.sin(a)]) * (w * s * math.cos(tw)) + np.array([X_ + h + w * s * math.sin(tw) * .9, 0, 0]) for s, h in q])
        M.loft(np.array(G), mt, closed_v=True, kind='closed', caps=True)
        if not off: M.tube([(g[1] * .55 + g[2] * .45) + [.004, 0, 0] for g in np.array(G)[2:-1]], .0085, 'gauge', 6)
M.lathe([(.30, .30), (.30, .40), (.285, .435), (.25, .455), (.20, .46), (.17, .455)], F, 'rim1', 72); M.lathe([(.172, .452), (.166, .468), (.152, .474), (.140, .466)], F, 'gauge', 72)
M.lathe([(.142, .455), (.138, .50), (.12, .525), (.06, .54), (0, .542)], F, 'gloss', 64); M.lathe([(.075, .536), (.070, .546), (.062, .546), (.058, .538)], F, 'chrome', 48)
[M.lathe([(.017, .44), (.017, .475), (.012, .482), (0, .482)], Frame(P(.235, k / 5 * 2 * math.pi, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0)), 'chrome', 12) for k in range(5)]
L = M.S['w']; V = np.vstack([l[0] for l in L]); Nn = np.vstack([l[1] for l in L]); m = np.concatenate([np.full(len(l[0]), CODE[l[3]]) for l in L]); k = 0; Fc = []
for l in L: Fc.append(np.asarray(l[2]) + k); k += len(l[0])
Fc = np.vstack(Fc); ao = np.clip(emit.ao(V, Nn, V, Fc, 26, .5, False), 0, 1); H = read(sys.argv[1]); H['secs'] = [s for s in H['secs'] if s['n'] != 'rim11'] + [{'n': 'rim11', 'g': {'parts': [V, Nn, np.column_stack([m, ao]), Fc]}}]; write(H, sys.argv[2]); print('rim11', len(V), len(Fc), [s['n'] for s in H['secs']])
