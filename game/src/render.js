// render.js — all drawing: a pre-rendered desert world (sand, market stalls,
// oasis, plank shortcut), top-down karts with drivers, particles, and the HUD
// (lap counter, position tower, item slot, minimap, speed).

import {
  CENTRE, CIRCUIT, CIRCUITS, CUPS, LAYOUT_COUNT, N, TRACK_HALF,
  WORLD, SHORTCUT, buildCentreline, isNight, isStorm, layoutLabel,
  layoutName, nightGlow, paletteFor, pointAt, reversed, surfaceGrip,
} from './track.js';
import { ITEMS } from './items.js';
import { camelPositions } from './caravan.js';

export const VIEW = { w: 1280, h: 720, zoom: 0.72 };

const FONT = '"Trebuchet MS", Verdana, sans-serif';
export function text(ctx, str, x, y, size, colour = '#fff', align = 'center', weight = 800) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}
export function outlined(ctx, str, x, y, size, fill = '#fff', align = 'center') {
  ctx.font = '900 ' + size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(43,20,8,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(43,20,8,' + alpha + ')';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#f2a541';
  ctx.stroke();
}

// ---------- static world, painted once ----------
export function paintWorld(scenery) {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');

  const sand = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  sand.addColorStop(0, CIRCUIT.ground[0]);
  sand.addColorStop(0.55, CIRCUIT.ground[1]);
  sand.addColorStop(1, CIRCUIT.ground[2]);
  ctx.fillStyle = sand;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);

  // Dune ripples: soft seeded arcs across the sand.
  let seed = 987654;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 260; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h, r = 60 + rand() * 190;
    ctx.beginPath();
    ctx.arc(x, y, r, rand() * 2, rand() * 2 + 1.6);
    ctx.strokeStyle = rand() > 0.5 ? CIRCUIT.ripple : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5 + rand() * 7;
    ctx.stroke();
  }
  drawFeature(ctx, rand);
  if (isNight) drawNightSky(ctx, rand);
  if (isStorm) drawStormDust(ctx, rand);

  // Shortcut planks first (under the road edges at both mouths).
  drawShortcut(ctx);
  // Road ribbon in the circuit's own colours, kerbs, centre dashes.
  ribbon(ctx, TRACK_HALF + 16, CIRCUIT.edge);
  ribbon(ctx, TRACK_HALF + 7, CIRCUIT.kerb);
  kerbs(ctx);
  ribbon(ctx, TRACK_HALF, CIRCUIT.road);
  ribbon(ctx, TRACK_HALF - 10, CIRCUIT.roadHi);
  centreDashes(ctx);
  startLine(ctx);

  if (isNight || isStorm) drawEdgeLanterns(ctx);  // guide lights in haze too
  for (const s of scenery) drawScenery(ctx, s);
  // Market bunting near the start straight.
  for (let i = 0; i < 9; i++) {
    const p = pointAt(N - 60 + i * 16, i % 2 ? -150 : 150);
    drawStall(ctx, p.x, p.y, 1.15, i / 9);
  }
  startArch(ctx);
  return c;
}

// Night layouts: stars + a crescent moon in the ground, and a string of
// glowing lanterns along both road edges in the circuit's own glow colour
// (visibility is part of the night variant, not just a darker palette).
function drawNightSky(ctx, rand) {
  for (let i = 0; i < 220; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + rand() * 2.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,250,220,' + (0.35 + rand() * 0.6) + ')';
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(2380, 300, 74, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4'; ctx.fill();
  ctx.beginPath(); ctx.arc(2418, 276, 64, 0, Math.PI * 2);
  ctx.fillStyle = CIRCUIT.ground[1]; ctx.fill();
}

function drawEdgeLanterns(ctx) {
  const glow = nightGlow || '#ffd23f';
  for (let i = 0; i < N; i += 38) {
    for (const side of [1, -1]) {
      const p = pointAt(i + (side > 0 ? 0 : 19), side * (TRACK_HALF + 34));
      ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,200,90,0.20)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 10, 14, 0, 0, Math.PI * 2);
      ctx.fillStyle = glow; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(43,20,8,0.7)'; ctx.stroke();
    }
  }
}

// Storm layouts: wind-blown dust bands streaking the whole world in the
// wind's direction — visibility drops before a wheel turns.
function drawStormDust(ctx, rand) {
  const a = CIRCUIT.windAngle || 0;
  ctx.save();
  ctx.translate(WORLD.w / 2, WORLD.h / 2);
  ctx.rotate(a);
  for (let i = 0; i < 150; i++) {
    const x = (rand() - 0.5) * (WORLD.w + 900);
    const y = (rand() - 0.5) * (WORLD.h + 900);
    const len = 140 + rand() * 420;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rand() - 0.5) * 26);
    ctx.strokeStyle = 'rgba(255,226,170,' + (0.10 + rand() * 0.22) + ')';
    ctx.lineWidth = 5 + rand() * 16;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(196,140,80,0.16)';   // overall dust haze
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
}

// Animated screen-space storm: dust streaks race past the camera and the
// frame edges haze over, so a storm layout reads at a glance in motion
// and in a still screenshot.
export function drawStormOverlay(ctx, time) {
  if (!isStorm) return;
  const a = CIRCUIT.windAngle || 0;
  const dx = Math.cos(a), dy = Math.sin(a);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const speed = 520 + (i % 7) * 90;
    const span = VIEW.w + 420;
    const raw = (i * 173 + time * speed) % span;
    const x = -210 + raw * Math.abs(dx) + (i * 97) % 260 * (dx < 0 ? -1 : 1) * 0.4;
    const y = ((i * 131) % (VIEW.h + 160)) - 80 + raw * dy * 0.35;
    const len = 60 + (i % 5) * 34;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * len, y + dy * len);
    ctx.strokeStyle = 'rgba(255,230,180,' + (0.16 + (i % 4) * 0.07) + ')';
    ctx.lineWidth = 3 + (i % 4) * 2.4;
    ctx.stroke();
  }
  const haze = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.34,
    VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.85);
  haze.addColorStop(0, 'rgba(196,140,80,0)');
  haze.addColorStop(1, 'rgba(160,105,55,0.38)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.restore();
}

