import * as THREE from 'three';
import { G, patch, NOISE_GLSL, RING_GLSL, clamp, lerp } from '../core/shared.js';
import { TX } from '../core/textures.js'; import { RIP_GLSL, MUD_GLSL } from './wake.js'; import { SNOW_GLSL } from './snow.js';
import { Geo, joinMeshes } from '../core/geo.js';
import { RT, SKIRT, BANK, bankY } from './layout.js'; const CE = SKIRT.city[0], RE = SKIRT.road;
export function roadMaterial(winter) {
  const m = patch(new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'road', {
    uniforms: { tA: { value: TX.asphalt }, tAN: { value: TX.asphaltN }, tS: { value: TX.dirt }, tSN: { value: TX.dirtN }, tSW: { value: TX.snow } },
    vPars: 'attribute vec4 aR; attribute vec3 aQ; varying vec4 vR; varying vec3 vQ; varying vec3 vWN;', vrep: [['#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vQ=aQ;vWN=normal;']],
    fPars: NOISE_GLSL + `varying vec4 vR; varying vec3 vQ; varying vec3 vWN; uniform sampler2D tA,tAN,tS,tSN; uniform float uWet,uSnow,uNight,uRain,uTime; uniform vec3 uLampCol; uniform vec4 uLamps[4]; float rRgh,rRefl,mudW=0.; vec3 rNrm;
      ${RING_GLSL}
      float ln(float x,float w){float a=fwidth(x);return 1.-smoothstep(w-a,w+a,abs(x));}
      float dash(float s,float p,float f){float a=fwidth(s)/p*.7+.001;float m=fract(s/p);return smoothstep(0.,a,m)*(1.-smoothstep(f,f+a,m));}` + (winter ? SNOW_GLSL : RIP_GLSL + MUD_GLSL),
    rep: [['#include <map_fragment>', `
      float lat=vR.x, s=vR.y, nd=vR.z, hw=vR.w, st=floor(vQ.x+.5), al=abs(lat); vec3 wp=vFogW; vec2 uv=vec2(lat,s);
      vec4 n1=nz(wp.xz*.0113), n2=nz(wp.xz*.06), n3=nz(wp.xz*.37); float far=smoothstep(35.,230.,vFogDepth);
      vec3 base=mix(texture2D(tA,wp.xz*.23).rgb,texture2D(tA,wp.xz*.051).rgb,.3+.45*far); vec4 an=texture2D(tAN,wp.xz*.23); vec3 nm=an.xyz*2.-1.; float nr=1.-smoothstep(9.,34.,vFogDepth); if(nr>.01){ /* close up: single stones of 5 to 12 mm in the binder, the broad bumps step back */ vec4 fd=texture2D(tAN,wp.xz*.91+n3.rg*.02); nm.xy=mix(nm.xy,nm.xy*.42+(fd.xy*2.-1.)*.62,nr); base*=1.+(fd.a-.62)*.85*nr; } else nm.xy*=.7; float ht=an.a; float mk=0.; vec3 mc=vec3(.72,.71,.67); float dst=0.; float shoulder=smoothstep(hw+.05,hw+.75+n2.r*.6,al);
      vec3 c=base*(.62+.5*n1.r); rRgh=.93; bool paved=st<9.5;
      if(paved){
        float lw=st<1.5?hw*.4:st<2.5?hw*.5:st<3.5?hw*.46:hw*.95; float lc=st>8.5?abs(mod(al+2.08,4.16)-2.08):st<1.5||(st>2.5&&st<3.5)?abs(mod(al,lw)-lw*.5):abs(al-(st<2.5?1.75:hw*.48));
        float wear=(1.-smoothstep(.2,.62,abs(lc-.82)))*(.6+.5*n1.g); if(vQ.y>1.5)wear=0.; c*=1.-wear*.2; rRgh-=wear*.16; 
        float pt=step(.72,nz(vec2(floor(s/13.)*.137,floor((lat+hw)/3.6)*.31)).r)*step(st,2.5); c*=1.-pt*.16;
        float ck=smoothstep(.035,.0,abs(n2.r-.5+.12*(n3.r-.5)))*smoothstep(.52,.68,n1.a); if(st>8.5)ck*=.18; c*=1.-ck*.55*(1.-far);
        float sc=smoothstep(.02,.0,abs(nz(vec2(lat*.07,s*.011)).g-.5))*.35; c*=1.-sc*(1.-far);
        float mf=smoothstep(st<2.5?4.:7.,st<2.5?4.6:9.,nd); float edge=ln(al-(hw-.42),.075);
        if(st<1.5){ mk=max(edge,max(ln(al-.16,.06),ln(al-lw*1.1,.065)*dash(s,9.,.45))); if(al<.35)mc=vec3(.8,.52,.1); }
        else if(st<2.5){ mk=max(ln(lat,.07)*dash(s,8.,.55),ln(al-3.7,.05)*.9); mk=max(mk,step(3.7,al)*ln(mod(s,6.)-3.,.05)*step(al,hw-.4)*.8); }
        else if(st>8.5){ /* endless straight: five lanes */ mk=max(ln(al-10.4,.10),ln(abs(al-4.16)-2.08,.075)*dash(s,16.,.375)); }
        else if(st<3.5){ mk=max(edge*1.,max(ln(al-.2,.075),ln(al-hw*.48,.07)*dash(s,12.,.4))); if(al<.4)mc=vec3(.8,.53,.12);}
        else { mk=max(edge*.9,max(ln(lat-.14,.06),ln(lat+.14,.06)*(st>4.5?1.:dash(s,12.,.35)))); if(al<.4&&st>4.5)mc=vec3(.8,.53,.12); }
        mk*=mf;
        if(st<2.5&&vQ.y>.5){ // crosswalk + stop line at city junctions
          float cw=step(1.,nd)*step(nd,4.1)*step(al,hw-.5); mk=max(mk,cw*step(.5,fract(lat*.55+.25))); mk=max(mk,step(5.,nd)*step(nd,5.45)*step(0.,vQ.z*lat)*step(al,hw-.4)); mc=nd<5.5?vec3(.74):mc; }
        if(vQ.y>1.5) mk=0.;
        mk*=smoothstep(.2,.62,n3.r+.36-wear*.32)*(1.-ck)*.95; mk=clamp(mk,0.,1.); c=mix(c,mc*(.8+.3*n3.g),mk); rRgh=mix(rRgh,.62,mk);
        float gt=smoothstep(hw-1.2,hw+.1,al)*(st>2.5?1.:.7); c=mix(c,c*vec3(1.02,.94,.82),gt*.5); if(vQ.y>.5&&vQ.y<1.5&&st<2.5) dst=.75*smoothstep(hw-.85,hw+.1,al+(n2.r-.5)*1.1)*step(6.,nd); 
        if(vQ.y>1.5&&vQ.y<2.5&&st<1.5){ /* open side of a town corner: rounded, crumbling into gravel */ float ce=min(s,nd); if(max(s,nd)<6.) ce=6.-length(vec2(6.-s,6.-nd)); ce+=(n2.r-.5)*1.5+(n3.r-.5)*.5; dst=.8*smoothstep(1.4,.1,ce); shoulder=smoothstep(.45,-.15,ce); }
      } 
      vec3 grv=mix(texture2D(tS,wp.xz*.29).rgb,texture2D(tS,wp.zx*.071).rgb,.25+.5*far); float gg=dot(grv,vec3(.33)); grv=(st>9.5&&st<10.5?mix(vec3(gg),grv,.35)*vec3(1.5,1.42,1.32):grv*1.12)*(.72+.45*n3.r)*(.82+.36*n2.r);
      #ifndef WINTER
      if(!paved){ float rut=1.-smoothstep(.25,.75,abs(al-1.25+.25*(n2.r-.5))); c=grv*(st>11.5?vec3(.55,.5,.46):vec3(1.))*(1.-rut*.28); nm=(texture2D(tSN,wp.xz*.29).xyz*2.-1.)*vec3(1.3,1.3,1.); nm.x+=.5*(smoothstep(.2,.8,al)-smoothstep(1.7,2.3,al))*sign(lat)*(1.-far); rRgh=st>11.5?.55:.97; float ed=smoothstep(hw-1.4,hw+.6,al+n2.r*1.2-.6); c=mix(c,grv*vec3(.62,.72,.4),ed*.55); if(st>11.5){ vec3 mc2; vec2 mg; float mr,mw; vec2 sd=vec2(dFdx(al),dFdy(al)); vec2 jx=dFdx(wp.xz),jy=dFdy(wp.xz); float dt=jx.x*jy.y-jx.y*jy.x; sd=abs(dt)>1e-9?vec2(sd.x*jy.y-sd.y*jx.y,sd.y*jx.x-sd.x*jy.x)/dt:vec2(0.); if(dot(sd,sd)>1.)sd=normalize(sd); mudAt(wp.xz,al,s,sd,n2.r+.036*al,normalize(vWN).y,far,mc2,mg,mr,mw); mc2*=clamp(.62+1.15*gg,.7,1.5); float k=1.-smoothstep(hw+.1,hw+1.1,al+n2.r*2.4-1.2)*.75; c=mix(c,mc2,k); nm=mix(nm,vec3(-mg*1.25,1.),k); rRgh=mix(rRgh,mr,k); mudW=mw*k; } }
      else
      #endif
      { c=mix(c,grv*.8,dst*(.45+.55*smoothstep(.35,.65,n3.r))*(1.-shoulder)); c=mix(c,grv,shoulder); rRgh=mix(rRgh,.97,shoulder); nm.xy*=mix(.55,1.4,shoulder); }
      nm.xy*=1.-.8*far;
      // snow cover
      #ifdef WINTER
      float uS=max(0.,uSnow-.62)*1.5;
      #else
      #define uS uSnow
      #endif
      float sn=clamp(uS*1.5-.35+(n2.r-.5)*.9+smoothstep(hw*.6,hw+1.,al)*.7*uS-.95*uS*(1.-smoothstep(.16,.42,abs(abs(al-hw*.42)-.78)+(n1.r-.5)*.3))*(.75+.5*n1.a),0.,1.)*step(.01,uS); c=mix(c,vec3(.78,.83,.92)*(.84+.3*n1.r*n2.r+.08*n3.r),sn*.9); nm.xy=mix(nm.xy,(n1.ra-.5)*.9*(1.-far),sn*.7); rRgh=mix(rRgh,.6,sn);
      float icy=0.;
      #ifdef WINTER
      { sDep=vFogDepth; sEye=vFogW-cameraPosition; vec3 sc; vec2 sg; float sr; snowAt(wp.xz,.55,far,sc,sg,sr); float bank=smoothstep(hw-.55,hw+.30,al+n2.r*.7-.35+(n3.r-.5)*.3); float grit=smoothstep(.50,.72,n3.g*.6+n2.b*.4)*(1.-far*.6);
        if(st>14.5){ /* ice road: swept clear, scraped, frosted at the edges */ iceAt(wp.xz,far,smoothstep(.60,.72,n2.r+.5*smoothstep(hw-2.,hw,al)-.1)*.9,c,sg,rRgh); float scr=smoothstep(.02,.0,abs(nz(vec2(lat*.21,s*.017)).g-.5))+smoothstep(.02,.0,abs(nz(vec2(lat*.33+.4,s*.023)).r-.5)); c+=scr*.05*(1.-far); nm.xy=-sg/.8; icy=1.-smoothstep(.12,.4,rRgh); bank=smoothstep(hw-.2,hw+.9,al+n2.r); }
        else if(st>12.5){ /* packed snow: grey and hard, polished where wheels run, with grit in it */ float tl=st>13.5?abs(al-.86):abs(abs(al-hw*.46)-.80); float tr=(1.-smoothstep(.16,.52,tl+(n2.r-.5)*.22))*(vQ.y>1.5?.4:1.); float tread=nz(vec2(lat*1.9,s*.55)).b, cl=nz(wp.xz*.9).g;
          vec3 pk=mix(sc*vec3(.90,.93,.97),vec3(.44,.485,.555)*(.80+.34*n3.r),.45+.5*tr); pk*=.90+.16*tread-.10*tr*n2.a; pk=mix(pk,vec3(.22,.19,.16)*(.7+.6*n3.b),grit*(st>13.5?.16:.30)*(.4+.6*(1.-tr))); c=pk; nm.xy=-sg*mix(.75,.25,tr)/.8+vec2(cl-.5,tread-.5)*.28*(1.-far)*(1.-tr*.6); float ed=smoothstep(.10,.34,tl)-smoothstep(.34,.62,tl); nm.x+=ed*sign(lat)*.12*(1.-far); rRgh=mix(.80,.50,tr); }
        float ik=st>14.5?0.:blackK(wp.xz)*step(vQ.y,.5)*(st>13.5?0.:1.)*(1.-smoothstep(hw-.2,hw+.1,al)); if(ik>.01){ vec3 ci; vec2 ig; float ir; iceAt(wp.xz,far,0.,ci,ig,ir); c=mix(c,mix(c*.45,ci*1.5,.65),ik*.92); nm.xy=mix(nm.xy,-ig,ik); rRgh=mix(rRgh,min(ir,.14),ik); icy=max(icy,ik); }
        /* ploughed bank: clean snow on top, thrown grit and grey crust low down on the road side */ vec3 bk=sc*(.93+.10*n3.r); bk=mix(bk,vec3(.36,.33,.30),(st>14.5?0.:.62)*smoothstep(1.5,.1,al-hw+n3.b*.9)*smoothstep(.38,.62,n3.r*.5+n2.g*.5)); vec2 lump=(nz(wp.xz*.55).rg-.5)*.9; c=mix(c,bk,bank); nm.xy=mix(nm.xy,-sg/.8+lump*(1.-far),bank); rRgh=mix(rRgh,.85,bank); icy*=1.-bank; rutAt(wp.xz,c,nm.xy,rRgh); }
      #endif
      // wetness: puddles fill low spots
      float pud=smoothstep(.605,.665,n1.a*.55+n2.a*.45+.18*(uWet-.5)+.05*smoothstep(hw*.7,hw,al))*(1.-shoulder)*(paved?1.:.7); float film=uWet*(1.-sn)*(vQ.y>2.5?0.:1.); float w=film*mix(paved?.30:.12,1.,pud); if(st>11.5&&!paved){ w=max(w*.4,mudW); film*=.35; } w=max(w,icy*.62); 
      c*=mix(1.,mix(.60,.42,pud),film*(1.-.35*mk)); nm.xy*=1.-film*mix(.62,.97,pud); rRgh=mix(rRgh,mix(paved?.34:.6,.04,pud),film*(1.-shoulder*.6)); /* damp: .34, puddle: .04 */
      if(uRain>.02) nm.xy+=rings(wp.xz)*.42*uRain*pud*(1.-far);
      rNrm=normalize(normalize(vWN)+vec3(nm.x,0.,nm.y)*.8); float ndv=max(0.,dot(normalize(cameraPosition-wp),normalize(mix(normalize(vWN),rNrm,.5)))); rRefl=clamp((.03+.97*pow(max(0.,1.-ndv),3.4))*w*1.12,0.,.92)*(1.-shoulder*.8);
      // street-light pools (lamps repeat every 37.5 m)
      if(uNight>.01&&vQ.y<2.5){ float lp=(st<2.5||vQ.z>5.)?1.:0.; if(lp>.5){ float ds=mod(s,37.5)-18.75, dl=al-(hw-1.8); float I=1./pow(1.+(ds*ds*.8+dl*dl)*.021,2.); totalEmissiveRadiance+=c*uLampCol*I*uNight*2.6; } }
      if(uNight>.01&&st>8.5&&st<9.5){ float j=floor(s/48.),ds=mod(s,48.)-24.,dl=lat*(mod(j,2.)*2.-1.)-10.5; totalEmissiveRadiance+=c*uLampCol*uNight*4.2/pow(1.+(ds*ds*.55+dl*dl)*.0105,2.); }
      if(vQ.y>2.5) totalEmissiveRadiance+=c*vec3(1.,.8,.55)*(.65+.7*(1.-smoothstep(0.,6.,abs(mod(s,12.)-6.))));
      // street lamps on wet asphalt: long soft streaks on the damp parts, clean lights in the puddles
      if(uNight>.01&&film>.05&&far<.98){ vec3 V=normalize(cameraPosition-wp); for(int i=0;i<4;i++){ vec3 d=uLamps[i].xyz-wp; float r2=dot(d,d); vec3 H=normalize(d/sqrt(r2+.01)+V); float nh=max(dot(rNrm,H),0.); totalEmissiveRadiance+=uLampCol*uLamps[i].w*film*(1.-far)*(pow(nh,90.)*.22*(1.-pud)+pow(nh,1400.)*3.*pud)/(1.+r2*.004); } }
      diffuseColor.rgb=c;`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor=rRgh;'], ['#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(rNrm,0.)).xyz);'],
    ['#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,1.-rRefl);']] }); if (winter) m.defines = { ...m.defines, WINTER: 1 }; return m;
}
/** Build all road meshes, junctions, rails, bridges and tunnels */
export function buildRoads(L, col, matStruct) {
  const group = new THREE.Group(), mat = roadMaterial(L.winter), EX = { aR: 4, aQ: 3 }; const conc = new Map();
  const cell = (x, z) => { const k = Math.floor(x / 400) + ',' + Math.floor(z / 400); let g = conc.get(k); if (!g) conc.set(k, g = new Geo({ aB: 4 })); return g; };
  const add = (g) => { if (g.empty) return; const m = new THREE.Mesh(g.build(), mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -1; group.add(m); m.userData.road = 1; };
  const STEEL = [.62, .64, .66], CON = [.62, .61, .58], MET = [2, 6, 0, 0], PLAIN = [0, 7, 0, 0];
  for (const e of L.edges) {
    if (e.track || e.type === 'strip') continue; /* drawn by circuit.js and strip.js */ const S = e.S, T = e.T, hw = T.hw, n = S.length; let g = new Geo(EX), acc = 0; const jA = e.a.junction, jB = e.b.junction; const rA = e.city ? 0 : Math.max(...e.a.edges.map(q => q.T.hw)) * 0.75, rB = e.city ? 0 : Math.max(...e.b.edges.map(q => q.T.hw)) * 0.75;
    const fr = i => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
    const cut0 = e.city ? (e.a.x === e.b.x ? e.city.hwZ(e.city.zs.indexOf(e.a.z)) : e.city.hwX(e.city.xs.indexOf(e.a.x))) : 0, cut1 = e.city ? (e.a.x === e.b.x ? e.city.hwZ(e.city.zs.indexOf(e.b.z)) : e.city.hwX(e.city.xs.indexOf(e.b.x))) : 0;
    let base = -1; const rows = [], H4 = s => T.bank ? [s.bp || 0, s.bm || 0] : 0;
    const BP = T.bank ? [-hw * .5, 0, hw * .5] : 0; const row = (x, y, z, dx, dz, s, k, up, h) => { const nd = Math.min(jA ? s - cut0 : 1e3, jB ? e.len - s - cut1 : 1e3); const half = s < e.len / 2 ? 1 : -1; g.at.aQ = [T.st, k === 2 ? 3 : (e.city ? 1 : 0), e.city ? half : (T.lamps ? 6 : 0)]; const br = k > 0; const nx = -dz, nz = dx; const P = e.city ? [[-hw - CE[0], CE[1]], [-hw, 0], [0, 0], [hw, 0], [hw + CE[0], CE[1]]] : h && !br ? [...BANK.map(([d, q]) => [-hw - d, bankY(d, h[1])]).reverse(), [-hw, 0], ...BP.map(l => [l, 0]), [hw, 0], ...BANK.map(([d]) => [hw + d, bankY(d, h[0])])] : br ? [[-hw - 1, 0], [-hw * .5, 0], [0, 0], [hw * .5, 0], [hw + 1, 0]] : [[-hw - RE[1][0], RE[1][1]], [-hw - RE[0][0], RE[0][1]], [-hw * .5, 0], [0, 0], [hw * .5, 0], [hw + RE[0][0], RE[0][1]], [hw + RE[1][0], RE[1][1]]]; const b = g.v; for (const [l, dy] of P) { g.at.aR = [l, s, nd, hw]; let ux = up[0], uy = up[1], uz = up[2]; if (h && !br && Math.abs(l) >= hw) { /* the bank's own slope, for the light on it */ const d = Math.abs(l) - hw, q = l > 0 ? h[0] : h[1], sl = (bankY(Math.min(4, d + .5), q) - bankY(Math.max(0, d - .5), q)) / (Math.min(4, d + .5) - Math.max(0, d - .5)) * Math.sign(l); ux -= nx * sl; uz -= nz * sl; const m = Math.hypot(ux, uy, uz); ux /= m; uy /= m; uz /= m; } g.vert(x + nx * l, y + dy, z + nz * l, ux, uy, uz, 0, 0); } if (base >= 0 && rows.n === P.length) for (let q = 0; q < P.length - 1; q++) g.i.push(base + q, base + q + 1, b + q + 1, base + q, b + q + 1, b + q); base = b; rows.n = P.length; rows.k = k; };
    if (e.city) { const [dx, dz] = fr(0), L0 = e.len; for (let q = 0; q <= 6; q++) { const s = lerp(cut0, L0 - cut1, q / 6); row(e.a.x + dx * s, e.a.y, e.a.z + dz * s, dx, dz, s, 0, [0, 1, 0]); } add(g); continue; }
    for (let i = 0; i < n; i++) {
      const s = S[i], [dx, dz] = fr(i), a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], gr = (b.y - a.y) / (Math.hypot(b.x - a.x, b.z - a.z) || 1), ul = Math.hypot(gr, 1); const up = [-dx * gr / ul, 1 / ul, -dz * gr / ul]; const k = i < n - 1 ? (s.k && S[i + 1].k ? s.k : 0) : (s.k && S[i - 1].k ? s.k : 0); const kp = i > 0 ? (s.k && S[i - 1].k ? s.k : 0) : k;
      if (i > 0 && kp !== k) { row(s.x, s.y, s.z, dx, dz, s.s, kp, up, H4(s)); base = -1; }
      row(s.x, s.y, s.z, dx, dz, s.s, k, up, H4(s));
      if (g.v > 420) { add(g); g = new Geo(EX); base = -1; row(s.x, s.y, s.z, dx, dz, s.s, k, up, H4(s)); }
      if (i === n - 1) break;
      // structures per segment
      const q = S[i + 1], [ex, ez] = fr(i + 1), c = cell(s.x, s.z), nd = Math.min(s.s, e.len - s.s), segk = s.k && q.k ? s.k : 0; const pt = (p, fx, fz, l, y) => [p.x - fz * l, p.y + y, p.z + fx * l]; const cur = Math.abs(dx * ez - dz * ex);
      const clearA = nd > Math.max(rA, rB) + 10; /* a barrier along this piece, l to the side: not where another road joins or crosses at the same height */ const free = l => { for (let u = 0; u <= 1; u += .25) { const x = lerp(s.x - dz * l, q.x - ez * l, u), z = lerp(s.z + dx * l, q.z + ex * l, u); if (L.onOther(x, z, lerp(s.y, q.y, u), e)) return false; } return true; };
      if (segk === 1) { c.at.aB = PLAIN; c.col = CON; const W = hw + 1; for (const sd of [-1, 1]) { const clr = clearA && free(sd * W), o = sd * W, o2 = sd * (W + .35), y0 = clr ? .95 : 0.02; const A = pt(s, dx, dz, o, 0), B = pt(q, ex, ez, o, 0), A1 = pt(s, dx, dz, o, y0), B1 = pt(q, ex, ez, o, y0), A2 = pt(s, dx, dz, o2, y0), B2 = pt(q, ex, ez, o2, y0), A3 = pt(s, dx, dz, o2, -1.3), B3 = pt(q, ex, ez, o2, -1.3); if (sd < 0) { c.quad(A, B, B1, A1); c.quad(A1, B1, B2, A2); c.quad(A2, B2, B3, A3); } else { c.quad(B, A, A1, B1); c.quad(B1, A1, A2, B2); c.quad(B2, A2, A3, B3); } if (clr) { c.at.aB = MET; c.col = STEEL; c.beam([A1[0], A1[1] + .35, A1[2]], [B1[0], B1[1] + .35, B1[2]], .05); c.at.aB = PLAIN; c.col = CON; } if (clr) col.wall(A[0], A[2], B[0], B[2], s.y - 1.2, s.y + 1.2); }
        c.quad(pt(s, dx, dz, W + .35, -1.3), pt(q, ex, ez, W + .35, -1.3), pt(q, ex, ez, -W - .35, -1.3), pt(s, dx, dz, -W - .35, -1.3));
        const gy = L.terrain(s.x, s.z); if (i % 6 === 3 && s.y - gy > 3.4) { L.road(s.x, s.z, gy + .5, L._q || (L._q = {}), 2); const nearRd = L._q.seg && L._q.seg.e !== e; const blk = L.block(s.x, s.z); if (!nearRd) { const h = s.y - gy - 1.2; const a2 = Math.atan2(-dz, dx); c.box(s.x, s.y - 2.6, s.z, 1.1, 1.4, hw * .95, a2); c.box(s.x, gy - 2, s.z, .9, h + .8, hw > 7 ? 2.6 : 1.7, a2, false); if (h < 40) col.box(s.x, s.z, 1, 2.6, a2, gy - 2, s.y - 1); } } }
      else if (segk === 2) { c.at.aB = [0, 7, 1, 0]; c.col = [.6, .58, .53]; const R = hw + 1.6, N2 = 9; for (let w = 0; w < N2; w++) { const t0 = w / N2 * Math.PI, t1 = (w + 1) / N2 * Math.PI, f = t => [Math.cos(t) * R, Math.pow(Math.sin(t), .75) * 7.2 - .1]; const [l0, y0] = f(t0), [l1, y1] = f(t1); c.quad(pt(s, dx, dz, l0, y0), pt(s, dx, dz, l1, y1), pt(q, ex, ez, l1, y1), pt(q, ex, ez, l0, y0), [w * 2, s.s, w * 2 + 2, s.s + 6]); c.quad(pt(q, ex, ez, l0 * 1.08, y0 * 1.08), pt(q, ex, ez, l1 * 1.08, y1 * 1.08), pt(s, dx, dz, l1 * 1.08, y1 * 1.08), pt(s, dx, dz, l0 * 1.08, y0 * 1.08)); }
        c.at.aB = [0, 9, 3.2, 0]; c.col = [1, .82, .58]; if (i % 2 === 0) for (const sd of [-1, 1]) { const f = pt(s, dx, dz, sd * hw * .55, 6.25), a2 = Math.atan2(-dz, dx); c.box(f[0], f[1], f[2], 1.6, .12, .22, a2, false, true); }
        c.at.aB = PLAIN; c.col = [.45, .44, .42]; for (const sd of [-1, 1]) { const A = pt(s, dx, dz, sd * (hw + .7), -.1), B = pt(q, ex, ez, sd * (hw + .7), -.1); if (free(sd * (hw + .7))) col.wall(A[0], A[2], B[0], B[2], s.y - 2, s.y + 5); }
        // portals
        for (const [p, on, d, fx, fz] of [[s, !i || !S[i - 1].k || S[i - 1].k !== 2, -1, dx, dz], [q, i + 2 >= n || S[i + 2].k !== 2, 1, ex, ez]]) if (on) { c.at.aB = [0, 7, 0, 0]; c.col = [.66, .64, .6]; const f = (l, y, o) => [p.x - fz * l + fx * o * d, p.y + y, p.z + fx * l + fz * o * d]; const Rr = R, top = 13, wing = sd => { for (let l = R + .6; l < R + 11.5; l += 1.5) if (L.onOther(p.x - fz * l * sd, p.z + fx * l * sd, p.y, e, 1)) return Math.max(R + .4, l - 1.5); return R + 11; }, outL = wing(-1), outR = wing(1), out = Math.max(outL, outR); const pts = []; for (let w = 0; w <= 10; w++) { const t = w / 10 * Math.PI; pts.push([Math.cos(t) * Rr, Math.pow(Math.sin(t), .75) * 7.2]); } for (let w = 0; w < 10; w++) { const [a0, b0] = pts[w], [a1, b1] = pts[w + 1]; const oa = x => clamp(x * 1.9, -outL, outR); const A = f(a0, b0, .6), B = f(a1, b1, .6), Ct = f(oa(a1), top, .6), Dd = f(oa(a0), top, .6); d > 0 ? c.quad(A, B, Ct, Dd) : c.quad(B, A, Dd, Ct); c.quad(...(d > 0 ? [A, f(a0, b0, -2), f(a1, b1, -2), B] : [B, f(a1, b1, -2), f(a0, b0, -2), A])); } for (const sd of [-1, 1]) { const out = sd < 0 ? outL : outR, A = f(sd * Rr, -3, .6), B = f(sd * out, -3, .6), Ct = f(sd * out, top, .6), Dd = f(sd * Rr, top, .6); col.wall(A[0], A[2], B[0], B[2], p.y - 3, p.y + 13); (sd * d > 0) ? c.quad(B, A, Dd, Ct) : c.quad(A, B, Ct, Dd); } const a2 = Math.atan2(-fz, fx), m = f(0, 9.4, .9), mid = (outR - outL) / 2; c.at.aB = [0, 9, .9, 0]; c.col = [.9, .5, .16]; c.box(m[0], m[1], m[2], .15, .5, 3.2, a2); c.at.aB = [0, 7, 0, 0]; c.col = [.5, .49, .46]; const m2 = f(mid, 12.6, .8); c.box(m2[0], m2[1], m2[2], .9, .9, (outL + outR) / 2 + .4, a2); } }
      else if (T.rail && clearA) { // guard rail on the drop side / outside of bends
        for (const sd of [-1, 1]) { const o = sd * (hw + 1.05), P0 = pt(s, dx, dz, o, 0), P1 = pt(q, ex, ez, o, 0); const f = L.terrain(s.x - dz * sd * (hw + 14), s.z + dx * sd * (hw + 14)); const f2 = L.terrain(q.x - ez * sd * (hw + 14), q.z + ex * sd * (hw + 14)); const outer = (dx * ez - dz * ex) * -sd > .06; if (!free(o)) continue; if (!(s.y - f > 2.6 || s.y - f2 > 2.6 || outer || T.st === 3 && (i >> 4) % 3 !== 2)) continue; c.at.aB = MET; c.col = STEEL; const y0 = .42, y1 = .74; const A = [P0[0], P0[1] + y0, P0[2]], B = [P1[0], P1[1] + y0, P1[2]], C1 = [P1[0], P1[1] + y1, P1[2]], D1 = [P0[0], P0[1] + y1, P0[2]]; { const W = [[.42, 0], [.49, .085], [.545, .085], [.58, .02], [.615, .085], [.67, .085], [.74, 0]]; for (let w = 0; w < 6; w++) { const [ya, ia] = W[w], [yb, ib] = W[w + 1], a0 = pt(s, dx, dz, o - sd * ia, ya), b0 = pt(q, ex, ez, o - sd * ia, ya), a1 = pt(s, dx, dz, o - sd * ib, yb), b1 = pt(q, ex, ez, o - sd * ib, yb); if (sd < 0) c.quad(a0, b0, b1, a1); else c.quad(b0, a0, a1, b1); } } if (sd < 0) c.quad(B, A, D1, C1); else c.quad(A, B, C1, D1); c.box(P0[0], P0[1] - .6, P0[2], .06, 1.25, .06, 0, false); col.wall(P0[0], P0[2], P1[0], P1[2], s.y - 1.5, s.y + 1.1, 1); } }
    }
    add(g);
  }
  // junction patches
  let jg = new Geo(EX); const flush = () => { add(jg); jg = new Geo(EX); };
  for (const nd of L.nodes) { if (!nd.edges.length || nd.edges[0].track || nd.edges[0].type === 'strip') continue; const paved = nd.edges.some(e => !e.T.surf);
    if (nd.city) { const g = nd.city, i = g.xs.indexOf(nd.x), j = g.zs.indexOf(nd.z), a = g.hwX(i), b = g.hwZ(j); jg.at.aQ = [1, 2, 0]; const ox = i === 0 ? -1 : i === g.xs.length - 1 ? 1 : 0, oz = j === 0 ? -1 : j === g.zs.length - 1 ? 1 : 0, out = (sx, sz, m) => [sx * 3, ox ? (sx === ox ? -m : 2 * a + m) : 99, oz ? (sz === oz ? -m : 2 * b + m) : 99, 60]; const P = (sx, sz) => { jg.at.aR = out(sx, sz, 0); return jg.vert(nd.x + sx * a, nd.y + .004, nd.z + sz * b, 0, 1, 0); }; const k = P(-1, -1); P(-1, 1); P(1, 1); P(1, -1); jg.i.push(k, k + 1, k + 2, k, k + 2, k + 3); const O = (sx, sz) => { jg.at.aR = out(sx, sz, CE[0]); return jg.vert(nd.x + sx * (a + CE[0]), nd.y + CE[1], nd.z + sz * (b + CE[0]), 0, 1, 0); }; const o = O(-1, -1); O(-1, 1); O(1, 1); O(1, -1); for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; jg.i.push(k + q, o + q, o + n, k + q, o + n, k + n); } }
    else if (nd.junction || nd.edges.length === 1) { const R = Math.max(...nd.edges.map(e => e.T.hw)) * 1.03 + .4, st = paved ? 4 : nd.edges[0].T.st; jg.at.aQ = [st, 2, 0]; jg.at.aR = [0, 0, 0, R - 1.6]; const c = jg.vert(nd.x, nd.y + .035, nd.z, 0, 1, 0), M = 22; for (let q = 0; q <= M; q++) { const t = q / M * 6.28318; let y = nd.y + .02; jg.at.aR = [R, 0, 0, R - 1.6]; jg.vert(nd.x + Math.cos(t) * R, y - .03, nd.z + Math.sin(t) * R, 0, 1, 0); } for (let q = 0; q < M; q++) jg.i.push(c, c + 2 + q, c + 1 + q); }
    if (jg.v > 500) flush(); }
  flush();
  for (const g of conc.values()) if (!g.empty) { const m = new THREE.Mesh(g.build(), matStruct); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  joinMeshes(group, 560, 30000); group.userData.mat = mat; return group;
}
