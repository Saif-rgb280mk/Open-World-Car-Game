// Every civilian car on the road, moving or parked, drawn in batches: all bodies of one model in one draw command, all its windows in another, all its wheels in a third.
// The cars themselves (CarModel) keep doing what they did: they hold the pose, the turning wheels, the level of detail and the lamps. Only their drawing happens here.
import * as THREE from 'three'; import { carMaterials, applyPaint } from '../cars/model.js';
const FR = new THREE.Frustum(), PV = new THREE.Matrix4(), BALL = new THREE.Sphere(new THREE.Vector3(), 3.6), CAP = 64, V = 'attribute vec3 iP; attribute vec4 iA,iB; varying vec3 vIP; varying vec4 vIA,vIB;\n', F = 'varying vec3 vIP; varying vec4 vIA,vIB;\n#define uPaint vIP\n';
/** the ordinary car material, with the paint colour and lamp brightness read per car instead of per material */
const per = m => { const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = s => { f(s); s.vertexShader = V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIP=iP;vIA=iA;vIB=iB;'); s.fragmentShader = F + s.fragmentShader.replace('uniform vec3 uPaint,', 'uniform vec3 ').replace('float l=uL[ek];', 'float l=ek==1?vIA.x:ek==2?vIB.x:ek==3?vIA.y:ek==4?vIA.z:ek==5?vIA.w:ek==6?vIB.w:ek==7?(vIA.x>1.?3.:2.):ek==9?vIB.y:ek==10?vIB.z:uL[ek];'); }; m.customProgramCacheKey = () => k + 'fleet'; return m; };
export class Fleet {
  constructor(scene) { this.scene = scene; this.M = new Map(); this.B = new Map(); this.list = []; }
  mats(c) { let m = this.M.get(c.car.id); if (!m) { m = carMaterials(false, false); applyPaint(m, c.car, c.cu); m.u.uTy = c.m.u.uTy; m.u.uTyC = c.m.u.uTyC; m.u.uPl = c.m.u.uPl; per(m.paint); per(m.parts); m.glass.forceSinglePass = true; m.uL = m.u.uL.value; this.M.set(c.car.id, m); } return m; }
  batch(c, geo, kind, cap) {
    let L = this.B.get(geo); if (!L) this.B.set(geo, L = {}); const id = (c.fk ||= { paint: c.car.id + 'p', parts: c.car.id + 'x', glass: c.car.id + 'g', wheel: c.car.id + 'w' })[kind]; let b = L[id]; if (b) return b;
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.boundingSphere = new THREE.Sphere(); const A = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    b = L[id] = new THREE.InstancedMesh(g, this.mats(c)[kind === 'wheel' ? 'parts' : kind], cap); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (kind !== 'glass') { b.iP = A('iP', 3); b.iA = A('iA', 4); b.iB = A('iB', 4); } b.cap = cap; b.count = b.n = b.near = 0; b.frustumCulled = false; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.castShadow = kind === 'paint' || kind === 'parts'; b.receiveShadow = kind !== 'glass'; b.renderOrder = kind === 'glass' ? 5 : 0; if (kind === 'glass' || kind === 'wheel') b.layers.set(1); b.name = 'fleet ' + kind; /* only cars near enough to stand in the shadow map are drawn into it: they come first in the list */ b.onBeforeShadow = () => { b.count = b.near; }; b.onAfterShadow = () => { b.count = b.n; }; this.scene.add(b); this.list.push(b); return b;
  }
  put(c, geo, kind, W, cap = CAP) { if (!geo.index) return; const b = this.batch(c, geo, kind, cap), i = b.n; if (i >= b.cap) return; b.n++; W.toArray(b.instanceMatrix.array, i * 16); if (!b.iP) return; const L = c.m.u.uL.value, p = c.m.u.uPaint.value; p.toArray(b.iP.array, i * 3); const a = b.iA.array, d = b.iB.array, q = i * 4; a[q] = L[1]; a[q + 1] = L[3]; a[q + 2] = L[4]; a[q + 3] = L[5]; d[q] = L[2]; d[q + 1] = L[9]; d[q + 2] = L[10]; d[q + 3] = L[6]; }
  /** one car joins the batches of this frame. Its world matrices must be up to date */
  car(c) {
    const U = this.mats(c).uL, L = c.m.u.uL.value; U[8] = L[8]; U[11] = L[11]; this.put(c, c.paintMesh.geometry, 'paint', c.paintMesh.matrixWorld); this.put(c, c.partsMesh.geometry, 'parts', c.partsMesh.matrixWorld); this.put(c, c.glass.geometry, 'glass', c.glass.matrixWorld);
    if (c.wheels[0].piv.visible) for (const w of c.wheels) this.put(c, w.me.geometry, 'wheel', w.me.matrixWorld, CAP * 4);
  }
  /** cars: every visible one. Those out of the picture are left out, unless they are close enough for their shadow, or the mirrors, to show them */
  draw(cars, cam, R, all) {
    for (const b of this.list) b.n = b.near = 0; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position;
    for (let far = 0; far < 2; far++) { for (const c of cars) { const q = c.root.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (d > R === !far) continue; if (!all && d > 26) { BALL.center.set(q.x, q.y + 1, q.z); if (!FR.intersectsSphere(BALL)) continue; } this.car(c); } if (!far) for (const b of this.list) b.near = b.n; }
    for (const b of this.list) { const n = b.count = b.n; b.visible = n > 0; if (!n) continue; for (const a of [b.instanceMatrix, b.iP, b.iA, b.iB]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } }
  dispose() { for (const b of this.list) { b.removeFromParent(); b.dispose(); b.geometry.dispose(); } for (const m of this.M.values()) for (const k of ['paint', 'parts', 'glass']) m[k].dispose(); this.list.length = 0; this.B.clear(); this.M.clear(); }
}
