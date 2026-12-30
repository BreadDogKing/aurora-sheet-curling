// Headless checks: scoring, hog line, sweep physics, spin, geometry, scenes, AI.
import assert from "node:assert";
import { BACK_LINE_X, HACK, HOG_LINE_X, HOUSE, POWER_MAX, POWER_MIN, SHEET, weightLabel } from "../game/src/config.js";
import { makeStone, scoreEnd, enforceHogLine, inFreeGuardZone, restoreGuards, simulateShot, snapshotGuards, stepStones } from "../game/src/physics.js";
import { chooseCall, createPlanner, planDelivery } from "../game/src/ai.js";
import { firstThrower, isHumanControlled, settleEnd, turnForThrown, turnLabel } from "../game/src/match.js";
import { buildScene } from "../game/src/scenes.js";
import { AIM_CAM_X, nextCameraX } from "../game/src/render.js";

// Scoring around the button.
assert.equal(scoreEnd([makeStone(0,HOUSE.x,378),makeStone(0,HOUSE.x+20,378),makeStone(1,HOUSE.x+60,378)]).points, 2);
assert.equal(scoreEnd([makeStone(1,400,378)]).team, -1); // outside house: blank

// Geometry: back line inside the sheet, hog line reachable as a violation.
assert.ok(BACK_LINE_X < SHEET.x + SHEET.width, "back line must be visible on the sheet");
assert.equal(BACK_LINE_X, HOUSE.x + HOUSE.radii[0]);
assert.equal(enforceHogLine(makeStone(0,HOG_LINE_X-40,378)), true);
assert.equal(enforceHogLine(makeStone(0,HOG_LINE_X+40,378)), false);
const hitStone = makeStone(0, HOG_LINE_X - 40, 378);
hitStone.hitLiveStone = true;
assert.equal(enforceHogLine(hitStone), false, "struck a live stone: hog rule exempt");
assert.ok(simulateShot([], 0, POWER_MIN, 1).end.x < HOG_LINE_X, "minimum weight can hog");

// Weight window on empty ice, aimed to compensate curl.
const guard = simulateShot([], -0.07, 325, 1).end;
const button = simulateShot([], -0.07, 360, 1).end;
assert.ok(guard.x > HOG_LINE_X && guard.x < HOUSE.x - HOUSE.radii[0], `guard ${guard.x}`);
assert.ok(Math.hypot(button.x - HOUSE.x, button.y - HOUSE.y) < 25, `button ${button.x},${button.y}`);
assert.equal(simulateShot([], 0, 470, 1).live, false); // peel weight exits
assert.equal(weightLabel(325), "Guard");
assert.equal(weightLabel(360), "Button");
assert.equal(weightLabel(470), "Peel");

// Sweeping: farther and straighter (real curling), never more curl.
const unswept = simulateShot([], 0, 340, 1, false).end;
const swept = simulateShot([], 0, 340, 1, true).end;
assert.ok(swept.x > unswept.x + 150, `sweep carries farther ${unswept.x} -> ${swept.x}`);
assert.ok(Math.abs(swept.y - 378) < Math.abs(unswept.y - 378),
  `sweep straightens dy ${unswept.y - 378} -> ${swept.y - 378}`);

// Collision spin: shooter keeps rotation, target gains some (order-free).
const target = makeStone(1, 1160, 378);
const shooter = makeStone(0, 1120, 378);
shooter.vx = 360; shooter.spin = 1;
for (let t = 0; t < 2; t += 1 / 60) stepStones([target, shooter], 1 / 60, false, shooter);
assert.ok(shooter.spin > 0.3, `shooter spin survives: ${shooter.spin}`);
assert.ok(Math.abs(target.spin) > 0.01, `target gains spin: ${target.spin}`);
assert.ok(target.x > 1160, "target was driven forward");

// Fixed timestep: 30 Hz simulation and 120 Hz live steps land together.
function runAt(hz) {
  const stone = makeStone(0, 150, 378);
  stone.vx = Math.cos(-0.07) * 360; stone.vy = Math.sin(-0.07) * 360; stone.spin = 1;
  for (let t = 0; t < 12; t += 1 / hz) stepStones([stone], 1 / hz, false, stone);
  return stone;
}
const slow = runAt(30), fast = runAt(120);
assert.ok(Math.hypot(slow.x - fast.x, slow.y - fast.y) < 1.5, "dt-independent line");

