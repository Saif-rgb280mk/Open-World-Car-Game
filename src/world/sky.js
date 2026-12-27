import * as THREE from 'three'; import { Clouds } from './clouds.js';
import { G, patch, NOISE_GLSL, lerp, sstep, clamp, damp } from '../core/shared.js';
import { TX } from '../core/textures.js'; import { RIP_GLSL } from './wake.js';
const C = (r, g, b) => new THREE.Color(r, g, b);
// keyframes by sun elevation (sin): zenith, horizon, sun colour, sun intensity, ambient level, exposure
const K = [
  [-1, C(.0025, .004, .011), C(.009, .012, .022), C(.35, .45, .75), .16, .5, 1.6], [-.16, C(.004, .007, .02), C(.02, .022, .042), C(.35, .45, .75), .15, .55, 1.5], [-.045, C(.022, .038, .1), C(.24, .14, .13), C(.9, .5, .4), .12, .75, 1.25],
  [.04, C(.075, .13, .29), C(.92, .42, .17), C(1, .42, .15), 2.1, .9, 1.02], [.16, C(.115, .22, .47), C(.86, .58, .36), C(1, .66, .36), 3.4, 1, .92], [.38, C(.1, .245, .57), C(.52, .64, .78), C(1, .88, .7), 4.2, 1, .84], [1, C(.075, .21, .55), C(.44, .6, .8), C(1, .95, .86), 4.6, 1, .8]];
