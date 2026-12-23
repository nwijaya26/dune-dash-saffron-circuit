// caravan.js — the signature mechanic: a five-camel spice caravan plodding
// along the racing line. Draft in its wake for a big sustained boost;
// touch a camel and you spin. Wired for player and AI alike.

import { N, pointAt } from './track.js';

export const CARAVAN_LANE = 34;        // lateral offset of the camel train
export const CAMELS = 5;
const CAMEL_GAP = 11;                  // samples between camels (~92 px)
const SPEED = 19;                      // samples/sec along the line (~160 px/s)

export function makeCaravan() {
  return { s: 330, lat: CARAVAN_LANE, speed: SPEED, phase: 0 };
}

// Camel world positions, head first.
export function camelPositions(caravan) {
  const out = [];
  for (let i = 0; i < CAMELS; i++) {
    const p = pointAt(caravan.s - i * CAMEL_GAP, caravan.lat);
    out.push({ x: p.x, y: p.y, angle: p.angle, i });
  }
  return out;
}

function wrapDelta(d) {
  d = ((d % N) + N) % N;
  return d > N / 2 ? d - N : d;
}

// Advance the caravan; apply draft boost and camel collisions to every kart.
// Returns nothing; kart.caravanDraft flags the HUD banner.
export function stepCaravan(race, dt) {
  const caravan = race.caravan;
  if (!caravan) return;
  caravan.s = (caravan.s + caravan.speed * dt) % N;
  caravan.phase += dt;
  const camels = camelPositions(caravan);
  const tailS = caravan.s - (CAMELS - 1) * CAMEL_GAP;

  for (const kart of race.karts) {
    kart.caravanDraft = false;
    if (kart.finished || kart.spin > 0) continue;
    // Lateral offset of the kart from the centreline, signed.
    const c = pointAt(kart.sample, 0);
    const lat = -(kart.x - c.x) * c.ty + (kart.y - c.y) * c.tx;
    const behindTail = wrapDelta(tailS - kart.sample);   // >0: kart behind tail
    const inLane = Math.abs(lat - caravan.lat) < 58;
    if (inLane && behindTail > 4 && behindTail < 42 && kart.speed > 150) {
      // In the wake: sustained boost while you hold the lane.
      kart.caravanDraft = true;
      kart.boost = Math.max(kart.boost, 0.55);
      kart.vx += Math.cos(kart.angle) * 260 * dt;
      kart.vy += Math.sin(kart.angle) * 260 * dt;
      if (kart.isPlayer && !kart.draftAnnounced) {
        kart.draftAnnounced = true;
        race.event(kart, '🐪 CARAVAN DRAFT — hold the lane!');
      }
    } else if (behindTail <= 4 || behindTail > 60) {
      kart.draftAnnounced = false;
    }
    // Camel contact spins you (shield pops; Mirage ghost / Shooting Star
    // pass clean through the train instead).
    if (kart.ghost > 0 || kart.star > 0) continue;
    if ((kart.camelCooldown || 0) > 0) { kart.camelCooldown -= dt; continue; }
    for (const camel of camels) {
      const dx = kart.x - camel.x, dy = kart.y - camel.y;
      if (dx * dx + dy * dy < 40 * 40 && kart.speed > 70) {
        kart.camelCooldown = 2.5;
        if (kart.shield > 0) {
          kart.shield = 0;
          race.event(kart, '🫧 Shield saved ' + kart.name + ' from a camel!');
        } else {
          kart.spin = 1.15;
          kart.spinDir = dx < 0 ? -1 : 1;
          kart.boost = 0;
          race.event(kart, '🐪 ' + kart.name + ' hit the caravan!');
        }
        break;
      }
    }
  }
}

// AI helper: lateral target when the caravan is just ahead — sit in the wake
// to draft, then swing out to pass once the boost is banked.
export function caravanAiLat(race, kart) {
  const caravan = race.caravan;
  if (!caravan) return null;
  const tailS = caravan.s - (CAMELS - 1) * CAMEL_GAP;
  const behindTail = wrapDelta(tailS - kart.sample);
  if (behindTail > 6 && behindTail < 55) {
    return kart.boost > 0.3 && behindTail < 16 ? -52 : caravan.lat;
  }
  // Alongside the train: keep clear of the camels.
  const headS = caravan.s;
  const rel = wrapDelta(headS - kart.sample);
  if (rel > -CAMELS * CAMEL_GAP - 4 && rel < 8) return -56;
  return null;
}
