// Renderer + HDR post pipeline: MSAA HDR -> SSR (wet roads) -> AO -> god rays -> bloom -> tonemap/grade -> edge smoothing + sharpening at full canvas resolution.
import * as THREE from 'three';
import { G, clamp, RING_GLSL } from './shared.js'; import { EV0 } from '../world/grade.js';
import { Display } from './display.js';
/** the canvas is always drawn at the pixel ratio Display picks for the screen; `scale` only shrinks the 3D scene, never the output */
export const PRESETS = {
  low: { name: 'Low', scale: 0.75, msaa: 0, shadow: 1024, shadowR: 40, carSh: 512, ssr: 0, ao: 0, rays: 0, bloom: 3, grass: 3500, view: 0.65, envRes: 0, carDetail: 1, traffic: 10, fine: 3, peds: 10, clouds: 0, sharp: .7 },
  high: { name: 'High', scale: 1, msaa: 4, shadow: 2048, shadowR: 58, carSh: 1024, ssr: 16, ao: 1, rays: 1, bloom: 5, grass: 16000, view: 1, envRes: 128, carDetail: 1, traffic: 18, fine: 7, peds: 24, clouds: 1, sharp: .45 },
  /* made for the graphics chip of a MacBook Air: the picture is worked out at 85%, at most as many pixels as a 2560x1440 screen has, then brought up to the screen with edge smoothing and
     sharpening. live: the small reflection picture on the player's paint gets one of its six sides every so many frames, big things only */
  mac: { name: 'Mac Performance (60 FPS)', scale: .85, maxPx: 3.7e6, msaa: 2, shadow: 2048, shadowR: 52, carSh: 1024, ssr: 12, ao: 1, rays: 1, bloom: 5, grass: 13000, view: 1, envRes: 128, live: 4, carDetail: 1, traffic: 18, fine: 5, peds: 22, clouds: 1, sharp: .6 },
  ultra: { name: 'Ultra', scale: 1, msaa: 4, shadow: 2048, shadowR: 66, carSh: 2048, ssr: 28, ao: 1, rays: 1, bloom: 6, grass: 30000, view: 1.35, envRes: 160, carDetail: 1, traffic: 26, fine: 12, peds: 40, clouds: 1, sharp: .4 },
};
/** what Automatic adds to High when the phone has measured headroom */
export const PLUS = { name: 'High+', shadow: 2048, shadowR: 62, carSh: 1024, ssr: 26, bloom: 6, grass: 26000, view: 1.2, peds: 32, traffic: 22 };
/** High and Ultra give these back first, in this order, when the graphics chip cannot hold the frame rate: far shadows, far grass and view distance are hard to spot while driving, a soft picture is not */
export const TRIM = { high: [{ msaa: 2, shadow: 2048, shadowR: 58, carSh: 1024, ssr: 16, bloom: 5, grass: 16000, view: 1, traffic: 18, peds: 24 }, { msaa: 2, shadow: 1536, shadowR: 48, carSh: 768, ssr: 12, bloom: 5, grass: 11000, view: .88, traffic: 14, peds: 18, fine: 5 }], ultra: [{ shadow: 2048, shadowR: 62, carSh: 1024, ssr: 22, grass: 23000, view: 1.18, traffic: 22, peds: 32 }, { shadow: 2048, shadowR: 58, ssr: 16, bloom: 5, grass: 16000, view: 1, traffic: 18, peds: 24, fine: 8 }] };
/** High on something held in the hand, which has no fan: whatever it draws for nothing comes back as heat, and heat as slower frames. The picture keeps all its pixels. live: the reflection on the player's
 *  paint shows the big things only and gets one of its six sides every fourth frame, instead of a second full view of the world every other frame */