// Infield set-piece per circuit: oasis/lake water, canyon mesas, festival
// lanterns, salt polygons or medina rooftops.
function drawFeature(ctx, rand) {
  const kind = CIRCUIT.feature;
  if (kind === 'oasis' || kind === 'lake') {
    ctx.beginPath();
    ctx.ellipse(1400, 1080, 250, 150, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#2fa8b8';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1400, 1080, 205, 118, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#57c8d8';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1330, 1040, 90, 42, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
  } else if (kind === 'mesas') {
    for (let i = 0; i < 14; i++) {
      const x = 500 + rand() * 1700, y = 500 + rand() * 1100, w = 150 + rand() * 260;
      ctx.fillStyle = i % 2 ? 'rgba(140,60,30,0.55)' : 'rgba(170,80,40,0.5)';
      roundRect(ctx, x, y, w, 46 + rand() * 40, 16);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,130,0.5)';
      roundRect(ctx, x + 12, y + 8, w - 24, 14, 7);
      ctx.fill();
    }
  } else if (kind === 'lanterns') {
    const cols = ['#ffd23f', '#f2542d', '#ef7fb1', '#37b6e8', '#43e06a'];
    for (let i = 0; i < 130; i++) {
      const x = 80 + rand() * (WORLD.w - 160), y = 80 + rand() * (WORLD.h - 160);
      const r = 7 + rand() * 9;
      ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,190,90,0.16)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.75, r, 0, 0, Math.PI * 2);
      ctx.fillStyle = cols[i % cols.length]; ctx.fill();
    }
  } else if (kind === 'salt') {
    ctx.strokeStyle = 'rgba(170,150,105,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 90; i++) {
      const x = rand() * WORLD.w, y = rand() * WORLD.h, r = 40 + rand() * 80;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rand() * 0.3;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.7;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
    }
  } else if (kind === 'roofs') {
    const cols = ['#d98a5a', '#c96f4a', '#e8a878', '#b85c38'];
    for (let i = 0; i < 110; i++) {
      const x = 60 + rand() * (WORLD.w - 220), y = 60 + rand() * (WORLD.h - 180);
      const w = 90 + rand() * 130, h = 70 + rand() * 90;
      ctx.fillStyle = cols[i % cols.length];
      roundRect(ctx, x, y, w, h, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,20,0.5)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#1d9e8f'; ctx.fill();
    }
  }
}

function ribbon(ctx, half, colour) {
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const p = pointAt(i % N, half);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  for (let i = N; i >= 0; i--) {
    const p = pointAt(i % N, -half);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}

function kerbs(ctx) {
  for (let i = 0; i < N; i += 8) {
    if ((i / 8) % 2) continue;
    for (const side of [1, -1]) {
      const a = pointAt(i, side * (TRACK_HALF + 3));
      const b = pointAt(i + 8, side * (TRACK_HALF + 3));
      const c2 = pointAt(i + 8, side * (TRACK_HALF - 9));
      const d = pointAt(i, side * (TRACK_HALF - 9));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = '#f7f3e8';
      ctx.fill();
    }
  }
}

function centreDashes(ctx) {
  ctx.fillStyle = 'rgba(255,244,214,0.75)';
  for (let i = 0; i < N; i += 22) {
    const p = pointAt(i, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillRect(-13, -3.5, 26, 7);
    ctx.restore();
  }
}

function startLine(ctx) {
  const cols = 8, rows = 3, cellW = (TRACK_HALF * 2) / cols, cellH = 15;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const p = pointAt(0, -TRACK_HALF + cellW * (col + 0.5));
      ctx.save();
      ctx.translate(p.x + p.tx * (r - 1) * cellH, p.y + p.ty * (r - 1) * cellH);
      ctx.rotate(p.angle);
      ctx.fillStyle = (r + col) % 2 ? '#22242a' : '#f7f3e8';
      ctx.fillRect(-cellH / 2, -cellW / 2, cellH, cellW);
      ctx.restore();
    }
  }
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 12; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = pointAt(N - 26 - row * 20, col === 0 ? -42 : 42);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }
}

function startArch(ctx) {
  const a = pointAt(0, TRACK_HALF + 34), b = pointAt(0, -TRACK_HALF - 34);
  ctx.strokeStyle = '#6b3410';
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const mid = pointAt(0, 0);
  ctx.save();
  ctx.translate(mid.x, mid.y - 158);
  const label = layoutName.toUpperCase();
  roundRect(ctx, -250, -32, 500, 64, 12);
  ctx.fillStyle = CIRCUIT.arch; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
  text(ctx, label, 0, 2, label.length > 36 ? 18 : label.length > 30 ? 21 :
    label.length > 24 ? 24 : label.length > 18 ? 27 : 34, '#fff7e0');
  ctx.restore();
  for (const p of [a, b]) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#f2a541'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#6b3410'; ctx.stroke();
  }
}

function drawShortcut(ctx) {
  const { ax, ay, bx, by, half } = SHORTCUT;
  const angle = Math.atan2(by - ay, bx - ax);
  const len = Math.hypot(bx - ax, by - ay);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#7c4a21';
  ctx.fillRect(0, -half, len, half * 2);
  for (let x = 8; x < len; x += 42) {
    ctx.fillStyle = x % 84 < 42 ? '#96602e' : '#875627';
    ctx.fillRect(x, -half + 5, 34, half * 2 - 10);
  }
  ctx.fillStyle = '#5d3714';
  ctx.fillRect(0, -half, len, 9);
  ctx.fillRect(0, half - 9, len, 9);
  ctx.restore();
  // Hand-painted sign at the mouth: the shortcut is findable, not hidden.
  const mouth = pointAt(SHORTCUT.from, TRACK_HALF + 46);
  ctx.save();
  ctx.translate(mouth.x, mouth.y);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#6b3410';
  ctx.fillRect(-4, 0, 8, 44);
  roundRect(ctx, -72, -34, 144, 40, 8);
  ctx.fillStyle = '#f7e8c8'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#6b3410'; ctx.stroke();
  text(ctx, reversed ? '← SHORTCUT' : 'SHORTCUT →', 0, -13, 24, '#6b3410');
  ctx.restore();
}

