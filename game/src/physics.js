// Stone physics, 4 Random Ice Surfaces, Pebble Wear, 3-state Frost-Trail grid, 5-Rock FGZ & Caliper.
import {
  BACK_LINE_X, CURL_ACCEL, FROST_CELL as CS, FROST_COLS as FC, FROST_CURL_MULT, FROST_FRICTION_MULT,
  FROST_ROWS as FR, HACK, HOG_LINE_X, HOUSE, ICE_FRICTION, NEAR_HOG_LINE_X as NHX, RESTITUTION, SHEET, STONE_RADIUS as SR,
  SWEEP_CURL_MULT, SWEEP_FRICTION_CUT as SFC, SWEEP_SIDE_ACCEL,
} from "./config.js";

export const createIceGrid = () => new Int8Array(FC * FR);
export const cloneIceGrid = (g) => (g ? new Int8Array(g) : null);
export const pebbleWearOf = (s) => !s || s.mode === "puzzle" ? 0 : s.mode === "practice" ? Math.min(0.6, (s.thrown || 0) * 0.035) : Math.min(1, Math.max(0, ((s.end || 1) - 1) / 7));

export function iceCellAt(g, wx, wy) {
  if (!g) return 0;
  const cx = Math.floor((wx - SHEET.x) / CS), cy = Math.floor((wy - SHEET.y) / CS);
  return cx < 0 || cx >= FC || cy < 0 || cy >= FR ? 0 : g[cy * FC + cx];
}

export function sampleUnderfoot(g, wx, wy) {
  if (!g) return { state: "pebble", frost: 0, swept: 0, team: -1 };
  let f = 0, sw = 0, t0 = 0, t1 = 0;
  for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) {
    const v = iceCellAt(g, wx + dx, wy + dy);
    if (v > 0) { f++; if (v === 1) t0++; else t1++; } else if (v < 0) sw++;
  }
  return { state: f >= 2 ? "frost" : sw >= 2 ? "swept" : "pebble", frost: f / 5, swept: sw / 5, team: t0 >= t1 ? 0 : 1 };
}

export function stampIceDisc(g, wx, wy, rad, val, scrub = false) {
  if (!g) return 0;
  const c0 = Math.max(0, Math.floor((wx - rad - SHEET.x) / CS)), c1 = Math.min(FC - 1, Math.floor((wx + rad - SHEET.x) / CS));
  const r0 = Math.max(0, Math.floor((wy - rad - SHEET.y) / CS)), r1 = Math.min(FR - 1, Math.floor((wy + rad - SHEET.y) / CS)), r2 = rad * rad;
  let ch = 0;
  for (let r = r0; r <= r1; r++) {
    const dy = SHEET.y + (r + 0.5) * CS - wy;
    for (let c = c0; c <= c1; c++) {
      const dx = SHEET.x + (c + 0.5) * CS - wx, idx = r * FC + c;
      if (dx * dx + dy * dy > r2) continue;
      if (scrub) { if (g[idx] > 0) { g[idx] = -1; ch++; } else if (!g[idx] && val === -1) g[idx] = -1; } else { g[idx] = val; ch++; }
    }
  }
  return ch;
}

export function bakeFrostTrack(g, pts, team = 0, rad = 14) {
  if (!g || !pts || pts.length < 2) return;
  const val = team === 0 ? 1 : 2;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 7));
    for (let k = 0; k <= n; k++) stampIceDisc(g, a.x + (b.x - a.x) * (k / n), a.y + (b.y - a.y) * (k / n), rad, val);
  }
}

export function seedInitialIce(g, tracks, count = 0, rng = Math.random) {
  for (let i = 0; i < count; i++) {
    const sd = i % 2 === 0 ? -1 : 1, y0 = HOUSE.y + sd * (16 + Math.round(rng() * 34)), cy = HOUSE.y + sd * (55 + Math.round(rng() * 85)), y1 = HOUSE.y - sd * (12 + Math.round(rng() * 44));
    const pts = Array.from({ length: 41 }, (_, s) => { const t = s / 40, u = 1 - t; return { x: u * u * (HACK.x + 120) + 2 * u * t * 1950 + t * t * (HOUSE.x + 40), y: u * u * y0 + 2 * u * t * cy + t * t * y1 }; });
    tracks.push({ team: i % 2, pts, natural: true }); bakeFrostTrack(g, pts, i % 2, 13);
  }
}

export const makeStone = (team, x, y) => ({
  team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, mass: 1, curlBoost: 1, carveMult: 1, sweepFriction: SFC, scrubRadius: 21,
  activeSkill: null, skillTimer: 0, quakeShock: false, live: true, trail: [], trailFade: 0, hitLiveStone: false, clack: 0,
  underfoot: "pebble", frostLoad: 0, scrubbedCells: 0, impactAt: null, slideTime: 0, nearHogAt: 0, hogSplit: 0,
});
export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const anyMoving = (stones) => stones.some((s) => s.live && speedOf(s) > 2);

