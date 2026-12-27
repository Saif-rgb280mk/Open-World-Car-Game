"""Solvane coachbuilder: turns the game's vehicle spec sheet into sculpted bodies (Blender, headless).
usage: python fleet.py cars.json outdir id [id...]   Built on carKit's lofted-skin toolkit (MIT, see kit/LICENSE)."""
import sys, os, json, math, time
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import carkit as ck, details as D
from carkit import rounded_poly as rp, lathe, tube, rbox
from shapes import level, pole, pchip
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import emit

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a + 1e-12), 0, 1))
gs = lambda x, w: np.exp(-(np.asarray(x, float) / w) ** 2)
lerp = lambda a, b, t: a + (b - a) * t

class Skin(ck.Body):
    """Loft plus a sculpting field: fender crowns, haunches, character lines, bonnet creases, intake scoops."""
    disp = None
    def _eval_core(self, th, t):
        P = ck.Body._eval_core(self, th, t)
        return P if self.disp is None else self.disp(P)

def load(f):
    """spec sheet by id; a car with `like` goes through the special cases of that car and keeps its own name in gid"""
    C = {x['id']: x for x in json.load(open(f))}
    for x in C.values():
        if x.get('like'): x['gid'] = x['id']; x['id'] = x['like']
    return C

def make(car):
    S = car['shape']; g = lambda k, d=None: S.get(k) if S.get(k) is not None else d
    hw = S['W'] / 2; zF = S['wb'] / 2 + S['fo']; zR = zF - S['L']; gc = S['gc']; H = S['H']; wr = S['wr']; wrR = g('wrR', wr); ax = S['wb'] / 2
    off = bool(g('off')) or bool(g('bed')); box = g('box', .25 if off else 0); race = bool(g('race')); belt = S['belt']; cz, cy = S['cowl']; dz, dy = S['deck']; wsT, roofR = S['wsT'], S['roofR']
    tailY, noseY = S['tailY'], S['noseY']; trail = car['id'] in ('jeeper', 'mustanger'); tailgate = bool(g('tailgate')); bed = bool(g('bed')) or car['id'] == 'raptor'
    if tailgate: dz = zR + .10; roofR = zR + .2; tailY = max(tailY, dy - .02)
    nin, tin = g('noseIn', .15), g('tailIn', .08); bow = g('bowF', .2) + .06; bowR = g('bowR', .12) + .03
    ptsB = [(-zF, noseY), (-(ax + .52 * S['fo']), lerp(noseY, belt[0], .55)), (-ax + .05, belt[0]), (-.1, belt[1]), (ax - .05, belt[2]), (-zR - .16, tailY + .01), (-zR, tailY - .02)]
    bz = pchip(ptsB); BZ = np.vectorize(bz)
    hoodp = pchip([(-zF, noseY - .005), (-(zF - .3), lerp(noseY, cy, .34)), (-cz - .02, cy - .012)]); deckp = pchip([(-dz, dy - .01), (-(zR + .25), lerp(dy, tailY, .7)), (-zR, tailY - .015)])
    # corner exponents: soft for sports cars, square for trucks
    nf, nr = lerp(2.5, 6.5, box), lerp(2.9, 6.5, box); qf, qr = max(.14, S['fo'] * lerp(.8 if g('cowl')[1] < .85 else .62, .22, box)), max(.13, (S['L'] - S['wb'] - S['fo']) * lerp(.7, .2, box))
    def ring(fi, ri, w, z, kf=1, kr=1, qfs=1, qrs=1): return level(-zF + fi, -zF + fi + qf * qfs, -zR - ri - qr * qrs, -zR - ri, hw * w, z, nf=nf * kf, nr=nr * kr)
    lo = lambda u: lerp(gc, min(belt[1], noseY + .12), u); chin = g('chinUp', 0) * .4; dif = g('diff', .2)
    fl = lambda z0, f, r: (lambda x, y: z0 + f * float(ss(-zF + .55, -zF, y)) + r * float(ss(-zR - .6, -zR, y)))
    cw = lerp(.875, .93, box); rw = min(.9, g('tw', .62) + .12) if not off else g('tw', .84)
    def z7(x, y):
        k = min(1, abs(x) / (hw * .8)) ** 3
        if y < -cz: return lerp(hoodp(y), bz(y) + .008, k)
        if y > -dz: return lerp(deckp(y), bz(y) + .006, k)
        return bz(y) + .012
    cwz = lambda y: np.interp(y, [-cz, -cz + .25, -dz - .25, -dz], [cy, max(cy * .3 + bz(-cz + .3) * .7 + .035, bz(-cz + .3) + .03), bz(-dz - .3) + .035, dy])
    c0, c1 = -cz, -dz; r0, r1 = -wsT, -roofR; depth = lambda a, b, k: (b - a) * k
    def cab(u, w, z, ex=1): # u 0 waist .. 1 roof edge
        a, b = lerp(c0, r0, u), lerp(c1, r1, u); da = lerp(.34, .2, u) * lerp(1, .5, box); db = lerp(.42, .24, u) * lerp(1, .45, box); db = min(db, (b - a) * .4); da = min(da, (b - a) * .35)
        return level(a, a + da, b - db, b, hw * w, z, nf=lerp(2.5, 3.6, box) * ex, nr=lerp(2.5, 4, box) * ex)
    top = H - .05; mz = lambda u: (lambda x, y: lerp(float(cwz(y)), top - .035 * float(ss(r0, r0 - .5, y)) , u) + .012 * u)
    bul = .018 * (1 - box * .6)
    LV = [pole(0, gc + .02), ring(.2, .1, lerp(.8, .86, box), fl(gc + .015, chin * .5, dif * .35)), ring(.07, .045, .95, fl(gc + .05, chin * .5, dif * .35)),
          ring(.018, .012, .988, fl(lo(.3), 0, dif * .25)), ring(0, 0, 1.0, lambda x, y: lerp(lo(.62), bz(y) - .2, .45) if bz(y) - .2 > lo(.4) else bz(y) - .13),
          ring(.012, .014, .996, lambda x, y: bz(y) - .075), ring(.05, .035, .965, lambda x, y: bz(y) - .012, 1, 1), ring(.17, .11, .87, z7, 1, 1, 1, 1),
          cab(0, cw, lambda x, y: float(cwz(y))), cab(.10, lerp(cw, rw, .07) + bul * .4, mz(.1)), cab(.5, lerp(cw, rw, .44) + bul, mz(.5)), cab(.9, lerp(cw, rw, .88) + bul * .5, mz(.9)),
          cab(1.0, rw - .035, lambda x, y: top + .012), level(r0 + .13, r0 + .3, r1 - .28, r1 - .12, hw * rw * .72, lambda x, y: H - .012 - .02 * float(ss(r1 - .5, r1, y)), nf=2.6, nr=2.6), pole((r0 + r1) / 2, H)]
    b = Skin(LV); K = {'waist': 8, 'roof': 11}
    fA, rA = g('flare', .03) * (1 if off else 1.25), g('flareR', .035) * (1 if off else 1.3); intk = g('intakes'); IN = None
    if intk and not off:
        p = np.array(intk[0]['p']); IN = dict(f=p[:, 0].max() - .02, r=p[:, 0].min(), z=(p[:, 1].min() + p[:, 1].max()) / 2, h=(p[:, 1].max() - p[:, 1].min()) / 2 + .06, deep=.15 if intk[0]['d'] > .1 else .07)
    crease = g('crease', .008) * 1.1 + .005; scoop = g('scoop', .022); pin = g('pinch', .012); hoodUp = g('hoodUp', 0); mid = cy < .85; sharp = g('sharp', .4)
    rkF, rkR = -g('rakeF', 0), g('rakeR', 0); zE = noseY - (.045 if mid else .06); eA = .016 if mid else .026; modern = not off and not g('chrome') and car['id'] not in ('sora4', 'hayaFD')
    def disp(P):
        x, y, z = P[:, 0].copy(), P[:, 1].copy(), P[:, 2].copy(); f = -y; B = BZ(y); sm = ss(.5 * hw, .88 * hw, x); X, Z = x.copy(), z.copy(); below = 1 - ss(-.02, .14, z - B); Y = y.copy()
        # nose and tail taper in plan
        X *= 1 - nin * .55 * ss(ax + wr * .8, zF, f) ** 1.6 - tin * .6 * ss(-ax - wrR * .8, zR, f) ** 1.6
        for a, A, R in ((ax, fA, wr), (-ax, rA, wrR)):
            e = gs(f - a, R * 1.5); v = ss(gc, R * 1.05, z) * below; X += A * e * v * sm; Z += (A * .85 + (.02 if mid else .006)) * gs(f - a, R * 1.35) * gs(x - hw * .84, hw * .2) * ss(B - .16, B - .02, z) * (1 - ss(.1, .28, z - B)) * (0 if off else 1)
        mids = ss(ax - wr * .7, ax - wr * 1.9, f) * ss(-ax + wrR * .7, -ax + wrR * 1.9, f); X -= pin * mids * sm * below
        if not off:
            zc = B - .1 - .03 * (f / ax); d = z - zc; crest = np.where(d > 0, np.exp(-d / .06), np.exp(d / lerp(.05, .028, sharp))); X += crease * crest * sm * below * ss(zF - .15, ax, f) * ss(zR + .05, -ax + .3, f)
            zs = gc + .24 + .05 * (-f / ax); d2 = z - zs; X -= scoop * mids * sm * np.where(d2 > 0, gs(d2, .16), gs(d2, .075))
            zl = gc + .13; d3 = z - zl; X += .014 * mids * sm * np.where(d3 > 0, np.exp(-d3 / .025), np.exp(d3 / .06))
        if IN is not None:
            u = ss(IN['f'] + .95, IN['f'], f) ** 1.35 * (1 - ss(IN['f'] - .02, IN['f'] - .15, f)); v = gs((z - IN['z'] - .02 * (f - IN['f'])) / IN['h'], .85) ** 1.0; X -= IN['deep'] * u * np.clip(v * 1.25, 0, 1) * sm
        # raked nose and tail panels
        dz_ = np.clip(z - (gc + .16), 0, .6); Y += rkF * 1.05 * dz_ * ss(ax + .35 * S['fo'], zF, f) ** 1.3 * (1 - ss(.02, .2, z - B)); Y -= rkR * .8 * np.clip(z - (gc + .2), -.2, .6) * ss(-ax - .3 * wrR, zR, f) * (1 - ss(.02, .2, z - B))
        if modern: d = z - zE; Y -= eA * np.where(d > 0, np.exp(-d / .05), np.exp(d / .11)) * ss(ax + .5 * S['fo'], zF - .06, f) * ss(hw * .98, hw * .6, x)
        # bonnet
        hm = ss(cz + .02, cz + .22, f) * ss(zF - .02, zF - .3, f) * ss(B - .14, B - .03, z)
        if not off:
            xl = hw * lerp(.56, .4, ss(cz, zF, f)); d = x - xl; Z += hm * (.012 + .012 * sharp) * np.where(d > 0, np.exp(-d / .09), np.exp(d / .035))
            if mid: Z -= hm * .02 * gs(x, hw * .3)
            else: Z += hm * .012 * gs(x, hw * .26)
        else: Z += hm * .018 * (1 - ss(hw * .5, hw * .56, x))
        if hoodUp: Z += hm * hoodUp * gs(x, hw * .3)
        # deck kick: a crisp trailing edge on the tail
        if not tailgate and not bed: k = ss(zR + .34, zR + .06, f) * ss(B - .06, B, z) * (1 - ss(.2, .3, z - B)); Z += .02 * k * (1.6 if g('fast') else 1)
        if trail: # narrow engine bay, separate wings
            n = ss(cz + .02, cz + .13, f) * ss(gc + .1, gc + .3, z); X *= 1 - .3 * n
        return np.stack([np.maximum(X, 0) * (x > 1e-6), Y, Z], 1)
    b.disp = disp
    def feats():
        L = []; pr = lambda o, d: b.project(Vector(o), Vector(d))
        def add(pts):
            h = [q for q in pts if q is not None and not q[2]]; h = np.array([(u, v) for u, v, _ in h]) if len(h) > 4 else None
            if h is not None: L.append(h)
        if off: return L
        F = np.linspace(zR + .2, zF - .3, 60); add([pr((4, -f, float(bz(-f)) - .1 - .03 * (f / ax)), (-1, 0, 0)) for f in F])
        F = np.linspace(cz + .1, zF - .22, 34); add([pr((hw * lerp(.56, .4, float(ss(cz, zF, f))), -f, 4), (0, 0, -1)) for f in F])
        F = np.linspace(-ax + wrR * 1.5, ax - wr * 1.5, 34); add([pr((4, -f, gc + .13), (-1, 0, 0)) for f in F])
        if modern: add([pr((x, -zF - 3, zE), (0, 1, 0)) for x in np.linspace(0.002, hw * .82, 40)])
        return L
    ctx = dict(car=car, S=S, b=b, hw=hw, zF=zF, zR=zR, gc=gc, H=H, wr=wr, wrR=wrR, ax=ax, off=off, box=box, race=race, bz=bz, cz=cz, cy=cy, dz=dz, dy=dy, wsT=wsT, roofR=roofR, tailY=tailY, noseY=noseY, trail=trail, tailgate=tailgate, bed=bed, g=g, IN=IN, mid=mid, cw=cw, rw=rw, K=K, hoodp=hoodp, modern=modern, feats=feats)
    return ctx

