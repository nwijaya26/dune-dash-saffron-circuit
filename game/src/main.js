// main.js — Dune Dash game loop: states (menu, countdown, race, results),
// keyboard + mouse input, pickups, particles, camera, and staged screenshot
// scenes (?shot=grid|race|item|finish) rendered by the game's own code.

import {
  CIRCUIT, CIRCUITS, CUPS, LAPS, N, WORLD, makeItemBoxes, makeCoins,
  makeBoostPads, makeScenery, pointAt, setCircuit,
} from './track.js';
import { makeCaravan, stepCaravan } from './caravan.js';
import { makeKart, driveKart, aiInput, collideKarts, stepHazards } from './karts.js';
import { rollItem, useItem } from './items.js';
import { SoundBank } from './audio.js';
import {
  VIEW, paintWorld, drawKart, drawPickups, drawHud, drawCaravan,
  drawMenu, drawCountdown, drawResults, drawPause, drawStormOverlay,
  ordinal, outlined, menuCardRect, cupButtonRect, REVERSE_BUTTON,
  NIGHT_BUTTON, STORM_BUTTON,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
let worldCanvas = paintWorld(makeScenery());

const DIFFICULTIES = [
  { name: 'Cruise', pace: 0.94 },
  { name: 'Spicy', pace: 1.0 },
  { name: 'Scorching', pace: 1.05 },
];

const race = {
  state: 'menu',           // menu | countdown | race | results
  mode: 'single',          // single | cup (6 races, cumulative points)
  menuReverse: false,      // track-select direction toggle
  menuNight: false,        // track-select day/night toggle
  menuStorm: false,        // track-select clear/storm toggle (48 layouts)
  menuCup: 0,              // highlighted cup on track select (of 4)
  cupChoice: 0,            // cup being raced (index into CUPS)
  cupIndex: 0,             // race within that cup
  cupPoints: Array(12).fill(0),        // one slot per racer (12 karts)
  cupRacePoints: Array(12).fill(0),
  cupAwarded: false,
  caravan: makeCaravan(),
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
  sandPatches: [],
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
      if (other === kart || other.finished || other.ghost > 0) continue;
      const gap = other.progress - kart.progress;
      if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
    }
    return best;
  },
  onFinish(kart) {
    if (kart.isPlayer) {
      if (this.mode === 'cup' && !this.cupAwarded) {
        this.cupAwarded = true;
        const pts = [24, 20, 16, 13, 11, 9, 7, 5, 4, 3, 2, 1]; // 12 places score
        for (const k of this.karts) {
          this.cupRacePoints[k.index] = pts[k.place - 1] || 0;
          this.cupPoints[k.index] += this.cupRacePoints[k.index];
        }
      }
      this.state = 'results';
      sound.fanfare();
      burst(kart.x, kart.y, 90, ['#ffd23f', '#f2542d', '#1d9e8f', '#fff7e0']);
    } else {
      this.event(kart, '🏁 ' + kart.name + ' finished ' + ordinal(kart.place));
    }
  },
};

function loadCircuit(index, reverse = false, night = false, storm = false) {
  setCircuit(index, reverse, night, storm);
  worldCanvas = paintWorld(makeScenery());
}

function startSingle(index) {
  race.mode = 'single';
  loadCircuit(index, race.menuReverse, race.menuNight, race.menuStorm);
  resetRace();
}

function startCup(choice = race.menuCup) {
  race.mode = 'cup';
  race.cupChoice = ((choice % CUPS.length) + CUPS.length) % CUPS.length;
  race.menuCup = race.cupChoice;
  race.cupIndex = 0;
  race.cupPoints = Array(12).fill(0);
  race.cupRacePoints = Array(12).fill(0);
  const first = CUPS[race.cupChoice].layouts[0];
  loadCircuit(first.index, first.reverse, first.night, first.storm);
  resetRace();
}

function advanceFromResults() {
  const layouts = CUPS[race.cupChoice].layouts;
  if (race.mode === 'cup' && race.cupIndex < layouts.length - 1) {
    race.cupIndex++;
    const layout = layouts[race.cupIndex];
    loadCircuit(layout.index, layout.reverse, layout.night, layout.storm);
    resetRace();
  } else if (race.mode === 'cup') {
    race.mode = 'single';
    race.state = 'menu';
  } else {
    resetRace();
  }
}