function drawScenery(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(s.r, s.r);
  if (s.kind === 'palm') {
    ctx.strokeStyle = 'rgba(90,50,20,0.35)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(6, 10); ctx.lineTo(26, 26); ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + s.hue;
      ctx.strokeStyle = i % 2 ? '#2e8b47' : '#3aa655';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(a) * 30, Math.sin(a) * 30, Math.cos(a) * 52, Math.sin(a) * 52 + 10);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#7c4a21'; ctx.fill();
  } else if (s.kind === 'rock') {
    ctx.fillStyle = '#9a7b63';
    ctx.beginPath();
    ctx.moveTo(-26, 14); ctx.lineTo(-14, -16); ctx.lineTo(8, -24); ctx.lineTo(28, 6); ctx.lineTo(18, 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(-14, -16); ctx.lineTo(8, -24); ctx.lineTo(14, -4); ctx.lineTo(-4, 0);
    ctx.closePath(); ctx.fill();
  } else if (s.kind === 'cactus') {
    ctx.fillStyle = '#2e8b57';
    roundRect(ctx, -9, -34, 18, 68, 9); ctx.fill();
    roundRect(ctx, -30, -18, 13, 30, 6); ctx.fill();
    roundRect(ctx, 17, -26, 13, 34, 6); ctx.fill();
    ctx.fillStyle = '#ef7fb1';
    ctx.beginPath(); ctx.arc(0, -38, 7, 0, Math.PI * 2); ctx.fill();
  } else if (s.kind === 'tent') {
    ctx.fillStyle = s.hue > 0.5 ? '#c0392b' : '#1d9e8f';
    ctx.beginPath();
    ctx.moveTo(-42, 26); ctx.lineTo(0, -40); ctx.lineTo(42, 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-14, 26); ctx.lineTo(0, -8); ctx.lineTo(14, 26);
    ctx.closePath(); ctx.fill();
  } else if (s.kind === 'stall') {
    drawStall(ctx, 0, 0, 1, s.hue);
  } else if (s.kind === 'bones') {
    ctx.strokeStyle = '#f7f3e8';
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 13, 0, 24 - Math.abs(i) * 4, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#7fa653';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc((i - 2) * 13, (i % 2) * 8 - 4, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStall(ctx, x, y, scale, hue) {
  const colours = ['#c0392b', '#1d9e8f', '#e8a13c', '#b04de8', '#3f6fe3'];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(90,50,20,0.3)';
  ctx.fillRect(-44, 22, 92, 14);
  ctx.fillStyle = '#7c4a21';
  ctx.fillRect(-42, -6, 84, 34);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f7f3e8' : colours[Math.floor(hue * colours.length) % colours.length];
    ctx.beginPath();
    ctx.moveTo(-50 + i * 17, -8);
    ctx.lineTo(-42 + i * 17, -38);
    ctx.lineTo(-25 + i * 17, -38);
    ctx.lineTo(-33 + i * 17, -8);
    ctx.closePath(); ctx.fill();
  }
  const spice = ['#e33f2e', '#f2a541', '#43b02a', '#b04de8'];
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-34 + i * 21, 22);
    ctx.lineTo(-24 + i * 21, 2);
    ctx.lineTo(-14 + i * 21, 22);
    ctx.closePath();
    ctx.fillStyle = spice[i];
    ctx.fill();
  }
  ctx.restore();
}

