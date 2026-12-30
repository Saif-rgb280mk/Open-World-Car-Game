// The worlds. Each is its own geography, road network, architecture, flora, climate and event list.
import { clamp, lerp, sstep, noise, fbm, ridge } from '../core/shared.js';
import { SURF } from './layout.js'; import { Track, CORNERS } from './track.js'; import { WRAP, loop } from './wrap.js'; import { profile } from './wall.js';
const f = (x, z, s, o = 5) => fbm(x / s + 37.2, z / s + 11.7, o), r = (x, z, s, o = 5) => ridge(x / s + 5.3, z / s + 71.1, o);
const box = (x, z, x0, x1, z0, z1, m) => sstep(-m, 0, Math.min(x - x0, x1 - x, z - z0, z1 - z));
const rad = (x, z, cx, cz, R, m) => sstep(R + m, R, Math.hypot(x - cx, z - cz));
const range = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-6; v += s) o.push(v); return o; };
const S = SURF;
export const MAPS = [];

/* 1 ───────────── SHINKAWA: Japanese-inspired metropolis, port, touge, rice country */
MAPS.push({
  id: 'shinkawa', name: 'Shinkawa', sub: 'Neon metropolis', env: 'City, port, touge, rice country',
  desc: 'A bay city that never dims. Towers and an elevated expressway loop downtown, container docks sit across the river, and touge passes climb the hills behind.',
  climate: { clear: 4, cloudy: 3, rain: 4, fog: 1 }, startHour: 18.4, arch: 'jp', flora: ['broad', 'pine', 'sakura'], tint: { grass: [.86, 1, .72], rock: [.9, .92, .95], sand: [1, .96, .86] }, water: 0, sea: [.02, .09, .12], snowLine: 999,
  base(x, z) {
    const coast = 1390 + 70 * Math.sin(x / 420) + 40 * f(x, 0, 160, 3); let h = 9 + 5 * f(x, z, 700, 3);
    const mt = sstep(-560, -1500, z + 160 * f(x, z, 600, 2)); h += mt * (40 + 420 * r(x, z, 1500, 6)) * lerp(1, 0.55, sstep(900, 2200, Math.abs(x)));
    const cs = sstep(950, 1500, x) * (1 - mt); h += cs * (10 + 34 * f(x, z, 480, 4)); h += sstep(-1500, -2300, x) * sstep(500, -300, z) * 60 * r(x, z, 900);
    h = lerp(h, 9.5, box(x, z, -760, 760, -540, 1080, 140)); h = lerp(h, 5, box(x, z, -2250, -1180, 520, 1300, 90));
    const riv = Math.abs(x + 985 + 60 * Math.sin(z / 300)) - lerp(30, 95, sstep(-900, 1200, z)); if (z > -1000) h = lerp(-9, h, sstep(-10, 55, riv));
    const edge = 1300; if (z > edge) h = lerp(h, -16, sstep(coast - 45, coast + 40, z)); return h;
  },
  surf(x, z, h, L) { if (h < 3.2 && z > 1250) return S.sand; return L.slope(x, z) > 0.8 ? S.rock : S.grass; },
  roads(b) {
    b.grid({ id: 'c', xs: range(-600, 600, 150), zs: range(-420, 930, 150), y: 9.5, avX: [2, 4, 6], avZ: [3, 6], style: 'jp', center: [0, 180], R: 620 });
    b.grid({ id: 'p', xs: [-2050, -1850, -1650, -1450, -1250], zs: [620, 820, 1020, 1220], y: 5, avZ: [1], style: 'port' });
    const n = (...a) => b.node(...a); n('M1', 60, -860); n('M2', -760, -1420); n('Pass', -120, -2050); n('M4', 900, -1560); n('M5', 1420, -980); n('W1', -1420, -120); n('W2', -2180, -640); n('E1', 1120, 60); n('E2', 1650, -340); n('E3', 1750, 420); n('E4', 2280, 60); n('S1', 1180, 960); n('S2', 2080, 860); n('X1', -690, -500); n('X2', 690, -500); n('X3', 720, 1050); n('X4', -720, 1050);
    b.path('express', ['X1', [0, -512], 'X2', [712, 250], 'X3', [0, 1062], 'X4', [-712, 250]], { closed: 1, elev: 10.5, name: 'C1 Loop' });
    b.path('street', ['c1,0', [-520, -500], 'X1'], { elev: 1, grade: .1, name: 'North ramp' }); b.path('street', ['c7,9', [540, 1010], 'X3'], { elev: 1, grade: .1 });
    b.path('highway', ['c0,6', [-760, 480], [-985, 500], [-1180, 560], 'p4,0'], { raise: [[-985, 500, 150, 17]], name: 'Bay Bridge' });
    b.path('highway', ['c0,3', [-760, 30], [-985, 10], [-1200, -30], 'W1'], { raise: [[-985, 10, 110, 14]], name: 'Route 8' });
    b.path('rural', ['W1', [-1560, 200], [-1600, 420], 'p2,0']); b.path('rural', ['W1', [-1750, -250], 'W2']);
    b.path('mountain', ['c4,0', [0, -600], 'M1'], { name: 'Akane Approach' });
    b.path('mountain', ['M1', [-60, -960], { hp: [-90, -1010, -640, -1330], n: 5, w: 105 }, [-690, -1390], 'M2'], { name: 'Akane Touge' });
    b.path('mountain', ['M2', [-850, -1650], { hp: [-820, -1720, -300, -2020], n: 5, w: 100 }, 'Pass'], { name: 'Kurotake Pass' });
    b.path('mountain', ['Pass', [180, -2140], [520, -1980], [760, -1760], 'M4', [1120, -1400], [1240, -1180], 'M5', [1520, -760], 'E2'], { name: 'Skyline' });
    b.path('mountain', ['M1', [320, -940], [560, -1180], [700, -1420], 'M4'], { nocarve: 1, tunnelAt: 16, name: 'Ridge Tunnel' }); b.path('gravel', ['W2', [-2050, -1050], [-1650, -1250], [-1250, -1300], 'M2'], { name: 'Old logging road' });
    b.path('highway', ['c8,3', [820, 40], 'E1', [1400, 180], [1980, 180], 'E4'], { name: 'Route 8 East' }); b.path('rural', ['E1', [1350, -220], 'E2', [1980, -260], 'E4', [2240, 420], 'S2', [1920, 640], 'E3', [1560, 260], [1330, 190]].slice(0, 9)); b.path('gravel', ['E3', [1500, 700], 'S1']);
    b.path('highway', ['c8,8', [820, 820], 'S1', [1500, 1180], [1850, 1120], 'S2'], { name: 'Shore Line' }); b.path('dirt', ['E2', [1900, -620], [1700, -900], 'M5'], { name: 'Hidden farm track' });
  },
  spots: [['Clocktower Crossing', 'c4,3'], ['Kurotake Summit', 'Pass'], ['Container Yard 9', 'p1,2'], ['Rice Terraces', 'E2'], ['Bay Bridge Overlook', 'p4,0'], ['Shore Line Lookout', 'S2'], ['Akane Shrine Gate', 'M2'], ['Logging Camp', 'W2']],
  start: ['c4,8', 'c4,7'], garages: ['c3,8', 'p3,1', 'E1'], shops: ['c6,5', 'S1'],
  events: [
    { t: 'circuit', n: 'Neon Mile', p: ['c2,3', 'c6,3', 'c6,6', 'c2,6'], laps: 2 }, { t: 'street', n: 'Clocktower Run', p: ['c4,8', 'c4,3', 'c7,3', 'c7,1', 'c1,1', 'c1,6'], },
    { t: 'touge', n: 'Akane Touge Duel', p: ['M1', 'M2'] }, { t: 'touge', n: 'Kurotake Downhill', p: ['Pass', 'M2', 'M1'] }, { t: 'drift', n: 'Dockside Drift', p: ['p0,0', 'p4,0', 'p4,3', 'p0,3'], laps: 1, closed: 1 },
    { t: 'drag', n: 'Loop Drag', p: ['X1', 'X2'], len: 1000 }, { t: 'circuit', n: 'C1 Expressway', p: ['X1', 'X2', 'X3', 'X4'], laps: 1 }, { t: 'sprint', n: 'Summit to Sea', p: ['Pass', 'M4', 'M5', 'E2', 'E4', 'S2', 'S1'] },
    { t: 'trial', n: 'Shore Line Trial', p: ['c8,8', 'S1', 'S2'] }, { t: 'checkpoint', n: 'Courier Chaos', p: ['c4,5', 'c0,5', 'c0,8', 'c6,8', 'c8,6', 'c8,2', 'c6,0'] }, { t: 'speed', n: 'Bay Bridge Trap', p: ['p4,0', 'c0,6'] },
  ],
});

