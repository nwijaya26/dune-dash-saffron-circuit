// karts.js — the twelve racers: arcade kart physics (drift, boost, sand,
// slipstream) and AI drivers who follow a racing line with rubber-banding.

import { CENTRE, N, TRACK_HALF, SHORTCUT, surfaceGrip, windX, windY, pointAt, nearestSample, shortcutDistance } from './track.js';
import { hitKart } from './items.js';
import { caravanAiLat } from './caravan.js';

export const RACERS = [
  { name: 'You',   colour: '#f2542d', trim: '#ffd23f', skill: 1.0 },
  { name: 'Mira',  colour: '#1d9e8f', trim: '#eafff8', skill: 0.985 },
  { name: 'Kasim', colour: '#3f6fe3', trim: '#ffd23f', skill: 0.975 },
  { name: 'Zola',  colour: '#b04de8', trim: '#ffe3ff', skill: 0.965 },
  { name: 'Bram',  colour: '#43b02a', trim: '#fff6d8', skill: 0.955 },
  { name: 'Ines',  colour: '#ef7fb1', trim: '#5b1f3d', skill: 0.945 },
  { name: 'Tariq', colour: '#e8a13c', trim: '#4a2210', skill: 0.935 },
  { name: 'Noa',   colour: '#37b6e8', trim: '#08304a', skill: 0.925 },
  { name: 'Sana',  colour: '#f7f3e8', trim: '#c0392b', skill: 0.915 },
  { name: 'Omar',  colour: '#2b2d42', trim: '#ffd23f', skill: 0.905 },
  { name: 'Lina',  colour: '#d7263d', trim: '#ffffff', skill: 0.895 },
  { name: 'Rafi',  colour: '#b5d33d', trim: '#2f4a12', skill: 0.885 },
];
export const RACER_COUNT = RACERS.length;   // 12 karts on every grid

