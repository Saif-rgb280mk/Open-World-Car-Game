"""Everything bolted to the skin: lamps, intakes, arches, aero, trim, underbody, cabin."""
import os, math, numpy as np, bpy
from mathutils import Vector, Matrix
import carkit as ck, details as D
from carkit import rounded_poly as rp, lathe, tube, rbox, offset_poly, new_object
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets'); lerp = lambda a, b, t: a + (b - a) * t; _npz = {}
def asset(n):
    if n not in _npz: _npz[n] = dict(np.load(os.path.join(A, n + '.npz')))
    return _npz[n]
def put(c, name, T, keep=None, remap=None, out=None):
    d = asset(name); v, n, f, k = d['v'], d['n'], d['f'], d['k']
    if keep is not None: m = keep(v[f].mean(1)); f = f[m]; k = k[m]
    v2 = np.array([(T @ Vector(p))[:] for p in v]); R = T.to_3x3().inverted().transposed(); n2 = np.array([(R @ Vector(p)).normalized()[:] for p in n])
    for q in sorted(set(k)):
        ff = f[k == q]; u, r = np.unique(ff, return_inverse=True); me_f = r.reshape(-1, 3)
        if T.determinant() < 0: me_f = me_f[:, ::-1]
        (c['O'] if out is None else out).append(new_object(name + q, v2[u], me_f, c['M'][(remap or {}).get(q, q)], normals=n2[u]))
