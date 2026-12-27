// Shared uniforms + global atmospheric fog. Every material in the game sees these uniforms.
import * as THREE from 'three';
export const V3 = THREE.Vector3, C3 = THREE.Color;
export const G = {
  uTime: { value: 0 }, uSunDir: { value: new V3(0.4, 0.6, 0.3).normalize() }, uSunCol: { value: new C3(1, 0.9, 0.7) },
  uFogCol: { value: new C3(0.6, 0.7, 0.8) }, uFogSun: { value: new C3(1, 0.8, 0.5) }, uFogP: { value: new THREE.Vector4(0.00025, 0.004, 0, 0) },
  uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uMud: { value: new THREE.Color(.19, .145, .1) }, uRain: { value: 0 }, uWind: { value: 0.4 },
  uLampCol: { value: new C3(1.0, 0.72, 0.42) }, uNoise: { value: null }, uAmb: { value: new C3(1, 1, 1) },
  uCarPos: { value: new V3() }, uCab: { value: [new THREE.Vector4(1e6, 1e6, 0, 1), new THREE.Vector4(.7, 0, 1, 0)] }, uRip: { value: null }, uRipC: { value: new THREE.Vector4(0, 0, 1 / 32, 0) }, uRut: { value: null }, uRutC: { value: new THREE.Vector4(0, 0, 1 / 64, 0) }, uIce: { value: -1e4 }, uCarSh: { value: null }, uCarM: { value: new THREE.Matrix4() }, uCarK: { value: new THREE.Vector4(0, 1 / 1024, 0, 0) }, uCs: { value: new THREE.Vector4() }, uBeam: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uTail: { value: new THREE.Vector4() }, uLamps: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
};
{ const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; G.uRip.value = G.uRut.value = t; Object.defineProperty(G, 'rip0', { value: t, enumerable: false }); }
const SC = THREE.ShaderChunk;
/** Headlights: light falls off with the square of the distance, and the lens sends most of it far out along the road under a sharp cut-off, as a real dipped beam does. Only lamps with decay 2 use it */
{ const c = SC.lights_pars_begin, a = 'float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );'; if (!c.includes(a)) console.warn('headlight hook: three.js changed'); SC.lights_pars_begin = c.replace(a, `float spotAttenuation; if( spotLight.decay > 1.95 ){ vec3 bU = viewMatrix[ 1 ].xyz, bA = -spotLight.direction, bR = -light.direction; float el = dot( bR, bU ) - dot( bA, bU ), az = dot( bR, normalize( cross( bA, bU ) ) ); el -= .035 * clamp( az * 3., 0., .5 ); float dn = max( .030, -el ) / .030; float hot = exp( -az * az * 4.5 ) * .8 + exp( -az * az * 60. ) * .5; spotAttenuation = smoothstep( .25, .8, angleCos ) * hot * mix( 1. / ( pow( dn, 1.45 ) * ( 1. + dn * dn * .03 ) ), .10 * exp( -max( el, 0. ) * 7. ), smoothstep( -.012, .012, el ) ); } else spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );`); }
{ const a = 'light.color = directionalLight.color;'; if (!SC.lights_pars_begin.includes(a)) console.warn('sun light hook: three.js changed'); SC.lights_pars_begin = SC.lights_pars_begin.replace(a, `light.color = directionalLight.color;
#ifdef USE_FOG
		light.color *= (vCs>0.&&vCs<.5?1.-vCs:1.)*carShadow(vFogW);
#endif`); }
// a mirror-smooth surface can return more light than a half-float holds; the overflow showed as black dots inside highlights
SC.lights_fragment_end += `
#ifdef USE_FOG
/* what the road throws back from the headlights, and the red of the tail lamps on whatever is behind the car */
if(uBeam[0].w>.01){ vec3 bq=vFogW-uBeam[0].xyz; vec3 b1=bq-uBeam[1].xyz*3.; reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.93,.82)*uBeam[0].w*.34/(1.+dot(b1,b1)*.045);
  vec3 b2=uTail.xyz-vFogW; float r2=dot(b2,b2); if(r2<400.){ vec3 bn=(viewMatrix*vec4(b2/sqrt(r2+.02),0.)).xyz; reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.045,.018)*uTail.w*(.25+.75*max(dot(normal,bn),0.))/(1.+r2*.55)*(1.-r2/400.); } }
#endif
reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(48.));
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect=min(clearcoatSpecularDirect,vec3(48.));
#endif
`;
SC.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogW; varying float vCs; uniform vec4 uCs; uniform vec3 uSunDir;
// drifting cloud shadow, worked out per vertex from plain arithmetic, so it costs the picture nothing. uCs: drift x and z, patches per metre, strength
float csH(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float csN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(csH(i),csH(i+vec2(1,0)),f.x),mix(csH(i+vec2(0,1)),csH(i+vec2(1,1)),f.x),f.y); }
#endif`;
SC.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z;
{ vec4 fw = vec4(transformed,1.0);
#ifdef USE_INSTANCING
fw = instanceMatrix*fw;
#endif
vFogW = (modelMatrix*fw).xyz; vec2 cq = (vFogW.xz + uSunDir.xz/max(uSunDir.y,.25)*(900.-vFogW.y) )*uCs.z + uCs.xy + 4000.; vCs = uCs.w*smoothstep(.42,.66, csN(cq)*.68 + csN(cq*2.3+17.)*.32); }
#endif`;
SC.fog_pars_fragment = `
uniform vec3 uFogCol,uFogSun,uSunDir; uniform vec4 uFogP;
vec3 atmFog(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 rd = d/max(L,1e-3);
  float b = uFogP.y; float ry = abs(rd.y)<1e-3 ? 1e-3 : rd.y;
  float f = uFogP.x * exp(-b*max(cameraPosition.y,0.0)) * (1.0-exp(-clamp(L*ry*b,-8.0,8.0)))/(ry*b);
  f = 1.0-exp(-max(f,0.0) - L*uFogP.z);
  float s = pow(max(dot(rd,uSunDir),0.0),6.0);
  return mix(col, mix(uFogCol,uFogSun,s*0.75), clamp(f,0.0,1.0));
}
#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogW; varying float vCs;
uniform sampler2DShadow uCarSh; uniform mat4 uCarM; uniform vec4 uCarK; uniform vec4 uBeam[2],uTail;
// the player's car has a shadow map of its own, wrapped tightly round it (game/carshadow.js): sharp at the tyres, softer the further the shadow falls
float carShadow(vec3 w){ if(uCarK.x<.5) return 1.; vec3 gn=cross(dFdx(w),dFdy(w)); gn/=max(length(gn),1e-12); if(dot(gn,cameraPosition-w)<0.) gn=-gn; vec4 q=uCarM*vec4(w+gn*uCarK.w,1.); vec3 p=q.xyz; vec2 e=abs(p.xy-.5); if(!(max(e.x,e.y)<.49&&p.z<1.&&p.z>0.)) return 1.;
  float r=uCarK.y*(1.+clamp((p.z-uCarK.z)*70.,0.,9.)), s=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uCarSh,vec3(p.xy+vec2(i,j)*r*1.35,p.z-.00025))*(i==0?2.:1.)*(j==0?2.:1.); return s/16.; }
#endif`;
SC.fog_fragment = `#ifdef USE_FOG
gl_FragColor.rgb = atmFog(gl_FragColor.rgb, vFogW);
#endif`;
// Shadow edges: three.js rotates five samples by per-pixel noise, which shows as a dotted pattern on a sharp phone screen. This is a noise-free
// 5x5 tent filter in nine hardware-filtered reads, and the shadow area fades out at its border instead of ending in a line.
{ const S = SC.shadowmap_pars_fragment, a = S.search(/vec2 texelSize\s*=[^;]*;\s*vec2 radius\s*=[^;]*;[^{}]*?float phi/), b = S.indexOf(') * 0.2;', a); if (a < 0 || b < 0) console.warn('shadow filter: three.js changed, using its default'); else SC.shadowmap_pars_fragment = S.slice(0, a) + `vec2 pt = shadowCoord.xy*shadowMapSize, bs = floor(pt+.5); float sx = pt.x+.5-bs.x, sy = pt.y+.5-bs.y; bs = (bs-.5)/shadowMapSize; vec2 tx = 1./shadowMapSize; float sz = shadowCoord.z;
  vec3 wu = vec3(4.-3.*sx,7.,1.+3.*sx), wv = vec3(4.-3.*sy,7.,1.+3.*sy), ou = vec3((3.-2.*sx)/wu.x-2.,(3.+sx)/wu.y,sx/wu.z+2.), ov = vec3((3.-2.*sy)/wv.x-2.,(3.+sy)/wv.y,sy/wv.z+2.);
  #define SHT(i,j) wu[i]*wv[j]*texture(shadowMap,vec3(bs+vec2(ou[i],ov[j])*tx,sz))
  shadow = (SHT(0,0)+SHT(1,0)+SHT(2,0)+SHT(0,1)+SHT(1,1)+SHT(2,1)+SHT(0,2)+SHT(1,2)+SHT(2,2))/144.;
  #undef SHT
  vec2 eb = abs(shadowCoord.xy-.5)*2.; shadow = mix(shadow,1.,smoothstep(.86,1.,max(eb.x,eb.y)));` + S.slice(b + 8); }
