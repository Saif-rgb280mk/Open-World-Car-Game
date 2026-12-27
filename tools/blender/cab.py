"""Builds one complete interior per car from cockpits.py, shaped to that car's own shell.
usage: python cab.py cars.json rawdir outdir id [id...]     writes outdir/<id>.cab (packed by tools/packcab.mjs)"""
import sys, os, json, math, struct, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import numpy as np, carkit as ck, fleet, emit, cockpits
from mathutils import Vector
from mk import *
def lin(h): return [round((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4), 4) for v in ((h >> s & 255) / 255 for s in (16, 8, 0))]
# material flags understood by the cabin shader: 3 carbon 4 paint 14 mirror 20 leather 21 soft plastic 22 suede 23 cloth 25 brushed 26 wood 27 perforated 28 speaker
def palette(s, car):
    tr = {'carbon': ([.04, .04, .044], .2, .1, 0, 3), 'alu': (lin(0x8e9094), .34, .9, 0, 25), 'dark': (lin(0x2a2a2d), .5, .1, 0, 21), 'gloss': ([.008, .008, .009], .08, 0, 0, 0), 'wood': (lin(s.get('wood', 0x55301a)), .22 if not s.get('am') else .5, 0, 0, 26), 'paint': ([1, 1, 1], .25, 0, 0, 4), 'body2': (lin(s.get('tr2', 0x555555)), .5, .15, 0, 21)}[s['tr']]
    L = s['sued']; P = dict(a=(lin(s['a']), .62 if not L else .9, 0, 0, 22 if L else 20), b=(lin(s['b']), .55, 0, 0, 20), c=(lin(s['c']), .55 if not L else .92, 0, 0, 22 if L else 20), cp=(lin(s['c']), .55, 0, 0, 27), sd=(lin(0x17171a), .93, 0, 0, 22), lt=(lin(0x19191b), .5, 0, 0, 20), lp=(lin(0x19191b), .5, 0, 0, 27), tr=tr, hl=(lin(s['hl']), .95, 0, 0, 23), pl=(lin(0x19191b), .6, 0, 0, 21), gl=([.006, .006, .007], .07, 0, 0, 0), me=(lin(0x9a9ca0), .28, 1, 0, 0), dm=(lin(0x4a4b4e), .32, 1, 0, 0), ch=(lin(0xe6e8ea), .07, 1, 0, 0), i_st=(lin(s['st']), .6, 0, 0, 0), cr=(lin(0x141416), .97, 0, 0, 23), rb=(lin(0x101011), .85, 0, 0, 0), bt=(lin(0x202023), .45, 0, 0, 21), ic=(lin(0xb8bab8), .5, 0, 8, 0), icr=(lin(0xc02018), .4, 0, 11, 0), red=(lin(0xc01410), .35, 0, 0, 0), yl=(lin(0xe8b800), .4, 0, 0, 0), bl=(lin(0x1c58c8), .4, 0, 0, 0), gn=(lin(0x1c9a48), .4, 0, 0, 0), og=(lin(0xe86a10), .4, 0, 0, 0), wt=(lin(0xe4e2dc), .4, 0, 0, 0), mk=(lin(s.get('mark', 0xc01818)), .7, 0, 0, 0), rg=(lin(s.get('ring', 0x3a3a3e)), .25, .8, 0, 0), am=(lin(s['am'] or 0x111111), .4, 0, 12 if s['am'] else 0, 0), mir=([.6, .63, .66], .03, 1, 0, 14), bare=(lin(s.get('bare', 0x333333)), .5, .1, 0, 0), wd=(lin(0x6a3517), .2, 0, 0, 26), gr=(lin(0x303236), .4, .6, 0, 28), belt=(lin(0x1c1c1e), .8, 0, 0, 23), cb=([.04, .04, .044], .2, .1, 0, 3), ti=(lin(0x8c8a88), .3, 1, 0, 25), am2=(lin(s['k']), .4, 0, 8, 0), key=([.004, .004, .005], .9, 0, 0, 0), cg=([.62, .8, .86], .06, 0, 0, 30), cs=([.02, .026, .03], .08, 0, 0, 31), cop=(lin(0xc8682e), .3, .9, 0, 25), hv=(lin(0xf06a08), .5, 0, 0, 0), bat=(lin(0x26292d), .38, .55, 0, 25))
    return P
W_ = lambda: Frame((0, 0, 0), (-1, 0, 0), (0, 1, 0), (0, 0, -1))
def relax(F, P, hold, it=90):
    P = P.copy(); u, r = np.unique(F, return_inverse=True); r = r.reshape(-1, 3); X = P[u]; E = np.sort(np.vstack([r[:, [0, 1]], r[:, [1, 2]], r[:, [2, 0]]]), 1); E, c = np.unique(E, axis=0, return_counts=True); n = len(u)
    fix = np.zeros(n, bool); fix[E[c == 1].ravel()] = True; mid = np.abs(X[:, 0]) < 2e-3; fix[mid] = False; fix |= np.isin(u, list(hold)); d = np.maximum(1, np.bincount(E.ravel(), minlength=n))[:, None]; free = ~fix
    for _ in range(it):
        Y = np.stack([np.bincount(E[:, 0], X[E[:, 1], k], n) + np.bincount(E[:, 1], X[E[:, 0], k], n) for k in range(3)], 1) / d; Y[mid, 0] = 0; X[free] = Y[free]
    P[u] = X; return P
