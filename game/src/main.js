// main.js — Dune Dash game loop: states (menu, countdown, race, results),
// keyboard + mouse input, pickups, particles, camera, and staged screenshot
// scenes (?shot=grid|race|item|finish) rendered by the game's own code.

import { LAPS, N, WORLD, makeItemBoxes, makeCoins, makeBoostPads, makeScenery, pointAt } from './track.js';
import { makeKart, driveKart, aiInput, collideKarts, stepHazards } from './karts.js';
import { rollItem, useItem } from './items.js';
import { SoundBank } from './audio.js';
import {
  VIEW, paintWorld, drawKart, drawPickups, drawHud,
  drawMenu, drawCountdown, drawResults, drawPause, ordinal, outlined,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const worldCanvas = paintWorld(makeScenery());

const DIFFICULTIES = [
  { name: 'Cruise', pace: 0.94 },
  { name: 'Spicy', pace: 1.0 },
  { name: 'Scorching', pace: 1.05 },
];

const race = {
  state: 'menu',           // menu | countdown | race | results
  paused: false,
  time: 0,
  countdown: 0,
  laps: LAPS,
  difficultyIndex: 1,
  difficulty: DIFFICULTIES[1],
  karts: [],
  boxes: makeItemBoxes(),
  coins: makeCoins(),
  pads: makeBoostPads(),
  slicks: [],
  rockets: [],
  particles: [],
  feed: [],
  feedTimer: 0,
  camera: { x: WORLD.w / 2, y: WORLD.h / 2 },
  event(kart, message) {
    if (kart.isPlayer || this.feed.length === 0) {
      this.feed.push(message);
      if (this.feed.length > 3) this.feed.shift();
      this.feedTimer = 3.2;
    }
  },
  kartAheadOf(kart) {
    let best = null, bestGap = Infinity;
    for (const other of this.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
    }
    return best;
  },
  onFinish(kart) {
    if (kart.isPlayer) {
      this.state = 'results';
      sound.fanfare();
      burst(kart.x, kart.y, 90, ['#ffd23f', '#f2542d', '#1d9e8f', '#fff7e0']);
    } else {
      this.event(kart, '🏁 ' + kart.name + ' finished ' + ordinal(kart.place));
    }
  },
};

function resetRace() {
  race.time = 0;
  race.countdown = 3.6;
  race.state = 'countdown';
  race.paused = false;
  race.boxes = makeItemBoxes();
  race.coins = makeCoins();
  race.slicks = [];
  race.rockets = [];
  race.particles = [];
  race.feed = [];
  race.banner = null;
  // Player starts 4th on the grid: comebacks are the game.
  const gridOrder = [3, 1, 2, 0, 4, 5, 6, 7];
  race.karts = gridOrder.map((racer, slot) => makeKart(racer, slot));
  race.karts.sort((a, b) => a.index - b.index);
  updatePlaces();
  const player = race.karts[0];
  race.camera.x = player.x;
  race.camera.y = player.y;
}

function updatePlaces() {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress || a.gridSlot - b.gridSlot;
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
}

function burst(x, y, count, colours) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 320;
    race.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.7 + Math.random() * 0.9, size: 3 + Math.random() * 6,
      colour: colours[i % colours.length],
    });
  }
}

