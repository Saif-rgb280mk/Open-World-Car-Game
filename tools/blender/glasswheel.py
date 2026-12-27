"""Glass turbine wheel, added to wheels.raw as rim12 (lip radius 1, half width 1, x = outboard). The 'paint' group is the see-through cover.
python tools/blender/glasswheel.py wheels_in.raw wheels_out.raw"""
import sys, os, math, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cab; from mk import *; import emit; from open import read, write; from concept import cat, CODE
F = Frame((0, 0, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0)); P = lambda r, a, x: np.array([x, r * math.sin(a), r * math.cos(a)]); M = Mesh((9, 0, 0)); M.sec = 'w'
M.lathe([(1.0, -.98), (1.035, -1.), (1.035, -.95), (.985, -.9), (.95, -.7), (.915, -.45), (.915, .3), (.925, .6), (.935, .76)], F, 'gloss', 96)
M.lathe([(.925, .70), (.932, .84), (.950, .925), (.980, .962), (1.012, .972), (1.034, .99), (1.02, 1.006), (.99, 1.0), (.955, .985), (.925, .93), (.912, .84), (.915, .72)], F, 'gloss', 120)
M.lathe([(.972, .962), (.978, .974), (.990, .978), (.994, .968)], F, 'rim1', 120)
M.lathe([(.888, .770), (.892, .812), (.901, .826), (.910, .812), (.912, .772)], F, 'glow', 120) # one ring of light
N = 28; X = lambda u: .30 + .40 * u ** 1.1
for i in range(N): # thin swept fins, turned like a compressor
    a0 = i / N * 2 * math.pi; G = []
    for u in np.linspace(0, 1, 14):
        r = .205 + .70 * u; a = a0 + .50 * u ** 1.25; tw = .95 - .45 * u; w = .030 + .040 * u; t = .0075; e = np.array([0, math.cos(a), -math.sin(a)]); x0 = X(u); d = e * math.cos(tw) * .5 + np.array([1, 0, 0]) * math.sin(tw) * 1.6; n = e * math.sin(tw) * .5 - np.array([1, 0, 0]) * math.cos(tw) * 1.6; c = P(r, a, x0)
        G.append([c + d * w * s + n * t * h for s, h in ((-1, 0), (-.7, 1), (.6, 1), (1, 0), (.6, -1), (-.7, -1))])
    M.loft(G, 'rim1', closed_v=True, kind='closed', caps=True)
M.lathe([(.235, .02), (.235, .33), (.228, .40), (.205, .455), (.172, .48), (.168, .47)], F, 'pearl', 72); M.lathe([(.167, .468), (.164, .488), (.154, .492), (.150, .480)], F, 'glow', 72); M.lathe([(.149, .478), (.140, .505), (.10, .522), (0, .530)], F, 'pearl', 64)
M.sec = 'g'; prof = [(.905, .800), (.86, .838), (.78, .858), (.66, .850), (.52, .812), (.40, .750), (.30, .672), (.245, .600), (.232, .560)]; pr = np.array(spl([(a, b, 0) for a, b in prof], 3))[:, :2]; M.lathe([tuple(q) for q in pr], F, 'paint', 96, 'open')
p = cat(M.S['w'], CODE); a = .35 + .65 * np.clip(emit.ao(p[0], p[1], p[0], p[3], 26, .5, False), 0, 1); g = cat(M.S['g'], CODE); H = read(sys.argv[1]); H['secs'] = [s for s in H['secs'] if s['n'] != 'rim12'] + [{'n': 'rim12', 'g': {'parts': [p[0], p[1], np.column_stack([p[2], a]), p[3]], 'paint': [g[0], g[1], np.column_stack([g[2], np.ones(len(g[0]))]), g[3]]}}]; write(H, sys.argv[2]); print('rim12', len(p[3]), len(g[3]), [s['n'] for s in H['secs']])
