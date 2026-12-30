// Stone physics: sliding, curl, sweeping and collisions on the sheet.
import { BACK_LINE_X, CURL_ACCEL, HACK, HOG_LINE_X, HOUSE, ICE_FRICTION, RESTITUTION, SHEET, STONE_RADIUS, SWEEP_CURL_MULT, SWEEP_FRICTION_CUT, SWEEP_SIDE_ACCEL } from "./config.js";

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0, angle: 0,
    live: true, trail: [], trailFade: 0, hitLiveStone: false, clack: 0,
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.live && speedOf(s) > 2);
}

const FIXED_DT = 1 / 120;

// Advance physics in fixed 120 Hz substeps whatever the caller's dt, so the
// live game (60/120 Hz display) and simulateShot (30 Hz) agree on the line.
export function stepStones(stones, dt, sweeping, runningStone, sweepSide = 0) {
  let remaining = dt;
  while (remaining > 1e-9) {
    const h = Math.min(FIXED_DT, remaining);
    stepOnce(stones, h, sweeping, runningStone, sweepSide);
    remaining -= h;
  }
}

function stepOnce(stones, dt, sweeping, runningStone, sweepSide = 0) {
  for (const stone of stones) {
    if (!stone.live) continue;
    const speed = speedOf(stone);
    if (speed <= 0) continue;
    const isRunning = stone === runningStone;
    const brushed = isRunning && sweeping;
    const friction = ICE_FRICTION * (brushed ? SWEEP_FRICTION_CUT : 1);
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    // Curl: rotation drags the stone sideways, stronger as it slows.
    // Sweeping holds the line straighter; unswept, the stone bites and bends.
    const curl = CURL_ACCEL * stone.spin * (brushed ? SWEEP_CURL_MULT : 1)
      * Math.min(1.6, 90 / Math.max(speed, 40));
    stone.vx += (-uy * curl - ux * friction) * dt;
    stone.vy += (ux * curl - uy * friction) * dt;
    // Directional sweeping: brush left/right of the path and the stone
    // drifts toward the brushed side; centre sweeping only carries/straightens.
    if (brushed && sweepSide) stone.vy += sweepSide * SWEEP_SIDE_ACCEL * dt;
    if (speedOf(stone) < 3 || (stone.vx * ux + stone.vy * uy) <= 0) {
      stone.vx = 0;
      stone.vy = 0;
    }
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    // Handle turns with the stone's own rotation, in its spin direction.
    stone.angle += stone.spin * speedOf(stone) * dt * 0.006;
    if (isRunning && stone.trail && speedOf(stone) > 8) {
      const last = stone.trail[stone.trail.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 7) {
        stone.trail.push({ x: stone.x, y: stone.y, swept: sweeping });
        if (stone.trail.length > 160) stone.trail.shift();
      }
    }
    if (stone.y < SHEET.y + STONE_RADIUS || stone.y > SHEET.y + SHEET.height - STONE_RADIUS
        || stone.x > BACK_LINE_X + STONE_RADIUS || stone.x < SHEET.x - STONE_RADIUS) {
      stone.live = false;
      stone.vx = 0;
      stone.vy = 0;
    }
  }
  collide(stones);
  collide(stones); // second pass settles dense clusters without tunnelling
}

function collide(stones) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (!a.live || !b.live) continue;
      if (a.vx === 0 && a.vy === 0 && b.vx === 0 && b.vy === 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_RADIUS * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative >= 0) continue;
      const impulse = -(1 + RESTITUTION) * relative / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      // Symmetric spin coupling: both stones keep most of their rotation and
      // trade a little, plus tangential kick from an off-centre hit. Order
      // in the array must not decide whose spin survives.
      const tangent = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
      const sa = a.spin;
      const sb = b.spin;
      a.spin = sa * 0.65 - sb * 0.15 + tangent * 0.0006;
      b.spin = sb * 0.65 - sa * 0.15 - tangent * 0.0006;
      a.hitLiveStone = true;
      b.hitLiveStone = true;
      const strength = Math.min(1, -relative / 320);
      a.clack = Math.max(a.clack || 0, strength);
      b.clack = Math.max(b.clack || 0, strength);
    }
  }
}

// A delivered stone that stops short of the hog line is removed, as in real
// curling — unless it struck a live stone on the way (then it stays).
export function enforceHogLine(stone) {
  if (stone.live && !stone.hitLiveStone && stone.x + STONE_RADIUS < HOG_LINE_X) {
    stone.live = false;
    return true;
  }
  return false;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

export function inHouse(stone) {
  return stone.live && distanceToButton(stone) <= HOUSE.radii[0] + STONE_RADIUS;
}

// Free guard zone: between hog line and house, not touching the house.
export function inFreeGuardZone(stone) {
  return stone.live && stone.x >= HOG_LINE_X
    && distanceToButton(stone) > HOUSE.radii[0] + STONE_RADIUS;
}

// Curling scoring: only the team with the closest stone scores, one per stone
// inside the house that beats the opponent's best.
export function scoreEnd(stones) {
  const inHouseStones = stones
    .filter((s) => inHouse(s))
    .map((s) => ({ team: s.team, dist: distanceToButton(s), stone: s }))
    .sort((a, b) => a.dist - b.dist);
  if (inHouseStones.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = inHouseStones[0].team;
  const counting = [];
  for (const entry of inHouseStones) {
    if (entry.team !== winner) break;
    counting.push(entry);
  }
  return { team: winner, points: counting.length, counting };
}

// Simulate a delivery off-screen so the AI (and the aim guide) can judge weight.
// `sweeping` models brushing the whole way: farther and straighter.
export function simulateShot(stones, angle, power, spin, sweeping = false, sweepSide = 0) {
  const ghost = stones.filter((s) => s.live).map((s) => ({ ...s, trail: null }));
  const shot = makeStone(-1, HACK.x, HACK.y);
  shot.vx = Math.cos(angle) * power;
  shot.vy = Math.sin(angle) * power;
  shot.spin = spin;
  shot.trail = null;
  ghost.push(shot);
  const path = [];
  for (let t = 0; t < 14; t += 1 / 30) {
    stepStones(ghost, 1 / 30, sweeping, shot, sweepSide);
    if (t % 0.12 < 1 / 30) path.push({ x: shot.x, y: shot.y });
    if (!anyMoving(ghost)) break;
  }
  return { path, end: { x: shot.x, y: shot.y }, live: shot.live, stones: ghost };
}

// Free guard zone enforcement, as pure helpers so both modes (and tests)
// share it: snapshot the opponent's guards before an early delivery, then
// restore them and remove the delivered stone if a guard was knocked out.
export function snapshotGuards(stones, throwingTeam) {
  return stones
    .filter((s) => s.team !== throwingTeam && inFreeGuardZone(s))
    .map((s) => ({ stone: s, x: s.x, y: s.y, angle: s.angle }));
}

export function restoreGuards(snapshot, runningStone) {
  if (!snapshot || !snapshot.some(({ stone }) => !stone.live)) return false;
  for (const { stone, x, y, angle } of snapshot) {
    stone.x = x;
    stone.y = y;
    stone.angle = angle;
    stone.vx = 0;
    stone.vy = 0;
    stone.live = true;
  }
  if (runningStone) runningStone.live = false;
  return true;
}