def dress(c):
    b, S, g, hw, M, O, dom, G, skin = c['b'], c['S'], c['g'], c['hw'], c['M'], c['O'], c['dom'], c['G'], c['skin']; zF, zR, gc, H, ax, off, race, bz = c['zF'], c['zR'], c['gc'], c['H'], c['ax'], c['off'], c['race'], c['bz']; opt = c['opt'] = {}; meta = c['meta'] = {'exh': [], 'pl': [lerp(gc, c['tailY'], .5 if not off else .4), .105]}; car = c['car']
    def at(view, p, lift=0.):
        try: q, n = D.surf_at(b, view, p); return q + n * lift, n
        except Exception: return None, None
    def curve(view, pts, lift=0.): return [q for q in (at(view, p, lift)[0] for p in pts) if q is not None]
    def wall(r, d0, d1, mat, sides=(1, -1)):
        for lp in ck.boundary_loops(dom, G.get(r, [])):
            for s in sides:
                a, z = D.loop_points(b, dom, lp, -d0, s), D.loop_points(b, dom, lp, -d1, s); n = len(a); V = []; F = []
                for i in range(n):
                    j = (i + 1) % n
                    if abs(a[i].x) < 2e-4 and abs(a[j].x) < 2e-4: continue
                    k = len(V); V += [a[i], a[j], z[j], z[i]]; F.append((k, k + 1, k + 2, k + 3) if s > 0 else (k + 3, k + 2, k + 1, k))
                if F: O.append(new_object('wall', V, F, M[mat], smooth=False, fix_winding=False)); O.append(new_object('wall', V, [f[::-1] for f in F], M[mat], smooth=False, fix_winding=False))
    def T(name, pts, r, mat, n=8, closed=False, out=O):
        if len(pts) > 1: out.append(tube(name, pts, r, M[mat], n, closed=closed))
    def B(center, size, mat, bev=.006, rot=None, out=O, seg=2):
        o = rbox('b', (0, 0, 0), size, M[mat], min(bev, min(size) * .45), seg); m = Matrix.Translation(center)
        if rot is not None: m = m @ rot
        o.matrix_world = m @ o.matrix_world if False else m; out.append(o); return o
    RX, RY, RZ = lambda a: Matrix.Rotation(a, 4, 'X'), lambda a: Matrix.Rotation(a, 4, 'Y'), lambda a: Matrix.Rotation(a, 4, 'Z')
    def zspan(poly, x):
        zs = [];
        for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
            if (x0 - x) * (x1 - x) <= 0 and abs(x1 - x0) > 1e-9: zs.append(z0 + (z1 - z0) * (x - x0) / (x1 - x0))
        return (min(zs), max(zs)) if len(zs) > 1 else None
    mir = lambda pts, s: [Vector((s * p.x, p.y, p.z)) for p in pts]
    # ── headlamps ──
    for r, spec, poly in c['lamps']:
        if r not in G: continue
        skin(r, 'lens', inset=.0005); wall(r, .006, .055, 'lampdark'); skin(r, 'lampdark', inset=.055); xs = [p[0] for p in poly]; x0, x1 = min(xs), max(xs); rnd = len(spec['p']) >= 12
        inner = offset_poly(poly, -.011); loop = [p for p in curve('front', ck.resample_closed(inner, .012), -.012)]; cz = sum(p[1] for p in poly) / len(poly)
        st = spec.get('drl'); n = len(loop); zs = np.array([p.z for p in loop])
        if rnd:
            for s in (1, -1):
                cx = (x0 + x1) / 2; q, nn = at('front', (s * cx, cz)); R = (x1 - x0) / 2; q = q + Vector((0, .02, 0)); f = Vector((0, -1, 0)); O.extend([lathe('bezel', [(R * 1.02, -.006), (R * 1.03, .006), (R * .99, .014), (R * .93, .008), (R * .88, -.03)], M['chrome'], 40, q, f), lathe('bowl', [(R * .9, -.004), (R * .8, -.02), (R * .52, -.042), (R * .2, -.05), (0, -.05)], M['bowl'], 36, q, f), lathe('proj', [(R * .46, -.045), (R * .46, -.004), (R * .4, .004), (R * .37, 0)], M['chrome'], 28, q, f), lathe('eye0', [(R * .37, -.001), (R * .3, .007), (R * .22, .01)], M['bowl'], 24, q, f), lathe('eye', [(R * .22, .01), (R * .12, .0125), (0, .0135)], M['head'], 20, q, f), lathe('halo', [(R * .86, -.009), (R * .84, -.003), (R * .78, -.003), (R * .76, -.011)], M['drl'], 44, q, f)])
            continue
        if n > 6: # running light traces the lamp's own outline
            mid = (zs.min() + zs.max()) / 2; keep = [i for i in range(n) if (st in (None, 0, 'rim')) or (st == 'up' and zs[i] >= np.interp(loop[i].x, *_mid(loop))) or (st == 'low' and zs[i] < np.interp(loop[i].x, *_mid(loop))) or (st not in ('up', 'low'))]
            runs = _runs(keep, n)
            for run in runs:
                pts = [loop[i % n] for i in run]
                if len(pts) > 3: pts = D.resample(D.smooth_loop(pts, 0), .02); [T('drl', mir(pts, s), .0052, 'drl', 7, len(run) == n) for s in (1, -1)]
        N = spec.get('n', 2); sq = spec.get('sq'); xa, xb = lerp(x0, x1, .2), lerp(x0, x1, .8)
        for i in range(N):
            x = lerp(xa, xb, (i + .5) / N); sp = zspan(poly, x)
            if not sp: continue
            h = sp[1] - sp[0]; R = min(h * .33, (x1 - x0) / N * .36, spec.get('R', .032) * 1.15); z = (sp[0] + sp[1]) / 2 - h * .02
            for s in (1, -1):
                q, nn = at('front', (s * x, z));
                if q is None: continue
                q = q - nn * .034; f = Vector((nn.x * .25, -1, nn.z * .12)).normalized()
                if sq: m = Matrix.Translation(q) @ Vector((0, -1, 0)).rotation_difference(f).to_matrix().to_4x4(); [O.append(_xf(rbox('sq', (0, 0, 0), sz, M[mt], bv, 2), m @ Matrix.Translation((0, dy, 0)))) for sz, mt, bv, dy in (((R * 2.3, .03, R * 1.7), 'chrome', .004, .012), ((R * 2.05, .012, R * 1.45), 'lampdark', .003, -.0), ((R * 1.75, .014, R * 1.15), 'head', .004, -.006))]
                else: O.extend([lathe('barrel', [(R * 1.02, -.03), (R * 1.05, .004), (R * 1.0, .009), (R * .9, .004), (R * .86, -.012)], M['chrome'], 30, q, f), lathe('lens', [(R * .87, -.006), (R * .75, .006), (R * .55, .0125)], M['bowl'], 24, q, f), lathe('core', [(R * .55, .0125), (R * .3, .0175), (0, .019)], M['head'], 20, q, f), lathe('ring', [(R * 1.2, -.022), (R * 1.22, -.008), (R * 1.08, -.004)], M['satin'], 30, q, f)])
        for k in range(5): # reflector fins
            x = lerp(x0, x1, .12 + k * .19); sp = zspan(poly, x)
            if sp and sp[1] - sp[0] > .03:
                for s in (1, -1): pts = curve('front', [(s * x, z) for z in np.linspace(sp[0] + .008, sp[1] - .008, 5)], -.044); T('fin', pts, .0022, 'bowl', 5)
        for s, k in ((1, 'indL'), (-1, 'indR')): # indicator strip at the outer end
            x = x1 - (x1 - x0) * .07; sp = zspan(poly, x)
            if sp: T('ind', curve('front', [(s * x, z) for z in np.linspace(sp[0] + .006, sp[1] - .006, 5)], -.018), .006, k, 6)
    # ── tail lamps ──
    allT = []
    for r, spec, poly in c['tails']:
        if r not in G: continue
        skin(r, 'lens', inset=.0005); wall(r, .006, .03, 'tailh'); skin(r, 'tailh', inset=.03); xs = [p[0] for p in poly]; x0, x1 = min(xs), max(xs); st = spec.get('s', 'ring'); ctr = x0 < -.01; xl = 0 if ctr else x0; zs = [p[1] for p in poly]; z0, z1 = min(zs), max(zs)
        def strip(x_, z_, rad, mat, both=True):
            for s in ((1, -1) if both else (1,)): T('led', curve('rear', [(s * x, z) for x, z in zip(x_, z_)], -.012), rad, mat, 6)
        if st == 'round' or spec.get('c'):
            for cx, cz_, R in spec['c']:
                for s in (1, -1):
                    q, nn = at('rear', (s * cx * hw, cz_));
                    if q is None: continue
                    f = Vector((0, 1, 0)); q = q - nn * .004; O.extend([lathe('hs', [(R * 1.0, -.03), (R * 1.0, .004), (R * .95, .008), (R * .9, .002)], M['gloss'], 40, q, f), lathe('ro', [(R * .9, -.004), (R * .85, .004), (R * .74, .004), (R * .69, -.004)], M['tail'], 40, q, f), lathe('rb', [(R * .69, -.012), (R * .4, -.012)], M['tailh'], 32, q, f), lathe('ri', [(R * .4, -.012), (R * .36, .002), (R * .2, .006), (0, .007)], M['brake'], 28, q, f)])
            continue
        xx = np.linspace(xl + .012, x1 - .014, 26); sps = [zspan(poly, x) or (z0, z1) for x in xx]; lo = np.array([a for a, _ in sps]); hi = np.array([e for _, e in sps]); mid = (lo + hi) / 2; hh = float(np.median(hi - lo))
        if st == 'bar': strip(xx, mid + hh * .16, min(.008, hh * .16), 'tail'); strip(xx, mid - hh * .2, min(.006, hh * .13), 'brake')
        elif st == 'band':
            for k, m in ((.3, 'tail'), (0, 'brake'), (-.3, 'tail')): strip(xx, mid + hh * k, hh * .12, m)
        elif st == 'slats':
            n = 3 if hh < .09 else 5
            for i in range(n): strip(xx, lo + (hi - lo) * (i + .5) / n, min(.011, hh / n * .33), 'brake' if i % 2 else 'tail')
        elif st == 'vert':
            n = 3
            for i in range(n):
                xm = lerp(xl, x1, (i + .5) / n); w = (x1 - xl) / n * .36
                for s in (1, -1):
                    for k in np.linspace(-1, 1, 5): sp = zspan(poly, xm + k * w); sp and T('v', curve('rear', [(s * (xm + k * w), z) for z in np.linspace(sp[0] + .012, sp[1] - .012, 6)], -.012), w * .26, 'brake' if abs(k) < .3 else 'tail', 6)
        else:
            lp = curve('rear', ck.resample_closed(offset_poly(poly, -.013), .014), -.01); [T('ring', mir(D.resample(lp, .02, True), s), .0065, 'tail', 7, True) for s in ((1, -1) if not ctr else (1,))]; strip(xx[4:-4], mid[4:-4], min(.014, hh * .17), 'brake')
        for s, k in ((1, 'indL'), (-1, 'indR')): sp = zspan(poly, x1 - .02); sp and T('ti', curve('rear', [(s * (x1 - .02), z) for z in np.linspace(sp[0] + .008, sp[1] - .008, 5)], -.009), .007, k, 6)
        q, _ = at('rear', ((xl + (x1 - xl) * .12), (z0 + z1) / 2)); q is not None and [B((s * max(q.x, .16), q.y - .012, z0 - .03), (.09, .012, .022), 'rev', .004) for s in (1, -1)] if False else None
    skin('tblack', 'gloss', inset=.004); 
    # ── intakes ──
    for r, spec, poly in c['grl']:
        if r not in G: continue
        d = min(.075, spec.get('d', .06)) + .02; wall(r, .006, d, 'trim'); skin(r, 'dark', inset=d); skin(r, 'mesh', inset=d * .42); xs = [p[0] for p in poly]; x0, x1 = min(xs), max(xs); loop = None
        for lp in ck.boundary_loops(dom, G[r]):
            full = D.full_loop(b, dom, lp, .0); sets = [full] if full else [D.loop_points(b, dom, lp, 0, s) for s in (1, -1)]
            for P in sets: T('surround', D.resample(D.smooth_loop(P, 2), .022, True), .0055 if not spec.get('bar') == 2 else .009, 'chrome' if spec.get('bar') == 2 and not race else 'gloss', 6, True)
        nb = spec.get('nb', 0); bar = spec.get('bar')
        if bar and nb:
            vertical = car['id'] in ('jeeper', 'mustanger', 'sternC', 'sternGT') or 'kidney' in str(spec); zz = [p[1] for p in poly]; mt = 'chrome' if bar == 2 else 'gloss'
            if vertical:
                n = 7 if off else 13
                for x in np.linspace(x0, x1, n + 2)[1:-1]:
                    sp = zspan(poly, x)
                    if sp: P = curve('front', [(x, z) for z in np.linspace(sp[0] + .003, sp[1] - .003, 8)], -.012); len(P) > 2 and O.append(D.strip('bar', P, .012 if off else .007, .012, M['part' if trail(c) else mt], up=(0, -1, 0)))
            else:
                for z in np.linspace(min(zz), max(zz), nb + 2)[1:-1]:
                    xs_ = [x for x in np.linspace(x0 + .004, x1 - .004, 40) if (lambda sp: sp and sp[0] + .004 < z < sp[1] - .004)(zspan(poly, x))]
                    for seg in ([xs_] if x0 < 0 else [xs_, [-x for x in xs_]]): P = curve('front', [(x, z) for x in seg], -.014); len(P) > 2 and O.append(D.strip('bar', P, .011, .012, M[mt], up=(0, -1, 0)))
        elif not nb and x0 >= 0 or (x0 < 0 and not bar):
            zz = [p[1] for p in poly]; z = lerp(min(zz), max(zz), .45); xs_ = [x for x in np.linspace(x0 + .003, x1 - .003, 30) if (lambda sp: sp and sp[0] + .004 < z < sp[1] - .004)(zspan(poly, x))]
            if max(zz) - min(zz) > .1:
                for seg in ([xs_] if x0 < 0 else [xs_, [-x for x in xs_]]): P = curve('front', [(x, z) for x in seg], -.02); len(P) > 2 and O.append(D.strip('vane', P, .022, .006, M['gloss'], up=(0, -1, 0)))
    if 'intake' in G: wall('intake', .006, .12, 'trim'); skin('intake', 'dark', inset=.12); skin('intake', 'mesh', inset=.085)
    if 'hvent' in G: wall('hvent', .006, .05, 'gloss'); skin('hvent', 'dark', inset=.05); skin('hvent', 'mesh', inset=.028)
    if 'diff' in G:
        wall('diff', .006, .13, 'trim'); skin('diff', 'dark', inset=.13); y0 = gc + .04; h = g('diff', .2)
        for x in np.linspace(-.46, .46, 5 if not race else 7) * hw:
            q, _ = at('rear', (x, y0 + h * .3))
            if q is not None: B((x, q.y - .05, y0 + h * .33), (.009, .2, h * .62), 'carbon' if race else 'gloss', .003, RX(.12))
    if 'bed' in G:
        wall('bed', .006, .42, 'plastic'); skin('bed', 'plastic', inset=.42)
        for k in np.linspace(-.6, .6, 9): B((k * hw, -(c['dz'] + zR) / 2 - 0, c['dy'] - .405), (.03, c['dz'] - zR - .35, .014), 'plastic', .004)
        for s in (1, -1): T('bedrail', curve('top', [(s * hw * .83, y) for y in np.linspace(-c['dz'] + .1, -zR - .12, 14)], .02), .016, 'trim', 8)
    # ── arches ──
    clad = g('clad'); meta['tw'] = [at('side', (-a, (c['wr'] if a > 0 else c['wrR']) * 2 + .07))[0] for a in (ax, -ax)]; meta['tw'] = [round(float(q.x), 4) if q is not None else hw for q in meta['tw']]
    for a, P in c['arch'].items():
        R = c['wr'] if a > 0 else c['wrR']; pts = [(p, at('side', p)) for p in P]; pts = [(p, q[0], q[1]) for p, q in pts if q[0] is not None]
        if len(pts) < 5: continue
        cy = R + .02; path = [q for _, q, _ in pts]; radial = [Vector((0, p[0] + a, p[1] - cy)).normalized() for p, _, _ in pts]; xm = max(q.x for q in path)
        def band(prof, mat, out=O, smooth=True, lift=None):
            for s in (1, -1):
                rows = []
                for i, (q, n) in enumerate(zip(path, radial)):
                    u = i / (len(path) - 1); e = math.sin(math.pi * u) ** .35; rows.append([Vector((s * ((q.x if lift is None else lerp(q.x, xm, lift)) + dx * (e if dx > 0 else 1)), q.y + n.y * dr, q.z + n.z * dr)) for dx, dr in prof])
                m = len(prof); F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(rows) - 1) for j in range(m - 1)]; F = F if s < 0 else [f[::-1] for f in F]; o = new_object('arch', [p for r in rows for p in r], F, M[mat], smooth=smooth, fix_winding=False); out.append(o)
        if off:
            xo = hw + (.055 if not trail(c) else .10); xi = hw * (.62 if trail(c) and a > 0 else .9); r = R + .115; t = .035 if trail(c) else .06; prof = [(-r * 1.02, R * .55), (-r * .98, R * .95), (-r * .62, R + r * .82), (-r * .5, R + r * .9), (r * .5, R + r * .9), (r * .62, R + r * .82), (r * .98, R * .95), (r * 1.04, R * .5)]; prof = [(-r * .97, R * 1.32), (-r * .93, R * 1.5), (-r * .8, R + r * .74), (-r * .62, R + r * .88), (-r * .3, R + r * .93), (r * .45, R + r * .93), (r * .66, R + r * .84), (r * .92, R * 1.15), (r * 1.02, R * .62)] if trail(c) and a > 0 else prof; P2 = ck.spline([(0, y - a, z) for y, z in prof], 5); m = len(P2); cx = R * .7
            for s in (1, -1):
                V = []
                for q in P2:
                    n = Vector((0, q.y + a, q.z - cx)).normalized(); fr = xo - .05 * abs(q.y + a) / r * (.3 if trail(c) and a > 0 else 1 if trail(c) else .4); o_ = q + n * t; V += [(s * xi, q.y, q.z), (s * (fr - .012), q.y, q.z), (s * fr, q.y + n.y * .01, q.z + n.z * .01), (s * fr, o_.y - n.y * .012, o_.z - n.z * .012), (s * (fr - .016), o_.y, o_.z), (s * xi, o_.y, o_.z)]
                F = [(i * 6 + j, i * 6 + 6 + j, i * 6 + 6 + (j + 1) % 6, i * 6 + (j + 1) % 6) for i in range(m - 1) for j in range(6)] + [tuple(range(6)), tuple(range(m * 6 - 1, m * 6 - 7, -1))]; o = new_object('fender', V, F, M['plastic'], smooth=False, fix_winding=True); me = o.data; [setattr(p_, 'use_smooth', True) for p_ in me.polygons]; me.set_sharp_from_angle(angle=.5); O.append(o)
        else:
            band([(-.05, -.0125), (-.004, -.0125), (.003, -.009), (.0065, -.002), (.0055, .008), (-.001, .022)], 'paint')
        k = [(q.x - .02) for q in path]; liner = [[Vector((0, q.y, q.z)) + n * .0 for q, n in zip(path, radial)]]
        for s in (1, -1):
            V = []; F = []; ix = hw * .52 if not off else hw * .6
            for i, (q, n) in enumerate(zip(path, radial)): V += [(s * (q.x - .004), q.y, q.z), (s * (q.x - .1), q.y + n.y * .012, q.z + n.z * .012), (s * ix, q.y + n.y * .012, q.z + n.z * .012)]
            F = [(i * 3 + j, i * 3 + 3 + j, i * 3 + 4 + j, i * 3 + 1 + j) for i in range(len(path) - 1) for j in range(2)]; F = [f[::-1] for f in F] if s < 0 else F; O.append(new_object('well', V, F, M['dark'], fix_winding=False)); O.append(new_object('well2', V, [f[::-1] for f in F], M['dark'], fix_winding=False))
            [O.append(new_object('inner', [V[i * 3 + 2] for i in range(len(path))], [t], M['dark'], smooth=False, fix_winding=False)) for t in ((tuple(range(len(path)))[::-1], tuple(range(len(path)))) if not off else ())]
        for kn, w in (('kit1', .038), ('kit2', .08)):
            if off: continue
            o = opt.setdefault(kn, []); band([(-.03, -.03), (w * .92, -.03), (w, -.024), (w, .0), (w * .82, .035), (w * .35, .072), (-.004, .092)], 'paint', o, lift=.55)
            for s in (1, -1):
                for i in range(3, len(path) - 3, 4): q, n = path[i], radial[i]; o.append(lathe('rivet', [(.006, 0), (.0055, .003), (0, .0045)], M['satin'], 8, (s * (q.x + .012), q.y + n.y * .078, q.z + n.z * .078), (s, 0, 0)))
    aero(c, at, curve, T, B, RX, RY, RZ, opt); trims(c, at, curve, T, B, RX, RY, RZ); under(c, T, B, RX, RY, RZ); cabin(c, T, B, RX, RY, RZ)