// Free guard zone membership.
assert.equal(inFreeGuardZone(makeStone(1, 1065, 385)), true);
assert.equal(inFreeGuardZone(makeStone(1, HOUSE.x, 378)), false); // in house
assert.equal(inFreeGuardZone(makeStone(1, 400, 378)), false); // short of hog

// AI sees a counting stone in the outer ring and calls the take-out late.
const outer = { stones: [makeStone(0, HOUSE.x - 125, 378)], thrown: 12, hammer: 1 };
assert.equal(chooseCall(outer).kind, "takeout");

// Screenshot scenes: arithmetic, hammer and stone counts all agree.
for (const name of ["cover", "aim", "end", "final"]) {
  const s = buildScene(name);
  const sums = [0, 0];
  for (const r of s.endScores) if (r.team >= 0) sums[r.team] += r.points;
  assert.deepEqual(s.score, sums, `${name} scorecard sums to score`);
  const counts = [0, 1].map((t) => s.stones.filter((st) => st.team === t).length);
  assert.ok(Math.abs(counts[0] - counts[1]) <= 1, `${name} alternating counts ${counts}`);
  const last = s.endScores[s.endScores.length - 1];
  if (name !== "cover" && name !== "aim" && last.team >= 0) {
    assert.equal(s.hammer, 1 - last.team, `${name} hammer follows last scorer`);
  }
}
const cover = buildScene("cover");
assert.ok(cover.running && Math.hypot(cover.running.vx, cover.running.vy) > 20,
  "cover runner has real speed so the brush renders");
assert.equal(scoreEnd(buildScene("end").stones).points, 2);
assert.equal(scoreEnd(buildScene("end").stones).team, 0);
assert.equal(scoreEnd(buildScene("final").stones).team, 1);

// Async AI: chunked planning evaluates the same candidates in the same
// order, so it lands on the identical plan as the synchronous search —
// it just never spends more than its frame budget in one slice.
function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
{
  const crowded = Array.from({length:14},(_,i)=>makeStone(i%2,1180+i*12,320+i*7));
  const position = { stones: crowded, thrown: 14, hammer: 1 };
  const syncPlan = planDelivery(position, seededRandom(42));
  const planner = createPlanner(position, seededRandom(42));
  planner.step(0); // zero budget still makes progress, cannot livelock
  assert.equal(planner.done, false, "one slice must not finish the search");
  assert.ok(planner.evaluated >= 1, "zero-budget slice evaluates a candidate");
  let slices = 0;
  while (!planner.done && slices < 10000) { planner.step(2); slices++; }
  assert.ok(planner.done, "chunked planner finishes");
  assert.ok(slices > 10, `search spread across frames (${slices} slices)`);
  assert.deepEqual(planner.plan, syncPlan, "chunked plan equals synchronous plan");
}

// Two-player hotseat: both sides human, hammer/score/FGZ/extra end shared
// with vs-AI through match.js.
assert.equal(isHumanControlled("2p", 0), true);
assert.equal(isHumanControlled("2p", 1), true, "Player 2 throws EMBER by hand");
assert.equal(isHumanControlled("ai", 0), true);
assert.equal(isHumanControlled("ai", 1), false, "EMBER is the AI in vs-AI");
assert.equal(turnLabel("2p", 1), "EMBER (Player 2)");
// Alternation: hammer team throws last, whoever holds it.
for (const hammer of [0, 1]) {
  assert.equal(turnForThrown(0, hammer), firstThrower(hammer));
  assert.equal(turnForThrown(15, hammer), hammer, "hammer throws the last stone");
  const counts = [0, 0];
  for (let t = 0; t < 16; t++) counts[turnForThrown(t, hammer)]++;
  assert.deepEqual(counts, [8, 8], "eight stones each");
}
{
  // AURORA scores 2 in end 4 and leads: match over, hammer would pass.
  const settled = settleEnd({
    stones: [makeStone(0, HOUSE.x, 378), makeStone(0, HOUSE.x+20, 378), makeStone(1, HOUSE.x+60, 378)],
    score: [2, 3], hammer: 0, end: 4,
  });
  assert.deepEqual(settled.score, [4, 3]);
  assert.equal(settled.hammer, 1, "hammer passes to the team that did not score");
  assert.equal(settled.over, true);
  assert.equal(settled.winner, 0);
  // Level after four ends: extra end, not over.
  const level = settleEnd({
    stones: [makeStone(1, HOUSE.x, 378)],
    score: [3, 2], hammer: 1, end: 4,
  });
  assert.deepEqual(level.score, [3, 3]);
  assert.equal(level.over, false);
  assert.equal(level.extraEnd, true, "tied match goes to an extra end");
  assert.equal(level.hammer, 0);
  // Blank end keeps the hammer and scores nothing.
  const blank = settleEnd({ stones: [makeStone(0, 400, 378)], score: [1, 1], hammer: 1, end: 2 });
  assert.deepEqual(blank.score, [1, 1]);
  assert.equal(blank.hammer, 1, "blank end keeps the hammer");
  assert.equal(blank.extraEnd, false);
}
{
  // FGZ in either mode: knocking out an early guard restores it and
  // removes the delivered stone; leaving it alone changes nothing.
  const guard = makeStone(1, 1065, 385);
  const shooter = makeStone(0, 1160, 378);
  const snapshot = snapshotGuards([guard, shooter], 0);
  assert.equal(snapshot.length, 1);
  assert.equal(restoreGuards(snapshot, shooter), false, "guard untouched: no foul");
  guard.live = false; guard.x = 1260;
  assert.equal(restoreGuards(snapshot, shooter), true, "guard knocked out: foul");
  assert.equal(guard.live, true);
  assert.equal(guard.x, 1065, "guard restored to its spot");
  assert.equal(shooter.live, false, "delivered stone removed");
}