export const PHONE = { name: 'High', msaa: 2, live: 4, shadow: 2048, shadowR: 54, ssr: 12, grass: 12000, view: .95, traffic: 16, fine: 4, peds: 18, sharp: .5 };
/** what a phone gives back while frames are late, in this order; pixels go last */
export const TRIMP = [{ shadow: 1536, shadowR: 46, carSh: 768, ssr: 10, grass: 8500, view: .85, traffic: 13, fine: 3, peds: 12 }, { live: 8, shadow: 1024, shadowR: 40, carSh: 768, ssr: 8, rays: 0, bloom: 4, grass: 6000, view: .75, traffic: 10, fine: 2, peds: 8 }];
/** Mac Performance, if the chip is still late: a little fewer pixels, then a little less far away. Never tried again and again, because every change costs a hiccup */
export const TRIMM = [{ eased: .92 }, { eased: .84, ssr: 8, shadowR: 44, grass: 8000, peds: 14 }];
/** the 4K monitor: Automatic starts here instead of plain Ultra. World shadows are drawn tight around the car, and nothing here ever touches resolution */
export const FOURK = { name: '4K Sharp', msaa: 4, shadow: 2048, shadowR: 56, carSh: 2048, ssr: 20, clouds: 2, bloom: 6, grass: 20000, view: 1.15, traffic: 20, peds: 28, fine: 9 };
/** what a 4K monitor gives back, in this order, if the graphics chip is late: hidden work only. The last step also halves the edge samples; the picture stays at every pixel of the screen */
export const TRIM4 = [{ msaa: 4, shadow: 2048, shadowR: 50, carSh: 2048, ssr: 14, bloom: 5, grass: 13000, view: 1, traffic: 16, peds: 22, fine: 7 }, { msaa: 4, shadow: 2048, shadowR: 44, carSh: 2048, ssr: 10, rays: 0, bloom: 5, grass: 9000, view: .9, traffic: 12, peds: 16, fine: 5 }, { msaa: 2, shadow: 2048, shadowR: 40, carSh: 1024, ssr: 8, rays: 0, bloom: 4, grass: 6000, view: .8, traffic: 10, peds: 12, fine: 4 }];
/** render-scale steps the governor may use. The last one is the floor: below it the picture looks soft */
const STEPS = [1, .88, .76];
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
    // Wet-road reflections. Only pixels the road marked as wet (in alpha) are traced. A hit is refined by halving, so few steps still give a clean edge; a miss keeps the sky
    // reflection the road already has. Drawn at half size into its own target and mixed in, so the picture itself is never softened.
    g.mSSR = pass(`varying vec2 vUv;uniform sampler2D tCol;uniform vec2 uRes;uniform mat4 uV,uVI;uniform float uTime,uRain;${DEPTH}
    ${RING_GLSL}
    void main(){vec4 c=texture2D(tCol,vUv);float refl=1.-c.a;gl_FragColor=vec4(0.);if(refl<.02)return;
      vec3 p=vpos(vUv);if(p.z<-220.)return;vec3 v=normalize(p),wn=vec3(0.,1.,0.);if(uRain>.02&&p.z>-30.){vec2 k=rings((uVI*vec4(p,1.)).xz)*.10*uRain*(1.+p.z/30.);wn=normalize(vec3(k.x,1.,k.y));}vec3 up=normalize((uV*vec4(wn,0.)).xyz);
      vec3 r=reflect(v,up);float n=ign(gl_FragCoord.xy),st=.30+.012*-p.z,t0=0.,t1=0.,h=0.;vec3 q=p+up*.04;vec2 huv;
      for(int i=0;i<STEPS;i++){t1=st*(float(i)+n*.8+.3);vec3 s=q+r*t1;st*=1.13;vec4 cp=uP*vec4(s,1.);vec2 u=cp.xy/cp.w*.5+.5;
        if(u.x<0.||u.x>1.||u.y>1.||u.y<0.||cp.w<0.)break;float dz=vpos(u).z-s.z;if(dz>0.&&dz<st*2.2+.5){h=1.;break;}t0=t1;}
      if(h>.5){for(int i=0;i<4;i++){float m=(t0+t1)*.5;vec3 s=q+r*m;vec4 cp=uP*vec4(s,1.);vec2 u=cp.xy/cp.w*.5+.5;if(vpos(u).z>s.z)t1=m;else t0=m;}vec3 s=q+r*t1;vec4 cp=uP*vec4(s,1.);huv=cp.xy/cp.w*.5+.5;
        float e=smoothstep(0.,.10,huv.x)*smoothstep(1.,.90,huv.x)*smoothstep(1.,.88,huv.y)*smoothstep(110.,55.,t1);vec3 cc=texture2D(tCol,huv).rgb;gl_FragColor=vec4(min(cc,vec3(12.))*e,e);} }`,
      { tCol: T(), tDepth: T(), uPI: T(), uP: T(), uV: T(), uVI: T(), uRain: G.uRain, uRes: { value: new THREE.Vector2() }, uTime: G.uTime }, { defines: { STEPS: 20 } });
    g.mAO = pass(`varying vec2 vUv;uniform vec2 uRes;${DEPTH}
    void main(){vec3 p=vpos(vUv);if(p.z<-140.){gl_FragColor=vec4(1.);return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));ivec2 g4=ivec2(gl_FragCoord.xy)&3;int b4=((g4.x^g4.y)&1)*8+(g4.y&1)*4+(((g4.x^g4.y)>>1)&1)*2+((g4.y>>1)&1);float a=float(b4)*.3927;float o=0.;float R=.9;
      float sr=clamp(R*uP[1][1]*.5/-p.z,.004,.18);for(int i=0;i<10;i++){float t=(float(i)+.5)/10.;float an=a+float(i)*2.4;vec2 u=vUv+vec2(cos(an)*uRes.y/uRes.x,sin(an))*t*sr;vec3 d=vpos(u)-p;float l=length(d);o+=max(0.,dot(n,d/max(l,1e-3))-.12)*smoothstep(R*1.6,R*.2,l);}
      gl_FragColor=vec4(vec3(clamp(1.-o*.21,0.,1.)),1.);}`, { tDepth: T(), uPI: T(), uP: T(), uRes: { value: new THREE.Vector2() } });
    // the 16 sample directions repeat every 4x4 pixels, so a 4x4 average removes them completely; depth weights keep it from bleeding over edges
    g.mAOB = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;${DEPTH}
    void main(){float z=vpos(vUv).z,s=0.,w=0.;for(int x=0;x<2;x++)for(int y=0;y<2;y++){vec2 u=vUv+(vec2(x,y)*2.-1.5)*px;float k=1./(.02+abs(vpos(u).z-z)/max(-z*.02,.02));s+=texture2D(t,u).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`, { t: T(), px: { value: new THREE.Vector2() }, tDepth: T(), uPI: T(), uP: T() });
    g.mRays = pass(`varying vec2 vUv;uniform sampler2D tCol,tDepth;uniform vec2 uSun;uniform float uAmt;
    void main(){vec2 d=(uSun-vUv)/28.;vec2 u=vUv;float w=1.;vec3 s=vec3(0.);u+=d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.067,.0058))));for(int i=0;i<28;i++){vec2 c=clamp(u,0.,1.);float k=step(.99999,texture2D(tDepth,c).x);s+=min(texture2D(tCol,c).rgb,vec3(6.))*k*w*smoothstep(.75,.0,distance(c,uSun));w*=.955;u+=d;}gl_FragColor=vec4(s*uAmt/28.,1.);}`,
      { tCol: T(), tDepth: T(), uSun: { value: new THREE.Vector2() }, uAmt: { value: 0 } });
    g.mDown = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float uFirst,uThr;
    vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b)),k=clamp(l-uThr+.15,0.,.3);k=max(k*k/.6,l-uThr);c*=k/max(l,1e-4);c/=1.+l*.06;}return c;}
    void main(){vec3 c=s(vec2(0.))*.25;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;c+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: T(), px: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThr: { value: .95 } });
    // how bright the scene is on average, one pixel, blended with its own past: the eye adapting, without ever reading back from the graphics chip
    g.mEye = pass(`varying vec2 vUv;uniform sampler2D t;uniform float uK;
    void main(){float s=0.,w=0.;for(int i=0;i<8;i++)for(int j=0;j<6;j++){vec2 u=(vec2(i,j)+.5)/vec2(8.,6.);float k=1.-.6*length(u-.5);s+=log2(clamp(dot(texture2D(t,u).rgb,vec3(.2126,.7152,.0722)),.0005,16.))*k;w+=k;}gl_FragColor=vec4(vec3(s/w),uK);}`, { t: T(), uK: { value: 1 } }, { transparent: true });
    g.mUp = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;
    void main(){vec3 c=texture2D(t,vUv).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 d=vec2(cos(a),sin(a));c+=texture2D(t,vUv+d*px).rgb*.125;c+=texture2D(t,vUv+(d+vec2(-d.y,d.x))*px).rgb*.0625;}gl_FragColor=vec4(c*k,1.);}`,
      { t: T(), px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    g.mFinal = pass(`varying vec2 vUv;uniform sampler2D tCol,tBloom,tSSR,tAO,tRays,tDepth;uniform vec2 px,pxH;uniform float uExp,uBloom,uSSR,uAO,uRays,uBlur,uCA,uTime,uSat,uVig,uFlash;uniform vec3 uLift,uGain;uniform float uRainLens;uniform sampler2D tEye;uniform float uFilm,uEv,uCon,uVib,uBlk,uKey,uAuto,uSatF;uniform vec3 uWB,uShT,uHiT;
    // ACES filmic (reference and output transform fit by S. Hill, the same curve as three.js ACESFilmicToneMapping)
    vec3 aces(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
    vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
    vec3 film(vec3 c){float ev=uEv;if(uAuto>.0)ev*=clamp(pow(uKey/exp2(texture2D(tEye,vec2(.5)).r+log2(uEv)),uAuto),.72,1.4);
      c=srgb(aces(c*uWB*ev));c=mix(c,c*c*(3.-2.*c),uCon);float l=dot(c,vec3(.2126,.7152,.0722)),mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
      c=mix(vec3(l),c,uSatF*(1.-uVib*smoothstep(.3,.95,(mx-mn)/(mx+.06))));c+=uShT*(1.-smoothstep(0.,.6,l))*smoothstep(-.12,.12,l);c*=mix(vec3(1.),uHiT,smoothstep(.45,1.,l));c=max(c,0.);return c+uBlk*(1.-c)*(1.-c)*(1.-c);}
    vec3 tm(vec3 x){ // filmic with preserved hue in highlights
      x*=uExp;float pk=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.2126,.7152,.0722))),clamp((pk-2.)*.05,0.,.45));
      vec3 a=x*(x*2.51+.03);vec3 b=x*(x*2.43+.59)+.14;return clamp(a/b,0.,1.);}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 uv=vUv;vec2 c=uv-.5;float e=dot(c,c);
      vec4 b=texture2D(tCol,uv);vec3 col=b.rgb;
      if(uSSR>.5&&b.a<.985){vec4 r=vec4(0.);float sp=mix(5.,.9,smoothstep(.10,.34,1.-b.a));for(int i=-2;i<=2;i++)r+=texture2D(tSSR,uv+vec2(0.,float(i)*sp)*pxH);r/=5.;/* damp asphalt pulls lights into upright streaks, puddles stay clear */if(r.a>.01)col=mix(col,r.rgb/r.a,clamp((1.-b.a)*r.a,0.,1.));}
      if(uAO>.5){float a=texture2D(tAO,uv).r;col*=mix(a,1.,clamp(dot(col,vec3(.2)),0.,.6));}
      {float amt=uBlur*.42*smoothstep(.05,.45,e);if(amt>.002){vec3 s=col;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));for(int i=0;i<11;i++)s+=min(texture2D(tCol,uv-c*amt*(float(i)+j)/11.).rgb,vec3(6.));col=s/12.;}}
      if(uCA>.001){col.r=mix(col.r,texture2D(tCol,uv-c*e*uCA).r,.8);col.b=mix(col.b,texture2D(tCol,uv+c*e*uCA).b,.8);}
      vec3 bl=texture2D(tBloom,uv).rgb;col+=bl*uBloom*(uFilm>.5?.5:1.);if(uRays>.0){vec2 o=px*3.;col+=(texture2D(tRays,uv+o).rgb+texture2D(tRays,uv-o).rgb+texture2D(tRays,uv+vec2(o.x,-o.y)).rgb+texture2D(tRays,uv+vec2(-o.x,o.y)).rgb+texture2D(tRays,uv+vec2(o.x*2.,0.)).rgb+texture2D(tRays,uv-vec2(o.x*2.,0.)).rgb+texture2D(tRays,uv+vec2(0.,o.y*2.)).rgb+texture2D(tRays,uv-vec2(0.,o.y*2.)).rgb)*.125;}
      if(uFilm>.5)col=film(col);else{col=tm(col);
      col=pow(col,vec3(1./2.2));
      col=clamp(col,0.,1.);col=mix(col,col*col*(3.-2.*col),.34);float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,uSat);
      col=col*uGain+uLift*(1.-col);col=mix(col,col*col*(3.-2.*col),.22);}
      col*=1.-uVig*smoothstep(.12,.72,e)*.75;col+=uFlash;
      col=clamp(col,0.,1.)+(h(uv*917.+fract(uTime))-.5)/255.;
      gl_FragColor=vec4(col,dot(col,vec3(.299,.587,.114)));}`, { tCol: T(), tBloom: T(), tSSR: T(), tAO: T(), tRays: T(), tDepth: T(), px: { value: new THREE.Vector2() }, pxH: { value: new THREE.Vector2() }, uExp: { value: 1 }, uBloom: { value: 0.1 }, uSSR: { value: 0 }, uAO: { value: 0 }, uRays: { value: 0 }, uBlur: { value: 0 }, uCA: { value: 0 }, uTime: G.uTime, uSat: { value: 1.08 }, uVig: { value: 0.6 }, uFlash: { value: 0 }, uLift: { value: new THREE.Vector3(0.0, 0.004, 0.012) }, uGain: { value: new THREE.Vector3(1.02, 1, 0.98) }, uRainLens: { value: 0 }, tEye: T(), uFilm: { value: 1 }, uEv: { value: 1 }, uCon: { value: .15 }, uVib: { value: .2 }, uBlk: { value: 0 }, uKey: { value: .2 }, uAuto: { value: 0 }, uSatF: { value: 1 }, uWB: { value: new THREE.Vector3(1, 1, 1) }, uShT: { value: new THREE.Vector3() }, uHiT: { value: new THREE.Vector3(1, 1, 1) } });
    this.rEye = this.lowPrecision ? null : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.film = { on: true, own: 1, look: null };
    // Runs after tone mapping, where edges have their on-screen contrast (HDR MSAA alone leaves bright edges jagged). Luma is in alpha.
    g.mOut = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float uSharp,uTime,uEdge;
    #define L(o) texture2D(t,vUv+(o)*px).a
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){vec4 m=texture2D(t,vUv);vec4 n=texture2D(t,vUv+vec2(0.,px.y)),s=texture2D(t,vUv-vec2(0.,px.y)),e=texture2D(t,vUv+vec2(px.x,0.)),w=texture2D(t,vUv-vec2(px.x,0.));
      float mx=max(m.a,max(max(n.a,s.a),max(e.a,w.a))),mn=min(m.a,min(min(n.a,s.a),min(e.a,w.a))),r=mx-mn;vec3 c;
      if(r<max(uEdge,mx*.125)){ // no edge: contrast-adaptive sharpening
        vec3 a=min(m.rgb,min(min(n.rgb,s.rgb),min(e.rgb,w.rgb))),b=max(m.rgb,max(max(n.rgb,s.rgb),max(e.rgb,w.rgb)));vec3 k=sqrt(clamp(min(a,1.-b)/max(b,vec3(1e-3)),0.,1.))*(-.2*uSharp);c=(m.rgb+(n.rgb+s.rgb+e.rgb+w.rgb)*k)/(1.+4.*k);c=clamp(c,a*.94,b*1.06);
      }else{ // walk along the edge both ways and blend by how close we are to its end
        float nw=L(vec2(-1.,1.)),ne=L(vec2(1.,1.)),sw=L(vec2(-1.,-1.)),se=L(vec2(1.,-1.));
        float hz=abs(nw+sw-2.*w.a)+2.*abs(n.a+s.a-2.*m.a)+abs(ne+se-2.*e.a),vt=abs(nw+ne-2.*n.a)+2.*abs(w.a+e.a-2.*m.a)+abs(sw+se-2.*s.a);bool H=hz>=vt;
        float l1=H?s.a:w.a,l2=H?n.a:e.a,g1=abs(l1-m.a),g2=abs(l2-m.a),sg=g1>=g2?-1.:1.,gs=.25*max(g1,g2),la=.5*((g1>=g2?l1:l2)+m.a);vec2 st=H?vec2(0.,px.y*sg):vec2(px.x*sg,0.),d=H?vec2(px.x,0.):vec2(0.,px.y);
        vec2 u=vUv+st*.5,p1=u-d,p2=u+d;float e1=texture2D(t,p1).a-la,e2=texture2D(t,p2).a-la;bool k1=abs(e1)>=gs,k2=abs(e2)>=gs;float q=1.;
        for(int i=0;i<7;i++){if(k1&&k2)break;q=i<3?1.:i<5?2.:4.;if(!k1){p1-=d*q;e1=texture2D(t,p1).a-la;k1=abs(e1)>=gs;}if(!k2){p2+=d*q;e2=texture2D(t,p2).a-la;k2=abs(e2)>=gs;}}
        float d1=H?vUv.x-p1.x:vUv.y-p1.y,d2=H?p2.x-vUv.x:p2.y-vUv.y;float en=d1<d2?e1:e2;float o=((m.a-la)<0.)!=(en<0.)?.5-min(d1,d2)/(d1+d2):0.;
        float av=(2.*(n.a+s.a+e.a+w.a)+nw+ne+sw+se)/12.,sb=clamp(abs(av-m.a)/max(r,1e-4),0.,1.);sb=sb*sb*(3.-2.*sb);o=max(o,sb*sb*.6);c=texture2D(t,vUv+st*o).rgb;}
      c+=(h(gl_FragCoord.xy+floor(fract(uTime)*60.)*17.)-.5)*.012;gl_FragColor=vec4(c,1.);}`, { t: T(), px: { value: new THREE.Vector2() }, uSharp: { value: .5 }, uEdge: { value: .06 }, uTime: G.uTime });
  }
  setPreset(p) { this.preset = p; this.gov = null; this.dyn = 1; this.resize(true); }
  /** follow the size the page really gives the canvas: load, resize, rotation, browser bars, split view */
  watch(cb) {
    const on = () => { this.dirty = true; }; this.onFit = cb; new ResizeObserver(on).observe(this.canvas); Display.watch(on);
    try { new ResizeObserver(E => { const b = E[E.length - 1].devicePixelContentBoxSize?.[0]; if (b) { this.dev = [b.inlineSize, b.blockSize]; this.dirty = true; } }).observe(this.canvas, { box: 'device-pixel-content-box' }); } catch { /* Safari: rounding below gives the same numbers */ }
  }
  /** once per frame, before drawing, so a resize never shows a blank frame */
  fit() { const w = this.cssW, h = this.cssH, d = this.pr, moved = Display.check(); /* sizes from before the look: a new screen may already have rebuilt everything for its own quality */ if (moved) this.dirty = true; if (!this.dirty) return; const now = performance.now(); if (!moved && now - (this.fitT || -999) < 110) return; /* while a window edge is being dragged: a few times a second, not every frame */ this.fitT = now; this.dirty = false; this.resize(); if (w !== this.cssW || h !== this.cssH || d !== this.pr) this.onFit?.(); }
  get aspect() { return this.cssW / this.cssH; }
  resize(force) {
    const c = this.canvas, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, p = this.preset, pr = Display.ratio(), k4 = Display.profile === 'k4';
    let oW = Math.max(2, Math.round(w * pr)), oH = Math.max(2, Math.round(h * pr)); if (this.dev && pr === Display.dpr && Math.abs(this.dev[0] - oW) < 3 && Math.abs(this.dev[1] - oH) < 3) [oW, oH] = this.dev; /* the browser's own count of screen pixels, for odd zoom levels */ const top = p.maxPx && !Display.menu ? Math.min(p.scale, Math.sqrt(p.maxPx / (oW * oH))) * (p.eased || 1) : k4 ? 1 : p.maxPx ? 1 : p.scale * this.dyn, /* a 4K monitor gets the scene at every pixel, unless Mac Performance or a render scale is chosen */ k = this.rs && !Display.menu ? this.rs : top, W = Math.max(2, Math.round(oW * k)), H = Math.max(2, Math.round(oH * k));
    this.cssW = w; this.cssH = h; this.pr = pr; if (oW !== this.oW || oH !== this.oH) { this.oW = oW; this.oH = oH; this.r.setPixelRatio(1); this.r.setSize(oW, oH, false); }
    if (!force && W === this.W && H === this.H) return; this.W = W; this.H = H;
    [this.rt, this.rL, this.rSSR, this.rAO, this.rAOB, this.rRays, ...(this.mips || [])].forEach(t => { t?.depthTexture?.dispose(); t?.dispose(); });
    const type = this.lowPrecision ? THREE.UnsignedByteType : THREE.HalfFloatType;
    const mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.rt = mk(W, H, { depthBuffer: true, samples: Math.min(k4 && !p.maxPx ? Math.max(2, p.msaa) : W * H > 6e6 ? Math.min(2, p.msaa) : p.msaa, this.r.capabilities.maxSamples) });
    this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.rL = mk(W, H, { type: THREE.UnsignedByteType });
    const s2 = Math.min(.5, Math.sqrt(1.35e6 / (W * H))), hW = W * s2, hH = H * s2; /* helper pictures at half size; on a 4K screen no larger than on a laptop. The main picture is never touched */ this.rSSR = p.ssr ? mk(hW, hH) : null; this.rAO = p.ao ? mk(hW, hH) : null; this.rAOB = p.ao ? mk(hW, hH) : null; this.rRays = p.rays ? mk(W / 4, H / 4) : null;
    this.mips = []; let a = W / 2, b = H / 2; for (let i = 0; i < p.bloom && b > 6; i++) { this.mips.push(mk(a, b)); a /= 2; b /= 2; }
    if (this.mSSR.defines.STEPS !== (p.ssr || 1)) { this.mSSR.defines.STEPS = p.ssr || 1; this.mSSR.needsUpdate = true; }
  }
  blit(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  render(scene, cam) {
    const r = this.r, p = this.preset, f = this.fx; r.info.reset(); r.autoClear = true;
    r.setRenderTarget(this.rt); r.render(scene, cam);
    this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    r.autoClear = false;
    const D = this.rt.depthTexture, C = this.rt.texture, wet = G.uWet.value > 0.04 || f.forceSSR;
    const U = this.mFinal.uniforms;
    if (this.rSSR && wet) { const u = this.mSSR.uniforms; u.tCol.value = C; u.tDepth.value = D; u.uPI.value = cam.projectionMatrixInverse; u.uP.value = cam.projectionMatrix; u.uV.value = cam.matrixWorldInverse; u.uVI.value = cam.matrixWorld; this.blit(this.mSSR, this.rSSR); U.tSSR.value = this.rSSR.texture; U.uSSR.value = 1; } else U.uSSR.value = 0;
    if (this.rAO) { const u = this.mAO.uniforms; u.tDepth.value = D; u.uPI.value = cam.projectionMatrixInverse; u.uP.value = cam.projectionMatrix; u.uRes.value.set(this.rAO.width, this.rAO.height); this.blit(this.mAO, this.rAO); const q = this.mAOB.uniforms; q.t.value = this.rAO.texture; q.tDepth.value = D; q.uPI.value = u.uPI.value; q.uP.value = u.uP.value; q.px.value.set(1 / this.rAO.width, 1 / this.rAO.height); this.blit(this.mAOB, this.rAOB); U.tAO.value = this.rAOB.texture; U.uAO.value = 1; } else U.uAO.value = 0;
    U.uRays.value = 0;
    if (this.rRays && f.sunRays > 0.01) { const v = this._v || (this._v = new THREE.Vector3()); v.copy(G.uSunDir.value).multiplyScalar(1000).add(cam.position).project(cam); const fwd = cam.getWorldDirection(this._w || (this._w = new THREE.Vector3())).dot(G.uSunDir.value);
      if (fwd > 0.15 && Math.abs(v.x) < 1.6 && Math.abs(v.y) < 1.6) { const u = this.mRays.uniforms; u.tCol.value = C; u.tDepth.value = D; u.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); u.uAmt.value = f.sunRays * clamp((fwd - 0.15) * 2, 0, 1); this.blit(this.mRays, this.rRays); U.tRays.value = this.rRays.texture; U.uRays.value = 1; } }
    const F = this.film, K = F.on && F.look, evF = K ? f.exposure * K.ev * EV0 : 1; // one exposure for tone curve and glow threshold
    if (K) { U.uEv.value = evF; U.uCon.value = (K.con - 1) * 2; U.uVib.value = K.vib; U.uBlk.value = K.lift; U.uSatF.value = K.sat * f.sat; U.uKey.value = K.key * (F.own || 1); U.uWB.value.fromArray(K.wb); U.uShT.value.fromArray(K.sh); U.uHiT.value.fromArray(K.hi); U.uAuto.value = 0;
      if (this.rEye && K.auto !== 0) { const n = performance.now(), dt = Math.min(.25, (n - (this.eyeT || 0)) / 1000), q = this.mEye.uniforms; this.eyeT = n; q.t.value = C; q.uK.value = F.look.id !== this.eyeId || f.cut ? 1 : 1 - Math.exp(-dt * 1.3); this.eyeId = F.look.id; this.blit(this.mEye, this.rEye); U.tEye.value = this.rEye.texture; U.uAuto.value = .38; } }
    U.uFilm.value = K ? 1 : 0; this.mDown.uniforms.uThr.value = K ? K.thr : .95;
    let src = C, sw = this.W, sh = this.H; const M = this.mips, d = this.mDown.uniforms, u = this.mUp.uniforms;
    M.forEach((m, i) => { d.t.value = src; d.px.value.set(1 / sw, 1 / sh); d.uFirst.value = i === 0 ? 1 : 0; this.blit(this.mDown, m); src = m.texture; sw = m.width; sh = m.height; });
    for (let i = M.length - 1; i > 0; i--) { u.t.value = M[i].texture; u.px.value.set(1 / M[i].width, 1 / M[i].height); u.k.value = K ? .5 : .85; /* each wider ring half as strong: a tight halo */ this.blit(this.mUp, M[i - 1]); }
    U.tCol.value = C; U.tDepth.value = D; U.tBloom.value = M[0].texture; U.px.value.set(1 / this.W, 1 / this.H); this.rSSR ? U.pxH.value.set(1 / this.rSSR.width, 1 / this.rSSR.height) : U.pxH.value.set(2 / this.W, 2 / this.H);
    U.uExp.value = f.exposure; U.uBloom.value = K ? K.bloom : (f.bloom ?? 0.09); U.uBlur.value = f.blur * f.motionBlur; U.uCA.value = f.ca; U.uFlash.value = f.flash; U.uVig.value = (K ? .2 : .55) * f.vig; U.uSat.value = 1.12 * f.sat;
    this.blit(this.mFinal, this.rL); const o = this.mOut.uniforms; o.t.value = this.rL.texture; o.px.value.set(1 / this.W, 1 / this.H); o.uSharp.value = clamp(p.sharp + (1 - this.dyn) * .9 + (this.W < this.oW * .8 ? .15 : 0), 0, 1); o.uEdge.value = p.msaa ? .075 : .045; this.blit(this.mOut, null); r.autoClear = true;
  }
  /** Adaptive resolution that checks its own work. Browsers cap pages to 30 fps for reasons that have nothing to do with the GPU
   *  (Safari: Low Power Mode, an embedded page not touched yet, heat), and a cap looks exactly like a slow GPU from here. So when frames
   *  are late it tries a softer step, measures, and goes straight back to full sharpness if that did not help. */
  adapt(ms, target, enabled) {
    if (this.phone && enabled) return this.adaptP(ms, target);
    if (this.preset.maxPx) return enabled && !this.rs ? this.adapt4(ms, target) : undefined; if (Display.profile === 'k4') return this.adapt4(ms, target);
    const g = this.gov || (this.gov = { i: 0, n: 0, sum: 0, hold: 0, state: 'full', skip: 30 }), last = STEPS.length - 1, go = i => { g.i = i; this.dyn = STEPS[i]; this.resize(); g.skip = 20; };
    if (!enabled) { if (this.dyn !== 1) go(0); g.state = 'off'; g.n = g.sum = 0; return; } if (g.state === 'off') g.state = 'full';
    if (g.skip > 0) { g.skip--; return; } if (ms > 120) return; g.n++; g.sum += ms; g.hold -= ms; if (g.n < 75) return; const avg = this.avg = g.sum / g.n, late = avg > target * 1.2; g.n = g.sum = 0;
    if (g.state === 'try') { if (avg < g.was * .92) { if (this.onTrim?.()) return; g.state = 'eased'; g.hold = 9000; } else { go(0); g.state = 'capped'; g.hold = 60000 * 2 ** Math.min(4, g.caps = (g.caps || 0) + 1); } return; }
    if (g.state === 'capped') { if (!late || g.hold < 0) g.state = 'full'; return; }
    if (late) { if (g.i > 0 && g.i < last) { go(g.i + 1); g.hold = 60000 * (g.fails = (g.fails || 0) + 1); } else if (g.i < last) { g.was = avg; go(last); g.state = 'try'; } else if ((g.slow = (g.slow || 0) + 1) > 6) { g.slow = 0; this.onSlow?.(); } return; }
    g.slow = 0; if (g.i > 0 && avg < target * 1.06 && g.hold < 0) { go(g.i - 1); g.hold = 12000; if (!g.i) g.state = 'full'; }
  }
  /** a phone: acts from the first dropped frames on, with hidden work first and a little softness last. A phone in Low Power Mode shows 30 pictures a second whatever is drawn; bench, the time one picture really takes,
   *  tells that apart from a slow chip. If nothing helped, everything goes back */
  adaptP(ms, target) {
    const L = this.hand || (this.hand = { late: 0, step: 0, was: 0, hold: 0 }), g = this.gov || (this.gov = { n: 0, sum: 0, flat: 0, skip: 45 }); g.state = L.cap ? 'capped' : L.step ? 'eased' : 'full'; const soft = [1, .92, .84];
    if (g.skip > 0) { g.skip--; return; } if (ms > 120) return; L.hold -= ms; g.n++; g.sum += ms; if (Math.abs(ms - 33.4) < 2.5) g.flat++; if (g.n < 90) return; const avg = this.avg = g.sum / g.n, flat = g.flat > g.n * .85; g.n = g.sum = g.flat = 0;
    if (L.hold > 0) return; L.cap = false; if (avg <= target * 1.07) { L.late = 0; return; } if (++L.late < 2) return; L.late = 0;
    if (flat && target < 20 && this.bench && this.bench < 13) { L.cap = true; L.hold = 6e4; this.onCap?.(); return; }
    L.was ||= avg; if (this.onTrim?.()) { L.step++; return; } const i = soft.findIndex(k => k <= this.dyn + .001); if (i < soft.length - 1) { L.step++; this.dyn = soft[i + 1]; this.resize(); g.skip = 20; return; }
    if (avg > L.was * .93 && !(this.bench >= 13)) { this.onUntrim?.(); L.step = 0; L.cap = true; L.hold = 18e4; } else { L.hold = 3e4; if (avg > target * 1.5 && (L.slow = (L.slow || 0) + 1) > 3) { L.slow = 0; this.onSlow?.(); } } L.was = 0;
  }
  /** the 4K monitor: resolution is locked. When frames are late it hands back hidden work, one step at a time; if all steps together did not help, the cause is a browser or battery cap, so everything is put back */
  adapt4(ms, target) {
    const L = this.lock || (this.lock = { was: 0, hold: 0, late: 0 }), g = this.gov || (this.gov = { n: 0, sum: 0, skip: 60 }); g.state = 'lock'; if (this.dyn !== 1) { this.dyn = 1; this.resize(); }
    if (g.skip > 0) { g.skip--; return; } if (ms > 120) return; L.hold -= ms; g.n++; g.sum += ms; if (g.n < 90) return; const avg = this.avg = g.sum / g.n; g.n = g.sum = 0;
    if (L.hold > 0) return; if (avg <= target * 1.2) { L.late = 0; return; } if (++L.late < 2) return; L.late = 0; L.was ||= avg;
    if (this.onTrim?.()) return; if (avg > L.was * .92) this.onUntrim?.(); L.was = 0; L.hold = this.preset.maxPx ? 1e12 : 3e5;
  }
}