trail = lambda c: c['trail']
def _xf(o, m): o.matrix_world = m @ o.matrix_world; return o
def _mid(loop):
    xs = np.array([p.x for p in loop]); zs = np.array([p.z for p in loop]); X = np.linspace(xs.min(), xs.max(), 12); w = (X[1] - X[0]) * .9; Z = []
    for x in X: k = zs[np.abs(xs - x) < w]; Z.append((k.min() + k.max()) / 2 if len(k) else zs.mean())
    return X, Z
def _runs(keep, n):
    if len(keep) == n: return [list(range(n))]
    K = set(keep); out = []; start = next((i for i in range(n) if i not in K), 0); cur = []
    for j in range(start, start + n + 1):
        if j % n in K: cur.append(j)
        elif cur: out.append(cur); cur = []
    return [r for r in out if len(r) > 5]
def foil(M, w, chord, zfn, y0, ang, mat, th=.11, camber=.05, n=22, sweep=0., tip=1.):
    """a real aerofoil across the car: rounded leading edge, sharp trailing edge, optional sweep and taper"""
    u = (1 - np.cos(np.linspace(0, math.pi, 13))) / 2; yt = th * 5 * (.2969 * np.sqrt(u) - .126 * u - .3516 * u ** 2 + .2843 * u ** 3 - .1015 * u ** 4); cm = -camber * 4 * u * (1 - u); up = np.stack([u, cm + yt], 1); dn = np.stack([u, cm - yt], 1)[::-1][1:-1]; sec = np.vstack([up, dn]); m = len(sec); V = []; F = []
    for i in range(n + 1):
        t = i / n * 2 - 1; ch = chord * lerp(1, tip, abs(t) ** 2.5); a = ang
        for s, h in sec: Y = (s - .5) * ch; Z = h * ch; V.append((t * w, y0 + sweep * abs(t) ** 2 + Y * math.cos(a) - Z * math.sin(a), zfn(t) + Y * math.sin(a) + Z * math.cos(a)))
    for i in range(n):
        for j in range(m): F.append((i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m))
    F += [tuple(range(m))[::-1], tuple(range(n * m, n * m + m))]; return new_object('foil', V, F, M[mat], fix_winding=True)
