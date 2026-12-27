// Film look of every map: exposure, white balance, split toning, contrast, colour strength, glow. Used by the last pass in core/gfx.js, no extra pass of its own.
import { lerp } from '../core/shared.js';
/* con ev sat lift are in the units of the look panel (game/lookpanel.js): contrast 1 = straight, exposure 1 = EV0 on top of the time-of-day exposure of sky.js
   wb     white balance, linear light, before tone mapping
   sh hi  colour added to shadows / multiplied into highlights, after tone mapping
   vib    how much already strong colours are held back; weak ones keep their full strength
   lift   raises the shadow floor so tyres, wheel wells and night trees keep their texture
   key    middle brightness the eye adapts towards      thr  brightness of the light itself (linear HDR) where glow starts      bloom  glow strength */
export const EV0 = 1.6;
const base = { con: 1.1, ev: 1, sat: 1.02, lift: .02, vib: .24, wb: [1, 1, 1], sh: [0, .001, .004], hi: [1.01, 1, .985], key: .2, thr: 1.3, bloom: .2 };
const nite = { con: 1.08, ev: 1.35, sat: 1, lift: .04, vib: .14, wb: [1, .985, .97], sh: [-.004, .002, .014], hi: [1.03, 1, .95], key: .12, thr: 1.0, bloom: .25 };
const mk = (d, n = {}) => ({ d: { ...base, ...d }, n: { ...nite, ...n } });
export const GRADES = {
  // wet city: neutral day, slate-blue night with amber lamps; the violet of the night haze is pulled out
  shinkawa: mk({ sh: [-.002, .001, .006], sat: 1 }, { ev: 1.1, key: .085, wb: [1.03, 1.01, .93], sh: [-.007, .003, .015], hi: [1.04, 1, .93], vib: .2 }),
  // clean mountain air
  valmera: mk({ wb: [1.005, .99, 1.01], con: 1.12, ev: .90, sat: .94, vib: .18 }),
  // hot, dusty light with earth-brown shadows
  redmesa: mk({ wb: [1.025, 1, .965], sh: [.004, .001, -.001], hi: [1.015, 1, .97], sat: .96, vib: .3, ev: .95 }, { sh: [-.002, .001, .011] }),
  // sea light: bright, slightly warm, blue water held back
  solara: mk({ wb: [1.015, 1, .985], ev: .95, sat: .98, vib: .28 }),
  // damp forest: earthy greens and browns
  blackpine: mk({ wb: [1.02, 1, .97], sh: [.002, .002, 0], sat: .96, vib: .28, ev: 1.05 }),
  ironspine: mk({ wb: [1.018, 1, .975], sh: [.003, .001, 0], sat: .97, vib: .28 }),
  // race track: clean, crisp daylight; floodlit night kept neutral and brighter than an open road
  straight: mk({ con: 1.12, ev: .92, sat: .97, vib: .22 }, { ev: 1.12, key: .13, thr: 1.1 }),
  monteverro: mk({ wb: [1.01, 1, .99], con: 1.12, ev: .92, sat: .97, vib: .22 }, { ev: 1.15, key: .15, wb: [1.01, 1, .98], sh: [-.003, .001, .010], hi: [1.01, 1, .98], thr: 1.2, bloom: .2 }),
  // snow: exposed below white so the surface keeps its texture, slate-blue shadows, highlights a touch warm
  skarnfell: mk({ con: 1.12, ev: .93, sat: .98, lift: .015, vib: .22, wb: [1.012, 1, .99], sh: [-.008, 0, .014], hi: [1.012, 1.002, .985], key: .34, thr: 1.9, bloom: .15 }, { ev: 1.2, sh: [-.008, .001, .018], thr: 1.2, bloom: .2, key: .12 }),
};
const GARAGE = mk({ con: 1.08, sat: 1, vib: .18, thr: 1.4, bloom: .15, auto: 0 }).d;
const out = { wb: [1, 1, 1], sh: [0, 0, 0], hi: [1, 1, 1] };
/** the four values the look panel can change, for a map by day ('d') or night ('n') */
export const TUNE = { con: ['Contrast', .9, 1.3], ev: ['Exposure', .6, 1.5], sat: ['Saturation', .7, 1.3], lift: ['Shadow lift', 0, .15] };
/** the look for this map and this moment; night 0..1. `id` null is the garage. `own` holds what the player set in the panel: { map: { d: {}, n: {} } } */
export function look(id, night = 0, own) {
  const g = id ? GRADES[id] || GRADES.valmera : { d: GARAGE, n: GARAGE };
  for (const k in g.d) { const o = id && own?.[id], a = o?.d?.[k] ?? g.d[k], b = o?.n?.[k] ?? g.n[k] ?? a; if (Array.isArray(a)) for (let i = 0; i < 3; i++) out[k][i] = lerp(a[i], b[i], night); else out[k] = lerp(a, b, night); }
  return out;
}