/* 2 ───────────── VALMERA: alpine region */
MAPS.push({
  id: 'valmera', name: 'Valmera', sub: 'Alpine passes', env: 'Peaks, lakes, villages, snow',
  desc: 'Snow-line passes stitched together by viaducts and galleries. Valley villages ring a cold lake, and every road out goes up.',
  climate: { clear: 4, cloudy: 3, fog: 2, snow: 4, rain: 1 }, startHour: 9.2, arch: 'alpine', flora: ['spruce', 'spruce', 'broad'], tint: { grass: [.82, 1.04, .7], rock: [.95, .97, 1], sand: [.8, .8, .78] }, water: 0, sea: [.03, .16, .18], snowLine: 235,
  base(x, z) {
    const w = 130 * f(x, z, 900, 3); const v1 = Math.abs(z - 380 - 170 * Math.sin(x / 800) + w), v2 = Math.abs(x + 1250 + 140 * Math.sin(z / 500) + w), v3 = Math.abs(x - 1500 - 150 * Math.sin(z / 600) + w);
    const val = Math.min(sstep(210, 1150, v1), sstep(150, 950, v2), sstep(150, 950, v3)); let h = 22 + 10 * f(x, z, 300, 4) + val * (90 + 690 * r(x, z, 1350, 6)); h += 26 * val * f(x, z, 120, 4);
    const lk = Math.hypot((x - 150) / 1.75, z - 420 - 0.1 * x) + 60 * f(x, z, 260, 3); h = lerp(-22, h, sstep(270, 430, lk)); h = Math.max(h, lk > 400 ? 9 : -99);
    for (const [cx, cz, R, y] of FL2) h = lerp(h, y, rad(x, z, cx, cz, R, 130)); return h;
  },
  surf(x, z, h, L) { return h > 235 + 30 * f(x, z, 90, 3) ? S.snow : L.slope(x, z) > 0.85 ? S.rock : S.grass; },
  roads(b) {
    const v = (id, x, z, y, nx = 3, nz = 3) => b.grid({ id, xs: range(x - (nx - 1) * 42, x + (nx - 1) * 42 + .1, 84), zs: range(z - (nz - 1) * 38, z + (nz - 1) * 38 + .1, 76), y, style: 'alpine' });
    v('a', -1250, 420, 24, 4, 4); v('b', 1500, 330, 26, 4, 3); v('d', 150, -180, 60, 3, 3); v('e', 120, 1060, 40, 3, 3);
    const n = (...a) => b.node(...a); n('N1', -1180, -900); n('Col', -260, -1500); n('N3', 900, -1250); n('N4', 1620, -900); n('So1', -900, 1500); n('So2', 250, 1950); n('So3', 1450, 1350); n('V1', -2250, 300); n('V2', 2350, 500); n('Hut', 650, -2150); n('Lk', -330, 80);
    b.path('highway', ['V1', [-1900, 440], [-1560, 480], 'a0,2'], { name: 'Valley Highway' }); b.path('highway', ['a3,1', [-820, 380], [-470, 110], 'Lk', [-90, 60], [300, 60], [760, 90], [1080, 230], 'b0,1'], { name: 'Lakeside North' }); b.path('highway', ['b3,1', [1900, 380], 'V2']);
    b.path('rural', ['a2,3', [-950, 760], [-560, 860], [-180, 930], 'e0,0'], { name: 'Lakeside South' }); b.path('rural', ['e2,1', [480, 1000], [860, 900], [1180, 640], 'b0,2']);
    b.path('rural', ['d1,2', [120, -50], [-60, -10], [-250, 30], 'Lk'], {}); 
    b.path('mountain', ['a1,0', [-1290, 60], [-1310, -350], [-1220, -620], 'N1'], {}); b.path('mountain', ['N1', [-1080, -1020], { hp: [-1040, -1080, -420, -1430], n: 7, w: 115 }, [-330, -1480], 'Col'], { name: 'Col de Valmera' });
    b.path('mountain', ['Col', [-60, -1640], [240, -1500], { hp: [280, -1480, 780, -1280], n: 4, w: 110 }, 'N3'], { name: 'Glacier Road' }); b.path('mountain', ['N3', [1180, -1150], [1400, -960], 'N4', [1560, -500], [1530, 0], 'b1,0'], {});
    b.path('mountain', ['d1,0', { hp: [150, -330, -150, -1330], n: 9, w: 120 }, 'Col'], { name: 'Hundred Bends' });
    b.path('rural', ['a1,3', [-1240, 900], [-1130, 1250], 'So1', [-600, 1640], [-180, 1720], 'So2'], {}); b.path('mountain', ['So2', [560, 1880], { hp: [600, 1840, 1320, 1450], n: 5, w: 100 }, 'So3'], { name: 'South Pass' }); b.path('rural', ['So3', [1560, 1000], [1530, 660], 'b2,2']);
    b.path('highway', ['e1,2', [110, 1300], [150, 1600], 'So2'], { tunnelAt: 12, grade: .1, name: 'Kaltberg Tunnel' }); b.path('gravel', ['N3', [980, -1600], [780, -1900], 'Hut'], { name: 'Refuge track' }); b.path('gravel', ['Hut', [250, -2150], [-150, -1950], 'Col'], {});
  },
  spots: [['Col de Valmera', 'Col'], ['Glacier Refuge', 'Hut'], ['Kaltberg Portal', 'So2'], ['Lakeside Chapel', 'e0,0'], ['Bergdorf Square', 'a1,1'], ['Seewald Village', 'b1,1'], ['East Gate', 'V2'], ['South Pass Viewpoint', 'So3']],
  start: ['a3,1', 'a2,1'], garages: ['a2,2', 'b1,2'], shops: ['d1,1', 'e1,1'],
  events: [
    { t: 'touge', n: 'Hundred Bends', p: ['d1,0', 'Col'] }, { t: 'mountain', n: 'Col Hill Climb', p: ['a1,0', 'N1', 'Col'] }, { t: 'touge', n: 'Glacier Descent', p: ['Col', 'N3'] }, { t: 'sprint', n: 'Lakeside Sprint', p: ['a3,1', 'b0,1'] },
    { t: 'circuit', n: 'Lake Circuit', p: ['a3,1', 'b0,1', 'b0,2', 'e2,1', 'e0,0', 'a2,3'], laps: 1 }, { t: 'street', n: 'Bergdorf Night Run', p: ['a0,0', 'a3,0', 'a3,3', 'a0,3'], laps: 3, closed: 1 }, { t: 'trial', n: 'Kaltberg Trial', p: ['e1,2', 'So2', 'So1'] },
    { t: 'drift', n: 'South Pass Drift', p: ['So2', 'So3'] }, { t: 'offroad', n: 'Refuge Rally', p: ['N3', 'Hut', 'Col'] }, { t: 'drag', n: 'Valley Drag', p: ['V1', 'a0,2'], len: 800 }, { t: 'checkpoint', n: 'Mail Run', p: ['b1,1', 'e1,1', 'a1,1', 'd1,1'] }, { t: 'speed', n: 'Lakeside Trap', p: ['a3,1', 'b0,1'] },
  ],
});
const FL2 = [[-1250, 420, 200, 24], [1500, 330, 190, 26], [150, -180, 130, 60], [120, 1060, 130, 40]];

/* 3 ───────────── RED MESA: American-inspired desert & canyons */
MAPS.push({
  id: 'redmesa', name: 'Red Mesa', sub: 'Desert and canyon', env: 'Mesas, canyons, long highways',
  desc: 'Four kilometres of straight tarmac, then a canyon wall. Flat-out highway country with rock trails for anything that has clearance.',
  climate: { clear: 8, cloudy: 2, dust: 2, rain: 1 }, startHour: 16.6, arch: 'desert', flora: ['cactus', 'scrub', 'joshua'], tint: { grass: [1.5, .92, .5], rock: [1.28, .74, .52], sand: [1.06, .74, .5] }, water: -60, dry: 1, sea: [.05, .1, .1], snowLine: 999,
  base(x, z) {
    let h = 34 + 16 * f(x, z, 900, 4) + 2.5 * f(x, z, 70, 3);
    const m = f(x, z, 720, 4) + 0.12 * f(x, z, 120, 3) + 0.35 * sstep(-300, -1500, z) - 0.05; const t = q => sstep(q, q + 0.028, m); h += 46 * t(.2) + 40 * t(.27) + 52 * t(.36) + 40 * t(.47);
    const cn = Math.abs(z + 720 + 260 * Math.sin(x / 520) + 90 * Math.sin(x / 190)) + 40 * f(x, z, 150, 3); const dep = sstep(-2400, -1200, x) * sstep(2500, 1500, x); const fl = 6 + 4 * f(x, z, 160, 3); h = lerp(h, lerp(fl, h, Math.max(sstep(60, 95, cn) * .45, 0) + sstep(130, 170, cn) * .55), dep);
    h += sstep(1500, 2500, z) * 130 * r(x, z, 900, 5); for (const [cx, cz, R, y] of FL3) h = lerp(h, y, rad(x, z, cx, cz, R, 160)); return h;
  },
  surf(x, z, h, L) { return L.slope(x, z) > 0.7 ? S.rock : S.sand; },
  roads(b) {
    b.grid({ id: 'a', xs: range(-1150, -790, 90), zs: range(420, 690, 90), y: 36, avZ: [1], style: 'desert' }); b.grid({ id: 'b', xs: range(1250, 1520, 90), zs: range(150, 420, 90), y: 38, style: 'desert' }); b.grid({ id: 'i', xs: [300, 460, 620], zs: [1200, 1340, 1480], y: 40, style: 'port' });
    const n = (...a) => b.node(...a); n('W', -2450, 480); n('E', 2480, 200); n('C1', -1500, -520); n('C2', -200, -640); n('C3', 1300, -520); n('Rim', -700, -1500); n('Arch', 500, -1650); n('N4', 1800, -1500); n('S1', -1700, 1500); n('S2', -300, 1800); n('S3', 1600, 1500); n('H1', 150, 420); n('Mine', -2100, -1300);
    b.path('highway', ['W', [-1800, 500], [-1450, 510], 'a0,1'], { name: 'Interstate 9' }); b.path('highway', ['a4,1', [-450, 500], 'H1', [700, 330], [1000, 260], 'b0,1'], { name: 'Interstate 9' }); b.path('highway', ['b3,1', [1900, 230], 'E'], {});
    b.path('rural', ['H1', [230, 800], [300, 1020], 'i0,0'], {}); b.path('highway', ['a1,3', [-1100, 1000], [-1350, 1300], 'S1'], {}); b.path('highway', ['S1', [-1300, 1750], [-800, 1850], 'S2', [200, 1760], [700, 1720], [1200, 1650], 'S3'], { name: 'Salt Flat Straight', tunnelAt: 14 }); b.path('rural', ['i1,2', [420, 1640], [320, 1740]].slice(0, 2).concat([[200, 1760]])); b.path('highway', ['S3', [1700, 1000], [1550, 640], 'b2,3'], {});
    b.path('rural', ['a1,0', [-1200, 200], [-1450, -100], 'C1'], {}); b.path('mountain', ['C1', [-1180, -700], [-800, -830], [-480, -760], 'C2', [100, -560], [420, -640], [800, -860], [1080, -760], 'C3'], { name: 'Canyon Road', bridgeAt: 10 }); b.path('rural', ['C3', [1400, -200], 'b1,0'], {});
    b.path('mountain', ['C2', [-260, -900], { hp: [-300, -960, -620, -1420], n: 4, w: 100 }, 'Rim', [-300, -1720], [100, -1800], 'Arch'], { name: 'Rim Road' }); b.path('mountain', ['Arch', [900, -1500], [1300, -1620], 'N4', [2050, -1100], [2100, -500], [2250, -100], 'E'], { nocarve: 1, tunnelAt: 16, name: 'Mesa Tunnel' }); b.path('rural', ['H1', [60, 100], [-100, -300], 'C2'], { bridgeAt: 10 });
    b.path('dirt', ['C1', [-1750, -800], 'Mine', [-1800, -1650], [-1200, -1700], 'Rim'], { name: 'Mule trail' }); b.path('dirt', ['Arch', [700, -1200], [1000, -1050], 'C3'], { name: 'Arch trail' }); b.path('dirt', ['S1', [-2200, 1200], [-2300, 800], 'W'], { name: 'Dune run' }); b.path('dirt', ['i2,1', [1000, 1250], [1300, 900], 'b1,3'], {});
  },
  spots: [['The Arch', 'Arch'], ['Rim Lookout', 'Rim'], ['Abandoned Mine', 'Mine'], ['Dusty Pines Diner', 'a2,1'], ['Halfway Gas', 'H1'], ['Refinery Row', 'i1,1'], ['Salt Flats', 'S2'], ['Canyon Floor', 'C2']],
  start: ['a4,1', 'a3,1'], garages: ['a2,2', 'b1,1'], shops: ['H1', 'i0,1'],
  events: [
    { t: 'sprint', n: 'Interstate Blast', p: ['a4,1', 'H1', 'b0,1', 'E'] }, { t: 'drag', n: 'Salt Flat Mile', p: ['S2', 'S3'], len: 1600 }, { t: 'mountain', n: 'Canyon Road', p: ['C1', 'C2', 'C3'] }, { t: 'touge', n: 'Rim Road Duel', p: ['C2', 'Rim'] },
    { t: 'offroad', n: 'Mule Trail Raid', p: ['C1', 'Mine', 'Rim'] }, { t: 'offroad', n: 'Dune Run', p: ['S1', 'W'] }, { t: 'circuit', n: 'Desert Ring', p: ['a4,1', 'b0,1', 'b2,3', 'S3', 'S2', 'S1', 'a1,3'], laps: 1 }, { t: 'drift', n: 'Refinery Drift', p: ['i0,0', 'i2,0', 'i2,2', 'i0,2'], laps: 2, closed: 1 },
    { t: 'trial', n: 'Arch Trail Trial', p: ['Arch', 'C3'], off: 1 }, { t: 'street', n: 'Dusty Pines Streets', p: ['a0,0', 'a4,0', 'a4,3', 'a0,3'], laps: 3, closed: 1 }, { t: 'checkpoint', n: 'Parts Run', p: ['a2,2', 'H1', 'i1,1', 'b1,1'] }, { t: 'speed', n: 'Interstate Trap', p: ['W', 'a0,1'] },
  ],
});
const FL3 = [[-970, 555, 240, 36], [1385, 285, 220, 38], [460, 1340, 240, 40], [150, 420, 60, 36]];

