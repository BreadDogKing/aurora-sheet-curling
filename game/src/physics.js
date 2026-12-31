// Stone physics, 4 Random Initial Ice Surfaces & 3-state local Frost-Trail grid (0 / >0 / -1).
import {
  BACK_LINE_X, CURL_ACCEL, FROST_CELL, FROST_COLS, FROST_CURL_MULT,
  FROST_FRICTION_MULT, FROST_ROWS, HACK, HOG_LINE_X, HOUSE, ICE_FRICTION,
  RESTITUTION, SHEET, STONE_RADIUS, SWEEP_CURL_MULT, SWEEP_FRICTION_CUT, SWEEP_SIDE_ACCEL,
} from "./config.js";

export const createIceGrid = () => new Int8Array(FROST_COLS * FROST_ROWS);
export const cloneIceGrid = (g) => (g ? new Int8Array(g) : null);

export function iceCellAt(g, wx, wy) {
  if (!g) return 0;
  const cx = Math.floor((wx - SHEET.x) / FROST_CELL), cy = Math.floor((wy - SHEET.y) / FROST_CELL);
  return cx < 0 || cx >= FROST_COLS || cy < 0 || cy >= FROST_ROWS ? 0 : g[cy * FROST_COLS + cx];
}

export function sampleUnderfoot(g, wx, wy) {
  if (!g) return { state: "pebble", frost: 0, swept: 0, team: -1 };
  let frost = 0, swept = 0, t0 = 0, t1 = 0;
  for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) {
    const v = iceCellAt(g, wx + dx, wy + dy);
    if (v > 0) { frost++; if (v === 1) t0++; else t1++; } else if (v < 0) swept++;
  }
  const f = frost / 5, sw = swept / 5;
  return { state: f >= 0.4 ? "frost" : sw >= 0.4 ? "swept" : "pebble", frost: f, swept: sw, team: t0 >= t1 ? 0 : 1 };
}

export function stampIceDisc(g, wx, wy, rad, val, scrubOnly = false) {
  if (!g) return 0;
  const c0 = Math.max(0, Math.floor((wx - rad - SHEET.x) / FROST_CELL)), c1 = Math.min(FROST_COLS - 1, Math.floor((wx + rad - SHEET.x) / FROST_CELL));
  const r0 = Math.max(0, Math.floor((wy - rad - SHEET.y) / FROST_CELL)), r1 = Math.min(FROST_ROWS - 1, Math.floor((wy + rad - SHEET.y) / FROST_CELL));
  const r2 = rad * rad;
  let changed = 0;
  for (let r = r0; r <= r1; r++) {
    const py = SHEET.y + (r + 0.5) * FROST_CELL;
    for (let c = c0; c <= c1; c++) {
      const px = SHEET.x + (c + 0.5) * FROST_CELL;
      if ((px - wx) * (px - wx) + (py - wy) * (py - wy) > r2) continue;
      const idx = r * FROST_COLS + c;
      if (scrubOnly) {
        if (g[idx] > 0) { g[idx] = -1; changed++; } else if (g[idx] === 0 && val === -1) g[idx] = -1;
      } else { g[idx] = val; changed++; }
    }
  }
  return changed;
}

export function bakeFrostTrack(g, pts, team = 0, rad = 14) {
  if (!g || !pts || pts.length < 2) return;
  const val = team === 0 ? 1 : 2;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 7));
    for (let k = 0; k <= n; k++) stampIceDisc(g, a.x + (b.x - a.x) * (k / n), a.y + (b.y - a.y) * (k / n), rad, val, false);
  }
}

export function seedInitialIce(g, tracks, count = 0, rng = Math.random) {
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const y0 = HOUSE.y + side * (16 + Math.round(rng() * 34)), cy = HOUSE.y + side * (55 + Math.round(rng() * 85)), y1 = HOUSE.y - side * (12 + Math.round(rng() * 44));
    const pts = [];
    for (let s = 0; s <= 40; s++) {
      const t = s / 40, u = 1 - t;
      pts.push({ x: u * u * (HACK.x + 120) + 2 * u * t * 1950 + t * t * (HOUSE.x + 40), y: u * u * y0 + 2 * u * t * cy + t * t * y1 });
    }
    tracks.push({ team: i % 2, pts, natural: true });
    bakeFrostTrack(g, pts, i % 2, 13);
  }
}

export const makeStone = (team, x, y) => ({
  team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, mass: 1,
  curlBoost: 1, carveMult: 1, sweepFriction: SWEEP_FRICTION_CUT, scrubRadius: 21,
  activeSkill: null, skillTimer: 0, quakeShock: false,
  live: true, trail: [], trailFade: 0, hitLiveStone: false, clack: 0,
  underfoot: "pebble", frostLoad: 0, scrubbedCells: 0, impactAt: null,
});

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const anyMoving = (stones) => stones.some((s) => s.live && speedOf(s) > 2);

