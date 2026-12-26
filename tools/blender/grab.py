import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import emit
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); O = bpy.data.objects; out = {}
def arr(names, mp, half=None, center=None):
    V, F, N, K, b = [], [], [], [], 0; bpy.context.view_layer.update()
    for n in names:
        o = O[n]; me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world); co = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]; vi = np.array([l.vertex_index for l in me.loops]); nn = np.array([v.vector[:] for v in me.corner_normals]) @ mw[:3, :3].T; tr = np.array([t.loops[:] for t in me.loop_triangles]); mi = [t.material_index for t in me.loop_triangles]; p = co[vi]
        keep = np.ones(len(tr), bool) if half is None else (p[tr][:, :, 0].mean(1) * half > 0); tr = tr[keep]; mats = [m.name if m else '?' for m in me.materials]; print(n, len(tr), mats, p.min(0).round(2), p.max(0).round(2)); V.append(p); N.append(nn); F.append(tr + b); K += [mp(n, mats[i] if mats else '?') for i, k in zip(mi, keep) if k]; b += len(p)
    V, N, F = np.vstack(V), np.vstack(N), np.vstack(F); u, r = np.unique(F, return_inverse=True); return dict(v=V[u], n=N[u], f=r.reshape(-1, 3), k=np.array(K))
def save(name, d): np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets', name), **d); print(name, len(d['f']), d['v'].min(0).round(3), d['v'].max(0).round(3))
save('seat', arr([n for n in ('InteriorSeatsColor1', 'InteriorSeatsColor2', 'InteriorSeatsFrame1', 'InteriorSeatsFrame2')], lambda n, m: 'accent' if n.endswith('Color1') else 'leather' if n.endswith('Color2') else 'cloth' if n.endswith('1') else 'satin'))
st = [o.name for o in O if o.name.startswith('InteriorSteering') and o.type == 'MESH' and o.name not in ('InteriorSteeringBase', 'InteriorSteeringCylinder', 'InteriorSteeringDashColumn')]; save('steer', arr(st, lambda n, m: 'accent' if 'Carmine' in m else 'satin' if 'Hardware' in m else 'gauge' if m == 'Dashboard' else 'leather'))
save('dash', arr([o.name for o in O if o.name.startswith('InteriorDash') or o.name in ('InteriorMid', 'InteriorSteeringBase', 'InteriorSteeringCylinder', 'InteriorPedalAccel', 'InteriorPedalBrake', 'InteriorPedalAccelArm', 'InteriorPedalBrakeArm')], lambda n, m: 'accent' if 'Carmine' in m else 'satin' if 'Hardware' in m or 'Panel' in m else 'cloth'))
save('caliper', arr(['WheelRearLBrakePad'], lambda n, m: 'caliper')); save('rim', arr(['WheelRearLRim'], lambda n, m: 'rim2' if m == 'Rim2' else 'rim1')); save('disc', arr(['WheelRearLBrakeDisc'], lambda n, m: 'steel'))

d = dict(np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets', 'seat.npz'))); c = d['v'][d['f']].mean(1); h, e = np.histogram(c[np.abs(c[:, 0]) < .3][:, 1], 26); print('hist', h, e.round(2))
