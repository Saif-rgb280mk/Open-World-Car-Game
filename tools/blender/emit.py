"""Materials table, vertex-baked ambient occlusion and raw mesh export for the game."""
import bpy, math, json, struct, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
# name: (group, rgb, rough, metal, emissive kind, flag)  flags: 1 rim colour 2 mesh 3 carbon 4 paint 5 caliper 7 plate 8 tyre lettering; glass flag 0 lens 1 window 2 thin
T = {
 'paint': ('paint', (1, 1, 1), .28, 0, 0, 0), 'glass': ('glass', (0, 0, 0), .03, 0, 0, 1), 'lens': ('glass', (0, 0, 0), .03, 0, 0, 0),
 'dark': ('parts', (.012, .012, .013), .85, 0, 0, 0), 'trim': ('parts', (.018, .018, .019), .55, 0, 0, 0), 'gloss': ('parts', (.012, .012, .014), .1, 0, 0, 0), 'plastic': ('parts', (.013, .0132, .014), .72, 0, 0, 0), 'chrome': ('parts', (.78, .79, .8), .09, 1, 0, 0), 'satin': ('parts', (.42, .43, .45), .3, 1, 0, 0),
 'mesh': ('parts', (.03, .03, .032), .4, .3, 0, 2), 'carbon': ('parts', (.05, .05, .055), .22, .1, 0, 3), 'part': ('parts', (1, 1, 1), .22, .4, 0, 4), 'bowl': ('parts', (.72, .74, .77), .13, 1, 0, 0), 'lampdark': ('parts', (.03, .031, .034), .25, .4, 0, 0),
 'head': ('parts', (1, 1, 1), .08, 0, 1, 0), 'drl': ('parts', (.9, .92, .95), .15, 0, 7, 0), 'tail': ('parts', (.35, .01, .008), .12, 0, 2, 0), 'brake': ('parts', (.4, .012, .01), .12, 0, 3, 0), 'tailh': ('parts', (.09, .004, .004), .2, .2, 0, 0), 'indL': ('parts', (.7, .25, .03), .15, 0, 4, 0), 'indR': ('parts', (.7, .25, .03), .15, 0, 5, 0), 'rev': ('parts', (.8, .8, .8), .15, 0, 6, 0),
 'steel': ('parts', (.3, .3, .31), .42, .9, 0, 0), 'frame': ('parts', (.035, .035, .036), .6, .3, 0, 0), 'rust': ('parts', (.2, .1, .055), .75, .5, 0, 0), 'tip': ('parts', (.55, .55, .57), .16, 1, 0, 0), 'tipin': ('parts', (.01, .01, .01), .95, 0, 0, 0), 'red': ('parts', (.6, .03, .02), .35, 0, 0, 0), 'alu': ('parts', (.6, .6, .62), .28, 1, 0, 0),
 'plate': ('parts', (.85, .85, .82), .5, 0, 0, 7), 'mirror': ('parts', (.62, .66, .7), .03, 1, 0, 14), 'cloth': ('parts', (.03, .03, .033), .9, 0, 0, 0), 'leather': ('parts', (.045, .042, .042), .55, 0, 0, 0), 'accent': ('parts', (.075, .048, .036), .6, 0, 0, 0), 'gauge': ('parts', (.02, .06, .08), .15, 0, 8, 0), 'polR': ('parts', (.8, .04, .03), .15, 0, 9, 0), 'polB': ('parts', (.05, .15, .9), .15, 0, 10, 0), 'gold': ('parts', (.7, .52, .2), .25, 1, 0, 0), 'white': ('parts', (.85, .85, .83), .4, 0, 0, 0), 'tyre': ('parts', (.018, .018, .019), .88, 0, 0, 0), 'letter': ('parts', (.2, .2, .2), .7, 0, 0, 0), 'rim1': ('parts', (1, 1, 1), .2, .95, 0, 1), 'rim2': ('parts', (.3, .3, .31), .38, .8, 0, 1), 'caliper': ('parts', (1, 1, 1), .3, .1, 0, 5), 'engine': ('parts', (.16, .16, .17), .5, .7, 0, 0),
 'pearl': ('parts', (.36, .415, .47), .19, 0, 0, 0), 'glow': ('parts', (.3, .74, 1.), .4, 0, 11, 0), 'pale': ('parts', (.14, .22, .3), .58, 0, 0, 0), 'pane': ('glass', (0, 0, 0), .03, 0, 0, 2),
}
def materials(): return {k: (bpy.data.materials.get(k) or bpy.data.materials.new(k)) for k in T}
def gather(objs):
    """all meshes to arrays per material, in game axes (x left, y up, z forward)"""
    bpy.context.view_layer.update(); V, N, U, F, K = [], [], [], [], []; base = 0
    for o in objs:
        if o is None: continue
        me = o.data if o.type == 'MESH' and not o.modifiers else bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.calc_loop_triangles(); nl = len(me.loops)
        if not nl: continue
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(nl, int); me.loops.foreach_get('vertex_index', vi); nn = np.empty(nl * 3); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3)
        mw = np.array(o.matrix_world); p = co[vi] @ mw[:3, :3].T + mw[:3, 3]; nm = nn @ np.linalg.inv(mw[:3, :3]); nm /= np.maximum(np.linalg.norm(nm, axis=1), 1e-9)[:, None]
        tr = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', tr); tr = tr.reshape(-1, 3); mi = np.empty(len(me.loop_triangles), int); me.loop_triangles.foreach_get('material_index', mi); names = [m.name.split('.')[0] if m else 'dark' for m in me.materials] or ['dark']
        if np.linalg.det(mw[:3, :3]) < 0: tr = tr[:, ::-1]
        uv = np.zeros((nl, 2)); l = me.uv_layers.get('Decal')
        if l: u = np.empty(nl * 2); l.data.foreach_get('uv', u); uv = u.reshape(-1, 2)
        V.append(p); N.append(nm); U.append(uv); F.append(tr + base); K += [names[min(i, len(names) - 1)] for i in mi]; base += nl
    V, N, U, F = np.vstack(V), np.vstack(N), np.vstack(U), np.vstack(F); g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); return g(V), g(N), U, F, np.array(K)