/* 4 ───────────── COSTA SOLARA: coastal paradise island */
MAPS.push({
  id: 'solara', name: 'Costa Solara', sub: 'Coastal paradise', env: 'Ocean road, marina, villas, cliffs',
  desc: 'One island, one ring road, one long sunset. Marina town on the south shore, villas above it, cliffs and a spine of hills behind.',
  climate: { clear: 8, cloudy: 2, rain: 1 }, startHour: 17.6, arch: 'coast', flora: ['palm', 'broad', 'cypress'], tint: { grass: [1.05, 1.02, .7], rock: [1.12, 1, .86], sand: [1.12, 1.04, .88] }, water: 0, sea: [.01, .2, .25], snowLine: 999,
  base(x, z) {
    const a = Math.atan2(z, x), R = 1950 + 210 * Math.sin(a * 3 + 1) + 120 * Math.sin(a * 5 + 2.2) + 130 * f(x, z, 420, 3); const d = R - Math.hypot(x * 0.93, z * 1.12); const cliff = sstep(0.1, -0.7, Math.sin(a) + .25 * Math.sin(a * 4));
    let h = d < 0 ? Math.max(-22, d * .13) : 0; if (d > 0) h = lerp(sstep(0, 70, d) * 6 + sstep(60, 500, d) * 22, 26 * sstep(2, 26, d) + sstep(20, 400, d) * 26, cliff); const c = sstep(420, 1250, d); h += c * (30 + 330 * r(x, z, 1250, 6)) + sstep(150, 600, d) * 14 * f(x, z, 260, 4);
    const i2 = 300 + 40 * f(x, z, 100, 2) - Math.hypot(x - 1750, z - 1950); if (i2 > -160) h = Math.max(h, i2 < 0 ? Math.max(-22, i2 * .16) : sstep(0, 60, i2) * 7 + sstep(60, 250, i2) * 20);
    for (const [cx, cz, Rr, y] of FL4) h = lerp(h, y, rad(x, z, cx, cz, Rr, 150)); return h;
  },
  surf(x, z, h, L) { return h < 5 ? S.sand : L.slope(x, z) > 0.85 ? S.rock : S.grass; },
  roads(b) {
    b.grid({ id: 'm', xs: range(-420, 420, 120), zs: range(980, 1340, 120), y: 6.5, avZ: [2], style: 'coast' }); b.grid({ id: 'v', xs: range(-1440, -1180, 86), zs: range(420, 600, 90), y: 30, style: 'coast' }); b.grid({ id: 'w', xs: range(1160, 1420, 86), zs: range(-140, 40, 90), y: 32, style: 'coast' });
    const n = (...a) => b.node(...a); n('SE', 1250, 1130); n('Isle', 1700, 1880); n('NE', 1350, -950); n('N', 200, -1450); n('NW', -1200, -980); n('W', -1720, 60); n('SW', -1100, 1080); n('Peak', 100, -200); n('P2', -600, 200); n('P3', 640, 330); n('Cape', 1830, 420); n('Villa', -120, 720);
    b.path('highway', ['m7,2', [600, 1230], [900, 1220], 'SE', [1480, 860], 'Cape', [1800, 60], [1720, -380], [1560, -700], 'NE', [1000, -1220], [600, -1420], 'N', [-260, -1440], [-760, -1260], 'NW', [-1500, -640], [-1680, -280], 'W', [-1700, 420], [-1480, 800], 'SW', [-820, 1200], [-600, 1235], 'm0,2'], { name: 'Ocean Ring', bridgeAt: 9 });
    b.path('highway', ['SE', [1400, 1380], [1540, 1620], 'Isle'], { raise: [[1420, 1450, 160, 15]], name: 'Isle Bridge' }); b.path('dirt', ['Isle', [1840, 1960], [1800, 2080], [1660, 2040], 'Isle'].slice(0, 4), { name: 'Isle loop' });
    b.path('rural', ['W', [-1600, 300], [-1520, 420], 'v0,0'], {}); b.path('mountain', ['v3,0', [-980, 330], 'P2'], { nocarve: 1, tunnelAt: 14, name: 'Alba Tunnel' }); b.path('rural', ['w3,1', [1560, 0], [1700, 60], [1800, 60]].slice(0, 3).concat([[1806, 90]]), {}); b.path('mountain', ['w0,1', [960, 40], [800, 180], 'P3'], {});
    b.path('mountain', ['m3,0', [-80, 850], 'Villa', { hp: [-140, 660, -540, 260], n: 5, w: 90 }, 'P2'], { name: 'Villa Hairpins' }); b.path('mountain', ['P2', [-420, 40], { hp: [-380, 0, 20, -180], n: 4, w: 90 }, 'Peak', [280, -40], [420, 180], 'P3'], { name: 'Solara Spine' }); b.path('mountain', ['P3', [640, 560], { hp: [620, 600, 360, 900], n: 4, w: 80 }, 'm6,0'], {});
    b.path('mountain', ['Peak', [60, -420], { hp: [80, -480, 180, -1200], n: 7, w: 110 }, [200, -1300], 'N'], { name: 'North Face' }); b.path('gravel', ['NW', [-900, -620], [-700, -250], 'P2'], { name: 'Goat path' }); b.path('gravel', ['P3', [900, -300], [1050, -700], 'NE'], {});
  },
  spots: [['Solara Peak', 'Peak'], ['Cape Light', 'Cape'], ['Marina Promenade', 'm3,2'], ['Hidden Isle', 'Isle'], ['Villa Terrace', 'Villa'], ['North Cliffs', 'N'], ['Port Alba', 'v1,1'], ['San Remo Heights', 'w1,1']],
  start: ['m6,2', 'm5,2'], garages: ['m4,1', 'v1,1'], shops: ['m2,2', 'w1,1'],
  events: [
    { t: 'sprint', n: 'Cape to Cliffs', p: ['SE', 'Cape', 'NE', 'N'] }, { t: 'circuit', n: 'Marina Grand Prix', p: ['m0,0', 'm7,0', 'm7,2', 'm5,2', 'm5,3', 'm0,3'], laps: 2 }, { t: 'circuit', n: 'Ocean Ring Endurance', p: ['m7,2', 'SE', 'Cape', 'NE', 'N', 'NW', 'W', 'SW', 'm0,2'], laps: 1 }, { t: 'touge', n: 'Villa Hairpins', p: ['m3,0', 'P2'] },
    { t: 'mountain', n: 'North Face Climb', p: ['N', 'Peak'] }, { t: 'drift', n: 'Solara Spine Drift', p: ['P2', 'Peak', 'P3'] }, { t: 'trial', n: 'Isle Bridge Trial', p: ['m7,2', 'SE', 'Isle'] }, { t: 'drag', n: 'Promenade Drag', p: ['m0,2', 'm7,2'], len: 800 }, { t: 'offroad', n: 'Goat Path', p: ['NW', 'P2'] }, { t: 'street', n: 'Port Alba Streets', p: ['v0,0', 'v3,0', 'v3,2', 'v0,2'], laps: 3, closed: 1 }, { t: 'checkpoint', n: 'Yacht Club Errand', p: ['m2,2', 'v1,1', 'Villa', 'm6,3'] }, { t: 'speed', n: 'Ocean Trap', p: ['Cape', 'NE'] },
  ],
});
const FL4 = [[0, 1160, 460, 6.5], [-1311, 510, 190, 30], [1289, -50, 190, 32]];

