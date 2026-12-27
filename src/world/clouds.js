// Clouds. Marching through a volume for every screen pixel is far too slow for a phone, so the volume is worked out into a small picture of the whole sky, one narrow tile a frame.
// Three pictures take turns: the sky fades from the last finished one to the next while the third is being drawn, so clouds drift, grow and break up, and the screen itself
// pays for two texture reads per sky pixel. The pictures hold light, not colour (r: direct sun or moon, g: light from the sky, a: cover), so sunset colours need no redraw.
import * as THREE from 'three'; import { G } from '../core/shared.js';
let vol; // tiling 3D worley noise, for the billows
function volume() {
  if (vol) return vol; const n = 40, d = new Uint8Array(n * n * n), rn = (x, y, z, k) => { let h = Math.imul(x * 374761393 + y * 668265263 + z * 2147483647 + k * 1274126177, 1103515245); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
  const wor = c => { const P = new Float32Array(c * c * c * 3); for (let z = 0, i = 0; z < c; z++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++, i += 3) for (let k = 0; k < 3; k++) P[i + k] = rn(x, y, z, k + c * 7); return (u, v, w) => { const X = u * c, Y = v * c, Z = w * c, a = Math.floor(X), b = Math.floor(Y), e = Math.floor(Z); let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = (((e + k + c) % c) * c * c + ((b + j + c) % c) * c + (a + i + c) % c) * 3, dx = a + i + P[q] - X, dy = b + j + P[q + 1] - Y, dz = e + k + P[q + 2] - Z, r = dx * dx + dy * dy + dz * dz; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const A = wor(4), B = wor(9); for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[i++] = 255 * (A(x / n, y / n, z / n) * .66 + B(x / n, y / n, z / n) * .34);
  vol = new THREE.Data3DTexture(d, n, n, n); vol.format = THREE.RedFormat; vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping; vol.minFilter = vol.magFilter = THREE.LinearFilter; vol.unpackAlignment = 1; vol.needsUpdate = true; return vol;
}
/** kinds of sky: base height m, thickness m, size of the clouds, how solid, high thin cloud */
const KIND = { alpine: [1150, 1000, 1.15, .8, .5], jp: [1700, 420, .9, .5, .35], all: [1400, 1150, 1, 1, .35] };
export class Clouds {
  constructor(r, def) {
    this.r = r; const k = KIND[def.winter ? 'alpine' : def.arch === 'jp' ? 'jp' : 'all']; this.off = new THREE.Vector2(3100, 900); this.t = []; this.i = 0; this.mix = 1; this.full = true;
    this.u = { uNoise: G.uNoise, uVol: { value: volume() }, uK: { value: new THREE.Vector4(...k.slice(0, 4)) }, uHi: { value: k[4] }, uCov: { value: .3 }, uL: { value: new THREE.Vector3(0, 1, 0) }, uO: { value: new THREE.Vector2() }, uN: { value: 40 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp sampler3D; varying vec2 vU; uniform sampler2D uNoise; uniform sampler3D uVol; uniform vec4 uK; uniform vec3 uL; uniform vec2 uO; uniform float uCov,uHi,uN;
      const float R=9e5; float sh(float dy,float h){return (2.*R*h+h*h)/(R*dy+sqrt(R*R*dy*dy+2.*R*h+h*h));}
      float den(vec3 p,float hh,bool fine){ if(hh<0.||hh>1.) return 0.; vec2 q=(p.xz+uO)/uK.z; float c=texture2D(uNoise,q/15000.).r*.62+texture2D(uNoise,q/6200.+.37).g*.38; c=(c-.5)*2.7+.5; float s=(c-uCov)/.42; if(s<=0.) return 0.; s=min(s,1.15);
        float d=s-hh*hh*1.05-.1*hh; d*=smoothstep(0.,.07,hh); if(d<=0.) return 0.; vec3 w=vec3(q.x,p.y/uK.z,q.y); float b=texture(uVol,w/1500.).r; d-=(.78-b)*.72*(1.-.45*clamp(uCov*-1.+.3,0.,1.)); if(fine&&d>-.05) d-=(.6-texture(uVol,w/430.).r)*.26; return clamp(d*3.2,0.,1.); }
      void main(){ float a=(vU.x-.5)*6.2831853,y=vU.y*vU.y; vec3 d=vec3(cos(a)*sqrt(1.-y*y),y,sin(a)*sqrt(1.-y*y)); float t0=sh(y,uK.x),t1=sh(y,uK.x+uK.y),n=floor(uN*(1.+.9*smoothstep(.45,.15,vU.y))),dt=(t1-t0)/n,T=1.; vec2 S=vec2(0.);
        for(float i=0.;i<n;i++){ float t=t0+(i+.5)*dt; vec3 p=d*t; float hh=(length(p+vec3(0.,R,0.))-R-uK.x)/uK.y; p.y=hh*uK.y; float v=den(p,hh,true); if(v<=.002) continue;
          float o=0.; for(int j=0;j<4;j++){ float l=j==0?45.:j==1?130.:j==2?300.:620.; float lh=hh+uL.y*l/uK.y; o+=den(p+uL*l,lh,j<2)*(j==0?70.:j==1?110.:j==2?210.:330.); }
          float od=o*.0085*uK.w, sun=max(exp(-od),.42*exp(-od*.22))*(1.-.45*exp(-v*4.)), ab=1.-exp(-v*dt*.0125*uK.w); S+=T*ab*vec2(sun,.34+.66*hh); T*=1.-ab; if(T<.015){T=0.;break;} }
        // high thin ice cloud, combed out by the wind
        { vec2 q=d.xz*sh(y,7200.)+uO*.6; vec2 w=vec2(q.x*.8+q.y*.6,(q.y*.8-q.x*.6)*2.6); w+=1500.*(texture2D(uNoise,q/21000.).rg-.5); float c=texture2D(uNoise,w/52000.).r*.6+texture2D(uNoise,w/17000.).a*.4; float x=uHi*smoothstep(.5,.78,c)*(.55+.45*texture2D(uNoise,w/6000.).r); S+=T*x*vec2(.8,.6); T*=1.-x; }
        gl_FragColor=vec4(S,0.,1.-T); }` });
    this.sc = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; this.sc.add(q); this.cam = new THREE.Camera(); this.out = { tCA: { value: null }, tCB: { value: null }, uCm: { value: 1 } }; this.size(1);
  }
  size(q) { if (this.q === q) return; this.q = q; const w = q > 1 ? 3072 : q ? 2048 : 1024, h = w / 4; this.t.forEach(t => t.dispose()); this.t = [0, 1, 2].map(() => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false }); t.texture.wrapS = THREE.RepeatWrapping; return t; }); this.u.uN.value = q ? 84 : 40; this.nx = 8; this.ny = 32; this.w = w; this.h = h; this.full = true; this.show(); }
  show() { this.out.tCA.value = this.t[0].texture; this.out.tCB.value = this.t[1].texture; }
  begin(cloud, L) { this.u.uCov.value = .80 - cloud * .98; this.u.uL.value.copy(L); if (this.u.uL.value.y < .12) { this.u.uL.value.y = .12; this.u.uL.value.normalize(); } this.u.uO.value.copy(this.off); this.i = 0; }
  tile(t) { const r = this.r, a = r.autoClear, s = r.shadowMap.autoUpdate, old = r.getRenderTarget(), tw = this.w / this.nx, th = this.h / this.ny; r.autoClear = false; r.shadowMap.autoUpdate = false; t.scissorTest = true; t.scissor.set(this.i % this.nx * tw, (this.i / this.nx | 0) * th, tw, th); r.setRenderTarget(t); r.render(this.sc, this.cam); r.setRenderTarget(old); r.autoClear = a; r.shadowMap.autoUpdate = s; }
  /** cloud: cover 0..1, L: direction of the sun or moon, wind: 0..1.5 */
  update(dt, cloud, L, wind) {
    this.off.x -= dt * 26 * (1 + wind); this.off.y -= dt * 9;
    if (this.full) { this.full = false; this.begin(cloud, L); for (; this.i < this.nx * this.ny; this.i++) this.tile(this.t[1]); this.begin(cloud, L); this.out.tCA.value = this.out.tCB.value = this.t[1].texture; }
    const N = this.nx * this.ny; if (this.i < N) { this.tile(this.t[2]); this.i++; } this.mix = Math.min(1, this.i / N); this.out.uCm.value = this.mix;
    if (this.i >= N) { this.t.push(this.t.shift()); this.mix = 0; this.out.uCm.value = 0; this.show(); this.begin(cloud, L); }
  }
  dispose() { this.t.forEach(t => t.dispose()); }
}
