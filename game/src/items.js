// items.js — spice-market items: what you can pick up, how the roulette
// favours racers who are behind (comebacks), and each item's effect.

export const ITEMS = {
  chili:  { name: 'Chili Boost',  icon: '🌶', colour: '#e33f2e', blurb: 'A mouthful of fire: big boost' },
  scarab: { name: 'Scarab Rocket', icon: '🪲', colour: '#1d9e8f', blurb: 'Homes in on the kart ahead' },
  oil:    { name: 'Oil Slick',    icon: '🛢', colour: '#3a3f4a', blurb: 'Drop it behind you' },
  bubble: { name: 'Bubble Shield', icon: '🫧', colour: '#4db8e8', blurb: 'Blocks one hit' },
  magnet: { name: 'Date Magnet',  icon: '🧲', colour: '#b04de8', blurb: 'Pulls in golden dates' },
  devil:  { name: 'Dust Devil',   icon: '🌪', colour: '#e8a13c', blurb: 'Spins the kart ahead of you' },
  lantern:{ name: 'Lantern Flare',icon: '🏮', colour: '#f2a541', blurb: 'Dazzles the kart ahead: slow!' },
  carpet: { name: 'Magic Carpet', icon: '🧞', colour: '#7a2a6e', blurb: 'Hover over sand, no slowdown' },
};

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
  }
  return true;
}

// One clean hit: shield pops, otherwise the kart spins exactly once.
export function hitKart(race, victim, attacker, label) {
  if (victim.finished || victim.spin > 0) return false;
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