function resetRace() {
  race.time = 0;
  race.cupAwarded = false;
  race.caravan = makeCaravan();
  race.countdown = 3.6;
  race.state = 'countdown';
  race.paused = false;
  race.boxes = makeItemBoxes();
  race.coins = makeCoins();
  race.pads = makeBoostPads();
  race.slicks = [];
  race.sandPatches = [];
  race.rockets = [];
  race.particles = [];
  race.feed = [];
  race.banner = null;
  // Player starts 4th of 12 on the grid (6 rows x 2): comebacks are the game.
  const gridOrder = [3, 1, 2, 0, 4, 5, 6, 7, 8, 9, 10, 11];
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
    if (key >= '1' && key <= '6') startSingle(Number(key) - 1);
    if (key === 'r' || key === 'v') race.menuReverse = !race.menuReverse;
    if (key === 'n') race.menuNight = !race.menuNight;
    if (key === 't') race.menuStorm = !race.menuStorm;
    if (key === 'q') race.menuCup = (race.menuCup + 1) % CUPS.length;
    if (key === 'c' || key === 'enter' || key === ' ') startCup();
    if (key === 'd') setDifficulty((race.difficultyIndex + 1) % DIFFICULTIES.length);
  } else if (race.state === 'results' && (key === 'enter' || key === ' ')) {
    advanceFromResults();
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
    for (let i = 0; i < CIRCUITS.length; i++) {
      const r = menuCardRect(i);
      if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) { startSingle(i); return; }
    }
    if (p.x > REVERSE_BUTTON.x && p.x < REVERSE_BUTTON.x + REVERSE_BUTTON.w &&
        p.y > REVERSE_BUTTON.y && p.y < REVERSE_BUTTON.y + REVERSE_BUTTON.h) {
      race.menuReverse = !race.menuReverse; return;
    }
    if (p.x > NIGHT_BUTTON.x && p.x < NIGHT_BUTTON.x + NIGHT_BUTTON.w &&
        p.y > NIGHT_BUTTON.y && p.y < NIGHT_BUTTON.y + NIGHT_BUTTON.h) {
      race.menuNight = !race.menuNight; return;
    }
    if (p.x > STORM_BUTTON.x && p.x < STORM_BUTTON.x + STORM_BUTTON.w &&
        p.y > STORM_BUTTON.y && p.y < STORM_BUTTON.y + STORM_BUTTON.h) {
      race.menuStorm = !race.menuStorm; return;
    }
    for (let i = 0; i < CUPS.length; i++) {
      const r = cupButtonRect(i);
      if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) { startCup(i); return; }
    }
    for (let i = 0; i < 3; i++) {
      const bx = 796 + i * 138;
      if (p.x > bx && p.x < bx + 128 && p.y > 510 && p.y < 562) setDifficulty(i);
    }
  } else if (race.state === 'results') {
    advanceFromResults();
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
  stepCaravan(race, dt);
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
  if (race.fixedCamera) {
    race.camera.x = race.fixedCamera.x;
    race.camera.y = race.fixedCamera.y;
  } else {
    race.camera.x += (targetX - race.camera.x) * 0.085;
    race.camera.y += (targetY - race.camera.y) * 0.085;
  }
  const halfW = VIEW.w / 2 / VIEW.zoom, halfH = VIEW.h / 2 / VIEW.zoom;
  race.camera.x = Math.max(halfW - 60, Math.min(WORLD.w - halfW + 60, race.camera.x));
  race.camera.y = Math.max(halfH - 60, Math.min(WORLD.h - halfH + 60, race.camera.y));

  ctx.fillStyle = CIRCUIT.ground[1];
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(VIEW.zoom, VIEW.zoom);
  ctx.translate(-race.camera.x, -race.camera.y);
  ctx.drawImage(worldCanvas, 0, 0);
  drawPickups(ctx, race, now / 1000);
  drawCaravan(ctx, race, now / 1000);
  for (const p of race.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.colour; ctx.fill();
  }
  ctx.globalAlpha = 1;
  const drawOrder = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of drawOrder) drawKart(ctx, kart, now / 1000);
  ctx.restore();

  if (race.state !== 'menu') drawStormOverlay(ctx, now / 1000);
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
  if (kind === 'race') kind = 'cover';
  if (kind === 'finish' || kind === 'item') kind = 'cup';
  if (kind === 'tracks') {
    // Track select, reverse + night + storm toggles on: 48 layouts, the
    // four named cups and the Midnight Storm Cup highlighted.
    race.menuReverse = true;
    race.menuNight = true;
    race.menuStorm = true;
    race.menuCup = 3;
    loadCircuit(0, true, true, true);
    resetRace();
    race.state = 'menu';
    race.camera.x = WORLD.w / 2;
    race.camera.y = WORLD.h / 2;
    return;
  }
  if (kind === 'cup') {
    // Midnight Storm Cup final standings: race 6 is Salt Flat Reverse
    // Night Storm, dust streaking past the results panel.
    race.mode = 'cup';
    race.cupChoice = 3;
    race.menuCup = 3;
    race.cupIndex = 5;
    const last = CUPS[3].layouts[5];
    loadCircuit(last.index, last.reverse, last.night, last.storm);
  } else if (kind === 'grid') {
    // Countdown grid in a night storm: Canyon Reverse Night Storm, all
    // 6 rows (12 karts) in frame under headlights and blowing dust.
    race.mode = 'single';
    loadCircuit(2, true, true, true);
  } else {
    race.mode = 'single';
    loadCircuit(0);
  }
  resetRace();
  const player = race.karts[0];
  const place = (kart, s, lat, speed, lap) => {
    const p = pointAt(s, lat);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * speed;
    kart.vy = Math.sin(p.angle) * speed;
    kart.speed = speed;
    kart.sample = ((Math.floor(s) % N) + N) % N;
    kart.lap = lap;
    kart.progress = (lap - 1) * N + s;
    kart.lapStart = 0;
  };
  if (kind === 'grid') {
    race.state = 'countdown';
    race.countdown = 2.4;
    race.time = 0;
  } else if (kind === 'cover') {
    // Cover: player drafting the camel caravan at full boost, pack behind.
    // The item row that would sit on the camels is cleared so the caravan
    // and its wake chevrons read clean.
    race.state = 'race';
    race.time = 34.6;
    race.caravan.s = 270;
    for (const box of race.boxes) if (box.s === 250) box.active = false;
    place(player, 208, 34, 438, 2);          // in the wake, behind the tail
    player.boost = 0.9; player.caravanDraft = true;
    player.item = 'bell'; player.coins = 6; player.bestLap = 16.9;
    const spots = [[198, -40], [190, 8], [182, -62], [174, 30], [164, -24], [154, 48], [144, -48],
      [136, 20], [126, -36], [116, 44], [106, -16]];   // all 11 rivals in the pack
    race.karts.slice(1).forEach((kart, i) => place(kart, spots[i][0], spots[i][1], 338, 2));
    race.karts[1].item = 'apricot';   // new item in the pack
    race.karts[3].carpet = 2.5;
    race.karts[5].star = 4;      // Shooting Star aura in the pack
    race.karts[7].sail = 3;      // Sirocco Sail canvas billowing
    race.karts[8].ghost = 3;     // Mirage Veil rival, translucent
    const trap = pointAt(150, -52);
    race.slicks.push({ x: trap.x, y: trap.y, r: 48, life: 16,
      owner: race.karts[2], kind: 'pomegranate', label: '🍎 Pomegranate Burst!' });
    const cloud = pointAt(132, 58);
    race.sandPatches.push({ x: cloud.x, y: cloud.y, r: 44, life: 19,
      owner: race.karts[4], kind: 'turmeric', spin: 1.2 });
    race.feed = ['🐪 CARAVAN DRAFT — hold the lane!'];
  } else if (kind === 'cup') {
    race.state = 'results';
    race.time = 52.7;
    place(player, N - 6, -12, 405, 3);
    player.boost = 1.0; player.coins = 12; player.bestLap = 16.1;
    player.finished = true; player.finishTime = 52.7;
    const spots = [[N - 44, 34], [N - 66, -44], [N - 88, 20], [N - 110, -26], [N - 132, 44], [N - 154, -38],
      [N - 176, 12], [N - 198, -30], [N - 220, 38], [N - 242, -18], [N - 264, 26]];
    race.karts.slice(1).forEach((kart, i) => {
      place(kart, spots[i][0], spots[i][1], 338, 3);
      kart.finished = true;
      kart.finishTime = 54.1 + i * 1.3;
    });
    race.caravan.s = 120;
    race.cupPoints = [118, 104, 96, 88, 79, 71, 63, 55, 47, 39, 31, 24];
    race.cupRacePoints = [24, 20, 16, 13, 11, 9, 7, 5, 4, 3, 2, 1];
    race.feed = ['⛈ Midnight Storm Cup decided at Salt Flat Reverse Night Storm!'];
  }
  updatePlaces();
  race.camera.x = player.x;
  race.camera.y = player.y;
  if (kind === 'grid') {
    // Frame the whole 12-kart grid (6 rows), not just the player's row.
    const mid = pointAt(N - 80, 0);
    race.fixedCamera = { x: mid.x, y: mid.y };
  }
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
