// items.js — twenty-four spice-market items: what you can pick up, how
// the roulette favours racers who are behind (comebacks), and each effect.
// Distinct mechanics, not reskins: Mirage Veil ghosts through karts/
// hazards/camels, Sandstorm Jar drops a slowing grit patch, Genie Lamp
// swaps places with the kart ahead, Shooting Star is timed invincibility
// that spins rivals on contact, Falcon Dive is a faster tighter homing
// strike, Scorpion Trap is a wide dropped sting, Oasis Flask washes off
// slow/grit and shields, Sirocco Sail rides the storm wind itself,
// Saffron Surge boosts while pulling dates in, Pomegranate Burst is a
// wide short-lived dropped slick, Rosewater Mist washes off slow/grit
// and ghosts, Apricot Seeker is a slow loopy homing fruit that will not
// give up, Turmeric Cloud is a small long grit patch, Mint Tea Tonic
// shields while pulling dates in, Brass Bell shoves nearby rivals
// sideways, Fig Leaf Swap trades places with the kart behind.

import { N } from './track.js';

export const ITEMS = {
  chili:  { name: 'Chili Boost',  icon: '🌶', colour: '#e33f2e', blurb: 'A mouthful of fire: big boost' },
  scarab: { name: 'Scarab Rocket', icon: '🪲', colour: '#1d9e8f', blurb: 'Homes in on the kart ahead' },
  oil:    { name: 'Oil Slick',    icon: '🛢', colour: '#3a3f4a', blurb: 'Drop it behind you' },
  bubble: { name: 'Bubble Shield', icon: '🫧', colour: '#4db8e8', blurb: 'Blocks one hit' },
  magnet: { name: 'Date Magnet',  icon: '🧲', colour: '#b04de8', blurb: 'Pulls in golden dates' },
  devil:  { name: 'Dust Devil',   icon: '🌪', colour: '#e8a13c', blurb: 'Spins the kart ahead of you' },
  lantern:{ name: 'Lantern Flare',icon: '🏮', colour: '#f2a541', blurb: 'Dazzles the kart ahead: slow!' },
  carpet: { name: 'Magic Carpet', icon: '🧞', colour: '#7a2a6e', blurb: 'Hover over sand, no slowdown' },
  mirage: { name: 'Mirage Veil',  icon: '🌫', colour: '#9adbe8', blurb: 'Ghost through karts & hazards' },
  sandstorm:{ name: 'Sandstorm Jar', icon: '🏺', colour: '#d9a441', blurb: 'Drop grit: rivals crawl & wobble' },
  genie:  { name: 'Genie Lamp',   icon: '🪔', colour: '#ffd23f', blurb: 'Swap places with the kart ahead' },
  star:   { name: 'Shooting Star',icon: '🌟', colour: '#ffe95a', blurb: 'Invincible — bump rivals into a spin' },
  falcon: { name: 'Falcon Dive',  icon: '🦅', colour: '#8a5a2a', blurb: 'Fast falcon homes in, tight turn' },
  scorpion:{ name: 'Scorpion Trap',icon: '🦂', colour: '#a83226', blurb: 'Drop a wide sting behind you' },
  flask:  { name: 'Oasis Flask',  icon: '💧', colour: '#37b6e8', blurb: 'Washes off slow & grit, shields' },
  sail:   { name: 'Sirocco Sail', icon: '⛵', colour: '#f7e8c8', blurb: 'Ride the wind: fast, storm-proof' },
  saffron:{ name: 'Saffron Surge', icon: '🌼', colour: '#f5a623', blurb: 'Boost that pulls in golden dates' },
  pomegranate:{ name: 'Pomegranate Burst', icon: '🍎', colour: '#c21847', blurb: 'Drop a wide, juicy slick' },
  rosewater:{ name: 'Rosewater Mist', icon: '🌹', colour: '#e86a92', blurb: 'Wash off slow & grit, ghost away' },
  apricot:{ name: 'Apricot Seeker', icon: '🍑', colour: '#f2994a', blurb: 'Slow homing fruit, never gives up' },
  turmeric:{ name: 'Turmeric Cloud', icon: '💛', colour: '#e3b505', blurb: 'Drop a small cloud of grit' },
  mint:   { name: 'Mint Tea Tonic', icon: '🍵', colour: '#3fae6a', blurb: 'Shield up, dates drift to you' },
  bell:   { name: 'Brass Bell',   icon: '🔔', colour: '#c99700', blurb: 'Ring it: nearby rivals shoved aside' },
  fig:    { name: 'Fig Leaf Swap', icon: '🍃', colour: '#5a8f3e', blurb: 'Swap places with the kart behind' },
};
export const ITEM_COUNT = Object.keys(ITEMS).length;   // 24 items

