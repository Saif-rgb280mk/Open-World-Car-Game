import * as THREE from 'three';
import { G, rng, sstep } from '../core/shared.js';
import { TX, loadBiome } from '../core/textures.js';
import { Layout, HALF, N, CELL } from './layout.js';
import { Terrain } from './terrain.js';
import { buildRoads } from './roads.js';
import { Sky, buildWater } from './sky.js';
import { buildCity, cityDetail, buildLandmarks, structMaterial, signAtlas } from './city.js';
import { Props } from './props.js';
import { LOOP } from '../core/shared.js'; import { buildLevels } from './levels.js'; import { buildWalls, updateWalls } from './wall.js'; import { buildStrip, plant, repeat, WRAP } from './strip.js'; import { Colliders } from './collide.js'; import { buildCircuit, lights, plan } from './circuit.js';
const tick = () => new Promise(r => setTimeout(r, 0));
export class World {
  constructor(gfx, def) { this.gfx = gfx; this.def = def; this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0xffffff, 1, 2); this.view = 1; }
  async load(prog) {
    const { def, gfx, scene } = this; const S = async (p, t) => { prog?.(p, t); await tick(); };
    LOOP.m = def.wrap || 0; LOOP.build = !!LOOP.m; await S(.05, 'Surveying terrain'); const L = this.L = new Layout(def); def.roads(L); if (L.track) L.planner = plan; L.build();
    await S(.2, 'Loading ground and foliage'); await loadBiome(def); await S(.3, 'Shaping land'); this.col = new Colliders(); if (!TX.signs) TX.signs = signAtlas(); gfx.structMat = gfx.structMat || structMaterial();
    this.terrain = new Terrain(L, def); scene.add(this.terrain.group); scene.add(this.backdrop());
    await S(.45, 'Laying asphalt'); this.roads = buildRoads(L, this.col, gfx.structMat); scene.add(this.roads);
    await S(.6, 'Planting trees'); this.props = new Props(L, def, gfx, this.col); this.props.terrain = this.terrain; this.sky = new Sky(scene, gfx, def); if (L.track) { await S(.65, 'Building the circuit'); this.circuit = buildCircuit(L, this.col, gfx.structMat, this.props); scene.add(this.circuit); } if (def.wrap) { this.strip = buildStrip(L, this.col, gfx.structMat); scene.add(this.strip); plant(L, this.props); } if (def.climbs) { this.levels = buildLevels(L, this.col, gfx.structMat); scene.add(this.levels); if (L.walls.length) { this.walls = buildWalls(L, this.props.F.rock.mesh.material, this.col); scene.add(this.walls); } }
    await S(.7, 'Raising buildings'); this.city = buildCity(L, def, gfx.structMat, this.col, this.props); scene.add(this.city); this.land = buildLandmarks(L, def, gfx.structMat, this.col); scene.add(this.land);
    await S(.85, 'Dressing the roadside'); this.props.scatter(); this.props.crawl(); if (def.wrap) repeat(this.props.fields); this.props.finish(); scene.add(this.props.group);
    if (!def.dry) { this.water = buildWater(def, L); scene.add(this.water); }
    await S(.95, 'Checking the weather'); this.spots = def.spots.map(([n, k]) => { const o = L.byName[k]; return { name: n, x: o.x, z: o.z, y: o.y, node: o }; }); this.garages = def.garages.map(k => L.byName[k]); this.shops = def.shops.map(k => L.byName[k]);
    LOOP.build = 0; this.pickWeather(true, true); this.sky.bake(); return this;
  }
  backdrop() { // coarse continuation of the landscape beyond the playable area
    const st = this.def.wrap ? 256 : HALF / 16, R = HALF * 2.5, n = Math.round(2 * R / st) + 1, P = [], NO = [], SP = [], I = [], L = this.L, d = this.def; const hs = new Float32Array(n * n), H = (x, z) => d.base(x, z) - 1.5; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hs[j * n + i] = H(i * st - R, j * st - R);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * st - R, z = j * st - R, h = hs[j * n + i], a = hs[j * n + Math.max(0, i - 1)], b = hs[j * n + Math.min(n - 1, i + 1)], c = hs[Math.max(0, j - 1) * n + i], e = hs[Math.min(n - 1, j + 1) * n + i]; const nx = (a - b) / (2 * st), nz = (c - e) / (2 * st), l = 1 / Math.hypot(nx, 1, nz); P.push(x, h, z); NO.push(nx * l, l, nz * l); SP.push(sstep(.02, .14, 1 - l), d.id === 'redmesa' ? 1 : h < 2 ? 1 : 0, 0, sstep(d.snowLine - 25, d.snowLine + 45, h)); if (i < n - 1 && j < n - 1) { const cx = x + st / 2, cz = z + st / 2; if (Math.abs(cx) < HALF - 1 && Math.abs(cz) < HALF - 1) continue; const k = j * n + i; I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setAttribute('aSp', new THREE.Float32BufferAttribute(SP, 4)); g.setIndex(I); const m = new THREE.Mesh(g, this.terrain.mat); m.frustumCulled = false; return m;
  }
  pickWeather(now, first) { const c = this.def.climate; let t = 0; for (const k in c) t += c[k]; let r = Math.random() * t; let w = 'clear'; for (const k in c) { r -= c[k]; if (r <= 0) { w = k; break; } } if (first) w = Object.keys(c)[0]; this.sky.setWeather(w, now); this.wt = 140 + Math.random() * 160; }
  setQuality(p) { this.view = p.view; this.sky.setShadow(p); this.sky.moved = 1; this.props.grass(p.grass); this.cityR = 1500 * p.view; this.props.update(this._c || new THREE.Vector3(), new THREE.Vector3(0, 0, 1), this.view, true); }
  update(dt, cam, dir, focus, auto = true) {
    this._c = cam; this.sky.update(dt, focus); if (auto && (this.wt -= dt) < 0) this.pickWeather();
    this.terrain.update(cam.x, cam.z, this.view, this.warm ? 200 : 1); cityDetail(this.city, cam.x, cam.z, this.view); this.props.update(cam, dir, this.view, this.warm); this.props.mow(cam, dir, this.eye); if (this.walls) updateWalls(this.walls, cam, this.view, this.warm); this.warm = false; if (this.circuit) { const U = this.circuit.userData; U.heads.emissiveIntensity = G.uNight.value * 9; if ((this.cc = (this.cc || 0) + 1) % 10 === 0) for (const m of U.fine) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < 260 * this.view; } }
    if ((this.vc = (this.vc || 0) + 1) % 10 === 0) { const R = this.cityR; for (const m of this.city.children) { if (!m.geometry) continue; const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) < R + s.radius * 2; } for (const m of this.roads.children) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) < 1300 * this.view + s.radius; } }
  }
  /** endless road: everything has moved by d along z */
  shift(d) { this.terrain.shift(d); this.props.shift(d); G.uCs.value.y = (G.uCs.value.y - d * G.uCs.value.z) % 1000; this.sky.moved = 1; }
  /** start lights of a race track */
  lights(n) { lights(this.circuit, n); }
  dispose() { for (const o of this.levels?.userData.own || []) o.dispose(); this.water?.userData.free?.(); this.scene.traverse(o => { o.geometry?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }); this.sky.clouds.dispose(); for (const s of this.sky.sets) s.rt.dispose(); this.sky.sun.shadow.map?.dispose(); for (const t in this.props.trees) this.props.trees[t].far?.mesh.material.map.dispose(); }
}