// AI planning stays responsive in a crowded house.
const stones = Array.from({length:14},(_,i)=>makeStone(i%2,1180+i*12,320+i*7));
const t = Date.now();
planDelivery({stones, thrown:14, hammer:1}, Math.random);
assert.ok(Date.now() - t < 900, "AI planning must not stall the tab");
// Directional sweeping: brushing a side drifts the stone toward that side,
// centre sweeping does not; timing matters (late sweep bends less).
{
  const centre = simulateShot([], 0, 340, 1, true, 0).end;
  const left = simulateShot([], 0, 340, 1, true, -1).end;
  const right = simulateShot([], 0, 340, 1, true, 1).end;
  assert.ok(left.y < centre.y - 8, `sweep left drifts left ${left.y} vs ${centre.y}`);
  assert.ok(right.y > centre.y + 8, `sweep right drifts right ${right.y} vs ${centre.y}`);
  assert.ok(Math.abs(right.y - centre.y) < 90, "side effect stays subtle vs curl");
}
// Vertical scenes carry camera state; cover frames stone+sweepers+house.
assert.equal(buildScene("cover").camera.overview, false);
assert.ok(buildScene("cover").running.x > 1000, "cover stone near house");
assert.equal(buildScene("end").camera.overview, true, "end scene proves full sheet");
console.log("all sim checks passed");

// Longer sheet (user feedback): hack->button distance and slide time grew.
assert.ok(HOUSE.x - HACK.x >= 1100, `sheet length ${HOUSE.x - HACK.x}`);
{
  // Button-weight slide duration, timed through the real physics.
  const stone = makeStone(0, HACK.x, HACK.y);
  stone.vx = Math.cos(-0.07) * 360; stone.vy = Math.sin(-0.07) * 360; stone.spin = 1;
  let t = 0;
  while (Math.hypot(stone.vx, stone.vy) > 2 && t < 20) { stepStones([stone], 1 / 60, false, stone); t += 1 / 60; }
  assert.ok(t > 5.8, `button slide lasts ${t.toFixed(2)}s`);
  assert.ok(Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y) < 30, "button weight still lands");
  // Peel weight still exits the back; guard weight still stops in the FGZ.
  assert.equal(simulateShot([], 0, POWER_MAX, 1).live, false, "max weight peels out");
}
// Camera contract: pinned while aiming/idle, follows only a sliding stone,
// freezes when it stops.
{
  const aim = { phase: "aim", camera: { x: 999, overview: false }, running: null };
  assert.equal(nextCameraX(aim, 1 / 60), AIM_CAM_X, "aim frame is pinned");
  assert.equal(nextCameraX({ ...aim, camera: { x: AIM_CAM_X, overview: false } }, 5), AIM_CAM_X,
    "aim camera does not drift over time");
  const sliding = { phase: "sliding", camera: { x: AIM_CAM_X, overview: false },
    running: { x: 900 } };
  assert.ok(nextCameraX(sliding, 1 / 60) > AIM_CAM_X, "camera follows the sliding stone");
  const stopped = { phase: "endBreak", camera: { x: 1215, overview: false }, running: null };
  assert.equal(nextCameraX(stopped, 5), 1215, "camera freezes after the stone stops");
  const over = { phase: "aim", camera: { x: 1, overview: true }, running: null };
  assert.ok(nextCameraX(over, 1) > 700, "overview stays available");
}