// ---------- input ----------
const keys = new Set();
const mouse = { down: false, x: 0, y: 0 };
window.addEventListener('keydown', (e) => {
  sound.unlock();
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  keys.add(key);
  if (key === 'm') race.event(race.karts[0] || { isPlayer: true }, sound.toggleMute() ? '🔇 Muted' : '🔊 Sound on');
  if (key === 'p' && race.state === 'race') race.paused = !race.paused;
  if (key === 'r' && race.state !== 'menu') resetRace();
  if (race.state === 'menu') {
    if (key === '1' || key === '2' || key === '3') setDifficulty(Number(key) - 1);
    if (key === 'enter' || key === ' ') resetRace();
  }
  if ((key === 'e' || key === 'f') && race.state === 'race' && !race.paused) {
    if (useItem(race, race.karts[0])) sound.boost();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (VIEW.w / rect.width),
    y: (e.clientY - rect.top) * (VIEW.h / rect.height),
  };
}
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const p = canvasPoint(e);
  mouse.down = true; mouse.x = p.x; mouse.y = p.y;
  if (race.state === 'menu') {
    for (let i = 0; i < 3; i++) {
      const bx = VIEW.w / 2 - 330 + i * 228;
      if (p.x > bx && p.x < bx + 204 && p.y > 504 && p.y < 562) setDifficulty(i);
    }
    if (p.x > VIEW.w / 2 - 210 && p.x < VIEW.w / 2 + 210 && p.y > 590 && p.y < 662) resetRace();
  } else if (race.state === 'results') {
    resetRace();
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPoint(e);
  mouse.x = p.x; mouse.y = p.y;
});
window.addEventListener('pointerup', () => { mouse.down = false; });

function setDifficulty(i) {
  race.difficultyIndex = i;
  race.difficulty = DIFFICULTIES[i];
}

function playerInput() {
  const player = race.karts[0];
  let steer = 0;
  if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
  if (keys.has('d') || keys.has('arrowright')) steer += 1;
  let throttle = keys.has('w') || keys.has('arrowup');
  const brake = keys.has('s') || keys.has('arrowdown');
  if (mouse.down && race.state === 'race') {
    // Hold the mouse: drive toward the pointer.
    throttle = true;
    const px = race.camera.x + (mouse.x - VIEW.w / 2) / VIEW.zoom;
    const py = race.camera.y + (mouse.y - VIEW.h / 2) / VIEW.zoom;
    let gap = Math.atan2(py - player.y, px - player.x) - player.angle;
    while (gap > Math.PI) gap -= 2 * Math.PI;
    while (gap < -Math.PI) gap += 2 * Math.PI;
    steer = Math.max(-1, Math.min(1, gap * 2.2));
  }
  return { throttle, brake, steer, drift: keys.has('shift') || keys.has(' ') };
}

// ---------- simulation ----------
function stepRace(dt) {
  race.time += dt;
  for (const kart of race.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = rollItem(kart.place, race.karts.length);
        if (kart.isPlayer) { race.event(kart, '🎁 Got an item — press E'); sound.pickup(); }
      }
    }
    const input = kart.finished
      ? aiInput(race, kart, dt)
      : kart.isPlayer ? playerInput() : aiInput(race, kart, dt);
    driveKart(race, kart, input, dt);
    if (!kart.isPlayer && kart.item && !kart.finished) {
      kart.aiItemTimer -= dt;
      if (kart.aiItemTimer <= 0) {
        useItem(race, kart);
        kart.aiItemTimer = 2.5 + Math.random() * 4;
      }
    }
    if (kart.smoke > 0 && Math.random() < 0.75) {
      race.particles.push({
        x: kart.x - Math.cos(kart.angle) * 26, y: kart.y - Math.sin(kart.angle) * 26,
        vx: -kart.vx * 0.12, vy: -kart.vy * 0.12 - 22,
        life: 0.55, size: 9 + Math.random() * 9,
        colour: kart.offroad ? 'rgba(232,185,106,0.55)' : 'rgba(245,245,245,0.5)',
      });
    }
  }
  collideKarts(race, dt);
  stepHazards(race, dt);
  stepPickups(dt);
  updatePlaces();
  race.feedTimer -= dt;
  if (race.feedTimer <= 0 && race.feed.length) { race.feed.shift(); race.feedTimer = 1.6; }
}

