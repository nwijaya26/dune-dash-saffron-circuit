// track.js — the Saffron Circuit: a closed spline through a desert market,
// its racing line, item-box rows, coin lines, boost pads and a plank shortcut.

export const WORLD = { w: 2700, h: 2000 };
export const TRACK_HALF = 96;          // half the road width, world px
export const LAPS = 3;

// Control points of the loop, clockwise from the start straight (bottom).
const CONTROL = [
  [760, 1640], [1240, 1700], [1760, 1640], [2180, 1420], [2320, 1060],
  [2140, 720], [1760, 560], [1500, 760], [1240, 560], [920, 420],
  [560, 520], [380, 860], [470, 1240], [560, 1520],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline into evenly spaced centreline points with tangents.
export function buildCentreline(samples = 760) {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < samples; i++) {
    const u = (i / samples) * n;
    const k = Math.floor(u), t = u - k;
    const [x, y] = catmullRom(
      CONTROL[(k - 1 + n) % n], CONTROL[k % n],
      CONTROL[(k + 1) % n], CONTROL[(k + 2) % n], t);
    pts.push({ x, y, tx: 0, ty: 0, curve: 0 });
  }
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
  // Rotate so sample 0 is the start line on the bottom market straight.
  let start = 0, best = Infinity;
  pts.forEach((p, i) => {
    const d = (p.x - 1250) ** 2 + (p.y - 1690) ** 2;
    if (d < best) { best = d; start = i; }
  });
  return pts.slice(start).concat(pts.slice(0, start));
}

export const CENTRE = buildCentreline();
export const N = CENTRE.length;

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

// The plank shortcut: a chord across the northern hairpin dip, from the
// (1760,560) shoulder to the (1240,560) shoulder. Riding inside this corridor
// counts as road and skips the long way round the dip.
function sampleNear(x, y) {
  let best = 0, bestD = Infinity;
  CENTRE.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
export const SHORTCUT = (() => {
  const from = sampleNear(1730, 585), to = sampleNear(1270, 585);
  const a = pointAt(from, 0), b = pointAt(to, 0);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, half: 74, from, to };
})();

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

// Deterministic scenery scatter (seeded, so every run paints the same desert).
export function makeScenery() {
  let seed = 20261222;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const items = [];
  const kinds = ['palm', 'palm', 'rock', 'cactus', 'tent', 'stall', 'bones', 'shrub'];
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