/* 5 ───────────── BLACKPINE WILDS: off-road wilderness */
MAPS.push({
  id: 'blackpine', name: 'Blackpine Wilds', sub: 'Off-road wilderness', env: 'Mud, rock, rivers, dunes, forest',
  desc: 'Trails first, tarmac last. Ford the river, climb the shale, cross the dunes, and bring something with clearance.',
  climate: { cloudy: 3, clear: 4, rain: 4, fog: 3 }, startHour: 8, arch: 'camp', flora: ['pine', 'pine', 'spruce', 'dead'], tint: { grass: [.8, .88, .6], rock: [.82, .84, .86], sand: [1.08, .98, .78] }, water: 0, sea: [.05, .1, .08], snowLine: 330,
  base(x, z) {
    let h = 26 + 44 * f(x, z, 620, 5) + 9 * f(x, z, 110, 4); const mt = sstep(200, -1500, z + 220 * f(x, z, 700, 2)) * sstep(-2600, -900, x + 400); h += mt * (30 + 420 * r(x, z, 1250, 6)); h = Math.max(h, 5 + 5 * f(x, z, 130, 3));
    const du = sstep(-900, -1450, x) * sstep(300, 800, z); const dn = 22 + 17 * Math.pow(Math.abs(Math.sin(x / 95 + z / 260 + 2.4 * f(x, z, 420, 2))), 1.5) + 4 * f(x, z, 90, 2); h = lerp(h, dn, du);
    const riv = Math.abs(z - 420 - 230 * Math.sin(x / 460) - 60 * Math.sin(x / 170)) + 22 * f(x, z, 90, 2); const k = sstep(-1500, -900, x); h = lerp(h, lerp(-0.55 - 1.4 * sstep(20, 4, riv) * (0.5 + 0.5 * Math.sin(x / 90)), h, sstep(16, 100, riv)), k);
    const lk = Math.hypot(x - 1750, (z - 1150) * 1.3) + 70 * f(x, z, 260, 3); h = lerp(-14, h, sstep(260, 460, lk)); for (const [cx, cz, R, y] of FL5) h = lerp(h, y, rad(x, z, cx, cz, R, 120)); return h;
  },
  surf(x, z, h, L) { if (h > 330) return S.snow; if (sstep(-900, -1450, x) * sstep(300, 800, z) > .4) return S.sand; if (L.slope(x, z) > 0.75) return S.rock; if (h < 4.5) return S.gravel; return f(x, z, 60, 3) > .13 ? S.mud : S.grass; },
  roads(b) {
    b.grid({ id: 'k', xs: [420, 510, 600], zs: [800, 885, 970], y: 24, style: 'camp' }); const n = (...a) => b.node(...a);
    n('G1', -300, 950); n('G2', -950, 1500); n('Du', -1900, 1300); n('Dn', -2150, 500); n('R1', -520, -150); n('R2', 640, 180); n('R3', 1400, 200); n('T1', -700, -900); n('Top', 100, -1700); n('T3', 1100, -1250); n('T4', 1850, -700); n('Lk', 2150, 700); n('L2', 1500, 1650); n('So', 300, 1950); n('Hw', 2450, -300); n('Cmp', -1700, -500);
    b.path('rural', ['k2,1', [820, 900], [1080, 760], [1330, 480], 'R3', [1750, 60], [2100, -220], 'Hw'], { name: 'Ranger Highway' }); b.path('rural', ['k0,1', [120, 920], 'G1', [-600, 1150], 'G2'], {}); b.path('rural', ['k1,2', [520, 1250], [430, 1600], 'So'], {});
    b.path('mud', ['k1,0', [560, 600], [620, 400], 'R2', [500, -60], [100, -160], 'R1'], { ford: 1, name: 'Bog Crossing' }); b.path('dirt', ['R1', [-480, 200], [-400, 560], 'G1'], { ford: 1, name: 'Ford Trail' }); b.path('gravel', ['R2', [960, 120], 'R3'], {});
    b.path('dirt', ['R1', [-640, -450], 'T1', { hp: [-660, -960, 20, -1620], n: 7, w: 100 }, 'Top'], { name: 'Shale Climb', noTunnel: 1 }); b.path('gravel', ['Top', [420, -1780], [800, -1500], 'T3', [1450, -1080], 'T4', [2050, -480], 'Hw'], { name: 'High Traverse' }); b.path('dirt', ['T3', [1000, -800], [820, -300], 'R2'], { noTunnel: 1 });
    b.path('dirt', ['G2', [-1400, 1500], 'Du', [-2200, 950], 'Dn', [-2050, 0], 'Cmp', [-1250, -350], 'R1'], { name: 'Dune Traverse', noTunnel: 1 }); b.path('mud', ['T1', [-1150, -850], 'Cmp'], { noTunnel: 1, name: 'Deadwood Mud' }); b.path('gravel', ['R3', [1850, 450], 'Lk', [2180, 1150], [1900, 1520], 'L2', [1000, 1800], 'So', [-300, 1850], 'G2'], { name: 'Lake Loop' }); b.path('dirt', ['Dn', [-1700, 800], [-1300, 1150], 'G2'], { name: 'Hidden dunes cut' });
  },
  spots: [['Blackpine Summit', 'Top'], ['Ranger Station', 'k1,1'], ['Great Dunes', 'Du'], ['Bog Crossing', 'R2'], ['Lake Camp', 'L2'], ['Deadwood Camp', 'Cmp'], ['Shale Gate', 'T1'], ['High Traverse', 'T4']],
  start: ['k0,1', 'k1,1'], garages: ['k1,2'], shops: ['k1,1'],
  events: [
    { t: 'offroad', n: 'Shale Climb', p: ['R1', 'T1', 'Top'] }, { t: 'offroad', n: 'Bog Crossing', p: ['k1,0', 'R2', 'R1', 'G1'] }, { t: 'offroad', n: 'Dune Traverse', p: ['G2', 'Du', 'Dn'] }, { t: 'mountain', n: 'High Traverse', p: ['Top', 'T3', 'T4', 'Hw'] }, { t: 'circuit', n: 'Lake Loop Rally', p: ['R3', 'Lk', 'L2', 'So', 'k1,2', 'k2,1'], laps: 1 }, { t: 'sprint', n: 'Ranger Highway', p: ['k2,1', 'R3', 'Hw'] },
    { t: 'trial', n: 'Ford Trail Trial', p: ['R1', 'G1', 'k0,1'], off: 1 }, { t: 'drift', n: 'Deadwood Slide', p: ['T1', 'Cmp', 'R1'] }, { t: 'checkpoint', n: 'Rescue Run', p: ['k1,1', 'L2', 'So', 'G2'] }, { t: 'drag', n: 'Ranger Drag', p: ['k2,1', 'R3'], len: 600 }, { t: 'speed', n: 'Ranger Trap', p: ['R3', 'Hw'] },
  ],
});
const FL5 = [[510, 885, 150, 24], [-1700, -500, 60, 40], [1500, 1650, 60, 14]];

/* 6 ───────────── IRONSPINE: rock-climbing country */
/* rock mounts made for climbing: [node id, name, x, z, foot radius, height, difficulty 1-3, side of the way up (degrees), road node] */
const MOUNTS = [
  ['p1', 'Pebble', 470, 1430, 120, 24, 1, 200, 'PG'], ['p2', 'Knuckle', 330, 1880, 135, 48, 1, 250, 'PG'], ['p3', 'Anvil', -330, 1540, 150, 74, 2, 10, 'PG'], ['p4', 'Molar', -250, 2090, 165, 96, 2, 300, 'PG'], ['p5', 'Old Widow', -900, 2150, 200, 128, 3, 80, 'Wid'],
  ['t1', 'Titan', -2950, 250, 310, 200, 3, 30, 'TitB'], ['t2', 'Broken Tooth', -2500, -2450, 240, 150, 3, 20, 'TooB'], ['t3', 'Summit King', 250, -3250, 360, 235, 3, 100, 'KinB'], ['t4', 'The Citadel', 2850, -2350, 290, 180, 3, 160, 'CitB'], ['t5', 'Big Sister', 2800, 1950, 190, 112, 2, 210, 'SisB'], ['t6', 'Little Sister', 2480, 2380, 150, 78, 2, 280, 'SisB'],
  /* the outer ring: taller and steeper again */
  ['m1', 'Colossus', 4250, -150, 430, 320, 3, 180, 'O1'], ['m2', 'The Splinter', 3950, -3900, 230, 175, 3, 140, 'O2'], ['m3', 'Widowmaker', 450, -4560, 330, 250, 3, 90, 'O3'], ['m4', 'Iron Crown', -3950, -4050, 360, 265, 3, 40, 'O4'], ['m5', 'Thunderhead', -4450, -500, 380, 285, 3, 0, 'O5'],
  ['m6', 'Old Goat', -4100, 3500, 260, 170, 2, 325, 'O6'], ['m7', 'The Anchor', -700, 4380, 220, 128, 2, 270, 'O7'], ['m8', 'Giant Stairs', 2300, 4330, 280, 205, 3, 255, 'O8'], ['m9', 'Twin Fang', 4380, 3320, 250, 185, 3, 205, 'O9'],
];
const mount = (x, z) => { let h = 0; for (const [, , cx, cz, R, H] of MOUNTS) { const d = Math.hypot(x - cx, z - cz); if (d > R * 1.15) continue; const t = Math.min(1, Math.max(0, (R - d * (1 + .22 * f(x, z, 90, 3))) / (R * .84))), n = Math.max(3, Math.round(H / 14)), q = t * n, s = (Math.floor(q) + sstep(.3, .8, q % 1)) / n; h = Math.max(h, H * (t * .55 + s * .45)); } return h; };