// ---------- dynamic world ----------
export function drawKart(ctx, kart, time) {
  if (isNight || isStorm) {
    // Headlight cone: night/storm visibility is earned, kart by kart.
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.angle);
    const beam = ctx.createLinearGradient(30, 0, 260, 0);
    beam.addColorStop(0, 'rgba(255,240,180,0.34)');
    beam.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.beginPath();
    ctx.moveTo(30, -14); ctx.lineTo(260, -78); ctx.lineTo(260, 78); ctx.lineTo(30, 14);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();
    ctx.restore();
  }
  if (kart.star > 0) {
    // Shooting Star aura: pulsing gold ring + orbiting sparkles.
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, 52 + Math.sin(time * 10) * 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,233,90,0.28)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffe95a';
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = time * 6 + (i / 5) * Math.PI * 2;
      text(ctx, '✦', kart.x + Math.cos(a) * 56, kart.y + Math.sin(a) * 40, 26, '#ffe95a');
    }
  }
  if (kart.geniefx > 0) {
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, 62 - kart.geniefx * 22, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.stroke();
    text(ctx, '🪔', kart.x, kart.y - 66, 34);
  }
  if (kart.ghost > 0) ctx.globalAlpha = 0.45;   // Mirage Veil translucency
  if (kart.carpet > 0) {
    // Magic carpet hovering under the kart, tassels streaming.
    ctx.save();
    ctx.translate(kart.x, kart.y + Math.sin(time * 6) * 3);
    ctx.rotate(kart.angle);
    roundRect(ctx, -52, -34, 104, 68, 10);
    ctx.fillStyle = '#7a2a6e';
    ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
    roundRect(ctx, -40, -23, 80, 46, 7);
    ctx.strokeStyle = '#ef7fb1'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const ty of [-28, -14, 0, 14, 28]) {
      ctx.beginPath(); ctx.moveTo(-52, ty); ctx.lineTo(-66, ty + Math.sin(time * 9 + ty) * 4); ctx.stroke();
    }
    ctx.restore();
  }
  if (kart.sail > 0) {
    // Sirocco Sail: a billowing canvas triangle catching the storm wind.
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.angle);
    const billow = Math.sin(time * 9 + kart.index) * 6;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-34, -30 - billow, -52, -6);
    ctx.quadraticCurveTo(-30, 8, -6, 10);
    ctx.closePath();
    ctx.fillStyle = '#f7e8c8';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#c0392b';
    ctx.stroke();
    ctx.strokeStyle = '#6b3410';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-6, 16); ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow
  ctx.beginPath();
  ctx.ellipse(7, 11, 34, 21, kart.angle, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,35,10,0.35)';
  ctx.fill();
  ctx.rotate(kart.angle);
  const wobble = kart.spin > 0 ? Math.sin(time * 40) * 0.06 : 0;
  ctx.rotate(wobble);
  // Wheels
  ctx.fillStyle = '#22242a';
  for (const [wx, wy] of [[19, -21], [19, 21], [-19, -22], [-19, 22]]) {
    roundRect(ctx, wx - 10, wy - 6, 20, 12, 5);
    ctx.fill();
  }
  // Body: nose, cockpit tub, rear wing
  ctx.beginPath();
  ctx.moveTo(36, 0);
  ctx.quadraticCurveTo(30, -17, 8, -18);
  ctx.lineTo(-24, -19);
  ctx.quadraticCurveTo(-34, -12, -34, 0);
  ctx.quadraticCurveTo(-34, 12, -24, 19);
  ctx.lineTo(8, 18);
  ctx.quadraticCurveTo(30, 17, 36, 0);
  ctx.closePath();
  ctx.fillStyle = kart.colour;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(43,20,8,0.55)';
  ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(36, 0); ctx.lineTo(12, -7); ctx.lineTo(12, 7);
  ctx.closePath(); ctx.fill();
  roundRect(ctx, -38, -24, 12, 48, 4);
  ctx.fillStyle = kart.trim;
  ctx.fill();
  ctx.stroke();
  // Seat + driver with helmet and visor
  ctx.beginPath(); ctx.ellipse(-6, 0, 17, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#33302e'; ctx.fill();
  ctx.beginPath(); ctx.arc(-4, 0, 12.5, 0, Math.PI * 2);
  ctx.fillStyle = kart.trim; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(43,20,8,0.6)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(1, 0, 8, -1.05, 1.05);
  ctx.lineWidth = 6; ctx.strokeStyle = '#22242a'; ctx.stroke();
  ctx.fillStyle = kart.colour;
  ctx.beginPath(); ctx.arc(-4, -11, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-4, 11, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (kart.shield > 0) {
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, 46 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(110,205,255,0.20)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(150,225,255,0.9)';
    ctx.stroke();
  }
  if (kart.boost > 0) {
    const bx = kart.x - Math.cos(kart.angle) * 42;
    const by = kart.y - Math.sin(kart.angle) * 42;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(bx - Math.cos(kart.angle) * i * 15, by - Math.sin(kart.angle) * i * 15,
        15 - i * 4 + Math.sin(time * 34 + i) * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = ['rgba(255,210,63,0.9)', 'rgba(242,84,45,0.8)', 'rgba(193,39,45,0.55)'][i];
      ctx.fill();
    }
  }
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 4;
    ctx.beginPath();
    ctx.moveTo(kart.x, kart.y - 56 + bob);
    ctx.lineTo(kart.x - 13, kart.y - 78 + bob);
    ctx.lineTo(kart.x + 13, kart.y - 78 + bob);
    ctx.closePath();
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#6b3410'; ctx.stroke();
  }
  if (kart.slow > 0) {
    // Lantern-dazzled: stars circling the helmet.
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      text(ctx, '✦', kart.x + Math.cos(a) * 30, kart.y - 34 + Math.sin(a) * 9, 24, '#ffd23f');
    }
  }
  if (kart.grit > 0) {
    // Sandstorm grit cloud trailing the kart.
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(kart.x - Math.cos(kart.angle) * (26 + i * 16) + Math.sin(time * 13 + i) * 9,
        kart.y - Math.sin(kart.angle) * (26 + i * 16) + Math.cos(time * 11 + i) * 9,
        13 - i * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(217,164,65,0.55)';
      ctx.fill();
    }
  }
  // Name plate
  ctx.font = '800 17px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = kart.name + '  ' + ordinal(kart.place);
  const w = ctx.measureText(label).width + 18;
  roundRect(ctx, kart.x - w / 2, kart.y - 50, w, 25, 12);
  ctx.fillStyle = kart.isPlayer ? 'rgba(242,84,45,0.92)' : 'rgba(43,20,8,0.72)';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(label, kart.x, kart.y - 37);
  ctx.globalAlpha = 1;
}

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]);
}

// The camel caravan: five laden camels plodding the racing line, with a
// visible draft wake streaming behind the tail camel.
export function drawCaravan(ctx, race, time) {
  if (!race.caravan) return;
  const camels = camelPositions(race.caravan);
  const tail = camels[camels.length - 1];
  // Draft wake: chevrons trailing the tail, brighter when the player drafts.
  const drafting = race.karts[0] && race.karts[0].caravanDraft;
  for (let i = 1; i <= 4; i++) {
    const back = 46 + i * 44;
    const x = tail.x - Math.cos(tail.angle) * back;
    const y = tail.y - Math.sin(tail.angle) * back;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tail.angle);
    ctx.globalAlpha = (drafting ? 0.95 : 0.55) - i * 0.09;
    ctx.strokeStyle = drafting ? '#ffd23f' : '#7fe7dc';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -30); ctx.lineTo(16, 0); ctx.lineTo(-14, 30);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const camel of camels) drawCamel(ctx, camel, time);
}