def aero(c, at, curve, T, B, RX, RY, RZ, opt):
    S, g, hw, M, O, zF, zR, gc, ax, bz = c['S'], c['g'], c['hw'], c['M'], c['O'], c['zF'], c['zR'], c['gc'], c['ax'], c['bz']; off = c['off']; tail = c['tailY'] if not c['tailgate'] else c['H'] - .06; Y = -zR
    def outline(z, lift, ends=.93):
        P = []
        for x in np.linspace(-ends, ends, 41) * hw: q, n = at('front', (x, z)); q is not None and P.append(q + Vector((0, -lift, 0)))
        return P
    def lip(out, lift, th, mat, z, back=.12):
        P = outline(z + .045, lift)
        if len(P) < 6: return
        V = []; m = 4
        for p in P: V += [(p.x, p.y + back + lift, z + th), (p.x, p.y, z + th * .8), (p.x, p.y + .003, z), (p.x, p.y + back + lift, z)]
        F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(P) - 1) for j in range(3)]; out.append(new_object('lip', V, F, M[mat], smooth=False))
    if c['modern']: lip(O, .012, .012, 'gloss', gc + .012, .1)
    if c['IN'] is not None and not c['race']:
        for y in np.linspace(-c['roofR'] + .16, -c['dz'] - .02, 5):
            P = [q for q in (at('top', (x, y), .016)[0] for x in np.linspace(-.44, .44, 15) * hw) if q is not None]; len(P) > 8 and O.append(D.strip('louvre', P, .055, .008, M['gloss'], up=(0, 0, 1)))
    if not off:
        lip(opt.setdefault('front1', []), .025, .02, 'gloss', gc + .008); lip(opt.setdefault('front2', []), .075, .014, 'carbon', gc + .004, .2); f3 = opt.setdefault('front3', []); lip(f3, .11, .014, 'carbon', gc + .0, .24)
        for s in (1, -1):
            q, _ = at('front', (s * hw * .5, gc + .05)); q is not None and f3.append(ck.tube('rod', [q + Vector((0, -.07, -.02)), q + Vector((0, .02, .1))], .005, M['satin'], 8))
            for k in (0, 1):
                p, n = at('side', (-(ax + c['wr'] + .14), lerp(gc, c['noseY'], .42 + k * .26))); 
                if p is not None: B((s * (p.x + .045), p.y - k * .02, p.z), (.13, .2 - k * .04, .006), 'carbon', .002, RX(-.3) @ RY(s * .12), f3)
        yy = np.linspace(-(ax - c['wr'] - .1), ax - c['wrR'] - .1, 16)
        for nm, w, mt in (('skirt1', .035, 'gloss'), ('skirt2', .075, 'carbon')):
            o = opt.setdefault(nm, [])
            for s in (1, -1):
                pts = [q for q in (at('side', (y, gc + .09))[0] for y in yy) if q is not None]; V = []; 
                for q in pts: V += [(s * (q.x - .05), q.y, gc + .035), (s * (q.x + w), q.y, gc + .03), (s * (q.x + w), q.y, gc + .017), (s * (q.x - .05), q.y, gc + .01)]
                o.append(new_object('skirt', V, [(i * 4 + j, i * 4 + 4 + j, i * 4 + 5 + j, i * 4 + 1 + j) for i in range(len(pts) - 1) for j in range(3)], M[mt], smooth=False))
                if nm == 'skirt2' and pts: q = pts[-1]; B((s * (q.x + w - .004), q.y - .12, gc + .085), (.007, .26, .13), 'carbon', .003, RX(-.18), o)
        for nm, n, big in (('rear1', 5, 0), ('rear2', 7, 1)):
            o = opt.setdefault(nm, []); P = [q for q in (at('rear', (x, gc + .1))[0] for x in np.linspace(-.8, .8, 25) * hw) if q is not None]; V = []
            for q in P: V += [(q.x, q.y - .16, gc + .02), (q.x, q.y + .02 + .05 * big, gc + .075), (q.x, q.y + .02 + .05 * big, gc + .063), (q.x, q.y - .16, gc + .008)]
            if len(P) > 4: o.append(new_object('blade', V, [(i * 4 + j, i * 4 + 4 + j, i * 4 + 5 + j, i * 4 + 1 + j) for i in range(len(P) - 1) for j in range(3)], M['carbon'], smooth=False))
            for x in np.linspace(-.56, .56, n) * hw: q, _ = at('rear', (x, gc + .1)); q is not None and B((x, q.y - .03 + .03 * big, gc + .1), (.008, .24, .12 + .03 * big), 'carbon', .003, RX(.2), o)
    # spoilers
    dk = lambda x, y: (lambda q: q.z if q is not None else tail)(at('top', (x, y))[0]); deck = lambda x: max(dk(x, Y - .2), dk(x, Y - .12), tail - .04); D0 = deck(0); dw = lambda t, w: deck(min(abs(t) * w, hw * .8))
    if not c['tailgate']:
        w = hw * .7; opt['sp_lip'] = [foil(M, w, .13, lambda t: dw(t, w) + .022, Y - .06, .28, 'paint', .13, -.02, tip=.7)]
        w1 = hw * .74; P = opt['sp_duck'] = [foil(M, w1, .3, lambda t: dw(t, w1) + .03 - .02 * abs(t) ** 3, Y - .1, .3, 'paint', .17, -.03, tip=.75)]
        o = opt['sp_mid'] = [foil(M, hw * .82, .2, lambda t: D0 + .17, Y - .07, .12, 'paint', .12, .03, sweep=-.03)]
        for s in (1, -1): B((s * hw * .6, Y - .09, D0 + .075), (.03, .13, .2), 'paint', .012, RX(-.18), o)
        def gt(h, w, ch, big, mt='carbon'):
            o = [foil(M, w, ch, lambda t: D0 + h + .012 * math.cos(t * 3.1), Y - (.10 if big else .04), .16, mt, .11, .06)]
            if big: o.append(foil(M, w, ch * .34, lambda t: D0 + h + .068, Y + ch * .33, .55, mt, .11, .05))
            for s in (1, -1):
                B((s * (w + .004), Y - (.08 if big else .03), D0 + h - .02), (.007, ch * 1.25, .17 if big else .13), mt, .003, RX(.05), o); x = s * hw * .4; z0 = deck(abs(x)) - .01
                V = [(-.09, z0), (.05, z0), (.02, D0 + h - .05), (.035, D0 + h + .01), (-.05, D0 + h + .02), (-.075, D0 + h - .06)]; yb = Y - (.13 if big else .08); n = len(V); vv = [(x + e, yb + a, z) for e in (-.005, .005) for a, z in V]; o.append(new_object('strut', vv, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], M['satin' if big else 'gloss'], smooth=False))
            return o
        opt['sp_gt'] = gt(.25, hw * .86, .27, 0); opt['sp_gtbig'] = gt(.34, hw * .95, .34, 1)
        o = opt['sp_active'] = [foil(M, hw * .68, .24, lambda t: dw(t, hw * .68) + .055, Y - .16, .1, 'gloss', .1, .02, tip=.85)]; [B((s * .42, Y - .15, D0 + .02), (.03, .08, .08), 'gloss', .008, None, o) for s in (1, -1)]
        o = opt['sp_hoop'] = [foil(M, hw * .76, .2, lambda t: D0 + .2 - .03 * abs(t) ** 4, Y - .06, .1, 'paint', .13, .02)]; [B((s * hw * .74, Y - .11, D0 + .08), (.035, .16, .2), 'paint', .015, RX(.35) @ RY(-s * .12), o) for s in (1, -1)]
        o = opt['sp_rally'] = [foil(M, hw * .84, .27, lambda t: D0 + .27, Y - .06, .2, 'paint', .12, .04), foil(M, hw * .78, .13, lambda t: D0 + .15, Y - .12, .2, 'paint', .12, .03)]; [B((s * hw * .5, Y - .1, D0 + .12), (.028, .17, .27), 'paint', .01, RX(-.15), o) for s in (1, -1)]; [B((s * hw * .845, Y - .05, D0 + .245), (.008, .3, .12), 'paint', .003, None, o) for s in (1, -1)]
    else:
        yr = -c['roofR']; w = hw * c['rw'] * .86; ztop = c['H'] - .045; mk = lambda ch, up, m, ang=-.06: [foil(M, w, ch, lambda t: ztop + up - .02 * abs(t) ** 3, yr + .06 + ch * .3, ang, m, .12, .0, tip=.85)]; opt['sp_roof'] = mk(.26, .0, 'paint'); opt['sp_lip'] = mk(.2, .0, 'paint'); opt['sp_duck'] = mk(.3, .015, 'paint', .06); opt['sp_mid'] = mk(.34, .02, 'gloss', .08)
        for k, h, ch in (('sp_gt', .14, .26), ('sp_gtbig', .24, .34)): o = opt[k] = mk(ch, h, 'carbon', .16); [B((s * w * .55, yr + .1, ztop + h * .5), (.012, .16, h + .05), 'gloss', .004, RX(.1), o) for s in (1, -1)]; [B((s * (w + .003), yr + .12, ztop + h - .02), (.007, ch * 1.2, .14), 'carbon', .003, None, o) for s in (1, -1)]
    # bonnet options: vents, scoop, cowl dome
    cz, cy = c['cz'], c['cy']; ym = -(cz + zF) / 2
    def top(x, y, l=0.): return at('top', (x, y), l)[0]
    o = opt['hood1'] = []
    for s in (1, -1):
        for k in range(4): P = [top(s * x, ym + .1 + k * .035 - (x - .2) * .1, .004) for x in np.linspace(.17, hw * .52, 7)]; all(P) and [o.append(D.strip('vent', P, .024, .008, M['gloss'], up=(0, 0, 1)))]
    o = opt['hood2'] = []; q = top(0, ym + .12)
    if q is not None:
        V = []; rows = 9
        for i in range(rows): u = i / (rows - 1); w = .2 + .06 * u; y = ym - .1 + u * .42; V += [Vector(top(t * w, y, .0)) + Vector((0, 0, .075 * (1 - u) ** 1.2 * (1 - abs(t) ** 4) - .002)) for t in np.linspace(-1, 1, 13)]
        o.append(new_object('scoop', V, [(i * 13 + j, i * 13 + j + 1, i * 13 + 14 + j, i * 13 + 13 + j) for i in range(rows - 1) for j in range(12)], M['paint'])); m = [V[j] for j in range(13)]; bt = [Vector(top(t * .2, ym - .1, .0)) for t in np.linspace(-1, 1, 13)]; back = [v + Vector((0, .05, 0)) for v in m]; o.append(new_object('mouth', [v + Vector((0, .02, 0)) for v in m] + [v + Vector((0, .02, 0)) for v in bt], [(j, j + 1, j + 14, j + 13) for j in range(12)], M['mesh'])); o.append(new_object('mouth2', back + [v + Vector((0, .05, 0)) for v in bt], [(j, j + 1, j + 14, j + 13) for j in range(12)], M['dark']))
    o = opt['hood3'] = []; V = []; rows, cols = 11, 15
    for i in range(rows):
        for t in np.linspace(-1, 1, cols): u = i / (rows - 1); y = lerp(-(zF - .35), -(cz + .08), u); x = t * hw * .42; q = top(x, y); q = q if q is not None else Vector((x, y, cy)); V.append(q + Vector((0, 0, .045 * math.sin(math.pi * min(1, u * 1.0 + .08)) ** .6 * (1 - abs(t) ** 5) - .001)))
    o.append(new_object('dome', V, [(i * cols + j, i * cols + j + 1, i * cols + cols + j + 1, i * cols + cols + j) for i in range(rows - 1) for j in range(cols - 1)], M['paint']))
    # exhausts
    ex = S.get('ex') or [0]; er = ex[3] if len(ex) > 3 else .05; ey = max(ex[2] if len(ex) > 2 else .27, gc + .05)
    def pipes(name, n, er, mat):
        o = opt[name] = []; e = []
        for i in range(n):
            pair = 2 if n == 4 else 1; s = 1 if n == 1 else (-1 if i < n / 2 else 1); k = i % pair; x = ((ex[1] if ex[0] == 1 else .5) if len(ex) > 1 else .5) * hw if n == 1 else s * ((ex[1] if len(ex) > 1 else .5) * hw + (k * er * 2.35 if pair > 1 else 0)); q, _ = at('rear', (x, ey)); y = (q.y if q is not None else Y - .1) + (.02 if not off else -.12)
            o += [lathe('tip', [(er * .92, -.2), (er * .98, -.02), (er * 1.0, .012), (er * .975, .02), (er * .93, .021), (er * .9, .014), (er * .88, -.02), (er * .86, -.09)], M[mat], 30, (x, y, ey), (0, 1, 0)), lathe('bore', [(er * .86, -.09), (er * .3, -.1), (0, -.1)], M['tipin'], 20, (x, y, ey), (0, 1, 0))]; e.append([x, ey, -y - .02])
        return e
    m = c['meta']; m['exh'] = pipes('exh0', ex[0], er, 'tip') if ex[0] else []
    if ex[0]: m['exh1'] = pipes('exh1', 2, er * 1.15, 'tip'); m['exh2'] = pipes('exh2', 4, er * .85, 'tip'); m['exh3'] = pipes('exh3', 1, .075, 'rust')
