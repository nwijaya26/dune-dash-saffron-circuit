// track.js — six desert circuits, one shared spline engine, 48 layouts:
// every circuit runs forward/reverse (same start line, opposite direction,
// shortcut mouth swapped) by day and by night, in clear weather or storm.
// Night and storm are not labels: night swaps palette, lantern glow and
// surface grip (dew-slick market 94%, cold canyon rock 92%...); storm swaps
// in a dust-hazed palette, cuts grip again (x0.88-0.93) and adds a real
// crosswind vector per circuit that pushes every kart and that the AI
// aims upwind against. Grip + wind feed steering, slide and AI corner
// pace. setCircuit() swaps the live centreline + palette that physics,
// AI, caravan and rendering read. Four named 6-race cups (CUPS) mix the
// layout axes: Dawn (day), Lantern (night), Sirocco (storm day) and
// Midnight Storm (storm night).

export const WORLD = { w: 2700, h: 2000 };
export const TRACK_HALF = 96;          // half the road width, world px
export const LAPS = 3;

// Control points are clockwise from the start straight (bottom). `start` is
// the anchor sample 0 rotates to; `cut` is the shortcut chord (two shoulders
// the plank bridge joins, skipping the loop between them).
export const CIRCUITS = [
  {
    id: 'saffron', name: 'Saffron Market', tag: 'spice stalls & hairpin',
    control: [
      [760, 1640], [1240, 1700], [1760, 1640], [2180, 1420], [2320, 1060],
      [2140, 720], [1760, 560], [1500, 760], [1240, 560], [920, 420],
      [560, 520], [380, 860], [470, 1240], [560, 1520],
    ],
    start: [1250, 1690], cut: [[1730, 585], [1270, 585]],
    ground: ['#f0c078', '#e8b96a', '#dda355'], road: '#9c6b46', roadHi: '#a97850',
    edge: '#8a4b1d', kerb: '#c0392b', arch: '#c0392b', feature: 'oasis',
    kinds: ['palm', 'palm', 'rock', 'cactus', 'tent', 'stall', 'bones', 'shrub'],
    seed: 20261222, ripple: 'rgba(190,130,60,0.35)',
    night: {
      ground: ['#2e2a5e', '#252150', '#1b1840'], road: '#554a7a', roadHi: '#63588c',
      edge: '#14112e', kerb: '#f2a541', arch: '#7a2a4a', ripple: 'rgba(255,190,90,0.25)',
      grip: 0.94, glow: '#ffb347', dark: true, note: 'lantern market, dew-slick',
    },
    storm: {
      ground: ['#c98a4a', '#b87a3e', '#9e6530'], road: '#7a5636', roadHi: '#87643f',
      edge: '#5d3a1a', kerb: '#ffd23f', arch: '#8a3b12', ripple: 'rgba(255,220,160,0.35)',
      gripFactor: 0.90, wind: 78, windAngle: -0.6, dark: true, note: 'sandstorm, crosswind gusts',
    },
  },
  {
    id: 'oasis', name: 'Oasis Loop', tag: 'palm ring, fast sweepers',
    control: [
      [700, 1620], [1250, 1720], [1850, 1600], [2280, 1220], [2240, 760],
      [1820, 470], [1280, 400], [760, 470], [420, 820], [430, 1260],
    ],
    start: [1250, 1705], cut: [[1960, 560], [1560, 430]],
    ground: ['#b8d97a', '#8fc45e', '#6da844'], road: '#8a6a48', roadHi: '#997650',
    edge: '#4a6b2a', kerb: '#1d9e8f', arch: '#1d7a6e', feature: 'lake',
    kinds: ['palm', 'palm', 'palm', 'shrub', 'shrub', 'tent', 'rock', 'stall'],
    seed: 777001, ripple: 'rgba(255,255,220,0.30)',
    night: {
      ground: ['#123c3a', '#0e2f33', '#0a2428'], road: '#3d4a5e', roadHi: '#48576c',
      edge: '#07181c', kerb: '#37e0c8', arch: '#0f5e56', ripple: 'rgba(120,255,230,0.20)',
      grip: 0.96, glow: '#7fe7dc', dark: true, note: 'moonlit palms, damp grass',
    },
    storm: {
      ground: ['#7a8a5e', '#687a4e', '#54653e'], road: '#5e5a42', roadHi: '#6c684c',
      edge: '#37402a', kerb: '#bfffe8', arch: '#2a5e56', ripple: 'rgba(220,255,230,0.30)',
      gripFactor: 0.92, wind: 64, windAngle: 2.4, dark: true, note: 'storm squall off the lake',
    },
  },
  {
    id: 'canyon', name: 'Canyon Switchbacks', tag: 'mesa hairpins, no mercy',
    control: [
      [720, 1660], [1300, 1720], [1950, 1580], [2320, 1180], [1980, 900],
      [2280, 560], [1780, 380], [1320, 620], [900, 400], [520, 640],
      [760, 980], [420, 1240], [500, 1540],
    ],
    start: [1300, 1705], cut: [[2050, 700], [1700, 430]],
    ground: ['#d98a52', '#c46a38', '#a85228'], road: '#7c4a30', roadHi: '#8a5638',
    edge: '#5d2f16', kerb: '#e8a13c', arch: '#8a3b12', feature: 'mesas',
    kinds: ['rock', 'rock', 'cactus', 'bones', 'shrub', 'tent', 'rock', 'cactus'],
    seed: 424242, ripple: 'rgba(120,50,20,0.35)',
    night: {
      ground: ['#3a2340', '#2e1b36', '#22142a'], road: '#54405e', roadHi: '#624c6e',
      edge: '#180d20', kerb: '#ff8c5a', arch: '#5e2a3a', ripple: 'rgba(255,150,90,0.22)',
      grip: 0.92, glow: '#ff9a5a', dark: true, note: 'cold rock, least grip',
    },
    storm: {
      ground: ['#a86a44', '#8f5634', '#754426'], road: '#64402c', roadHi: '#724a34',
      edge: '#452613', kerb: '#ffe95a', arch: '#6e2a0e', ripple: 'rgba(255,210,150,0.32)',
      gripFactor: 0.88, wind: 92, windAngle: 0.9, dark: true, note: 'canyon funnel wind, worst grip',
    },
  },
  {
    id: 'lantern', name: 'Lantern Night', tag: 'festival lights after dark',
    control: [
      [780, 1640], [1380, 1700], [1980, 1520], [2300, 1040], [2020, 620],
      [1500, 780], [1160, 480], [700, 420], [400, 780], [470, 1280],
    ],
    start: [1380, 1685], cut: [[1620, 700], [1240, 540]],
    ground: ['#2c2a55', '#232047', '#1a1838'], road: '#4a4470', roadHi: '#554e80',
    edge: '#14122a', kerb: '#f2a541', arch: '#7a2a4a', feature: 'lanterns',
    kinds: ['stall', 'tent', 'palm', 'stall', 'tent', 'shrub', 'stall', 'palm'],
    seed: 909090, ripple: 'rgba(160,150,255,0.22)',
    // The festival circuit's home turf is night; by day it is a dawn market.
    day: {
      ground: ['#f2c98a', '#eab877', '#dda35e'], road: '#9c6b46', roadHi: '#a97850',
      edge: '#8a4b1d', kerb: '#c0392b', arch: '#c0392b', ripple: 'rgba(190,130,60,0.35)',
      grip: 1, glow: null, dark: false, note: 'dawn festival market',
    },
    night: {
      ground: ['#211d4a', '#19163c', '#120f2e'], road: '#443e6e', roadHi: '#504a80',
      edge: '#0d0b22', kerb: '#ffd23f', arch: '#7a2a4a', ripple: 'rgba(160,150,255,0.25)',
      grip: 0.97, glow: '#ffd23f', dark: true, note: 'full festival, home turf',
    },
    storm: {
      ground: ['#6e5a7a', '#5c4a6a', '#4a3a58'], road: '#4e4258', roadHi: '#5a4e66',
      edge: '#2e2438', kerb: '#ffd23f', arch: '#7a2a4a', ripple: 'rgba(255,220,180,0.30)',
      gripFactor: 0.91, wind: 70, windAngle: -2.2, dark: true, note: 'lanterns swinging in the storm',
    },
  },
  {
    id: 'salt', name: 'Salt Flat Sprint', tag: 'flat out, nowhere to hide',
    control: [
      [640, 1580], [1350, 1680], [2080, 1560], [2380, 1100], [2300, 620],
      [1760, 400], [1040, 380], [480, 560], [340, 1080],
    ],
    start: [1350, 1665], cut: [[2050, 520], [1660, 415]],
    ground: ['#f7f0dc', '#efe3c2', '#e2d2a8'], road: '#b09a72', roadHi: '#bda87e',
    edge: '#8a744a', kerb: '#37b6e8', arch: '#2a7a9e', feature: 'salt',
    kinds: ['bones', 'rock', 'shrub', 'bones', 'cactus', 'rock', 'tent', 'shrub'],
    seed: 313131, ripple: 'rgba(190,170,120,0.40)',
    night: {
      ground: ['#a8b8d8', '#93a6cc', '#7e92bc'], road: '#5e6a8a', roadHi: '#6c7a9c',
      edge: '#3a4460', kerb: '#7fe7ff', arch: '#2a4a7e', ripple: 'rgba(255,255,255,0.40)',
      grip: 0.98, glow: '#bfe8ff', dark: false, note: 'moonlit salt, bright & grippy',
    },
    storm: {
      ground: ['#d8c9a3', '#c9b78d', '#b3a075'], road: '#8f7d58', roadHi: '#9d8b64',
      edge: '#665636', kerb: '#37b6e8', arch: '#2a5e7e', ripple: 'rgba(255,255,255,0.45)',
      gripFactor: 0.93, wind: 98, windAngle: 3.0, dark: false, note: 'salt-dust whiteout, strongest wind',
    },
  },
  {
    id: 'rooftop', name: 'Medina Rooftops', tag: 'over the old town roofs',
    control: [
      [700, 1660], [1280, 1700], [1900, 1560], [2260, 1120], [1960, 760],
      [2200, 470], [1620, 360], [1180, 600], [820, 380], [460, 620],
      [560, 1080], [400, 1420],
    ],
    start: [1280, 1685], cut: [[1720, 430], [1300, 560]],
    ground: ['#c96f4a', '#b85c38', '#9e4a2a'], road: '#6e4a3a', roadHi: '#7c5542',
    edge: '#4a2a1a', kerb: '#ffd23f', arch: '#5b2a6e', feature: 'roofs',
    kinds: ['stall', 'tent', 'stall', 'palm', 'tent', 'stall', 'shrub', 'tent'],
    seed: 606060, ripple: 'rgba(255,200,150,0.28)',
    night: {
      ground: ['#33244d', '#2a1c42', '#1f1433'], road: '#4e3a5e', roadHi: '#5c466e',
      edge: '#160d26', kerb: '#ffd23f', arch: '#3a1a5e', ripple: 'rgba(255,200,150,0.22)',
      grip: 0.95, glow: '#ef7fb1', dark: true, note: 'violet roofs, window light',
    },
    storm: {
      ground: ['#a8704f', '#8f5c3e', '#75482e'], road: '#5e4232', roadHi: '#6c4e3a',
      edge: '#3d281a', kerb: '#ffd23f', arch: '#4a2260', ripple: 'rgba(255,215,170,0.32)',
      gripFactor: 0.90, wind: 84, windAngle: 1.7, dark: true, note: 'rooftop gusts between domes',
    },
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function addTangents(pts) {
  const samples = pts.length;
  for (let i = 0; i < samples; i++) {
    const a = pts[(i - 2 + samples) % samples], b = pts[(i + 2) % samples];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / len; pts[i].ty = dy / len;
  }
  for (let i = 0; i < samples; i++) {
    const a = pts[(i - 14 + samples) % samples], b = pts[(i + 14) % samples];
    pts[i].curve = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    if (pts[i].curve > Math.PI) pts[i].curve = 2 * Math.PI - pts[i].curve;
  }
  return pts;
}

// Sample one circuit's spline into centreline points with tangents + curve.
// Reverse keeps sample 0 on the same start line and walks the loop the
// other way, so grid, laps, AI, caravan and minimap all follow for free.
export function buildCentreline(circuit, samples = 760, reverse = false) {
  const CONTROL = circuit.control;
  let pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < samples; i++) {
    const u = (i / samples) * n;
    const k = Math.floor(u), t = u - k;
    const [x, y] = catmullRom(
      CONTROL[(k - 1 + n) % n], CONTROL[k % n],
      CONTROL[(k + 1) % n], CONTROL[(k + 2) % n], t);
    pts.push({ x, y, tx: 0, ty: 0, curve: 0 });
  }
  // Rotate so sample 0 is the start line on the bottom straight.
  let start = 0, best = Infinity;
  pts.forEach((p, i) => {
    const d = (p.x - circuit.start[0]) ** 2 + (p.y - circuit.start[1]) ** 2;
    if (d < best) { best = d; start = i; }
  });
  pts = pts.slice(start).concat(pts.slice(0, start));
  if (reverse) pts = [pts[0], ...pts.slice(1).reverse()];
  return addTangents(pts);
}

// 48 playable layouts: six circuits x forward/reverse x day/night x
// clear/storm. Every combination is selectable and races differently
// (direction, palette/visibility, grip, and in storm a crosswind).
export const LAYOUT_COUNT = CIRCUITS.length * 2 * 2 * 2;
export function layoutLabel(index, reverse, night, storm = false) {
  return CIRCUITS[index].name + (reverse ? ' Reverse' : '') +
    (night ? ' Night' : ' Day') + (storm ? ' Storm' : '');
}

// Four named cups, each six races over all six circuits with cumulative
// points. Dawn races by day, Lantern by night, Sirocco in daytime storms
// and Midnight Storm in night storms; direction alternates inside each.
const L = (index, reverse, night, storm = false) => ({ index, reverse, night, storm });
export const CUPS = [
  {
    id: 'dawn', name: 'Dawn Cup', tag: '6 day races · clear skies', icon: '☀',
    layouts: [L(0, false, false), L(1, true, false), L(2, false, false),
      L(3, true, false), L(4, false, false), L(5, true, false)],
  },
  {
    id: 'lantern', name: 'Lantern Cup', tag: '6 night races · lantern glow', icon: '🏮',
    layouts: [L(3, false, true), L(0, true, true), L(4, false, true),
      L(1, true, true), L(5, false, true), L(2, true, true)],
  },
  {
    id: 'sirocco', name: 'Sirocco Cup', tag: '6 storm races · crosswind', icon: '🌪',
    layouts: [L(4, false, false, true), L(2, true, false, true), L(0, false, false, true),
      L(5, true, false, true), L(1, false, false, true), L(3, true, false, true)],
  },
  {
    id: 'midnight', name: 'Midnight Storm Cup', tag: '6 night-storm races', icon: '⛈',
    layouts: [L(1, false, true, true), L(5, true, true, true), L(3, false, true, true),
      L(0, true, true, true), L(2, false, true, true), L(4, true, true, true)],
  },
];
export const CUP_COUNT = CUPS.length;   // 4 cups
export const CUP_LAYOUTS = CUPS[0].layouts;

// Palette for a circuit variant: night swaps ground/road/kerb/arch and
// carries that circuit's grip + lantern glow (Lantern's day is a dawn
// market); storm then re-palettes to dust haze, multiplies grip by the
// circuit's storm factor and arms its crosswind vector.
export function paletteFor(circuit, night, storm = false) {
  const variant = night ? circuit.night : circuit.day;
  const pal = { ...circuit, ...(variant || {}) };
  const baseGrip = variant && variant.grip ? variant.grip : 1;
  pal.glow = variant ? variant.glow : null;
  pal.storm = !!storm;
  if (storm && circuit.storm) {
    Object.assign(pal, circuit.storm);
    pal.grip = Math.round(baseGrip * circuit.storm.gripFactor * 1000) / 1000;
    pal.wind = circuit.storm.wind;
    pal.windAngle = circuit.storm.windAngle;
    pal.dark = !!circuit.storm.dark;
    pal.note = circuit.storm.note;
  } else {
    pal.grip = baseGrip;
    pal.wind = 0;
    pal.windAngle = 0;
    pal.dark = variant ? !!variant.dark : false;
    pal.note = variant ? variant.note : '';
  }
  return pal;
}

// Live circuit state (ES-module live bindings: importers see swaps).
export let circuitIndex = 0;
export let reversed = false;
export let isNight = false;
export let isStorm = false;
export let surfaceGrip = 1;      // grip of the live layout (storm cuts it most)
export let windX = 0;            // storm crosswind accel, world px/s^2
export let windY = 0;
export let nightGlow = null;     // lantern colour of the live night layout
export let layoutName = layoutLabel(0, false, false);
export let CIRCUIT = paletteFor(CIRCUITS[0], false);
export let CENTRE = buildCentreline(CIRCUIT);
export let N = CENTRE.length;
export let SHORTCUT = null;

function sampleNear(x, y) {
  let best = 0, bestD = Infinity;
  CENTRE.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

function buildShortcut() {
  // In reverse the far shoulder becomes the mouth you enter from.
  const entry = reversed ? CIRCUIT.cut[1] : CIRCUIT.cut[0];
  const exit = reversed ? CIRCUIT.cut[0] : CIRCUIT.cut[1];
  const from = sampleNear(entry[0], entry[1]);
  const to = sampleNear(exit[0], exit[1]);
  const a = pointAt(from, 0), b = pointAt(to, 0);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, half: 74, from, to };
}

export function setCircuit(index, reverse = false, night = false, storm = false) {
  circuitIndex = ((index % CIRCUITS.length) + CIRCUITS.length) % CIRCUITS.length;
  reversed = !!reverse;
  isNight = !!night;
  isStorm = !!storm;
  CIRCUIT = paletteFor(CIRCUITS[circuitIndex], isNight, isStorm);
  surfaceGrip = CIRCUIT.grip;
  windX = Math.cos(CIRCUIT.windAngle || 0) * (CIRCUIT.wind || 0);
  windY = Math.sin(CIRCUIT.windAngle || 0) * (CIRCUIT.wind || 0);
  nightGlow = CIRCUIT.glow;
  layoutName = layoutLabel(circuitIndex, reversed, isNight, isStorm);
  CENTRE = buildCentreline(CIRCUIT, 760, reversed);
  N = CENTRE.length;
  SHORTCUT = buildShortcut();
  return CIRCUIT;
}
SHORTCUT = buildShortcut();

// Point at fractional sample s, offset sideways by `lat` px (left positive).
export function pointAt(s, lat = 0) {
  const i = ((Math.floor(s) % N) + N) % N;
  const j = (i + 1) % N, f = s - Math.floor(s);
  const a = CENTRE[i], b = CENTRE[j];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const tx = a.tx + (b.tx - a.tx) * f, ty = a.ty + (b.ty - a.ty) * f;
  return { x: x - ty * lat, y: y + tx * lat, tx, ty, angle: Math.atan2(ty, tx), curve: a.curve };
}

// Nearest centreline sample to (x,y), searching a window around `hint` so a
// kart on a parallel straight never snaps to the wrong leg of the loop.
export function nearestSample(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let d = -70; d <= 70; d++) {
    const i = (((hint + d) % N) + N) % N;
    const dx = CENTRE[i].x - x, dy = CENTRE[i].y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function shortcutDistance(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
}

// Item boxes: four rows of five across the road.
export function makeItemBoxes() {
  const boxes = [];
  for (const s of [110, 250, 470, 650]) {
    for (const lat of [-64, -32, 0, 32, 64]) {
      const p = pointAt(s, lat);
      boxes.push({ x: p.x, y: p.y, s, lat, active: true, respawn: 0, spin: (s + lat) * 0.13 });
    }
  }
  return boxes;
}

// Golden dates (coins): arcs on the racing line and a risky line on the shortcut.
export function makeCoins() {
  const coins = [];
  const arc = (s0, count, latFn) => {
    for (let i = 0; i < count; i++) {
      const p = pointAt(s0 + i * 7, latFn(i));
      coins.push({ x: p.x, y: p.y, taken: false, phase: i * 0.7 });
    }
  };
  arc(40, 7, () => 0);
  arc(190, 8, (i) => Math.sin(i / 7 * Math.PI) * 52);
  arc(360, 7, () => -44);
  arc(600, 8, (i) => Math.sin(i / 7 * Math.PI) * -52);
  for (let i = 0; i < 6; i++) {
    const t = 0.16 + i * 0.14;
    coins.push({
      x: SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t,
      y: SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t,
      taken: false, phase: i,
    });
  }
  return coins;
}

// Boost pads: pairs on straights, one tempting pad at the shortcut mouth.
export function makeBoostPads() {
  const pads = [];
  for (const [s, lat] of [[150, -38], [150, 38], [470, 0], [640, -38], [640, 38]]) {
    const p = pointAt(s, lat);
    pads.push({ x: p.x, y: p.y, angle: p.angle });
  }
  const mouth = pointAt(SHORTCUT.from + 4, 0);
  pads.push({ x: mouth.x, y: mouth.y, angle: Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax) });
  return pads;
}

// Deterministic scenery scatter (seeded per circuit, same desert every run).
export function makeScenery() {
  let seed = CIRCUIT.seed;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const items = [];
  const kinds = CIRCUIT.kinds;
  for (let i = 0; i < 340 && items.length < 190; i++) {
    const x = 60 + rand() * (WORLD.w - 120), y = 60 + rand() * (WORLD.h - 120);
    let clear = true;
    for (let j = 0; j < N; j += 6) {
      const dx = CENTRE[j].x - x, dy = CENTRE[j].y - y;
      if (dx * dx + dy * dy < 175 * 175) { clear = false; break; }
    }
    if (clear && shortcutDistance(x, y) < 150) clear = false;
    if (clear) items.push({ kind: kinds[Math.floor(rand() * kinds.length)], x, y, r: 0.75 + rand() * 0.7, hue: rand() });
  }
  return items;
}