export function stepStones(stones, dt, sweeping, runner, side = 0, iceGrid = null, iceOpts = null) {
  for (let rem = dt; rem > 1e-9;) { const h = Math.min(1 / 120, rem); stepOnce(stones, h, sweeping, runner, side, iceGrid, iceOpts); rem -= h; }
}

export const enforceHogLine = (s) => (s.live && !s.hitLiveStone && s.x + SR < HOG_LINE_X ? !(s.live = false) : false);
export const distanceToButton = (s) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
export const inHouse = (s) => s.live && distanceToButton(s) <= HOUSE.radii[0] + SR;
export const inFreeGuardZone = (s) => s.live && s.x >= HOG_LINE_X && s.x <= HOUSE.x && distanceToButton(s) > HOUSE.radii[0] + SR;

export function scoreEnd(stones) {
  const list = ranked(stones);
  if (!list.length) return { team: -1, points: 0, counting: [] };
  const w = list[0].team, counting = [];
  for (const e of list) { if (e.team !== w) break; counting.push(e); }
  return { team: w, points: counting.length, counting };
}

export function needsCaliperMeasure(stones, threshold = 11) {
  const list = ranked(stones);
  if (list.length < 2) return null;
  const w = list[0].team, oi = list.findIndex((e) => e.team !== w);
  if (oi < 1 || list[oi].dist - list[oi - 1].dist > threshold) return null;
  const diff = list[oi].dist - list[oi - 1].dist;
  return { a: list[oi - 1].stone, b: list[oi].stone, winnerTeam: w, diffPx: diff, diffCm: Math.max(0.3, diff / 0.95).toFixed(1) };
}

export function simulateShot(stones, angle, power, spin, sweeping = false, side = 0, iceGrid = null, opts = null) {
  const simIce = cloneIceGrid(iceGrid), ghost = stones.filter((s) => s.live).map((s) => ({ ...s, trail: null }));
  const shot = Object.assign(makeStone(0, HACK.x, HACK.y), { vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, spin, trail: null, curlBoost: opts?.curlBoost || 1, mass: opts?.mass || 1, carveMult: opts?.carveMult || 1, sweepFriction: opts?.sweepFriction || SFC, scrubRadius: opts?.scrubRadius || 21, quakeShock: Boolean(opts?.quakeShock) });
  ghost.push(shot);
  const path = [], iceOpts = opts?.iceOpts || null;
  let fSamp = 0, tot = 0, boostPoint = null, firstHit = null;
  for (let t = 0; t < 16; t += 1 / 30) {
    stepStones(ghost, 1 / 30, sweeping, shot, side, simIce, iceOpts);
    if (!firstHit && shot.hitLiveStone) {
      const tg = ghost.find((g) => g !== shot && g.hitLiveStone && (g.vx || g.vy));
      firstHit = { x: shot.impactAt?.x ?? shot.x, y: shot.impactAt?.y ?? shot.y, svx: shot.vx, svy: shot.vy, tx: tg?.x ?? shot.x, ty: tg?.y ?? shot.y, tvx: tg?.vx ?? 0, tvy: tg?.vy ?? 0 };
    }
    if (shot.x > HOG_LINE_X - 650) { tot++; if (shot.frostLoad > 0.35) { fSamp++; if (!boostPoint && shot.x > HOG_LINE_X - 140) boostPoint = { x: shot.x, y: shot.y }; } }
    if (t % 0.12 < 1 / 30) path.push({ x: shot.x, y: shot.y, frost: shot.frostLoad > 0.35 });
    if (!anyMoving(ghost)) break;
  }
  return { path, end: { x: shot.x, y: shot.y }, live: shot.live, stones: ghost, frostRatio: tot > 0 ? fSamp / tot : 0, boostPoint, firstHit };
}

export const snapshotGuards = (stones, team) => stones.filter((s) => s.team !== team && inFreeGuardZone(s)).map((s) => ({ stone: s, x: s.x, y: s.y, angle: s.angle }));
export function restoreGuards(snap, runner) {
  if (!snap || !snap.some(({ stone }) => !stone.live)) return false;
  for (const { stone, x, y, angle } of snap) Object.assign(stone, { x, y, angle, vx: 0, vy: 0, live: true });
  if (runner) runner.live = false;
  return true;
}

export function capturePreShotState(stones, iceGrid, team, mode = "ai", thrown = 0) {
  if (mode === "practice" || mode === "puzzle") return null;
  const dbl = mode === "doubles";
  if (thrown >= (dbl ? 3 : 5)) return null;
  const prot = dbl ? stones.filter((s) => s.live) : stones.filter((s) => s.team !== team && inFreeGuardZone(s));
  return prot.length ? { mode, protectedStones: prot, all: stones.map((s) => ({ stone: s, x: s.x, y: s.y, angle: s.angle, live: s.live })), ice: cloneIceGrid(iceGrid) } : null;
}

export function enforceFreeGuardZone(snap, iceGrid, runner) {
  if (!snap || !snap.protectedStones.some((s) => !s.live)) return false;
  for (const { stone, x, y, angle, live } of snap.all) Object.assign(stone, { x, y, angle, live, vx: 0, vy: 0 });
  if (iceGrid && snap.ice) iceGrid.set(snap.ice);
  if (runner) { runner.live = false; runner.vx = runner.vy = 0; runner.trail = []; }
  return true;
}