THREE.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, G); };
/** rain: rings that spread from drops, one drop per 30 cm cell. Used by the road and by its reflections, so both ripple together */
export const RING_GLSL = `vec2 rings(vec2 w){ vec2 g=w*3.2, id=floor(g), q=fract(g)-.5; float a=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453), b=fract(a*57.31), t=fract(uTime*1.25+a); q+=.3*(vec2(a,b)-.5); float r=length(q); return q/(r+1e-3)*sin((r-t*.46)*50.)*smoothstep(.10,0.,abs(r-t*.46))*(1.-t)*(1.-t)*1.4; }`;
export const LAMP_GLSL = `uniform vec4 uLamps[4]; uniform vec3 uLampCol;
void lampLight(vec3 N,vec3 wp,vec3 alb,inout vec3 df,inout vec3 sp){ vec3 V=normalize(cameraPosition-wp); for(int i=0;i<4;i++){ vec3 d=uLamps[i].xyz-wp; float r2=dot(d,d); vec3 l=d/sqrt(r2+.01); float at=uLamps[i].w/(1.+r2*.018); df+=alb*uLampCol*at*(max(dot(N,l),0.)*2.1+.26*(.75-.25*N.y)); sp+=uLampCol*at*(pow(max(dot(N,normalize(l+V)),0.),240.)*8.+pow(max(dot(N,normalize(l+V)),0.),24.)*.16); } }`;
/** Patch a built-in material. ops: {vPars,vMain,fPars, rep:[[needle,replacement(frag)]], vrep, uniforms} */
/** On a map that repeats, ground patterns must repeat with it: every pattern scale is moved to the nearest one that fits a whole number of times. m: length of the repeat, 0 = off; build: only while the world's own materials are made */
export const LOOP = { m: 0, build: 0, k(s, l = this.m) { return this.m ? Math.max(1, Math.round(s * l)) / l : s; } };
const loopify = src => { const f = (s, l) => LOOP.k(+s, l).toFixed(7), T = LOOP.m, R = T / 5; return src.replace(/((?:wp|vFogW)\.(?:xz|zx|zy|xy)\*)(\d*\.\d+)/g, (_, a, s) => a + f(s, T)).replace(/(\bw2\*)(\d*\.\d+)/g, (_, a, s) => a + f(s, R)).replace(/(\bk[sb]=)(\d*\.\d+)/g, (_, a, s) => a + f(s, R)).replace(/(,s\*)(\d*\.\d+)/g, (_, a, s) => a + f(s, T)); };
export function patch(mat, key, o) {
  if (LOOP.build) { key += 'loop'; o = { ...o, fPars: o.fPars && loopify(o.fPars), rep: o.rep?.map(([a, b]) => [a, loopify(b)]) }; }
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    if (o.vPars) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + o.vPars);
    if (o.fPars) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + o.fPars);
    for (const [a, b] of o.vrep || []) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of o.rep || []) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const NOISE_GLSL = `uniform sampler2D uNoise;
vec4 nz(vec2 p){return texture2D(uNoise,p);}
float hash1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
`;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// value-gradient noise
const P = new Uint8Array(512); { const r = rng(1337), a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const gr = (h, x, y) => { switch (h & 7) { case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y; case 4: return 1.4 * x; case 5: return -1.4 * x; case 6: return 1.4 * y; default: return -1.4 * y; } };
export function noise(x, y, per = 256) {
  const xf = Math.floor(x), yf = Math.floor(y), u = x - xf, v = y - yf;
  const m = n => ((n % per) + per) % per & 255;
  const X = m(xf), X1 = m(xf + 1), Y = m(yf), Y1 = m(yf + 1), fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(gr(P[P[X] + Y], u, v), gr(P[P[X1] + Y], u - 1, v), fu), lerp(gr(P[P[X] + Y1], u, v - 1), gr(P[P[X1] + Y1], u - 1, v - 1), fu), fv) * 0.75;
}
export function fbm(x, y, o = 5, per = 256, g = 0.5) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, per); x *= 2; y *= 2; per *= 2; if (per > 256) per = 256; a *= g; } return s; }
export function ridge(x, y, o = 5) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y) * 1.5); n = clamp(n, 0, 1); n *= n; s += n * a * w; w = clamp(n * 1.6, 0, 1); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s; }