MAPS.push({
  id: 'ironspine', size: 60, mounts: MOUNTS, name: 'Ironspine', sub: 'Rock climbing', env: 'Rock mounts, boulders, ledges, slabs',
  desc: 'Twenty rock mounts built for climbing, from Pebble by the camp to Colossus on the eastern rim, 320 metres from foot to summit. Trails over ledges, slabs, stairs, twisters and boulder fields, a slot canyon and a haul road right round the edge. Pick 4LLc and take it slow.',
  climate: { clear: 8, cloudy: 3, rain: 1 }, startHour: 9.6, arch: 'camp', flora: ['pine', 'scrub', 'dead'], tint: { grass: [.98, .92, .7], rock: [.76, .65, .55], sand: [.66, .55, .43] }, water: -60, dry: 1, sea: [.05, .1, .1], snowLine: 999, offroad: 1,
  parks: [['Camp2', 62], ['Kitchen', 70], ['Slab', 70], ['Crown', 46], ['North', 60], ['PG', 46], ['TitB', 90], ['Bas', 110], ['TooB', 70], ['CitB', 70], ['O1', 70], ['O3', 60], ['O4', 80], ['O6', 90], ['O8', 60], ['Nar', 80]],
  base(x, z) {
    let h = 64 + 26 * f(x, z, 760, 4) + 6 * f(x, z, 120, 3) + 5 * r(x, z, 74, 3); const w = 90 * f(x, z, 420, 3); const cr = Math.hypot(x * .95, z + 760) + w; if (cr < 1050) h += sstep(1000, 90, cr) * 165 + sstep(1050, 300, cr) * 70 * r(x, z, 520, 5);
    const D = Math.hypot(x, z), k1 = sstep(1500, 2400, D + w) * sstep(3300, 2500, D), M = Math.max(Math.abs(x), Math.abs(z)), k2 = sstep(4900, 5800, M + w * .8), k3 = sstep(2900, 3700, D + w) * sstep(5300, 4300, M); if (k3) h += k3 * 85 * r(x, z, 1050, 5); if (k1) h += k1 * 70 * r(x, z, 900, 5); if (k2) h += k2 * (60 + 380 * r(x, z, 1150, 6)); const fin = f(x, z, 230, 3); h += 34 * sstep(.1, .2, fin) + 22 * sstep(.24, .3, fin);
    if (Math.abs(x + 1010) < 300 && Math.abs(z + 250) < 700) { const gl = Math.abs(x + 1010 + 120 * Math.sin(z / 260)) + 30 * f(x, z, 110, 2); h -= sstep(120, 30, gl) * sstep(700, 200, Math.abs(z + 250)) * 34; }
    if (Math.abs(x - 3350) < 550 && Math.abs(z + 1500) < 1000) { /* the Narrows: a slot canyon with steep walls */ const gl = Math.abs(x - 3350 - 130 * Math.sin(z / 210)) + 16 * f(x, z, 70, 2), e = sstep(1000, 700, Math.abs(z + 1500)); h += sstep(400, 150, gl) * e * 26; h -= sstep(48, 16, gl) * e * 62; }
    for (const [cx, cz, R, y] of FL6) h = lerp(h, y, rad(x, z, cx, cz, R, 130)); return h + mount(x, z);
  },
  surf(x, z, h, L) { return L.slope(x, z) > .42 ? S.rock : f(x, z, 90, 3) > .02 ? S.dirt : S.sand; },
  roads(b) {
    b.grid({ id: 'k', xs: [-90, 0, 90], zs: [900, 985, 1070], y: 66, style: 'camp' }); const n = (...a) => b.node(...a); const T = (l, name, hard, mix) => b.path('trail', l, { name, noTunnel: 1, bridgeAt: 999, nocarve: 0, hard, mix });
    n('Hub', 0, 600); n('Camp2', -420, 860); n('Kitchen', -640, 330); n('Stairs', 620, 380); n('Gulch', -1040, -260); n('Slab', 1120, -220); n('Wall', 60, -40); n('Crown', 0, -760); n('North', 60, -1640); n('NW', -950, -1330); n('NE', 980, -1330); n('East', 2300, 700); n('Mid', 480, -420);
    n('PG', 60, 1640); n('Wid', -640, 2420); n('Bas', -1850, 2350); n('TitB', -2480, 560); n('TooB', -2130, -2260); n('KinB', 160, -2720); n('CitB', 2330, -2130); n('SisB', 2420, 1900);
    n('O1', 3560, -150); n('O2', 3450, -3330); n('O3', 450, -4060); n('O4', -3380, -3560); n('O5', -3830, -500); n('O6', -3600, 3120); n('O7', -700, 3930); n('O8', 2120, 3800); n('O9', 3760, 2960); n('Nar', 3350, -2420); n('NaS', 3350, -620);
    b.path('gravel', ['k1,0', [0, 760], 'Hub'], { name: 'Camp road' }); b.path('gravel', ['Hub', [-260, 520], 'Kitchen', [-900, 120], 'Gulch', [-1180, -760], 'NW', [-440, -1600], 'North'], { name: 'Haul road west', noTunnel: 1, bridgeAt: 999 }); b.path('gravel', ['Hub', [280, 520], 'Stairs', [950, 180], 'Slab', [1260, -760], 'NE', [520, -1600], 'North'], { name: 'Haul road east', noTunnel: 1, bridgeAt: 999 });
    b.path('rural', ['k2,1', [360, 980], [900, 900], [1500, 820], 'East'], { name: 'Camp highway' }); b.path('gravel', ['k0,1', [-240, 960], 'Camp2'], {});
    const O = { noTunnel: 1, bridgeAt: 999 }; b.path('gravel', ['k1,2', [20, 1260], [110, 1450], 'PG'], { ...O, name: 'Mount road' }); b.path('gravel', ['PG', [20, 1880], [-20, 2230], [-300, 2440], 'Wid', [-1200, 2520], 'Bas'], { ...O, name: 'Basin road' }); b.path('gravel', ['Bas', [-2350, 1850], [-2550, 1200], 'TitB', [-2420, -200], [-2360, -1100], 'TooB'], { ...O, name: 'Titan road' }); b.path('gravel', ['TooB', [-1500, -2600], [-700, -2760], 'KinB', [900, -2700], [1700, -2380], 'CitB'], { ...O, name: 'Kings road' }); b.path('gravel', ['CitB', [2350, -1300], [2560, -300], 'East', [2480, 1300], 'SisB'], { ...O, name: 'Eastern haul' }); b.path('gravel', ['SisB', [1800, 2080], [1000, 1900], [520, 1680], 'PG'], { ...O, name: 'Sisters road' });
    b.path('gravel', ['Gulch', [-1600, -60], [-2100, 260], 'TitB'], O); b.path('gravel', ['NW', [-1500, -1800], 'TooB'], O); b.path('gravel', ['North', [120, -2150], 'KinB'], O); b.path('gravel', ['NE', [1600, -1800], 'CitB'], O);
    b.path('gravel', ['O1', [3800, 900], [3700, 2000], 'O9', [3100, 3480], 'O8', [700, 3820], 'O7', [-2100, 3700], 'O6', [-3900, 1900], [-3800, 700], 'O5', [-3750, -1900], 'O4', [-1600, -3980], 'O3', [2000, -4020], 'O2'], { ...O, name: 'Rim road' }); b.path('gravel', ['O2', [3950, -2500], [3960, -1200], 'O1'], { ...O, name: 'Canyon rim road' });
    b.path('gravel', ['East', [2950, 420], 'O1'], O); b.path('gravel', ['CitB', [2380, -2700], [2800, -3080], 'O2'], O); b.path('gravel', ['TooB', [-2040, -2820], [-2620, -3380], 'O4'], O); b.path('gravel', ['TitB', [-2420, -60], [-2900, -420], 'O5'], O); b.path('gravel', ['Bas', [-2800, 2800], 'O6'], O); b.path('gravel', ['Wid', [-560, 3150], 'O7'], O); b.path('gravel', ['SisB', [2050, 2700], [1950, 3300], 'O8'], O); b.path('gravel', ['KinB', [-420, -3300], 'O3'], O); b.path('gravel', ['O2', 'Nar'], O); b.path('gravel', ['NaS', 'O1'], O);
    MOUNTS.forEach(([id, name, x, z, R, H, hard, a, to], i) => { const A = a / 57.2958, B = A + 2.3, P = (g, d, s = 0) => [x + Math.cos(g) * R * d - Math.sin(g) * R * s, z + Math.sin(g) * R * d + Math.cos(g) * R * s], w = i % 2 ? .13 : -.13, mix = [['ledge', 'garden', 'twist', 'stairs'], ['garden', 'stairs', 'notch', 'slab'], ['slab', 'ledge', 'twist', 'notch']]; const m = (k, p) => n(id + k, p[0], p[1]); m('a', P(A, 1.16)); m('', [x, z]); m('b', P(B, 1.16));
      b.path('gravel', [to, id + 'a'], O); const T2 = (l, nm, mix) => b.path('trail', l, { name: nm, noTunnel: 1, bridgeAt: 999, nocarve: 1, grade: Math.min(.86, Math.max(.62, H / R * 1.04)), hard, mix }); T2([id + 'a', P(A, .72, w), P(A, .36, -w), id], name, mix[i % 3]); T2([id, P(B, .36, w), P(B, .72, -w), id + 'b'], name + ' far side', mix[(i + 1) % 3]); b.path('dirt', [id + 'b', P(A + 1.5, 1.24), P(A + .75, 1.26), id + 'a'], { ...O, nocarve: 1 }); });
    T(['Camp2', [-520, 700], [-500, 540], 'Kitchen'], 'First Steps', 1, ['garden', 'ledge']); T(['Kitchen', [-700, 90], [-620, -140], [-800, -300], 'Gulch'], "Giant's Kitchen", 2, ['garden', 'notch', 'garden', 'slab']); T(['Hub', [70, 380], [-30, 180], 'Wall'], 'Stairway', 2, ['ledge', 'garden', 'ledge']);
    T(['Wall', [160, -230], [20, -420], [110, -600], 'Crown'], 'The Wall', 3, ['ledge', 'slab', 'notch', 'ledge']); T(['Gulch', [-720, -420], [-520, -640], [-260, -660], 'Crown'], 'Cracker Gulch', 3, ['notch', 'garden', 'ledge']); T(['Crown', [170, -980], [40, -1240], [140, -1450], 'North'], 'Whaleback', 2, ['slab', 'garden', 'slab', 'notch']); T(['Stairs', [700, 60], [520, -180], 'Mid', [260, -640], 'Crown'], 'Knife Slabs', 2, ['slab', 'ledge', 'garden']); T(['Mid', [760, -380], 'Slab'], 'Balcony', 1, ['slab', 'garden']); T(['Nar', [3350 + 130 * Math.sin(-2120 / 210), -2120], [3350 + 130 * Math.sin(-1800 / 210), -1800], [3350 + 130 * Math.sin(-1500 / 210), -1500], [3350 + 130 * Math.sin(-1200 / 210), -1200], [3350 + 130 * Math.sin(-900 / 210), -900], 'NaS'], 'The Narrows', 3, ['garden', 'twist', 'notch', 'stairs', 'garden']);
  },
  spots: [['The Crown', 'Crown'], ["Giant's Kitchen", 'Kitchen'], ['Base Camp', 'k1,1'], ['Gulch Gate', 'Gulch'], ['Slab City', 'Slab'], ['Foot of the Wall', 'Wall'], ['Whaleback End', 'North'], ['Balcony View', 'Mid'], ['The Narrows', 'Nar'], ...MOUNTS.map(m => [m[1], m[0]])],
  start: ['k1,2', 'PG'], garages: ['k1,2', 'North'], shops: ['k1,1'],
  events: [
    { t: 'crawl', n: 'First Steps', p: ['Camp2', 'Kitchen'], v: 3.4 }, { t: 'crawl', n: 'Stairway', p: ['Hub', 'Wall'], v: 2.8 }, { t: 'crawl', n: "Giant's Kitchen", p: ['Kitchen', 'Gulch'], v: 2.8 }, { t: 'crawl', n: 'The Wall', p: ['Wall', 'Crown'], v: 2.3 }, { t: 'crawl', n: 'Cracker Gulch', p: ['Gulch', 'Crown'], v: 2.3 }, { t: 'crawl', n: 'Knife Slabs', p: ['Stairs', 'Mid', 'Crown'], v: 2.6 }, { t: 'crawl', n: 'Whaleback Descent', p: ['Crown', 'North'], v: 2.9 },
    ...MOUNTS.map(m => ({ t: 'crawl', n: m[1], p: [m[0] + 'a', m[0], m[0] + 'b'], v: [0, 2.6, 2.3, 2][m[6]] })), { t: 'offroad', n: 'Titan Haul', p: ['PG', 'Bas', 'TitB', 'TooB'] }, { t: 'offroad', n: 'Kings Run', p: ['TooB', 'KinB', 'CitB', 'East'] }, { t: 'crawl', n: 'The Narrows', p: ['Nar', 'NaS'], v: 2.3 }, { t: 'offroad', n: 'Rim Run East', p: ['O2', 'O1', 'O9', 'O8'] }, { t: 'offroad', n: 'Rim Run West', p: ['O7', 'O6', 'O5', 'O4'] },
    { t: 'crawl', n: 'Camp to Crown', p: ['Hub', 'Wall', 'Crown'], v: 2.5 }, { t: 'offroad', n: 'Haul Road Loop', p: ['Hub', 'Kitchen', 'Gulch', 'NW', 'North'] }, { t: 'trial', n: 'East Haul Trial', p: ['Hub', 'Stairs', 'Slab', 'NE'], off: 1 },
  ],
});
const FL6 = [[0, 985, 190, 66], [-420, 860, 100, 68], [0, -760, 60, 262], [1120, -220, 90, 84], [-640, 330, 90, 74], [60, -1640, 80, 92]];