export function stepStones(stones, dt, sweeping, runner, side = 0, iceGrid = null, iceOpts = null) {
  for (let rem = dt; rem > 1e-9;) {
    const h = Math.min(1 / 120, rem);
    stepOnce(stones, h, sweeping, runner, side, iceGrid, iceOpts);
    rem -= h;
  }
}

function stepOnce(stones, dt, sweeping, runner, side, iceGrid, iceOpts) {
  const sheetFric = iceOpts?.frictionMult ?? 1, sheetCurl = iceOpts?.curlMult ?? 1;
  for (const s of stones) {
    if (!s.live) continue;
    const spd = speedOf(s);
    if (spd <= 0) continue;
    const isRun = s === runner, isTurbo = s.activeSkill === "turbo" && s.skillTimer > 0;
    const brushed = Boolean(isRun && (sweeping || isTurbo)), ux = s.vx / spd, uy = s.vy / spd;

    if (brushed && iceGrid && spd > 18) {
      s.scrubbedCells = (s.scrubbedCells || 0) + stampIceDisc(iceGrid, s.x + ux * 26 - uy * side * 10, s.y + uy * 26 + ux * side * 10, s.scrubRadius || 21, -1, true);
    }
    const foot = sampleUnderfoot(iceGrid, s.x, s.y);
    s.underfoot = brushed ? "swept" : foot.state;
    s.frostLoad = brushed ? 0 : foot.frost;

    let fMult = sheetFric, cMult = (s.curlBoost || 1) * sheetCurl, extraCarve = 1;
    if (brushed) { fMult *= (s.sweepFriction || SWEEP_FRICTION_CUT); cMult *= SWEEP_CURL_MULT; }
    else if (foot.frost > 0) { fMult *= 1 - foot.frost * (1 - FROST_FRICTION_MULT); cMult *= 1 - foot.frost * (1 - FROST_CURL_MULT); }

    if (s.skillTimer > 0) {
      s.skillTimer = Math.max(0, s.skillTimer - dt);
      if (s.activeSkill === "freeze") fMult *= 3.6;
      else if (s.activeSkill === "deadpin") fMult *= 4.8;
      else if (s.activeSkill === "turbo") { fMult *= 0.48; extraCarve = 2.2; }
      else if (s.activeSkill === "curl") cMult *= 1.95;
      else if (s.activeSkill === "eagle") cMult *= 2.15;
      if (s.skillTimer === 0 && s.activeSkill !== "heavy" && s.activeSkill !== "quake") s.activeSkill = null;
    }

    const fric = ICE_FRICTION * fMult;
    const hook = (s.activeSkill === "curl" || s.activeSkill === "eagle") && s.skillTimer > 0;
    const effSpin = s.spin === 0 && hook ? (side || 1) : s.spin;
    const curl = effSpin === 0 ? 0 : CURL_ACCEL * effSpin * cMult * Math.min(1.8, 300 / Math.max(spd, 110));
    const lat = curl + (brushed && side ? side * SWEEP_SIDE_ACCEL * (s.carveMult || 1) * extraCarve : 0);

    s.vx += (-uy * lat - ux * fric) * dt;
    s.vy += (ux * lat - uy * fric) * dt;
    if (speedOf(s) < 3 || (s.vx * ux + s.vy * uy) <= 0) { s.vx = 0; s.vy = 0; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.angle += s.spin * speedOf(s) * dt * 0.0035;

    if (!brushed && iceGrid && spd > 16 && s.x > HACK.x + 28) {
      stampIceDisc(iceGrid, s.x - ux * 22, s.y - uy * 22, (s.mass || 1) > 1.3 ? 20 : 13.5, s.team === 1 ? 2 : 1, false);
    }
    if (isRun && s.trail && speedOf(s) > 8) {
      const last = s.trail[s.trail.length - 1];
      if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 10) {
        s.trail.push({ x: s.x, y: s.y, swept: brushed, side, frost: foot.frost > 0.35 });
        if (s.trail.length > 360) s.trail.shift();
      }
    }
    if (s.y < SHEET.y + STONE_RADIUS || s.y > SHEET.y + SHEET.height - STONE_RADIUS || s.x > BACK_LINE_X + STONE_RADIUS || s.x < SHEET.x - STONE_RADIUS) {
      s.live = false; s.vx = 0; s.vy = 0;
    }
  }
  collide(stones, iceGrid);
  collide(stones, iceGrid);
}