def tail_line(c, hw, n=9, gap=.075):
    """rear edge of the boot lid seen from above: runs `gap` in front of the tail, following its curve, so the cut stays on the deck"""
    b = c['b']; z = c['S']['tailY'] - .07; out = []
    for x in np.linspace(.72, -.72, n) * hw:
        q, _ = D.surf_at(b, 'rear', (x, z)); out.append((x, min(q.y, -c['zR']) - gap))
    return out
def cut(c, q):
    b, S, hw, g = c['b'], c['S'], c['hw'], c['g']; C = ck.Cutter(b, spacing=.045 if q else .07, min_spacing=.0095 if q else .016, grid=.0065 if q else .02, metric='local'); GAP = .0045; lamps = []; grl = []; tails = []
    n1 = b.n - 1
    C.add_domain('hole', [(0, 0), (n1, 0), (n1, 1.35), (0, 1.35)])
    ag = min(g('archGap', .034), .05) if not c['off'] else .1
    c['arch'] = {}
    for a, R in ((c['ax'], c['wr']), (-c['ax'], c['wrR'])):
        r = R + ag; cy = R + (.004 if not c['off'] else .03); P = [(-a + r * math.cos(t), cy + r * math.sin(t)) for t in np.linspace(math.pi + .12, -.12, 44)]
        if c['off']: P = [(-a + (p[0] + a) * 1.02, min(p[1], cy + r * .9)) for p in P]
        P = [(P[0][0] - .01, .0)] + P + [(P[-1][0] + .01, .0)]; C.add_view('hole', P, 'side', densify=.012); c['arch'][a] = P[1:-1]
    # glazing in parameter space
    w0, w1 = 8.13, 11.02; sp = lambda lab, pts, r=.12: C.add_param(lab, rp(pts, r, 6))
    fast = bool(g('fast')); tr = 8.9 if c['tailgate'] else 8.45
    bp = [g('bp')] + ([g('bp2')] if g('bp2') else [])
    def th_at(f, t):  # theta on the flank at longitudinal position f
        lo_, hi_ = 3.0, 9.6
        for _ in range(26):
            m = (lo_ + hi_) / 2
            if b.eval([m], [t])[0, 1] < -f: lo_ = m
            else: hi_ = m
        return (lo_ + hi_) / 2
    side = [(3.72, w0), (tr, w0 + .08), (tr - (.35 if not c['tailgate'] else .05), w1 - .25), (tr - .9 if not c['tailgate'] else tr - .2, w1), (3.95, w1)]; panel_side = False  # the van is a people carrier: glass all round
    if panel_side: x = th_at(.3, 9); side = [(3.72, w0), (x, w0), (x, w1), (3.95, w1)]
    for i, p in enumerate(bp):
        if p is None or panel_side or p < c['dz'] + .3: continue
        a0, a1 = th_at(p + .035, w0), th_at(p - .035, w0); e0, e1 = th_at(p + .035 - .02, w1), th_at(p - .035 - .02, w1); C.add_param('pillar', [(a0, w0 + .02), (a1, w0 + .02), (e1, w1 - .02), (e0, w1 - .02)])
    sp('gl_side', side, [.1, .16, .3, .35, .22]); sp('gl_front', [(-2.72, w0 - .05), (2.72, w0 - .05), (2.86, w1 + .0), (-2.86, w1 + .0)], [.3, .3, .35, .35])
    if not g('noRear') and not panel_side: sp('gl_rear', [(9.62, w0 + (.03 if not c['tailgate'] else .2)), (14.38, w0 + (.03 if not c['tailgate'] else .2)), (14.2, w1 - .05), (9.8, w1 - .05)], .3)
    # face
    F = S['face']; X = lambda p: [(u * hw, v) for u, v in p]
    for k in ('head', 'head2'):
        if F.get(k):
            p = X(F[k]['p']); n = len(p); poly = rp(p, F[k].get('r', .022) if n < 12 else 0) if n < 12 else p; C.add_view(k, poly, 'front'); lamps.append((k, F[k], poly))
    for i, G in enumerate(F.get('grilles', [])):
        p = X(G['p']); mn = min(u for u, _ in p); 
        if mn < 0: # centre opening: complete with its mirror
            r = [q for q in p if q[0] >= 0]; up = sorted(r, key=lambda q: q[1]); p = r + [(-u, v) for u, v in reversed(r)]
            # keep a simple (non self-crossing) order: right side bottom->top, left side top->bottom
        poly = rp(p, .028); C.add_view('grille%d' % i, poly, 'front'); grl.append(('grille%d' % i, G, poly))
    T = S['tail']
    for i, G in enumerate(T.get('lights', [])):
        p = X(G['p']); 
        if min(u for u, _ in p) < 0: r = [q for q in p if q[0] >= 0]; p = r + [(-u, v) for u, v in reversed(r)]
        poly = rp(p, .018) if len(p) < 12 else p; C.add_view('tail%d' % i, poly, 'rear'); tails.append(('tail%d' % i, G, poly))
    y0 = c['gc'] + .08; dfh = g('diff', .2); m_ = c['modern']; kd = .8 if m_ and c['mid'] else .64
    if not c['off'] and not g('nodiff'): C.add_view('diff', rp([(-hw * kd, y0 - .02), (hw * kd, y0 - .02), (hw * kd * .86, y0 + dfh * .8), (hw * kd * .5, y0 + dfh * 1.0), (-hw * kd * .5, y0 + dfh * 1.0), (-hw * kd * .86, y0 + dfh * .8)], .03), 'rear')
    gmin = min([v for G in F.get('grilles', []) for _, v in G['p']] + [9]); ct = min(.05, gmin - c['gc'] - .014)
    if m_: # black lower body: chin, sills with a rising rear kick, tail skirt
        a0, a1 = -(c['ax'] - c['wr'] - .02), c['ax'] - c['wrR'] - .02; z0 = c['gc']; C.add_view('sill', rp([(a0, z0 - .05), (a1, z0 - .05), (a1 + .03, z0 + .19), (a1 - .1, z0 + .17), (a1 - .42, z0 + .085), (a0 - .03, z0 + .062)], .03), 'side'); C.add_view('chin', [(-hw * 1.2, z0 - .05), (hw * 1.2, z0 - .05), (hw * 1.2, z0 + ct), (-hw * 1.2, z0 + ct)], 'front') if ct > .015 else None; C.add_view('chin', [(-hw * 1.2, z0 - .05), (hw * 1.2, z0 - .05), (hw * 1.2, z0 + .045), (-hw * 1.2, z0 + .045)], 'rear')
    for p in T.get('black', []):
        p = X(p); r = [q for q in p if q[0] >= 0]; C.add_view('tblack', rp(r + [(-u, v) for u, v in reversed(r)], .02), 'rear')
    if c['IN'] is not None: I = c['IN']; C.add_view('intake', rp([(-I['f'] - .005, I['z'] - I['h'] * .72), (-I['f'] + .13, I['z'] - I['h'] * .6), (-I['f'] + .13, I['z'] + I['h'] * .62), (-I['f'] + .02, I['z'] + I['h'] * .72)], .02), 'side')
    if g('blackRoof', m_ and c['mid']): C.add_param('roof', [(0, 11.03), (n1, 11.03), (n1, b.K - 1), (0, b.K - 1)])
    if m_ and c['mid']: a = -(c['cz'] + .16); C.add_view('hvent', rp([(-hw * .3, a), (0, a + .035), (hw * .3, a), (hw * .33, a - .075), (0, a - .035), (-hw * .33, a - .075)], .015), 'top')
    def shut(lab, poly, view): C.add_view(lab, poly, view, grow=-GAP / 2); C.add_view('gap', poly, view, grow=GAP / 2)
    # doors
    zb = c['gc'] + (.13 if not c['off'] else .12); ds = [g('door')] + ([g('door2')] if g('door2') else []); c['doors'] = []
    for i, d in enumerate([d for d in ds if d]):
        f0, f1 = d; f0 = min(f0, c['ax'] - c['wr'] - ag - .05); f1 = max(f1, -c['ax'] + c['wrR'] * (.35 if i or len(ds) == 1 else -9)); bt = lambda f: float(c['bz'](-f)) + .012; lean = .05
        P = [(-f0 + .02, zb), (-f1 - .02, zb)]; 
        if f1 < -c['ax'] + c['wrR'] + ag + .04: # rear edge wraps over the arch
            R = c['wrR'] + ag + .045; f1a = -c['ax'] + R; P = [(-f0 + .02, zb), (-(f1a) - .02, zb)] + [(c['ax'] - R * math.cos(t), c['wrR'] + R * math.sin(t)) for t in np.linspace(.35, 1.0, 5)]; f1 = min(f1, -P[-1][0] - .0)
            f1 = -P[-1][0]
        P += [(-f1 + .0, bt(f1)), (-f0 - .0, bt(f0))]; shut('door%d' % i, rp(P, .035), 'side'); c['doors'].append((f0, f1))
    # bonnet and boot lid
    if not c['trail']:
        fz = c['zF'] - (.2 if not c['off'] else .06); wF, wB = (.56, .74) if not c['off'] else (.82, .84); shut('hood', rp([(-hw * wF, -fz), (0, -fz - .05), (hw * wF, -fz), (hw * wB, -c['cz'] - .05), (hw * wB * .92, -c['cz'] + .0), (0, -c['cz'] - .07), (-hw * wB * .92, -c['cz'] + .0), (-hw * wB, -c['cz'] - .05)], [.08, .2, .08, .05, .03, .3, .03, .05]), 'top')
    if c['bed']: x = hw * .8; C.add_view('bed', rp([(-x, -c['dz'] + .09), (x, -c['dz'] + .09), (x, -c['zR'] - .1), (-x, -c['zR'] - .1)], .05), 'top')
    elif not c['tailgate'] and not g('noTrunk'): shut('lid', rp([(-hw * .7, -c['dz'] + .06), (hw * .7, -c['dz'] + .06)] + tail_line(c, hw), [.06, .06, .07] + [.4] * 7 + [.07]), 'top')
    if c['tailgate']: shut('tgate', rp([(-hw * .8, c['gc'] + .3), (hw * .8, c['gc'] + .3), (hw * .8, c['H'] - .13), (-hw * .8, c['H'] - .13)], .08), 'rear')
    if not c['off']: zc = c['ax'] - .28 if False else -c['ax'] - .02; zz = float(c['bz'](-zc)) - .07; C.add_view('gap', [(-zc + .062 * math.cos(a), zz + .062 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 26, endpoint=False)], 'side', grow=.0) if c['car']['E']['asp'] != 'ev' and False else None
    C.feat = c['feats'](); c['lamps'], c['grl'], c['tails'] = lamps, grl, tails; return C

