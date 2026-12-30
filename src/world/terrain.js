import * as THREE from 'three';
import { G, patch, NOISE_GLSL, sstep, clamp, fbm } from '../core/shared.js';
import { TX } from '../core/textures.js'; import { RIP_GLSL, MUD_GLSL } from './wake.js'; import { SNOW_GLSL } from './snow.js';
import { CS, NC, CELL, HALF, N, SURF } from './layout.js';
/** mean brightness of each map's rock photo, as shader text */
export const rockL = id => ({ shinkawa: '.221', redmesa: '.228', solara: '.39', ironspine: '.39' })[id] || '.294';
/** the four chunks of a quarter tile, counted from its first */ const QD = [0, 1, 4, 5];
export class Terrain {
  constructor(L, def) {
    this.L = L; this.def = def; this.group = new THREE.Group(); this.chunks = new Map(); this.sup = [];
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), 'terrain', {
      uniforms: { tG: { value: TX.grass }, tGN: { value: TX.grassN }, tG2: { value: TX.grass2 }, tR: { value: TX.rock }, tRN: { value: TX.rockN }, tS: { value: TX.sand }, tD: { value: TX.dirt }, tDN: { value: TX.dirtN }, tSW: { value: TX.snow } },
      vPars: 'attribute vec4 aSp; varying vec4 vSp; varying vec3 vWN;', vrep: [['#include <begin_vertex>', '#include <begin_vertex>\nvSp=aSp; vWN=normal;']],
      fPars: def.winter ? NOISE_GLSL + 'varying vec4 vSp; varying vec3 vWN; uniform sampler2D tR,tRN; uniform float uWet,uSnow,uTime,uIce; float tRgh,bogR=0.,bogK=0.,tRefl=0.; vec3 tNrm;' + SNOW_GLSL : NOISE_GLSL + 'varying vec4 vSp; varying vec3 vWN; uniform sampler2D tG,tGN,tG2,tR,tRN,tS,tD,tDN,tSW; uniform float uWet,uSnow,uTime; float tRgh,bogR=0.,bogK=0.; vec3 tNrm;' + RIP_GLSL + MUD_GLSL,
      rep: [['#include <map_fragment>', `
        vec3 wp=vFogW; vec3 wn=normalize(vWN); vec4 n1=nz(wp.xz*.0021), n2=nz(wp.xz*.031), n3=nz(wp.xz*.0093+.37); float far=smoothstep(45.,320.,vFogDepth), mid=smoothstep(14.,90.,vFogDepth);
        vec2 w2=vec2(wp.x*.8-wp.z*.6,wp.x*.6+wp.z*.8);
        #ifndef WINTER
        vec3 gA=texture2D(tG,wp.xz*.235).rgb, gB=texture2D(tG,w2*.049).rgb; vec3 g=mix(gA,gB,.25+.55*mid); vec3 h2=mix(texture2D(tG2,w2*.21).rgb,texture2D(tG2,wp.xz*.043).rgb,.25+.55*mid);
        float gl=dot(g,vec3(.33)); float wB=smoothstep(.42,.62,n3.r*.55+n2.g*.3+n1.b*.2+(.12-gl)*.5+GMIX); g=mix(g,h2,wB); g*=(.66+.68*n1.r)*mix(vec3(1.),vec3(1.12,1.,.8),smoothstep(.45,.72,n1.g))*mix(1.,.82+.36*n3.b,far);
        #endif
        vec3 bw=pow(abs(wn),vec3(5.)); bw/=bw.x+bw.y+bw.z; vec3 rk=vec3(.24); vec3 rn=vec3(0.); if(vSp.x>.04){
          float ks=.082, kb=.0193; vec3 a=texture2D(tR,wp.zy*ks).rgb,b=texture2D(tR,wp.xy*ks).rgb,A=texture2D(tR,wp.zy*kb+.3).rgb,B=texture2D(tR,wp.xy*kb+.3).rgb; float xz=bw.x/(bw.x+bw.z+1e-4);
          vec3 sm=mix(b,a,xz), bg=mix(B,A,xz); rk=mix(sm,bg,.3+.55*mid); vec3 na=texture2D(tRN,wp.zy*ks).xyz*2.-1., nb=texture2D(tRN,wp.xy*ks).xyz*2.-1., NA=texture2D(tRN,wp.zy*kb+.3).xyz*2.-1., NB=texture2D(tRN,wp.xy*kb+.3).xyz*2.-1.; na=mix(na,NA,.35+.55*mid); nb=mix(nb,NB,.35+.55*mid); rn=mix(vec3(nb.x,nb.y,0.),vec3(0.,na.y,na.x),xz); if(bw.y>.5){ vec3 nt=texture2D(tRN,wp.xz*ks).xyz*2.-1.; vec3 t=mix(texture2D(tR,wp.xz*ks).rgb,texture2D(tR,w2*kb+.6).rgb,.35+.4*mid); float k=smoothstep(.5,.85,bw.y); rk=mix(rk,t,k); rn=mix(rn,vec3(nt.x,0.,nt.y),k);} }
        { float fk=smoothstep(160.,700.,vFogDepth);
          if(vSp.x>.04){ float nr=1.-smoothstep(4.,26.,vFogDepth); if(nr>.01){ /* grain and small cracks within a few car lengths */ vec3 u=bw.y>.5?vec3(wp.xz*.43,0.):bw.x>bw.z?vec3(wp.zy*.43,0.):vec3(wp.xy*.43,0.); float dl=dot(texture2D(tR,u.xy).rgb,vec3(.33))/ROCKL; rk*=mix(1.,clamp(.45+.55*dl,.55,1.5),nr*.8); vec3 dn=texture2D(tRN,u.xy).xyz*2.-1.; rn+=(bw.y>.5?vec3(dn.x,0.,dn.y):bw.x>bw.z?vec3(0.,dn.y,dn.x):vec3(dn.x,dn.y,0.))*nr*.45; }
            /* real rock is one colour with shading in it, not black and white: squeeze the photo's contrast, more so with distance */
            float l=dot(rk,vec3(.33))/ROCKL; rk*=pow(max(l,.02),-mix(.42,.6,mid)); }
          if(fk>.01&&vSp.x>.04){ vec3 H=mix(texture2D(tR,wp.xy*.0052).rgb,texture2D(tR,wp.zy*.0052).rgb,bw.x/(bw.x+bw.z+1e-4)); rk=mix(rk,mix(vec3(dot(H,vec3(.33)))*vec3(1.02,1.,.97),H,.5)*(.7+.6*n2.r),fk*.85); } } rk*=.78+.5*n1.g;
        #if !defined(CRAG) && !defined(STRATA)
        if(vSp.x>.04){ float bed=nz(vec2(wp.y*.034+n2.r*.16+n1.r*.5,n1.b*.3+.2)).r; rk*=mix(vec3(.80,.79,.80),vec3(1.12,1.07,.98),smoothstep(.36,.62,bed)); rk*=mix(vec3(1.),vec3(1.1,.93,.76),smoothstep(.55,.72,n3.g)*.55); /* rust */
          float lic=smoothstep(.52,.7,n2.b*.6+n3.r*.4+wn.y*.14)*smoothstep(.1,.6,wn.y); rk=mix(rk,rk*vec3(.84,.93,.64),lic*.55); /* moss where water sits */ }
        #endif
        #ifdef CRAG
        { float ly=nz(vec2(wp.y*.055+n2.r*.10,n1.g*.2+.7)).r, cr=nz(wp.xz*.012+wp.y*.01).g; rk*=mix(vec3(.60,.43,.31),vec3(.86,.70,.54),smoothstep(.36,.62,ly))*(.74+.5*cr); rk*=mix(1.,.55,smoothstep(.50,.30,n2.g)*.6); }
        #endif
        #ifdef STRATA
        float st=nz(vec2(wp.y*.021+n1.r*.12,.3)).r; rk*=mix(vec3(.78,.7,.66),vec3(1.24,1.12,1.),smoothstep(.34,.62,st)); 
        #endif
        #ifdef WINTER
        sDep=vFogDepth; sEye=vFogW-cameraPosition; { /* rock only where the snow cannot lie, everything else is powder; the lake is ice wherever the ground is at its level, which is also how the wheels know */
          float rl=(dot(rk,vec3(.33))-.24)*.5*(1.-mid), hold=wn.y+(n2.r-.5)*.22+(n3.g-.5)*.10-rl*.5; float wR=(1.-smoothstep(.66,.78,hold))*(1.-smoothstep(.80,.9,wn.y)); wR*=1.-.55*smoothstep(.52,.62,n2.g)*far;
          vec3 c; vec2 sg; float sr; float ic=1.-smoothstep(.05,.075,wp.y-uIce); if(ic<.999){ snowAt(wp.xz,smoothstep(.86,.98,wn.y),max(mid*.75,far),c,sg,sr); }
          if(ic>.001){ vec3 ci; vec2 ig; float ir; float dr=driftK(wp.xz); iceAt(wp.xz,mid,dr,ci,ig,ir); c=mix(c,ci,ic); sg=mix(sg,ig,ic); sr=mix(sr,ir,ic); float nv=max(0.,dot(normalize(cameraPosition-wp),wn)); tRefl=ic*(1.-dr)*clamp(.05+.95*pow(max(0.,1.-nv),4.),0.,.72)*(1.-smoothstep(.12,.3,ir)*.6); }
          rutAt(wp.xz,c,sg,sr); c*=mix(1.,.86+.14*n2.r+.10*(n1.g-.5),1.-ic);
          rk=mix(rk,vec3(dot(rk,vec3(.33))),.68)*vec3(.70,.74,.82); vec3 pn=mix(vec3(-sg.x,0.,-sg.y),rn*1.15,wR); tNrm=normalize(wn+pn); c=mix(c,rk,wR); tRgh=mix(sr,.92,wR); diffuseColor.rgb=c; }
        #else
        vec3 sd=mix(texture2D(tS,wp.xz*.14).rgb,texture2D(tS,w2*.031).rgb,.3+.5*mid)*(.82+.36*n1.r);
        #ifdef STRATA
        sd*=mix(vec3(1.05,.84,.68),vec3(1.05,.64,.44),smoothstep(.02,.3,vSp.x+n2.r*.12));
        #endif
        #ifdef CRAG
        sd*=vec3(.74,.58,.44); g*=vec3(.82,.74,.6);
        #endif
        vec3 dA=texture2D(tD,wp.xz*.26).rgb; vec3 dt=mix(dA,texture2D(tD,w2*.06).rgb,.2+.6*mid)*(.74+.5*n2.r);
        float e=(n2.r-.5)*.55+(n2.b-.5)*.25; float hgt=(dot(dA,vec3(.33))-.14)*1.1*(1.-mid); float rl=(dot(rk,vec3(.33))-.24)*.6*(1.-mid);
        float wR=smoothstep(.36,.58,vSp.x+e+rl), wS=smoothstep(.38,.62,vSp.y+e*.8), wD=smoothstep(.36,.62,vSp.z+e+hgt), wN=smoothstep(.4,.6,vSp.w+e*.6)*smoothstep(.5,.74,wn.y+n2.r*.08);
        vec3 c=mix(g,sd,wS); c=mix(c,dt,wD); c=mix(c,rk,wR); 
        float us=clamp(uSnow*1.4-(1.-wn.y)*1.6+e,0.,1.); wN=max(wN,us*(1.-wR*.6)); vec3 sw=vec3(.8); if(wN>.002)sw=mix(texture2D(tSW,wp.xz*.13).rgb,texture2D(tSW,w2*.029).rgb,.3+.5*mid); c=mix(c,sw*vec3(.92,.95,1.)*(.86+.18*n2.r),wN);
        vec3 nm=mix(texture2D(tGN,wp.xz*.235).xyz,texture2D(tDN,wp.xz*.26).xyz,max(wS*.6,wD))*2.-1.; nm.xy*=(1.-mid*.8)*(1.-wS*.5); vec3 sn=vec3((sw.r-.8)*.8,0.,(sw.b-.86)*.8);
        vec3 pn=mix(vec3(nm.x,0.,nm.y)*.95,rn*1.15,wR); pn=mix(pn,sn,wN); tNrm=normalize(wn+pn); { /* soft shade in hollows, light on ridges, from the same relief */ float cv=dot(pn,vec3(.35,.2,.3)); c*=mix(1.,1.+cv*.18,wR); } 
        float bog=smoothstep(.68,.80,vSp.z+(n3.r-.5)*.06)*wD*(1.-wR)*(1.-wN); if(bog>.01){ vec3 mc; vec2 mg; float mr,mw; mudAt(wp.xz,-1.,0.,vec2(0.),nz(wp.xz*.06).r+.054,wn.y,mid,mc,mg,mr,mw); c=mix(c,mc,bog); pn=mix(pn,vec3(-mg.x,0.,-mg.y),bog); tNrm=normalize(wn+pn); bogR=mr; bogK=bog; }
        c*=mix(1.,.6,uWet*(1.-wN)); tRgh=mix(mix(.96,.93,wR),.5,uWet*(.4+.6*wD)); tRgh=mix(tRgh,.6,wN); tRgh=mix(tRgh,min(tRgh,bogR),bogK);
        c*=.76+.24*smoothstep(-.1,.45,n2.g+.2); diffuseColor.rgb=c;
        #endif`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor=tRgh;'], ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float dry=mix(.3,1.,clamp(uWet+smoothstep(.75,.6,tRgh),0.,1.)); material.specularColor*=dry; material.specularColorBlended*=dry; material.specularF90=dry*.8; }'], ['#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tNrm,0.)).xyz);'], ...(def.winter ? [['#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,1.-tRefl);']] : [])] });
    this.mat.defines = { ...this.mat.defines, GMIX: ({ shinkawa: '0.', valmera: '-.05', monteverro: '-.05', straight: '-.05', redmesa: '.0', solara: '-.02', blackpine: '.02', ironspine: '.06' })[def.id] || '0.', ROCKL: rockL(def.id) }; if (def.id === 'redmesa') this.mat.defines.STRATA = 1; if (def.offroad) this.mat.defines.CRAG = 1; if (def.winter) this.mat.defines.WINTER = 1; G.uIce.value = def.ice ?? -1e4;
    this.buildSplat(); for (let j = 0; j < NC / 4; j++) for (let i = 0; i < NC / 4; i++) { const m = this.mesh(i * 96, j * 96, 96, 4, 3.2); this.sup.push(m); m.userData = { i, j }; } this.blocks();
    this.idx = {};
  }
  /** the far ground: its 768 m tiles are drawn four at a time. Which of the four show is a matter of the index list, rewritten when a tile gives way to a finer one or comes back */
  blocks() {
    const w = NC / 4; this.blk = []; for (let j = 0; j < w; j += 2) for (let i = 0; i < w; i += 2) { const T = []; for (let b = j; b < Math.min(w, j + 2); b++) for (let a = i; a < Math.min(w, i + 2); a++) T.push(this.sup[b * w + a]);
      const g = new THREE.BufferGeometry(), nv = T.reduce((q, m) => q + m.geometry.attributes.position.count, 0), ni = T.reduce((q, m) => q + m.geometry.index.count, 0); for (const k in T[0].geometry.attributes) { const A = T[0].geometry.attributes[k], O = new A.array.constructor(nv * A.itemSize); let o = 0; for (const m of T) { O.set(m.geometry.attributes[k].array, o); o += m.geometry.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(O, A.itemSize, A.normalized)); }
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(ni), 1)); g.computeBoundingSphere(); let v = 0; for (const m of T) { m.v0 = v; v += m.geometry.attributes.position.count; } const me = new THREE.Mesh(g, this.mat); me.receiveShadow = me.castShadow = false; me.matrixAutoUpdate = false; this.group.add(me); this.blk.push({ me, T, s: -1 }); }
  }
  /** bring the index lists in line with the tiles that should show */
  far() { for (const b of this.blk) { let s = 0; for (let i = 0; i < b.T.length; i++) if (b.T[i].visible) s |= 1 << i; if (s === b.s) continue; b.s = s; b.me.visible = s > 0; const I = b.me.geometry.index, A = I.array; let n = 0; for (const m of b.T) if (m.visible) { const q = m.geometry.index.array; for (let i = 0; i < q.length; i++) A[n + i] = q[i] + m.v0; n += q.length; } b.me.geometry.setDrawRange(0, n); I.needsUpdate = true; } }
  buildSplat() {
    const L = this.L, H = L.H, S = this.splat = new Uint8Array(N * N * 4), NR = this.nrm = new Int8Array(N * N * 3), sl = this.def.snowLine, red = this.def.id === 'redmesa';
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const a = H[k - (i > 0 ? 1 : 0)], b = H[k + (i < N - 1 ? 1 : 0)], c = H[k - (j > 0 ? N : 0)], d = H[k + (j < N - 1 ? N : 0)]; let nx = (a - b) / 16, nz = (c - d) / 16; if (L.walls.length && i > 0 && j > 0 && i < N - 1 && j < N - 1 && i * CELL - HALF > 2300) { /* beside the climbing walls the cliffs are steeper than the grid can follow: a point right next to a drop faces sideways too, or its triangles shine white like teeth */ const h = H[k]; let m = 0, x = 0, z = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const e = h - H[k + v * N + u]; if (Math.abs(e) > m) { m = Math.abs(e); x = u * Math.sign(e); z = v * Math.sign(e); } } if (m > 12 && Math.hypot(nx, nz) < 1.9) { const q = 1.9 / (Math.hypot(x, z) || 1); nx = x * q; nz = z * q; } } const l = 1 / Math.hypot(nx, 1, nz); NR[k * 3] = nx * l * 127; NR[k * 3 + 1] = l * 127; NR[k * 3 + 2] = nz * l * 127;
      const x = i * CELL - HALF, z = j * CELL - HALF, h = H[k], sf = L.surfAt(x, z, h); let sp = 1 - l; if (red && i > 1 && j > 1 && i < N - 2 && j < N - 2) { const m = Math.max(Math.abs(H[k - 2] - h), Math.abs(H[k + 2] - h), Math.abs(H[k - 2 * N] - h), Math.abs(H[k + 2 * N] - h)) / 16; sp = Math.max(sp, (1 - 1 / Math.hypot(m, 1)) * .9); } let rock = this.def.offroad ? sstep(.035, .16, sp) : sstep(0.17, 0.4, sp), sand = sf === SURF.sand ? (this.def.id === 'redmesa' ? sstep(-.02, .26, fbm(x / 210 + 3, z / 210 + 8, 3)) * .95 : 1) : (h < L.water + 2.2 ? sstep(L.water + 3, L.water + 0.5, h) : 0), dirt = sf === SURF.mud ? 0.85 : sf === SURF.gravel ? 0.6 : 0, snow = sstep(sl - 25, sl + 45, h); const rd = L.roadD[k]; if (rd < 7 && !sand) dirt = Math.max(dirt, 0.62 * sstep(7, 1, rd)); if (rock > .5) dirt *= .4; S[k * 4] = rock * 255; S[k * 4 + 1] = sand * 255 * (1 - rock * .3); S[k * 4 + 2] = dirt * 255; S[k * 4 + 3] = snow * 255; }
  }
  mesh(i0, j0, n, step, skirt) {
    const m = n / step + 1, H = this.L.H, V = m * m + m * 4, P = new Float32Array(V * 3), NO = new Int8Array(V * 3), SP = new Uint8Array(V * 4); let o = 0; const ix = [];
    const put = (i, j, dy) => { const k = Math.min(N - 1, j0 + j * step) * N + Math.min(N - 1, i0 + i * step); P[o * 3] = (i0 + i * step) * CELL - HALF; P[o * 3 + 1] = H[k] - dy; P[o * 3 + 2] = (j0 + j * step) * CELL - HALF; for (let q = 0; q < 3; q++) NO[o * 3 + q] = this.nrm[k * 3 + q]; for (let q = 0; q < 4; q++) SP[o * 4 + q] = this.splat[k * 4 + q]; return o++; };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(i, j, 0);
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { if (step === 1 && this.L.hole[(j0 + j) * N + i0 + i]) continue; if (step > 1) { let hole = 0; for (let a = 0; a < step; a++) for (let b = 0; b < step; b++) hole |= this.L.hole[Math.min(N - 1, j0 + j * step + a) * N + Math.min(N - 1, i0 + i * step + b)]; if (hole && step < 4) continue; } const a = j * m + i; ix.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
    const sk = (f, flip) => { const b = o; for (let i = 0; i < m; i++) put(...f(i), skirt); for (let i = 0; i < m - 1; i++) { const [x0, y0] = f(i), [x1, y1] = f(i + 1), a = y0 * m + x0, c = y1 * m + x1; flip ? ix.push(a, c, b + i, c, b + i + 1, b + i) : ix.push(a, b + i, c, c, b + i, b + i + 1); } };
    sk(i => [i, 0], true); sk(i => [i, m - 1], false); sk(i => [0, i], false); sk(i => [m - 1, i], true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NO, 3, true)); g.setAttribute('aSp', new THREE.BufferAttribute(SP, 4, true)); g.setIndex(new THREE.BufferAttribute(V > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); g.computeBoundingSphere();
    const me = new THREE.Mesh(g, this.mat); me.receiveShadow = step < 4; me.castShadow = false; me.matrixAutoUpdate = false; return me;
  }
  /** the car jumped back by one repeat of the land: the pieces already built go with it */
  shift(d) {
    const n = d / 768, w = NC / 4, old = this.sup.map(s => ({ mid: s.userData.mid, ch: s.userData.ch, st: s.userData.st, v: s.visible })), used = new Set(), mv = m => { m.position.z += d; m.updateMatrix(); }, drop = m => { this.group.remove(m); m.geometry.dispose(); };
    for (const s of this.sup) { const u = s.userData, j = u.j - n, q = j >= 0 && j < w ? j * w + u.i : -1, o = old[q]; if (o) used.add(q); u.mid = o?.mid || null; u.ch = o?.ch || null; u.st = o?.st || 0; s.visible = o ? o.v : true; if (u.mid) mv(u.mid); new Set(u.ch?.map(c => c?.m)).forEach(m => m && mv(m)); }
    old.forEach((o, q) => { if (used.has(q)) return; if (o.mid) drop(o.mid); o.ch?.forEach(c => c && drop(c.m)); }); this.far(); this.lz += d;
  }
  /** Stream the ground around the camera, a few builds per call. Land is cut in 768 m tiles: beyond view a coarse one, further than the fine ring one medium mesh, and close by sixteen
   *  chunks, fine near the car. Nothing is recomputed until the camera has moved, unless pieces are still waiting to be built. */
  update(px, pz, view = 1, budget = 2) {
    if (!this.busy && this.lv === view && Math.abs(px - this.lx) < 6 && Math.abs(pz - this.lz) < 6) return 0; this.lx = px; this.lz = pz; this.lv = view;
    const R0 = 300 * view, R1 = 760 * view, S = 768, jobs = this._j || (this._j = []), pool = this._jp || (this._jp = []); let n = 0; const job = (d, s, q, k, lod) => { const o = pool[n] || (pool[n] = {}); o.d = d; o.s = s; o.q = q; o.k = k; o.lod = lod; jobs[n++] = o; };
    for (const s of this.sup) { const u = s.userData, dx = Math.max(0, Math.abs(px - (u.i + .5) * S + HALF) - S / 2), dz = Math.max(0, Math.abs(pz - (u.j + .5) * S + HALF) - S / 2), d = Math.hypot(dx, dz); u.st = d > R1 ? 0 : d < R0 + (u.st === 2 ? 120 : 20) ? 2 : 1;
      if (u.st === 1 && !u.mid) job(d + 150, s, 0, 0, 2); if (u.st !== 2) continue; const C = u.ch ||= Array(16).fill(null);
      for (let q = 0; q < 16; q++) { const ci = u.i * 4 + (q >> 2), cj = u.j * 4 + (q & 3), e = Math.hypot(px - (ci + .5) * CS + HALF, pz - (cj + .5) * CS + HALF), c = C[q], lod = e < R0 || c?.lod === 1 && e < R0 + 60 ? 1 : 2; if (c?.lod !== 3 && (!c || c.lod !== lod)) job(c ? e + 150 : e, s, q, 1, lod); }
      /* a quarter of the tile with nothing fine in it is one mesh instead of four */ for (let h = 0; h < 4; h++) { const q = (h >> 1) * 8 + (h & 1) * 2; let e = 1e9; for (const o of QD) e = Math.min(e, Math.hypot(px - (u.i * 4 + (q + o >> 2) + .5) * CS + HALF, pz - (u.j * 4 + (q + o & 3) + .5) * CS + HALF)); const one = C[q]?.lod === 3; if (!one && e > R0 + 90) { let w = 0; for (let i = 0; i < n; i++) if (!(jobs[i].s === s && jobs[i].k === 1 && QD.includes(jobs[i].q - q))) { const a = jobs[w]; pool[w] = jobs[w] = jobs[i]; pool[i] = jobs[i] = a; w++; } n = w; job(C[q] ? e + 200 : e, s, q, 2, 2); } else if (one && e < R0 + 20) job(e, s, q, 3, 0); } }
    jobs.length = n; if (n > budget) jobs.sort((a, b) => a.d - b.d); const made = Math.min(n, budget); this.busy = n > made; const drop = m => { this.group.remove(m); m.geometry.dispose(); };
    for (let w = 0; w < made; w++) { const o = jobs[w], u = o.s.userData; if (o.k > 1) { const C = u.ch, old = new Set(QD.map(d => C[o.q + d]?.m)); if (o.k === 2) { const c = { m: this.mesh((u.i * 4 + (o.q >> 2)) * 24, (u.j * 4 + (o.q & 3)) * 24, 48, 2, 1.6), lod: 3 }; this.group.add(c.m); for (const d of QD) C[o.q + d] = c; } else for (const d of QD) { const ci = u.i * 4 + (o.q + d >> 2), cj = u.j * 4 + (o.q + d & 3), lod = Math.hypot(px - (ci + .5) * CS + HALF, pz - (cj + .5) * CS + HALF) < R0 ? 1 : 2, m = this.mesh(ci * 24, cj * 24, 24, lod, lod === 1 ? 1 : 1.6); this.group.add(m); C[o.q + d] = { m, lod }; } for (const m of old) if (m) drop(m); continue; } const m = o.k ? this.mesh((u.i * 4 + (o.q >> 2)) * 24, (u.j * 4 + (o.q & 3)) * 24, 24, o.lod, o.lod === 1 ? 1 : 1.6) : this.mesh(u.i * 96, u.j * 96, 96, 2, 1.6); this.group.add(m); if (o.k) { const c = u.ch[o.q]; if (c) drop(c.m); u.ch[o.q] = { m, lod: o.lod }; } else u.mid = m; }
    for (const s of this.sup) { const u = s.userData, near = u.st === 2 && u.ch && !u.ch.includes(null), mid = !near && u.st && !!u.mid; if (u.st === 0 && u.mid) { drop(u.mid); u.mid = null; } if (u.ch) { if (u.st !== 2 && (mid || !u.st)) { for (const c of u.ch) if (c) drop(c.m); u.ch = null; } else for (const c of u.ch) if (c) c.m.visible = near || u.st !== 2 && !mid && !u.ch.includes(null); } const keep = u.ch && !u.ch.includes(null) && !near && !mid; if (u.mid) { if (near) { drop(u.mid); u.mid = null; } else u.mid.visible = true; } s.visible = !near && !mid && !keep; }
    this.far(); return made;
  }
}