export function makeKart(index, gridSlot) {
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const s = N - 26 - row * 20;                    // grid just behind the line
  const p = pointAt(s, col === 0 ? -42 : 42);
  return {
    index, gridSlot, name: RACERS[index].name, colour: RACERS[index].colour,
    trim: RACERS[index].trim, skill: RACERS[index].skill,
    isPlayer: index === 0,
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speed: 0,
    sample: ((s % N) + N) % N, progress: s - N, lap: 1, place: gridSlot + 1,
    item: null, roulette: 0, boost: 0, shield: 0, magnet: 0,
    slow: 0, carpet: 0, ghost: 0, star: 0, grit: 0, geniefx: 0, sail: 0,
    caravanDraft: false, draftAnnounced: false, camelCooldown: 0,
    spin: 0, spinDir: 1, drift: 0, driftDir: 0, driftCharge: 0,
    coins: 0, finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    aiLat: (index % 3 - 1) * 34, aiWobble: index * 1.7, aiItemTimer: 3 + index,
    offroad: false, wrongWay: false, smoke: 0,
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function angleGap(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// One physics step. `input` = { throttle, brake, steer (-1..1), drift }.
export function driveKart(race, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const forward = kart.vx * fx + kart.vy * fy;
  kart.speed = forward;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 9.5 * dt;
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
  } else {
    // Steering bites harder at speed; drifting turns sharper and slides.
    // Night layouts carry less surface grip; grit in the eyes wobbles worse.
    const grip = clamp(Math.abs(forward) / 260, 0, 1) * surfaceGrip *
      (kart.grit > 0 ? 0.72 : 1);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forward > 175;
    if (wantDrift && kart.drift === 0) { kart.driftDir = Math.sign(input.steer); }
    kart.drift = wantDrift ? 1 : 0;
    if (kart.drift) {
      kart.driftCharge = Math.min(2.2, kart.driftCharge + dt);
      kart.angle += kart.driftDir * 2.35 * dt * (0.55 + grip * 0.6);
      kart.smoke = 1;
    } else {
      if (kart.driftCharge > 0.55) {           // release: tiered mini-turbo
        kart.boost = Math.max(kart.boost, kart.driftCharge > 1.5 ? 1.15 : 0.65);
        if (kart.isPlayer) race.event(kart, kart.driftCharge > 1.5 ? '🔥 Orange drift boost!' : '💨 Drift boost!');
      }
      kart.driftCharge = 0;
      kart.angle += input.steer * 2.75 * dt * grip * (forward < 0 ? -1 : 1);
    }

    let topSpeed = kart.boost > 0 ? 465 : kart.sail > 0 ? 428 : kart.star > 0 ? 432 : 338;
    if (kart.grit > 0) topSpeed = Math.min(topSpeed, 235);   // sandstorm grit
    if (kart.slow > 0) topSpeed = Math.min(topSpeed, 175);   // lantern-dazzled
    if (input.throttle) {
      const accel = kart.boost > 0 ? 445 : kart.sail > 0 ? 385 : 305;
      kart.vx += fx * accel * dt; kart.vy += fy * accel * dt;
    }
    if (input.brake) {
      const decel = forward > 30 ? 490 : 200;   // brake, then reverse
      kart.vx -= fx * decel * dt; kart.vy -= fy * decel * dt;
    }
    // Cap forward speed, keep some slide, bleed speed in sand.
    const f2 = kart.vx * fx + kart.vy * fy;
    if (f2 > topSpeed) { kart.vx -= fx * (f2 - topSpeed); kart.vy -= fy * (f2 - topSpeed); }
    if (f2 < -150) { kart.vx -= fx * (f2 + 150); kart.vy -= fy * (f2 + 150); }
    const latX = kart.vx - fx * f2, latY = kart.vy - fy * f2;
    // Less night grip = more sideways slide kept each step.
    const latKeep = Math.pow(kart.drift ? 0.55 : 0.0001 + (1 - surfaceGrip) * 0.08, dt);
    kart.vx = fx * f2 + latX * latKeep;
    kart.vy = fy * f2 + latY * latKeep;
    const hovering = kart.carpet > 0;    // magic carpet ignores the sand
    const drag = kart.offroad && kart.boost <= 0 && !hovering ? 1.55 : 0.28;
    kart.vx *= Math.pow(1 - drag * 0.32, dt * 3);
    kart.vy *= Math.pow(1 - drag * 0.32, dt * 3);
    if (kart.offroad && forward > 182 && kart.boost <= 0 && !hovering) {
      kart.vx -= fx * (forward - 182) * 2.4 * dt;
      kart.vy -= fy * (forward - 182) * 2.4 * dt;
    }
    // Storm crosswind shoves every kart in gusting pulses (applied after
    // the slide/drag bleed so the push is felt, ~20+ px/s of sideways
    // drift at full gust); a raised Sirocco Sail turns that same wind
    // into forward drive instead.
    if (windX !== 0 || windY !== 0) {
      if (kart.sail > 0) {
        kart.vx += fx * 120 * dt; kart.vy += fy * 120 * dt;
      } else {
        const gust = 0.75 + 0.45 * Math.sin(race.time * 0.9 + kart.index * 1.3);
        kart.vx += windX * gust * dt;
        kart.vy += windY * gust * dt;
      }
    }
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.magnet = Math.max(0, kart.magnet - dt);
  kart.slow = Math.max(0, (kart.slow || 0) - dt);
  kart.carpet = Math.max(0, (kart.carpet || 0) - dt);
  kart.ghost = Math.max(0, (kart.ghost || 0) - dt);
  kart.star = Math.max(0, (kart.star || 0) - dt);
  kart.grit = Math.max(0, (kart.grit || 0) - dt);
  kart.geniefx = Math.max(0, (kart.geniefx || 0) - dt);
  kart.sail = Math.max(0, (kart.sail || 0) - dt);
  kart.smoke = Math.max(0, kart.smoke - dt * 2.4);

  updateProgress(race, kart, dt);
}

// Track where the kart is on the loop: sample, unwrapped progress, lap.
function updateProgress(race, kart, dt) {
  const near = nearestSample(kart.x, kart.y, kart.sample);
  let delta = near.index - kart.sample;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  // On the plank shortcut progress jumps ahead as the chord is crossed.
  const onShortcut = shortcutDistance(kart.x, kart.y) < SHORTCUT.half &&
    kart.progress % N > SHORTCUT.from - 130 && kart.progress % N < SHORTCUT.to + 40;
  kart.sample = near.index;
  kart.progress += clamp(delta, -26, 26);
  kart.offroad = near.dist > TRACK_HALF && !onShortcut;
  const c = CENTRE[near.index];
  kart.wrongWay = (kart.vx * c.tx + kart.vy * c.ty) < -60 && Math.abs(kart.speed) > 90;

  const lapNow = Math.floor(kart.progress / N) + 1;
  if (lapNow > kart.lap && !kart.finished) {
    const lapTime = race.time - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 5) kart.bestLap = kart.bestLap ? Math.min(kart.bestLap, lapTime) : lapTime;
    kart.lapStart = race.time;
    kart.lap = lapNow;
    if (kart.lap > race.laps) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.onFinish(kart);
    } else if (kart.isPlayer) {
      race.event(kart, kart.lap === race.laps ? '🏁 Final lap!' : 'Lap ' + kart.lap + ' / ' + race.laps);
    }
  }
}

// AI input: chase a point ahead on the racing line, brake for sharp curves,
// dodge oil when close, and rubber-band gently so the pack stays a race.
export function aiInput(race, kart, dt) {
  const lookAhead = 26 + Math.abs(kart.speed) * 0.055;
  kart.aiWobble += dt * 0.35;
  let lat = kart.aiLat + Math.sin(kart.aiWobble) * 26;
  const caravanLat = caravanAiLat(race, kart);   // draft the caravan, then pass
  if (caravanLat !== null) lat = caravanLat;
  const target = pointAt(kart.sample + lookAhead, clamp(lat, -62, 62));
  // Aim upwind in a storm so the crosswind blows the kart onto the line.
  let tx = target.x - windX * 0.55, ty = target.y - windY * 0.55;
  for (const slick of race.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    if (dx * dx + dy * dy < 150 * 150) { tx -= dx * 0.9; ty -= dy * 0.9; }
  }
  for (const patch of race.sandPatches || []) {
    const dx = patch.x - kart.x, dy = patch.y - kart.y;
    if (dx * dx + dy * dy < 170 * 170) { tx -= dx * 0.8; ty -= dy * 0.8; }
  }
  // A Shooting Star rival behind you is a spin waiting to happen: veer off.
  if (kart.star <= 0 && kart.ghost <= 0) {
    for (const other of race.karts) {
      if (other === kart || other.star <= 0) continue;
      const dx = kart.x - other.x, dy = kart.y - other.y;
      if (dx * dx + dy * dy < 190 * 190) { tx += dx * 0.7; ty += dy * 0.7; }
    }
  }
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const gap = angleGap(want, kart.angle);
  const curveAhead = CENTRE[(kart.sample + 34) % N].curve;
  const player = race.karts[0];
  const rubber = clamp((player.progress - kart.progress) * 0.0016, -0.055, 0.075);
  const pace = (kart.skill + rubber) * race.difficulty.pace;
  // AI brakes earlier on low-grip night/storm layouts instead of sliding off.
  const cornerSpeed = 338 * pace * Math.pow(surfaceGrip, 0.7) *
    clamp(1.18 - curveAhead * 1.5, 0.52, 1);
  return {
    throttle: kart.speed < cornerSpeed || Math.abs(gap) < 0.5,
    brake: kart.speed > cornerSpeed + 90 && Math.abs(gap) > 0.35,
    steer: clamp(gap * 2.4, -1, 1),
    drift: Math.abs(gap) > 0.62 && kart.speed > 238 && curveAhead > 0.34,
  };
}

// Kart-to-kart bumps and slipstream tow behind a rival.
export function collideKarts(race, dt) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      if (a.ghost > 0 || b.ghost > 0) continue;   // Mirage Veil passes through
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 * 52 || d2 === 0) continue;
      // Shooting Star contact spins the other kart (shield still pops).
      if (a.star > 0 && b.star <= 0) hitKart(race, b, a, '🌟 Shooting Star bump!');
      else if (b.star > 0 && a.star <= 0) hitKart(race, a, b, '🌟 Shooting Star bump!');
      const d = Math.sqrt(d2), push = (52 - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.42; a.vy += ny * rel * 0.42;
        b.vx -= nx * rel * 0.42; b.vy -= ny * rel * 0.42;
      }
    }
  }
  // Slipstream: sitting in a rival's wake builds a tow boost.
  for (const kart of ks) {
    kart.slip = 0;
    if (kart.speed < 218 || kart.boost > 0) continue;
    for (const other of ks) {
      if (other === kart) continue;
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
      const side = Math.abs(-dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle));
      if (ahead > 55 && ahead < 175 && side < 34) {
        kart.slip = 1;
        kart.vx += Math.cos(kart.angle) * 150 * dt;
        kart.vy += Math.sin(kart.angle) * 150 * dt;
        break;
      }
    }
  }
}