def trims(c, at, curve, T, B, RX, RY, RZ):
    S, g, hw, M, O, zF, zR, gc, ax, bz, H = c['S'], c['g'], c['hw'], c['M'], c['O'], c['zF'], c['zR'], c['gc'], c['ax'], c['bz'], c['H']; off, race = c['off'], c['race']; b = c['b']; opt = c['opt']; chrome = g('chrome'); cz = c['cz']
    # mirrors: stalk, sculpted shell, glass, indicator
    p, n = at('side', (-(cz - .36), float(bz(-(cz - .36))) + .02)); 
    if p is None: p = Vector((hw * .9, -(cz - .36), float(bz(0))))
    for nm, race_m in (('mir0', 0), ('mir1', 1)):
        o = opt[nm] = []; big = off and not race_m
        for s in (1, -1):
            sx, sy, sz = ((.105, .055, .075) if not big else (.1, .06, .115)) if not race_m else (.088, .05, .04); C = Vector((p.x + .13 if not race_m else p.x + .11, p.y - .0, p.z + (.105 if not big else .13)))
            V = []; r, q = 20, 12; e = .62
            for i in range(q + 1):
                f = (i / q - .5) * math.pi
                for j in range(r): a = j / r * 2 * math.pi; pw = lambda v: math.copysign(abs(v) ** e, v); X, Yv, Z = pw(math.cos(f)) * pw(math.cos(a)), pw(math.sin(f)), pw(math.cos(f)) * pw(math.sin(a)); k = 1 - .3 * max(0, -Yv); V.append((s * (C.x + sx * X * k), C.y + sy * (Yv if Yv < 0 else Yv * .55), C.z + sz * Z * k + (.01 * X)))
            F = [(i * r + j, i * r + (j + 1) % r, (i + 1) * r + (j + 1) % r, (i + 1) * r + j) for i in range(q) for j in range(r)]; o.append(new_object('shell', V, F, M['carbon' if race_m or race else 'plastic' if big else 'paint'])); B((s * C.x, C.y + sy * .56, C.z), (sx * 1.74, .004, sz * 1.62), 'mirror', .002, RZ(s * .06), o); B((s * (C.x + sx * .2), C.y - sy * .9, C.z - sz * .1), (sx * 1.0, .012, .009), 'indL' if s > 0 else 'indR', .003, RZ(s * .25), o) if not race_m else None
            o.append(tube('stalk', [(s * (p.x - .03), p.y - .01, p.z - .02), (s * (p.x + .04), p.y - .005, p.z + .02), (s * (C.x - sx * .3), C.y, C.z - sz * .55)], .013 if not race_m else .008, M['gloss' if not race_m else 'carbon'], 8))
    # door handles, sill step, waist trim
    for i, (f0, f1) in enumerate(c['doors']):
        y = -f1 - .15; z = float(bz(y)) - (.105 if not off else .13); q, n = at('side', (y, z)); 
        if q is None: continue
        for s in (1, -1):
            r = Matrix.Rotation(0, 4, 'Z'); m = 'chrome' if chrome else 'plastic' if off else 'part'
            B((s * (q.x - .004), q.y, q.z), (.012, .19, .042), 'dark', .005); B((s * (q.x + .01), q.y - .004, q.z + .004), (.016, .165, .021), m, .007, None, O, 3)
        if off:
            for s in (1, -1):
                for zz in (z - .05, gc + .3): q2, _ = at('side', (-f0 + .03, zz)); q2 is not None and B((s * (q2.x + .008), q2.y, q2.z), (.022, .1, .045), 'plastic', .006)
    if g('bumper'): # chrome bumpers of the classics: a round-edged bar on two irons with over-riders
        for view, v, top in (('front', g('bumper'), S['noseY']), ('rear', .22, S['tailY'])):
            z = lerp(gc, top, v); P = curve(view, [(x * hw, z) for x in np.linspace(-.93, .93, 41)], .045)
            for dz_, r in ((.018, .021), (0, .024), (-.018, .021)): T('bump', [p + Vector((0, 0, dz_)) for p in P], r, 'chrome', 10)
            for x in (-.42, .42):
                q, n = at(view, (x * hw, z)); q is not None and B((q + n * .07), (.034, .045, .135), 'chrome', .015, None, O, 3)
    if chrome: [T('waist', [Vector((s * q.x, q.y, q.z)) for q in curve('side', [(y, float(bz(y)) + .015) for y in np.linspace(-c['doors'][0][0], -c['doors'][-1][1], 20)], .003)], .006, 'chrome', 6) for s in (1, -1)]
    # wipers
    q0 = [at('front', (x, z)) for x, z in ()]
    for x0, x1 in ((.55, .0), (-.08, -.6)):
        P = []; t0 = 8.15
        for u in np.linspace(0, 1, 7):
            x = lerp(x0, x1, u) * hw; lo, hi = 0, 4
            for _ in range(18):
                m = (lo + hi) / 2
                if b.eval([m], [t0 + .12 + .38 * u])[0, 0] < abs(x): lo = m
                else: hi = m
            v = b.eval([lo], [t0 + .12 + .38 * u])[0]; nn = b.normal([lo], [t0 + .12 + .38 * u])[0]; sg = 1 if x >= 0 else -1; P.append(Vector((sg * v[0], v[1], v[2])) + Vector((sg * nn[0], nn[1], nn[2])) * .012)
        T('wiper', P, .0055, 'trim', 6); T('arm', [P[0] + Vector((0, -.05, -.02)), P[0] + Vector((0, 0, .012)), P[3] + Vector((0, 0, .01))], .006, 'trim', 6)
    # plate, emblem, aerial
    if not race:
        zp = lerp(gc, c['tailY'], .5 if not off else .4); q, n = at('rear', (0, zp)); 
        if q is not None and not g('spare'):
            a = math.atan2(n.z, max(n.y, .2)); B((0, q.y + .004, zp), (.46, .012, .125), 'plastic', .005, RX(a)); o = D.plate('plate', (0, q.y + .0125, zp + .0), (0, n.y, n.z), (.44, .105), M['plate']); O.append(o)
    ze = lerp(c['noseY'], float(c['hoodp'](-(zF - .3))), .3); q, n = at('top', (0, -(zF - .1))); 
    if q is not None and not off: O.extend([lathe('badge', [(.03, -.004), (.031, .002), (.028, .004), (.026, .0025), (0, .003)], M['chrome'], 28, q, n), lathe('badge2', [(.0262, .0028), (.02, .004), (0, .0045)], M['gloss'], 24, q, n)])
    if not off and not race: q, n = at('top', (0, -c['roofR'] - .02)); q is not None and [B(q + n * .018, (.035, .11, .036), 'gloss', .014, None, O, 3)]
    # bumpers and kit for the trail trucks
    if off:
        zb = gc + .2; w = hw * (.93 if c['trail'] else .97); q, _ = at('front', (0, zb)); yF = (q.y if q is not None else -zF) - .1
        for y, sg in ((yF, -1), (-zR + .07, 1)):
            V = []; prof = [(.10, -.085), (0, -.085), (-.03, -.05), (-.03, .03), (-.005, .06), (.10, .06)]; X = np.linspace(-1, 1, 21)
            for t in X: k = .16 * max(0, abs(t) - .62) / .38; h = 1 - .35 * max(0, abs(t) - .7) / .3; V += [(t * w, y + sg * -1 * 0 + (-sg) * (-(a) + 0) * 1 - sg * k, zb + e * h) if sg > 0 else (t * w, y + a + k, zb + e * h) for a, e in prof]
            m = len(prof); O.append(new_object('bumper', V, [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(20) for j in range(m - 1)] + [tuple(range(m)), tuple(range(20 * m, 21 * m))], M['plastic'], smooth=False))
            for s in (1, -1): # recovery shackles
                yy = y + sg * .04; B((s * .36, yy, zb - .03), (.022, .07, .07), 'red', .006); O.append(tube('shackle', [(s * .36 + .03 * math.cos(a), yy + sg * .035, zb - .045 + .04 * math.sin(a)) for a in np.linspace(math.pi, 2 * math.pi, 10)], .009, M['satin'], 8)); 
                if sg < 0: B((s * w * .78, y - .035, zb - .01), (.12, .02, .06), 'gloss', .008); O.append(lathe('fog', [(.028, 0), (.03, .006), (.024, .009), (0, .011)], M['drl'], 20, (s * w * .78, y - .044, zb - .01), (0, -1, 0)))
        B((0, yF - .035, zb), (.34, .05, .075), 'gloss', .01); O.append(lathe('drum', [(.03, -.12), (.03, .12)], M['steel'], 18, (0, yF - .04, zb), (1, 0, 0))); T('hook', [(0, yF - .07, zb), (0, yF - .09, zb - .02), (.02, yF - .09, zb - .045), (.035, yF - .085, zb - .025)], .008, 'red', 8)
        if g('bull') or c['trail']: R = .025; T('hoop', ck.spline([(-w * .5, yF, zb + .05), (-w * .46, yF - .03, zb + .24), (-w * .3, yF - .035, zb + .32), (w * .3, yF - .035, zb + .32), (w * .46, yF - .03, zb + .24), (w * .5, yF, zb + .05)], 6), R, 'trim', 10); T('hoop2', [(-w * .47, yF - .025, zb + .17), (w * .47, yF - .025, zb + .17)], .02, 'trim', 10)
        for s in (1, -1): # rock sliders
            x = s * (hw + .02); a, e = -(ax - c['wr'] - .17), ax - c['wrR'] - .17; T('slider', [(x, a, gc - .02), (x, e, gc - .02)], .034, 'trim', 12); [T('leg', [(x, y, gc - .02), (s * hw * .7, y, gc + .06)], .02, 'trim', 8) for y in np.linspace(a + .1, e - .1, 3)]
        if g('spare'):
            z = lerp(gc, H, .47); y = -zR + .17; R = c['wr'] * .97; O.append(tube('carrier', [(0, -zR - .02, z), (0, y, z)], .06, M['trim'], 12)); c['meta']['spare'] = [0, z, -y, R]
    if off: # trail kit, each piece its own switch in the spec sheet
        if g('pods'):
            for x in (-.42, -.15, .15, .42):
                o = Vector((x, yF - .075, zb + .235)); O.extend([lathe('pod', [(.012, .06), (.05, .048), (.078, .016), (.082, -.012), (.078, -.02), (.072, -.016)], M['gloss'], 32, o, (0, 1, 0)), lathe('pbowl', [(.072, .002), (.052, -.016), (.024, -.03), (0, -.032)], M['bowl'], 28, o + Vector((0, -.006, 0)), (0, -1, 0)), lathe('pled', [(.02, -.014), (.017, -.004), (0, -.003)], M['head'], 18, o + Vector((0, -.006, 0)), (0, -1, 0))])
        if g('snork'):
            xs = -(hw * c['rw'] + .05); y = -(c['cz'] - .12); T('snorkel', ck.spline([(-hw * .93, y - .36, c['cy'] - .1), (-hw * .97, y - .16, c['cy'] - .02), (xs - .06, y + .02, c['cy'] + .12), (xs - .02, -(c['wsT'] + .03), H - .16), (xs - .015, -(c['wsT'] + .0), H + .08)], 6), .036, 'plastic', 14); B((xs - .015, -(c['wsT'] + .03), H + .13), (.1, .13, .11), 'plastic', .02)
        zr2 = H + (.1 if not c['bed'] else -.02); yb = -c['roofR'] - .55
        if g('boards'):
            for k, m in ((0, 'red'), (1, 'gloss')): B((-hw * .42, yb - .1, zr2 + .03 + .045 * k), (.3, 1.05, .034), m, .012); [B((-hw * .42 + u, yb - .1 + v, zr2 + .05 + .045 * k), (.035, .05, .014), m, .004) for u in (-.09, 0, .09) for v in np.linspace(-.42, .42, 8)]
            T('shaft', [(hw * .5, yb - .55, zr2 + .03), (hw * .5, yb + .22, zr2 + .03)], .016, 'steel', 10); B((hw * .5, yb + .34, zr2 + .035), (.2, .28, .02), 'red', .01); B((hw * .12, yb, zr2 + .11), (.42, .62, .2), 'plastic', .03); B((hw * .12, yb, zr2 + .215), (.44, .64, .02), 'gloss', .008)
        if g('beacon'):
            for s in (1, -1): O.append(lathe('beacon', [(.045, 0), (.045, .03), (.036, .075), (0, .085)], M['tail'], 20, (s * hw * .62, -c['roofR'] - .12, H + .09), (0, 0, 1)))
        if g('flaps'):
            for yw in (-ax, ax):
                for s in (1, -1): B((s * hw * .93, yw + c['wr'] + .15, gc + .07), (.3, .014, .3), 'plastic', .005)
    if g('rack') or (off and g('lamps')) or car_is(c, 'raptor', 'buggy', 'defend', 'cruiser'):
        y0, y1 = -(c['wsT'] - .12), -c['roofR'] - .1; z = H + .075; x = hw * c['rw'] * .8
        if not c['bed'] and not car_is(c, 'buggy'):
            for s in (1, -1): T('rail', [(s * x, y0, z), (s * x, y1, z)], .017, 'trim', 10); [T('foot', [(s * x, y, z), (s * x * 1.02, y, H - .04)], .014, 'trim', 8) for y in np.linspace(y0 + .05, y1 - .05, 4)]
            [T('slat', [(-x, y, z), (x, y, z)], .011, 'trim', 8) for y in np.linspace(y0, y1, 8)]
        if c['bed'] or car_is(c, 'buggy'): [B((s * x * .72, y0 - .03, H + .02), (.05, .03, .13), 'trim', .006) for s in (1, -1)] # the light bar stands on two brackets
        yl = y0 - .03; B((0, yl, z + .012), (x * 1.9, .075, .085), 'gloss', .015); [O.extend([lathe('ld', [(.032, 0), (.03, .006), (.012, .008), (0, .0085)], M['head'], 16, (u, yl - .038, z + .012), (0, -1, 0)), lathe('lr', [(.037, 0), (.037, .008), (.032, .007)], M['bowl'], 16, (u, yl - .037, z + .012), (0, -1, 0))]) for u in np.linspace(-x * .86, x * .86, 10)]
    if g('lamps') and not off:
        for x in (-.36, -.125, .125, .36):
            q, _ = at('front', (x * hw * 1.35, c['noseY'] - .085))
            if q is None: continue
            o = q + Vector((0, -.045, .035)); O.extend([lathe('pod', [(.012, .055), (.045, .042), (.062, .012), (.064, -.012), (.06, -.018), (.056, -.014)], M['gloss'], 28, o, (0, 1, 0)), lathe('pbowl', [(.056, .004), (.04, -.014), (.018, -.026), (0, -.028)], M['bowl'], 24, o + Vector((0, -.006, 0)), (0, -1, 0)), lathe('pled', [(.014, -.012), (.012, -.004), (0, -.003)], M['head'], 16, o + Vector((0, -.006, 0)), (0, -1, 0)), T('pst', [o + Vector((0, .02, -.055)), o + Vector((0, .05, -.09))], .008, 'trim', 6)])
    if g('lightbar'):
        B((0, .2, H + .02), (1.12, .24, .035), 'gloss', .012)
        for s, m in ((1, 'polB'), (-1, 'polR')): [B((s * (.09 + i * .13), .2, H + .062), (.118, .2, .062), m, .016) for i in range(4)]
    if race:
        q, n = at('top', (hw * .3, -(zF - .28))); [B((s * .2, 0, 0), (.001, .001, .001), 'dark') for s in ()]; 
        for s in (1, -1): q, n = at('top', (s * hw * .5, -(zF - .24))); q is not None and O.append(lathe('pin', [(.016, 0), (.015, .004), (.006, .006), (0, .006)], M['satin'], 16, q, n))
        T('ant', [(.1, .1, H - .02), (.1, .22, H + .22)], .003, 'trim', 5); q, n = at('side', (-(cz - .15), gc + .42)); 