def weld(P, N, U, F, extra=None):
    k = np.round(np.hstack([P * 5000, N * 60, U * 500] + ([extra] if extra is not None else []))).astype(np.int64); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); F = inv.reshape(-1)[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return first, F[ok], ok
def ao(P, N, tv, tf, rays=26, dist=1.1, ground=True):
    if os.environ.get('FAST'): return np.ones(len(P)) * .85
    bvh = BVHTree.FromPolygons([tuple(v) for v in tv], [tuple(f) for f in tf]); key = np.round(np.hstack([P * 90, N * 4])).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); out = np.empty(len(first)); ga = math.pi * (3 - 5 ** .5); D = [(math.sqrt((i + .5) / rays), (i * ga)) for i in range(rays)]
    for j, i in enumerate(first):
        n = Vector(N[i]); p = Vector(P[i]) + n * .004; t = n.orthogonal().normalized(); s = n.cross(t); h = 0.
        for r, a in D:
            d = t * (r * math.cos(a)) + s * (r * math.sin(a)) + n * math.sqrt(max(0, 1 - r * r)); q = bvh.ray_cast(p, d, dist)
            if q[0] is not None: h += 1 - (q[3] / dist) ** .7 * .8
            elif ground and d.y < 0 and p.y / -d.y < 1.6: h += .55
        out[j] = 1 - h / rays
    return out[inv]
MID = {k: i for i, k in enumerate(T)}
def section(name, objs, soup, head, blobs, rays):
    objs = [o for o in objs if o is not None]
    if not objs: return 0
    P, N, _, F, K = gather(objs); f1, F1, _ = weld(P, np.zeros_like(N), np.zeros((len(P), 2)), F[np.array([T.get(k, T['dark'])[0] != 'glass' for k in K])]); own = (P[f1], F1)
    if soup is None: soup = own
    elif len(F1): soup = (np.vstack([soup[0], own[0]]), np.vstack([soup[1], own[1] + len(soup[0])]))
    G = {}; tot = 0
    for grp in ('paint', 'parts', 'glass'):
        sel = np.array([T.get(k, T['dark'])[0] == grp for k in K]); Fi = F[sel]; Ki = K[sel]
        if not len(Fi): continue
        mat = np.zeros((len(P), 1)); 
        for k in set(Ki): mat[Fi[Ki == k].reshape(-1)] = MID.get(k, MID['dark'])
        def pick(Fi, *a): used, r = np.unique(Fi, return_inverse=True); return (r.reshape(-1, 3),) + tuple(x[used] for x in a)
        Fi, p, n, m = pick(Fi, P, N, mat); fst, Fi, _ = weld(p, n, np.zeros((len(p), 2)), Fi, m * 10); Fi, p, n, m = pick(Fi, p[fst], n[fst], m[fst]); a = ao(p, n, soup[0], soup[1], rays) if grp != 'glass' else np.ones(len(p))
        blobs += [p.astype('<f4').tobytes(), n.astype('<f4').tobytes(), np.hstack([m, a[:, None]]).astype('<f4').tobytes(), Fi.astype('<u4').tobytes()]; G[grp] = [len(p), len(Fi)]; tot += len(Fi)
    head['secs'].append({'n': name, 'g': G}); return tot, own
def write(c, path, meta=None, rays=22):
    head = {'meta': meta if meta is not None else c.get('meta', {}), 'secs': []}; blobs = []; tot, soup = section('base', c['O'], None, head, blobs, rays)
    for k, v in c.get('opt', {}).items(): 
        if v: section(k, v, soup, head, blobs, 14)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs)); return tot
if __name__ == '__main__': pass