/* 7 ───────────── SKARNFELL: deep winter. Every height here comes from base(), which the drawn ground and the tyres both read */
/* climbing hills: level (0 = a mountain without a number), id, name, x, z, height, steepness in degrees, side of the way up in degrees, road node, floor, rocks 0-3, what lies on the way up */
const LV = [
  [1, 'l1', 'Bunny Hill', 3270, 1100, 30, 12, 0, 'V1', 0], [2, 'l2', 'Snowdrift', 4090, 1100, 45, 17, 180, 'V1', 0], [3, 'l3', 'Cold Shoulder', 3270, 1950, 64, 22, 0, 'V2', 1, ['garden']], [4, 'l4', 'Frostbite', 4090, 1950, 88, 26, 180, 'V2', 1, ['ledge', 'garden']],
  [5, 'l5', 'White Knuckle', 3270, -560, 112, 30, 0, 'V3', 1, ['garden', 'twist', 'ledge']], [6, 'l6', 'Avalanche', 4090, -560, 160, 37, 180, 'V3', 2], [7, 'l7', 'The Icebreaker', 3270, -1420, 240, 84, 0, 'V4', 3], [8, 'l8', 'Death Zone', 4090, -1420, 320, 86, 180, 'V4', 3], [9, 'l9', 'The Overhang', 3270, -2280, 270, 124, 0, 'V5', 3], [10, 'l10', 'Upside Down', 4090, -2280, 310, 163, 180, 'V5', 3],
  [0, 'y1', 'Ymir', -3720, -780, 290, 33, 60, 'WX', 2, ['garden', 'ledge']], [0, 'y2', 'Grey Widow', -3700, 1560, 225, 29, 300, 'WX', 1, ['garden']], [0, 'y3', 'Old Frost', -500, 3560, 190, 25, 0, 'SX', 1, ['garden', 'twist']], [0, 'y4', 'Wolf Tooth', 1950, 3560, 260, 37, 180, 'SX', 3, ['ledge', 'garden', 'twist']],
].map(([lv, id, n, x, z, H, deg, a, to, hard, mix]) => { const A = a / 57.2958, o = { lv, id, n, x, z, H, to, hard, mix, ax: Math.cos(A), az: Math.sin(A), y: lv ? 74 : z > 3000 ? 96 : 92 }; if (lv > 6) { /* a climbing wall (wall.js) with a hill behind it. top: flat radius, fr sd bk: ground covered by the front, the flanks and the back */ const P = profile(lv), top = P.rf - P.t1; return { ...o, wall: P, deg: P.max, sl: 50, R: P.rf, top, fr: P.t1 - P.t0, sd: H / Math.tan(.9), bk: H / Math.tan(.7) }; } const run = H / Math.tan(deg / 57.2958); return { ...o, deg, run, R: run + 20 }; });
/** height added by the hills, and how far the ground round them is levelled. The way up is a straight even slope; the far side is half as steep again as long */
const hills = (x, z, h) => { for (const c of LV) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (c.wall) { const big = c.top + c.bk; if (d > big + 200) continue; const u = dx * c.ax + dz * c.az, w = dx * -c.az + dz * c.ax, pad = sstep(60, 32, Math.abs(w)) * sstep(-20, 0, u) * sstep(c.R + 120, c.R + 70, u); h = lerp(h, c.y + 5 * (1 - pad) * f(x, z, 140, 2), sstep(big + 190, big + 20, d)); const q = d > 1 ? u / d : 1, fr = sstep(.80, .90, q), run = lerp(lerp(c.sd, c.bk, sstep(-.1, -.7, q)), c.fr, fr), t = (d - c.top) / run * (1 + (1 - fr) * .16 * f(x, z, 70, 3)); const A = .05, B = lerp(.05, .24, fr); if (t >= 1 + B) continue; const s = t < 0 ? 0 : t < A ? t * t / A / 2 : t < 1 - B ? t - A / 2 : 1 - A / 2 - (1 + B - t) ** 2 / B / 4; h += c.H * (1 - Math.min(1, s / (1 - A / 2))) + (1 - fr) * sstep(0, .2, t) * sstep(1, .7, t) * 9 * r(x, z, 46, 3); continue; } if (d > c.R * 1.55 + 260) continue; h = lerp(h, c.y + 5 * f(x, z, 140, 2), sstep(c.R * 1.5 + 250, c.R * 1.5 + 30, d)); const q = d > 1 ? (dx * c.ax + dz * c.az) / d : 1, k = 1 + .5 * sstep(.55, -.5, q), side = sstep(.985, .90, q), t = (d - 20) / (c.run * k) * (1 + side * .16 * f(x, z, 70, 3)); const A = .09, B = .13; if (t >= 1 + B) continue; /* round at the lip and at the foot */ const s = t < 0 ? 0 : t < A ? t * t / A / 2 : t < 1 - B ? t - A / 2 : 1 - A / 2 - (1 + B - t) ** 2 / B / 4; h += c.H * (1 - Math.min(1, s / (1 - A / 2))) + side * sstep(0, .2, t) * sstep(1, .7, t) * (2 + c.hard * 2.4) * r(x, z, 46, 3); } return h; };
const ICE = 30, FL7 = [[-656, 500, 190, 47], [2080, -1500, 80, 196], [-1500, -1650, 70, 214], [900, 2150, 70, 92]];
MAPS.push({
  id: 'skarnfell', size: 48, rev: .1, climbs: LV, name: 'Skarnfell', sub: 'Deep winter', env: 'Packed snow, powder, frozen lake, high peaks',
  desc: 'A mountain valley in the middle of winter. Ploughed roads between snow banks, forest trails under spruce, open powder and a lake frozen solid. East of the valley stand ten climbing hills with signs, from Level 1 to Level 10, and four wild mountains stand further out. From Level 6 on, tall boulders leave one winding way up. Levels 7 and 8 are almost vertical rock and need 4LLcc. Levels 9 and 10 lean over backwards until the car hangs upside down, and only 4LLccc holds on.',
  climate: { flurry: 5, clear: 4, snow: 3, cloudy: 3, fog: 1 }, startHour: 14.3, sun: .5, winter: 1, ice: ICE, arch: 'alpine', flora: ['spruce', 'spruce', 'spruce', 'pine', 'dead'], tint: { grass: [.72, .8, .72], rock: [.86, .9, .97], sand: [.9, .93, .97] }, water: -60, dry: 1, sea: [.1, .2, .25], snowLine: -99,
  base(x, z) {
    const w = 150 * f(x, z, 900, 3), v1 = Math.abs(z - 420 - 190 * Math.sin(x / 900 + .4) + w), v2 = Math.abs(x + 1500 + 130 * Math.sin(z / 480) - w), v3 = Math.abs(x - 2050 + 120 * Math.sin(z / 560) + w), v4 = Math.hypot((x - 250) / 1.9, z - 1950) - 260;
    const val = Math.min(sstep(250, 1250, v1), sstep(150, 900, v2), sstep(150, 900, v3), sstep(0, 800, v4)), north = sstep(500, -1500, z);
    let h = 44 + 12 * f(x, z, 330, 4) + 4 * f(x, z, 90, 3) + val * (70 + lerp(330, 760, north) * r(x, z, 1300, 6)) + 26 * val * f(x, z, 130, 4) + sstep(900, 2300, z) * 40 + sstep(300, -1700, z) * 120 * (1 - val * .5);
    h += 5.5 * Math.pow(Math.abs(Math.sin(x / 74 + 1.7 * f(x, z, 260, 2))), 1.6) * sstep(.32, .05, val) * sstep(500, 760, Math.abs(z - 600)); /* wind-blown whalebacks on the open snowfields */
    const lk = Math.hypot((x - 780) / 1.6, z - 760 - .12 * (x - 780)) + 70 * f(x, z, 270, 3); h = lerp(ICE - 7, h, sstep(250, 470, lk)); if (lk > 440) h = Math.max(h, ICE + 3); h = Math.max(h, ICE); /* the ice: perfectly level, and the same number for the wheels */
    for (const [cx, cz, R, y] of FL7) h = lerp(h, y, rad(x, z, cx, cz, R, 130)); if (Math.abs(x) > 2300 || z > 2500) { /* the climbing valley in the east */ h = lerp(h, 74 + 5 * f(x, z, 140, 2), sstep(1050, 720, Math.abs(x - 3680)) * sstep(-3150, -2700, z) * sstep(2950, 2500, z)); h = hills(x, z, h); } return h;
  },
  surf(x, z, h, L) { return h > ICE + .3 && L.slope(x, z) > .95 ? S.rock : S.powder; },
  roads(b) {
    b.grid({ id: 's', xs: range(-782, -530, 84), zs: [424, 500, 576], y: 47, style: 'alpine' }); const n = (...a) => b.node(...a);
    n('W', -2850, 380); n('Ga', -1500, 180); n('Hut', -1500, -1650); n('Pass', 150, -2050); n('Cirq', 2080, -1500); n('Ea', 2050, 380); n('E', 2900, 300); n('Lw', 235, 700); n('Le', 1370, 800); n('Mid', 780, 745); n('Cn', 780, 540); n('Cs', 780, 960); n('Sh', 700, 1330); n('So', 900, 2150); n('Sw', -900, 1950); n('Ri', -520, -700); n('Bowl', 900, -900); n('Fo', -1900, 1200);
    b.path('plowed', ['W', [-2400, 420], [-1950, 300], 'Ga', [-1150, 330], 's0,1'], { name: 'Valley Road West' }); b.path('plowed', ['s3,1', [-250, 420], [80, 330], [520, 250], [1000, 250], [1520, 330], 'Ea', [2450, 420], 'E'], { name: 'Valley Road East' });
    b.path('snowpass', ['Ga', [-1540, -250], [-1430, -700], { hp: [-1450, -800, -1560, -1500], n: 5, w: 105 }, 'Hut'], { name: 'Storm Hairpins' }); b.path('snowpass', ['Hut', [-1100, -1850], [-650, -1900], [-250, -2130], 'Pass'], { name: 'High Traverse' }); b.path('snowpass', ['Pass', [600, -2180], [1100, -1950], [1600, -1780], 'Cirq'], { name: 'Glacier Balcony' }); b.path('snowpass', ['Cirq', { hp: [2100, -1360, 2000, -500], n: 6, w: 110 }, [2080, -120], 'Ea'], { name: 'Raven Descent' });
    b.path('snowroad', ['s2,2', [-560, 820], [-250, 980], [180, 1230], 'Sh', [1250, 1280], [1650, 1000], [1900, 700], 'Ea'], { name: 'Lakeshore' }); b.path('snowroad', ['s1,2', [-760, 900], [-860, 1400], 'Sw', [-400, 2180], [250, 2050], 'So'], { name: 'Spruce Road' });
    b.path('snowtrail', ['Sh', [820, 1600], [640, 1850], 'So'], { name: 'Woodcutter Trail', noTunnel: 1 }); b.path('snowtrail', ['Ga', [-1800, 520], [-2000, 850], 'Fo', [-1700, 1620], [-1250, 1850], 'Sw'], { name: 'Wolf Trail', noTunnel: 1 }); b.path('snowtrail', ['s1,0', [-690, 180], [-560, -250], 'Ri', [-350, -1150], [-120, -1650], 'Pass'], { name: 'Ridge Climb', noTunnel: 1, grade: .34 }); b.path('snowtrail', ['Ri', [-50, -640], [420, -720], 'Bowl', [1250, -560], [1350, -100], [1520, 330]], { name: 'Powder Bowl', noTunnel: 1 });
    b.path('iceroad', ['Lw', [330, 640], [520, 560], 'Cn', [1050, 590], [1270, 690], 'Le'], { name: 'Ice Road North' }); b.path('iceroad', ['Le', [1260, 890], [1020, 930], 'Cs', [540, 910], [350, 810], 'Lw'], { name: 'Ice Road South' }); b.path('iceroad', ['Cn', 'Mid', 'Cs'], { name: 'Ice Cross' });
    n('LV', 3680, 280); n('V1', 3680, 1100); n('V2', 3680, 1950); n('V3', 3680, -560); n('V4', 3680, -1420); n('V5', 3680, -2280); n('WX', -3330, 330); n('SX', 800, 3380);
    b.path('plowed', ['E', [3300, 270], 'LV'], { name: 'Level Road' }); b.path('snowroad', ['LV', 'V1', 'V2'], { name: 'Level Road South' }); b.path('snowroad', ['LV', 'V3', 'V4', 'V5'], { name: 'Level Road North' }); b.path('snowroad', ['W', [-3100, 370], 'WX'], { name: 'Giants Road' }); b.path('snowroad', ['Sw', [-820, 2500], [-300, 2960], [300, 3200], 'SX'], { name: 'South Forest Road', noTunnel: 1, bridgeAt: 999 }); b.path('snowtrail', ['V2', [3640, 2500], [3200, 3000], [2700, 2900], [1800, 2820], [1150, 3050], 'SX'], { name: 'Long Snow Trail', noTunnel: 1 });
    for (const c of LV) { const P = (d, s = 0) => [c.x + c.ax * d - c.az * s, c.z + c.az * d + c.ax * s]; const O = { noTunnel: 1, bridgeAt: 999 }; n(c.id + 'a', ...P(c.R + 26)); n(c.id, c.x, c.z); n(c.id + 'b', ...P(c.wall ? -(c.top + c.bk + 24) : -(c.run * 1.5 + 60))); b.path('snowtrail', [c.to, c.id + 'a'], { ...O, name: c.lv ? 'Level ' + c.lv : c.n }); const C = { ...O, nocarve: 1, hard: c.hard, mix: c.mix, lv: c.lv, hill: c, name: c.lv ? 'Level ' + c.lv + ': ' + c.n : c.n }; if (!c.wall) b.path('snowclimb', [c.id + 'a', P(c.R * .5), c.id], C); b.path('snowclimb', [c.id, P(c.wall ? -(c.top + c.bk * .5) : -c.run * .75), c.id + 'b'], { ...C, hard: 0, name: c.n + ' way down' }); const w = c.wall ? c.top + c.sd + 45 : c.run * 1.5 + 70; b.path('snowtrail', c.wall ? [c.id + 'b', P(-(c.top + c.bk * .85), w * .7), P(-c.bk * .35, w), P(c.R * .7, w * .92), c.id + 'a'] : [c.id + 'b', P(-c.run * .75, w), P(c.run * .3, w * .92), c.id + 'a'], { ...O, name: c.n + ' loop' }); }
    b.path('snowroad', ['Lw', [60, 640], [-120, 560], [-330, 520], 's3,1'], { name: 'Lake Gate' }); b.path('snowroad', ['Le', [1480, 900], [1650, 1000]], {});
  },
  spots: [['Skarn Village', 's1,1'], ['Frozen Lake', 'Mid'], ['Storm Hut', 'Hut'], ['Skarn Pass', 'Pass'], ['Glacier Cirque', 'Cirq'], ['Powder Bowl', 'Bowl'], ['Wolf Camp', 'Fo'], ['Woodcutter Lodge', 'So'], ['Climbing Valley', 'LV'], ...LV.map(c => [c.lv ? 'Level ' + c.lv + ' ' + c.n : c.n, c.id])],
  start: ['s3,1', 's2,1'], garages: ['s1,2'], shops: ['s2,1'],
  events: [
    { t: 'offroad', n: 'Ridge Climb', p: ['s1,0', 'Ri', 'Pass'] }, { t: 'mountain', n: 'Storm Hairpins', p: ['Ga', 'Hut'] }, { t: 'touge', n: 'Raven Descent', p: ['Cirq', 'Ea'] }, { t: 'drift', n: 'Ice Ballet', p: ['Lw', 'Cn', 'Le', 'Cs'], closed: 1 }, { t: 'sprint', n: 'Valley Sprint', p: ['s3,1', 'Ea', 'E'] }, { t: 'circuit', n: 'Lakeshore Rally', p: ['s2,2', 'Sh', 'Ea', 's3,1'], laps: 1 },
    { t: 'offroad', n: 'Powder Bowl', p: ['s1,0', 'Ri', 'Bowl'] }, { t: 'offroad', n: 'Wolf Trail', p: ['Ga', 'Fo', 'Sw'] }, { t: 'trial', n: 'Woodcutter Trial', p: ['Sh', 'So', 'Sw'], off: 1 }, { t: 'checkpoint', n: 'Winter Post', p: ['s1,1', 'Sw', 'So', 'Sh'] }, { t: 'mountain', n: 'High Traverse', p: ['Hut', 'Pass', 'Cirq'] }, { t: 'speed', n: 'Valley Trap', p: ['s3,1', 'Ea'] },
    ...LV.map(c => ({ t: 'crawl', n: c.lv ? `Level ${c.lv}: ${c.n}` : c.n, p: [c.id + 'a', c.id], v: c.lv > 8 ? 1.7 : c.lv > 6 ? 2 : 2.4, wall: c.wall ? c.lv : undefined })),
  ],
});

