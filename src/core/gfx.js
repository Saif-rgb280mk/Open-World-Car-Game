// Renderer + HDR post pipeline: MSAA HDR -> SSR (wet roads) -> AO -> god rays -> bloom -> tonemap/grade.
import * as THREE from 'three';
import { G, clamp } from './shared.js';
export const PRESETS = {
  low: { name: 'Low', scale: 0.8, maxPR: 1.1, msaa: 0, shadow: 1024, shadowR: 55, ssr: 0, ao: 0, rays: 0, bloom: 4, grass: 2500, view: 0.6, envRes: 0, carDetail: 1, traffic: 10, peds: 10, clouds: 0 },
  high: { name: 'High', scale: 1, maxPR: 1.6, msaa: 4, shadow: 2048, shadowR: 80, ssr: 16, ao: 0, rays: 1, bloom: 5, grass: 13000, view: 1, envRes: 96, carDetail: 1, traffic: 18, peds: 24, clouds: 1 },
  ultra: { name: 'Ultra', scale: 1, maxPR: 2.2, msaa: 4, shadow: 3072, shadowR: 100, ssr: 28, ao: 1, rays: 1, bloom: 6, grass: 30000, view: 1.35, envRes: 160, carDetail: 1, traffic: 26, peds: 40, clouds: 1 },
};
const VS = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uPI; uniform mat4 uP;
vec3 vpos(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 p=uPI*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))));}`;
const pass = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const T = () => ({ value: null });
export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.toneMapping = THREE.NoToneMapping;
    this.dyn = 1; this.preset = PRESETS.high; this.fx = { blur: 0, ca: 0, flash: 0, exposure: 1, tunnel: 0, vig: 1, sat: 1, motionBlur: 1 };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.lowPrecision = !r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float');
    this.build();
  }
  build() {
    const g = this;
    g.mSSR = pass(`varying vec2 vUv;uniform sampler2D tCol;uniform vec2 uRes;uniform mat4 uV;uniform float uTime;${DEPTH}
    void main(){vec4 c=texture2D(tCol,vUv);float refl=1.-c.a;gl_FragColor=vec4(0.);if(refl<.02)return;
      vec3 p=vpos(vUv);if(p.z<-220.)return;vec3 v=normalize(p);vec3 up=normalize((uV*vec4(0.,1.,0.,0.)).xyz);
      vec3 r=reflect(v,up);float n=ign(gl_FragCoord.xy);float st=.35+.012*-p.z;vec3 q=p+up*.05;vec3 hit=vec3(0.);float h=0.;vec2 huv;
      for(int i=0;i<STEPS;i++){vec3 s=q+r*st*(float(i)+n+.4);st*=1.13;vec4 cp=uP*vec4(s,1.);vec2 u=cp.xy/cp.w*.5+.5;
        if(u.x<0.||u.x>1.||u.y>1.||u.y<0.||cp.w<0.)break;float z=vpos(u).z;float dz=z-s.z;if(dz>0.&&dz<st*2.2+.5){huv=u;h=1.;break;}}
      if(h>.5){float e=smoothstep(0.,.08,huv.x)*smoothstep(1.,.92,huv.x)*smoothstep(1.,.9,huv.y);vec3 cc=texture2D(tCol,huv).rgb;gl_FragColor=vec4(min(cc,vec3(12.)),e);} }`.replace('STEPS', 'STEPS'),
      { tCol: T(), tDepth: T(), uPI: T(), uP: T(), uV: T(), uRes: { value: new THREE.Vector2() }, uTime: G.uTime }, { defines: { STEPS: 20 } });
    g.mAO = pass(`varying vec2 vUv;uniform vec2 uRes;${DEPTH}
    void main(){vec3 p=vpos(vUv);if(p.z<-140.){gl_FragColor=vec4(1.);return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));float a=ign(gl_FragCoord.xy)*6.283;float o=0.;float R=.9;
      float sr=clamp(R*uP[1][1]*.5/-p.z,.004,.18);for(int i=0;i<10;i++){float t=(float(i)+.5)/10.;float an=a+float(i)*2.4;vec2 u=vUv+vec2(cos(an)*uRes.y/uRes.x,sin(an))*t*sr;vec3 d=vpos(u)-p;float l=length(d);o+=max(0.,dot(n,d/max(l,1e-3))-.12)*smoothstep(R*1.6,R*.2,l);}
      gl_FragColor=vec4(vec3(clamp(1.-o*.21,0.,1.)),1.);}`, { tDepth: T(), uPI: T(), uP: T(), uRes: { value: new THREE.Vector2() } });
    g.mRays = pass(`varying vec2 vUv;uniform sampler2D tCol,tDepth;uniform vec2 uSun;uniform float uAmt;
    void main(){vec2 d=(uSun-vUv)/28.;vec2 u=vUv;float w=1.;vec3 s=vec3(0.);u+=d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.067,.0058))));for(int i=0;i<28;i++){vec2 c=clamp(u,0.,1.);float k=step(.99999,texture2D(tDepth,c).x);s+=min(texture2D(tCol,c).rgb,vec3(6.))*k*w*smoothstep(.75,.0,distance(c,uSun));w*=.955;u+=d;}gl_FragColor=vec4(s*uAmt/28.,1.);}`,
      { tCol: T(), tDepth: T(), uSun: { value: new THREE.Vector2() }, uAmt: { value: 0 } });
    g.mDown = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float uFirst;
    vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-.95)/max(l,1e-4);c/=1.+l*.04;}return c;}
    void main(){vec3 c=s(vec2(0.))*.25;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;c+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: T(), px: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    g.mUp = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;
    void main(){vec3 c=texture2D(t,vUv).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 d=vec2(cos(a),sin(a));c+=texture2D(t,vUv+d*px).rgb*.125;c+=texture2D(t,vUv+(d+vec2(-d.y,d.x))*px).rgb*.0625;}gl_FragColor=vec4(c*k,1.);}`,
      { t: T(), px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    g.mFinal = pass(`varying vec2 vUv;uniform sampler2D tCol,tBloom,tSSR,tAO,tRays,tDepth;uniform vec2 px,pxH;uniform float uExp,uBloom,uSSR,uAO,uRays,uBlur,uCA,uTime,uSat,uVig,uFxaa,uFlash;uniform vec3 uLift,uGain;uniform float uRainLens;
    vec3 tm(vec3 x){ // filmic with preserved hue in highlights
      x*=uExp;float pk=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.2126,.7152,.0722))),clamp((pk-2.)*.05,0.,.45));
      vec3 a=x*(x*2.51+.03);vec3 b=x*(x*2.43+.59)+.14;return clamp(a/b,0.,1.);}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 uv=vUv;vec2 c=uv-.5;float e=dot(c,c);
      vec4 b=texture2D(tCol,uv);vec3 col=b.rgb;
      if(uFxaa>.5){vec3 lw=vec3(.3,.59,.11);float m=dot(min(col,1.),lw);float n=dot(min(texture2D(tCol,uv+vec2(0.,px.y)).rgb,1.),lw),s=dot(min(texture2D(tCol,uv-vec2(0.,px.y)).rgb,1.),lw),ea=dot(min(texture2D(tCol,uv+vec2(px.x,0.)).rgb,1.),lw),w=dot(min(texture2D(tCol,uv-vec2(px.x,0.)).rgb,1.),lw);
        vec2 dir=vec2(n-s,w-ea);float r=max(max(n,s),max(ea,w))-min(min(n,s),min(ea,w));if(r>.06){dir=normalize(dir+1e-5)*px*.6;col=.5*(texture2D(tCol,uv+dir).rgb+texture2D(tCol,uv-dir).rgb);}}
      if(uSSR>.5&&b.a<.985){vec4 r=vec4(0.);for(int i=-2;i<=2;i++)r+=texture2D(tSSR,uv+vec2(0.,float(i)*1.4)*pxH);r/=5.;if(r.a>.01)col=mix(col,r.rgb/r.a,clamp((1.-b.a)*r.a,0.,1.));}
      if(uAO>.5){float a=0.;for(int x=0;x<2;x++)for(int y=0;y<2;y++)a+=texture2D(tAO,uv+(vec2(x,y)*2.-1.)*pxH).r;a*=.25;col*=mix(a,1.,clamp(dot(col,vec3(.2)),0.,.6));}
      if(uBlur>.001){vec3 s=col;float w=1.;float amt=uBlur*smoothstep(.03,.4,e);float j=h(uv+fract(uTime));for(int i=1;i<7;i++){vec2 u=uv-c*amt*(float(i)-j)/7.;s+=texture2D(tCol,u).rgb;w+=1.;}col=s/w;}
      if(uCA>.001){col.r=mix(col.r,texture2D(tCol,uv-c*e*uCA).r,.8);col.b=mix(col.b,texture2D(tCol,uv+c*e*uCA).b,.8);}
      vec3 bl=texture2D(tBloom,uv).rgb;col+=bl*uBloom;if(uRays>.0)col+=texture2D(tRays,uv).rgb;
      col=tm(col);
      col=pow(col,vec3(1./2.2));
      col=clamp(col,0.,1.);col=mix(col,col*col*(3.-2.*col),.34);float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,uSat);
      col=col*uGain+uLift*(1.-col);col=mix(col,col*col*(3.-2.*col),.22);
      col*=1.-uVig*smoothstep(.12,.72,e)*.75;col+=uFlash;
      col+=(h(uv*917.+fract(uTime))-.5)*.022;
      gl_FragColor=vec4(col,1.);}`, { tCol: T(), tBloom: T(), tSSR: T(), tAO: T(), tRays: T(), tDepth: T(), px: { value: new THREE.Vector2() }, pxH: { value: new THREE.Vector2() }, uExp: { value: 1 }, uBloom: { value: 0.1 }, uSSR: { value: 0 }, uAO: { value: 0 }, uRays: { value: 0 }, uBlur: { value: 0 }, uCA: { value: 0 }, uTime: G.uTime, uSat: { value: 1.08 }, uVig: { value: 0.6 }, uFxaa: { value: 0 }, uFlash: { value: 0 }, uLift: { value: new THREE.Vector3(0.0, 0.004, 0.012) }, uGain: { value: new THREE.Vector3(1.02, 1, 0.98) }, uRainLens: { value: 0 } });
  }
  setPreset(p) { this.preset = p; this.dyn = 1; this.resize(true); }
  resize(force) {
    const w = innerWidth, h = innerHeight, p = this.preset;
    const pr = Math.min(devicePixelRatio || 1, p.maxPR) * p.scale * this.dyn;
    const W = Math.max(320, Math.round(w * pr)), H = Math.max(180, Math.round(h * pr));
    if (!force && W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.cssW = w; this.cssH = h;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    [this.rt, this.rSSR, this.rAO, this.rRays, ...(this.mips || [])].forEach(t => { t?.depthTexture?.dispose(); t?.dispose(); });
    const type = this.lowPrecision ? THREE.UnsignedByteType : THREE.HalfFloatType;
    const mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.rt = mk(W, H, { depthBuffer: true, samples: p.msaa });
    this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.rSSR = p.ssr ? mk(W / 2, H / 2) : null; this.rAO = p.ao ? mk(W / 2, H / 2) : null; this.rRays = p.rays ? mk(W / 4, H / 4) : null;
    this.mips = []; let a = W / 2, b = H / 2; for (let i = 0; i < p.bloom && b > 6; i++) { this.mips.push(mk(a, b)); a /= 2; b /= 2; }
    this.mSSR.defines.STEPS = p.ssr || 1; this.mSSR.needsUpdate = true;
  }
  blit(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  render(scene, cam) {
    const r = this.r, p = this.preset, f = this.fx; r.info.reset(); r.autoClear = true;
    r.setRenderTarget(this.rt); r.render(scene, cam);
    this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    r.autoClear = false;
    const D = this.rt.depthTexture, C = this.rt.texture, wet = G.uWet.value > 0.04 || f.forceSSR;
    const U = this.mFinal.uniforms;
    if (this.rSSR && wet) { const u = this.mSSR.uniforms; u.tCol.value = C; u.tDepth.value = D; u.uPI.value = cam.projectionMatrixInverse; u.uP.value = cam.projectionMatrix; u.uV.value = cam.matrixWorldInverse; this.blit(this.mSSR, this.rSSR); U.tSSR.value = this.rSSR.texture; U.uSSR.value = 1; } else U.uSSR.value = 0;
    if (this.rAO) { const u = this.mAO.uniforms; u.tDepth.value = D; u.uPI.value = cam.projectionMatrixInverse; u.uP.value = cam.projectionMatrix; u.uRes.value.set(this.rAO.width, this.rAO.height); this.blit(this.mAO, this.rAO); U.tAO.value = this.rAO.texture; U.uAO.value = 1; } else U.uAO.value = 0;
    U.uRays.value = 0;
    if (this.rRays && f.sunRays > 0.01) { const v = this._v || (this._v = new THREE.Vector3()); v.copy(G.uSunDir.value).multiplyScalar(1000).add(cam.position).project(cam); const fwd = cam.getWorldDirection(this._w || (this._w = new THREE.Vector3())).dot(G.uSunDir.value);
      if (fwd > 0.15 && Math.abs(v.x) < 1.6 && Math.abs(v.y) < 1.6) { const u = this.mRays.uniforms; u.tCol.value = C; u.tDepth.value = D; u.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); u.uAmt.value = f.sunRays * clamp((fwd - 0.15) * 2, 0, 1); this.blit(this.mRays, this.rRays); U.tRays.value = this.rRays.texture; U.uRays.value = 1; } }
    let src = C, sw = this.W, sh = this.H; const M = this.mips, d = this.mDown.uniforms, u = this.mUp.uniforms;
    M.forEach((m, i) => { d.t.value = src; d.px.value.set(1 / sw, 1 / sh); d.uFirst.value = i === 0 ? 1 : 0; this.blit(this.mDown, m); src = m.texture; sw = m.width; sh = m.height; });
    for (let i = M.length - 1; i > 0; i--) { u.t.value = M[i].texture; u.px.value.set(1 / M[i].width, 1 / M[i].height); u.k.value = 0.85; this.blit(this.mUp, M[i - 1]); }
    U.tCol.value = C; U.tDepth.value = D; U.tBloom.value = M[0].texture; U.px.value.set(1 / this.W, 1 / this.H); U.pxH.value.set(2 / this.W, 2 / this.H);
    U.uExp.value = f.exposure; U.uBloom.value = (f.bloom ?? 0.09); U.uBlur.value = f.blur * f.motionBlur; U.uCA.value = f.ca; U.uFlash.value = f.flash; U.uVig.value = 0.55 * f.vig; U.uFxaa.value = p.msaa ? 0 : 1; U.uSat.value = 1.12 * f.sat;
    this.blit(this.mFinal, null); r.autoClear = true;
  }
  /** adaptive resolution: keep frame time near target */
  adapt(ms, target, enabled) {
    if (!enabled) { if (this.dyn !== 1) { this.dyn = 1; this.resize(); } return; }
    this.avg = this.avg ? this.avg * 0.96 + ms * 0.04 : ms; this.cool = (this.cool || 0) - ms;
    if (this.cool > 0) return;
    if (this.avg > target * 1.18 && this.dyn > 0.5) { this.dyn = Math.max(0.5, this.dyn - 0.1); this.cool = 1500; this.resize(); }
    else if (this.avg < target * 1.04 && this.dyn < 1) { this.dyn = Math.min(1, this.dyn + 0.05); this.cool = 5000; this.resize(); }
  }
}