def car_is(c, *ids): return c['car']['id'] in ids
def under(c, T, B, RX, RY, RZ):
    S, hw, M, O, zF, zR, gc, ax = c['S'], c['hw'], c['M'], c['O'], c['zF'], c['zR'], c['gc'], c['ax']; off = c['off']; wr, wrR = c['wr'], c['wrR']
    if not off:
        B((0, -(ax - wr - .1 + -ax + wrR + .1) / 2, gc + .03), (hw * 1.8, 2 * ax - wr - wrR - .16, .03), 'dark', .005); B((0, -(zF + zR) / 2, gc + .06), (hw * 1.04, zF - zR - .3, .05), 'dark', .005); B((0, -(zF + ax + wr) / 2 + .1, gc + .045), (hw * 1.15, max(.1, zF - ax - wr - .3), .02), 'dark', .004); B((0, -(zR - ax - wrR) / 2 - .08, gc + .07), (hw * 1.15, max(.1, -zR - ax - wrR - .25), .02), 'dark', .004); return
    fy = gc + .06; x = hw * .46
    for s in (1, -1): B((s * x, -(zF + zR) / 2, fy + .04), (.07, zF - zR - .2, .13), 'frame', .008)
    for y in np.linspace(-zF + .3, -zR - .3, 6): B((0, y, fy + .05), (2 * x, .06, .06), 'frame', .006)
    B((0, .0, gc + .19), (hw * 1.7, 2 * ax - wr - wrR - .2, .04), 'dark', .006); B((0, -(ax + .1), fy + .2), (.62, .75, .42), 'engine', .05); B((0, -.55, fy + .06), (.3, .75, .24), 'engine', .05); B((0, .1, fy + .02), (.34, .3, .22), 'engine', .04); B((0, -(zF - .34), fy - .0), (.62, .34, .01), 'steel', .003, RX(.3)); B((hw * .28, .55, fy + .06), (.3, .72, .19), 'plastic', .05)
    T('prop', [(0, .22, fy + .02), (0, ax - .12, wrR + .02)], .034, 'steel', 12); T('prop2', [(-.12, -.05, fy), (-.14, -ax + .1, wr)], .028, 'steel', 12); q = [(-.2, -ax + .2, fy + .1), (-.26, -.6, fy + .02), (-.3, .3, fy + .02), (-.34, .9, fy + .07)]; T('exh', ck.spline(q, 6), .028, 'rust', 10); O.append(lathe('muffler', [(0, -.3), (.1, -.29), (.115, -.26), (.115, .26), (.1, .29), (0, .3)], M['rust'], 24, (-.3, -zR - .26, fy + .1), (1, 0, 0)))