function collide(stones, iceGrid) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (!a.live || !b.live || (a.vx === 0 && a.vy === 0 && b.vx === 0 && b.vy === 0)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), minD = STONE_RADIUS * 2;
      if (dist === 0 || dist >= minD) continue;
      const nx = dx / dist, ny = dy / dist, ov = (minD - dist) / 2;
      a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel >= 0) continue;
      const ma = a.mass || 1, mb = b.mass || 1, imp = -(1 + RESTITUTION) * rel / (1 / ma + 1 / mb);
      a.vx -= (imp / ma) * nx; a.vy -= (imp / ma) * ny; b.vx += (imp / mb) * nx; b.vy += (imp / mb) * ny;
      const tan = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx, sa = a.spin, sb = b.spin;
      a.spin = sa * 0.65 - sb * 0.15 + tan * 0.0003; b.spin = sb * 0.65 - sa * 0.15 - tan * 0.0003;
      a.hitLiveStone = b.hitLiveStone = true;
      const str = Math.min(1, -rel / 780), ct = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx, ny };
      if (iceGrid && (a.quakeShock || b.quakeShock)) stampIceDisc(iceGrid, ct.x, ct.y, 44, -1, true);
      if (str > (a.clack || 0)) { a.clack = str; a.impactAt = ct; }
      if (str > (b.clack || 0)) { b.clack = str; b.impactAt = ct; }
    }
  }
}

export function enforceHogLine(s) {
  if (s.live && !s.hitLiveStone && s.x + STONE_RADIUS < HOG_LINE_X) { s.live = false; return true; }
  return false;
}

export const distanceToButton = (s) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
export const inHouse = (s) => s.live && distanceToButton(s) <= HOUSE.radii[0] + STONE_RADIUS;
export const inFreeGuardZone = (s) => s.live && s.x >= HOG_LINE_X && s.x <= HOUSE.x && distanceToButton(s) > HOUSE.radii[0] + STONE_RADIUS;

export function scoreEnd(stones) {
  const list = stones.filter(inHouse).map((s) => ({ team: s.team, dist: distanceToButton(s), stone: s })).sort((a, b) => a.dist - b.dist);
  if (!list.length) return { team: -1, points: 0, counting: [] };
  const winner = list[0].team, counting = [];
  for (const e of list) { if (e.team !== winner) break; counting.push(e); }
  return { team: winner, points: counting.length, counting };
}

export function simulateShot(stones, angle, power, spin, sweeping = false, side = 0, iceGrid = null, opts = null) {
  const simIce = cloneIceGrid(iceGrid), ghost = stones.filter((s) => s.live).map((s) => ({ ...s, trail: null }));
  const shot = Object.assign(makeStone(0, HACK.x, HACK.y), { vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, spin, trail: null });
  if (opts?.curlBoost) shot.curlBoost = opts.curlBoost;
  if (opts?.mass) shot.mass = opts.mass;
  if (opts?.carveMult) shot.carveMult = opts.carveMult;
  if (opts?.sweepFriction) shot.sweepFriction = opts.sweepFriction;
  if (opts?.scrubRadius) shot.scrubRadius = opts.scrubRadius;
  if (opts?.quakeShock) shot.quakeShock = true;
  ghost.push(shot);
  const path = [], iceOpts = opts?.iceOpts || null;
  let fSamp = 0, tot = 0, boostPoint = null;
  for (let t = 0; t < 16; t += 1 / 30) {
    stepStones(ghost, 1 / 30, sweeping, shot, side, simIce, iceOpts);
    if (shot.x > HOG_LINE_X - 650) {
      tot++;
      if (shot.frostLoad > 0.35) { fSamp++; if (!boostPoint && shot.x > HOG_LINE_X - 140) boostPoint = { x: shot.x, y: shot.y }; }
    }
    if (t % 0.12 < 1 / 30) path.push({ x: shot.x, y: shot.y, frost: shot.frostLoad > 0.35 });
    if (!anyMoving(ghost)) break;
  }
  return { path, end: { x: shot.x, y: shot.y }, live: shot.live, stones: ghost, frostRatio: tot > 0 ? fSamp / tot : 0, boostPoint };
}

export const snapshotGuards = (stones, team) => stones.filter((s) => s.team !== team && inFreeGuardZone(s)).map((s) => ({ stone: s, x: s.x, y: s.y, angle: s.angle }));

export function restoreGuards(snap, runner) {
  if (!snap || !snap.some(({ stone }) => !stone.live)) return false;
  for (const { stone, x, y, angle } of snap) Object.assign(stone, { x, y, angle, vx: 0, vy: 0, live: true });
  if (runner) runner.live = false;
  return true;
}