// Position-weighted draw: leaders mostly get defence, tail-enders get rockets.
export function rollItem(place, fieldSize, rand = Math.random) {
  const behind = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1); // 0 = 1st
  const table = [
    ['chili', 26],
    ['bubble', 22 - behind * 10],
    ['oil', 20 - behind * 8],
    ['magnet', 12 + behind * 8],
    ['scarab', 6 + behind * 26],
    ['devil', 2 + behind * 14],
    ['lantern', 10 + behind * 10],
    ['carpet', 8 + behind * 12],
    ['mirage', 9 + behind * 8],
    ['sandstorm', 14 - behind * 6],
    ['genie', 1 + behind * 16],
    ['star', 2 + behind * 14],
    ['falcon', 3 + behind * 18],
    ['scorpion', 13 - behind * 5],
    ['flask', 11 - behind * 4],
    ['sail', 7 + behind * 13],
    ['saffron', 14 + behind * 6],
    ['pomegranate', 12 - behind * 5],
    ['rosewater', 9 + behind * 7],
    ['apricot', 2 + behind * 16],
    ['turmeric', 11 - behind * 4],
    ['mint', 10 - behind * 3],
    ['bell', 3 + behind * 12],
    ['fig', 1 + behind * 14],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let pick = rand() * total;
  for (const [id, w] of table) { pick -= w; if (pick <= 0) return id; }
  return 'chili';
}