def cabin(c, T, B, RX, RY, RZ):
    S, g, hw, M, O, H, gc, b = c['S'], c['g'], c['hw'], c['M'], c['O'], c['H'], c['gc'], c['b']; off, race = c['off'], c['race']; cz, cy, dz = c['cz'], c['cy'], c['dz']; drv = .37 * hw / .95; fl = gc + .09 if not off else gc + .21; ym = lerp(-c['cz'], -c['wsT'], 1.15)
    head = H - .06; hs = min(1.02, (head - fl - .03) / .99); ys = ym + .36 if not off else ym + .3 if c['trail'] else max(ym + .3, .77 - c['cz']); wh = c['cw'] * hw
    zt = lambda y: float(b.eval([6], [11])[0, 2])
    def seat(x, y, k=1., rot=0.):
        m = Matrix.Translation((x, y, fl)) @ Matrix.Diagonal((.94, .92, hs * k, 1)) @ Matrix.Translation((0, .28, -.094)); put(c, 'seat', m, lambda p: (p[:, 1] < -.03) & (np.abs(p[:, 0]) < .36), {'accent': 'accent' if race or g('sportSeat') or c['car']['cls'] in 'SX' else 'leather', 'satin': 'gloss'})
    seat(drv, ys); 
    if not race or c['car']['cat'] == 'Race' and c['car']['id'] == 'raidenRC': seat(-drv, ys)
    if not race and (g('bp2') is not None or off): yr = min(ys, -dz - 1.36); B((0, yr + .84, fl + .22), (hw * 1.3, .48, .16), 'leather', .05, RX(.08), O, 3); B((0, yr + 1.12, fl + .5), (hw * 1.3, .14, .52), 'leather', .05, RX(-.24), O, 3); [B((s * .34, yr + 1.22, fl + .82), (.24, .08, .13), 'leather', .035, RX(-.2), O, 3) for s in (1, -1)]
    B((0, (-c['cz'] - dz) / 2, fl - .02), (hw * 1.62, dz * -1 + cz + .1, .03), 'cloth', .004)
    # dashboard stand-in, seen only from outside at a distance; the hero car gets the real cabin of cab.py instead
    a0 = len(O)
    dy = cy - .07; yd = -cz + .17; V = []; prof = [(-.14, .02), (0, .035), (.12, .022), (.19, -.01), (.205, -.05), (.18, -.1), (.13, -.17), (.11, -.3)]; X = np.linspace(-1, 1, 25)
    for t in X: k = .06 * abs(t) ** 3; V += [(t * wh * .93, yd + a - k * 1.2, dy + e - k * .3) for a, e in prof]
    m = len(prof); O.append(new_object('dash', V, [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(24) for j in range(m - 1)], M['leather'])); T('dashtrim', [(t * wh * .92, yd + .206 - .072 * abs(t) ** 3, dy - .05 - .018 * abs(t) ** 3) for t in np.linspace(-1, 1, 25)], .006, 'satin', 6)
    B((drv, yd + .13, dy + .045), (.33, .2, .035), 'leather', .017, RX(.12), O, 3); [B((drv + s * .155, yd + .14, dy + .0), (.02, .17, .1), 'leather', .008) for s in (1, -1)]; B((0, yd + .2, dy - .005), (.27, .02, .135), 'gloss', .008, RX(-.12)); B((0, yd + .2125, dy - .005), (.25, .002, .118), 'gauge', .0008, RX(-.12))
    B((0, ys - .05, fl + .1), (.2, 1.0, .2), 'leather', .04, None, O, 3); B((0, ys - .36, fl + .22), (.13, .3, .012), 'carbon' if c['car']['cls'] in 'SX' else 'satin', .005); T('lever', [(0, ys - .4, fl + .22), (0, ys - .41, fl + .33)], .008, 'satin', 8); O.append(lathe('knob', [(0, -.022), (.016, -.016), (.021, 0), (.016, .016), (0, .022)], M['gloss'], 16, (0, ys - .41, fl + .34), (0, 0, 1)))
    for x in (-.6, -.3, .3, .72): 
        if abs(x * wh) < wh * .9: O.append(lathe('vent', [(.036, 0), (.036, .008), (.03, .008), (.028, -.004), (0, -.004)], M['satin'], 20, (x * wh, yd + .207, dy - .07), (0, 1, .1)))
    for s in (1, -1): # door cards
        x = s * wh * .985; c0_ = max(ys - .675, -c['cz'] + .05); B((x, (c0_ + ys + .375) / 2, fl + (cy - fl) * .5), (.03, ys + .375 - c0_, (cy - fl) * .92), 'leather', .012); B((x - s * .035, ys - .1, fl + (cy - fl) * .6), (.07, .5, .05), 'leather', .02, None, O, 3); B((x - s * .02, ys - .45, fl + (cy - fl) * .82), (.012, .13, .02), 'satin', .005)
    T('col', [(drv, yd + .1, dy - .09), (drv, yd + .31, dy - .045)], .032, 'leather', 12)
    B((0, ym - .06, H - .16), (.23, .03, .06), 'gloss', .014); B((0, ym - .044, H - .16), (.215, .002, .05), 'mirror', .001)
    n0 = sum(o is not None for o in O[:a0]); O[:] = [o for o in O if o is not None]; a0 = n0
    c.setdefault('opt', {})['dash'] = O[a0:] + [o for o in O[:a0] if o.name.startswith('liner')]; del O[a0:]; O[:] = [o for o in O if not o.name.startswith('liner')]
    meta = c['meta']; meta['wheelPos'] = [drv, dy - .035, -(yd + .335)]; meta['gauge'] = {'x': drv, 'y': dy + .012, 'z': -(yd + .165)}; meta['eye'] = [drv, min(fl + .99 * hs - .12, H - .19), -(ys + .13)]
    if race or car_is(c, 'buggy'):
        r, mt = .021, 'satin'; y2 = ys + .5; yt = c['wsT'] * -1 + .06; tp = H - .085; xt = hw * c['rw'] * .82; xb = hw * .8
        for s in (1, -1): T('cage', ck.spline([(s * xb, y2, fl), (s * xb * .98, y2, cy), (s * xt, y2 - .02, tp - .05), (s * xt * .9, y2 - .02, tp)], 5), r, mt, 10); T('cage', ck.spline([(s * xt * .95, y2 - .02, tp - .02), (s * xt, yt + .05, tp - .01), (s * lerp(xt, xb, .5), lerp(yt, -cz + .2, .6), lerp(tp, cy, .55)), (s * xb, -cz + .26, cy - .12), (s * xb, -cz + .28, fl)], 5), r, mt, 10); T('cage', [(s * xb, y2, fl + .1), (s * xb * .97, -cz + .4, cy - .3)], r * .9, mt, 8); T('cage', [(s * xb, -cz + .4, fl + .1), (s * xb * .97, y2, cy - .3)], r * .9, mt, 8)
        T('cage', [(-xt * .9, y2 - .02, tp), (xt * .9, y2 - .02, tp)], r, mt, 10); T('cage', [(-xt * .97, yt + .02, tp - .02), (xt * .97, yt + .02, tp - .02)], r, mt, 10); T('cage', [(xb, y2, fl + .05), (-xt, y2, tp - .05)], r, mt, 10); T('cage', [(-xb, y2, fl + .05), (xt, y2, tp - .05)], r, mt, 10); O.append(lathe('ext', [(0, -.18), (.06, -.17), (.062, .14), (.03, .18), (0, .18)], M['red'], 18, (-.2, ys - .3, fl + .12), (1, 0, 0)))
