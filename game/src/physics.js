// Stone physics: sliding, curl, sweeping and collisions on the sheet.
import { BACK_LINE_X, CURL_ACCEL, HOG_LINE_X, HOUSE, ICE_FRICTION, RESTITUTION, SHEET, STONE_RADIUS, SWEEP_CURL_BOOST, SWEEP_FRICTION_CUT } from "./config.js";

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, live: true, trail: [] };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.live && speedOf(s) > 2);
}

// One physics step. `sweeping` is true while the player brushes the running stone.
export function stepStones(stones, dt, sweeping, runningStone) {
  for (const stone of stones) {
    if (!stone.live) continue;
    const speed = speedOf(stone);
    if (speed <= 0) continue;
    const isRunning = stone === runningStone;
    const friction = ICE_FRICTION * (isRunning && sweeping ? SWEEP_FRICTION_CUT : 1);
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    // Curl: rotation drags the stone sideways, stronger as it slows.
    const curl = CURL_ACCEL * stone.spin * (isRunning && sweeping ? SWEEP_CURL_BOOST : 1)
      * Math.min(1.6, 90 / Math.max(speed, 40));
    stone.vx += (-uy * curl - ux * friction) * dt;
    stone.vy += (ux * curl - uy * friction) * dt;
    if (speedOf(stone) < 3 || (stone.vx * ux + stone.vy * uy) <= 0) {
      stone.vx = 0;
      stone.vy = 0;
    }
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    if (isRunning && speedOf(stone) > 8) {
      stone.trail.push({ x: stone.x, y: stone.y, swept: sweeping });
      if (stone.trail.length > 260) stone.trail.shift();
    }
    if (stone.y < SHEET.y + STONE_RADIUS || stone.y > SHEET.y + SHEET.height - STONE_RADIUS
        || stone.x > BACK_LINE_X + STONE_RADIUS || stone.x < SHEET.x - STONE_RADIUS) {
      stone.live = false;
      stone.vx = 0;
      stone.vy = 0;
    }
  }
  collide(stones);
}

function collide(stones) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (!a.live || !b.live) continue;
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
      a.spin *= 0.55;
      b.spin = a.spin * 0.4;
      a.clack = 1;
      b.clack = 1;
    }
  }
}

// A delivered stone that stops short of the hog line is removed, as in real curling.
export function enforceHogLine(stone) {
  if (stone.live && stone.x + STONE_RADIUS < HOG_LINE_X) {
    stone.live = false;
    return true;
  }
  return false;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

// Curling scoring: only the team with the closest stone scores, one per stone
// inside the house that beats the opponent's best.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => s.live && distanceToButton(s) <= HOUSE.radii[0] + STONE_RADIUS)
    .map((s) => ({ team: s.team, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = inHouse[0].team;
  const counting = [];
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    counting.push(stone);
  }
  return { team: winner, points: counting.length, counting };
}

// Simulate a delivery off-screen so the AI (and the aim guide) can judge weight.
export function simulateShot(stones, angle, power, spin) {
  const ghost = stones.filter((s) => s.live).map((s) => ({ ...s, trail: [] }));
  const shot = makeStone(-1, 150, 378);
  shot.vx = Math.cos(angle) * power;
  shot.vy = Math.sin(angle) * power;
  shot.spin = spin;
  ghost.push(shot);
  const path = [];
  for (let t = 0; t < 14; t += 1 / 30) {
    stepStones(ghost, 1 / 30, false, shot);
    if (t % 0.12 < 1 / 30) path.push({ x: shot.x, y: shot.y });
    if (!anyMoving(ghost)) break;
  }
  return { path, end: { x: shot.x, y: shot.y }, live: shot.live, stones: ghost };
}