def build(car, q=1):
    c = make(car); b = c['b']; b.build_lookup(200, 170); C = cut(c, q); dom, tris, labels = C.triangulate(); G = {}
    for f, l in zip(tris, labels): G.setdefault(l, []).append(f)
    c['dom'], c['G'] = dom, G; M = emit.materials(); c['M'] = M; O = []; c['O'] = O
    def skin(r, m, **kw):
        if r in G: o = ck.skin_piece(b, dom, G[r], r, M[m], **kw); O.append(o); return o
    c['skin'] = skin; skin('skin', 'paint', flange=.006)
    for r in list(G):
        if r.startswith('door') or r in ('hood', 'lid', 'tgate'): skin(r, 'paint', flange=.014)
    skin('gap', 'dark', inset=.012)
    for r in ('gl_side', 'gl_front', 'gl_rear'):
        if r in G: skin(r, 'glass', inset=.004); O.extend(D.gasket(b, dom, G[r], r, {'rubber': M['trim'], 'chrome': M['chrome']}, chrome=bool(c['g']('chrome')), r=.0075, lift=-.001, centre=r != 'gl_side', turn=.22, spacing=.03))
    skin('pillar', 'gloss', inset=.0015); [skin(k, 'gloss', inset=.0, flange=.012) for k in ('sill', 'chin')]
    skin('roof', 'gloss')
    # headliner and pillar trim: the cabin skin seen from inside
    top = [f for r in ('skin', 'roof', 'pillar', 'door0', 'door1') for f in G.get(r, []) if all(dom[i][1] > 8.0 for i in f)]
    if top: O.append(ck.skin_piece(b, dom, top, 'liner', M['cloth'], inset=.014, side=-1))
    import dress; dress.dress(c); return c

if __name__ == '__main__':
    cars = load(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    for i in sys.argv[3:]:
        t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True)
        try: c = __import__('formula').build(cars[i]) if cars[i]['shape'].get('formula') else build(cars[i]); n = emit.write(c, os.path.join(out, i + '.raw')); print(i, n, 'tris %.1fs' % (time.time() - t), flush=True)
        except Exception as e: import traceback; traceback.print_exc(); print('FAIL', i, e, flush=True)
