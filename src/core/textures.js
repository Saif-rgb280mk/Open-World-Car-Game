// Procedurally generated tileable PBR textures (all original).
import * as THREE from 'three';
import { HANDHELD } from './display.js';
import { noise, fbm, ridge, rng, clamp, lerp, sstep, LOOP } from './shared.js';
/** anisotropic filtering keeps road and wall textures sharp at a shallow angle; clamped to what the GPU supports */
let MAXA = 1; export const setAniso = n => { MAXA = n; }; /** a computer always gets the most the graphics chip offers, so road lines stay sharp far away; a phone gets what each texture asks for */ export const ani = n => HANDHELD ? Math.min(MAXA, n) : MAXA; export const maxAni = () => MAXA;
const wrap = (t, srgb, an = 8) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ani(Math.max(an, 8)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
function make(n, fn, srgb, an) { const d = new Uint8Array(n * n * 4), o = [0, 0, 0, 255]; for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { o[3] = 255; fn(x / n, y / n, o, x, y); d[k] = clamp(o[0], 0, 255); d[k + 1] = clamp(o[1], 0, 255); d[k + 2] = clamp(o[2], 0, 255); d[k + 3] = clamp(o[3], 0, 255); } return wrap(new THREE.DataTexture(d, n, n), srgb, an); }
function hmap(n, f) { const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = f(x / n, y / n, x, y); return h; }
function normalFrom(h, n, s, extra) { return make(n, (u, v, o, x, y) => { const a = h[y * n + (x + 1) % n] - h[y * n + (x - 1 + n) % n], b = h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x]; const nx = -a * s, ny = -b * s, l = 1 / Math.hypot(nx, ny, 1); o[0] = (nx * l * 0.5 + 0.5) * 255; o[1] = (ny * l * 0.5 + 0.5) * 255; o[2] = (l * 0.5 + 0.5) * 255; o[3] = extra ? extra(x, y) * 255 : 255; }); }
export const TX = {};
/** 0..1 how much of a puddle stands here: the same mask the road is drawn with (world/roads.js) */
export function puddle(x, z, wet) { if (!TX.noise || wet < .05) return 0; const d = TX.noise.image.data, a = (u, v) => { u = (u - Math.floor(u)) * 256; v = (v - Math.floor(v)) * 256; const i = u | 0, j = v | 0, p = u - i, q = v - j, g = (i, j) => d[((j & 255) * 256 + (i & 255)) * 4 + 3]; return ((g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q) / 255; }; return sstep(.605, .665, a(x * LOOP.k(.0113), z * LOOP.k(.0113)) * .55 + a(x * LOOP.k(.06), z * LOOP.k(.06)) * .45 + .18 * (wet - .5)); }
export function buildTextures() {
  // R,G,B,A = four independent fbm/noise channels, used by shaders everywhere
  TX.noise = make(256, (u, v, o) => { o[0] = 128 + 210 * fbm(u * 4, v * 4, 5, 4); o[1] = 128 + 210 * fbm(u * 8 + 31, v * 8 + 7, 4, 8); o[2] = 255 * ridge(u * 8, v * 8, 1) * 0 + 128 + 200 * noise(u * 32, v * 32, 32); o[3] = 128 + 210 * fbm(u * 16 + 3, v * 16 + 61, 4, 16); });
  { // asphalt: height in alpha of normal
    const n = 512, r = rng(5), h = hmap(n, (u, v) => 0.35 * fbm(u * 24, v * 24, 3, 24) + 0.1 * fbm(u * 5, v * 5, 3, 5));
    for (let i = 0; i < 15000; i++) { const x = r() * n | 0, y = r() * n | 0, rad = 1 + r() * 2.2, a = 0.12 + r() * 0.3; for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const d = Math.hypot(j, k) / rad; if (d < 1) { const q = ((y + j + n) % n) * n + (x + k + n) % n; h[q] = Math.max(h[q], a * Math.sqrt(1 - d * d) + h[q] * 0.4); } } }
    TX.asphaltN = normalFrom(h, n, 2.6, (x, y) => clamp(h[y * n + x] + 0.35, 0, 1));
    TX.asphalt = make(n, (u, v, o, x, y) => { const q = h[y * n + x], s = noise(u * 128, v * 128, 128), b = 66 + q * 62 + s * 26 + 24 * fbm(u * 4, v * 4, 3, 4); o[0] = b * 1.0; o[1] = b * 0.995; o[2] = b * 0.985; }, true, 8);
  }
  { // grass ground
    const n = 512, h = hmap(n, (u, v) => fbm(u * 40, v * 12, 3, 256) * 0.6 + fbm(u * 14, v * 60, 3, 256) * 0.6 + 0.4 * fbm(u * 6, v * 6, 4, 6));
    TX.grass = make(n, (u, v, o, x, y) => { const q = h[y * n + x] + 0.5, c = fbm(u * 8, v * 8, 4, 8) + 0.5; o[0] = lerp(46, 104, q) + c * 22; o[1] = lerp(60, 118, q) + c * 12; o[2] = lerp(22, 48, q); }, true);
    TX.grassN = normalFrom(h, n, 3);
  }
  { // rock with strata and fractures
    const n = 512, h = hmap(n, (u, v) => { const w = fbm(u * 4, v * 4, 4, 4); return ridge2(u, v, w) * 0.9 + 0.3 * fbm(u * 24, v * 24, 4, 24); });
    TX.rock = make(n, (u, v, o, x, y) => { const q = h[y * n + x], c = 84 + q * 104 + 34 * fbm(u * 4, v * 4, 3, 4); o[0] = c * 1.02; o[1] = c * 0.985; o[2] = c * 0.94; }, true);
    TX.rockN = normalFrom(h, n, 7);
  }
  { // sand/dirt (ripples + pebbles)
    const n = 256, h = hmap(n, (u, v) => 0.35 * Math.sin((v * 12 + fbm(u * 4, v * 4, 3, 4) * 1.4) * 6.283) * 0.4 + 0.5 * fbm(u * 24, v * 24, 4, 24));
    TX.sand = make(n, (u, v, o, x, y) => { const c = 178 + h[y * n + x] * 58 + 18 * fbm(u * 6, v * 6, 3, 6); o[0] = c; o[1] = c * 0.965; o[2] = c * 0.9; }, true);
    TX.sandN = normalFrom(h, n, 2.4);
  }
  { // concrete / plaster
    const n = 256, h = hmap(n, (u, v) => 0.6 * fbm(u * 8, v * 8, 5, 8) + 0.2 * noise(u * 64, v * 64, 64));
    TX.concrete = make(n, (u, v, o, x, y) => { const c = 172 + h[y * n + x] * 62 - 22 * sstep(0.1, 0.4, fbm(u * 10, v * 2, 4, 10)); o[0] = c; o[1] = c * 0.99; o[2] = c * 0.97; }, true);
    TX.concreteN = normalFrom(h, n, 1.6);
  }
  TX.leaves = leafTex(false); TX.needles = leafTex(true); TX.palm = palmTex(); TX.bark = make(128, (u, v, o) => { const q = fbm(u * 16, v * 3, 4, 256) + 0.5, c = 40 + q * 75; o[0] = c * 1.05; o[1] = c * 0.88; o[2] = c * 0.7; }, true);
  TX.blade = bladeTex(); TX.smoke = smokeTex(); TX.glow = glowTex(); TX.water = normalFrom(hmap(256, (u, v) => fbm(u * 6, v * 6, 5, 6) + 0.35 * fbm(u * 18, v * 18, 3, 18)), 256, 5);
  TX.carbon = make(64, (u, v, o, x, y) => { const a = ((x >> 3) + (y >> 3)) & 1, t = ((a ? x : y) & 7) / 7, c = 14 + 34 * Math.sin(t * 3.14) * (a ? 1 : 0.55); o[0] = o[1] = o[2] = c; }, true);
  TX.mesh = make(64, (u, v, o) => { const a = Math.abs(((u * 4 + v * 4) % 1) - 0.5), b = Math.abs((((u * 4 - v * 4) % 1) + 1) % 1 - 0.5), c = (a < 0.12 || b < 0.12) ? 48 : 3; o[0] = o[1] = o[2] = c; }, true);
  TX.tread = make(128, (u, v, o) => { const g = Math.abs(((u * 4) % 1) - 0.5) < 0.09 || Math.abs((((v * 12 + Math.abs(u - 0.5) * 6) % 1)) - 0.5) < 0.07; const c = g ? 6 : 24 + 10 * noise(u * 32, v * 32, 32); o[0] = o[1] = o[2] = c; }, true);
  return TX;
}
function ridge2(u, v, w) { const a = 1 - Math.abs(noise(u * 6 + w * 2, v * 6, 6) * 1.6), b = 1 - Math.abs(noise(u * 12 + 9, v * 12 + w * 3, 12) * 1.6); return clamp(a, 0, 1) ** 2 * 0.6 + clamp(b, 0, 1) ** 2 * 0.4; }
const BIOME = { shinkawa: ['grass', 'scrub', 'rockC', 'sand', 'dirt', 'green'], valmera: ['grass', 'scrub', 'rockA', 'gravel', 'dirt', 'green'], monteverro: ['grass', 'scrub', 'rockA', 'gravel', 'dirt', 'green'], straight: ['grass', 'scrub', 'rockA', 'gravel', 'dirt', 'green'], redmesa: ['desert', 'dry', 'rockB', 'sand', 'dirt', 'dry'], solara: ['dry', 'grass', 'rockD', 'sand', 'dirt', 'med'], blackpine: ['forest', 'grass', 'rockA', 'sand', 'dirt', 'wild'], ironspine: ['dry', 'dirt', 'rockD', 'sand', 'dirt', 'dry'], skarnfell: ['forest', 'scrub', 'rockA', 'gravel', 'dirt', 'med'] };
const cacheT = new Map(), ld = new THREE.TextureLoader();
const photo = (n, srgb = true, an = 8) => { let p = cacheT.get(n); if (!p) { p = ld.loadAsync('tex/' + n + (/^[tg]_/.test(n) ? '.webp' : '.jpg')).then(t => wrap(t, srgb, an)); p.catch(() => cacheT.delete(n)); cacheT.set(n, p); } return p; };
/** photographic ground, rock and foliage textures for one map */
export async function loadBiome(def) {
  const [g, g2, r, s, d, gr] = BIOME[def.id], sp = [...new Set([...def.flora, 'broad'])].filter(t => t !== 'cactus'); const L = await Promise.all([photo(g), photo(g + 'N', false), photo(g2), photo(r), photo(r + 'N', false), photo(s), photo(d), photo(d + 'N', false), photo('snow'), photo('g_' + gr), ...sp.map(t => photo('t_' + t))]);
  [TX.grass, TX.grassN, TX.grass2, TX.rock, TX.rockN, TX.sand, TX.dirt, TX.dirtN, TX.snow, TX.blade] = L; TX.tree = {}; sp.forEach((t, i) => { TX.tree[t] = L[10 + i]; L[10 + i].wrapS = THREE.ClampToEdgeWrapping; });
}
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctex = (c, srgb = true, mip = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = mip ? ani(8) : 1; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; return t; };
export { cv, ctex };
function leafTex(needle) {
  const n = 256, c = cv(n, n), g = c.getContext('2d'), r = rng(needle ? 8 : 9); g.clearRect(0, 0, n, n);
  const leaf = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, l * 0.45, 0, l); g.quadraticCurveTo(-w, l * 0.45, 0, 0); g.fill(); g.restore(); };
  if (needle) { for (let b = 0; b < 9; b++) { const y0 = 12 + b * 27, dir = b % 2 ? 1 : -1; for (let i = 0; i < 90; i++) { const t = i / 90, x = 128 + dir * t * 122, y = y0 + t * t * 46 + 8; const s = 60 + r() * 60; for (const d of [-1, 1]) leaf(x, y, Math.PI / 2 * -dir + d * (0.5 + r() * 0.6) + (dir < 0 ? 0 : 0), 13 + r() * 13, 1.7, `rgb(${s * 0.42 | 0},${s * 0.86 | 0},${s * 0.45 | 0})`); } } }
  else for (let i = 0; i < 520; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 104, s = 0.55 + r() * 0.5; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r() * 6.28, 15 + r() * 14, 6.5, `rgb(${92 * s | 0},${128 * s | 0},${44 * s | 0})`); }
  return ctex(c);
}
function palmTex() { const c = cv(256, 64), g = c.getContext('2d'), r = rng(3); g.strokeStyle = '#8a8a4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(250, 32); g.stroke(); for (let i = 0; i < 125; i++) for (const s of [-1, 1]) { const x = i * 2, l = 30 * Math.sin(Math.min(1, (i + 12) / 40) * 1.57) * (1 - Math.max(0, i - 70) / 75), k = 0.6 + r() * 0.5; g.strokeStyle = `rgb(${74 * k | 0},${112 * k | 0},${40 * k | 0})`; g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 14, 32 + s * l); g.stroke(); } return ctex(c); }
function bladeTex() { const c = cv(128, 128), g = c.getContext('2d'), r = rng(4); for (let i = 0; i < 46; i++) { const x = 8 + r() * 112, h = 50 + r() * 74, b = (r() - 0.5) * 34, k = 0.65 + r() * 0.5; const gr = g.createLinearGradient(0, 128, 0, 128 - h); gr.addColorStop(0, `rgb(${40 * k | 0},${58 * k | 0},${20 * k | 0})`); gr.addColorStop(1, `rgb(${150 * k | 0},${168 * k | 0},${74 * k | 0})`); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 2.6, 128); g.quadraticCurveTo(x, 128 - h * 0.5, x + b, 128 - h); g.quadraticCurveTo(x + 3, 128 - h * 0.45, x + 2.6, 128); g.fill(); } return ctex(c); }
function smokeTex() { const n = 128; const t = make(n, (u, v, o) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, q = fbm(u * 5, v * 5, 5) + 0.5; o[0] = o[1] = o[2] = 190 + q * 65; o[3] = 255 * clamp((1 - d) * 1.5 * q * 1.5 * sstep(1, 0.6, d), 0, 1); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
function glowTex() { const t = make(64, (u, v, o) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, a = Math.pow(clamp(1 - d, 0, 1), 2.4); o[0] = o[1] = o[2] = 255 * a; o[3] = 255; }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