/* 8 ───────────── MONTEVERRO: Grand Prix circuit. Track, kerbs, run-off and pits: track.js; drawing and buildings: circuit.js */
const GP = new Track(0, 0), GPN = { Mid: 380, T1: 757, T2: 1066, T3: 1235, T4: 1385, T5: 1600, Back: 2050, T6: 2400, T7: 2476, T8: 2850, Ridge: 3420, T9: 0, T10: 0, T11: 0 };
{ const c = GP.corners; GPN.T1 = c[0].s0 + 40; for (let i = 1; i < 11; i++) GPN['T' + (i + 1)] = (c[i].s0 + c[i].s1) / 2; GPN.Back = (c[4].s1 + c[5].s0) / 2; GPN.Ridge = (c[7].s1 + c[8].s0) / 2; }
MAPS.push({
  id: 'monteverro', name: 'Monteverro', sub: 'Grand Prix circuit', env: 'Race track, pits, grandstands, floodlights',
  desc: 'Five kilometres of wide, dark tarmac in the hills: a long start straight, the climbing Serra esses, a tight chicane, a hairpin and painted kerbs that rattle the car. Made for the Formula and GT cars, open to every car.',
  climate: { clear: 6, cloudy: 3, rain: 2 }, startHour: 14.2, arch: 'track', flora: ['broad', 'pine', 'broad'], tint: { grass: [.86, .98, .70], rock: [.9, .9, .9], sand: [1.1, 1.04, .92] }, water: -60, dry: 1, sea: [.05, .1, .1], snowLine: 999,
  base(x, z) { const d = Math.hypot(x, z); let h = 46 + 44 * f(x, z, 980, 2) + 3 * f(x, z, 300, 2) * sstep(700, 1100, d); h = lerp(h, 46, box(x, z, GP.P[0].x - 190, GP.P[0].x + 130, GP.P[0].z - 420, GP.P[0].z + 560, 260)); const k = sstep(1050, 2300, d + 160 * f(x, z, 620, 3)); return h + k * (18 + 170 * r(x, z, 1150, 5)); },
  surf(x, z, h, L) { return L.slope(x, z) > .8 ? S.rock : S.grass; },
  roads(b) { b.track = GP; const at = Object.entries(GPN).sort((p, q) => p[1] - q[1]), P = GP.P, list = []; const pos = s => { let i = 0; while (i < P.length - 1 && P[i + 1].s <= s) i++; const a = P[i], c = P[(i + 1) % P.length], L = (i + 1 < P.length ? c.s : GP.len) - a.s, t = (s - a.s) / L; return [lerp(a.x, c.x, t), lerp(a.z, c.z, t)]; };
    b.node('SF', P[0].x, P[0].z, { lap: 0 }); list.push('SF'); let k = 1; for (const [n, s] of at) { while (k < P.length && P[k].s < s - 4) { list.push([P[k].x, P[k].z]); k++; } while (k < P.length && P[k].s <= s + 4) k++; const [x, z] = pos(s); b.node(n, x, z, { lap: s }); list.push(n); } for (; k < P.length; k++) list.push([P[k].x, P[k].z]);
    b.path('circuit', list, { closed: 1, name: 'Monteverro Grand Prix Circuit', nocarve: 1, noTunnel: 1, bridgeAt: 999 }); },
  spots: [['Start and Finish', 'SF'], ['Lanterna', 'T1'], ['Serra Esses', 'T3'], ['Belvedere', 'T5'], ['Porta Chicane', 'T6'], ['Curva Grande', 'T8'], ['Tornante Hairpin', 'T9'], ['Ultima', 'T11']],
  start: ['SF', 'Mid'], garages: ['SF'], shops: [],
  events: [
    { t: 'circuit', n: 'Monteverro Grand Prix', p: ['SF', 'T3', 'T6', 'T9'], laps: 3 }, { t: 'circuit', n: 'Sprint Race', p: ['SF', 'T3', 'T6', 'T9'], laps: 2 }, { t: 'circuit', n: 'Endurance Race', p: ['SF', 'T3', 'T6', 'T9'], laps: 8 }, { t: 'trial', n: 'Qualifying Lap', p: ['SF', 'T3', 'T6', 'T9'], closed: 1 }, { t: 'trial', n: 'Serra Sector', p: ['Mid', 'T1', 'T3', 'T5', 'Back'] },
    { t: 'checkpoint', n: 'Two Lap Chase', p: ['SF', 'T3', 'T6', 'T9'], closed: 1, laps: 2 }, { t: 'drift', n: 'Tornante Slide', p: ['Ridge', 'T9', 'T10', 'T11'] }, { t: 'drag', n: 'Back Straight Drag', p: ['Back', 'T6'] }, { t: 'speed', n: 'Pit Straight Trap', p: ['T11', 'SF', 'Mid'] },
  ],
});