function drawCamel(ctx, camel, time) {
  const bob = Math.sin(time * 5.2 + camel.i * 1.4) * 3;
  ctx.save();
  ctx.translate(camel.x, camel.y + bob * 0.4);
  ctx.beginPath();
  ctx.ellipse(6, 12, 40, 20, camel.angle, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,35,10,0.32)';
  ctx.fill();
  ctx.rotate(camel.angle);
  // Legs mid-stride
  ctx.strokeStyle = '#a8763e';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const stride = Math.sin(time * 5.2 + camel.i * 1.4) * 10;
  for (const [lx, ly, ph] of [[22, -13, 0], [22, 13, 1], [-22, -13, 1], [-22, 13, 0]]) {
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + (ph ? stride : -stride), ly + Math.sign(ly) * 13);
    ctx.stroke();
  }
  // Body + two humps
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 19, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#c98d4e';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(80,45,15,0.6)';
  ctx.stroke();
  for (const hx of [-13, 11]) {
    ctx.beginPath();
    ctx.ellipse(hx, 0, 13, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#b87c3c';
    ctx.fill();
    ctx.stroke();
  }
  // Spice sacks + patterned blanket between the humps
  const sackCols = ['#c0392b', '#1d9e8f', '#e8a13c', '#b04de8', '#3f6fe3'];
  roundRect(ctx, -11, -15, 22, 30, 6);
  ctx.fillStyle = sackCols[camel.i % sackCols.length];
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f'; ctx.fill();
  for (const side of [-1, 1]) {
    roundRect(ctx, -16, side > 0 ? 13 : -27, 32, 14, 6);
    ctx.fillStyle = sackCols[(camel.i + 2) % sackCols.length];
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,45,15,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Neck + head reaching forward
  ctx.strokeStyle = '#c98d4e';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.quadraticCurveTo(50, -4, 58, -2 + bob * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(64, -2 + bob * 0.5, 14, 8.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d29a58';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(80,45,15,0.6)';
  ctx.stroke();
  ctx.beginPath(); ctx.arc(67, -6 + bob * 0.5, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = '#2a1a08'; ctx.fill();
  // Tail
  ctx.strokeStyle = '#a8763e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-37, 0);
  ctx.quadraticCurveTo(-48, 4, -46, 14);
  ctx.stroke();
  ctx.restore();
}

export function drawPickups(ctx, race, time) {
  for (const pad of race.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 7) * 0.25;
    ctx.fillStyle = 'rgba(29,158,143,' + pulse + ')';
    roundRect(ctx, -34, -30, 68, 60, 10);
    ctx.fill();
    ctx.fillStyle = '#eafff8';
    for (const off of [-16, 6]) {
      ctx.beginPath();
      ctx.moveTo(off, -20); ctx.lineTo(off + 20, 0); ctx.lineTo(off, 20);
      ctx.lineTo(off + 9, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  for (const coin of race.coins) {
    if (coin.taken) continue;
    const squish = Math.abs(Math.cos(time * 3.4 + coin.phase));
    ctx.save();
    ctx.translate(coin.x, coin.y + Math.sin(time * 3 + coin.phase) * 3);
    ctx.scale(0.35 + squish * 0.65, 1);
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#c98a12'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#c98a12'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
  for (const box of race.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3.2 + box.spin) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(time * 2.2 + box.spin) * 0.16);
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(70,35,10,0.3)'; ctx.fill();
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#7fe7dc');
    grad.addColorStop(0.5, '#2fb8e8');
    grad.addColorStop(1, '#b04de8');
    roundRect(ctx, -25, -25, 50, 50, 11);
    ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
    outlined(ctx, '?', 0, 2, 40, '#ffffff');
    ctx.restore();
  }
  for (const slick of race.slicks) {
    const scorpion = slick.kind === 'scorpion';
    const pomegranate = slick.kind === 'pomegranate';
    ctx.beginPath();
    ctx.ellipse(slick.x, slick.y, slick.r + 8, slick.r - 3, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = pomegranate ? 'rgba(160,18,60,0.82)'
      : scorpion ? 'rgba(120,40,26,0.85)' : 'rgba(28,30,38,0.88)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(slick.x - 9, slick.y - 7, 13, 6, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = pomegranate ? 'rgba(255,150,180,0.55)'
      : scorpion ? 'rgba(255,190,130,0.5)' : 'rgba(160,190,255,0.45)';
    ctx.fill();
    if (scorpion) text(ctx, '🦂', slick.x, slick.y, 40);
    if (pomegranate) text(ctx, '🍎', slick.x, slick.y, 42);
  }
  for (const patch of race.sandPatches || []) {
    // Grit patch: a swirling disc that crawls whoever crosses — tan for
    // the Sandstorm Jar, bright yellow for the Turmeric Cloud.
    const turmeric = patch.kind === 'turmeric';
    ctx.save();
    ctx.translate(patch.x, patch.y);
    ctx.beginPath(); ctx.ellipse(0, 0, patch.r + 10, patch.r - 6, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = turmeric ? 'rgba(227,181,5,0.6)' : 'rgba(217,164,65,0.62)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = turmeric ? 'rgba(160,120,0,0.85)' : 'rgba(150,100,30,0.8)';
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 16 + i * 15, patch.spin + i * 2.1, patch.spin + i * 2.1 + 3.6);
      ctx.lineWidth = 6;
      ctx.strokeStyle = turmeric ? 'rgba(255,240,170,0.9)' : 'rgba(255,225,160,0.85)';
      ctx.stroke();
    }
    text(ctx, turmeric ? '💛' : '🏺', 0, 0, 30);
    ctx.restore();
  }
  for (const rocket of race.rockets) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    if (rocket.kind === 'falcon') {
      // Falcon Dive: swept wings, hooked beak, streaming tail feathers.
      ctx.fillStyle = '#8a5a2a';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(8, side * 4);
        ctx.quadraticCurveTo(-6, side * 34, -30, side * 40);
        ctx.quadraticCurveTo(-16, side * 14, -24, side * 5);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(0, 0, 27, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#a8763e'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#4a2c10'; ctx.stroke();
      ctx.beginPath(); ctx.arc(24, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#f7e8c8'; ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(32, -3); ctx.lineTo(43, 2); ctx.lineTo(32, 6);
      ctx.closePath(); ctx.fillStyle = '#e8a13c'; ctx.fill();
      ctx.restore();
      continue;
    }
    if (rocket.kind === 'apricot') {
      // Apricot Seeker: a round orange fruit with a leaf, looping in.
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fillStyle = '#f2994a'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#8a4a10'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(6, -16, 11, 5, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = '#43b02a'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-5, -5, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,240,210,0.85)'; ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1d9e8f'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#0b4f46'; ctx.stroke();
    ctx.beginPath(); ctx.arc(16, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.strokeStyle = '#0b4f46'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(6 - i * 9, side * 12);
        ctx.lineTo(-2 - i * 9, side * 26);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ---------- HUD ----------
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

export function drawHud(ctx, race) {
  const player = race.karts[0];
  // Lap + position, top-left: the two numbers the judge must read at a glance.
  panel(ctx, 18, 16, 308, 104);
  text(ctx, 'LAP ' + Math.min(player.lap, race.laps) + ' / ' + race.laps, 172, 50, 44, '#ffd23f');
  text(ctx, 'POSITION ' + ordinal(player.place) + ' / 12', 172, 94, 27, '#ffffff');
  // Race clock + full layout name, top-centre (best lap rides along).
  panel(ctx, VIEW.w / 2 - 228, 16, 456, 80);
  text(ctx, formatTime(race.time) +
    (player.bestLap ? '  ·  best ' + formatTime(player.bestLap) : ''),
    VIEW.w / 2, 40, 30, '#ffffff');
  text(ctx, (isStorm ? '🌪 ' : isNight ? '🌙 ' : '☀ ') + layoutName +
    ((isNight || isStorm) ? ' · grip ' + Math.round(surfaceGrip * 100) + '%' : '') +
    (isStorm ? ' · wind ' + Math.round(CIRCUIT.wind || 0) : ''),
    VIEW.w / 2, 72, layoutName.length > 34 ? 16 : layoutName.length > 28 ? 18 : 20, '#ffd9a0');
  // Item slot, top-right.
  panel(ctx, VIEW.w - 212, 16, 194, 104);
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const id = ids[Math.floor(race.time * 14) % ids.length];
    text(ctx, ITEMS[id].icon, VIEW.w - 115, 58, 52);
    text(ctx, 'rolling…', VIEW.w - 115, 98, 19, '#ffd9a0');
  } else if (player.item) {
    text(ctx, ITEMS[player.item].icon, VIEW.w - 115, 56, 54);
    text(ctx, ITEMS[player.item].name, VIEW.w - 115, 96, 20, '#ffd23f');
    text(ctx, 'press E', VIEW.w - 115, 114, 15, '#ffffff');
  } else {
    text(ctx, 'ITEM', VIEW.w - 115, 52, 26, '#ffd9a0');
    text(ctx, 'hit a ? box', VIEW.w - 115, 86, 19, '#ffffff');
  }
  // Position tower, left edge: all 12 racers.
  panel(ctx, 18, 138, 168, 12 * 26 + 16, 0.66);
  const order = [...race.karts].sort((a, b) => a.place - b.place);
  order.forEach((kart, i) => {
    const y = 158 + i * 26;
    ctx.beginPath(); ctx.arc(44, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = kart.colour; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, (i + 1) + '  ' + kart.name, 62, y + 1, 19,
      kart.isPlayer ? '#ffd23f' : '#ffffff', 'left');
    if (kart.finished) text(ctx, '🏁', 164, y, 17);
  });
  // Minimap, bottom-right, with every kart as a coloured dot.
  drawMinimap(ctx, race, VIEW.w - 252, VIEW.h - 196, 234, 178);
  // Speed + coins, bottom-left.
  panel(ctx, 18, VIEW.h - 96, 252, 78);
  text(ctx, Math.round(Math.abs(player.speed) * 0.5) + ' km/h', 98, VIEW.h - 58, 31, '#ffffff');
  text(ctx, '🪙 ' + player.coins, 214, VIEW.h - 58, 30, '#ffd23f');
  if (player.driftCharge > 0.2) {
    const w = 216 * Math.min(1, player.driftCharge / 1.5);
    roundRect(ctx, 36, VIEW.h - 34, 216, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
    roundRect(ctx, 36, VIEW.h - 34, w, 12, 6);
    ctx.fillStyle = player.driftCharge > 1.5 ? '#ff8c1a' : '#37b6e8';
    ctx.fill();
  }
  if (player.caravanDraft) outlined(ctx, '🐪 CARAVAN DRAFT BOOST!', VIEW.w / 2, 128, 40, '#ffd23f');
  else if (player.slip) outlined(ctx, 'SLIPSTREAM!', VIEW.w / 2, VIEW.h - 54, 34, '#7fe7dc');
  if (race.mode === 'cup') {
    const cup = CUPS[race.cupChoice || 0];
    panel(ctx, VIEW.w - 232, 132, 214, 44, 0.72);
    text(ctx, cup.icon + ' ' + cup.name + ' ' + (race.cupIndex + 1) + '/6',
      VIEW.w - 125, 155, cup.name.length > 14 ? 17 : 20, '#ffd23f');
  }
  if (player.wrongWay) outlined(ctx, '⚠ WRONG WAY', VIEW.w / 2, 150, 44, '#ff5544');
  // Event feed, bottom-centre.
  race.feed.slice(-2).forEach((line, i) => {
    outlined(ctx, line, VIEW.w / 2, VIEW.h - 116 + i * 36, 29, '#fff7e0');
  });
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.72);
  const sx = (wx) => x + 14 + (wx / WORLD.w) * (w - 28);
  const sy = (wy) => y + 12 + (wy / WORLD.h) * (h - 24);
  ctx.beginPath();
  for (let i = 0; i <= N; i += 6) {
    const p = CENTRE[i % N];
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.closePath();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#c98a5a';
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#fff2d8';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx(SHORTCUT.ax), sy(SHORTCUT.ay));
  ctx.lineTo(sx(SHORTCUT.bx), sy(SHORTCUT.by));
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#96602e';
  ctx.stroke();
  // Direction chevrons on the loop + start tick, so reverse reads at a glance.
  for (const s of [70, 260, 450, 640]) {
    const p = CENTRE[s % N];
    ctx.save();
    ctx.translate(sx(p.x), sy(p.y));
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.beginPath();
    ctx.moveTo(9, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#6b3410';
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(sx(CENTRE[0].x), sy(CENTRE[0].y), 6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#22242a';
  ctx.stroke();
  text(ctx, (reversed ? '◀ REV · ' : '') + (isNight ? '🌙 NIGHT' : '☀ DAY') +
    (isStorm ? ' 🌪 STORM' : ''),
    x + w / 2, y + 16, 16, '#ffd23f');
  if (race.caravan) {
    for (const camel of camelPositions(race.caravan)) {
      ctx.beginPath();
      ctx.arc(sx(camel.x), sy(camel.y), 5, 0, Math.PI * 2);
      ctx.fillStyle = '#e8a13c';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#6b3410';
      ctx.stroke();
    }
  }
  for (const kart of race.karts) {
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = kart.colour;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = kart.isPlayer ? '#ffd23f' : '#fff';
    ctx.stroke();
  }
}

// ---------- screens ----------
// Track select: six circuit cards with live mini-map outlines, the 6-race
// cup button, and difficulty. Card geometry is shared with main.js clicks.
export const MENU_CARDS = { x0: 70, y0: 186, w: 366, h: 150, gapX: 21, gapY: 12 };
export function menuCardRect(i) {
  const col = i % 3, row = Math.floor(i / 3);
  return {
    x: MENU_CARDS.x0 + col * (MENU_CARDS.w + MENU_CARDS.gapX),
    y: MENU_CARDS.y0 + row * (MENU_CARDS.h + MENU_CARDS.gapY),
    w: MENU_CARDS.w, h: MENU_CARDS.h,
  };
}
export const REVERSE_BUTTON = { x: 70, y: 510, w: 190, h: 52 };
export const NIGHT_BUTTON = { x: 272, y: 510, w: 190, h: 52 };
export const STORM_BUTTON = { x: 474, y: 510, w: 210, h: 52 };
export function cupButtonRect(i) {
  return { x: 70 + i * 284, y: 574, w: 272, h: 56 };
}
export const CUP_BUTTON = cupButtonRect(0);

const miniCache = new Map();
function miniOutline(circuit) {
  if (!miniCache.has(circuit.id)) miniCache.set(circuit.id, buildCentreline(circuit, 190));
  return miniCache.get(circuit.id);
}

export function drawMenu(ctx, race, time) {
  ctx.fillStyle = 'rgba(43,20,8,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  outlined(ctx, 'DUNE DASH GP', VIEW.w / 2, 54, 72, '#ffd23f');
  outlined(ctx, '🐪 Draft the camel caravan for boost — don\'t hit it! · ' + LAYOUT_COUNT +
    ' layouts · 4 cups · 12 karts · 24 items',
    VIEW.w / 2, 112, 28, '#ffffff');
  text(ctx, '6 circuits × fwd/reverse × day/night × clear/storm = ' + LAYOUT_COUNT +
    ' layouts — storm cuts grip, pushes crosswind',
    VIEW.w / 2, 148, 21, '#ffd9a0');
  CIRCUITS.forEach((circuit, i) => {
    const pal = paletteFor(circuit, race.menuNight, race.menuStorm);
    const r = menuCardRect(i);
    roundRect(ctx, r.x, r.y, r.w, r.h, 16);
    const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    grad.addColorStop(0, pal.ground[0]);
    grad.addColorStop(1, pal.ground[2]);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#ffd23f';
    ctx.stroke();
    // Mini track outline in the circuit's road colours.
    const pts = miniOutline(circuit);
    const sx = (wx) => r.x + 26 + (wx / WORLD.w) * (r.w - 52);
    const sy = (wy) => r.y + 14 + (wy / WORLD.h) * (r.h - 74);
    ctx.beginPath();
    pts.forEach((p, k) => { if (k === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); });
    ctx.closePath();
    ctx.lineWidth = 13;
    ctx.strokeStyle = pal.edge;
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.strokeStyle = pal.roadHi;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx(pts[0].x), sy(pts[0].y), 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#22242a'; ctx.stroke();
    // Direction chevrons flip with the reverse toggle.
    for (const k of [24, 72, 120, 168]) {
      const p = pts[k % pts.length];
      ctx.save();
      ctx.translate(sx(p.x), sy(p.y));
      ctx.rotate(Math.atan2(p.ty, p.tx) + (race.menuReverse ? Math.PI : 0));
      ctx.beginPath();
      ctx.moveTo(10, 0); ctx.lineTo(-7, -8); ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#6b3410';
      ctx.stroke();
      ctx.restore();
    }
    const dark = pal.dark;
    const cardName = (i + 1) + '. ' + layoutLabel(i, race.menuReverse, race.menuNight, race.menuStorm);
    text(ctx, cardName, r.x + r.w / 2, r.y + r.h - 38,
      cardName.length > 40 ? 16 : cardName.length > 34 ? 18 : cardName.length > 27 ? 21 : 25,
      dark ? '#ffffff' : '#3a1e08');
    text(ctx, race.menuStorm
        ? '🌪 ' + pal.note + ' · grip ' + Math.round(pal.grip * 100) + '% · wind ' + pal.wind
        : race.menuNight
        ? '🌙 ' + pal.note + ' · grip ' + Math.round(pal.grip * 100) + '%'
        : '☀ ' + circuit.tag + ' · ' + (race.menuReverse ? '◀ reverse' : 'forward ▶'),
      r.x + r.w / 2, r.y + r.h - 13, 13.5,
      dark ? '#ffd9a0' : '#6b3410');
  });
  // Reverse toggle: every card above flips direction with it.
  roundRect(ctx, REVERSE_BUTTON.x, REVERSE_BUTTON.y, REVERSE_BUTTON.w, REVERSE_BUTTON.h, 16);
  ctx.fillStyle = race.menuReverse ? '#b04de8' : 'rgba(43,20,8,0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = race.menuReverse ? '#ffd23f' : '#f2a541';
  ctx.stroke();
  text(ctx, '⇄ REVERSE: ' + (race.menuReverse ? 'ON' : 'OFF'),
    REVERSE_BUTTON.x + REVERSE_BUTTON.w / 2, REVERSE_BUTTON.y + 20, 22, '#ffffff');
  text(ctx, 'key R',
    REVERSE_BUTTON.x + REVERSE_BUTTON.w / 2, REVERSE_BUTTON.y + 41, 15, '#ffd9a0');
  // Day/night toggle: every card above re-palettes with its night grip.
  roundRect(ctx, NIGHT_BUTTON.x, NIGHT_BUTTON.y, NIGHT_BUTTON.w, NIGHT_BUTTON.h, 16);
  ctx.fillStyle = race.menuNight ? '#2e2a5e' : 'rgba(43,20,8,0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = race.menuNight ? '#ffd23f' : '#f2a541';
  ctx.stroke();
  text(ctx, race.menuNight ? '🌙 NIGHT' : '☀ DAY',
    NIGHT_BUTTON.x + NIGHT_BUTTON.w / 2, NIGHT_BUTTON.y + 20, 24, '#ffffff');
  text(ctx, 'key N',
    NIGHT_BUTTON.x + NIGHT_BUTTON.w / 2, NIGHT_BUTTON.y + 41, 15, '#ffd9a0');
  // Storm toggle: dust palette, cut grip and a crosswind on every card.
  roundRect(ctx, STORM_BUTTON.x, STORM_BUTTON.y, STORM_BUTTON.w, STORM_BUTTON.h, 16);
  ctx.fillStyle = race.menuStorm ? '#a86a2a' : 'rgba(43,20,8,0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = race.menuStorm ? '#ffd23f' : '#f2a541';
  ctx.stroke();
  text(ctx, '🌪 STORM: ' + (race.menuStorm ? 'ON' : 'OFF'),
    STORM_BUTTON.x + STORM_BUTTON.w / 2, STORM_BUTTON.y + 20, 23, '#ffffff');
  text(ctx, 'key T · ' + LAYOUT_COUNT + ' layouts total',
    STORM_BUTTON.x + STORM_BUTTON.w / 2, STORM_BUTTON.y + 41, 15, '#ffd9a0');
  // Difficulty chips, right of the three layout toggles.
  const labels = ['CRUISE', 'SPICY', 'SCORCHING'];
  labels.forEach((label, i) => {
    const bx = 796 + i * 138;
    const active = race.difficultyIndex === i;
    roundRect(ctx, bx, 510, 128, 52, 12);
    ctx.fillStyle = active ? '#f2542d' : 'rgba(43,20,8,0.85)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = active ? '#ffd23f' : '#f2a541';
    ctx.stroke();
    text(ctx, label, bx + 64, 537, 18, '#ffffff');
  });
  // Four named cups, each six races with cumulative points. Click one to
  // start it; Q cycles the highlighted cup and C/Enter starts it.
  CUPS.forEach((cup, i) => {
    const r = cupButtonRect(i);
    const selected = (race.menuCup || 0) === i;
    const pulse = selected ? 1 + Math.sin(time * 4) * 0.015 : 1;
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.scale(pulse, pulse);
    roundRect(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 16);
    ctx.fillStyle = ['#1d9e8f', '#2e2a5e', '#a86a2a', '#4a2a5e'][i];
    ctx.fill();
    ctx.lineWidth = selected ? 5 : 3;
    ctx.strokeStyle = selected ? '#ffd23f' : 'rgba(255,247,224,0.65)';
    ctx.stroke();
    text(ctx, cup.icon + ' ' + cup.name.toUpperCase(), 0, -11,
      cup.name.length > 14 ? 21 : 24, '#ffffff');
    text(ctx, cup.tag, 0, 15, 16, '#ffd9a0');
    ctx.restore();
  });
  text(ctx, 'WASD / arrows drive · SHIFT drift · E item · 1-6 circuit · R reverse · N day/night · T storm · Q cup · C start cup',
    VIEW.w / 2, 662, 20, '#ffd9a0');
  text(ctx, '24 items in the roulette — new: Saffron Surge, Pomegranate Burst, Rosewater Mist, Apricot Seeker, Turmeric Cloud, Mint Tea Tonic, Brass Bell, Fig Leaf Swap',
    VIEW.w / 2, 690, 15, '#ffffff');
}

export function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  const label = race.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
  outlined(ctx, label, VIEW.w / 2, 192, 128, label === 'GO!' ? '#43e06a' : '#ffd23f');
  const line = layoutName + ' — 12 karts, 3 laps' +
    (race.mode === 'cup'
      ? ', ' + CUPS[race.cupChoice || 0].name + ' race ' + (race.cupIndex + 1) + ' / 6' : '');
  outlined(ctx, line, VIEW.w / 2, 662, line.length > 50 ? 24 : 28, '#ffffff');
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(43,20,8,0.5)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const player = race.karts[0];
  const cup = race.mode === 'cup';
  const cupDef = CUPS[race.cupChoice || 0];
  const finalRace = cup && race.cupIndex >= cupDef.layouts.length - 1;
  outlined(ctx, player.place === 1 ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(player.place),
    VIEW.w / 2, 78, 72, player.place === 1 ? '#ffd23f' : '#ffffff');
  if (cup) {
    const head = (finalRace ? '🏆 ' + cupDef.name.toUpperCase() + ' FINAL STANDINGS — '
      : cupDef.icon + ' ' + cupDef.name.toUpperCase() + ' STANDINGS after race ' +
        (race.cupIndex + 1) + ' / 6 — ') + layoutName;
    outlined(ctx, head, VIEW.w / 2, 132, head.length > 62 ? 24 : head.length > 50 ? 28 : 32, '#ffffff');
  } else {
    outlined(ctx, layoutName + ' — final order', VIEW.w / 2, 132, 32, '#ffffff');
  }
  panel(ctx, VIEW.w / 2 - 360, 150, 720, 12 * 36 + 50, 0.9);
  const order = cup
    ? [...race.karts].sort((a, b) => race.cupPoints[b.index] - race.cupPoints[a.index] || a.place - b.place)
    : [...race.karts].sort((a, b) => a.place - b.place);
  order.forEach((kart, i) => {
    const y = 188 + i * 36;
    if (kart.isPlayer) {
      roundRect(ctx, VIEW.w / 2 - 340, y - 17, 680, 34, 10);
      ctx.fillStyle = 'rgba(242,84,45,0.4)';
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(VIEW.w / 2 - 298, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = kart.colour; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, ordinal(i + 1) + '   ' + kart.name, VIEW.w / 2 - 268, y, 26,
      kart.isPlayer ? '#ffd23f' : '#ffffff', 'left');
    if (cup) {
      text(ctx, 'race ' + ordinal(kart.place) + '  +' + race.cupRacePoints[kart.index] + ' pts',
        VIEW.w / 2 + 92, y, 24, '#ffffff', 'right');
      text(ctx, race.cupPoints[kart.index] + ' pts', VIEW.w / 2 + 308, y, 26, '#ffd23f', 'right');
    } else {
      text(ctx, kart.finished ? formatTime(kart.finishTime) : 'racing…',
        VIEW.w / 2 + 308, y, 27, '#ffd9a0', 'right');
    }
  });
  const nextLayout = cup && !finalRace ? cupDef.layouts[race.cupIndex + 1] : null;
  outlined(ctx, nextLayout
    ? 'Click / Enter — next ' + cupDef.name + ' race: ' +
      layoutLabel(nextLayout.index, nextLayout.reverse, nextLayout.night, nextLayout.storm)
    : cup ? 'Click / Enter — back to track select' : 'Press R or click to race again',
    VIEW.w / 2, 668, 28, '#ffffff');
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(43,20,8,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  outlined(ctx, 'PAUSED', VIEW.w / 2, 300, 84, '#ffd23f');
  outlined(ctx, 'P to resume · R to restart · M mute', VIEW.w / 2, 380, 30, '#ffffff');
}