const WX = { clear: { cloud: .22, rain: 0, fog: 0, snow: 0, dust: 0 }, cloudy: { cloud: .85, rain: 0, fog: .15, snow: 0, dust: 0 }, rain: { cloud: 1, rain: 1, fog: .4, snow: 0, dust: 0 }, fog: { cloud: .7, rain: 0, fog: 1, snow: 0, dust: 0 }, snow: { cloud: .95, rain: 0, fog: .45, snow: 1, dust: 0 }, dust: { cloud: .4, rain: 0, fog: .3, snow: 0, dust: 1 }, flurry: { cloud: .40, rain: 0, fog: .05, snow: .34, dust: 0 } };
const wd = (a, b) => Math.abs(a.cloud - b.cloud) + Math.abs(a.fog - b.fog) + Math.abs(a.snow - b.snow) + Math.abs(a.dust - b.dust);
/** times of day the sky light is worked out for: close together while the sun rises and sets, one for the whole night */
const HOURS = [0, 5.15, 5.45, 5.7, 5.95, 6.2, 6.5, 6.9, 7.6, 8.8, 10.4, 12.5, 14.6, 16.2, 16.8, 17.2, 17.5, 17.8, 18.05, 18.3, 18.55, 18.85];
export class Sky {
  constructor(scene, gfx, def) {
    this.scene = scene; this.gfx = gfx; this.def = def; this.hour = def.startHour; this.w = { cloud: .3, rain: 0, fog: 0, snow: 0, dust: 0 }; this.tw = { ...this.w }; this.weather = 'clear'; this.speed = 1 / 75; this.flash = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; scene.add(this.sun, this.sun.target);
    this.u = { uZen: { value: C(0, 0, 0) }, uHor: { value: C(0, 0, 0) }, uSunC: { value: C(1, 1, 1) }, uCloud: { value: .3 }, uFg: { value: 0 }, uCovC: { value: C(1, 1, 1) }, uShC: { value: C(.5, .5, .5) }, uStar: { value: 0 }, uMoon: { value: new THREE.Vector3(.3, .5, -.6).normalize() }, uFl: { value: 0 }, uGlow: { value: C(0, 0, 0) }, uQ: { value: 1 }, uGround: { value: C(.1, .1, .1) }, uSunVis: { value: 1 } };
    this.clouds = new Clouds(gfx.r, def); Object.assign(this.u, this.clouds.out);
    const mk = env => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...this.u, uNoise: G.uNoise, uTime: G.uTime, uSunDir: G.uSunDir, uEnvK: { value: env ? 1 : 0 } }, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}`,
      fragmentShader: `varying vec3 vD;uniform vec3 uZen,uHor,uSunC,uCovC,uShC,uSunDir,uMoon,uGlow,uGround;uniform sampler2D tCA,tCB;uniform float uCm;uniform float uEnvK,uFg,uCloud,uStar,uTime,uFl,uQ,uSunVis;uniform sampler2D uNoise;
      void main(){vec3 d=normalize(vD);float h=max(d.y,0.);float sd=max(dot(d,uSunDir),0.);
        vec3 c=mix(uHor,uZen,pow(1.-exp(-h*3.4),.8)); c+=uSunC*(pow(sd,7.)*.10+pow(sd,48.)*.22)*(1.-h*.6)*uSunVis; c+=uGlow*exp(-h*7.);
        float clr=1.;
        if(uStar>.01){vec2 sp=d.xz/(d.y+.35)*90.;vec2 id=floor(sp);float r=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5);float tw=.6+.4*sin(uTime*2.+r*80.);c+=vec3(.8,.88,1.)*step(.985,r)*smoothstep(.32,.05,length(fract(sp)-.5))*tw*uStar*.5*step(0.,d.y);
          float m=dot(d,uMoon);vec3 mt=vec3(.85,.9,1.);c+=mt*(smoothstep(.99965,.99975,m)*(1.1*(.7+.5*texture2D(uNoise,d.xy*9.).r))+pow(max(m,0.),420.)*.11)*uStar;}
        if(d.y>.004){vec2 cu=vec2(atan(d.z,d.x)*.15915494+.5,sqrt(d.y));vec4 q=mix(texture2D(tCA,cu),texture2D(tCB,cu),uCm);float a=min(q.a,1.);if(a>.004){
          float thin=1.-a;vec3 cc=uCovC*q.r*1.5+uShC*q.g*.85;cc+=uSunC*(pow(sd,9.)*.45+pow(sd,60.)*1.4)*a*(.15+thin)*uSunVis;cc+=uGlow*1.6*(1.-h)*a+vec3(.07,.09,.13)*(.16*q.r+pow(max(dot(d,uMoon),0.),5.)*(.4+thin)*a)*uStar+uFl*vec3(.7,.8,1.)*2.*a;
          float hz=smoothstep(.004,.11,d.y)*.97;c=mix(c,c*(1.-a)+cc,hz);clr=max(0.,1.-a);clr*=clr*clr;}}
        c+=uSunC*smoothstep(.99962,.99984,sd)*26.*uSunVis*clr;
        if(d.y<0.)c=mix(uHor,uGround,smoothstep(0.,-.18,d.y)); c=mix(c,mix(uHor,vec3(dot(uHor,vec3(.33))),.35),uFg*mix(1.,.55,h)); c+=uFl*vec3(.35,.4,.55)*.4; if(uEnvK>.5)c=mix(c,vec3(dot(c,vec3(.25,.6,.15)))*vec3(1.05,1.,.93),.62); gl_FragColor=vec4(max(c,vec3(0.)),1.);}` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mk()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
    this.envScene = new THREE.Scene(); const em = new THREE.Mesh(this.mesh.geometry, mk(1)); em.frustumCulled = false; this.envScene.add(em); this.envRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: false }); this.envCam = new THREE.CubeCamera(.1, 200, this.envRT); this.pmrem = new THREE.PMREMGenerator(gfx.r); this.envT = 99; this.sets = []; this.apply(0, true);
  }
  /** Light and reflections from the sky, worked out once while the map loads: every hour that looks different, for up to three kinds of weather. While driving the game only picks the right one,
   *  and its strength follows the sky without a step. Nothing is rebuilt on the road */
  bake() {
    const c = this.def.climate, T = []; for (const k of Object.keys(c).sort((a, b) => c[b] - c[a])) if (T.length < 3 && T.every(t => wd(WX[t], WX[k]) > .45)) T.push(k); const hour = this.hour, w = this.w, fl = this.u.uFl.value; this.u.uFl.value = 0;
    for (const t of T) { this.w = { ...WX[t] }; this.hour = hour; this.clouds.full = true; this.apply(0); this.still = 1; for (const h of HOURS) { this.hour = h; this.apply(0); this.envCam.update(this.gfx.r, this.envScene); this.sets.push({ h, w: WX[t], l: this.lum, rt: this.pmrem.fromCubemap(this.envRT.texture) }); } this.still = 0; }
    this.hour = hour; this.w = w; this.u.uFl.value = fl; this.clouds.full = true; this.pmrem.dispose(); this.envRT.dispose(); this.apply(0, true);
  }
  /** the stored sky light that is closest to this moment */
  pick() { let b = null, m = 1e9; for (const s of this.sets) { const d = Math.abs(s.h - this.hour), e = wd(s.w, this.w) * 100 + Math.min(d, 24 - d); if (e < m) { m = e; b = s; } } if (b && b !== this.set) { this.set = b; this.scene.environment = b.rt.texture; } }
  setShadow(p) { const s = this.sun.shadow, R = p.shadowR; s.mapSize.set(p.shadow, p.shadow); s.map?.dispose(); s.map = null; Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 700 }); s.camera.updateProjectionMatrix(); s.bias = -.00013; s.normalBias = .05; s.radius = 2.2; this.R = R; this.u.uQ.value = p.clouds; this.clouds.size(p.clouds); }
  setWeather(w, now) { this.weather = w; this.tw = WX[w]; if (now) { this.w = { ...this.tw }; this.clouds.full = true; G.uWet.value = this.w.rain; G.uSnow.value = this.def.winter ? .62 + .38 * this.w.snow : this.w.snow; this.envT = 99; } }
  update(dt, focus, tunnel) {
    this.hour = (this.hour + dt * this.speed * (this.frozen ? 0 : 1)) % 24; for (const k in this.w) this.w[k] = damp(this.w[k], this.tw[k], .12, dt);
    G.uRain.value = this.w.rain; G.uWet.value = damp(G.uWet.value, this.w.rain > .15 ? 1 : 0, this.w.rain > .15 ? .09 : .022, dt); G.uSnow.value = damp(G.uSnow.value, this.def.winter ? .62 + .38 * this.w.snow : this.w.snow > .2 ? 1 : 0, .03, dt); G.uWind.value = .35 + this.w.rain * .5 + this.w.dust * .7 + this.w.snow * .2;
    if (this.w.rain > .8 && Math.random() < dt * .045) { this.flash = 1; this.onThunder?.(); } this.flash *= Math.exp(-dt * 5); this.u.uFl.value = this.flash * (Math.random() * .5 + .5);
    this.envT += dt; this.apply(dt, this.envT > .5); if (this.envT > .5) this.envT = 0;
    // shadow frustum follows focus, texel-snapped
    const s = this.sun, d = this.shadowDir, tx = 2 * this.R / s.shadow.mapSize.x; const f = this._f || (this._f = new THREE.Vector3()); f.copy(focus); if (this.ahead) f.addScaledVector(this.ahead, this.R * .4); /* most of the map lies in front of the camera */ const q = this._q || (this._q = new THREE.Matrix4()), qi = this._qi || (this._qi = new THREE.Matrix4()); q.lookAt(d, this._o || (this._o = new THREE.Vector3()), s.up); qi.copy(q).invert(); f.applyMatrix4(qi); const st = tx * Math.max(1, Math.round(this.R * .06 / tx)); /* whole steps of about 4 m, so between steps the map can be kept */ f.x = Math.round(f.x / st) * st; f.y = Math.round(f.y / st) * st; if (Math.abs(f.x - this.sx) + Math.abs(f.y - this.sy) > .01 || !(Math.abs(f.z - this.sz) < 40)) { this.sx = f.x; this.sy = f.y; this.sz = f.z; this.moved = 1; } f.z = this.sz; f.applyMatrix4(q); s.target.position.copy(f); s.position.copy(d).multiplyScalar(350).add(f); s.target.updateMatrixWorld();
  }
  apply(dt, env) {
    const a = (this.hour - 6) / 12 * Math.PI, el = Math.sin(a), dir = G.uSunDir.value.set(Math.cos(a) * .92, this.def.winter && el > 0 ? el * .40 : el /* the sun stays low in winter */, .42 + .1 * Math.cos(a)).normalize(); const e = dir.y, w = this.w; let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++; const A = K[i], B = K[i + 1], t = clamp((e - A[0]) / (B[0] - A[0]), 0, 1), u = this.u; const night = this.night = sstep(.06, -.1, e); const grey = sstep(.45, 1, w.cloud);
    u.uZen.value.lerpColors(A[1], B[1], t); u.uHor.value.lerpColors(A[2], B[2], t); u.uSunC.value.lerpColors(A[3], B[3], t); let I = lerp(A[4], B[4], t), amb = lerp(A[5], B[5], t), ex = lerp(A[6], B[6], t); const lum = (u.uZen.value.g + u.uHor.value.g * 1.3) * .5, day = sstep(-.12, .3, e);
    const og = this._og || (this._og = C(0, 0, 0)); og.setRGB(lum * .9, lum * .96, lum * 1.06); u.uZen.value.lerp(og, grey * .85); u.uHor.value.lerp(og.multiplyScalar(1.12), grey * .8); if (w.dust > .01) { u.uHor.value.lerp(C(.62 * day + .02, .4 * day + .015, .22 * day + .01), w.dust * .8); u.uZen.value.lerp(C(.42 * day, .3 * day, .19 * day), w.dust * .6); }
    I *= lerp(1, .07, grey) * lerp(1, .5, w.dust); u.uSunVis.value = lerp(1, .04, grey) * lerp(1, .3, w.fog); u.uCloud.value = w.cloud; u.uFg.value = clamp(w.fog * .97 + w.snow * .45 + w.dust * .5 + w.rain * .1, 0, .97); u.uStar.value = night * (1 - grey);
    u.uCovC.value.copy(u.uSunC.value).multiplyScalar(lerp(.02, 1.25, sstep(-.1, .3, e)) * lerp(1, .42, grey)).lerp(og, grey * .85); u.uShC.value.copy(u.uZen.value).lerp(u.uHor.value, .5).multiplyScalar(lerp(1.05, .72, grey)); if (this.def.winter) { const c = u.uCovC.value, q = u.uShC.value; c.r *= 1.03; c.b *= .97; q.r *= .84; q.g *= .93; q.b *= 1.08; } /* alpine: blue-grey undersides, warm white tops */ { const wd = G.uWind.value; const q = G.uCs.value; q.x = (q.x - dt * .016 * (1 + wd)) % 1000; q.y = (q.y - dt * .006) % 1000; q.z = 1 / 260; q.w = lerp(.15, .24, day) * sstep(.05, .2, w.cloud) * (1 - grey); } u.uGround.value.copy(u.uHor.value).multiplyScalar(.3).lerp(C(.12 * day, .11 * day, .095 * day), .6);
    const city = this.def.arch === 'jp' ? 1 : .25; u.uGlow.value.setRGB(.05, .034, .03).multiplyScalar(night * city * (1 + grey));
    G.uNight.value = Math.max(night, sstep(.6, 1, grey) * .25 * (1 - day * .6)); G.uSunCol.value.copy(u.uSunC.value);
    const fog = G.uFogP.value; fog.x = .000055 + w.cloud * .00006 + w.rain * .0011 + w.fog * .0092 + w.snow * .0022 + w.dust * .004; fog.y = lerp(.0032, .011, w.fog); fog.z = w.rain * .0004 + w.snow * .0006 + .000012;
    G.uFogCol.value.copy(u.uHor.value).lerp(u.uZen.value, .28).multiplyScalar(.93); G.uFogSun.value.copy(u.uSunC.value).multiplyScalar(.62 * sstep(-.09, .06, e)).lerp(G.uFogCol.value, .35 + grey * .6);
    const mo = u.uMoon.value; this.shadowDir = this.shadowDir || new THREE.Vector3(); if (e > .015) this.shadowDir.copy(dir); else this.shadowDir.copy(mo); if (this.shadowDir.y < .09) { this.shadowDir.y = .09; this.shadowDir.normalize(); }
    this.sun.color.copy(u.uSunC.value); this.sun.intensity = I * 1.32 * (e > .015 ? sstep(.0, .05, e) : sstep(.0, -.06, e) * .9) + this.flash * 1.5; this.exposure = 1.12 * ex * lerp(1, 1.18, grey * day) * (this.def.winter ? lerp(.80, 1.25, night) : 1); this.rays = sstep(0, .06, e) * sstep(.75, .2, e) * (1 - grey) * 1.1;
    this.lum = u.uZen.value.g * .45 + u.uHor.value.g * .55 + .002; if (!this.still) this.clouds.update(dt, w.cloud, this.shadowDir, G.uWind.value); if (env) this.pick(); this.scene.environmentIntensity = (this.set ? clamp(this.lum / this.set.l, .4, 2.5) : 1) * amb * lerp(1.12, 1.7, night) * (this.def.winter ? lerp(.86, 2.1, night) : 1);
  }
}
/** depth of the water at every ground cell, so shallows, shores and fords look as deep as they are */
function depthMap(L) {
  const n = L.H.length ** .5 | 0, D = new Float32Array(n * n), H = new Uint16Array(n * n), half = L.half; for (let k = 0; k < D.length; k++) D[k] = L.water - L.H[k];
  for (const e of L.edges) for (let i = 1; i < e.S.length; i++) { const a = e.S[i - 1], b = e.S[i]; if (a.k || b.k || Math.min(a.y, b.y) > L.water + .6) continue; for (let t = 0; t < 1; t += .25) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t, X = (x + half) / 8, Z = (z + half) / 8; for (let j = Math.floor(Z); j <= Z + 1; j++) for (let q = Math.floor(X); q <= X + 1; q++) if (q >= 0 && j >= 0 && q < n && j < n && Math.hypot(q - X, j - Z) * 8 < e.T.hw + 1.5) D[j * n + q] = L.water - y; } }
  for (let k = 0; k < D.length; k++) H[k] = THREE.DataUtils.toHalfFloat(Math.max(-40, Math.min(40, D[k]))); const t = new THREE.DataTexture(H, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function buildWater(def, L) {
  const river = def.id === 'blackpine' ? 1 : 0, n = L.H.length ** .5 | 0, tH = depthMap(L);
  const mat = patch(new THREE.MeshStandardMaterial({ color: new THREE.Color(...def.sea), roughness: .07, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 'water' + river, {
    uniforms: { tW: { value: TX.water }, tH: { value: tH }, uHm: { value: new THREE.Vector3(L.half, 1 / (8 * n), .5 / n) } },
    fPars: NOISE_GLSL + RIP_GLSL + 'uniform sampler2D tW,tH; uniform vec3 uHm; uniform float uTime,uNight,uSnow,uRain; uniform vec3 uSunCol; uniform vec4 uCab[2]; float wF; vec3 wN;',
    rep: [['#include <map_fragment>', `vec2 p=vFogW.xz; float far=smoothstep(80.,1400.,vFogDepth); vec2 hu=(p+uHm.x)*uHm.y+uHm.z; float vD=(hu.x<0.||hu.y<0.||hu.x>1.||hu.y>1.)?20.:texture2D(tH,hu).r; if(vD<-.6) discard; { /* no river inside the cabin */ vec2 q=p-uCab[0].xy; float lx=abs(q.x*uCab[0].w-q.y*uCab[0].z), lz=q.x*uCab[0].z+q.y*uCab[0].w; if(lx<uCab[1].x&&lz>uCab[1].y&&lz<uCab[1].z) discard; }
      float calm=${river ? 'smoothstep(-.1,2.5,vD)*.55+.22' : 'smoothstep(-.1,1.6,vD)*.6+.4'}; vec2 fl=${river ? 'vec2(.10,.02)' : 'vec2(0.)'}*uTime; vec3 a=texture2D(tW,(p-fl*6.)*.021+uTime*vec2(.011,.006)).xyz+texture2D(tW,(p-fl*9.)*.053-uTime*vec2(.009,.016)).xyz+texture2D(tW,p*.0047+uTime*vec2(.0021,.001)).xyz*1.2-1.6; vec2 g=a.xy*mix(.5,.16,far)*calm;
      float near=1.-smoothstep(10.,45.,vFogDepth); if(near>0.){ vec2 q=(texture2D(tW,(p-fl*14.)*.23+uTime*vec2(.03,-.02)).xy-.5)+(texture2D(tW,p.yx*.41-uTime*vec2(.025,.04)).xy-.5); g+=q*.34*near*calm; }
      float rk=uRipC.w>.01?ripK(p):0.; vec4 R=vec4(0.); if(rk>0.){ R=rip(p)*rk; g-=ripN(p,.14)*rk*1.35; }
      if(uRain>.02&&near>0.){ vec2 c=p*2.6,id=floor(c); float t=fract(uTime*1.35+hash1(id)); vec2 q=fract(c)-.5+.25*(vec2(hash1(id+3.),hash1(id+9.))-.5); float rr=length(q); g+=normalize(q+1e-4)*sin((rr-t*.5)*52.)*smoothstep(.09,.0,abs(rr-t*.5))*(1.-t)*.5*uRain*near; }
      wN=normalize(vec3(g.x,1.4,g.y)); vec3 V=normalize(cameraPosition-vFogW); float ndv=max(dot(V,normalize(mix(vec3(0.,1.,0.),wN,.7))),.02);
      float dp=max(vD+R.r*.6,0.); float path=dp*(1.+min(1./ndv,4.)*.6); float sh=smoothstep(0.,9.,vD); vec3 c=mix(${river ? 'vec3(.055,.075,.05)' : 'diffuse*1.15+vec3(.02,.045,.04)'},diffuse*.55,sh);
      float A=1.-exp(-path*${river ? '.62' : '.42'}); float silt=clamp(R.a*1.1,0.,1.)*(1.-exp(-dp*5.)); c=mix(c,vec3(.16,.115,.07),silt*.8); A=max(A,silt*.75);
      float fr=.02+.98*pow(max(0.,1.-ndv),5.);
      float fo=(1.-smoothstep(.0,.6,abs(vD-.12+.22*sin(uTime*.7+nz(p*.02).r*9.)+.35*(nz(p*.09+uTime*.01).r-.5))))*smoothstep(.35,.7,nz(p*.21+uTime*.013).b+.12)*${river ? '.10' : '1.'}; float cap=smoothstep(.74,.86,nz(p*.013+uTime*.004).a)*.12*(1.-far)${river ? '*0.' : ''};
      float bub=nz(p*.55+uTime*vec2(.01,-.012)).b*.55+nz(p*1.35-uTime*.02).b*.45; float wk=smoothstep(.62,.98,R.b*.85+bub*.62)*smoothstep(.03,.25,R.b); /* foam from the wheels: a lace of bubbles, not a white sheet */
      wF=clamp(fo*.8*(.15+.85*smoothstep(.44,.60,bub))+cap+wk*.8,0.,1.); float al=clamp(A+(1.-A)*fr,.03,1.)*smoothstep(-.06,.05,vD+R.r); diffuseColor.rgb=mix(c*A/max(al,.05),vec3(.8,.86,.88),wF); diffuseColor.a=mix(al,1.,wF*.8);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.05,.2,far),.8,wF);'], ['#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz);']] });
  const ext = 5400, g = new THREE.PlaneGeometry(ext, ext, 24, 24); g.rotateX(-Math.PI / 2);
  const grp = new THREE.Group(); const m = new THREE.Mesh(g, mat); m.position.y = L.water; m.receiveShadow = false; m.renderOrder = 2; grp.add(m); grp.userData.free = () => { tH.dispose(); mat.dispose(); };
  const o = new THREE.PlaneGeometry(1, 1); o.rotateX(-Math.PI / 2); const F = 9000; for (const [x, z, sx, sz] of [[0, (ext + F) / 2, ext + 2 * F, F], [0, -(ext + F) / 2, ext + 2 * F, F], [(ext + F) / 2, 0, F, ext], [-(ext + F) / 2, 0, F, ext]]) { const q = new THREE.Mesh(o, mat); q.position.set(x, L.water, z); q.scale.set(sx, 1, sz); grp.add(q); q.renderOrder = 2; }
  return grp;
}
