// Live water around the player's car: a small wave simulation on the graphics chip. Wheels and floor push the surface down, waves run outwards, foam and
// stirred-up mud drift and fade. River, sea and mud puddles all read it. It costs nothing while the car is dry.
import * as THREE from 'three'; import { G, clamp } from '../core/shared.js';
const SIZE = 32;
export const RIP_GLSL = `uniform sampler2D uRip; uniform vec4 uRipC;
float ripK(vec2 p){ vec2 d=abs(p-uRipC.xy)*uRipC.z; return uRipC.w*(1.-smoothstep(.40,.49,max(d.x,d.y))); }
vec4 rip(vec2 p){ return texture2D(uRip,p*uRipC.z); }
vec2 ripN(vec2 p,float e){ return vec2(rip(p+vec2(e,0.)).r-rip(p-vec2(e,0.)).r,rip(p+vec2(0.,e)).r-rip(p-vec2(0.,e)).r)/(2.*e); }
`;
export const MUD_GLSL = `
float mudH(vec2 p,float al,float s){ float h=nz(p*.021).a*.9+nz(p*.093).a*.42+nz(p*.31).a*.19+nz(p*.47+.3).b*.05+nz(p*.93).b*.028; if(al>=0.){ float r=1.-smoothstep(.10,.34,abs(al-.86)); h=mix(h,h*.4-.16+.07*smoothstep(.2,.8,abs(fract(s*3.4+al*1.6)-.5)*2.),r*.9); h+=.13*exp(-pow((al-.86-.42)*6.5,2.))+.10*exp(-pow((al-.86+.42)*6.5,2.)); } return h; }
/** wet mud: colour, slope of the relief, roughness; w = standing water. al<0: open ground without wheel ruts */
void mudAt(vec2 p,float al,float s,vec2 sd,float pn,float up,float far,out vec3 col,out vec2 gr,out float ro,out float w){
  float e=.035; float h=mudH(p,al,s); gr=vec2(mudH(p+vec2(e,0.),al<0.?al:abs(al+sd.x*e),s)-h,mudH(p+vec2(0.,e),al<0.?al:abs(al+sd.y*e),s)-h)/e*.62*(1.-.8*far);
  float fil=pn+(.62-h)*.13; w=(1.-smoothstep(.40,.50,fil))*smoothstep(.972,.994,up); float damp=1.-smoothstep(.44,.66,fil);
  col=mix(vec3(.118,.080,.050),vec3(.052,.035,.022),damp*.85)*(.45+.78*h); ro=mix(.74,.27,damp);
  float rk=uRipC.w>.01?ripK(p):0.; vec2 rg=vec2(0.); float st=0.,fm=0.; if(rk>0.){ vec4 R=rip(p)*rk; rg=ripN(p,.14)*rk*1.2; st=R.a; fm=smoothstep(.75,1.15,R.b+nz(p*.9).b*.5)*.35; }
  vec2 wv=(nz(p*.4+uTime*vec2(.01,.008)).ga-.5)*.03; col=mix(col,mix(vec3(.072,.052,.036),vec3(.14,.098,.062),clamp(st*1.2,0.,1.))+fm*.25,w); gr=mix(gr,wv-rg,w); ro=mix(ro,.045,w); }
`;
export class Wake {
  constructor(gfx, q) {
    this.g = gfx; const n = this.n = q ? 256 : 160; const mk = () => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
    this.a = mk(); this.b = mk(); this.cx = this.cz = 0; this.T = 0; this.acc = 0; this.first = 1; this.S = Array.from({ length: 5 }, () => new THREE.Vector4()); this.P = Array.from({ length: 5 }, () => new THREE.Vector4()); this.pw = null;
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, uC: { value: new THREE.Vector4() }, uI: { value: new THREE.Vector4() }, uS: { value: this.S }, uP: { value: this.P } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec4 uC,uI; uniform vec4 uS[5],uP[5];
        void main(){ float Z=uI.x,e=uI.y; vec2 c=uC.xy/Z, w=(c+fract(u-c+.5)-.5)*Z; /* the map wraps around, so nothing moves when the car does */
          vec2 o=abs(w-uC.zw)/Z; vec4 q=texture2D(t,u); if(max(o.x,o.y)>.5||uI.z>.5) q=vec4(0.);
          vec4 A=texture2D(t,u+vec2(e,0.)),B=texture2D(t,u-vec2(e,0.)),C=texture2D(t,u+vec2(0.,e)),D=texture2D(t,u-vec2(0.,e)); vec4 av=(A+B+C+D)*.25; vec2 n=abs(w-uC.xy)/Z; float ed=1.-smoothstep(.40,.48,max(n.x,n.y)); if(max(o.x,o.y)>.48||uI.z>.5) av=q;
          float h=q.r,v=q.g; v+=(av.r-h)*.34; v*=.992; h=(h+v)*.9985; float f=mix(q.b,av.b,.18)*.985, d=mix(q.a,av.a,.10)*.9965;
          for(int i=0;i<5;i++){ vec4 s=uS[i]; if(s.w<=0.) continue; vec2 a=uP[i].xy,ab=s.xy-a; float k=clamp(dot(w-a,ab)/max(dot(ab,ab),1e-5),0.,1.); vec2 r=w-a-ab*k; float rr=dot(r,r)/(s.z*s.z); if(rr>9.) continue; float g1=exp(-rr*1.6),g2=exp(-rr*.55); v-=(g1-.34*g2)*s.w; f+=g1*uP[i].z; d+=g1*uP[i].w; }
          h=clamp(h,-.35,.35); gl_FragColor=vec4(h*ed,clamp(v,-.2,.2)*ed,min(f,1.6)*ed,min(d,1.)*ed); }` });
  }
  /** v: the player's car */
  step(v, dt) {
    const wet = v.wd.some((d, i) => d > .008) || v.md.some(m => m > .3); if (wet) this.T = 7; else if (this.T > 0) this.T -= dt; const C = G.uRipC.value; C.w += (clamp(this.T, 0, 1) - C.w) * Math.min(1, dt * 6); if (this.T <= 0) { C.w = 0; this.first = 1; this.pw = null; return; }
    this.acc = Math.min(this.acc + dt, 1 / 24); const s = Math.sin(v.yaw), c = Math.cos(v.yaw), now = []; for (let i = 0; i < 5; i++) { const z = i === 4 ? v.zf + .55 : i < 2 ? v.zf : v.zr, x = i === 4 ? 0 : v.px[i]; now.push([v.x + s * z + c * x, v.z + c * z - s * x]); } if (!this.pw || Math.hypot(this.pw[0][0] - now[0][0], this.pw[0][1] - now[0][1]) > 8) this.pw = now;
    const H = 1 / 60; let n = 0; while (this.acc >= H && n < 3) { this.acc -= H; n++; } if (!n) return; const r = this.g.r, sp = v.speed, U = this.m.uniforms, ox = this.cx, oz = this.cz; this.cx = v.x; this.cz = v.z;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < 5; i++) { const d = i === 4 ? Math.max(0, (v.wd[0] + v.wd[1]) / 2 - v.gc) : v.wd[i], m = i === 4 ? 0 : v.md[i], q = clamp(d * 5, 0, 1), P0 = this.pw[i], P1 = now[i], a = j / n, b = (j + 1) / n, slip = i < 4 ? Math.min(6, v.sv[i]) : 0, k = clamp(sp / 9, 0, 1); this.S[i].set(P0[0] + (P1[0] - P0[0]) * b, P0[1] + (P1[1] - P0[1]) * b, i === 4 ? v.W * .42 : .2 + .1 * k, Math.max(q, m * .45) * (.0015 + .03 * k + .003 * slip) * (i === 4 ? .8 : 1)); this.P[i].set(P0[0] + (P1[0] - P0[0]) * a, P0[1] + (P1[1] - P0[1]) * a, q * (.012 * slip + .16 * clamp((sp - 1.2) / 9, 0, 1)), Math.max(q, m) * (.02 + .05 * k + .01 * slip)); }
      U.t.value = this.a.texture; U.uC.value.set(this.cx, this.cz, j ? this.cx : ox, j ? this.cz : oz); U.uI.value.set(SIZE, 1 / this.n, this.first, 0); this.first = 0; this.g.blit(this.m, this.b); const t = this.a; this.a = this.b; this.b = t;
    }
    r.setRenderTarget(null); this.pw = now; G.uRip.value = this.a.texture; C.set(this.cx, this.cz, 1 / SIZE, C.w);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.m.dispose(); G.uRipC.value.w = 0; G.uRip.value = G.rip0; }
}
