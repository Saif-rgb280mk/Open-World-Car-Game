"""Blade disc wheel for the see-through concept, added to wheels.raw as rim13 (lip radius 1, half width 1, x = outboard).
One polished dish that splits into curved blades towards a black centre, five open gates, a lit hub that floats in the middle.
python tools/blender/bladewheel.py wheels_in.raw wheels_out.raw"""
import sys, os, math, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cab; from mk import *; import emit; from open import read, write; from concept import cat, CODE
F = Frame((0, 0, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0)); P = lambda r, a, x: np.array([x, r * math.sin(a), r * math.cos(a)]); M = Mesh((9, 0, 0)); M.sec = 'w'
# thin black rim, one hair line of light where it meets the dish
M.lathe([(1.0, -.98), (1.035, -1.), (1.035, -.95), (.985, -.9), (.95, -.7), (.915, -.45), (.915, .3), (.925, .6), (.935, .76)], F, 'gloss', 96)
M.lathe([(.925, .70), (.938, .84), (.955, .925), (.980, .962), (1.012, .972), (1.034, .99), (1.02, 1.006), (.99, 1.0), (.962, .985), (.940, .93), (.930, .84), (.925, .72)], F, 'gloss', 120)
M.lathe([(.926, .885), (.931, .905), (.938, .912), (.944, .905), (.945, .880)], F, 'glow', 120)
X = lambda r: .885 + .055 * math.sin(math.pi * min(1, max(0, (r - .30) / .75)) ** 1.1) - .42 * max(0, (.66 - r) / .50) ** 1.7 # crowned outside, falling away to the centre
N = 40; GATE = 8; pitch = 2 * math.pi / N; sweep = lambda r: .34 * (max(0, .925 - r) / .7) ** 1.25
for i in range(N):
    g = i % GATE
    if g == 0: continue # an open gate: black depth between two blades
    tip = .265 + .055 * (i % 2) + .05 * (g in (1, GATE - 1)); a0 = i * pitch; R = np.r_[tip + (.74 - tip) * np.linspace(0, 1, 13) ** .9, np.linspace(.74, .925, 5)[1:]]; G = []
    for r in R:
        k = min(1, (r - tip) / (.74 - tip)); hw = pitch / 2 * (.05 + .95 * k ** .72); hw = hw if r < .735 else pitch / 2 * 1.004; j = ss(.70, .78, r); e = .010 * (1 - j) + .001; a = a0 + sweep(r); x = X(r); d = .050 + .05 * (1 - k)
        G.append([P(r, a + s * hw, x - h * e - q * d) for s, h, q in ((-1, 2.2, 0), (-.90, .8, 0), (-.6, .1, 0), (0, 0, 0), (.6, .1, 0), (.90, .8, 0), (1, 2.2, 0), (.96, 2, 1), (0, 2, 1.1), (-.96, 2, 1))])
    M.loft(G, 'rim1', closed_v=True, kind='closed', caps=True)
    if g in (1, GATE - 1): # gate edges carry light
        s = 1 if g == GATE - 1 else -1; M.tube([P(r, a0 + sweep(r) + s * pitch / 2 * (.05 + .95 * min(1, (r - tip) / (.74 - tip)) ** .72) * .985, X(r) - .012) for r in R[2:-1]], [.0055 * math.sin(math.pi * min(1, .12 + .8 * t)) + .001 for t in np.linspace(0, 1, len(R) - 3)], 'glow', 6)
# black bowl behind the blades, with faint vanes that catch the light as it turns
M.loft([[P(r, a, x) for r, x in ((.93, .74), (.80, .66), (.60, .52), (.40, .34), (.20, .22), (.0, .20))] for a in np.linspace(0, 2 * math.pi, 97)], 'gloss', ref=(9, 0, 0))
for i in range(20):
    a0 = (i + .5) / 20 * 2 * math.pi; M.loft([[P(r, a0 + sweep(r) * 1.4 + s * .010, x + h) for s, h in ((-1, 0), (0, .05), (1, 0))] for r, x in ((.24, .24), (.40, .345), (.60, .525), (.82, .675))], 'dark', ref=(9, 0, 0))
# hub: slim stalk, floating cap, ring of light, and the game's own mark
M.lathe([(.085, .20), (.075, .50), (.080, .62)], F, 'gloss', 40); M.lathe([(.060, .60), (.128, .625), (.140, .650), (.134, .672), (.118, .680)], F, 'chrome', 72); M.lathe([(.1175, .679), (.114, .688), (.106, .690), (.103, .682)], F, 'glow', 72); M.lathe([(.1025, .681), (.09, .690), (.05, .697), (0, .699)], F, 'gloss', 56)
M.pad(rpoly([(-.052, .040), (.052, .040), (0, -.056)], .010, 5), .010, F.sub(0, .004, .694), 'glow', .003)
p = cat(M.S['w'], CODE); a = .30 + .70 * np.clip(emit.ao(p[0], p[1], p[0], p[3], 26, .5, False), 0, 1); H = read(sys.argv[1]); H['secs'] = [s for s in H['secs'] if s['n'] != 'rim13'] + [{'n': 'rim13', 'g': {'parts': [p[0], p[1], np.column_stack([p[2], a]), p[3]]}}]; write(H, sys.argv[2]); print('rim13', len(p[3]), [s['n'] for s in H['secs']])