// Fire `kart`'s held item. `race` exposes karts, slicks, rockets and events.
export function useItem(race, kart) {
  const id = kart.item;
  if (!id || kart.spin > 0 || kart.finished) return false;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (id === 'chili') {
    kart.boost = Math.max(kart.boost, 1.5);
    race.event(kart, '🌶 Chili Boost!');
  } else if (id === 'bubble') {
    kart.shield = 9;
    race.event(kart, '🫧 Shield up');
  } else if (id === 'magnet') {
    kart.magnet = 7;
    race.event(kart, '🧲 Date Magnet!');
  } else if (id === 'oil') {
    race.slicks.push({ x: kart.x - fx * 44, y: kart.y - fy * 44, r: 30, life: 22, owner: kart });
    race.event(kart, '🛢 Oil dropped');
  } else if (id === 'scarab') {
    race.rockets.push({
      x: kart.x + fx * 40, y: kart.y + fy * 40,
      vx: fx * 620, vy: fy * 620, angle: kart.angle, owner: kart, life: 4.5,
    });
    race.event(kart, '🪲 Scarab away!');
  } else if (id === 'lantern') {
    const ahead = race.kartAheadOf(kart);
    if (ahead && ahead.shield > 0) {
      ahead.shield = 0;
      race.event(ahead, '🫧 Shield blocked the Lantern Flare!');
    } else if (ahead && ahead.star > 0) {
      race.event(kart, '🌟 ' + ahead.name + ' shrugs off the Lantern Flare!');
    } else if (ahead) {
      ahead.slow = 2.6;
      ahead.boost = 0;
      race.event(kart, '🏮 Lantern Flare dazzles ' + ahead.name + '!');
    } else {
      kart.boost = Math.max(kart.boost, 0.7);
      race.event(kart, '🏮 Lantern Flare fizzles');
    }
  } else if (id === 'carpet') {
    kart.carpet = 3.2;
    kart.boost = Math.max(kart.boost, 0.85);
    race.event(kart, '🧞 Magic Carpet — sand can\'t slow you!');
  } else if (id === 'devil') {
    const ahead = race.kartAheadOf(kart);
    if (ahead) { hitKart(race, ahead, kart, '🌪 Dust Devil!'); }
    else { kart.boost = Math.max(kart.boost, 0.7); race.event(kart, '🌪 Dust Devil fizzles'); }
  } else if (id === 'mirage') {
    kart.ghost = 4;
    kart.boost = Math.max(kart.boost, 0.6);
    race.event(kart, '🌫 Mirage Veil — ghosting through!');
  } else if (id === 'sandstorm') {
    race.sandPatches.push({ x: kart.x - fx * 52, y: kart.y - fy * 52, r: 58, life: 18, owner: kart, spin: Math.random() * 6 });
    race.event(kart, '🏺 Sandstorm Jar dropped');
  } else if (id === 'genie') {
    const ahead = race.kartAheadOf(kart);
    if (ahead && ahead.shield > 0) {
      ahead.shield = 0;
      race.event(ahead, '🫧 Shield blocked the Genie Lamp!');
    } else if (ahead) {
      // Swap track position wholesale: place, sample, progress, velocity.
      for (const key of ['x', 'y', 'angle', 'vx', 'vy', 'sample', 'progress']) {
        const tmp = kart[key]; kart[key] = ahead[key]; ahead[key] = tmp;
      }
      kart.lap = Math.floor(kart.progress / N) + 1;
      ahead.lap = Math.floor(ahead.progress / N) + 1;
      kart.geniefx = 1.2; ahead.geniefx = 1.2;
      kart.boost = Math.max(kart.boost, 0.5);
      race.event(kart, '🪔 Genie Lamp swaps with ' + ahead.name + '!');
    } else {
      kart.boost = Math.max(kart.boost, 0.9);
      race.event(kart, '🪔 Genie Lamp fizzles into boost');
    }
  } else if (id === 'star') {
    kart.star = 5;
    kart.boost = Math.max(kart.boost, 0.8);
    race.event(kart, '🌟 Shooting Star — invincible!');
  } else if (id === 'falcon') {
    // Faster and tighter-turning than the Scarab, shorter-lived.
    race.rockets.push({
      x: kart.x + fx * 40, y: kart.y + fy * 40,
      vx: fx * 700, vy: fy * 700, angle: kart.angle, owner: kart, life: 3.4,
      kind: 'falcon', speed: 700, turn: 5.2, label: '🦅 Falcon Dive hit!',
    });
    race.event(kart, '🦅 Falcon Dive away!');
  } else if (id === 'scorpion') {
    race.slicks.push({
      x: kart.x - fx * 48, y: kart.y - fy * 48, r: 40, life: 24, owner: kart,
      kind: 'scorpion', label: '🦂 Scorpion sting!',
    });
    race.event(kart, '🦂 Scorpion Trap set');
  } else if (id === 'flask') {
    kart.slow = 0;
    kart.grit = 0;
    kart.shield = Math.max(kart.shield, 4);
    kart.boost = Math.max(kart.boost, 0.6);
    race.event(kart, '💧 Oasis Flask — clear eyes, shield up!');
  } else if (id === 'sail') {
    kart.sail = 4;
    kart.boost = Math.max(kart.boost, 0.7);
    race.event(kart, '⛵ Sirocco Sail — ride the wind!');
  } else if (id === 'saffron') {
    // Gentler than Chili, but the spice trail pulls golden dates in.
    kart.boost = Math.max(kart.boost, 1.0);
    kart.magnet = Math.max(kart.magnet, 4);
    race.event(kart, '🌼 Saffron Surge!');
  } else if (id === 'pomegranate') {
    // Wider than oil or the scorpion, but the juice dries fast.
    race.slicks.push({
      x: kart.x - fx * 52, y: kart.y - fy * 52, r: 48, life: 16, owner: kart,
      kind: 'pomegranate', label: '🍎 Pomegranate Burst!',
    });
    race.event(kart, '🍎 Pomegranate Burst dropped');
  } else if (id === 'rosewater') {
    kart.slow = 0;
    kart.grit = 0;
    kart.ghost = Math.max(kart.ghost, 2.2);
    kart.boost = Math.max(kart.boost, 0.5);
    race.event(kart, '🌹 Rosewater Mist — clean and ghosting!');
  } else if (id === 'apricot') {
    // Slower than the Scarab, but turns far tighter and hunts far longer.
    race.rockets.push({
      x: kart.x + fx * 40, y: kart.y + fy * 40,
      vx: fx * 470, vy: fy * 470, angle: kart.angle, owner: kart, life: 5.6,
      kind: 'apricot', speed: 470, turn: 6.8, label: '🍑 Apricot Seeker hit!',
    });
    race.event(kart, '🍑 Apricot Seeker away!');
  } else if (id === 'turmeric') {
    // Smaller than the Sandstorm Jar, but the yellow grit hangs around.
    race.sandPatches.push({
      x: kart.x - fx * 50, y: kart.y - fy * 50, r: 44, life: 19, owner: kart,
      kind: 'turmeric', spin: Math.random() * 6,
    });
    race.event(kart, '💛 Turmeric Cloud dropped');
  } else if (id === 'mint') {
    kart.shield = Math.max(kart.shield, 6);
    kart.magnet = Math.max(kart.magnet, 5);
    race.event(kart, '🍵 Mint Tea Tonic — shield and dates!');
  } else if (id === 'bell') {
    // A market bell rung hard: every solid rival close by is shoved
    // away from the ringer; a shield pops instead of taking the shove.
    let shoved = 0;
    for (const other of race.karts) {
      if (other === kart || other.finished || other.ghost > 0 || other.star > 0) continue;
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d > 185) continue;
      if (other.shield > 0) {
        other.shield = 0;
        race.event(other, '🫧 Shield blocked the Brass Bell!');
        continue;
      }
      const push = 330 * (1 - d / 240);
      other.vx += (dx / d) * push;
      other.vy += (dy / d) * push;
      shoved++;
    }
    kart.boost = Math.max(kart.boost, 0.4);
    race.event(kart, shoved
      ? '🔔 Brass Bell shoves ' + shoved + ' rival' + (shoved > 1 ? 's' : '') + ' aside!'
      : '🔔 Brass Bell rings — nobody close');
  } else if (id === 'fig') {
    // The Genie Lamp in reverse: trade places with the nearest kart
    // behind — an escape hatch when the pack is on your tail.
    let behindKart = null, bestGap = Infinity;
    for (const other of race.karts) {
      if (other === kart || other.finished || other.ghost > 0) continue;
      const gap = kart.progress - other.progress;
      if (gap > 0 && gap < bestGap) { bestGap = gap; behindKart = other; }
    }
    if (behindKart && behindKart.shield > 0) {
      behindKart.shield = 0;
      race.event(behindKart, '🫧 Shield blocked the Fig Leaf Swap!');
    } else if (behindKart) {
      for (const key of ['x', 'y', 'angle', 'vx', 'vy', 'sample', 'progress']) {
        const tmp = kart[key]; kart[key] = behindKart[key]; behindKart[key] = tmp;
      }
      kart.lap = Math.floor(kart.progress / N) + 1;
      behindKart.lap = Math.floor(behindKart.progress / N) + 1;
      kart.geniefx = 1.2; behindKart.geniefx = 1.2;
      kart.boost = Math.max(kart.boost, 0.5);
      race.event(kart, '🍃 Fig Leaf Swap trades with ' + behindKart.name + '!');
    } else {
      kart.boost = Math.max(kart.boost, 0.9);
      race.event(kart, '🍃 Fig Leaf Swap fizzles into boost');
    }
  }
  return true;
}

// One clean hit: ghost/star karts shrug it off, shield pops, else spin once.
export function hitKart(race, victim, attacker, label) {
  if (victim.finished || victim.spin > 0) return false;
  if (victim.ghost > 0 || victim.star > 0) return false;
  if (victim.shield > 0) {
    victim.shield = 0;
    race.event(victim, '🫧 Shield saved ' + victim.name + '!');
    return true;
  }
  victim.spin = 1.15;
  victim.spinDir = victim.x < (attacker ? attacker.x : victim.x) ? -1 : 1;
  victim.boost = 0;
  race.event(victim, label + ' ' + victim.name + ' spins!');
  return true;
}