function stepPickups(dt) {
  for (const box of race.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 46 * 46) {
        box.active = false;
        box.respawn = 6;
        kart.roulette = 0.9;
        burst(box.x, box.y, 14, ['#7fe7dc', '#b04de8', '#ffffff']);
        break;
      }
    }
  }
  for (const coin of race.coins) {
    if (coin.taken) continue;
    for (const kart of race.karts) {
      const dx = kart.x - coin.x, dy = kart.y - coin.y;
      const reach = kart.magnet > 0 ? 190 : 40;
      if (dx * dx + dy * dy < reach * reach) {
        if (kart.magnet > 0 && dx * dx + dy * dy > 42 * 42) {
          coin.x += dx * dt * 5.5;
          coin.y += dy * dt * 5.5;
        } else {
          coin.taken = true;
          kart.coins++;
          kart.boost = Math.max(kart.boost, 0.16); // dates are tiny boosts
          if (kart.isPlayer) sound.coin();
          burst(coin.x, coin.y, 6, ['#ffd23f', '#fff7e0']);
        }
        break;
      }
    }
  }
  for (const pad of race.pads) {
    for (const kart of race.karts) {
      const dx = kart.x - pad.x, dy = kart.y - pad.y;
      if (dx * dx + dy * dy < 52 * 52 && kart.boost < 0.7) {
        kart.boost = 0.95;
        if (kart.isPlayer) { race.event(kart, '⚡ Boost pad!'); sound.boost(); }
      }
    }
  }
}

// ---------- drawing ----------
function draw(now) {
  const player = race.karts[0];
  const focus = race.state === 'menu' ? null : player;
  const targetX = focus ? focus.x + focus.vx * 0.22 : WORLD.w / 2 + Math.sin(now * 0.00007) * 420;
  const targetY = focus ? focus.y + focus.vy * 0.22 : WORLD.h / 2 + Math.cos(now * 0.00009) * 260;
  race.camera.x += (targetX - race.camera.x) * 0.085;
  race.camera.y += (targetY - race.camera.y) * 0.085;
  const halfW = VIEW.w / 2 / VIEW.zoom, halfH = VIEW.h / 2 / VIEW.zoom;
  race.camera.x = Math.max(halfW - 60, Math.min(WORLD.w - halfW + 60, race.camera.x));
  race.camera.y = Math.max(halfH - 60, Math.min(WORLD.h - halfH + 60, race.camera.y));

  ctx.fillStyle = '#e8b96a';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(VIEW.zoom, VIEW.zoom);
  ctx.translate(-race.camera.x, -race.camera.y);
  ctx.drawImage(worldCanvas, 0, 0);
  drawPickups(ctx, race, now / 1000);
  for (const p of race.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.colour; ctx.fill();
  }
  ctx.globalAlpha = 1;
  const drawOrder = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of drawOrder) drawKart(ctx, kart, now / 1000);
  ctx.restore();

  if (race.state === 'menu') drawMenu(ctx, race, now / 1000);
  else {
    drawHud(ctx, race);
    if (race.banner) outlined(ctx, race.banner, VIEW.w / 2, 168, 72, '#ffd23f');
    if (race.state === 'countdown') drawCountdown(ctx, race);
    if (race.state === 'results') drawResults(ctx, race);
    if (race.paused) drawPause(ctx);
  }
}

