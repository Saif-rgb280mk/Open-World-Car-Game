// A shadow map for the player's car alone. The world's map covers some 120 metres, about 6 cm a texel; this one covers the car, about 6 mm, so the shadow has the shape of
// the tyres, mirrors and spokes and starts right at the rubber. It replaces the car in the world's map, so the number of triangles drawn stays the same.
import * as THREE from 'three'; import { G } from '../core/shared.js';
const B = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
export class CarShadow {
  constructor(r) { this.r = r; this.s = new THREE.Scene(); this.s.matrixWorldAutoUpdate = false; this.s.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, fog: false }); this.c = new THREE.OrthographicCamera(); this.L = []; }
  size(n) { if (this.n === n) return; this.n = n; this.t?.depthTexture.dispose(); this.t?.dispose(); const t = this.t = new THREE.WebGLRenderTarget(n, n, { type: THREE.UnsignedByteType }), d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; G.uCarSh.value = d; }
  /** take the car over from the world's shadow map, or give it back (garage) */
  take(m) { const g = m && m.geo; if (this.m === m && this.g === g && this.k === m?.root.children.length) return; this.drop(); if (!m) return; this.m = m; this.g = g; this.k = m.root.children.length; m.root.traverse(o => { if (o.isMesh && o.castShadow) { o.castShadow = false; const p = new THREE.Mesh(o.geometry, this.s.overrideMaterial); p.frustumCulled = false; p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false; p.matrixWorld = o.matrixWorld; this.s.add(p); this.L.push(o); } }); }
  drop() { for (const o of this.L) o.castShadow = true; this.L.length = 0; this.s.clear(); this.m = this.g = this.at = null; G.uCarK.value.x = 0; }
  draw(m, dir) {
    this.take(m); m.root.updateMatrixWorld(true); const W = m.root.matrixWorld, I = this.i || (this.i = new THREE.Matrix4()), d = this.d || (this.d = new THREE.Vector3()), l = this.l || (this.l = new THREE.Vector3()); I.copy(W).invert();
    // The picture is kept in the car's own space, so it rides along exactly and only has to be redrawn every second frame, or when the light swings round the car
    d.copy(dir).transformDirection(I); if (this.at === this.n && (this.k2 = (this.k2 || 0) + 1) < 2 && d.dot(l) > .99995) { G.uCarM.value.multiplyMatrices(this.lm, I); return; } this.k2 = 0; this.at = this.n; l.copy(d); const S = m.car.shape, R = Math.hypot(S.L, S.W + .6, S.H) / 2 + .45, c = this.c, p = this.p || (this.p = new THREE.Vector3()), D = 90; p.set(0, S.H * .45, 0).applyMatrix4(m.root.matrixWorld);
    c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = D; c.position.copy(dir).multiplyScalar(R + 1).add(p); c.up.set(0, Math.abs(dir.y) > .98 ? 0 : 1, Math.abs(dir.y) > .98 ? 1 : 0); c.lookAt(p); c.updateProjectionMatrix(); c.updateMatrixWorld();
    G.uCarM.value.copy(B).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); (this.lm || (this.lm = new THREE.Matrix4())).multiplyMatrices(G.uCarM.value, W); G.uCarK.value.set(1, 1 / this.n, (R + 1) / D, .012); const r = this.r, a = r.autoClear, u = r.shadowMap.autoUpdate; r.autoClear = true; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.t); r.render(this.s, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = u; r.autoClear = a;
  }
}