class Cab:
    def __init__(s, car):
        s.car = car; s.id = car['id']; s.f1 = bool(car['shape'].get('formula')); s.k = cockpits.of(car.get('gid', s.id)); c = s.c = fleet.make(car); b = s.b_ = c['b']; b.build_lookup(200, 170); C = fleet.cut(c, 0); s.dom, tr, lb = C.triangulate(); s.G = {}; [s.G.setdefault(l, []).append(f) for f, l in zip(tr, lb)]
        s.gw = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); hw = c['hw']; off = s.off = bool(c['off']); s.race = bool(c['race']) or s.id == 'buggy'; s.drv = .37 * hw / .95; s.fl = c['gc'] + (.09 if not off else .21); n1 = b.n - 1
        # the waist: a closed curve round the cabin at the foot of the glass
        th = np.linspace(0, n1, 260); P = s.gw(b.eval(th, np.full(260, 8.03))); N = s.gw(b.normal(th, np.full(260, 8.03))); s.W = P - N * .014; s.th = th; k = int(np.searchsorted(th, 3.25)); s.kf = k; s.xc = s.W[k, 0]; e = int(np.searchsorted(th, 9.1)); s.side = s.W[k:e][::-1]
        eye = c.get('meta', {}).get('eye'); ym = lerp(-c['cz'], -c['wsT'], 1.15); hs = min(1.02, (c['H'] - .06 - s.fl - .03) / .99); ys = ym + (.36 if not off else .3); eye = [s.drv, min(s.fl + .99 * hs - .12, c['H'] - .19), -(ys + .13)]
        zg, yg = s.zg(s.drv), s.yg(s.drv); D = .84 if off else 1.0; s.ex, s.ey = s.drv, eye[1]; s.ez = min(eye[2], zg - D); top = s.gw(b.eval([0.01], [10.95]))[0]; s.top = top; s.ey = min(s.ey, top[1] - .055)
        d = zg - s.ez; s.zc = s.ez + min(.79, max(.62, .56 + .16 * d)); s.zc = min(s.zc, zg - .16); s.zw = s.zc - .175; s.M = Mesh((s.ex, s.ey, s.ez)); s.scr = []; s.dials = []
        s.yh = min(s.ey - .115, yg + (.055 if not s.race else .03)); s.zb0 = s.zc + .012; s.yb0 = min(s.yh - .012, yg + .035); s.arm = min(s.fl + .36, s.ey - .46); s.xe = s.xb(s.zc)
    def zg(s, x): return float(np.interp(abs(x), s.W[:s.kf, 0], s.W[:s.kf, 2]))
    def yg(s, x): return float(np.interp(abs(x), s.W[:s.kf, 0], s.W[:s.kf, 1]))
    def xb(s, z): return float(np.interp(z, s.side[:, 2], s.side[:, 0]))
    def yb_(s, z): return float(np.interp(z, s.side[:, 2], s.side[:, 1]))
    # ── shell ──
    def shell(s):
        M, b, dom = s.M, s.b_, s.dom; ins = .022; ax = lambda P: np.column_stack([P[:, 0] * .45, np.full(len(P), s.ey - .12), np.clip(P[:, 2], s.ez - .7, s.top[2] - .12)])
        def ev(uv, d): P = s.gw(b.eval(uv[:, 0], uv[:, 1])); D = ax(P) - P; return P + D / np.linalg.norm(D, axis=1)[:, None] * d
        GL = ('gl_side', 'gl_front', 'gl_rear')
        for sg in (1, -1):
            f = np.array([t for r, L in s.G.items() if r not in GL and r not in ('gap', 'hole') for t in L if min(dom[i][1] for i in t) > 7.6]); g2 = np.array([t for t in s.G.get('gap', []) if min(dom[i][1] for i in t) > 7.6]); f = np.vstack([f, g2]) if len(g2) else f; mid = dom[f][:, :, 1].mean(1)
            if s.k.get('clear'): f = f[:0]; mid = mid[:0]
            else:
                # the outer skin folds at gutters and shut lines; relaxing the mesh with its window edges held gives a clean lining
                bk = np.array([t for r, L in s.G.items() if r not in GL for t in L if min(dom[i][1] for i in t) > 7.9])
                hold = {i for r in GL for t in s.G.get(r, []) for i in t}; lin = relax(f, ev(dom, ins), hold); bck = relax(bk, ev(dom, .009), hold); sh_ = np.unique(f); D_ = ax(lin[sh_]) - lin[sh_]; bck[sh_] = lin[sh_] - D_ / np.linalg.norm(D_, axis=1)[:, None] * .010 # the backing follows the lining, always behind it
                u, r = np.unique(bk, return_inverse=True); V = bck[u].copy(); V[:, 0] *= sg; M.add(V, r.reshape(-1, 3), 'pl', 'open', (0, s.ey - .15, s.ez))
            for sel, m in ((mid > 10.95, 'hl'), (mid <= 10.95, 'hl' if not s.race and s.k['hl'] > 0x202022 else 'pl')):
                if not sel.any(): continue
                q = f[sel]; u, r = np.unique(q, return_inverse=True); V = lin[u].copy(); V[:, 0] *= sg; mm = 'bare' if s.race else m; M.add(V, r.reshape(-1, 3), mm, 'open', (0, s.ey - .15, s.ez))
            for r in GL if not s.k.get('open') else ('gl_front',):
                for lp in ck.boundary_loops(dom, s.G.get(r, [])):
                    lp = np.array(lp); A, B = ev(dom[lp], .006), ev(dom[lp], ins); keep = ~((np.abs(A[:, 0]) < 2e-3) & (np.abs(np.roll(A, -1, 0)[:, 0]) < 2e-3)); A[:, 0] *= sg; B[:, 0] *= sg; n = len(lp); V = np.vstack([A, B]); c = A.mean(0); F = [x for i in range(n) if keep[i] for x in ((i, (i + 1) % n, n + (i + 1) % n), (i, n + (i + 1) % n, n + i))]; ref = c * [1, 1, 1]
                    M.add(V, F, 'pl', 'open', c)
        # closed tub below the waist, floor
        n = len(s.W); R = np.vstack([s.W, s.W[::-1] * [-1, 1, 1]])[::3]; zF = s.zg(0) + .12; rows = []; y0 = s.fl
        for t in (0, .06, .3, .7, 1): q = R.copy(); q[:, 1] = lerp(R[:, 1] + .012, y0, t); q[:, 0] *= 1 - .02 * t; q[:, 2] += .05 * (q[:, 2] > s.zc) * min(1, t * 8); rows.append(q)
        if s.k.get('clear'): pass # nothing below the waist but the clear skin
        else: M.loft(np.array(rows), 'bare' if s.race else 'cr', closed_v=True)
        q = rows[-1]; M.add(np.vstack([q, [[0, y0, 0]]]), [(i, (i + 1) % len(q), len(q)) for i in range(len(q))], 'cb' if s.race else 'cr', 'open')
        # rear shelf behind the seats
        zr = s.ez - .62; xr = s.xb(zr) - .01; yr = s.yb_(zr); ze = min(s.side[:, 2].min(), zr - .1)
        if not s.off and not s.race and s.c['g']('bp2') is None: M.loft([[(x, yr - .03 - .1 * (i == 0), z) for x in np.linspace(-xr, xr, 9)] for i, z in enumerate((zr, zr - .02, ze))], 'cr', ref=(0, 3, 0))
        if not s.race and not s.k.get('clear'):
            for sg in (1, -1): # sun visors
                th = float(np.interp(s.drv, s.gw(b.eval(np.linspace(0, 3, 60), np.full(60, 11.15)))[:, 0], np.linspace(0, 3, 60))); p, q = (s.gw(b.eval([th], [t]) - b.normal([th], [t]) * .036)[0] for t in (11.12, 11.9)); p[0] = q[0] = s.drv; p[0] *= sg; q[0] *= sg; d = unit(q - p); w = unit(np.cross(d, (1, 0, 0))); w = w if w[1] < 0 else -w; f = Frame(p + d * .095, (1, 0, 0), d, w); M.pad(rrect(.31, .115, .02), .009, f, 'hl' if s.k['hl'] > 0x202022 else 'pl', .005)
        # mirror on its stalk
        zt = min(s.top[2] - .035, s.ez + .52); yt = float(np.interp(zt, [s.top[2] - .2, s.top[2]], [s.top[1] + .012, s.top[1]])); y = min(yt - .045, s.ey + .155); o = np.array([0, y, zt - .03]); e = np.array([s.ex, s.ey, s.ez]); n = unit(unit(e - o) + np.array([0, .02, -1])); nr = n; n = unit(n * [.3, 1, 1]); f = Frame(o, unit(np.cross((0, 1, 0), n)), np.cross(n, unit(np.cross((0, 1, 0), n))), n)
        sh = rpoly([(-.118, -.026), (.118, -.026), (.112, .034), (-.112, .034)], .022, 6); fr = Frame(f.at(0, 0, -.022), f.u, f.v, f.w); M.pad(sh, .022, fr, 'pl' if not s.k.get('chrome') else 'ch', .006); M.pad(inset(sh, .0055), .0015, f, 'mir', .0006); M.tube([f.at(0, .01, -.02), f.at(0, .03, -.045), (0, yt + .03, zt + .03)], .0075, 'pl'); M.ball(f.at(0, .008, -.022), .015, 'pl'); s.mirror = [list(map(float, o)), list(map(float, nr))]; M.ball((0, yt + .026, zt + .028), .03, 'pl', sq=(1.3, .55, 1.1))
    def doors(s):
        M, k = s.M, s.k; z0, z1 = s.W[s.kf, 2] + .10, s.ez - .56; Z = np.linspace(z0, z1, 46); ya = s.arm + .02; arm = lambda z: float(ss(s.ez + .46, s.ez + .30, z) * ss(s.ez - .42, s.ez - .30, z)); zc_ = s.W[s.kf, 2]; race = s.race; belt = lambda z: s.yb_(min(z, zc_)); X = lambda z: s.xb(min(z, zc_ - .02))
        for sg in (1, -1):
            if s.id == 'buggy': break
            G = []; q = lambda z, y, d: (sg * (X(z) - d + min(.05, .16 * max(0, belt(z) - .05 - y))), y, z)
            for z in Z:
                y = belt(z); a = arm(z) * (0 if race else 1); h = y - s.fl; p = lambda f: y - h * f
                if race: R = [(.004, y + .012), (.02, y + .008), (.03, y - .01), (.032, y - .05), (.03, p(.3)), (.03, p(.31)), (.03, p(.5)), (.03, p(.75)), (.03, s.fl)]
                else: R = [(.002, y + .013), (.022, y + .012), (.042, y + .004), (.054, y - .016), (.056, y - .045), (.050, y - .066), (.044, y - .069), (.036, y - .09), (.036, max(ya + .08, y - .17)), (.040 + .012 * a, ya + .05), (.044 + .05 * a, ya + .012), (.047 + .06 * a, ya - .008), (.047 + .055 * a, ya - .035), (.044 + .012 * a, ya - .06), (.044, ya - .08), (.052, ya - .1), (.052, lerp(ya - .1, s.fl, .6)), (.03, s.fl + .01)]
                G.append([q(z, yy, d) for d, yy in R])
            G = np.array(G); parts = [(0, 4, 'bare'), (4, 9, 'cb')] if race else [(0, 6, 'a'), (6, 7, 'pl'), (7, 9, 'c'), (9, 14, 'b'), (14, 15, 'pl'), (15, 18, 'b')]
            if k.get('clear'): parts = [(0, 6, 'a'), (6, 7, 'pl'), (7, 9, 'cg'), (9, 14, 'c'), (14, 18, 'cg')]
            if k.get('clear'): parts = parts[:3]
            for i, j, m in parts: M.sec = 'clr' if m == 'cg' else 'cab'; M.loft(G[:, i:j + 1] if j < G.shape[1] else G[:, i:], m, ref=(0, s.ey - .3, s.ez + .1))
            M.sec = 'cab'
            if race: M.tube([q(s.ez + .3, s.arm + .08, .04), q(s.ez + .3, s.arm + .07, .06), q(s.ez + .12, s.arm + .07, .06), q(s.ez + .12, s.arm + .08, .04)], 1, 'mk', sec=[(.012, .002), (-.012, .002), (-.012, -.002), (.012, -.002)]); continue
            T = [q(z, belt(z) - .0675, .0465) for z in Z if z < s.zc + .03]; M.tube(T, 1, 'tr', sec=[(.003, .014), (.006, .008), (.006, -.008), (.003, -.014), (-.004, -.012), (-.004, .012)]); M.stitch(respace([q(z, belt(z) - .032, .0585) for z in Z if z < s.zc], .02), (-sg, .25, 0))
            if s.k['am']: M.tube([q(z, belt(z) - .087, .042) for z in Z if z < s.zc + .02], .0022, 'am', 6)
            zh = s.ez + .36; yh = belt(zh) - .115; f = Frame(q(zh, yh, .038), (0, 0, sg), (0, 1, 0), (-sg, 0, 0)); M.pad(rrect(.15, .05, .024), .004, f, 'pl'); M.tube([f.at(a, b_, c_) for a, b_, c_ in ((-.055, 0, .004), (-.045, .002, .018), (.0, .004, .022), (.045, .002, .018), (.055, 0, .004))], 1, 'ch' if s.k.get('chrome') else 'me', sec=[(.009, 0), (.004, .004), (-.009, 0), (.004, -.004)])
            f = Frame(q(s.ez + .22, ya + .008, .085), (sg, 0, 0), (0, 0, 1), (0, 1, 0)); M.pad(rrect(.045, .15, .012), .004, f, 'gl'); [M.pad(rrect(.016, .026, .004), .006, f.sub(x, y_, .004), 'bt', .002) for x in (-.01, .01) for y_ in (-.045, -.01)]
            if k.get('clear'): continue
            zs = s.ez + .47; ys = lerp(ya - .1, s.fl, .42); f = Frame(q(zs, ys, .054), (0, 0, sg), (0, 1, 0), (-sg, 0, 0)); M.lathe([(.082, 0), (.082, .006), (.076, .009), (.073, .005)], f, 'dm' if s.k['tr'] != 'dark' else 'pl', 40); M.lathe([(.074, .005), (.04, .008), (0, .009)], f, 'gr', 40, 'open')
            if k.get('grab') and sg < 0 or s.off: M.tube(spl([q(s.ez + .5, ya + .02, .05), q(s.ez + .48, ya + .06, .1), q(s.ez + .48, ya + .17, .1), q(s.ez + .5, ya + .21, .05)], 6), .013, 'tr' if k['tr'] in ('paint', 'body2') else 'lt', 12)
    # ── dashboard ──
    def shape(s, x):
        """brow offset forward, brow height offset, lower pad protrusion, recess height at lateral position x"""
        q = x / s.xe; st = s.k['dash']; a = abs(q); dq = (x - s.drv) / s.xe; bump = lambda c, w: math.exp(-((x - c) / w) ** 2); lo, h = .012, .075; z = .02 * a ** 4; y = -.012 * a ** 3
        if st == 'super': z = .05 * (1 - bump(s.drv, .3)) - .03 * bump(-s.drv, .25); y = -.03 * (1 - bump(s.drv, .32)); lo = .03; h = .07
        elif st == 'wedge': z = .035 * abs(a - .25); y = -.028 * abs(q) - .01; lo = .035; h = .085
        elif st == 'slim': y = -.03 - .012 * a; z = .03 * (1 - bump(s.drv, .4)); lo = -.01; h = .055
        elif st == 'spine': y = -.02 + .012 * math.cos(q * 3.1) ; lo = .0; h = .05
        elif st == 'level': y = -.004 * a; lo = .006; h = .06
        elif st == 'driver': z = .02 * a ** 4 + .05 * float(ss(.12, -.35, x)); lo = .02; h = .085
        elif st == 'jdm': z = .045 * float(ss(-.12, -.3, x)); y = -.03 * float(ss(-.14, -.32, x)); lo = .0; h = .08
        elif st == 'cocoon': z = -.075 * bump(-.02, .12) + .07 * float(ss(-.12, -.4, x)) - .07 * a ** 5; y = -.03 * float(ss(-.12, -.45, x)); lo = .012; h = .09
        elif st == 'twincowl': z = .025 * bump(0, .13); y = .008 * (bump(s.drv, .2) + bump(-s.drv, .2)) - .02 * bump(0, .11); lo = .01; h = .085
        elif st == 'retro': z = .02 * bump(-s.drv, .3); y = -.006; lo = .018; h = .1
        elif st == 'classic': y = -.004; lo = -.02; h = .13; z = .0
        elif st == 'klassik': y = -.01; lo = -.03; h = .10
        elif st == 'retro5': y = -.02 * a * a; lo = -.006; h = .12
        elif st == 'panel': y = -.012 - .01 * a; z = .02 + .02 * a ** 3; lo = .008; h = .06
        elif st == 'panel2': y = -.008; z = .015; lo = .004; h = .075
        elif st == 'wide': y = -.02 - .015 * a; z = -.01 * bump(0, .2) + .03 * a ** 3; lo = .02; h = .08
        elif st == 'mono': z = .06 * float(ss(.02, -.3, x)) - .05 * a ** 6; y = -.035 * float(ss(.05, -.35, x)); lo = -.004; h = .065
        elif st == 'wall': z = .06 * float(ss(-.08, -.3, x)); y = -.035 * float(ss(-.1, -.3, x)); lo = .01; h = .07
        elif st == 'ev': y = -.03; lo = -.03; h = .06; z = .01
        elif st == 'upright': y = -.0; lo = .006; h = .12; z = 0
        elif st == 'beam': y = -.01; lo = -.045; h = .1; z = 0
        elif st in ('race', 'raceroad', 'rally', 'tube'): y = -.03 * a * a; z = .03 * (1 - bump(s.drv, .35)); lo = -.05; h = .07
        return z, y, lo, h
    def col(s, x):
        z_, y_, lo, h = s.shape(x); zg, yg = s.zg(x), s.yg(x); zb = min(s.zb0 + z_, zg - .06); yb = s.yb0 + y_ if s.k['dash'] not in ('ev',) else min(s.yb0, yg) + y_; r = .018 if s.k['dash'] not in ('classic', 'klassik', 'upright') else .024; y2 = yb - 2 * r - h; Z = lerp(zg, zb, .45); cr = .008
        A = [(zg + .035, yg - .04), (zg + .004, yg - .006), (lerp(zg, zb, .3), lerp(yg, yb, .35) + cr * .6), (lerp(zg, zb, .7), lerp(yg, yb, .8) + cr), (zb + .03, yb + .001), (zb + .009, yb - .004), (zb, yb - r), (zb + .009, yb - 2 * r + .003), (zb + .02, yb - 2 * r)]
        B = [(zb + .02, yb - 2 * r), (zb + .024, yb - 2 * r - .003), (zb + .026, y2 + .003), (zb + .022, y2)]; C = [(zb + .022, y2), (zb - lo + .008, y2 - .003), (zb - lo - .001, y2 - .014), (zb - lo + .001, y2 - .05), (zb - lo + .016, y2 - .12), (zb - lo + .05, y2 - .165), (zb + .12, y2 - .19), (zg + .03, y2 - .2)]; return A, B, C
    def band(s, x, f=.5, out=.0):
        """frame on the recessed trim band; f 0 top .. 1 bottom"""
        e = .02; g = lambda xx: (lambda B: np.array([xx, lerp(B[1][1], B[2][1], f), lerp(B[1][0], B[2][0], f)]))(s.col(xx)[1]); p = g(x); u = unit(g(x - e) - g(x + e)); B = s.col(x)[1]; v = unit((0, B[1][1] - B[2][1], B[1][0] - B[2][0])); w = unit(np.cross(u, v)); w = w if w[2] < 0 else -w; return Frame(p + w * out, u, v, w)
    def lower(s, x, f=.4, out=0.):
        C = s.col(x)[2]; p = np.array([x, lerp(C[2][1], C[4][1], f), lerp(C[2][0], C[4][0], f)]); v = unit((0, C[2][1] - C[4][1], C[2][0] - C[4][0])); u = np.array([-1., 0, 0]); w = np.cross(u, v); w = w if w[2] < 0 else -w; return Frame(p + unit(w) * out, u, v, w)
    def dash(s):
        M, k = s.M, s.k; X = np.linspace(-s.xe - .0, s.xe + .0, 73); cols = [s.col(x) for x in X]; mb = {'super': 'gl', 'wedge': 'pl', 'classic': 'tr', 'retro5': 'tr', 'klassik': 'a'}.get(k['dash'], 'tr'); st = k['dash']
        def part(i, n, m, sel=None, ref=None): G = np.array([[(X[j], y, z) for z, y in s.fine(cols[j][i], n)] for j in range(len(X)) if sel is None or sel(X[j])]); M.loft(G, m, ref=ref or (0, s.ey, s.ez))
        part(0, 3, 'a' if not s.race else 'sd'); part(1, 1, mb)
        if s.race and st != 'raceroad': [M.tube([(x, s.yb0 - .12, s.zc + .1) for x in np.linspace(-s.xe, s.xe, 8)], .02, 'me', 14)]
        else: part(2, 2, 'b' if st not in ('classic', 'klassik') else 'pl')
        if not s.race and not k.get('chrome'):
            M.stitch(respace([(x, c[0][5][1] + .0035, c[0][5][0] + .004) for x, c in zip(X, cols) if abs(x - s.drv) > .19], .02), (0, .8, -.5)); M.stitch(respace([(x, c[2][3][1] + .02, c[2][3][0] - .0015) for x, c in zip(X, cols)], .02), (0, .1, -1))
        if k['am']: M.tube([(x, c[1][2][1] + .004, c[1][2][0] - .004) for x, c in zip(X, cols)], .0022, 'am', 6)
        if k.get('chrome'): [M.tube([(x, c[1][i][1], c[1][i][0] - .003) for x, c in zip(X, cols)], .0035, 'ch', 8) for i in (1, 2)]
        if not s.race: # glovebox, demister slot, sensor
            f = s.lower(-s.drv, .45); w = min(.4, (s.xe - .12) - .12); P = rrect(w, .085, .014, 5); M.ringp(P, inset(P, .0025), f, 'key', .0012, .0012); f2 = f.sub(0, .028, .001); M.pad(rrect(.05, .012, .005), .004, f2, 'me' if k['tr'] != 'dark' else 'pl', .0015); zs = lerp(s.zg(0), s.col(0)[0][4][0], .22); [M.box((x, s.fy(x, .22) + .002, zs - .0), (.3, .003, .016), 'key', .001) for x in (-.36, .0, .36)]
    def fine(s, P, n):
        P = np.array(P); 
        if n < 2: return P
        return [tuple(p[:2]) for p in spl([(a, b, 0) for a, b in P], n)]
    def fy(s, x, f): z, y = s.fine(s.col(x)[0], 3)[int(3 + f * 9)]; return y
    def vent(s, f, kind, w=.1, h=.045):
        M = s.M; ring = 'me' if s.k['tr'] in ('alu', 'carbon', 'wood') and s.k['dash'] not in ('jdm', 'cocoon') else 'dm'
        if s.k.get('chrome'): ring = 'ch'
        if s.k['tr'] == 'paint' and s.id == 'jeeper': ring = 'dm'
        if kind in ('round', 'turbine'):
            r = h * .74; M.lathe([(r * .98, -.012), (r * 1.12, -.002), (r * 1.12, .009), (r * 1.04, .013), (r * .95, .010), (r * .9, -.006)], f, ring, 40); M.lathe([(r * .92, -.008), (0, -.012)], f, 'key', 24, 'open')
            if kind == 'turbine':
                for i in range(9): a = i / 9 * 2 * math.pi; d = np.array([math.cos(a), math.sin(a)]); t = np.array([-d[1], d[0]]); M.loft([[f.at(*(d * rr + t * (.006 * (1 - rr / r)) + t * e), -.004 + e * .7) for e in (-.0055, .0055)] for rr in np.linspace(.012, r * .93, 5)], 'dm', ref=f.at(0, 0, 1))
                M.lathe([(.013, -.006), (.013, .006), (.009, .0095), (0, .0095)], f, ring, 20)
            else:
                [M.pad(rrect(2 * math.sqrt(max(1e-5, (r * .9) ** 2 - y * y)), .0032, .001, 2), .008, f.sub(0, y, -.006), 'pl', .0006) for y in np.linspace(-r * .7, r * .7, 5)]; M.pad(rrect(.006, r * 1.6, .002), .009, f.sub(0, 0, -.006), 'pl', .001); M.pad(rrect(.016, .010, .003), .013, f.sub(0, 0, -.004), 'bt', .002)
        elif kind == 'hex':
            H = [(w * .52 * math.cos(a), h * .62 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]]; P = rpoly(H, .004, 3); s.bez(P, f, 'dm', .008); [M.pad(rrect(w * (1 - abs(y) / h * .9) * .92, .0035, .001, 2), .009, f.sub(0, y, -.006), 'pl', .0006) for y in np.linspace(-h * .42, h * .42, 5)]; M.pad([(q[0] * .22, q[1] * .22) for q in H], .012, f.sub(0, 0, -.004), 'mk' if 'mark' in s.k else 'bt', .002)
        elif kind == 'slim': P = rrect(w * 1.25, h * .42, h * .12); s.bez(P, f, ring, .004); [M.pad(rrect(.003, h * .36, .001, 2), .007, f.sub(x, 0, -.007), 'pl', .0006) for x in np.linspace(-w * .55, w * .55, 11)]; M.pad(rrect(w * 1.2, .003, .001, 2), .008, f.sub(0, 0, -.006), 'pl', .0006); M.pad(rrect(.014, h * .26, .003), .012, f.sub(0, 0, -.004), 'bt', .002)
        elif kind == 'hose': M.lathe([(.032, 0), (.036, .004), (.036, .02), (.03, .022), (.028, .0)], f, 'pl', 28); M.lathe([(.029, .002), (0, .0)], f, 'key', 20, 'open')
        elif kind == 'rect':
            P = rrect(w, h, .007); s.bez(P, f, ring if s.k['tr'] != 'dark' else 'pl', .005); [M.pad(rrect(w * .93, .0036, .001, 2), .009, f.sub(0, y, -.007), 'pl', .0006) for y in np.linspace(-h * .36, h * .36, 4)]; [M.pad(rrect(.0025, h * .86, .0008, 2), .005, f.sub(x, 0, -.009), 'pl', .0005) for x in np.linspace(-w * .4, w * .4, 7)]; M.pad(rrect(.02, .008, .002), .012, f.sub(0, 0, -.004), 'bt', .002)
    def bez(s, P, f, mat, w=.005, d=.012): P = np.asarray(P); O = inset(P, -w); s.M.ringp(O, inset(P, -w * .8), f, mat, -.004, .006); s.M.ringp(inset(P, -w * .8), inset(P, -w * .2), f, mat, .006, .007); s.M.ringp(inset(P, -w * .2), P, f, mat, .007, -d); s.M.plate(P, f, 'key', -d)
    def vents(s):
        k = s.k; vt = k['vt']; X = s.xe - .085
        if vt == 'none': return
        h = min(.05, s.shape(X)[3] * .8); h = max(.042, h); L = [X, -X]
        if k['dash'] in ('retro', 'classic'): L = [X, -X]
        for x in L: s.vent(s.band(x, .5, .002), vt, .095, h)
        n = k.get('cvent', 2); xs = s.cx
        if s.race: return
        if n == 2: L = [xs + d for d in (.062, -.062)]
        elif n == 3: L = [xs + d for d in (.082, 0, -.082)]
        else: L = [xs + d for d in (.105, .035, -.035, -.105)]
        for x in L:
            f = s.band(x, .5, .004) if not s.cvf else s.cvf(x); s.vent(f, vt, .095 if n == 2 else .07, h if n < 4 else .04)
    # ── instruments ──
    def cluster(s):
        M, k = s.M, s.k; cl = k['cl']; wc, hc = dict(one=(.27, .125), dig=(.25, .108), curved=(.31, .1), trio=(.31, .125), twin=(.285, .125), quad=(.3, .13), five=(.36, .118), four=(.31, .12), quadsq=(.27, .125), r34=(.31, .125), mono=(.17, .15), pan=(.27, .1), line=(.22, .028), race=(.165, .1), wheel=(0, 0)).get(cl, (.27, .12)); s.cw = wc
        if cl == 'wheel': return
        yc = s.yh - .02 - hc / 2; zc = s.zc; tilt = math.atan2(s.ey - yc, zc - s.ez) * .62; f = face((s.drv, yc, zc), tilt)
        if s.id == 'crestline': pass
        s.cf = f; add = lambda x, y, r, kk, **o: s.dials.append(dict(x=x, y=y, r=r, k=kk, **o)); bare = cl in ('pan', 'curved', 'line')
        if cl == 'line': f = s.cf = face((s.drv, s.yh - .03, s.zg(s.drv) - .12), .15); P = rrect(wc + .012, hc + .01, .006); M.pad(P, .012, f.sub(0, 0, -.0125), 'gl', .003)
        elif cl == 'pan':
            P = rrect(wc + .014, hc + .014, .012); M.pad(P, .014, f.sub(0, 0, -.0145), 'gl', .004); M.pad(rrect(wc * .7, .05, .01), .06, f.sub(0, -.02, -.075), 'pl')
        elif cl == 'curved':
            n = 15; G = []; 
            for i in range(n): t = lerp(-1, 1, i / (n - 1)); x = t * (wc / 2 + .012); z = .028 * t * t; G.append([f.at(x, y, z - .004 - (.012 if e else 0)) for y, e in ((-hc / 2 - .012, 1), (-hc / 2 - .01, 0), (hc / 2 + .01, 0), (hc / 2 + .012, 1))])
            M.loft(G, 'gl', ref=f.at(0, 0, 1)); M.loft([[f.at(math.copysign(1, 1) * lerp(-1, 1, i / 14) * (wc / 2 + .02), y, .028 * lerp(-1, 1, i / 14) ** 2 + w) for y, w in ((hc / 2 + .006, -.012), (hc / 2 + .016, .01), (hc / 2 + .024, .02), (hc / 2 + .026, -.01), (hc / 2 + .0, -.12))] for i in range(15)], 'sd' if k['sued'] else 'a', ref=(s.drv, s.ey, s.ez)); s.bow = .028
        elif cl == 'race': P = rrect(wc + .02, hc + .024, .012); M.pad(P, .03, f.sub(0, 0, -.0315), 'cb', .004); M.pad(inset(P, .005), .0012, f.sub(0, 0, -.0018), 'gl', .0005); M.pad(rrect(.05, .05, .01), .1, f.sub(0, -.02, -.13), 'dm')
        else: s.hood(f, wc, hc)
        if cl != 'curved' : s.scr.append(dict(k='cl', o=f.at(0, 0, .0012), u=f.u, v=f.v, w=wc, h=hc))
        else: s.scr.append(dict(k='cl', o=f.at(0, 0, 0), u=f.u, v=f.v, w=wc, h=hc, bow=.028))
        T = k.get('top', 0); R = dict(k='rpm'); 
        if cl == 'one': add(0, 0, .055, 'rpm')
        elif cl == 'trio': add(0, 0, .056, 'rpm'); add(.1, -.008, .042, 'spd'); add(-.1, -.008, .042, 'aux')
        elif cl == 'twin': add(-.074, 0, .054, 'rpm'); add(.074, 0, .054, 'spd')
        elif cl == 'quad': add(.0, 0, .058, 'spd'); add(-.098, 0, .038, 'rpm'); add(.098, 0, .038, 'boost')
        elif cl == 'five': add(0, 0, .054, 'rpm'); add(.094, 0, .044, 'spd'); add(-.09, 0, .04, 'temp'); add(.152, -.012, .024, 'fuel'); add(-.15, -.012, .024, 'oil')
        elif cl == 'four': add(-.052, 0, .05, 'rpm'); add(.052, 0, .05, 'spd'); add(-.125, -.008, .024, 'temp'); add(.125, -.008, .024, 'fuel')
        elif cl == 'quadsq': add(-.066, .006, .05, 'rpm'); add(.066, .006, .05, 'spd')
        elif cl == 'r34': add(-.0, 0, .056, 'rpm'); add(.1, -.004, .046, 'spd'); add(-.098, .024, .026, 'temp'); add(-.098, -.032, .026, 'fuel')
        elif cl == 'mono': add(0, 0, .07, 'spd'); add(0, 0, .046, 'rpm')
        for d in s.dials:
            if d['k'] == 'rpm' and cl == 'mono': continue
            r = d['r']; g = f.sub(d['x'], d['y'], .001); t = 'rg'; M.lathe([(r + .006, 0), (r + .0055, .007), (r + .003, .009), (r + .0005, .007), (r - .001, .0005)], g, t, 48); M.lathe([(.0075, .001), (.0075, .009), (.0055, .0108), (0, .0112)], g, 'bt' if not k.get('thin') else 'ch', 20)
        # column and stalks
        s.column()
        if k.get('boost'): s.pod((s.drv + (.235 if s.id != 'cinque' else .2), s.yh - .03, s.zc - .0), .03, 'boost') if s.id == 'cinque' else s.pod((0.02, s.yb0 + .028, s.zc + .05), .028, 'boost')
        if k.get('pod3'): [s.pod((s.xe - .035 - i * .012, s.yb0 + .05 + i * .068, s.zc + .10 - i * .055), .027, kk) for i, kk in enumerate(('boost', 'oil'))]
        if k.get('dials2'): [s.pod((-.03 - i * .075, s.yh - .05, s.zc + .01), .027, kk) for i, kk in enumerate(('temp', 'oil', 'fuel'))]
        if k.get('pods'): pass
    def pod(s, p, r, kk): M = s.M; f = face(p, math.atan2(s.ey - p[1], p[2] - s.ez) * .8, math.atan2(s.ex - p[0], p[2] - s.ez) * .8); M.lathe([(0, -.045), (r * .8, -.042), (r + .006, -.02), (r + .006, .01), (r + .002, .012), (r, .002), (0, 0)], f, 'pl', 36); s.dials.append(dict(k=kk, r=r, o=f.at(0, 0, .002), u=f.u, v=f.v, own=1)); M.lathe([(.005, .002), (.005, .007), (0, .008)], f, 'bt', 14); M.tube([f.at(0, -r * .6, -.02), (p[0], p[1] - r - .02, p[2] + .02)], .009, 'pl')
    def hood(s, f, w, h):
        M, k = s.M, s.k; st = k['dash']; e = {'classic': 6, 'jdm': 5, 'wedge': 5, 'quadsq': 7, 'retro': 6, 'upright': 6, 'cocoon': 3.2, 'klassik': 3.4, 'retro5': 2.4}.get(st, 3.6); mt = 'a' if not k['sued'] else 'sd'; m = 72; reach = .058 if st not in ('klassik', 'classic') else .034
        o = lambda g, top=1.: np.array([(x, y if y > 0 else y * .96) for x, y in ell(w / 2 + g, h / 2 + g, m, e)])
        rows = [(.004, -.26, .95, -.075), (.016, -.14, 1, -.022), (.02, -.05, 1, -.004), (.021, .0, 1, 0), (.0195, reach - .006, 1, 0), (.015, reach, 1, 0), (.009, reach - .003, 1, 0), (.0065, reach - .014, 1, 0)]; G = []
        for g, z, sc, dy in rows: P = o(g); G.append([f.at(x * sc, y * sc + dy, z + (.016 * (y / (h / 2)) if z > .03 else 0) * (1 if st != 'klassik' else 0)) for x, y in P])
        M.loft(G, mt, closed_v=True, kind='closed'); I = [[f.at(x, y, z) for x, y in o(g)] for g, z in ((.0065, reach - .014), (.003, .02), (.001, .0005))]; M.loft(I, 'pl', closed_v=True, ref=f.at(0, 0, .05)); P = o(.001); M.plate(P, f, 'key', .0004)
        a = [i for i in range(m) if P[i][1] > -.2 * h]; Q = o(.0215); L = sorted([tuple(Q[i]) for i in a], key=lambda q: math.atan2(q[1], q[0])); M.stitch(respace([f.at(x, y, .02 + .008) for x, y in L], .02), lambda t: unit(f.u * math.cos(math.pi * t) + f.v * math.sin(math.pi * t) * 2)) if not k.get('chrome') else None
    def column(s):
        M, k = s.M, s.k; r = .021 if k.get('thin') else 1; hub = s.wp; a = hub + np.array([0, -.006, .045]); b = np.array([s.drv, hub[1] - .05 - .2 * max(0, s.zc - hub[2] - .1), s.zc + .05]); rr = [(math.copysign(abs(math.cos(t)) ** .6, math.cos(t)), math.copysign(abs(math.sin(t)) ** .6, math.sin(t))) for t in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
        if k.get('thin') or s.race: M.tube([a, b], .024, 'pl' if not s.race else 'dm', 20)
        else: M.tube([a, lerp(a, b, .12), b], [.033, .037, .042], 'pl', sec=[(x * 1.1, y * .8) for x, y in rr])
        if s.race and s.id != 'buggy': return
        c = lerp(a, b, .2)
        for sg, n in ((1, 2 if not k.get('thin') else 1), (-1, 1 if not k.get('thin') else 0)):
            for i in range(n): p = c + np.array([sg * .04, .012 - i * .026, .0]); e = p + np.array([sg * .118, .022 - i * .03, -.022]); M.tube([p, lerp(p, e, .5), lerp(p, e, .7), e], [.005, .0058, .0082, .0074] if not k.get('thin') else [.0035, .0035, .004, .008], 'pl' if not k.get('chrome') else 'ch', 12); M.tube([lerp(p, e, .8), lerp(p, e, .84)], .0086, 'me', 12) if not k.get('thin') else None
    # ── centre ──
    def centre(s):
        M, k = s.M, s.k; sc = k['sc']; st = k['dash']; s.cx = 0. if st not in ('driver', 'cocoon', 'wall') else .0; s.cvf = None; cy = math.atan2(s.ex, s.zc - s.ez) * (.55 if st in ('driver', 'cocoon', 'wall', 'slim') else .18); y0 = s.col(0)[2][2][1]; yb = s.col(0)[0][5][1]; zb = s.col(0)[0][6][0]
        if sc:
            w, h, kind, mt = sc; tilt = .16; bz = .008; x = 0.
            if mt == 'panel':
                f0 = s.cf; x0 = s.drv - s.cw / 2 - .006; ya = .16; u = np.array([-math.cos(ya), 0, -math.sin(ya)]); f = face(np.array([x0, 0, 0]) + u * w / 2 + np.array([0, f0.o[1], f0.o[2] + .0]), math.asin(f0.w[1]), ya); f = Frame(f.o, f.u, f.v, f.w); M.pad(rrect(w + .013, h + .014, .012), .014, f.sub(0, 0, -.0145), 'gl', .004); M.pad(rrect(.12, .05, .01), .06, f.sub(0, -.02, -.075), 'pl')
            elif mt in ('float', 'tablet'):
                y = min(yb + h * .5 - .035, s.ey - .045 - h / 2); y = max(y, yb - h * .55); f = face((x, y, zb - .012), tilt, cy); M.pad(rrect(w + .018, h + .018, .01), .011, f.sub(0, 0, -.0115), 'gl', .003); M.pad(rrect(w + .022, h + .022, .012), .006, f.sub(0, 0, -.0125), 'me' if mt == 'tablet' or st == 'ev' else 'pl', .002); M.pad(rrect(w * .35, h * .5, .01), .06, f.sub(0, -h * .3, -.07), 'pl')
                if st == 'ev': s.cvf = None
            elif mt == 'stack':
                f = face((x, yb - .035 - h / 2, zb - .035), .30, cy); M.pad(rrect(w + .016, h + .018, .01), .012, f.sub(0, 0, -.0125), 'gl', .003); M.pad(rrect(w + .03, h + .05, .02), .02, f.sub(0, -.004, -.03), 'cb')
            elif mt == 'top': f = face((x + .02, yb + h * .36, zb + .012), .12, cy); s.hood2(f, w, h)
            elif mt == 'tilt': y = min(yb + .012 - h * .28, s.ey - .06 - h / 2); f = face((x, y, zb - .014), .2, cy); M.pad(rrect(w + .02, h + .03, .01), .014, f.sub(0, -.004, -.0145), 'gl', .003)
            else: y = yb - .012 - h / 2 + (.012 if h > .13 else 0); f = face((x, y, zb - .012), .14, cy); P = rpoly([(-w / 2 - .02, h / 2 + .012), (w / 2 + .02, h / 2 + .012), (w / 2 + .012, -h / 2 - .016), (-w / 2 - .012, -h / 2 - .016)], .012); M.pad(P, .022, f.sub(0, 0, -.0225), 'pl', .005); M.pad(rrect(w + .01, h + .01, .006), .0012, f.sub(0, 0, -.0011), 'gl', .0004); [M.lathe([(.011, 0), (.011, .012), (.009, .014), (0, .014)], f.sub(x_, -h / 2 - .001, .0), 'me', 24) for x_ in ((-w / 2 - .004, w / 2 + .004) if s.off or st in ('jdm', 'driver') else ())]
            s.scr.append(dict(k='ce', kind=kind, o=f.at(0, 0, .0012), u=f.u, v=f.v, w=w, h=h)); s.sf = f; low = f.at(0, -h / 2 - .03)[1]
            if low < s.band(0, .5).o[1] + .022 and mt not in ('float', 'panel', 'tablet', 'top'):  # vents below or beside the screen
                yv = low - .012; s.cvf = lambda x: Frame(face((x, yv, zb - .012), .12, cy * .6).o, *(lambda q: (q.u, q.v, q.w))(face((0, 0, 0), .12, cy * .6))); P = rrect(.29 if k.get('cvent', 2) < 4 else .3, .066, .014); q = s.cvf(0.); M.pad(P, .03, q.sub(0, 0, -.032), 'b' if st != 'upright' else 'pl', .006); s.low = yv - .045
            else: s.low = min(low, s.band(0, 1.).o[1] - .01)
            if st == 'upright' or k.get('locks'): s.low -= .004
        else: s.low = s.band(0, 1.).o[1] - .012
        if s.race: return s.racepanel()
        ya = s.low; f = face((0, ya, zb - .012 - .006), .16, cy * .5); s.ctl = f; w = .22; row = 0.
        # control rows down the centre stack
        H = max(.06, min(.2, ya - (s.arm + .05))); P = rpoly([(-w / 2 - .02, .006), (w / 2 + .02, .006), (w / 2 + .004, -H), (-w / 2 - .004, -H)], .012); M.pad(P, .03, f.sub(0, 0, -.026), 'pl' if st != 'classic' else 'tr', .006); y = -.022; g = f.sub(0, 0, .004); s.low2 = f.at(0, -H)[1]
        def btn(x, y, w=.02, h=.011, m='bt', i='ic'): M.pad(rrect(w, h, .0025, 3), .004, g.sub(x, y), m, .001); M.pad(rrect(min(w * .4, .008), .0014, .0005, 2), .0004, g.sub(x, y, .0039), i, .0001)
        def knob(x, y, r=.017, m='me'): M.lathe([(r + .003, 0), (r + .003, .002), (r, .003), (r * .95, .018), (r * .85, .02), (0, .02)], g.sub(x, y), m, 32); M.pad(rrect(.0018, r * .5, .0005, 2), .0006, g.sub(x, y + r * .55, .0199), 'ic', .0002)
        if k.get('locks'): [M.pad(rrect(.036, .016, .003), .006, g.sub(x, y), 'bt', .0015) or M.pad(rrect(.01, .002, .0006, 2), .0005, g.sub(x, y, .0059), 'icr', .0002) for x in (-.05, 0, .05)]; y -= .027
        if k.get('v8'): [knob(sx * .055, y - .012 - i * .04, .013, 'dm') for sx in (1, -1) for i in range(4)]; [M.lathe([(.024, 0), (.024, .004), (.02, .006), (0, .006)], g.sub(0, y - .03), 'me', 32)]; y -= .16
        if k.get('toggles'):
            n = k['toggles']; M.pad(rrect(n * .03 + .012, .03, .006), .003, g.sub(0, y - .006), 'tr' if k['tr'] != 'paint' else 'gl', .001)
            for i in range(n): x = (i - (n - 1) / 2) * .03; M.pad(rrect(.011, .02, .003), .003, g.sub(x, y - .006, .003), 'dm', .001); M.tube([g.at(x, y - .006, .004), g.at(x, y + .002, .021)], [.0042, .0032], 'me', 12); M.tube([g.at(x + .0085, y - .017, .004), g.at(x + .0085, y + .002, .012)], .0014, 'me', 6) if s.k['dash'] == 'wedge' else None
            y -= .042
        if k.get('climate'): 
            for x in (-.068, 0, .068): M.lathe([(.027, 0), (.027, .008), (.024, .012), (.022, .014), (.02, .013), (0, .012)], g.sub(x, y - .014), 'me', 40); M.lathe([(.0165, .0132), (0, .0134)], g.sub(x, y - .014), 'gl', 24, 'open'); M.pad(rrect(.012, .003, .001, 2), .0004, g.sub(x, y - .014, .0134), 'icr' if x > 0 else 'ic', .0001)
            y -= .055
        if k.get('radio'):
            old = k['radio'] == 2; M.pad(rrect(.18, .045 if old else .05, .004), .005, g.sub(0, y - .015), 'gl' if not old else 'ch', .0015); M.pad(rrect(.095 if old else .13, .016, .002), .0008, g.sub(0, y - .007, .005), 'key', .0002); M.pad(rrect(.07, .002, .0005, 2), .0003, g.sub(0, y - .007, .0058), 'am2', .0001); [M.pad(rrect(.014, .008, .0015, 2), .003, g.sub(x, y - .028, .005), 'bt', .0008) for x in np.linspace(-.05, .05, 5)]; [M.lathe([(.011, 0), (.0105, .012), (.008, .013), (0, .013)], g.sub(x, y - .015, .005), 'dm' if not old else 'ch', 20) for x in (-.076, .076)]; y -= .058
        if k.get('knobs'): n = k['knobs']; [knob(x, y - .012) for x in ((-.066, 0, .066) if n == 3 else (-.08, .08))]; [btn(x, y - .012, .017) for x in (-.04, -.013, .013, .04)] if n == 2 else None; y -= .045
        if not any(k.get(q) for q in ('climate', 'knobs', 'v8', 'radio')): [btn(x, y, .022, .012) for x in np.linspace(-.09, .09, 7)]; btn(0, y - .02, .05, .01, 'gl', 'icr'); y -= .032
        if not k.get('radio') and st not in ('ev',): [btn(x, y - .002, .026, .01) for x in np.linspace(-.075, .075, 5)]
        if k.get('slim'): f2 = s.band(-s.drv, .5, .002); M.pad(rrect(.23, .032, .005), .004, f2, 'gl', .0015); s.scr.append(dict(k='pa', o=f2.at(0, 0, .0052), u=f2.u, v=f2.v, w=.22, h=.026))
        if st == 'retro5': pass
        if k.get('grab'): # passenger grab handle
            f2 = s.band(-s.drv - .02, .35, .0); M.tube(spl([f2.at(-.13, 0, -.005), f2.at(-.12, .004, .035), f2.at(-.05, .006, .045), f2.at(.05, .006, .045), f2.at(.12, .004, .035), f2.at(.13, 0, -.005)], 5), .0125, 'lt', 14); [M.tube([f2.at(x, .0055, .043), f2.at(x * 1.12, .0055, .0435)], .0138, 'tr' if k['tr'] in ('paint', 'body2') else 'me', 14) for x in (-.085, .085)]
        if st == 'beam': f2 = s.band(-s.drv + .02, .5, .0); [M.pad(rrect(.03, .085, .004), .02, s.band(x, .5, -.0), 'tr', .003) for x in (-s.drv + .2, -s.drv - .2)]; M.tube([s.band(x, .5, .022).o for x in np.linspace(-s.drv + .2, -s.drv - .2, 8)], .013, 'lt', 14); [M.lathe([(.0045, 0), (.0045, .003), (.003, .0035), (0, .002)], s.band(x, fy_, .001), 'me', 6) for x in np.linspace(-s.xe + .1, s.xe - .1, 14) for fy_ in (.12, .88) if abs(x - s.drv) > .17 and abs(x) > .16]
        if not s.race and k['dash'] not in ('classic', 'klassik', 'ev'): f2 = s.band(-s.drv, .5, .0012) if not k.get('grab') and not k.get('slim') else s.lower(-s.drv, .12, .001); s.scr.append(dict(k='nm', o=f2.at(0, 0, .0004), u=f2.u, v=f2.v, w=.13, h=.022))
    def hood2(s, f, w, h): M = s.M; P = rrect(w + .02, h + .024, .012); M.pad(P, .07, f.sub(0, 0, -.0705), 'a', .006); M.pad(rrect(w + .008, h + .008, .004), .0012, f.sub(0, 0, -.0011), 'gl', .0004)
    def racepanel(s):
        M, k = s.M, s.k; n = k.get('sw', 8); yb = s.col(0)[1][1][1]; zb = s.col(0)[0][6][0]; ya = .42; f = face((s.drv - s.cw / 2 - .15 if k['cl'] != 'wheel' else s.drv - .29, yb - .055, s.zc - .03), .28, ya); s.ctl = f; P = rrect(.19, .125, .012); M.pad(P, .012, f.sub(0, 0, -.012), 'cb', .003); M.tube([f.at(0, -.02, -.01), (f.o[0], yb - .1, s.zc + .1)], .012, 'me'); cs = ['red', 'gn', 'yl', 'bl', 'wt', 'og']
        for i in range(n):
            r, c = divmod(i, 4 if n > 8 else 4); x, y = (c - 1.5) * .042, .036 - r * .036; g = f.sub(x, y)
            if r == 0 and c < 2: M.pad(rrect(.028, .028, .004), .004, g, 'red' if c == 0 else 'dm', .001); M.tube([g.at(0, 0, .003), g.at(0, .008, .024)], [.004, .0033], 'me', 12)
            elif r == 2: M.lathe([(.013, 0), (.012, .013), (.0105, .015), (0, .015)], g, 'dm', 24); M.pad(rrect(.002, .009, .0006, 2), .0006, g.sub(0, .005, .0149), 'wt', .0002)
            else: M.lathe([(.0125, 0), (.0125, .003), (.0095, .004), (.0092, .009), (.008, .0105), (0, .011)], g, 'dm', 24); M.lathe([(.0085, .0094), (.0075, .011), (0, .0114)], g, cs[(i * 5 + r) % 6], 20)
            M.pad(rrect(.022, .005, .001, 2), .0005, g.sub(0, -.0165), 'wt' if (i % 3) else 'yl', .0002)
        s.low2 = yb - .2
        if k['cl'] == 'race': pass
        # fire pull, radio, brake bias
        g = f.sub(.075, -.075, -.004); M.lathe([(.016, 0), (.016, .004), (0, .004)], g, 'red', 20); M.tube([f.at(-.03, -.075, .01), f.at(.03, -.075, .01)], .008, 'red', 12)
        if k.get('codrv'): f2 = face((-s.drv + .1, s.yb0 - .07, s.zc + .0), .25, -.1); M.pad(rrect(.15, .09, .008), .03, f2.sub(0, 0, -.031), 'cb', .003); s.scr.append(dict(k='pa', o=f2.at(0, 0, .0006), u=f2.u, v=f2.v, w=.135, h=.075))
    def console(s):
        M, k = s.M, s.k
        if s.f1: return
        z1 = s.ez - .42; zf = s.zc + .08; hwc = .105 if not k.get('wide') else .15; arm = s.arm; mid = arm - .055; ytop = max(mid + .02, s.low2 + .01); Z = np.linspace(z1, zf, 34); top = lambda z: lerp(lerp(arm, mid, float(ss(s.ez + .06, s.ez + .12, z))), ytop, float(ss(s.zc - .24, s.zc - .02, z)) ** 1.2) if not s.race else s.fl + .14 + .1 * float(ss(s.zc - .3, s.zc, z)); s.ctop = top
        G = []
        for z in Z: y = top(z); w = hwc * (1 if not s.race else .8); G.append([(x * w, y + d, z) for x, d in ((1.25, -.5), (1.12, -.16), (1.04, -.045), (.98, -.012), (.88, 0), (.4, .002), (0, .002), (-.4, .002), (-.88, 0), (-.98, -.012), (-1.04, -.045), (-1.12, -.16), (-1.25, -.5))])
        M.loft(G, 'b' if not s.race else 'cb', ref=(0, 9, 0))
        if s.race:
            pass
        else:
            Q = [z for z in np.linspace(s.ez + .13, s.zc - .06, 14)]; M.loft([[(x * hwc * .78, top(z) + .0045 - (.004 if abs(x) == 1 else 0), z) for x in (-1, -.94, 0, .94, 1)] for z in Q], 'tr' if k['tr'] not in ('dark',) else 'pl', ref=(0, 9, 0)); [M.tube([(sg * hwc * .79, top(z) + .003, z) for z in Q], .002, 'me' if k['tr'] != 'dark' else 'pl', 6) for sg in (1, -1)]
            zA = np.linspace(z1, s.ez + .05, 8); M.loft([[(x * hwc * .93, arm + d + .004 - .012 * (i in (0, 7)), z) for x, d in ((-1, -.01), (-.9, .012), (-.5, .02), (0, .022), (.5, .02), (.9, .012), (1, -.01))] for i, z in enumerate(zA)], 'c', ref=(0, 9, 0)); [M.stitch([(sg * hwc * .7, arm + .0215, z) for z in zA[1:-1]], (0, 1, 0)) for sg in (1, -1)]
            for z in (s.ez + .19,): [M.lathe([(.037, .004), (.037, .008), (.033, .008), (.032, -.03), (0, -.03)], Frame((x, top(z), z), (1, 0, 0), (0, 0, -1), (0, 1, 0)), 'dm', 32) for x in ((.0,) if hwc < .12 else (-.045, .045))]
        s.shifter()
        if k.get('hydro'): x = -.0 if s.race else -.03; z = s.zc - .22; y = top(z) + .0; x = s.drv - .235; M.pad(rrect(.05, .1, .006), .05, Frame((x, y - .05, z), (1, 0, 0), (0, 0, 1), (0, 1, 0)), 'dm'); M.tube([(x, y, z), (x, y + .13, z + .012), (x, y + .19, z + .0)], .0085, 'me', 12); M.tube([(x, y + .19, z), (x, y + .31, z - .025)], .0155, 'mk' if 'mark' in k else 'red', 16)
    def shifter(s):
        M, k = s.M, s.k; sh = k['sh']; z = s.ez + .345 if sh != 'manual' else s.ez + .36; top = s.ctop; y = top(z) + .005; F = Frame((0, y, z), (-1, 0, 0), (0, 0, 1), (0, 1, 0)); up = np.array([0, 1., 0])
        if sh == 'none' or s.race and sh != 'seq': return
        if sh in ('manual', 'highman'):
            if sh == 'highman': z = s.zc - .1; y = s.low2 + .015; F = Frame((0, y, z), (-1, 0, 0), (0, .35, .94), (0, .94, -.35))
            L = .105 if k.get('shk') != 'long' else .25; L = .15 if k.get('chrome') and L < .2 else L; A = F.o; B = F.at(0, -.02 if L < .2 else -.12, L); M.lathe([(.05, 0), (.05, .004), (.044, .006)], F, 'me' if k['tr'] != 'dark' else 'pl', 36); n = 30; bt = []
            for i, (r, h) in enumerate(((.046, .003), (.040, .014), (.036, .022), (.028, .036), (.025, .044), (.017, .058), (.012, .064))): bt.append([F.at(0, -.02 * h / L, h) + (F.u * math.cos(a) + F.v * math.sin(a)) * r * (1 + .05 * math.cos(4 * a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)])
            M.loft(bt, 'lt', closed_v=True, ref=F.at(0, 0, 1)) if not k.get('thin') else M.loft(bt[:4], 'rb', closed_v=True, ref=F.at(0, 0, 1)); [M.stitch([p for p in np.array(bt)[:, j]], F.u * (1 if j == 0 else -1) + F.w * .3) for j in (0, n // 2)] if not k.get('thin') else None; M.tube([A, B], .006, 'ch' if k.get('chrome') else 'me', 12); d = unit(B - A)
            if k.get('shk') == 'ti': M.tube([B - d * .012, B, B + d * .02, B + d * .04, B + d * .048], [.011, .0165, .0195, .0175, .01], 'ti', 24)
            elif k.get('shk') == 'long': M.tube([B - d * .01, B + d * .01, B + d * .035, B + d * .045], [.009, .018, .018, .008], 'pl', 20)
            else: M.ball(B + d * .016, .0225, 'gl' if not k.get('chrome') else 'wt', 24); M.lathe([(.0125, 0), (0, .0008)], Frame(B + d * .0378, F.u, F.v, d), 'me', 20)
        elif sh in ('dct', 'lever', 'lever2', 'pistol'):
            M.pad(rrect(.075, .13, .014), .004, F.sub(0, 0), 'gl', .002); B = F.at(0, -.006, .045); M.tube([F.o, B], .011, 'lt', 14); h = .062 if sh != 'lever2' else .09; w = .02 if sh != 'pistol' else .015; sec = [(math.copysign(abs(math.cos(t)) ** .6, math.cos(t)) * w, math.copysign(abs(math.sin(t)) ** .6, math.sin(t)) * w * 1.25) for t in np.linspace(0, 2 * math.pi, 24, endpoint=False)]; P = [B, B + F.w * h * .3 - F.v * .004, B + F.w * h * .75 - F.v * .012, B + F.w * h * 1.0 - F.v * .016, B + F.w * h * 1.08 - F.v * .016]
            M.tube(P, [.55, .85, 1.05, .95, .5], 'lt' if sh != 'pistol' else 'tr', sec=sec, up=(0, 0, 1)); M.pad(rrect(.022, .03, .006), .003, Frame(P[-1] - F.w * .001, F.u, F.v, F.w), 'me', .001); M.pad(rrect(.004, .03, .001, 2), .0005, F.sub(.026, 0, .004), 'icr', .0002)
            if sh == 'lever2': f2 = F.sub(.075, -.02); M.tube([f2.o, f2.at(0, -.01, .07)], .0065, 'me'); M.tube([f2.at(0, -.01, .07), f2.at(0, -.012, .1)], [.012, .013], 'bt', 14)
        elif sh in ('row', 'flip', 'nub', 'gate3', 'stub'):
            f = F.sub(0, .02); M.pad(rrect(.085, .15, .014), .005, f, 'gl' if sh != 'gate3' else 'me', .002)
            if sh == 'gate3': [(M.pad(rrect(.012, .028, .004), .012, f.sub(x, .01, .004), 'me', .003), M.pad(rrect(.006, .0015, .0005, 2), .0004, f.sub(x, -.018, .005), 'ic', .0001)) for x in (-.022, 0, .022)]
            elif sh == 'nub': M.pad(rrect(.034, .05, .01), .018, f.sub(0, .02, .004), 'me', .005); [M.pad(rrect(.02, .012, .003), .002, f.sub(0, -.02 - i * .018, .005), 'bt', .0008) for i in range(3)]
            elif sh == 'stub': M.tube([f.at(0, .02, .004), f.at(0, .015, .05)], .009, 'lt'); M.tube([f.at(0, .015, .05), f.at(0, .01, .1)], [.016, .019], 'lt', 18)
            else: [M.pad(rrect(.05, .019, .004), .004, f.sub(0, .05 - i * .026, .004), 'bt' if i else 'gl', .001) or M.pad(rrect(.008, .0018, .0005, 2), .0004, f.sub(0, .05 - i * .026, .0079), 'icr' if i == 0 else 'ic', .0001) for i in range(4)]
            if sh == 'flip': g = f.sub(0, -.005, .006); M.lathe([(.018, 0), (.018, .006), (0, .007)], g, 'red', 28); M.pad(rpoly([(-.022, -.026), (.022, -.026), (.027, .02), (0, .034), (-.027, .02)], .005), .006, Frame(g.at(0, .045, .026), g.u, unit(g.v * .5 + g.w), unit(g.w * .5 - g.v)), 'red', .002)
        elif sh == 'dial': M.pad(rrect(.1, .12, .02), .004, F, 'gl', .002); M.lathe([(.034, .003), (.034, .02), (.031, .025), (.026, .026), (.024, .0235), (0, .0235)], F, 'me', 48); M.pad(rrect(.008, .0018, .0006, 2), .0004, F.sub(0, .012, .0235), 'icr', .0001)
        elif sh == 'stalk': f = s.ctl; p = s.wp + np.array([-.05, -.0, .07]); M.tube([p, p + np.array([-.1, .012, -.012])], [.0055, .0075], 'me', 12); M.pad(rrect(.09, .14, .018), .006, F, 'gl', .003); M.pad(rrect(.05, .075, .012), .004, F.sub(0, -.005, .005), 'bt', .0015)
        elif sh == 'seq': p = np.array([s.drv - .17, s.yb0 - .33, s.zc - .1]) if s.k['dash'] in ('rally', 'tube') else np.array([.02, top(s.ez + .42), s.ez + .42]); q = np.array([s.drv - .2, s.wp[1] - .01, s.zw + .03]) if s.k['dash'] in ('rally', 'tube') else p + np.array([.03, .3, -.03]); M.pad(rrect(.07, .12, .01), .07, Frame(p - np.array([0, .04, 0]), (1, 0, 0), (0, 0, 1), (0, 1, 0)), 'dm'); M.tube([p, lerp(p, q, .6), q], .0095, 'me', 14); d = unit(q - p); M.tube([q - d * .01, q, q + d * .035, q + d * .05], [.012, .02, .022, .012], 'mk' if 'mark' in s.k else 'bt', 22)
    def feet(s):
        M = s.M; k = s.k; y = s.fl; z = s.zc + .26; z = min(z, s.zg(0) + .02); L = [(-.09, .055, .15, 'g'), (.02, .085 if s.k['sh'] != 'manual' else .06, .065, 'b')] + ([(.13, .06, .065, 'c')] if s.k['sh'] in ('manual', 'highman') or s.race else [])
        for x, w, h, _ in L: p = np.array([s.drv + x, y + .15, z]); f = Frame(p, (-1, 0, 0), (0, .85, .5), (0, .5, -.85)); M.pad(rrect(w, h, .008), .008, f, 'me' if s.race or not s.off else 'rb', .002); [M.lathe([(.005, 0), (.0045, .003), (0, .003)], f.sub(a * w * .25, b * h * .25, .008), 'rb', 10) for a in (-1, 1) for b in (-1, 0, 1)]; M.tube([f.at(0, 0, -.004), p + np.array([0, .18, .1])], .008, 'dm')
        M.box((s.drv, y + .008, s.ez + .5), (.36, .012, .42), 'cr' if not s.race else 'dm', .004)
    # ── steering wheels: built facing the driver, u = driver's right ──
    def bar(s, P, W, T, mat, f, dome=.3):
        G = []; P = [np.asarray(p, float) for p in P]; n = len(P)
        for i in range(n): d = unit(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]); sd = np.cross(d, f.w); sd = unit(sd); w, t = W[i] / 2, T[i] / 2; G.append([P[i] + sd * a * w + f.w * b * t for a, b in ((-1, -.6), (-.96, .3), (-.75, .85), (-.3, 1.), (.3, 1.), (.75, .85), (.96, .3), (1, -.6), (.7, -1), (-.7, -1))])
        s.M.loft(G, mat, closed_v=True, kind='closed', caps=True)
    def rim(s, P, f, ra, rb, seg, thick=None, stitch=True):
        """P closed 2D path; seg [(from, to, mat)] in turns starting at 12 o'clock clockwise"""
        P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([P, P[:1]]), axis=0), axis=1))]; N = 120; t = np.linspace(0, L[-1], N, endpoint=False); Q = np.stack([np.interp(t, L, np.r_[P[:, i], P[0, i]]) for i in (0, 1)], 1); a = np.arctan2(Q[:, 0], Q[:, 1]) / (2 * math.pi) % 1; o = np.argsort(a); Q, a = Q[o], a[o]; T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None]; Nn = np.stack([T[:, 1], -T[:, 0]], 1); Nn *= np.sign((Nn * Q).sum(1))[:, None]; C = [(math.cos(x), math.sin(x)) for x in np.linspace(0, 2 * math.pi, 16, endpoint=False)]; R = []
        for i in range(N):
            k = 1 if thick is None else thick(a[i]); R.append([f.at(*(Q[i] + Nn[i] * c * ra * k), e * rb * k) for c, e in C])
        R = np.array(R)
        for a0, a1, m in seg: idx = [i % N for i in range(int(round(a0 * N)), int(round(a1 * N)) + 1)]; s.M.loft(R[idx], m, closed_v=True, kind='closed'); 
        if len(seg) > 1:
            for a0, _, _ in seg: i = int(round(a0 * N)) % N; s.M.loft([[lerp(R[i].mean(0), p, 1.02) + (R[(i + 1) % N].mean(0) - R[i].mean(0)) * q * .12 for p in R[i]] for q in (-1, 1)], 'key', closed_v=True, kind='closed')
        if stitch: s.M.stitch([R[i % N][8] * 1. for i in range(N + 1)], lambda t: -np.append(Nn[int(t * N) % N], 0) @ np.array([f.u, f.v, f.w]) + f.w * .4, gap=.0075)
        return Q, a
    def at_rim(s, Q, a, deg): i = np.argmin(np.abs((a - deg / 360 + .5) % 1 - .5)); return Q[i]
    def emblem(s, f, r=.017): M = s.M; M.lathe([(r, 0), (r, .0025), (r * .92, .0035), (r * .84, .002), (0, .002)], f, 'ch', 32); M.pad(rpoly([(-r * .5, r * .32), (r * .5, r * .32), (r * .28, -.0), (0, -r * .5), (-r * .28, 0)], .001, 2), .0012, f.sub(0, 0, .002), 'gl', .0004)
    def wheel(s):
        M, k = s.M, s.k; M.sec = 'steer'; f = W_(); wh = k['wh']; R = .182; ra, rb = .0145, .0165; grip = 'lt' if not k['sued'] else 'sd'; gt = lambda a: 1 + .13 * max(math.exp(-((a - .16) / .07) ** 2), math.exp(-((a - .84) / .07) ** 2)); mt = 'me' if k['tr'] not in ('carbon', 'dark', 'gloss') else 'cb' if k['tr'] == 'carbon' else 'dm'
        def flat(R=R, c=-.80, e=2.): P = [(R * math.sin(t), R * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 160, endpoint=False)]; b = c * R; return [(x * (1 + .0 * (y < b)), y if y > b else b + (y - b) * .12) for x, y in P]
        def podz(px=.062, py=-.002, n=3, dep=.004, m='gl'): # thumb switch pads
            for sg in (1, -1):
                g = f.sub(sg * px, py, dep); M.pad(rrect(.04, .046, .012), .006, g, m, .002); [M.pad(rrect(.014, .011, .003), .0026, g.sub(x, y, .0055), 'bt', .0008) for x in (-.009, .009) for y in (-.0135, .0135)]; M.lathe([(.0055, 0), (.0055, .004), (0, .0045)], g.sub(0, 0, .0055), 'me', 16); [M.pad(rrect(.005, .0012, .0003, 2), .0003, g.sub(x, y, .008), 'ic', .0001) for x in (-.009, .009) for y in (-.0135, .0135)]
        def paddle(m='me', L=.1, big=1.):
            for sg in (1, -1): P = [(sg * x, y) for x, y in ((.062, -.012), (.105, -.018), (.148, -.02), (.158, .005), (.15, L * .62), (.128, L * .82), (.112, L * .55), (.075, .022))]; M.pad(rpoly([(x * big, y) for x, y in P], .006, 3), .0042, f.sub(0, .008, -.034), m, .0014, tess=True)
        def shield(w, h, d, m='lt', z=-.012): P = rpoly([(-w, h * .7), (w, h * .7), (w * 1.05, .1 * h), (w * .55, -h), (-w * .55, -h), (-w * 1.05, .1 * h)], .018, 6); M.pad(P, d, f.sub(0, 0, z), m, .008, dome=.006); return P
        if wh in ('gt', 'square', 'hex', 'clean', 'off'):
            P = flat() if wh in ('gt', 'clean') else [(.184 * a, .172 * b) for a, b in ell(1, 1, 160, 2.55)] if wh == 'square' else flat(R, -.74) if wh == 'hex' else flat(.187, -2)
            top = 'cb' if k['tr'] == 'carbon' and wh in ('gt', 'hex') and not k['sued'] else grip; seg = [(-.07, .07, top), (.07, .41, 'lp' if not k['sued'] else 'sd'), (.41, .59, top), (.59, .93, 'lp' if not k['sued'] else 'sd')]; seg = [(-.012, .012, 'mk'), (.012, .07, top)] + seg[1:3] + [(.59, .93, seg[3][2]), (.93, .988, top)] if 'mark' in k else seg; Q, a = s.rim(P, f, ra, rb, seg, gt); w = .05 if wh != 'off' else .058
            shield(w, .046, .03) if wh != 'hex' else M.pad(rpoly([(-.052, .03), (-.03, .046), (.03, .046), (.052, .03), (.044, -.03), (.0, -.054), (-.044, -.03)], .008), .03, f.sub(0, 0, -.012), 'lt', .007, dome=.004); s.emblem(f.sub(0, .004, .0245), .015)
            for sg in (1, -1): p = s.at_rim(Q, a, 90 * sg + (4 * sg)); s.bar([f.at(sg * .035, .002, -.012), f.at(sg * .075, .0, -.008), f.at(sg * .12, -.002, -.003), f.at(p[0] * .97, p[1], 0)], [.062, .056, .038, .032], [.016, .014, .013, .012], 'pl', f); s.bar([f.at(sg * .088, -.018, -.001), f.at(sg * .125, -.02, .004), f.at(p[0] * .95, p[1] - .012, .004)], [.012, .01, .008], [.008, .008, .006], mt, f)
            if wh in ('gt', 'square', 'off') : 
                for sg in ((1, -1) if wh != 'gt' or k['dash'] in ('super', 'wide') or s.id in ('sora5',) else (0,)): p = s.at_rim(Q, a, 180 - 24 * sg); s.bar([f.at(sg * .016, -.035, -.012), f.at(sg * .03, -.08, -.008), f.at(p[0] * .97, p[1] * .97, 0)], [.03 if sg else .05, .018 if sg else .036, .02 if sg else .034], [.014, .012, .01], mt, f)
            elif wh == 'hex': [s.bar([f.at(sg * .02, -.035, -.012), f.at(sg * .034, -.08, -.008), f.at(s.at_rim(Q, a, 180 - 22 * sg)[0], s.at_rim(Q, a, 180 - 22 * sg)[1] * .97, 0)], [.022, .014, .018], [.014, .012, .01], mt, f) for sg in (1, -1)]
            else: s.bar([f.at(0, -.035, -.012), f.at(0, -.09, -.008), f.at(0, -.146, 0)], [.045, .026, .03], [.014, .012, .01], mt, f)
            if wh != 'clean': podz()
            if k.get('knob'): g = f.sub(.052, -.062, -.004); M.lathe([(.016, 0), (.016, .008), (.013, .011), (0, .011)], g, 'dm', 28); M.pad(rrect(.008, .026, .003), .009, g.sub(0, 0, .009), 'red', .002); g = f.sub(-.052, -.062, -.004); M.lathe([(.017, 0), (.017, .006), (.014, .008), (0, .0085)], g, 'red', 32)
            if s.id in ('bayern3', 'bayern4'): [M.pad(rrect(.024, .013, .004), .006, f.sub(sg * .066, .034, .004), 'red', .002) for sg in (1, -1)]
            if wh in ('gt',) and s.id in ('stall500', 'sternGT', 'sternC', 'auren', 'vgt3'): [(M.lathe([(.016, 0), (.016, .01), (.013, .012), (0, .012)], f.sub(sg * .062, -.056, -.004), 'me', 28), M.lathe([(.011, .0121), (0, .0124)], f.sub(sg * .062, -.056, -.004), 'gl', 20, 'open')) for sg in (1, -1)]
            paddle('me' if k['tr'] != 'carbon' else 'cb', .1 if k['dash'] not in ('super', 'wedge') else .13, 1. if s.id != 'golf' else .92) if k['sh'] not in ('manual', 'highman') and wh != 'off' else None
        elif wh in ('round3', 'sport3', 'dish', 'lux', 'classic', 'wood'):
            thin = wh in ('classic', 'wood'); R2 = .19 if thin else .182 if wh != 'dish' else .172; P = [(R2 * math.sin(t), R2 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 160, endpoint=False)]; dep = {'dish': -.055, 'wood': -.045, 'classic': -.03}.get(wh, -.012); gm = 'wd' if wh == 'wood' else 'lt' if not (k['sued'] or wh == 'dish') else 'sd'; seg = [(0, 1, gm)] if 'mark' not in k else [(-.012, .012, 'mk'), (.012, .988, gm)]; Q, a = s.rim(P, f, .0105 if thin else ra, .0115 if thin else rb, seg, None if thin else gt, wh != 'wood')
            if wh == 'round3': shield(.05, .046, .03); s.emblem(f.sub(0, .004, .0245), .015); podz() if k['cl'] not in () else None
            elif wh == 'sport3': M.lathe([(.056, -.014), (.056, .004), (.05, .014), (.03, .02), (0, .021)], f, 'lt', 48); s.emblem(f.sub(0, 0, .0205), .015)
            elif wh == 'lux': P2 = rpoly([(-.075, .035), (.075, .035), (.08, 0), (.055, -.05), (-.055, -.05), (-.08, 0)], .022, 6); M.pad(P2, .034, f.sub(0, 0, -.012), 'c', .01, dome=.008); s.emblem(f.sub(0, 0, .03), .017); podz(.098, .0)
            else: M.lathe([(.034, dep - .006), (.034, dep + .012), (.028, dep + .02), (.0, dep + .021)], f, 'pl' if not thin else 'ch' if wh == 'wood' else 'pl', 40); s.emblem(f.sub(0, 0, dep + .0205), .016); [M.lathe([(.0035, 0), (.0035, .002), (0, .002)], f.sub(.044 * math.cos(t), .044 * math.sin(t), dep + .004), 'ch', 8) for t in np.linspace(0, 2 * math.pi, 7)[:-1]]; M.lathe([(.05, dep - .004), (.05, dep + .004), (.03, dep + .005)], f, 'ch' if wh == 'wood' else 'dm', 40)
            for A in ((90, 270, 180) if wh != 'classic' else (90, 270, 180)):
                p = s.at_rim(Q, a, A + (6 if A == 90 else -6 if A == 270 else 0)); d = unit(np.array([*p, 0.]))[:2]; m = {'dish': 'gl', 'wood': 'ch', 'classic': 'pl', 'sport3': 'lt', 'lux': 'pl'}.get(wh, 'pl'); w0 = {'dish': .03, 'wood': .032, 'classic': .03}.get(wh, .05 if A != 180 else .04); w1 = {'dish': .03, 'wood': .026, 'classic': .024}.get(wh, .034)
                s.bar([f.at(*(d * .03), dep), f.at(*(d * .08), dep * .95), f.at(*(d * R2 * .75), dep * .45), f.at(*(p * .97), 0)], [w0, lerp(w0, w1, .4), w1, w1], [.013 if not thin else .005, .012 if not thin else .005, .011 if not thin else .005, .01 if not thin else .005], m, f)
                if wh in ('dish', 'wood', 'classic'): [M.lathe([(.0075 - i * .0008, .0), (.0065 - i * .0008, .0012), (.006 - i * .0008, .0005), (0, .0004)], f.sub(*(d * (.075 + i * .026)), dep * (.95 - i * .22) + (.0065 if not thin else .0028)), 'key', 16) for i in range(3)]
                elif wh != 'lux': s.bar([f.at(*(d * .09), .001), f.at(*(d * R2 * .75), .004), f.at(*(p * .95), .004)], [.013, .011, .012], [.006, .006, .006], mt, f)
            if wh == 'round3' and k['sh'] not in ('manual',): paddle(mt)
            if wh == 'round3' and s.id in ('stahlRS', 'stahlTS'): g = f.sub(.058, -.056, -.004); M.lathe([(.015, 0), (.015, .009), (.0125, .011), (0, .011)], g, 'me', 28); M.lathe([(.006, .011), (.006, .013), (0, .0132)], g, 'red', 16)
        elif wh == 'halo': s.halo(f)
        elif wh == 'yoke': P = [(.178 * a, .135 * b) for a, b in ell(1, 1, 160, 3.2)]; Q, a = s.rim(P, f, ra * 1.05, rb, [(0, 1, 'c')], None); M.pad(rrect(.13, .062, .024), .026, f.sub(0, 0, -.01), 'c', .008, dome=.005); [s.bar([f.at(sg * .055, 0, 0), f.at(sg * .11, 0, .0), f.at(sg * .17, 0, 0)], [.045, .034, .034], [.014, .012, .012], 'pl', f) for sg in (1, -1)]; [M.lathe([(.011, 0), (.011, .005), (0, .006)], f.sub(sg * .098, .0, .004), 'me', 24) for sg in (1, -1)]; M.tube([f.at(-.06, -.02, .017), f.at(.06, -.02, .017)], .0014, 'am', 6)
        elif wh == 'rally': P = [(.175 * math.sin(t), .175 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 160, endpoint=False)]; Q, a = s.rim(P, f, .015, .0165, [(-.014, .014, 'mk'), (.014, .986, 'sd')]); M.lathe([(.05, -.05), (.05, -.04), (.042, -.036), (0, -.036)], f, 'dm', 40); [s.bar([f.at(*(np.array(d) * .03), -.044), f.at(*(np.array(d) * .1), -.034), f.at(*(np.array(d) * .17), 0)], [.032, .028, .03], [.005] * 3, 'pl', f) for d in ((1, .06), (-1, .06), (0, -1))]; M.pad(rrect(.13, .05, .01), .012, f.sub(0, .002, -.036), 'cb', .003); [(M.lathe([(.0095, 0), (.0095, .003), (.0075, .009), (0, .0095)], f.sub(x, .003, -.0245), m, 20)) for x, m in ((-.048, 'red'), (-.016, 'yl'), (.016, 'bl'), (.048, 'gn'))]; paddle('cb') if s.id == 'btcc' else None
        elif wh in ('race', 'formula'):
            F1 = wh == 'formula'; rx, ry = (.142, .088) if F1 else (.15, .105); top = .6 if not F1 else .95
            for sg in (1, -1): g = [(sg * x, y) for x, y in ((rx * .82, ry * 1.0), (rx * .99, ry * .78), (rx * 1.04, ry * .3), (rx * 1.0, -ry * .3), (rx * .94, -ry * .85), (rx * .74, -ry * 1.08))]; pp = spl([(x, y, 0) for x, y in g], 6); n = len(pp); M.tube([f.at(p[0], p[1], .004) for p in pp], [.0105 + .0065 * math.sin(math.pi * i / (n - 1)) ** .7 for i in range(n)], 'sd', 18, up=(0, 0, 1)); M.stitch([f.at(p[0] - sg * .0165, p[1], .008) for p in pp[4:-4]], (-sg * -1, 0, -.6))
            P = rpoly([(-rx * .84, ry), (rx * .84, ry), (rx * .93, ry * .2), (rx * .8, -ry * 1.0), (rx * .4, -ry * 1.12), (-rx * .4, -ry * 1.12), (-rx * .8, -ry * 1.0), (-rx * .93, ry * .2)], .02, 5); M.pad(P, .016, f.sub(0, 0, -.012), 'cb', .004); sw, shh = (.118, .07) if F1 else (0, 0); L = []
            if F1: g = f.sub(0, .022, .004); M.pad(rrect(sw + .01, shh + .01, .006), .004, g, 'gl', .0015); s.scr.append(dict(k='cl', o=g.at(0, 0, .0045), u=g.u, v=g.v, w=sw, h=shh, st=1)); [M.lathe([(.0032, 0), (.0032, .002), (0, .003)], f.sub((i - 7) * .0085, .066 if ry < .1 else .07, .004), ['gn', 'gn', 'gn', 'gn', 'gn', 'red', 'red', 'red', 'red', 'red', 'bl', 'bl', 'bl', 'bl', 'bl'][i], 10) for i in range(15)]
            cs = ['red', 'yl', 'gn', 'bl', 'og', 'wt']; B = [(sx * (rx * .68), y) for sx in (1, -1) for y in ((.06, .032, .004, -.024) if not F1 else (.052, .026, .0, -.026))] + [(sx * rx * .36, y) for sx in (1, -1) for y in ((.06, .03) if not F1 else (-.03,))]
            for i, (x, y) in enumerate(B): g = f.sub(x, y, .004); M.lathe([(.0098, 0), (.0098, .003), (.0076, .004), (.0074, .008), (0, .0095)], g, 'dm', 22); M.lathe([(.007, .0083), (.0055, .0098), (0, .0102)], g, cs[(i * 7 + i // 4) % 6], 18); M.pad(rrect(.016, .0042, .001, 2), .0004, g.sub(0, .0135), 'wt', .0001)
            for x, y, m in ((-.062, -.062, 'red'), (0, -.068, 'yl'), (.062, -.062, 'bl')) if not F1 else ((-.066, -.062, 'red'), (-.024, -.066, 'yl'), (.024, -.066, 'bl'), (.066, -.062, 'gn')): g = f.sub(x, y, .004); M.lathe([(.0145, 0), (.014, .009), (.0115, .012), (0, .012)], g, 'dm', 30); M.pad(rrect(.005, .02, .0015), .005, g.sub(0, 0, .0118), m, .001)
            if not F1: M.lathe([(.03, .004), (.03, .008), (.024, .0095), (0, .0095)], f.sub(0, .008), 'dm', 32); s.emblem(f.sub(0, .008, .0095), .016)
            paddle('cb', .09, .95)
        M.sec = 'cab'
    def place(s):
        """wheel pose: rim top frames the instruments from the driver's eye"""
        k = s.k; hc = .12; yc = s.yh - .02 - hc / 2; t = (s.zw - s.ez) / (s.zc - s.ez); y = s.ey + (yc - s.ey) * t; s.tilt = .36 if not s.off else .44; s.wp = np.array([s.drv, y - .092 - (.01 if s.off else 0), s.zw]) 
        if s.race: s.wp = np.array([s.drv, y - .11, s.zw - .03]); s.tilt = .24
        if k['wh'] == 'formula': s.wp = np.array([s.drv, s.ey - (.275 if s.f1 else .235), s.ez + (.50 if s.f1 else .47)]); s.tilt = .3
        if k['wh'] == 'yoke': s.wp[1] += .02
    def build(s):
        if s.k.get('clear'): return s.concept()
        s.place(); s.shell(); s.doors(); s.dash(); s.cx = 0.; s.cluster(); s.centre(); s.vents(); s.console(); s.feet(); s.extras(); s.details(); s.wheel()
    # ── see-through electric concept ──
    def concept(s):
        M, k = s.M, s.k; s.place(); s.wp = s.wp + np.array([0, -.012, .0]); s.shell(); s.doors(); xe = s.xe; clr = lambda on=1: setattr(M, 'sec', 'clr' if on else 'cab')
        # floating blade across the car, clear panels above and below it
        X = np.linspace(-xe, xe, 61); yb = lambda x: min(s.yb0, s.yg(x)) - .028 - .010 * (x / xe) ** 2; zb = lambda x: s.zb0 + .012 + .05 * abs(x / xe) ** 3
        blade = [(.150, .004), (.12, .013), (.06, .017), (.015, .012), (.0, .0), (.012, -.016), (.05, -.026), (.10, -.024), (.15, -.012)]; G = np.array([[(x, yb(x) + b, zb(x) + a) for a, b in blade] for x in X]); M.loft(G, 'sd2' if 0 else 'a', closed_v=True, kind='closed'); M.stitch(respace([(x, yb(x) + .0155, zb(x) + .035) for x in X], .02), (0, 1, -.3))
        M.tube([(x, yb(x) - .001, zb(x) - .0015) for x in X], .0022, 'am', 8); M.tube([(x, yb(x) - .0235, zb(x) + .035) for x in X], .003, 'me', 8)
        clr(); M.loft([[(x, yb(x) + .006, zb(x) + .14), (x, lerp(yb(x), s.yg(x), .5) + .004, lerp(zb(x) + .14, s.zg(x), .5)), (x, s.yg(x) - .012, s.zg(x) + .01)] for x in X], 'cg', ref=(0, 9, s.zc)); M.loft([[(x, yb(x) - .018, zb(x) + .10), (x, yb(x) - .12, zb(x) + .085), (x, yb(x) - .21, zb(x) + .15), (x, yb(x) - .27, zb(x) + .27)] for x in X[4:-4]], 'cg', ref=(0, s.ey - .2, s.ez)); clr(0)
        [M.tube([(x, yb(x) - .02, zb(x) + .10), (x, yb(x) - .12, zb(x) + .087), (x, yb(x) - .21, zb(x) + .152), (x, yb(x) - .27, zb(x) + .272)], .0045, 'me', 10) for x in (-.52, -.2, .2, .52)]
        # one curved sheet of glass carries every display
        x0, x1 = s.drv + .185, -.36; h = .118; yc = yb(0) + .03 + h / 2; yc = min(yc, s.ey - .15); cz = s.zc - .012; at = lambda x, y, o=0.: np.array([x, yc + y, cz + .030 * ((x - (x0 + x1) / 2) / .3) ** 2 * -.6 + .02 - o + y * .2]); XS = np.linspace(x0, x1, 40); clr()
        M.loft([[at(x, y, 0) for y in np.linspace(-h / 2, h / 2, 6)] for x in XS], 'cs', ref=(0, s.ey, s.ez)); clr(0); E = [at(x, h / 2) for x in XS]; M.tube(E, .0016, 'am', 8); M.tube([at(x, -h / 2) for x in XS], .0024, 'me', 8); [M.tube([at(x, -h / 2), at(x, h / 2)], .0018, 'me', 8) for x in (x0, x1)]; [M.tube([at(x, -h / 2 + .002, -.002), (x, yb(x) + .012, zb(x) + .03)], .006, 'me', 10) for x in (s.drv + .12, s.drv - .12, -.02, -.28)]
        def scr(xc, w, hh, **o):
            a, b = at(xc + w / 2, 0), at(xc - w / 2, 0); u = unit(b - a); v = unit(np.array([0, 1, .2])); v = unit(v - u * (v @ u)); c = (a + b) / 2; n = np.cross(u, v); n = n if n[2] < 0 else -n; s.scr.append(dict(o=c + n * .0045, u=u, v=v, w=w, h=hh, add=1, **o))
        s.cw = .34; scr(s.drv, .34, .104, k='cl'); scr(-.02, .26, .104, k='ce', kind='nav'); scr(-.27, .15, .104, k='ce', kind='g')
        # floating console: clear slab, light in the edges, turned metal controller
        z1, z2 = s.ez + .02, s.zb0 + .12; top = lambda z: s.arm - .03 + .10 * float(ss(s.zc - .3, s.zc + .1, z)); s.ctop = top; Z = np.linspace(z1, z2, 26); w = .088; clr(); M.loft([[(sg * a, top(z) + b, z) for sg, a, b in ((1, w, -.02), (1, w, 0), (1, w * .5, .001), (1, 0, .001), (-1, w * .5, .001), (-1, w, 0), (-1, w, -.02))] for z in Z], 'cs', ref=(0, 9, 0)); clr(0)
        [M.tube([(sg * w, top(z) + .001, z) for z in Z], .0021, 'am', 8) for sg in (1, -1)]; [M.tube([(sg * w, top(z) - .02, z) for z in Z], .0035, 'me', 8) for sg in (1, -1)]; [M.tube([(sg * .05, top(z) - .02, z), (sg * .06, s.fl, z - .03)], .011, 'me', 14) for sg in (1, -1) for z in (s.ez + .1, s.ez + .42)]
        A = np.linspace(s.ez - .40, s.ez + .04, 10); M.loft([[(x * .085, s.arm - .012 + d - .012 * (i in (0, 9)), z) for x, d in ((-1, -.03), (-1, -.006), (-.85, .012), (-.4, .018), (.4, .018), (.85, .012), (1, -.006), (1, -.03))] for i, z in enumerate(A)], 'c', ref=(0, 9, 0)); [M.stitch([(sg * .062, s.arm + .0045, z) for z in A[1:-1]], (0, 1, 0)) for sg in (1, -1)]
        z = s.ez + .26; F = Frame((0, top(z) + .002, z), (-1, 0, 0), (0, 0, 1), (0, 1, 0)); M.lathe([(.040, 0), (.040, .003), (.037, .004)], F, 'am', 48); M.lathe([(.035, .001), (.035, .021), (.0325, .025), (.027, .026), (.025, .0235), (0, .0235)], F, 'me', 56); [M.tube([F.at(.0352 * math.cos(a), .0352 * math.sin(a), .004), F.at(.0352 * math.cos(a), .0352 * math.sin(a), .02)], .0008, 'dm', 5) for a in np.linspace(0, 2 * math.pi, 56, endpoint=False)]; M.lathe([(.017, .0236), (.017, .0246), (.0, .0248)], F, 'gl', 32); M.pad(rrect(.007, .0016, .0006, 2), .0004, F.sub(0, .02, .0236), 'am', .0001)
        f2 = F.sub(0, .092, .0); [M.pad(rrect(.022, .034, .006), .004, f2.sub(x, 0, 0), 'gl', .0014) or M.pad(rrect(.009, .0016, .0006, 2), .0004, f2.sub(x, 0, .004), 'ic', .0001) for x in (-.03, 0, .03)]
        s.feet(); s.skate(); s.wheel()
    def skate(s):
        """the platform under the glass: battery, motors, shafts, arms, cables"""
        M, c = s.M, s.c; wb, gc = s.car['shape']['wb'], s.car['shape']['gc']; hw = c['hw']; R = s.car['shape']['wr']; L = wb / 2 - .46; W = hw - .27; y0, y1 = gc + .012, s.fl - .012; H = y1 - y0; T = Frame((0, y0, 0), (1, 0, 0), (0, 0, 1), (0, 1, 0)); M.pad(rrect(W * 2, L * 2, .06), H, T, 'bat', .008)
        for sg in (1, -1): # cell modules seen through the sills
            for i in range(12): z = lerp(-L + .1, L - .1, i / 11); f = Frame((sg * W, y0 + H / 2, z), (0, 0, sg), (0, 1, 0), (sg, 0, 0)); M.pad(rrect((L * 2 - .2) / 11 - .014, H * .78, .006), .006, f, 'me', .002); M.pad(rrect((L * 2 - .2) / 11 - .04, .004, .001, 2), .001, f.sub(0, 0, .006), 'am', .0003)
            M.tube([(sg * (W + .035), y0 + .012, z) for z in (-L, L)], 1, 'me', sec=[(.018, .02), (-.018, .02), (-.018, -.012), (.018, -.012)]); M.tube([(sg * (W + .005), y1 + .012, z) for z in np.linspace(-L - .22, L + .22, 8)], .0085, 'hv', 12)
        for e in (1, -1):
            z = e * wb / 2; y = R + .005; ax = Frame((-.21, y, z), (0, 0, 1), (0, 1, 0), (1, 0, 0)); M.lathe([(0, 0), (.08, 0), (.115, .02), (.122, .05), (.122, .07)], ax, 'me', 44); M.lathe([(.122, .07), (.122, .30), (.115, .33), (.105, .345)], ax, 'dm', 44); [M.lathe([(.122, x), (.131, x + .002), (.131, x + .006), (.122, x + .008)], ax, 'me', 44) for x in np.linspace(.09, .27, 9)]; M.lathe([(.105, .345), (.108, .36), (.095, .395), (.07, .41)], ax, 'cop', 44); M.lathe([(.07, .41), (.04, .42), (0, .42)], ax, 'me', 32); [M.tube([ax.at(.1 * math.cos(a), .1 * math.sin(a), .35), ax.at(.088 * math.cos(a + .2), .088 * math.sin(a + .2), .4)], .0045, 'cop', 6) for a in np.linspace(0, 2 * math.pi, 26, endpoint=False)]
            f = Frame((0, y + .125, z - e * .02), (1, 0, 0), (0, 0, 1), (0, 1, 0)); M.pad(rrect(.3, .2, .02), .06, f, 'bat', .008); [M.pad(rrect(.26, .006, .002, 2), .008, f.sub(0, v, .06), 'me', .001) for v in np.linspace(-.075, .075, 9)]; M.pad(rrect(.08, .006, .002, 2), .003, f.sub(0, 0, .069), 'am', .0008)
            for sg in (1, -1):
                xw = hw - .30; M.tube([(sg * .2, y, z), (sg * xw, y, z)], .018, 'me', 16); [M.tube([(sg * q, y, z), (sg * (q + .05), y, z)], [.034, .026], 'rb', 16) for q in (.24, xw - .06)]
                for yy, a in ((y - .11, .24), (y + .10, .17)): M.tube([(sg * .26, yy, z + a), (sg * .42, yy + .004, z + a * .55), (sg * xw, yy + .01, z)], [.013, .015, .017], 'me', 12); M.tube([(sg * .26, yy, z - a), (sg * .42, yy + .004, z - a * .55), (sg * xw, yy + .01, z)], [.013, .015, .017], 'me', 12)
                A, B = np.array([sg * (xw - .09), y - .09, z - e * .07]), np.array([sg * .33, y + .27, z - e * .09]); M.tube([A, B], .012, 'ch', 14); M.tube([lerp(A, B, .45), B], .027, 'dm', 18); d = unit(B - A); u = unit(np.cross(d, (0, 0, 1))); v = np.cross(d, u); M.tube([lerp(A, B, .14 + .72 * t) + (u * math.cos(t * 44) + v * math.sin(t * 44)) * .042 for t in np.linspace(0, 1, 110)], .0062, 'hv', 8)
                M.tube(spl([(sg * (W + .005), y1 + .012, e * (L + .22)), (sg * .3, y + .1, z - e * .2), (sg * .1, y + .165, z - e * .1)], 8), .0085, 'hv', 12); M.tube(spl([(sg * .2, y1, e * L), (sg * .16, y + .02, z - e * .24), (sg * .12, y + .04, z - e * .1)], 8), .011, 'rb', 12)
            M.tube([(-hw + .36, y - .08, z + e * .5), (hw - .36, y - .08, z + e * .5)], 1, 'me', sec=[(.03, .05), (-.03, .05), (-.03, -.05), (.03, -.05)]); [M.tube([(sg * .4, y1 - .02, e * L), (sg * .42, y - .09, z), (sg * .42, y - .08, z + e * .48)], 1, 'me', sec=[(.022, .035), (-.022, .035), (-.022, -.035), (.022, -.035)]) for sg in (1, -1)]
    def halo(s, f):
        """concept wheel: leather grips, clear arcs with light inside, skeletal metal arms, floating display"""
        M = s.M; P = [(.184 * a, .150 * b) for a, b in ell(1, 1, 200, 2.7)]; Q, a = s.rim(P, f, .0155, .0175, [(.135, .365, 'lp'), (.635, .865, 'lp')], lambda t: 1 + .1 * max(math.exp(-((t - .18) / .05) ** 2), math.exp(-((t - .82) / .05) ** 2)), False); on = lambda t: np.array([np.interp(t % 1, a, Q[:, i], period=1) for i in (0, 1)]); arc = lambda t0, t1, n, c=0., o=0.: [f.at(*(on(t) * (1 - o)), c) for t in np.linspace(t0, t1, n)]
        [M.stitch([p for p in arc(t0, t1, 40, .012, .062)], lambda t: f.w) for t0, t1 in ((.145, .355), (.645, .855))]
        for t0, t1 in ((-.128, .128), (.372, .628)):
            M.sec = 'sclr'; M.tube(arc(t0, t1, 44), 1, 'cg', sec=[(.0135 * math.cos(q) , .0125 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 18, endpoint=False)]); M.sec = 'steer'; M.tube(arc(t0, t1, 44), .0022, 'am', 8)
        for t in (.1315, .3685, .6315, .8685): A, B = arc(t - .006, t + .006, 2); M.tube([A, lerp(A, B, .15), lerp(A, B, .85), B], [.0165, .0182, .0182, .0165], 'me', 24); M.tube([lerp(A, B, .45), lerp(A, B, .55)], .0186, 'am', 24)
        for sg in (1, -1):
            for y, e in ((.030, .045), (-.030, -.045)): s.bar([f.at(sg * .062, y * .7, -.010), f.at(sg * .10, y * .95, -.006), f.at(sg * .145, e, -.002), f.at(sg * .176, e * 1.05, 0)], [.017, .013, .013, .018], [.010, .009, .009, .010], 'me', f)
            s.bar([f.at(sg * .07, .021, -.0035), f.at(sg * .11, .029, .0), f.at(sg * .15, .0435, .0035)], [.0032, .0032, .0032], [.002] * 3, 'am', f)
            M.pad(rrect(.052, .040, .011), .008, f.sub(sg * .105, 0, -.006), 'gl', .003); wh = Frame(f.at(sg * .105 - .009, 0, .003), f.v, f.w, f.u); M.lathe([(0, 0), (.0088, 0), (.0096, .001), (.0096, .017), (.0088, .018), (0, .018)], wh, 'me', 40); [M.tube([wh.at(.0097 * math.cos(q), .0097 * math.sin(q), .0015), wh.at(.0097 * math.cos(q), .0097 * math.sin(q), .0165)], .00045, 'dm', 5) for q in np.linspace(0, 2 * math.pi, 40, endpoint=False)]; [M.pad(rrect(.010, .010, .003), .002, f.sub(sg * .105 + x, 0, .0022), 'bt', .0007) or M.pad(rrect(.004, .0011, .0003, 2), .0003, f.sub(sg * .105 + x, 0, .0043), 'ic', .0001) for x in (-.0185, .0185)]
            PP = [(sg * x, y) for x, y in ((.066, .014), (.108, .012), (.150, .02), (.168, .05), (.160, .100), (.140, .115), (.122, .078), (.082, .036))]; PQ = rpoly(PP, .008, 4); M.sec = 'sclr'; M.pad(PQ, .004, f.sub(0, -.01, -.036), 'cg', .0012, tess=True); M.sec = 'steer'; M.tube([f.at(x, y - .01, -.034) for x, y in PQ], .0011, 'am', 6, closed=True)
        H = rpoly([(-.070, .034), (.070, .034), (.078, 0), (.062, -.040), (-.062, -.040), (-.078, 0)], .016, 6); M.pad(H, .022, f.sub(0, 0, -.018), 'me', .004); M.pad(inset(H, .004), .003, f.sub(0, 0, .0035), 'gl', .001); M.tube([f.at(x, y, .0055) for x, y in inset(H, .0045)], .0011, 'am', 6, closed=True); s.scr.append(dict(k='wh', o=f.at(0, -.002, .0072), u=f.u, v=f.v, w=.116, h=.054, st=1))
    def details(s):
        """the small things a real cabin has: demisters, tweeters, light sensor, airbag seam, start button, light switch, courtesy lights, locks"""
        M, k = s.M, s.k; I = lambda x, f: s.fine(s.col(x)[0], 3)[int(3 + f * 9)]; P = lambda x, f, up=.0: np.array([x, I(x, f)[1] + up, I(x, f)[0]])
        def top(x, f, up=0.): a, b = P(x, max(0, f - .12)), P(x, min(1, f + .12)); v = unit(a - b); c, d = P(x - .02, f), P(x + .02, f); u = unit(d - c); w = np.cross(u, v); w = w if w[1] > 0 else -w; return Frame(P(x, f) + unit(w) * up, u, v, w)
        for sg in (1, -1):
            f = top(sg * (s.xe - .13), .42, .001) # tweeter
            if s.race: continue
            M.lathe([(.034, -.004), (.034, .002), (.030, .0045), (.028, .002)], f, 'dm' if k['tr'] != 'dark' else 'pl', 32); M.lathe([(.029, .002), (.016, .0036), (0, .004)], f, 'gr', 28, 'open')
            f = top(sg * (s.xe - .055), .72, .001); R = rrect(.052, .02, .006); M.ringp(inset(R, -.004), R, f, 'pl', .0005, .0024); M.plate(R, f, 'key', .0004); [M.pad(rrect(.0022, .018, .0006, 2), .002, f.sub(x, 0, .0002), 'pl', .0004) for x in np.linspace(-.02, .02, 6)] # side demister
        if s.race: return
        f = top(0., .3, .0); M.lathe([(.014, -.003), (.014, .001), (.011, .005), (.006, .0075), (0, .008)], f, 'gl', 24) # light sensor
        if not k.get('chrome') and k['dash'] not in ('ev',):
            x0, x1 = -s.drv - .19, -s.drv + .17; X = np.linspace(x0, x1, 16); L = [P(x, .84, .0004) for x in X] + [P(x1, t, .0004) for t in np.linspace(.8, .36, 6)] + [P(x, .32, .0004) for x in X[::-1]] + [P(x0, t, .0004) for t in np.linspace(.36, .8, 6)]; M.tube(L, .0011, 'key', 6, closed=True)
            xs = s.drv - .235; M.stitch(respace([P(xs, t, .0012) for t in np.linspace(.12, .93, 14)], .02), (0, 1, -.2)); M.stitch(respace([P(xs - .012, t, .0012) for t in np.linspace(.12, .93, 14)], .02), (0, 1, -.2))
        old = bool(k.get('thin') or k.get('chrome')); f = s.lower(s.drv - .2, .16, .0015)
        if old: M.lathe([(.015, 0), (.015, .003), (.012, .005), (.0, .005)], f, 'ch' if k.get('chrome') else 'me', 24); M.pad(rrect(.003, .011, .001, 2), .0006, f.sub(0, 0, .005), 'key', .0002); M.pad(rrect(.018, .024, .005), .003, f.sub(0, 0, .012), 'me', .001)
        else: M.lathe([(.0205, 0), (.0205, .004), (.0185, .006), (.0170, .0045)], f, 'me', 36); M.lathe([(.0168, .004), (.0150, .0062), (0, .0066)], f, 'gl', 32, 'open'); M.lathe([(.0128, .0068), (.0120, .0070), (.0112, .0068)], f, 'icr', 32, 'open'); M.pad(rrect(.011, .0022, .0006, 2), .0004, f.sub(0, 0, .0064), 'ic', .0001)
        f = s.lower(s.drv + .205, .16, .0015); M.lathe([(.022, 0), (.022, .003), (.017, .004), (.0155, .015), (.013, .0165), (0, .0165)], f, 'pl' if k['tr'] == 'dark' else 'dm', 32); M.pad(rrect(.0022, .010, .0006, 2), .0005, f.sub(0, .008, .0164), 'ic', .0001); [M.pad(rrect(.004, .0014, .0004, 2), .0004, f.sub(.0285 * math.sin(a), .0285 * math.cos(a), .0002), 'ic', .0001) for a in (-1.1, -.55, 0, .55, 1.1)]; [M.pad(rrect(.022, .010, .002, 3), .004, f.sub(0, -.036 - .013 * i, 0), 'bt', .001) or M.pad(rrect(.006, .0014, .0004, 2), .0004, f.sub(0, -.036 - .013 * i, .0039), 'ic', .0001) for i in range(2)]
        mo = s.mirror[0]; zp = s.top[2] - .19; clear_ = zp - s.ez > .12 and (s.top[1] - .055 - s.ey) / (zp - s.ez) > (mo[1] + .045 - s.ey) / (mo[2] - s.ez)
        if clear_ and not k.get('over') and not s.off: # courtesy lights behind the mirror, only where they stay out of its view
            f = Frame((0, s.top[1] - .012, s.top[2] - .15), (-1, 0, 0), (0, .3, .95), (0, -.95, .3)); M.pad(rrect(.17, .085, .02), .022, f.sub(0, 0, -.006), 'pl', .006); [M.pad(rrect(.045, .034, .006), .002, f.sub(x, -.008, .0155), 'bt', .0008) for x in (-.045, .045)]; [M.pad(rrect(.015, .010, .002, 3), .003, f.sub(x, .024, .0155), 'bt', .0008) for x in (-.05, -.025, 0, .025, .05)]
        for sg in (1, -1): # door lock and seat memory
            zh = s.ez + .20; yh = s.yb_(min(zh, s.zc)) - .115; x = s.xb(min(zh, s.zc - .02)) - .038
            if k.get('clear') or s.id == 'buggy': continue
            f = Frame((sg * x, yh, zh), (0, 0, sg), (0, 1, 0), (-sg, 0, 0)); M.pad(rrect(.075, .020, .005), .003, f, 'gl', .001); [M.pad(rrect(.017, .012, .002, 3), .003, f.sub(a, 0, .003), 'bt', .0008) or M.pad(rrect(.005, .0013, .0004, 2), .0004, f.sub(a, 0, .0059), 'ic', .0001) for a in (-.023, 0, .023)]
    def extras(s):
        M, k = s.M, s.k
        if k.get('over'): # overhead switch panel
            f = Frame((0, s.top[1] + .0, s.top[2] - .16), (-1, 0, 0), (0, .3, .95), (0, -.95, .3)); M.pad(rrect(.24, .09, .015), .02, f.sub(0, 0, -.004), 'pl', .005); [M.pad(rrect(.028, .04, .004), .006, f.sub((i - 2.5) * .036, 0, .015), 'bt', .002) or M.pad(rrect(.012, .003, .001, 2), .0005, f.sub((i - 2.5) * .036, .01, .0209), 'am2', .0002) for i in range(6)]
        if k.get('locks') and s.id == 'gwagen': pass
def formula(s):
    """open tub: padded rim, dark well, padded headrest wings, wheel with its own display"""
    s.ex, s.ey, s.ez = 0., .885, -.17; s.drv = 0.; s.M = Mesh((0, .885, -.17)); M = s.M; s.scr = []; s.dials = []; s.race = True; s.off = False; s.zc = .62; s.zw = .47; s.place(); n = 56; ring = lambda k, y, zz=0.: [(.215 * k * math.cos(a), y + .03 * max(0, math.sin(a)) ** 2 * (k > .97), .02 + .43 * k * math.sin(a) + zz) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    M.loft([ring(1.05, .672), ring(.99, .66), ring(.97, .6), ring(.95, .5), ring(.86, .36), ring(.8, .27)], 'cb', closed_v=True); M.add(ring(.8, .27) + [(0, .27, .02)], [(i, (i + 1) % n, n) for i in range(n)], 'key', 'open'); A = [a for a in np.linspace(-.5, math.pi + .5, 44)]; M.tube([(.226 * math.cos(a), .682 + .03 * max(0, math.sin(a)) ** 2, .02 + .445 * math.sin(a)) for a in A], .02, 'sd', 12); s.scr0 = None
    M.tube([(0, .69, .47), (0, .705, .5)], .03, 'cb'); [M.pad(rrect(.1, .16, .02), .03, Frame((sg * .2, .67, -.1), (0, 0, 1), (0, 1, 0), (-sg, 0, 0)), 'sd', .01) for sg in (1, -1)]; M.tube([s.wp + np.array([0, .01, .03]), (0, .56, .75)], .02, 'dm'); f = face((0, .69, .445), .3); s.wheel(); s.mirror = [[0, 0, 0], [0, 0, -1]]
def weld_group(L, order):
    P = []; N = []; Mx = []; F = []; b = 0
    for V, n, f, m in L: P.append(V); N.append(n); Mx.append(np.full(len(V), order.index(m))); F.append(f + b); b += len(V)
    P, N, Mx, F = np.vstack(P), np.vstack(N), np.concatenate(Mx), np.vstack(F); fst, F, _ = emit.weld(P, N, np.zeros((len(P), 2)), F, Mx[:, None] * 10); u, r = np.unique(F, return_inverse=True); i = fst[u]; return P[i], N[i], Mx[i], r.reshape(-1, 3)
def raw_soup(f):
    b = open(f, 'rb').read(); hl = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + hl]); o = 4 + hl; g = H['secs'][0]['g']; V = []; F = []; k = 0
    for q, (nv, nf) in g.items():
        p = np.frombuffer(b, '<f4', nv * 3, o).reshape(-1, 3); t = np.frombuffer(b, '<u4', nf * 3, o + nv * 32).reshape(-1, 3); o += nv * 32 + nf * 12
        if q != 'glass': V.append(p); F.append(t + k); k += nv
    return np.vstack(V).astype(float), np.vstack(F).astype(int), H['meta']
def make(car, raw, out):
    s = Cab(car); (formula(s) if car['shape'].get('formula') else s.build()); pal = palette(s.k, car); order = list(pal); SV, SF, meta = raw_soup(os.path.join(raw, car.get('gid', car['id']) + '.raw')); secs = []; blobs = []
    cab = weld_group(s.M.S['cab'], order); own = (np.vstack([SV, cab[0]]), np.vstack([SF, cab[3] + len(SV)]))
    for name in [n for n in ('cab', 'steer', 'clr', 'sclr') if n in s.M.S]:
        P, N, Mx, F = cab if name == 'cab' else weld_group(s.M.S[name], order); a = np.ones(len(P)) if 'clr' in name else emit.ao(P, N, *(own if name == 'cab' else (P, F)), 24 if name == 'cab' else 14, .9 if name == 'cab' else .16, False); a = np.clip(a, 0, 1); a = a * .8 if name == 'steer' else a
        blobs += [P.astype('<f4').tobytes(), N.astype('<f4').tobytes(), np.stack([Mx, a], 1).astype('<f4').tobytes(), F.astype('<u4').tobytes()]; secs.append({'n': name, 'g': {'parts': [len(P), len(F)]}})
    J = lambda o: {k: J(v) for k, v in o.items()} if isinstance(o, dict) else [J(v) for v in o] if isinstance(o, (list, tuple)) else [round(float(v), 5) for v in o] if isinstance(o, np.ndarray) else round(float(o), 5) if isinstance(o, (float, np.floating)) else int(o) if isinstance(o, np.integer) else o
    m = J(dict(eye=[s.ex, s.ey, s.ez], wheelPos=s.wp, tilt=s.tilt, scr=s.scr, dials=s.dials, mats=[pal[k] for k in order], clear=int(bool(s.k.get('clear'))), cl=s.k['cl'], k=s.k['k'], sued=s.k['sued'], face=s.k.get('dialface'), top=s.k.get('top'), thin=s.k.get('thin', 0), led=1 if s.k.get('rim') == 'led' else 0, race=int(s.race), mirror=s.mirror)); h = json.dumps({'meta': m, 'secs': secs}).encode(); h += b' ' * (-len(h) % 4); open(os.path.join(out, car.get('gid', car['id']) + '.cab'), 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs)); return [q['g']['parts'][1] for q in secs]
if __name__ == '__main__':
    cars = fleet.load(sys.argv[1]); os.makedirs(sys.argv[3], exist_ok=True)
    for i in sys.argv[4:]:
        t = time.time()
        try: print(i, make(cars[i], sys.argv[2], sys.argv[3]), '%.1fs' % (time.time() - t), flush=True)
        except Exception as e: import traceback; traceback.print_exc(); print('FAIL', i, e, flush=True)