/* 9 ───────────── CORSAVANE STRAIGHT: one straight road without an end. Drawing: strip.js, timers: game/meter.js */
const LAND = loop((x, z) => { const d = Math.abs(x), k = sstep(60, 520, d), m = sstep(500, 1900, d); return 24 + k * (7 + 15 * f(x, z, 420, 3)) + m * (26 + 120 * r(x, z, 1250, 5)); });
const Z0 = -1400;
MAPS.push({
  id: 'straight', name: 'Corsavane Straight', sub: 'Endless speed test road', env: 'One straight road that never ends',
  desc: 'Five lanes, dead straight and flat, with padded bumper rails on both sides and trees all along. It never ends. Stop, press the gas, and the timers for 0 to 10, 0 to 100, 0 to 200 and more start by themselves. Every car is welcome.',
  climate: { clear: 7, cloudy: 2, rain: 1 }, startHour: 15.2, size: 48, wrap: WRAP, arch: 'track', flora: ['broad', 'pine', 'broad'], tint: { grass: [.86, .98, .70], rock: [.9, .9, .9], sand: [1.1, 1.04, .92] }, water: -60, dry: 1, sea: [.05, .1, .1], snowLine: 999,
  base: (x, z) => LAND(x, z),
  surf(x, z, h, L) { return L.slope(x, z) > .8 ? S.rock : S.grass; },
  roads(b) { b.y0 = 24; const N = [['South', -4560], ['Start', Z0], ['Quarter', Z0 + 421], ['Kilometre', Z0 + 1019], ['Mile', Z0 + 1628], ['Two Mile', Z0 + 3238], ['North', 4560]]; for (const [n, z] of N) b.node(n, 0, z, { y: 24 }); b.path('strip', N.map(n => n[0]), { name: 'Corsavane Straight', nocarve: 1, noTunnel: 1, bridgeAt: 999 }); },
  spots: [['Start Arch', 'Start'], ['Kilometre Post', 'Kilometre'], ['Mile Post', 'Mile']],
  start: ['Start', 'Quarter'], garages: ['Start'], shops: [],
  events: [{ t: 'drag', n: 'Quarter Mile', p: ['Start', 'Quarter'] }, { t: 'drag', n: 'Standing Kilometre', p: ['Start', 'Kilometre'] }, { t: 'drag', n: 'Standing Mile', p: ['Start', 'Mile'] }, { t: 'trial', n: 'Two Mile Run', p: ['Start', 'Two Mile'] }, { t: 'speed', n: 'Top Speed Mile', p: ['Start', 'Mile'] }],
});