const ranked = (st) => st.filter(inHouse).map((s) => ({ team: s.team, dist: distanceToButton(s), stone: s })).sort((a, b) => a.dist - b.dist);

function stepOnce(stones, dt, sweeping, runner, side, iceGrid, iceOpts) {
  const sF = iceOpts?.frictionMult ?? 1, sC = iceOpts?.curlMult ?? 1, wear = iceOpts?.wear || 0;
  for (const s of stones) {
    if (!s.live) continue;
    const spd = speedOf(s);
    if (spd <= 0) continue;
    const isRun = s === runner, br = Boolean(isRun && (sweeping || (s.activeSkill === "turbo" && s.skillTimer > 0))), ux = s.vx / spd, uy = s.vy / spd;
    if (br && iceGrid && spd > 18) s.scrubbedCells = (s.scrubbedCells || 0) + stampIceDisc(iceGrid, s.x + ux * 26 - uy * side * 10, s.y + uy * 26 + ux * side * 10, s.scrubRadius || 21, -1, true);
    const foot = sampleUnderfoot(iceGrid, s.x, s.y);
    s.underfoot = br ? "swept" : foot.state; s.frostLoad = br ? 0 : foot.frost;

    let fM = sF, cM = (s.curlBoost || 1) * sC, exC = 1;
    if (wear > 0) { const ctr = Math.max(0, 1 - Math.abs(s.y - HOUSE.y) / 115); fM *= 1 + wear * (0.095 * ctr - 0.025); cM *= 1 + wear * 0.16 * ctr; }
    if (br) { fM *= (s.sweepFriction || SFC); cM *= SWEEP_CURL_MULT; }
    else if (foot.frost > 0) { fM *= 1 - foot.frost * (1 - FROST_FRICTION_MULT); cM *= 1 - foot.frost * (1 - FROST_CURL_MULT); }

    if (s.skillTimer > 0) {
      s.skillTimer = Math.max(0, s.skillTimer - dt);
      const sk = s.activeSkill;
      if (sk === "freeze") fM *= 3.6; else if (sk === "deadpin") fM *= 4.8; else if (sk === "turbo") { fM *= 0.48; exC = 2.2; } else if (sk === "curl") cM *= 1.95; else if (sk === "eagle") cM *= 2.15;
      if (!s.skillTimer && sk !== "heavy" && sk !== "quake") s.activeSkill = null;
    }

    const fric = ICE_FRICTION * fM, hook = (s.activeSkill === "curl" || s.activeSkill === "eagle") && s.skillTimer > 0, sp = !s.spin && hook ? (side || 1) : s.spin;
    const lat = (!sp ? 0 : CURL_ACCEL * sp * cM * Math.min(1.8, 300 / Math.max(spd, 110))) + (br && side ? side * SWEEP_SIDE_ACCEL * (s.carveMult || 1) * exC : 0);
    s.vx += (-uy * lat - ux * fric) * dt; s.vy += (ux * lat - uy * fric) * dt;
    if (speedOf(s) < 3 || (s.vx * ux + s.vy * uy) <= 0) s.vx = s.vy = 0;
    const px = s.x;
    s.x += s.vx * dt; s.y += s.vy * dt; s.angle += s.spin * speedOf(s) * dt * 0.0035;
    if (isRun) {
      s.slideTime = (s.slideTime || 0) + dt;
      if (!s.nearHogAt && px < NHX && s.x >= NHX) s.nearHogAt = s.slideTime;
      if (!s.hogSplit && px < HOG_LINE_X && s.x >= HOG_LINE_X) s.hogSplit = +(s.slideTime - (s.nearHogAt || 0)).toFixed(2);
    }
    if (!br && iceGrid && spd > 16 && s.x > HACK.x + 28) stampIceDisc(iceGrid, s.x - ux * 22, s.y - uy * 22, (s.mass || 1) > 1.3 ? 20 : 13.5, s.team === 1 ? 2 : 1);
    if (isRun && s.trail && speedOf(s) > 8) {
      const last = s.trail[s.trail.length - 1];
      if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 10) { s.trail.push({ x: s.x, y: s.y, swept: br, side, frost: foot.frost > 0.35 }); if (s.trail.length > 360) s.trail.shift(); }
    }
    if (s.y < SHEET.y + SR || s.y > SHEET.y + SHEET.height - SR || s.x > BACK_LINE_X + SR || s.x < SHEET.x - SR) { s.live = false; s.vx = s.vy = 0; }
  }
  collide(stones, iceGrid); collide(stones, iceGrid);
}

function collide(stones, iceGrid) {
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    const a = stones[i], b = stones[j];
    if (!a.live || !b.live || (!a.vx && !a.vy && !b.vx && !b.vy)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), minD = SR * 2;
    if (!d || d >= minD) continue;
    const nx = dx / d, ny = dy / d, ov = (minD - d) / 2;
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