// Rockets home toward the nearest solid kart; oil spins once; sandstorm
// grit patches crawl + wobble whoever crosses them (ghost/star immune).
export function stepHazards(race, dt) {
  for (const rocket of race.rockets) {
    rocket.life -= dt;
    let target = null, best = Infinity;
    for (const kart of race.karts) {
      if (kart === rocket.owner || kart.finished || kart.ghost > 0) continue;
      const dx = kart.x - rocket.x, dy = kart.y - rocket.y;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      const turn = rocket.turn || 3.4;   // Falcon Dive turns tighter
      rocket.angle += clamp(angleGap(want, rocket.angle), -turn * dt, turn * dt);
    }
    const rSpeed = rocket.speed || 545;  // Falcon Dive flies faster
    rocket.vx = Math.cos(rocket.angle) * rSpeed;
    rocket.vy = Math.sin(rocket.angle) * rSpeed;
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    if (target && best < 42 * 42) {
      hitKart(race, target, rocket.owner, rocket.label || '🪲 Scarab hit!');
      rocket.life = 0;
    }
  }
  race.rockets = race.rockets.filter((r) => r.life > 0);

  for (const slick of race.slicks) {
    slick.life -= dt;
    slick.age = (slick.age || 0) + dt;
    for (const kart of race.karts) {
      if (kart === slick.owner && slick.age < 0.6) continue; // grace for dropper
      const dx = kart.x - slick.x, dy = kart.y - slick.y;
      if (dx * dx + dy * dy < (slick.r + 14) ** 2 && kart.speed > 88) {
        if (hitKart(race, kart, slick.owner, slick.label || '🛢 Oil slick!')) slick.life = Math.min(slick.life, 0.4);
      }
    }
  }
  race.slicks = race.slicks.filter((s) => s.life > 0);

  for (const patch of race.sandPatches || []) {
    patch.life -= dt;
    patch.age = (patch.age || 0) + dt;
    patch.spin += dt * 2.2;
    for (const kart of race.karts) {
      if (kart.finished || kart.ghost > 0 || kart.star > 0) continue;
      if (kart === patch.owner && patch.age < 0.6) continue; // grace for dropper
      const dx = kart.x - patch.x, dy = kart.y - patch.y;
      if (dx * dx + dy * dy < (patch.r + 12) ** 2) kart.grit = Math.max(kart.grit, 1.4);
    }
  }
  if (race.sandPatches) race.sandPatches = race.sandPatches.filter((p) => p.life > 0);
}