// ---------- staged screenshot scenes (the game's own renderer) ----------
function stageShot(kind) {
  resetRace();
  const player = race.karts[0];
  const place = (kart, s, lat, speed, lap, progressExtra = 0) => {
    const p = pointAt(s, lat);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * speed;
    kart.vy = Math.sin(p.angle) * speed;
    kart.speed = speed;
    kart.sample = ((Math.floor(s) % N) + N) % N;
    kart.lap = lap;
    kart.progress = (lap - 1) * N + s + progressExtra;
    kart.lapStart = 0;
  };
  if (kind === 'grid') {
    race.state = 'countdown';
    race.countdown = 2.4;
    race.time = 0;
  } else if (kind === 'race') {
    // Cover: mid-pack drift fight on lap 2, boost flames, item boxes ahead.
    race.state = 'race';
    race.time = 34.6;
    place(player, 214, -18, 392, 2);
    player.boost = 0.9; player.driftCharge = 1.7; player.item = 'chili'; player.coins = 6;
    player.bestLap = 16.9;
    const spots = [[238, 30], [228, -52], [202, 44], [190, -30], [178, 18], [164, -46], [150, 36]];
    race.karts.slice(1).forEach((kart, i) => place(kart, spots[i][0], spots[i][1], 338, 2));
    race.karts[3].boost = 0.8;
    race.feed = ['🔥 Orange drift boost!'];
  } else if (kind === 'item') {
    // Item row: player holds a Scarab Rocket, rival spins on oil, shield up.
    race.state = 'race';
    race.time = 48.3;
    place(player, 432, 6, 330, 2);
    player.item = 'scarab'; player.coins = 9; player.bestLap = 16.4;
    const spots = [[470, -34], [458, 40], [446, -58], [416, 52], [402, -20], [388, 30], [374, -44]];
    race.karts.slice(1).forEach((kart, i) => place(kart, spots[i][0], spots[i][1], 320, 2));
    race.karts[1].spin = 0.9;
    race.karts[2].shield = 6;
    const oilAt = pointAt(464, -30);
    race.slicks.push({ x: oilAt.x, y: oilAt.y, r: 30, life: 20, owner: race.karts[4] });
    const rocketAt = pointAt(452, 2);
    race.rockets.push({
      x: rocketAt.x, y: rocketAt.y, vx: 600, vy: 0,
      angle: rocketAt.angle, owner: player, life: 3,
    });
    race.feed = ['🪲 Scarab away!', '🛢 Oil slick! Mira spins!'];
  } else if (kind === 'finish') {
    // Crossing the line first on the final lap, results about to show.
    race.state = 'race';
    race.time = 52.7;
    place(player, N - 4, -12, 405, 3);
    player.boost = 1.0; player.coins = 12; player.bestLap = 16.1;
    const spots = [[N - 40, 34], [N - 62, -44], [N - 84, 20], [N - 106, -26], [N - 128, 44], [N - 150, -38], [N - 172, 12]];
    race.karts.slice(1).forEach((kart, i) => place(kart, spots[i][0], spots[i][1], 338, 3));
    race.feed = ['🏁 Final lap — you lead!'];
    race.banner = '🏁 FINISH — 1st!';
  }
  updatePlaces();
  race.camera.x = player.x;
  race.camera.y = player.y;
  // Settle particles so smoke/confetti reads in the still.
  for (let i = 0; i < 26; i++) {
    race.particles.push({
      x: player.x - Math.cos(player.angle) * (30 + i * 4) + (Math.random() - 0.5) * 26,
      y: player.y - Math.sin(player.angle) * (30 + i * 4) + (Math.random() - 0.5) * 26,
      vx: 0, vy: -14, life: 0.8, size: 8 + Math.random() * 10,
      colour: 'rgba(245,245,245,0.5)',
    });
  }
}

// ---------- boot + loop ----------
resetRace();
race.state = 'menu';
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

let last = performance.now();
let lastCount = 4;
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shot) {
    if (race.state === 'countdown') {
      race.countdown -= dt;
      const n = Math.ceil(race.countdown);
      if (n !== lastCount && n >= 0) { lastCount = n; sound.countdown(n === 0); }
      if (race.countdown <= 0) { race.state = 'race'; race.feed = ['GO! 🏁']; race.feedTimer = 1.6; }
    } else if (race.state === 'race' && !race.paused) {
      stepRace(dt);
    } else if (race.state === 'results') {
      // Winners' lap: karts keep rolling behind the results panel.
      for (const kart of race.karts) driveKart(race, kart, aiInput(race, kart, dt), dt);
      collideKarts(race, dt);
    }
    for (const p of race.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt;
    }
    race.particles = race.particles.filter((p) => p.life > 0);
  }
  const player = race.karts[0];
  sound.update(dt, player ? player.speed / 465 : 0, race.state === 'race' && !race.paused);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
